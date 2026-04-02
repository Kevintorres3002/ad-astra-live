// social.module.ts
import { Module } from '@nestjs/common';
import { SocialEngineService } from './social-engine.service';
import { SocialController } from './social.controller';
import { GatewayModule } from '../gateway/gateway.module';
import { ClaimsModule } from '../claims/claims.module';

@Module({
  imports: [GatewayModule, ClaimsModule],
  providers: [SocialEngineService],
  controllers: [SocialController],
  exports: [SocialEngineService],
})
export class SocialModule {}
