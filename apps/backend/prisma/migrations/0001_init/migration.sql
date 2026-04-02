-- CreateEnum
CREATE TYPE "Platform" AS ENUM ('TIKTOK', 'INSTAGRAM');

-- CreateEnum
CREATE TYPE "ProductStatus" AS ENUM ('IDLE', 'LIVE_ACTIVE', 'SOLD_OUT', 'PAUSED');

-- CreateEnum
CREATE TYPE "ClaimStatus" AS ENUM ('RESERVED', 'PAYMENT_LINK_SENT', 'VERIFIED', 'EXPIRED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "LiveSessionStatus" AS ENUM ('ACTIVE', 'ENDED', 'PAUSED');

-- CreateTable
CREATE TABLE "vendors" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "whatsappNumber" TEXT NOT NULL,
    "platform" "Platform" NOT NULL DEFAULT 'TIKTOK',
    "tiktokHandle" TEXT,
    "instagramHandle" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "vendors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vendor_settings" (
    "id" TEXT NOT NULL,
    "vendorId" TEXT NOT NULL,
    "autoReplyTemplate" TEXT NOT NULL DEFAULT '@{handle} ¡Felicidades! Es tuyo 🎉 Gestiona tu compra aquí: {link}',
    "claimKeywords" TEXT[] DEFAULT ARRAY['mío', 'lo quiero', 'mio', 'quiero', 'MIOOO', 'MIO']::TEXT[],
    "minReplyIntervalMs" INTEGER NOT NULL DEFAULT 3000,
    "overlayDurationMs" INTEGER NOT NULL DEFAULT 5000,
    "confettiEnabled" BOOLEAN NOT NULL DEFAULT true,
    "soundEnabled" BOOLEAN NOT NULL DEFAULT true,
    "whatsappMessageTemplate" TEXT NOT NULL DEFAULT '¡Hola! Quiero comprar el producto "{productName}" que gané en el live de {platform}.\nMi ID de adjudicación es: {claimId}.\nMi usuario es: @{handle}',

    CONSTRAINT "vendor_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "products" (
    "id" TEXT NOT NULL,
    "vendorId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "price" DOUBLE PRECISION NOT NULL,
    "totalStock" INTEGER NOT NULL,
    "availableStock" INTEGER NOT NULL,
    "status" "ProductStatus" NOT NULL DEFAULT 'IDLE',
    "keywords" TEXT[],
    "imageUrl" TEXT,
    "sku" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "products_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "live_sessions" (
    "id" TEXT NOT NULL,
    "vendorId" TEXT NOT NULL,
    "platform" "Platform" NOT NULL,
    "roomId" TEXT,
    "status" "LiveSessionStatus" NOT NULL DEFAULT 'ACTIVE',
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" TIMESTAMP(3),

    CONSTRAINT "live_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "live_products" (
    "id" TEXT NOT NULL,
    "liveSessionId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "activatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deactivatedAt" TIMESTAMP(3),
    "order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "live_products_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "social_users" (
    "id" TEXT NOT NULL,
    "platform" "Platform" NOT NULL,
    "platformUserId" TEXT NOT NULL,
    "handle" TEXT NOT NULL,
    "displayName" TEXT,
    "profilePictureUrl" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "social_users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "claims" (
    "id" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "socialUserId" TEXT NOT NULL,
    "status" "ClaimStatus" NOT NULL DEFAULT 'RESERVED',
    "serverTimestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "claimedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "whatsAppMessageSent" BOOLEAN NOT NULL DEFAULT false,
    "whatsAppLink" TEXT,
    "rawMessage" TEXT,
    "platform" "Platform" NOT NULL,
    "verifiedAt" TIMESTAMP(3),
    "verifiedBy" TEXT,
    "notes" TEXT,
    "expiresAt" TIMESTAMP(3),

    CONSTRAINT "claims_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "session_metrics" (
    "id" TEXT NOT NULL,
    "liveSessionId" TEXT NOT NULL,
    "totalClaims" INTEGER NOT NULL DEFAULT 0,
    "successfulClaims" INTEGER NOT NULL DEFAULT 0,
    "failedClaims" INTEGER NOT NULL DEFAULT 0,
    "avgLatencyMs" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "peakClaimsPerSec" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "session_metrics_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "vendors_email_key" ON "vendors"("email");
CREATE UNIQUE INDEX "vendor_settings_vendorId_key" ON "vendor_settings"("vendorId");
CREATE UNIQUE INDEX "social_users_platform_platformUserId_key" ON "social_users"("platform", "platformUserId");

-- CreateIndex (Performance)
CREATE INDEX "products_vendorId_idx" ON "products"("vendorId");
CREATE INDEX "products_status_idx" ON "products"("status");
CREATE INDEX "live_sessions_vendorId_idx" ON "live_sessions"("vendorId");
CREATE INDEX "live_sessions_status_idx" ON "live_sessions"("status");
CREATE INDEX "live_products_liveSessionId_idx" ON "live_products"("liveSessionId");
CREATE INDEX "social_users_platform_handle_idx" ON "social_users"("platform", "handle");
CREATE INDEX "claims_productId_idx" ON "claims"("productId");
CREATE INDEX "claims_socialUserId_idx" ON "claims"("socialUserId");
CREATE INDEX "claims_status_idx" ON "claims"("status");
CREATE INDEX "claims_serverTimestamp_idx" ON "claims"("serverTimestamp");
CREATE INDEX "session_metrics_liveSessionId_idx" ON "session_metrics"("liveSessionId");

-- AddForeignKey
ALTER TABLE "vendor_settings" ADD CONSTRAINT "vendor_settings_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "vendors"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "products" ADD CONSTRAINT "products_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "vendors"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "live_sessions" ADD CONSTRAINT "live_sessions_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "vendors"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "live_products" ADD CONSTRAINT "live_products_liveSessionId_fkey" FOREIGN KEY ("liveSessionId") REFERENCES "live_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "live_products" ADD CONSTRAINT "live_products_productId_fkey" FOREIGN KEY ("productId") REFERENCES "products"("id") ON UPDATE CASCADE;
ALTER TABLE "claims" ADD CONSTRAINT "claims_productId_fkey" FOREIGN KEY ("productId") REFERENCES "products"("id") ON UPDATE CASCADE;
ALTER TABLE "claims" ADD CONSTRAINT "claims_socialUserId_fkey" FOREIGN KEY ("socialUserId") REFERENCES "social_users"("id") ON UPDATE CASCADE;
