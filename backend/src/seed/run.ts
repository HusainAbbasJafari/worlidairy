// Usage: npm run db:seed            (only on an empty database)
//        npm run db:seed -- --reset (DELETES all data first)
import '../env.js';
import { db } from '../db.js';
import { istDate } from '../domain/time.js';
import { buildSeed, newCustomer, products, staff } from './data.js';

const day = (date: string) => new Date(date);

if ((await db.user.count()) > 0 && !process.argv.includes('--reset')) {
  console.error('The database already has data. Run with --reset to delete it and seed again.');
  process.exit(1);
}

const seed = buildSeed(istDate(new Date()));
const customerUsers = [...seed.customers, newCustomer];

// One transaction, so a failure leaves the database as it was. Children are deleted first.
await db.$transaction([
  db.riderAction.deleteMany(),
  db.milestoneReward.deleteMany(),
  db.offerRedemption.deleteMany(),
  db.offer.deleteMany(),
  db.paymentOrder.deleteMany(),
  db.walletTransaction.deleteMany(),
  db.deliveryItem.deleteMany(),
  db.delivery.deleteMany(),
  db.addOn.deleteMany(),
  db.pause.deleteMany(),
  db.quantityChange.deleteMany(),
  db.subscription.deleteMany(),
  db.customer.deleteMany(),
  db.user.deleteMany(),
  db.product.deleteMany(),
  db.settings.deleteMany(),

  db.settings.create({ data: {} }),
  db.product.createMany({ data: products }),
  db.user.createMany({
    data: [...staff, ...customerUsers.map(({ id, phone, name }) => ({ id, phone, name }))],
  }),
  db.customer.createMany({
    data: [
      ...seed.customers.map(({ id, phone, name, ...profile }) => ({
        ...profile,
        userId: id,
        walletBalancePaise: seed.balances[id]!,
      })),
      { userId: newCustomer.id },
    ],
  }),
  db.subscription.createMany({
    data: seed.subscriptions.map(({ quantities, pauses, startDate, endDate, ...sub }) => ({
      ...sub,
      startDate: day(startDate),
    })),
  }),
  db.quantityChange.createMany({
    data: seed.subscriptions.flatMap((s) =>
      s.quantities.map((q) => ({ subscriptionId: s.id, effectiveFrom: day(q.effectiveFrom), quantity: q.quantity })),
    ),
  }),
  db.pause.createMany({
    data: seed.subscriptions.flatMap((s) =>
      s.pauses.map((p) => ({ subscriptionId: s.id, fromDate: day(p.fromDate), toDate: day(p.toDate) })),
    ),
  }),
  db.delivery.createMany({ data: seed.deliveries }),
  db.deliveryItem.createMany({ data: seed.items }),
  db.walletTransaction.createMany({ data: seed.transactions }),
  db.offer.createMany({ data: seed.offers }),
]);

console.log(
  `Seeded ${products.length} products, ${customerUsers.length} customers, 2 riders, ` +
    `${seed.deliveries.length} deliveries, ${seed.transactions.length} wallet entries.`,
);
await db.$disconnect();
