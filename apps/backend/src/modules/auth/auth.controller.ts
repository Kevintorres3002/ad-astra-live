import {
  Controller,
  Post,
  Get,
  Patch,
  Body,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { CurrentVendor } from './decorators/current-vendor.decorator';
import { IsEmail, IsString, MinLength, IsMobilePhone, IsOptional } from 'class-validator';

class RegisterDto {
  @IsEmail() email: string;
  @IsString() @MinLength(8) password: string;
  @IsString() @MinLength(2) displayName: string;
  @IsString() whatsappNumber: string;
}

class LoginDto {
  @IsEmail() email: string;
  @IsString() password: string;
}

class UpdateSettingsDto {
  @IsOptional() @IsString() autoReplyTemplate?: string;
  @IsOptional() claimKeywords?: string[];
  @IsOptional() minReplyIntervalMs?: number;
  @IsOptional() overlayDurationMs?: number;
  @IsOptional() confettiEnabled?: boolean;
  @IsOptional() whatsappMessageTemplate?: string;
}

@Controller({ path: 'auth', version: '1' })
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register')
  @HttpCode(HttpStatus.CREATED)
  register(@Body() dto: RegisterDto) {
    return this.authService.register(dto);
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  login(@Body() dto: LoginDto) {
    return this.authService.login(dto);
  }

  @Get('profile')
  @UseGuards(JwtAuthGuard)
  profile(@CurrentVendor('id') vendorId: string) {
    return this.authService.getProfile(vendorId);
  }

  @Patch('settings')
  @UseGuards(JwtAuthGuard)
  updateSettings(
    @CurrentVendor('id') vendorId: string,
    @Body() dto: UpdateSettingsDto,
  ) {
    return this.authService.updateSettings(vendorId, dto);
  }
}
