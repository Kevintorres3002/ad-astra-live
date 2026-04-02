import {
  Controller, Get, Post, Param, Query,
  UseGuards, ParseUUIDPipe, HttpCode, HttpStatus,
} from '@nestjs/common';
import { ClaimsService } from './claims.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentVendor } from '../auth/decorators/current-vendor.decorator';

@Controller({ path: 'claims', version: '1' })
@UseGuards(JwtAuthGuard)
export class ClaimsController {
  constructor(private readonly claimsService: ClaimsService) {}

  @Get()
  findAll(
    @CurrentVendor('id') vendorId: string,
    @Query('status') status?: string,
    @Query('productId') productId?: string,
  ) {
    return this.claimsService.findAll(vendorId, {
      status: status as any,
      productId,
    });
  }

  @Get('metrics')
  metrics(
    @CurrentVendor('id') vendorId: string,
    @Query('productId') productId?: string,
  ) {
    return this.claimsService.getMetrics(vendorId, productId);
  }

  @Get(':id')
  findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentVendor('id') vendorId: string,
  ) {
    return this.claimsService.findOne(id, vendorId);
  }

  @Post(':id/verify')
  @HttpCode(HttpStatus.OK)
  verify(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentVendor('id') vendorId: string,
  ) {
    return this.claimsService.verifyClaim(id, vendorId);
  }
}
