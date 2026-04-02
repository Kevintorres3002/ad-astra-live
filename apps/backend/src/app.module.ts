import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import { ScheduleModule } from '@nestjs/schedule';
import { TerminusModule } from '@nestjs/terminus';
import { PrismaModule } from './common/prisma/prisma.module';
import { RedisModule } from './common/redis/redis.module';
import { AuthModule } from './modules/auth/auth.module';
import { ProductsModule } from './modules/products/products.module';
import { ClaimsModule } from './modules/claims/claims.module';
import { SocialModule } from './modules/social/social.module';
import { GatewayModule } from './modules/gateway/gateway.module';
import { HealthController } from './health.controller';

@Module({
  imports: [
    // ─── Configuration ───────────────────────────────────────────────────
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env.local', '.env'],
    }),

    // ─── Rate Limiting ───────────────────────────────────────────────────
    ThrottlerModule.forRoot([
      {
        name: 'short',
        ttl: 1000,
        limit: 20,
      },
      {
        name: 'medium',
        ttl: 10000,
        limit: 100,
      },
    ]),

    // ─── Scheduling ──────────────────────────────────────────────────────
    ScheduleModule.forRoot(),

    // ─── Health Checks ───────────────────────────────────────────────────
    TerminusModule,

    // ─── Infrastructure ──────────────────────────────────────────────────
    PrismaModule,
    RedisModule,

    // ─── Feature Modules ─────────────────────────────────────────────────
    AuthModule,
    ProductsModule,
    ClaimsModule,
    SocialModule,
    GatewayModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
