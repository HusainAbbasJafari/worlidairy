// Builds all demo data in memory. Everything here is fictional.
import { quantityOn, type SubscriptionSchedule } from '../domain/schedule.js';
import { addDays, type IsoDate } from '../domain/time.js';

const day = (date: IsoDate) => new Date(date); // value for a @db.Date column
const rupees = (amount: number) => amount * 100; // stored as paise

const milk = {
  description: 'Desi A2 cow milk from our farm, bottled in glass the same morning. Not homogenised, no antibiotics, nothing added.',
  highlights: ['A2 protein', 'Glass bottle', 'Bottled at dawn'],
};

export const products = ([
  { id: 'milk-500', name: 'Desi A2 Milk', unit: '500 ml', pricePaise: rupees(60), imageUrl: 'milk', ...milk },
  { id: 'milk-1l', name: 'Desi A2 Milk', unit: '1 L', pricePaise: rupees(110), imageUrl: 'milk', ...milk },
  {
    id: 'curd-400', name: 'Curd', unit: '400 g', pricePaise: rupees(60), imageUrl: 'curd',
    description: 'Thick curd set overnight from our A2 milk. Mild, creamy and good with every meal.',
    highlights: ['Set overnight', 'No thickeners'],
  },
  {
    id: 'paneer-200', name: 'A2 Buffalo Paneer', unit: '200 g', pricePaise: rupees(150), imageUrl: 'paneer',
    description: 'Soft buffalo-milk paneer, made in small batches so it reaches you fresh.',
    highlights: ['Made daily', 'High protein'],
  },
  {
    id: 'ghee-400', name: 'A2 Bilona Desi Ghee', unit: '400 ml', pricePaise: rupees(840), imageUrl: 'ghee',
    description: 'Bilona ghee: churned from curd the traditional way, then slow-cooked for a rich, nutty aroma.',
    highlights: ['Bilona method', 'Small batch'],
  },
  {
    id: 'butter-200', name: 'A2 Bilona White Butter', unit: '200 g', pricePaise: rupees(150), imageUrl: 'butter',
    description: 'Unsalted white butter, churned from A2 curd. Spread it, cook with it, or make your own ghee.',
    highlights: ['Unsalted', 'Hand-churned'],
  },
  {
    id: 'yogurt-100', name: 'Strawberry Protein Yogurt', unit: '100 g', pricePaise: rupees(60), imageUrl: 'yogurt',
    description: 'Strawberry protein yogurt, a quick and filling snack made with our milk.',
    highlights: ['High protein', 'Real fruit'],
  },
]).map((product, i) => ({ ...product, sortOrder: i + 1 })); // milk first

export const staff = [
  { id: 'admin-1', phone: '9000000001', name: 'Dairy Admin', role: 'ADMIN' as const },
  { id: 'rider-1', phone: '9000000011', name: 'Ravi Kumar', role: 'RIDER' as const },
  { id: 'rider-2', phone: '9000000012', name: 'Imran Shaikh', role: 'RIDER' as const },
];

const names = [
  'Asha Mehta', 'Rohan Iyer', 'Neha Kapoor', 'Farhan Ali', 'Priya Nair',
  'Vikram Rao', 'Sneha Joshi', 'Arjun Shah', 'Meera Pillai', 'Karan Malhotra',
  'Divya Menon', 'Sameer Khan', 'Pooja Desai', 'Nikhil Bhat', 'Ananya Sen',
  'Rahul Verma', 'Zoya Patel', 'Aditya Kulkarni', 'Isha Reddy', 'Manoj Gupta',
];

const areas = ['Sea Breeze Towers, Worli', 'Palm Grove Residency, Lower Parel'];
const instructions = ['Ring the bell', 'Leave at the door', 'Hang the bag on the gate', ''];

/** The consumer with no subscription, for trying the sign-up flow. */
export const newCustomer = { id: 'cust-new', phone: '9000000200', name: 'New Customer' };

