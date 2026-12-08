-- DropIndex
DROP INDEX "OfferRedemption_offerId_customerId_idx";

-- AlterTable
ALTER TABLE "Delivery" ADD COLUMN     "discountPaise" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "redemptionId" TEXT;

-- AlterTable
ALTER TABLE "Offer" ADD COLUMN     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "productId" TEXT;

-- AlterTable
ALTER TABLE "OfferRedemption" ADD COLUMN     "useNumber" INTEGER NOT NULL,
ALTER COLUMN "discountPaise" SET DEFAULT 0;

-- AlterTable
ALTER TABLE "PaymentOrder" ADD COLUMN     "bonusPaise" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "offerId" TEXT;

-- AlterTable
ALTER TABLE "WalletTransaction" ADD COLUMN     "savingPaise" INTEGER NOT NULL DEFAULT 0;

-- CreateIndex
CREATE UNIQUE INDEX "OfferRedemption_offerId_customerId_useNumber_key" ON "OfferRedemption"("offerId", "customerId", "useNumber");

-- AddForeignKey
ALTER TABLE "Delivery" ADD CONSTRAINT "Delivery_redemptionId_fkey" FOREIGN KEY ("redemptionId") REFERENCES "OfferRedemption"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentOrder" ADD CONSTRAINT "PaymentOrder_offerId_fkey" FOREIGN KEY ("offerId") REFERENCES "Offer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Offer" ADD CONSTRAINT "Offer_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE SET NULL ON UPDATE CASCADE;

