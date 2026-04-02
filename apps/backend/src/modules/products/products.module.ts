import { Module } from '@nestjs/common';
import { ProductsService } from './products.service';
import { ProductsController } from './products.controller';
import { GatewayModule } from '../gateway/gateway.module';
import { SocialModule } from '../social/social.module';

@Module({
  imports: [GatewayModule, SocialModule],
  providers: [ProductsService],
  controllers: [ProductsController],
  exports: [ProductsService],
})
export class ProductsModule {}
