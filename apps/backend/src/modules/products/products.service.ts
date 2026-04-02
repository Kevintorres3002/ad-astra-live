import {
  Injectable,
  Logger,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { EventsGateway } from '../gateway/events.gateway';
import { SocialEngineService } from '../social/social-engine.service';
import { ProductStatus, Prisma } from '@prisma/client';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';

@Injectable()
export class ProductsService {
  private readonly logger = new Logger(ProductsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly eventsGateway: EventsGateway,
    private readonly socialEngine: SocialEngineService,
  ) {}

  async create(vendorId: string, dto: CreateProductDto) {
    return this.prisma.product.create({
      data: {
        vendorId,
        name: dto.name,
        description: dto.description,
        price: dto.price,
        totalStock: dto.stock,
        availableStock: dto.stock,
        keywords: dto.keywords ?? ['mío', 'lo quiero', 'mio'],
        imageUrl: dto.imageUrl,
        sku: dto.sku,
        status: ProductStatus.IDLE,
      },
    });
  }

  async findAll(vendorId: string, status?: ProductStatus) {
    return this.prisma.product.findMany({
      where: { vendorId, ...(status && { status }) },
      include: {
        _count: { select: { claims: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(id: string, vendorId: string) {
    const product = await this.prisma.product.findFirst({
      where: { id, vendorId },
      include: {
        claims: {
          include: { socialUser: true },
          orderBy: { serverTimestamp: 'desc' },
          take: 20,
        },
      },
    });
    if (!product) throw new NotFoundException('Product not found');
    return product;
  }

  async update(id: string, vendorId: string, dto: UpdateProductDto) {
    await this.findOne(id, vendorId);

    return this.prisma.product.update({
      where: { id },
      data: {
        ...(dto.name && { name: dto.name }),
        ...(dto.description !== undefined && { description: dto.description }),
        ...(dto.price !== undefined && { price: dto.price }),
        ...(dto.imageUrl !== undefined && { imageUrl: dto.imageUrl }),
        ...(dto.sku !== undefined && { sku: dto.sku }),
        ...(dto.keywords && { keywords: dto.keywords }),
      },
    });
  }

  async remove(id: string, vendorId: string) {
    const product = await this.findOne(id, vendorId);
    if (product.status === ProductStatus.LIVE_ACTIVE) {
      throw new ConflictException('Cannot delete a product that is currently live. Deactivate it first.');
    }
    return this.prisma.product.delete({ where: { id } });
  }

  // ─── LIVE ACTIVATION ──────────────────────────────────────────────────────

  async activateProduct(productId: string, vendorId: string): Promise<any> {
    const product = await this.findOne(productId, vendorId);

    if (product.status === ProductStatus.LIVE_ACTIVE) {
      throw new ConflictException('Product is already live');
    }
    if (product.status === ProductStatus.SOLD_OUT) {
      throw new BadRequestException('Cannot activate a sold-out product');
    }
    if (product.availableStock <= 0) {
      throw new BadRequestException('Cannot activate product with no stock');
    }

    // Deactivate any currently active product for this vendor
    const currentActive = await this.prisma.product.findFirst({
      where: { vendorId, status: ProductStatus.LIVE_ACTIVE },
    });

    if (currentActive) {
      await this.deactivateProduct(currentActive.id, vendorId);
    }

    const updated = await this.prisma.product.update({
      where: { id: productId },
      data: { status: ProductStatus.LIVE_ACTIVE },
    });

    // Tell Social Engine to listen for claims on this product
    this.socialEngine.setActiveProduct(vendorId, productId);

    // Notify overlay and dashboard
    this.eventsGateway.emitProductActivated(vendorId, {
      productId,
      productName: product.name,
      stock: product.availableStock,
    });

    this.logger.log(`PRODUCT_ACTIVATED: ${productId} "${product.name}" for vendor ${vendorId}`);
    return updated;
  }

  async deactivateProduct(productId: string, vendorId: string): Promise<any> {
    const product = await this.findOne(productId, vendorId);

    if (product.status === ProductStatus.IDLE || product.status === ProductStatus.PAUSED) {
      return product; // Already inactive
    }

    const updated = await this.prisma.product.update({
      where: { id: productId },
      data: { status: ProductStatus.IDLE },
    });

    // Tell Social Engine to stop listening for this product
    this.socialEngine.setActiveProduct(vendorId, undefined);

    this.eventsGateway.emitProductDeactivated(vendorId, {
      productId,
      productName: product.name,
    });

    this.logger.log(`PRODUCT_DEACTIVATED: ${productId} for vendor ${vendorId}`);
    return updated;
  }

  async restockProduct(productId: string, vendorId: string, additionalStock: number) {
    const product = await this.findOne(productId, vendorId);

    return this.prisma.product.update({
      where: { id: productId },
      data: {
        totalStock: { increment: additionalStock },
        availableStock: { increment: additionalStock },
        status: product.status === ProductStatus.SOLD_OUT ? ProductStatus.IDLE : product.status,
      },
    });
  }
}
