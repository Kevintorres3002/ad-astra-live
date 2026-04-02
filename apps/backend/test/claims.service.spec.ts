import { Test, TestingModule } from '@nestjs/testing';
import { ClaimsService } from '../src/modules/claims/claims.service';
import { RedisService } from '../src/common/redis/redis.service';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { EventsGateway } from '../src/modules/gateway/events.gateway';
import { Platform } from '@prisma/client';

// ─── Mocks ───────────────────────────────────────────────────────────────────
const mockRedis = {
  acquireProductLock: jest.fn(),
  releaseProductLock: jest.fn(),
  incrementCounter: jest.fn(),
  recordLatency: jest.fn(),
};

const mockPrisma = {
  $transaction: jest.fn(),
  vendor: { findUnique: jest.fn() },
  product: { update: jest.fn() },
  socialUser: { upsert: jest.fn() },
  claim: { create: jest.fn(), findMany: jest.fn(), findFirst: jest.fn() },
};

const mockGateway = {
  emitWinnerAnnounced: jest.fn(),
  emitNewClaim: jest.fn(),
  emitClaimStatusUpdate: jest.fn(),
};

// ─── Tests ────────────────────────────────────────────────────────────────────
describe('ClaimsService', () => {
  let service: ClaimsService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ClaimsService,
        { provide: RedisService, useValue: mockRedis },
        { provide: PrismaService, useValue: mockPrisma },
        { provide: EventsGateway, useValue: mockGateway },
      ],
    }).compile();

    service = module.get<ClaimsService>(ClaimsService);
    jest.clearAllMocks();
  });

  describe('processClaim() — Locking Guarantee', () => {
    const mockAttempt = {
      productId: 'product-uuid-123',
      platform: Platform.TIKTOK,
      platformUserId: 'tiktok-user-001',
      handle: 'test_user',
      rawMessage: 'mío',
      sessionId: 'vendor-uuid-456',
    };

    it('should REJECT claim when Redis lock is NOT acquired (concurrent safety)', async () => {
      // Simulate lock held by another process
      mockRedis.acquireProductLock.mockResolvedValue(null);

      const result = await service.processClaim(mockAttempt);

      expect(result.success).toBe(false);
      expect(result.reason).toBe('LOCK_FAILED');
      // Transaction must NEVER be called if lock fails
      expect(mockPrisma.$transaction).not.toHaveBeenCalled();
    });

    it('should SUCCEED and release lock when claim is valid', async () => {
      const lockToken = 'lock-token-abc';
      mockRedis.acquireProductLock.mockResolvedValue(lockToken);
      mockRedis.releaseProductLock.mockResolvedValue(true);
      mockRedis.incrementCounter.mockResolvedValue(1);
      mockRedis.recordLatency.mockResolvedValue(undefined);

      // Simulate successful DB transaction
      mockPrisma.$transaction.mockImplementation(async (fn: any) => fn({
        $queryRaw: jest.fn().mockResolvedValue([{
          id: 'product-uuid-123',
          name: 'Test Product',
          availableStock: 1,
          status: 'LIVE_ACTIVE',
          vendorId: 'vendor-uuid-456',
        }]),
        vendor: {
          findUnique: jest.fn().mockResolvedValue({
            whatsappNumber: '+34612345678',
            settings: { whatsappMessageTemplate: null },
          }),
        },
        socialUser: {
          upsert: jest.fn().mockResolvedValue({ id: 'social-user-uuid' }),
        },
        claim: {
          create: jest.fn().mockResolvedValue({ id: 'claim-uuid-xyz' }),
        },
        product: {
          update: jest.fn().mockResolvedValue({}),
        },
      }));

      const result = await service.processClaim(mockAttempt);

      expect(result.success).toBe(true);
      expect(result.claimId).toBeDefined();
      expect(result.whatsAppLink).toContain('wa.me');
      expect(result.whatsAppLink).toContain('34612345678');

      // Lock MUST be released after success
      expect(mockRedis.releaseProductLock).toHaveBeenCalledWith(
        mockAttempt.productId,
        lockToken,
      );

      // Events MUST be emitted
      expect(mockGateway.emitWinnerAnnounced).toHaveBeenCalled();
      expect(mockGateway.emitNewClaim).toHaveBeenCalled();
    });

    it('should RELEASE lock even when transaction throws', async () => {
      const lockToken = 'lock-token-abc';
      mockRedis.acquireProductLock.mockResolvedValue(lockToken);
      mockRedis.releaseProductLock.mockResolvedValue(true);
      mockRedis.incrementCounter.mockResolvedValue(1);

      // Simulate DB failure mid-transaction
      mockPrisma.$transaction.mockRejectedValue(new Error('DB connection lost'));

      await expect(service.processClaim(mockAttempt)).rejects.toThrow('DB connection lost');

      // Lock MUST still be released in finally block
      expect(mockRedis.releaseProductLock).toHaveBeenCalledWith(
        mockAttempt.productId,
        lockToken,
      );
    });

    it('should return SOLD_OUT when product has 0 stock', async () => {
      const lockToken = 'lock-token-abc';
      mockRedis.acquireProductLock.mockResolvedValue(lockToken);
      mockRedis.releaseProductLock.mockResolvedValue(true);
      mockRedis.incrementCounter.mockResolvedValue(1);

      mockPrisma.$transaction.mockImplementation(async (fn: any) => fn({
        $queryRaw: jest.fn().mockResolvedValue([{
          id: 'product-uuid-123',
          name: 'Test Product',
          availableStock: 0, // Out of stock!
          status: 'LIVE_ACTIVE',
          vendorId: 'vendor-uuid-456',
        }]),
        product: { update: jest.fn().mockResolvedValue({}) },
      }));

      const result = await service.processClaim(mockAttempt);

      expect(result.success).toBe(false);
      expect(result.reason).toBe('SOLD_OUT');
    });

    it('should build correct WhatsApp link with template variables', async () => {
      const lockToken = 'lock-token-abc';
      mockRedis.acquireProductLock.mockResolvedValue(lockToken);
      mockRedis.releaseProductLock.mockResolvedValue(true);
      mockRedis.incrementCounter.mockResolvedValue(1);
      mockRedis.recordLatency.mockResolvedValue(undefined);

      const productName = 'Nike Air Jordan 1';
      const vendorNumber = '+34 612 345 678';

      mockPrisma.$transaction.mockImplementation(async (fn: any) => fn({
        $queryRaw: jest.fn().mockResolvedValue([{
          id: 'product-uuid-123',
          name: productName,
          availableStock: 2,
          status: 'LIVE_ACTIVE',
          vendorId: 'vendor-uuid-456',
        }]),
        vendor: {
          findUnique: jest.fn().mockResolvedValue({
            whatsappNumber: vendorNumber,
            settings: null,
          }),
        },
        socialUser: {
          upsert: jest.fn().mockResolvedValue({ id: 'social-user-uuid' }),
        },
        claim: {
          create: jest.fn().mockResolvedValue({ id: 'claim-uuid-xyz' }),
        },
        product: { update: jest.fn().mockResolvedValue({}) },
      }));

      const result = await service.processClaim(mockAttempt);

      expect(result.success).toBe(true);
      expect(result.whatsAppLink).toContain('34612345678'); // spaces stripped
      expect(result.whatsAppLink).toContain(encodeURIComponent(productName));
      expect(result.whatsAppLink).toContain('wa.me');
    });
  });

  describe('Concurrent Simulation', () => {
    it('should only allow 1 winner among 10 simultaneous attempts', async () => {
      let lockAcquired = false;

      // Simulate atomic lock — only first caller wins
      mockRedis.acquireProductLock.mockImplementation(async () => {
        if (!lockAcquired) {
          lockAcquired = true;
          return 'winning-token';
        }
        return null;
      });
      mockRedis.releaseProductLock.mockResolvedValue(true);
      mockRedis.incrementCounter.mockResolvedValue(1);
      mockRedis.recordLatency.mockResolvedValue(undefined);

      mockPrisma.$transaction.mockImplementation(async (fn: any) => fn({
        $queryRaw: jest.fn().mockResolvedValue([{
          id: 'product-uuid', name: 'Test', availableStock: 1,
          status: 'LIVE_ACTIVE', vendorId: 'vendor',
        }]),
        vendor: { findUnique: jest.fn().mockResolvedValue({ whatsappNumber: '+34600000000', settings: null }) },
        socialUser: { upsert: jest.fn().mockResolvedValue({ id: 'su' }) },
        claim: { create: jest.fn().mockResolvedValue({ id: 'claim-001' }) },
        product: { update: jest.fn().mockResolvedValue({}) },
      }));

      const attempts = Array.from({ length: 10 }, (_, i) =>
        service.processClaim({ ...mockAttempt, platformUserId: `user_${i}`, handle: `user_${i}` }),
      );

      const results = await Promise.all(attempts);
      const winners = results.filter((r) => r.success);

      expect(winners).toHaveLength(1);
      expect(results.filter((r) => r.reason === 'LOCK_FAILED')).toHaveLength(9);
    });
  });
});
