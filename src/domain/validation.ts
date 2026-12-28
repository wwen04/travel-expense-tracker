import { z } from 'zod';
import { parsePositiveDecimal } from './money';

export const isoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD date');

export const currencyCodeSchema = z
  .string()
  .trim()
  .min(3)
  .max(4)
  .transform((v) => v.toUpperCase());

export const homeCurrencySchema = z.enum(['SGD', 'MYR']);

export const positiveDecimalStringSchema = z
  .string()
  .refine((val) => parsePositiveDecimal(val) !== null, 'Must be a positive number');

export const minorSchema = z.number().int().safe();

export const tripStatusSchema = z.enum(['planned', 'ongoing', 'done']);

export const categoryIdSchema = z.enum([
  'flights',
  'accommodation',
  'transport',
  'food',
  'activities',
  'shopping',
  'gifts',
  'connectivity',
  'fees',
  'misc',
]);

export const tripSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1, 'Trip name is required'),
  emoji: z.string().optional(),
  themeId: z.string().optional(),
  places: z.array(z.string().trim().min(1)).optional(),
  startDate: isoDateSchema.optional(),
  endDate: isoDateSchema.optional(),
  unitSize: z.number().int().min(1).default(2),
  isGroupTrip: z.boolean(),
  defaultGroupSize: z.number().int().min(2).max(50).optional(),
  rates: z.record(z.string(), positiveDecimalStringSchema),
  defaultCurrency: currencyCodeSchema.optional(),
  notes: z.string().optional(),
  createdAt: z.number(),
  updatedAt: z.number(),
});

export const accountSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1, 'Account name is required'),
  kind: z.enum(['card', 'bank', 'other']),
  billingCurrency: homeCurrencySchema,
  archived: z.boolean().optional(),
  createdAt: z.number(),
  updatedAt: z.number(),
});

export const walletSchema = z.object({
  id: z.string().min(1),
  tripId: z.string().min(1),
  name: z.string().trim().min(1, 'Wallet name is required'),
  kind: z.enum(['cash', 'app']),
  currency: currencyCodeSchema,
  openingBalance: minorSchema.min(0),
  createdAt: z.number(),
  updatedAt: z.number(),
});

export const transferSchema = z.object({
  id: z.string().min(1),
  tripId: z.string().min(1),
  walletId: z.string().min(1),
  date: isoDateSchema,
  type: z.enum(['fund', 'convertBack']),
  homeAmount: minorSchema.positive(),
  homeCurrency: homeCurrencySchema,
  localAmount: minorSchema.positive(),
  accountId: z.string().min(1).optional(),
  rateOverride: positiveDecimalStringSchema.optional(),
  note: z.string().optional(),
  createdAt: z.number(),
  updatedAt: z.number(),
});

export const paymentSchema = z.discriminatedUnion('method', [
  z.object({
    method: z.literal('wallet'),
    walletId: z.string().min(1),
    total: minorSchema,
  }),
  z.object({
    method: z.literal('account'),
    accountId: z.string().min(1),
    total: minorSchema,
    billedAmount: minorSchema.optional(),
  }),
]);

export const flightDetailsSchema = z.object({
  origin: z.string().trim().min(1),
  destination: z.string().trim().min(1),
  departDate: isoDateSchema,
  returnDate: isoDateSchema.optional(),
  pax: z.number().int().min(1),
});

export const stayDetailsSchema = z.object({
  city: z.string().trim().min(1),
  nights: z.number().int().min(1),
  guests: z.number().int().min(1),
});

export const expenseSchema = z
  .object({
    id: z.string().min(1),
    tripId: z.string().min(1),
    date: isoDateSchema,
    place: z.string().trim().min(1).optional(),
    category: categoryIdSchema,
    description: z.string().trim().min(1),
    currency: currencyCodeSchema,
    share: minorSchema,
    paidBy: z.enum(['me', 'friend']),
    payment: paymentSchema.optional(),
    rateOverride: positiveDecimalStringSchema.optional(),
    flight: flightDetailsSchema.optional(),
    stay: stayDetailsSchema.optional(),
    payerMember: z.string().optional(),
    note: z.string().optional(),
    createdAt: z.number(),
    updatedAt: z.number(),
  })
  .refine((val) => val.paidBy === 'friend' || val.payment !== undefined, {
    message: 'Payment details are required when paid by me',
    path: ['payment'],
  });

export const settlementClearedItemSchema = z.object({
  currency: currencyCodeSchema,
  amount: minorSchema.refine((v) => v !== 0, 'Cleared amount must be non-zero'),
});

export const settlementSchema = z.object({
  id: z.string().min(1),
  tripId: z.string().min(1),
  date: isoDateSchema,
  direction: z.enum(['received', 'paid']),
  amount: minorSchema.positive(),
  currency: homeCurrencySchema,
  cleared: z.array(settlementClearedItemSchema).optional(),
  rateOverride: positiveDecimalStringSchema.optional(),
  note: z.string().optional(),
  createdAt: z.number(),
  updatedAt: z.number(),
});

export const balanceCheckSchema = z.object({
  id: z.string().min(1),
  tripId: z.string().min(1),
  walletId: z.string().min(1),
  date: isoDateSchema,
  counted: minorSchema.min(0),
  createdAt: z.number(),
  updatedAt: z.number(),
});

export const backupFileSchema = z.object({
  app: z.literal('travel-expense-tracker'),
  schemaVersion: z.number().int().min(1),
  exportedAt: z.string(),
  tables: z.object({
    trips: z.array(tripSchema),
    accounts: z.array(accountSchema),
    wallets: z.array(walletSchema),
    transfers: z.array(transferSchema),
    expenses: z.array(expenseSchema),
    settlements: z.array(settlementSchema),
    balanceChecks: z.array(balanceCheckSchema),
    meta: z
      .array(
        z.object({
          key: z.string(),
          value: z.unknown(),
        }),
      )
      .optional(),
  }),
});

export type BackupFile = z.infer<typeof backupFileSchema>;
