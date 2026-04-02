-- DropForeignKey
ALTER TABLE "claims" DROP CONSTRAINT "claims_productId_fkey";

-- DropForeignKey
ALTER TABLE "claims" DROP CONSTRAINT "claims_socialUserId_fkey";

-- DropForeignKey
ALTER TABLE "live_products" DROP CONSTRAINT "live_products_productId_fkey";

-- AlterTable
ALTER TABLE "vendor_settings" ALTER COLUMN "whatsappMessageTemplate" SET DEFAULT '¡Hola! Quiero comprar el producto "{productName}" que gané en el live de {platform}.
Mi ID de adjudicación es: {claimId}.
Mi usuario es: @{handle}';

-- AddForeignKey
ALTER TABLE "live_products" ADD CONSTRAINT "live_products_productId_fkey" FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "claims" ADD CONSTRAINT "claims_productId_fkey" FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "claims" ADD CONSTRAINT "claims_socialUserId_fkey" FOREIGN KEY ("socialUserId") REFERENCES "social_users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
