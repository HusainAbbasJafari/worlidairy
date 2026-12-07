export interface StatusStop {
  riderId: string | null;
  status: 'PENDING' | 'DELIVERED' | 'NOT_DELIVERED';
  reason: string | null;
  /** Value of the order at its frozen prices. */
  totalPaise: number;
}

export interface RouteCounts {
  delivered: number;
  pending: number;
  notDelivered: number;
  /** Not delivered, by reason (missed window, gate locked...). */
  reasons: Record<string, number>;
  /** Held back for low balance: never sent out, so not on the route and not in the counts above. */
  heldBack: number;
  /** Money taken for the stops delivered. */
  revenuePaise: number;
}

const empty = (): RouteCounts => ({ delivered: 0, pending: 0, notDelivered: 0, reasons: {}, heldBack: 0, revenuePaise: 0 });

function count(into: RouteCounts, stop: StatusStop) {
  if (stop.reason === 'LOW_BALANCE') {
    into.heldBack += 1;
  } else if (stop.status === 'DELIVERED') {
    into.delivered += 1;
    into.revenuePaise += stop.totalPaise;
  } else if (stop.status === 'PENDING') {
    into.pending += 1;
  } else {
    into.notDelivered += 1;
    const reason = stop.reason ?? 'UNKNOWN';
    into.reasons[reason] = (into.reasons[reason] ?? 0) + 1;
  }
}

/** Today's delivered / pending / not-delivered counts for each route (by rider id, '' for no rider) and in total. */
export function routeStatus(stops: StatusStop[]) {
  const routes = new Map<string, RouteCounts>();
  const total = empty();
  for (const stop of stops) {
    const key = stop.riderId ?? '';
    if (!routes.has(key)) routes.set(key, empty());
    count(routes.get(key)!, stop);
    count(total, stop);
  }
  return { routes, total };
}

/** Share of today's sent-out stops that were delivered, 0 to 1; null when there are none. */
export function deliveredRate(c: RouteCounts): number | null {
  const sent = c.delivered + c.pending + c.notDelivered;
  return sent === 0 ? null : c.delivered / sent;
}
