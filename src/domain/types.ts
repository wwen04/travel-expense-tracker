import type Big from 'big.js';

export type ID = string;
export type ISODate = string; // 'YYYY-MM-DD'
export type CurrencyCode = string; // ISO 4217 uppercase, e.g. 'SGD', 'MYR', 'VND'
export type HomeCurrency = 'SGD' | 'MYR';
export type DecimalString = string; // big.js-parsable decimal string
export type Minor = number; // integer minor units (e.g. SGD 12.34 -> 1234, VND 55000 -> 55000)

export type TripStatus = 'planned' | 'ongoing' | 'done';

export type CategoryId =
  | 'flights'
  | 'accommodation'
  | 'transport'
  | 'food'
  | 'activities'
  | 'shopping'
  | 'gifts'
  | 'connectivity'
  | 'fees'
  | 'misc';

export type GroundCategoryId = Exclude<CategoryId, 'flights' | 'accommodation'>;

export type ComputedBucket =
  | 'unlogged'
  | 'leftover'
  | 'openingCash'
  | 'unsettledGroup'
  | 'settlementAdjustment';

export interface Trip {
  id: ID;
  name: string;
  emoji?: string;
  themeId?: string;
  places?: string[]; // optional route/cities, e.g. ['Kunming', 'Dali', 'Lijiang', 'Shangri-La']
  startDate?: ISODate;
  endDate?: ISODate;
  unitSize: number; // people in "our unit" (default 2) -> split helper
  isGroupTrip: boolean; // shows split fields + group balance
  defaultGroupSize?: number; // default N people for group split helper (e.g. 4, 6, 8)
  rates: Record<CurrencyCode, DecimalString>; // 1 SGD = X; e.g. { MYR: '3.30', VND: '19500' }
  defaultCurrency?: CurrencyCode; // prefill for quick add (e.g. VND)
  notes?: string;
  createdAt: number;
  updatedAt: number;
}

/** Global: cards / bank accounts that bill in a home currency */
export interface Account {
  id: ID;
  name: string; // "Maybank Visa", "DBS Altitude"
  kind: 'card' | 'bank' | 'other';
  billingCurrency: HomeCurrency;
  archived?: boolean;
  createdAt: number;
  updatedAt: number;
}

/** Per trip: a pool of foreign currency (cash or Revolut/YouTrip balance) */
export interface Wallet {
  id: ID;
  tripId: ID;
  name: string; // "VND cash", "Revolut VND"
  kind: 'cash' | 'app';
  currency: CurrencyCode;
  openingBalance: Minor; // carried from an earlier trip, SGD 0 cost
  createdAt: number;
  updatedAt: number;
}

/** Money moving between home currency and a wallet */
export interface Transfer {
  id: ID;
  tripId: ID;
  walletId: ID;
  date: ISODate;
  type: 'fund' | 'convertBack'; // fund: home -> wallet; convertBack: wallet -> home
  homeAmount: Minor;
  homeCurrency: HomeCurrency;
  localAmount: Minor; // in wallet.currency
  accountId?: ID; // optional: which account it came from / went to
  rateOverride?: DecimalString; // MYR->SGD override for this transfer only
  note?: string;
  createdAt: number;
  updatedAt: number;
}

export type Payment =
  | { method: 'wallet'; walletId: ID; total: Minor }
  | { method: 'account'; accountId: ID; total: Minor; billedAmount?: Minor }; // billed in account.billingCurrency

export interface FlightDetails {
  origin: string;
  destination: string;
  departDate: ISODate;
  returnDate?: ISODate;
  pax: number;
}

export interface StayDetails {
  city: string;
  nights: number;
  guests: number;
}

export interface Expense {
  id: ID;
  tripId: ID;
  date: ISODate;
  place?: string; // optional free-text city/stop (quick-picked from trip.places or typed)
  category: CategoryId;
  description: string;
  currency: CurrencyCode; // currency spent
  share: Minor; // OUR UNIT'S share (negative = refund)
  paidBy: 'me' | 'friend';
  payment?: Payment; // required when paidBy === 'me'
  rateOverride?: DecimalString;
  flight?: FlightDetails;
  stay?: StayDetails;
  payerMember?: string; // reserved for future splits within the couple
  note?: string;
  createdAt: number;
  updatedAt: number;
}

export interface SettlementClearedItem {
  currency: CurrencyCode;
  /**
   * Signed minor units of group balance cleared by this settlement:
   * - positive: clears what friends owe us
   * - negative: clears what we owe friends
   */
  amount: Minor;
}

export interface Settlement {
  id: ID;
  tripId: ID;
  date: ISODate;
  direction: 'received' | 'paid';
  amount: Minor;
  currency: HomeCurrency;
  /**
   * Per-currency group balances cleared by this settlement.
   * Undefined indicates a legacy one-shot settlement (clears all open balances).
   * An empty array indicates a pure adjustment settlement that clears no local balance.
   */
  cleared?: SettlementClearedItem[];
  rateOverride?: DecimalString;
  note?: string;
  createdAt: number;
  updatedAt: number;
}

