import { stopCharge } from './price.js';

export interface DemandStop {
  customerId: string;
  items: { productId: string; quantity: number; unitPricePaise: number }[];
  /** Taken off by an intro price. */
  discountPaise?: number;
  /** Not sent out because the wallet could not pay for it. */
  lowBalance: boolean;
}

export interface DemandLine {
  productId: string;
  quantity: number;
  /** How many customers get this product. */
  customers: number;
}

export interface DemandSheet {
  /** What to procure and pack: orders that will be sent out. */
  lines: DemandLine[];
  stops: number;
  /** Value of the orders that will be sent out, at their prices less offers. */
  totalPaise: number;
  /** Ordered but held back for low balance: not packed, shown so the dairy can follow up. */
  heldBack: DemandLine[];
  heldBackStops: number;
}

function addUp(stops: DemandStop[]): DemandLine[] {
  const lines = new Map<string, DemandLine>();
  for (const stop of stops) {
    for (const item of stop.items) {
      if (item.quantity <= 0) continue;
      const line = lines.get(item.productId) ?? { productId: item.productId, quantity: 0, customers: 0 };
      line.quantity += item.quantity;
      line.customers += 1;
      lines.set(item.productId, line);
    }
  }
  return [...lines.values()];
}

/** The dairy's procurement and packing sheet for one day. */
export function demandSheet(stops: DemandStop[]): DemandSheet {
  const out = stops.filter((s) => !s.lowBalance && s.items.some((i) => i.quantity > 0));
  const held = stops.filter((s) => s.lowBalance);
  return {
    lines: addUp(out),
    stops: out.length,
    totalPaise: out.reduce((sum, s) => sum + stopCharge(s), 0),
    heldBack: addUp(held),
    heldBackStops: held.length,
  };
}