export function buildSeed(today: IsoDate) {
  const start = addDays(today, -7);

  const customers = names.map((name, i) => {
    const route = i % 2; // alternate customers between the two riders
    const stop = Math.floor(i / 2) + 1;
    return {
      id: `cust-${String(i + 1).padStart(2, '0')}`,
      phone: String(9000000101 + i),
      name,
      riderId: `rider-${route + 1}`,
      routeOrder: stop,
      address: `Flat ${100 * stop + 2}, ${areas[route]}, Mumbai`,
      latitude: 19.0176 - route * 0.015 + stop * 0.0008,
      longitude: 72.817 + route * 0.01 + stop * 0.0006,
      instructions: instructions[i % instructions.length]!,
    };
  });

  const subscriptions = customers.map((c, i) => {
    // cust-01 is the main demo login: daily milk with an unbroken 7-day streak.
    const frequency = i === 0 ? 'DAILY' : (['DAILY', 'DAILY', 'ALTERNATE', 'WEEKDAYS'] as const)[i % 4]!;
    const productId = i % 7 === 5 ? 'curd-400' : i % 3 === 2 ? 'milk-1l' : 'milk-500';
    const schedule: SubscriptionSchedule = {
      frequency,
      weekdays: frequency === 'WEEKDAYS' ? [1, 3, 5] : [],
      startDate: start,
      quantities: [{ effectiveFrom: start, quantity: i % 5 === 1 ? 2 : 1 }],
      // cust-05 skipped one day, so the calendar has a "skipped" example.
      pauses: i === 4 ? [{ fromDate: addDays(today, -3), toDate: addDays(today, -3) }] : [],
    };
    return { id: `sub-${c.id}`, customerId: c.id, productId, ...schedule };
  });

  const deliveries = [];
  const items = [];
  const transactions = [];
  const balances: Record<string, number> = {};
  const received: Record<string, Set<string>> = {}; // customer id -> products delivered to them

  for (const [i, c] of customers.entries()) {
    const sub = subscriptions[i]!;
    const price = products.find((p) => p.id === sub.productId)!.pricePaise;
    // cust-02 recharged very little, to show the low-balance warning.
    const recharge = i === 1 ? rupees(900) : rupees(2000);
    let balance = recharge;
    transactions.push({
      id: `txn-${c.id}-recharge`,
      customerId: c.id,
      type: 'RECHARGE' as const,
      amountPaise: recharge,
      balanceAfterPaise: balance,
      note: 'Opening recharge (demo)',
      idempotencyKey: `seed:recharge:${c.id}`,
      createdAt: new Date(`${addDays(start, -1)}T18:00:00+05:30`),
    });

    // Seven days of history, then today's stops still pending.
    for (let offset = -7; offset <= 0; offset++) {
      const date = addDays(today, offset);
      const quantity = quantityOn(sub, date);
      if (quantity === 0) continue;

      const id = `del-${c.id}-${date}`;
      const missed = offset < 0 && i > 0 && (i + offset + 7) % 11 === 0;
      const status = offset === 0 ? ('PENDING' as const) : missed ? ('NOT_DELIVERED' as const) : ('DELIVERED' as const);
      const markedAt = offset === 0 ? null : new Date(`${date}T06:${String(10 + c.routeOrder * 3).padStart(2, '0')}:00+05:30`);

      deliveries.push({
        id,
        customerId: c.id,
        date: day(date),
        riderId: c.riderId,
        routeOrder: c.routeOrder,
        status,
        reason: missed ? ('GATE_LOCKED' as const) : null,
        markedAt,
        proofLatitude: status === 'DELIVERED' ? c.latitude : null,
        proofLongitude: status === 'DELIVERED' ? c.longitude : null,
      });
      items.push({ deliveryId: id, productId: sub.productId, quantity, unitPricePaise: price });

      if (status === 'DELIVERED') {
        (received[c.id] ??= new Set()).add(sub.productId);
        balance -= price * quantity;
        transactions.push({
          id: `txn-${id}`,
          customerId: c.id,
          type: 'DELIVERY' as const,
          amountPaise: -price * quantity,
          balanceAfterPaise: balance,
          note: `Delivery on ${date}`,
          idempotencyKey: `delivery:${id}`,
          createdAt: markedAt!,
        });
      }
    }
    balances[c.id] = balance;
  }

  // Two in three customers rated what they received. Only delivered products can be rated.
  const starsFor = [5, 4, 5, 5, 4, 3, 5, 4];
  const ratings = customers
    .filter((_, i) => i % 3 !== 1)
    .flatMap((c, i) => [...(received[c.id] ?? [])].map((productId) => ({ customerId: c.id, productId, stars: starsFor[i % starsFor.length]! })));

  const offers = [
    {
      name: '₹100 bonus on a ₹2,000 recharge',
      type: 'RECHARGE_BONUS' as const,
      valuePaise: rupees(100),
      minRechargePaise: rupees(2000),
      startDate: day(start),
      endDate: day(addDays(today, 60)),
      usageLimit: 2,
    },
    {
      name: 'Welcome week: 500 ml milk at ₹1',
      type: 'INTRO_PRICE' as const,
      valuePaise: rupees(1),
      productId: 'milk-500',
      days: 7,
      newCustomersOnly: true,
      startDate: day(start),
      endDate: day(addDays(today, 60)),
      usageLimit: 1,
    },
  ];

  return { customers, subscriptions, deliveries, items, transactions, balances, offers, ratings };
}
