import {
  Controller, Post, Get, Body,
  UseGuards, HttpCode, HttpStatus,
} from '@nestjs/common';
import { SocialEngineService } from './social-engine.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentVendor } from '../auth/decorators/current-vendor.decorator';
import { Platform } from '@prisma/client';
import { IsString, IsOptional, IsEnum } from 'class-validator';

class StartSessionDto {
  @IsString() roomId: string;
  @IsOptional() @IsEnum(Platform) platform?: Platform;
}

@Controller({ path: 'social', version: '1' })
@UseGuards(JwtAuthGuard)
export class SocialController {
  constructor(private readonly socialEngine: SocialEngineService) {}

  @Post('session/start')
  @HttpCode(HttpStatus.OK)
  async startSession(
    @CurrentVendor('id') vendorId: string,
    @Body() dto: StartSessionDto,
  ) {
    await this.socialEngine.startSession(
      vendorId,
      dto.roomId,
      dto.platform ?? Platform.TIKTOK,
    );
    return {
      success: true,
      message: 'Session starting — connecting to live chat',
      sessionId: vendorId,
    };
  }

  @Post('session/stop')
  @HttpCode(HttpStatus.OK)
  async stopSession(@CurrentVendor('id') vendorId: string) {
    await this.socialEngine.stopSession(vendorId);
    return { success: true, message: 'Session stopped' };
  }

  @Get('session/status')
  getStatus(@CurrentVendor('id') vendorId: string) {
    const status = this.socialEngine.getSessionStatus(vendorId);
    return status ?? { isConnected: false, message: 'No active session' };
  }
}