export interface BalanceCheck {
  id: ID;
  tripId: ID;
  walletId: ID;
  date: ISODate; // treated as end of day
  counted: Minor;
  createdAt: number;
  updatedAt: number;
}

export interface TripData {
  trip: Trip;
  wallets: Wallet[];
  transfers: Transfer[];
  expenses: Expense[];
  settlements: Settlement[];
  balanceChecks: BalanceCheck[];
}

export interface WalletState {
  wallet: Wallet;
  fundedSGD: Big;
  convertedBackSGD: Big;
  netCostSGD: Big;
  fundedLocal: Minor;
  convertedBackLocal: Minor;
  netLocalAcquired: Minor;
  spentLocal: Minor;
  /** SGD per 1 major unit of wallet.currency (buy-in rate or fallback; null if unknown) */
  sgdPerLocalUnit: Big | null;
  /** Local major units per 1 SGD (null if unknown or zero cost) */
  effectiveRatePerSGD: Big | null;
  /** How this wallet's rate was determined */
  rateSource: 'buyIn' | 'fallback' | 'none';
  expectedLocal: Minor;
  unloggedLocal: Minor;
  remainingLocal: Minor;
  openingSGD: Big;
  unloggedSGD: Big;
  leftoverSGD: Big;
  convertBackFxSGD: Big;
  lastCheck: BalanceCheck | null;
}

export interface ExpenseValuation {
  expenseId: ID;
  shareSGD: Big;
  paymentSGD: Big;
  owedSGD: Big;
  oweSGD: Big;
  isEstimated: boolean;
}

export type LedgerWarningCode =
  | 'missing_rate'
  | 'missing_account'
  | 'missing_wallet'
  | 'share_exceeds_total'
  | 'negative_wallet_funding';

export interface LedgerWarning {
  code: LedgerWarningCode;
  message: string;
  entityId?: ID;
  currency?: CurrencyCode;
}

export interface TripSpending {
  /** On-the-ground spending: all categories except flights & accommodation + unlogged cash */
  groundSGD: Big;
  /** Breakdown for the on-the-ground stats chart (excludes flights, accommodation, leftover, group) */
  groundByCategory: Record<GroundCategoryId | 'unlogged', Big>;
  /** Daily on-the-ground spend (excludes flights & accommodation) */
  groundByDay: { date: ISODate; sgd: Big }[];
  /** Flights + accommodation shares */
  bookingsSGD: Big;
  /** Unlogged cash (SGD) */
  unloggedSGD: Big;
  /** Remaining / leftover cash in wallets (SGD) */
  leftoverSGD: Big;
  /** Carried-over opening cash in wallets (SGD, positive magnitude; subtracted in reconciliation) */
  openingSGD: Big;
  /** Total spent so far: bookings + ground (all shares + unlogged cash, excluding cash on hand) */
  spentSoFarSGD: Big;
}

export interface TripLedger {
  totalSGD: Big; // everything that left your accounts (net money out)
  perPersonSGD: Big; // totalSGD / unitSize
  perDaySGD: Big | null; // groundSGD / trip days (null if no valid date range)
  tripDays: number | null;
  byCategory: Record<CategoryId | ComputedBucket, Big>;
  byDay: { date: ISODate; sgd: Big }[];
  byPlace: { place: string; sgd: Big }[];
  spending: TripSpending;
  wallets: WalletState[];
  expenseValuations: Record<ID, ExpenseValuation>;
  sources: {
    byAccount: { accountId: ID; sgd: Big; estimatedSgd: Big }[];
    walletFunding: { walletId: ID; fundedSgd: Big; convertedBackSgd: Big; netSgd: Big }[];
    settlements: { receivedSgd: Big; paidSgd: Big };
  };
  group: {
    owedLocal: Record<CurrencyCode, Minor>;
    oweLocal: Record<CurrencyCode, Minor>;
    /** Net local balance per currency from expenses (owed - owe; positive = friends owe us, negative = we owe) */
    netLocal: Record<CurrencyCode, Minor>;
    /** Net local balance per currency cleared by settlements (positive = cleared owed-to-us, negative = cleared we-owe) */
    clearedLocal: Record<CurrencyCode, Minor>;
    /** Remaining unsettled local balance per currency (netLocal - clearedLocal; omitting zeroed currencies) */
    remainingLocal: Record<CurrencyCode, Minor>;
    /** Signed SGD valuation of each remaining currency in remainingLocal */
    remainingValuedSGD: Record<CurrencyCode, Big>;
    netValuedSGD: Big;
    settledSGD: Big;
    unsettledSGD: Big;
    adjustmentSGD: Big;
    isSettled: boolean;
  };
  /** Combined FX difference from settlements and wallet convert-backs */
  fxDifferenceSGD: Big;
  /** Effective SGD per 1 major unit for known currencies in this trip (used for estimates & settlement previews) */
  currencyRates: Record<CurrencyCode, Big>;
  estimated: {
    count: number;
    sgd: Big;
    expenseIds: ID[];
  };
  warnings: LedgerWarning[];
}
