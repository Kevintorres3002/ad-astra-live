import {
  Injectable,
  Logger,
  ConflictException,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { RedisService } from '../../common/redis/redis.service';
import { EventsGateway } from '../gateway/events.gateway';
import { ClaimStatus, Platform, ProductStatus, Prisma } from '@prisma/client';
import { v4 as uuidv4 } from 'uuid';

export interface ClaimAttempt {
  productId: string;
  platform: Platform;
  platformUserId: string;
  handle: string;
  displayName?: string;
  rawMessage: string;
  sessionId?: string;
}

export interface ClaimResult {
  success: boolean;
  claimId?: string;
  whatsAppLink?: string;
  reason?: 'SOLD_OUT' | 'LOCK_FAILED' | 'ALREADY_CLAIMED' | 'PRODUCT_NOT_ACTIVE';
  latencyMs?: number;
}

@Injectable()
export class ClaimsService {
  private readonly logger = new Logger(ClaimsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly eventsGateway: EventsGateway,
  ) {}

  /**
   * THE CORE ALGORITHM - Zero double-sell guarantee.
   * 
   * Flow:
   * 1. Acquire Redis atomic lock (SETNX) → only 1 thread wins per product
   * 2. Start PostgreSQL transaction with SELECT FOR UPDATE (pessimistic row lock)
   * 3. Verify stock, create claim, decrement stock
   * 4. COMMIT → release Redis lock
   * 5. Emit events to overlay & dashboard
   * 
   * This dual-layer locking ensures correctness even under 1000+ concurrent claims.
   */
  async processClaim(attempt: ClaimAttempt): Promise<ClaimResult> {
    const startTime = Date.now();
    this.logger.log(
      `CLAIM_ATTEMPT: product=${attempt.productId} user=@${attempt.handle}`,
    );

    // ── STEP 1: Acquire Redis lock (fast, in-memory gate) ─────────────────
    const lockToken = await this.redis.acquireProductLock(attempt.productId, 8000);
    if (!lockToken) {
      this.logger.debug(
        `LOCK_FAILED: product=${attempt.productId} user=@${attempt.handle} - another claim in progress`,
      );
      await this.redis.incrementCounter(`product:${attempt.productId}:claims:failed`);
      return { success: false, reason: 'LOCK_FAILED' };
    }

    try {
      // ── STEP 2: PostgreSQL transaction with pessimistic locking ─────────
      const result = await this.prisma.$transaction(
        async (tx) => {
          // SELECT ... FOR UPDATE - no other transaction can modify this row
          const product = await tx.$queryRaw<any[]>`
            SELECT id, name, "availableStock", status, "vendorId"
            FROM products
            WHERE id = ${attempt.productId}::uuid
            FOR UPDATE
          `;

          if (!product.length) {
            throw new NotFoundException(`Product ${attempt.productId} not found`);
          }

          const p = product[0];

          if (p.status !== ProductStatus.LIVE_ACTIVE) {
            return { success: false, reason: 'PRODUCT_NOT_ACTIVE' as const };
          }

          if (p.availableStock <= 0) {
            // Update status to SOLD_OUT within transaction
            await tx.product.update({
              where: { id: attempt.productId },
              data: { status: ProductStatus.SOLD_OUT },
            });
            return { success: false, reason: 'SOLD_OUT' as const };
          }

          // ── Upsert SocialUser ──────────────────────────────────────────
          const socialUser = await tx.socialUser.upsert({
            where: {
              platform_platformUserId: {
                platform: attempt.platform,
                platformUserId: attempt.platformUserId,
              },
            },
            create: {
              id: uuidv4(),
              platform: attempt.platform,
              platformUserId: attempt.platformUserId,
              handle: attempt.handle,
              displayName: attempt.displayName,
            },
            update: {
              handle: attempt.handle,
              displayName: attempt.displayName,
            },
          });

          // ── Get vendor settings for WhatsApp template ──────────────────
          const vendor = await tx.vendor.findUnique({
            where: { id: p.vendorId },
            include: { settings: true },
          });

          // ── Create Claim ───────────────────────────────────────────────
          const claimId = uuidv4();
          const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24h

          const whatsAppLink = this.buildWhatsAppLink({
            vendorNumber: vendor.whatsappNumber,
            productName: p.name,
            platform: attempt.platform,
            claimId,
            handle: attempt.handle,
            template: vendor.settings?.whatsappMessageTemplate,
          });

          const claim = await tx.claim.create({
            data: {
              id: claimId,
              productId: attempt.productId,
              socialUserId: socialUser.id,
              platform: attempt.platform,
              rawMessage: attempt.rawMessage,
              whatsAppLink,
              status: ClaimStatus.RESERVED,
              expiresAt,
            },
          });

          // ── Decrement stock ────────────────────────────────────────────
          const newStock = p.availableStock - 1;
          await tx.product.update({
            where: { id: attempt.productId },
            data: {
              availableStock: newStock,
              status: newStock === 0 ? ProductStatus.SOLD_OUT : ProductStatus.LIVE_ACTIVE,
            },
          });

          return {
            success: true,
            claimId,
            whatsAppLink,
            productName: p.name,
            socialUser,
            vendorId: p.vendorId,
            remainingStock: newStock,
          };
        },
        {
          isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
          timeout: 10000,
          maxWait: 5000,
        },
      );

      if (!result.success) {
        return { success: false, reason: result.reason };
      }

      // ── STEP 3: Emit events (outside transaction, after commit) ─────────
      const latencyMs = Date.now() - startTime;

      // Notify overlay with winner data
      this.eventsGateway.emitWinnerAnnounced(result.vendorId, {
        claimId: result.claimId,
        handle: attempt.handle,
        displayName: attempt.displayName,
        productId: attempt.productId,
        productName: result.productName,
        platform: attempt.platform,
        latencyMs,
      });

      // Notify dashboard
      this.eventsGateway.emitNewClaim(result.vendorId, {
        claimId: result.claimId,
        handle: attempt.handle,
        productName: result.productName,
        whatsAppLink: result.whatsAppLink,
        remainingStock: result.remainingStock,
        timestamp: new Date().toISOString(),
      });

      // Track metrics
      await this.redis.incrementCounter(`product:${attempt.productId}:claims:success`);
      await this.redis.recordLatency(attempt.sessionId ?? 'default', latencyMs);

      this.logger.log(
        `CLAIM_SUCCESS: claimId=${result.claimId} user=@${attempt.handle} ` +
        `product=${attempt.productId} latency=${latencyMs}ms remainingStock=${result.remainingStock}`,
      );

      return {
        success: true,
        claimId: result.claimId,
        whatsAppLink: result.whatsAppLink,
        latencyMs,
      };
    } catch (error) {
      this.logger.error(`CLAIM_ERROR: product=${attempt.productId}`, error.stack);
      await this.redis.incrementCounter(`product:${attempt.productId}:claims:failed`);
      throw error;
    } finally {
      // ── ALWAYS release the lock ─────────────────────────────────────────
      await this.redis.releaseProductLock(attempt.productId, lockToken);
    }
  }

  // ─── WhatsApp Link Builder ─────────────────────────────────────────────
  private buildWhatsAppLink(params: {
    vendorNumber: string;
    productName: string;
    platform: Platform;
    claimId: string;
    handle: string;
    template?: string;
  }): string {
    const template =
      params.template ??
      '¡Hola! Quiero comprar el producto "{productName}" que gané en el live de {platform}.\nMi ID de adjudicación es: {claimId}.\nMi usuario es: @{handle}';

    const message = template
      .replace('{productName}', params.productName)
      .replace('{platform}', params.platform)
      .replace('{claimId}', params.claimId)
      .replace('{handle}', params.handle);

    const number = params.vendorNumber.replace(/[^0-9]/g, '');
    return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
  }

  // ─── CRUD Operations ──────────────────────────────────────────────────
  async findAll(vendorId: string, filters?: { status?: ClaimStatus; productId?: string }) {
    return this.prisma.claim.findMany({
      where: {
        product: { vendorId },
        ...(filters?.status && { status: filters.status }),
        ...(filters?.productId && { productId: filters.productId }),
      },
      include: {
        product: { select: { name: true, price: true } },
        socialUser: { select: { handle: true, displayName: true, platform: true } },
      },
      orderBy: { serverTimestamp: 'desc' },
      take: 100,
    });
  }

  async findOne(claimId: string, vendorId: string) {
    const claim = await this.prisma.claim.findFirst({
      where: { id: claimId, product: { vendorId } },
      include: {
        product: true,
        socialUser: true,
      },
    });
    if (!claim) throw new NotFoundException('Claim not found');
    return claim;
  }

  async verifyClaim(claimId: string, vendorId: string): Promise<any> {
    const claim = await this.findOne(claimId, vendorId);

    if (claim.status === ClaimStatus.VERIFIED) {
      throw new ConflictException('Claim already verified');
    }

    if (claim.status === ClaimStatus.EXPIRED || claim.status === ClaimStatus.CANCELLED) {
      throw new BadRequestException(`Cannot verify claim with status: ${claim.status}`);
    }

    const updated = await this.prisma.claim.update({
      where: { id: claimId },
      data: {
        status: ClaimStatus.PAYMENT_LINK_SENT,
        verifiedAt: new Date(),
        verifiedBy: vendorId,
      },
    });

    // Notify dashboard of status change
    this.eventsGateway.emitClaimStatusUpdate(vendorId, {
      claimId,
      status: ClaimStatus.PAYMENT_LINK_SENT,
    });

    return updated;
  }

  async getMetrics(vendorId: string, productId?: string) {
    const whereProduct = { vendorId, ...(productId && { id: productId }) };

    const [totalClaims, successClaims, products] = await Promise.all([
      this.prisma.claim.count({ where: { product: whereProduct } }),
      this.prisma.claim.count({
        where: { product: whereProduct, status: { not: ClaimStatus.EXPIRED } },
      }),
      this.prisma.product.findMany({
        where: whereProduct,
        select: { id: true, name: true, totalStock: true, availableStock: true, status: true },
      }),
    ]);

    return {
      totalClaims,
      successClaims,
      conversionRate: totalClaims > 0 ? (successClaims / totalClaims) * 100 : 0,
      products,
    };
  }
}
