import { NestFactory } from '@nestjs/core';
import { ValidationPipe, VersioningType } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { IoAdapter } from '@nestjs/platform-socket.io';
import { AppModule } from './app.module';
import { createAdapter } from '@socket.io/redis-adapter';
import Redis from 'ioredis';
import { WinstonModule } from 'nest-winston';
import * as winston from 'winston';
import * as express from 'express';

async function bootstrap() {
  const logger = WinstonModule.createLogger({
    transports: [
      new winston.transports.Console({
        format: winston.format.combine(
          winston.format.timestamp(),
          winston.format.colorize(),
          winston.format.printf(({ timestamp, level, message, context, ...meta }) => {
            const ctx = context ? `[${context}]` : '';
            const metaStr = Object.keys(meta).length ? JSON.stringify(meta) : '';
            return `${timestamp} ${level} ${ctx} ${message} ${metaStr}`;
          }),
        ),
      }),
      new winston.transports.File({
        filename: 'logs/error.log',
        level: 'error',
        format: winston.format.combine(
          winston.format.timestamp(),
          winston.format.json(),
        ),
      }),
      new winston.transports.File({
        filename: 'logs/combined.log',
        format: winston.format.combine(
          winston.format.timestamp(),
          winston.format.json(),
        ),
      }),
    ],
  });

  const app = await NestFactory.create(AppModule, { logger });
  const configService = app.get(ConfigService);

  // ─── CORS ───────────────────────────────────────────────────────────────
  const corsOrigin = configService.get<string>('CORS_ORIGIN', 'http://localhost:3000,http://localhost:3002')
    .split(',')
    .map((o) => o.trim());

  app.enableCors({
    origin: corsOrigin,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-API-Key'],
    credentials: true,
  });

  // ─── GLOBAL PIPES ───────────────────────────────────────────────────────
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  // ─── API VERSIONING ─────────────────────────────────────────────────────
  app.enableVersioning({ type: VersioningType.URI });
  app.setGlobalPrefix('api');

  // ─── SERVE STATIC FILES (for uploaded images) ───────────────────────────
  app.use('/uploads', express.static('uploads'));

  // ─── SOCKET.IO REDIS ADAPTER ────────────────────────────────────────────
  const redisUrl = configService.get<string>('REDIS_URL', 'redis://localhost:6379');
  const pubClient = new Redis(redisUrl);
  const subClient = pubClient.duplicate();

  const redisAdapter = createAdapter(pubClient, subClient);
  app.useWebSocketAdapter(new RedisIoAdapter(app, redisAdapter));

  // ─── START ───────────────────────────────────────────────────────────────
  const port = configService.get<number>('PORT', 3001);
  await app.listen(port);

  logger.log(`🚀 Ad Astra Live Backend running on: http://localhost:${port}`, 'Bootstrap');
  logger.log(`📡 WebSocket ready for connections`, 'Bootstrap');
}

// Custom Redis IoAdapter
class RedisIoAdapter extends IoAdapter {
  private adapterConstructor: ReturnType<typeof createAdapter>;

  constructor(app: any, adapterConstructor: any) {
    super(app);
    this.adapterConstructor = adapterConstructor;
  }

  createIOServer(port: number, options?: any): any {
    const server = super.createIOServer(port, {
      ...options,
      cors: {
        origin: '*',
        methods: ['GET', 'POST'],
        credentials: true,
      },
      pingTimeout: 60000,
      pingInterval: 25000,
      transports: ['websocket', 'polling'],
    });
    server.adapter(this.adapterConstructor);
    return server;
  }
}

bootstrap();