import { Injectable, UnauthorizedException, ConflictException, Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../common/prisma/prisma.service';
import * as bcrypt from 'bcrypt';

export interface LoginDto {
  email: string;
  password: string;
}

export interface RegisterDto extends LoginDto {
  displayName: string;
  whatsappNumber: string;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly SALT_ROUNDS = 12;

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  async register(dto: RegisterDto) {
    const existing = await this.prisma.vendor.findUnique({ where: { email: dto.email } });
    if (existing) throw new ConflictException('Email already registered');

    const passwordHash = await bcrypt.hash(dto.password, this.SALT_ROUNDS);

    const vendor = await this.prisma.vendor.create({
      data: {
        email: dto.email,
        passwordHash,
        displayName: dto.displayName,
        whatsappNumber: dto.whatsappNumber,
        settings: {
          create: {}, // Default settings
        },
      },
      select: {
        id: true,
        email: true,
        displayName: true,
        whatsappNumber: true,
        createdAt: true,
      },
    });

    this.logger.log(`New vendor registered: ${vendor.email}`);
    const tokens = await this.generateTokens(vendor.id, vendor.email);
    return { vendor, ...tokens };
  }

  async login(dto: LoginDto) {
    const vendor = await this.prisma.vendor.findUnique({ where: { email: dto.email } });
    if (!vendor) throw new UnauthorizedException('Invalid credentials');

    const passwordValid = await bcrypt.compare(dto.password, vendor.passwordHash);
    if (!passwordValid) throw new UnauthorizedException('Invalid credentials');

    this.logger.log(`Vendor logged in: ${vendor.email}`);
    const tokens = await this.generateTokens(vendor.id, vendor.email);
    return {
      vendor: {
        id: vendor.id,
        email: vendor.email,
        displayName: vendor.displayName,
        whatsappNumber: vendor.whatsappNumber,
      },
      ...tokens,
    };
  }

  async getProfile(vendorId: string) {
    return this.prisma.vendor.findUnique({
      where: { id: vendorId },
      select: {
        id: true,
        email: true,
        displayName: true,
        whatsappNumber: true,
        platform: true,
        tiktokHandle: true,
        instagramHandle: true,
        settings: true,
        createdAt: true,
      },
    });
  }

  async updateSettings(vendorId: string, settings: Partial<any>) {
    return this.prisma.vendorSettings.upsert({
      where: { vendorId },
      create: { vendorId, ...settings },
      update: settings,
    });
  }

  private async generateTokens(vendorId: string, email: string) {
    const payload = { sub: vendorId, email };
    const accessToken = await this.jwtService.signAsync(payload, {
      expiresIn: this.configService.get('JWT_EXPIRES_IN', '7d'),
    });
    return { accessToken };
  }

  async validateVendor(vendorId: string) {
    return this.prisma.vendor.findUnique({
      where: { id: vendorId },
      select: { id: true, email: true, displayName: true, whatsappNumber: true },
    });
  }
}
