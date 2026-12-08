-- CreateIndex
CREATE INDEX "Customer_riderId_routeOrder_idx" ON "Customer"("riderId", "routeOrder");

-- CreateIndex
CREATE INDEX "Delivery_status_date_idx" ON "Delivery"("status", "date");

-- CreateIndex
CREATE INDEX "DeliveryItem_deliveryId_idx" ON "DeliveryItem"("deliveryId");

-- CreateIndex
CREATE INDEX "DeliveryItem_productId_idx" ON "DeliveryItem"("productId");

-- CreateIndex
CREATE INDEX "OfferRedemption_customerId_idx" ON "OfferRedemption"("customerId");

-- CreateIndex
CREATE INDEX "Pause_subscriptionId_idx" ON "Pause"("subscriptionId");

-- CreateIndex
CREATE INDEX "PaymentOrder_customerId_idx" ON "PaymentOrder"("customerId");

-- CreateIndex
CREATE INDEX "RiderAction_receivedAt_idx" ON "RiderAction"("receivedAt");

-- CreateIndex
CREATE INDEX "Subscription_customerId_idx" ON "Subscription"("customerId");

