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
// The long timeout allows for a database far from the machine running this.
await db.$transaction(
  async (tx) => {
    await tx.riderAction.deleteMany();
    await tx.productRating.deleteMany();
    await tx.favourite.deleteMany();
    await tx.milestoneReward.deleteMany();
    await tx.offerRedemption.deleteMany();
    await tx.offer.deleteMany();
    await tx.paymentOrder.deleteMany();
    await tx.walletTransaction.deleteMany();
    await tx.deliveryItem.deleteMany();
    await tx.delivery.deleteMany();
    await tx.addOn.deleteMany();
    await tx.pause.deleteMany();
    await tx.quantityChange.deleteMany();
    await tx.subscription.deleteMany();
    await tx.customer.deleteMany();
    await tx.user.deleteMany();
    await tx.product.deleteMany();
    await tx.settings.deleteMany();

    await tx.settings.create({ data: {} });
    await tx.product.createMany({ data: products });
    await tx.user.createMany({
      data: [...staff, ...customerUsers.map(({ id, phone, name }) => ({ id, phone, name }))],
    });
    await tx.customer.createMany({
      data: [
        ...seed.customers.map(({ id, phone, name, ...profile }) => ({
          ...profile,
          userId: id,
          walletBalancePaise: seed.balances[id]!,
        })),
        { userId: newCustomer.id },
      ],
    });
    await tx.subscription.createMany({
      data: seed.subscriptions.map(({ quantities, pauses, startDate, endDate, ...sub }) => ({
        ...sub,
        startDate: day(startDate),
      })),
    });
    await tx.quantityChange.createMany({
      data: seed.subscriptions.flatMap((s) =>
        s.quantities.map((q) => ({ subscriptionId: s.id, effectiveFrom: day(q.effectiveFrom), quantity: q.quantity })),
      ),
    });
    await tx.pause.createMany({
      data: seed.subscriptions.flatMap((s) =>
        s.pauses.map((p) => ({ subscriptionId: s.id, fromDate: day(p.fromDate), toDate: day(p.toDate) })),
      ),
    });
    await tx.delivery.createMany({ data: seed.deliveries });
    await tx.deliveryItem.createMany({ data: seed.items });
    await tx.walletTransaction.createMany({ data: seed.transactions });
    await tx.offer.createMany({ data: seed.offers });
    await tx.productRating.createMany({ data: seed.ratings });
  },
  { maxWait: 20_000, timeout: 120_000 },
);

console.log(
  `Seeded ${products.length} products, ${customerUsers.length} customers, 2 riders, ` +
    `${seed.deliveries.length} deliveries, ${seed.transactions.length} wallet entries, ${seed.ratings.length} ratings.`,
);
await db.$disconnect();
