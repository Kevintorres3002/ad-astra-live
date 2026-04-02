import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventsGateway } from '../gateway/events.gateway';
import { ClaimsService, ClaimAttempt } from '../claims/claims.service';
import { RedisService } from '../../common/redis/redis.service';
import { PrismaService } from '../../common/prisma/prisma.service';
import { Platform, ProductStatus } from '@prisma/client';

interface ActiveSession {
  vendorId: string;
  platform: Platform;
  roomId: string;
  connector: any;
  isConnected: boolean;
  retryCount: number;
  retryTimer?: NodeJS.Timeout;
  activeProductId?: string;
  settings: {
    keywords: string[];
    minReplyIntervalMs: number;
    autoReplyTemplate: string;
    whatsappNumber: string;
  };
  lastReplyTimestamp: number;
}

@Injectable()
export class SocialEngineService {
  private readonly logger = new Logger(SocialEngineService.name);
  private sessions = new Map<string, ActiveSession>(); // vendorId → session
  private readonly MAX_RETRY_ATTEMPTS = 10;
  private readonly BASE_RETRY_DELAY_MS = 1000;

  constructor(
    private readonly claimsService: ClaimsService,
    private readonly eventsGateway: EventsGateway,
    private readonly redis: RedisService,
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {}

  // ─── Session Management ───────────────────────────────────────────────────

  async startSession(vendorId: string, roomId: string, platform: Platform = Platform.TIKTOK): Promise<void> {
    if (this.sessions.has(vendorId)) {
      this.logger.warn(`Session already active for vendor ${vendorId}, stopping previous`);
      await this.stopSession(vendorId);
    }

    // Load vendor settings
    const vendor = await this.prisma.vendor.findUnique({
      where: { id: vendorId },
      include: { settings: true },
    });

    if (!vendor) throw new Error(`Vendor ${vendorId} not found`);

    const session: ActiveSession = {
      vendorId,
      platform,
      roomId,
      connector: null,
      isConnected: false,
      retryCount: 0,
      activeProductId: undefined,
      settings: {
        keywords: vendor.settings?.claimKeywords ?? ['mío', 'lo quiero', 'mio'],
        minReplyIntervalMs: vendor.settings?.minReplyIntervalMs ?? 3000,
        autoReplyTemplate: vendor.settings?.autoReplyTemplate ?? '@{handle} ¡Felicidades! Es tuyo 🎉 Gestiona tu compra aquí: {link}',
        whatsappNumber: vendor.whatsappNumber,
      },
      lastReplyTimestamp: 0,
    };

    this.sessions.set(vendorId, session);
    await this.connect(session);
  }

  async stopSession(vendorId: string): Promise<void> {
    const session = this.sessions.get(vendorId);
    if (!session) return;

    if (session.retryTimer) {
      clearTimeout(session.retryTimer);
    }

    if (session.connector) {
      try {
        await session.connector.disconnect();
      } catch (e) {
        this.logger.warn(`Error disconnecting session for ${vendorId}: ${e.message}`);
      }
    }

    this.sessions.delete(vendorId);
    this.logger.log(`Session stopped for vendor ${vendorId}`);
  }

  setActiveProduct(vendorId: string, productId: string | undefined): void {
    const session = this.sessions.get(vendorId);
    if (session) {
      session.activeProductId = productId;
      this.logger.log(`Active product set for vendor ${vendorId}: ${productId ?? 'none'}`);
    }
  }

  isSessionActive(vendorId: string): boolean {
    const session = this.sessions.get(vendorId);
    return session?.isConnected ?? false;
  }

  // ─── Connection Logic ─────────────────────────────────────────────────────

  private async connect(session: ActiveSession): Promise<void> {
    try {
      this.logger.log(`Connecting to ${session.platform} room: ${session.roomId}`);

      if (session.platform === Platform.TIKTOK) {
        await this.connectTikTok(session);
      } else {
        this.logger.warn(`Platform ${session.platform} not yet supported in v1.0`);
      }
    } catch (error) {
      this.logger.error(`Connection failed for vendor ${session.vendorId}: ${error.message}`);
      this.scheduleReconnect(session);
    }
  }

  private async connectTikTok(session: ActiveSession): Promise<void> {
    // Dynamic import to handle potential library absence gracefully
    let TikTokLiveConnector: any;
    try {
      const module = await import('tiktok-live-connector');
      TikTokLiveConnector = module.WebcastPushConnection;
    } catch (e) {
      this.logger.error('tiktok-live-connector not installed. Run: npm install tiktok-live-connector');
      throw new Error('TikTok connector library not available');
    }

    const connector = new TikTokLiveConnector(session.roomId, {
      processInitialData: false,
      enableWebsocketUpgrade: true,
      requestPollingIntervalMs: 2000,
      clientParams: {},
      requestHeaders: {},
    });

    session.connector = connector;

    // ── Event: Connected ───────────────────────────────────────────────────
    connector.on('connected', (state: any) => {
      session.isConnected = true;
      session.retryCount = 0;
      this.logger.log(`TikTok CONNECTED: vendor=${session.vendorId} room=${session.roomId}`);
      this.eventsGateway.emitSocialConnected(session.vendorId, {
        platform: 'TIKTOK',
        roomId: session.roomId,
      });
    });

    // ── Event: Disconnected ────────────────────────────────────────────────
    connector.on('disconnected', () => {
      session.isConnected = false;
      this.logger.warn(`TikTok DISCONNECTED: vendor=${session.vendorId}`);
      this.eventsGateway.emitSocialDisconnected(session.vendorId, {
        platform: 'TIKTOK',
        reason: 'Remote disconnect',
      });
      this.scheduleReconnect(session);
    });

    // ── Event: Error ───────────────────────────────────────────────────────
    connector.on('error', (err: Error) => {
      this.logger.error(`TikTok error for vendor ${session.vendorId}: ${err.message}`);
    });

    // ── Event: Chat Message (THE CORE LISTENER) ────────────────────────────
    connector.on('chat', (data: TikTokChatData) => {
      this.processChatMessage(session, data);
    });

    // ── Event: StreamEnd ───────────────────────────────────────────────────
    connector.on('streamEnd', () => {
      session.isConnected = false;
      this.logger.log(`TikTok stream ended for vendor ${session.vendorId}`);
      this.eventsGateway.emitSocialDisconnected(session.vendorId, {
        platform: 'TIKTOK',
        reason: 'Stream ended',
      });
    });

    await connector.connect();
  }

  // ─── Reconnection with Exponential Backoff ────────────────────────────────

  private scheduleReconnect(session: ActiveSession): void {
    if (session.retryCount >= this.MAX_RETRY_ATTEMPTS) {
      this.logger.error(
        `Max reconnection attempts (${this.MAX_RETRY_ATTEMPTS}) reached for vendor ${session.vendorId}. Giving up.`,
      );
      this.eventsGateway.emitSocialDisconnected(session.vendorId, {
        platform: session.platform,
        reason: 'Max reconnection attempts reached',
      });
      return;
    }

    session.retryCount++;
    // Exponential backoff: 1s, 2s, 4s, 8s, 16s, 32s... (max 60s)
    const delayMs = Math.min(
      this.BASE_RETRY_DELAY_MS * Math.pow(2, session.retryCount - 1),
      60000,
    );

    this.logger.log(
      `Scheduling reconnect attempt ${session.retryCount}/${this.MAX_RETRY_ATTEMPTS} in ${delayMs}ms for vendor ${session.vendorId}`,
    );

    this.eventsGateway.emitSocialReconnecting(session.vendorId, {
      platform: session.platform,
      attempt: session.retryCount,
      nextRetryMs: delayMs,
    });

    session.retryTimer = setTimeout(async () => {
      if (this.sessions.has(session.vendorId)) {
        await this.connect(session);
      }
    }, delayMs);
  }

  // ─── Message Processing (NLP + Claim Detection) ──────────────────────────

  private async processChatMessage(session: ActiveSession, data: TikTokChatData): Promise<void> {
    // No active product = don't process
    if (!session.activeProductId) return;
    if (!session.isConnected) return;

    const message = data.comment?.toLowerCase().trim() ?? '';
    if (!message) return;

    // Keyword detection (case-insensitive, normalize unicode)
    const normalizedMessage = this.normalizeText(message);
    const isClaimAttempt = session.settings.keywords.some((kw) =>
      normalizedMessage.includes(this.normalizeText(kw)),
    );

    if (!isClaimAttempt) return;

    this.logger.debug(
      `KEYWORD_MATCH: user=@${data.uniqueId} msg="${data.comment}" product=${session.activeProductId}`,
    );

    // ── Fire the claim ─────────────────────────────────────────────────────
    const attempt: ClaimAttempt = {
      productId: session.activeProductId,
      platform: session.platform,
      platformUserId: data.userId?.toString() ?? data.uniqueId,
      handle: data.uniqueId,
      displayName: data.nickname,
      rawMessage: data.comment,
      sessionId: session.vendorId,
    };

    try {
      const result = await this.claimsService.processClaim(attempt);

      if (result.success) {
        // ── AUTO-REPLY (with flood protection) ──────────────────────────
        await this.sendAutoReply(session, data.uniqueId, result.whatsAppLink!);
      }
    } catch (error) {
      this.logger.error(`Claim processing error: ${error.message}`, error.stack);
    }
  }

  private async sendAutoReply(
    session: ActiveSession,
    handle: string,
    whatsAppLink: string,
  ): Promise<void> {
    const now = Date.now();
    const timeSinceLastReply = now - session.lastReplyTimestamp;

    // Flood protection: respect minimum interval
    if (timeSinceLastReply < session.settings.minReplyIntervalMs) {
      this.logger.debug(
        `Auto-reply throttled: ${timeSinceLastReply}ms < ${session.settings.minReplyIntervalMs}ms minimum`,
      );
      return;
    }

    const message = session.settings.autoReplyTemplate
      .replace('{handle}', `@${handle}`)
      .replace('{link}', whatsAppLink);

    try {
      if (session.connector?.sendMessage) {
        await session.connector.sendMessage(message);
        session.lastReplyTimestamp = now;
        this.logger.log(`AUTO_REPLY sent to @${handle}`);
      } else {
        this.logger.warn('Auto-reply not available: connector does not support sendMessage');
      }
    } catch (error) {
      this.logger.error(`Auto-reply failed for @${handle}: ${error.message}`);
    }
  }

  // ─── Text Normalization ───────────────────────────────────────────────────

  private normalizeText(text: string): string {
    return text
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '') // Remove diacritics (mío → mio)
      .trim();
  }

  // ─── Status ───────────────────────────────────────────────────────────────

  getSessionStatus(vendorId: string) {
    const session = this.sessions.get(vendorId);
    if (!session) return null;
    return {
      vendorId: session.vendorId,
      platform: session.platform,
      roomId: session.roomId,
      isConnected: session.isConnected,
      retryCount: session.retryCount,
      activeProductId: session.activeProductId,
    };
  }

  getAllSessions() {
    return Array.from(this.sessions.values()).map((s) => this.getSessionStatus(s.vendorId));
  }
}

// ─── TikTok Types ─────────────────────────────────────────────────────────────
interface TikTokChatData {
  userId: string | number;
  uniqueId: string;
  nickname: string;
  comment: string;
  followRole?: number;
  userBadges?: any[];
}
