export interface PricedItem {
  quantity: number;
  unitPricePaise: number;
}

/** The items at their frozen prices, before any offer. */
export const itemsTotal = (items: PricedItem[]) => items.reduce((sum, i) => sum + i.quantity * i.unitPricePaise, 0);

/** What a stop costs the customer: its items, less the intro-price discount taken off when it locked. */
export const stopCharge = (stop: { items: PricedItem[]; discountPaise?: number }) => itemsTotal(stop.items) - (stop.discountPaise ?? 0);
