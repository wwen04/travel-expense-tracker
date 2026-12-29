import Big from 'big.js';
import { CATEGORY_IDS, GROUND_CATEGORY_IDS, isBookingCategory } from './categories';
import { fromMinor, minorFactor } from './money';
import { getTripSgdPerUnit, toSGD } from './rates';
import type {
  Account,
  BalanceCheck,
  CategoryId,
  ComputedBucket,
  CurrencyCode,
  DecimalString,
  Expense,
  ExpenseValuation,
  GroundCategoryId,
  ID,
  ISODate,
  LedgerWarning,
  Minor,
  Transfer,
  TripData,
  TripLedger,
  WalletState,
} from './types';

const ZERO = new Big(0);

function parseIsoDateUtcMs(iso: ISODate): number | null {
  const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!parts) {
    return null;
  }
  const year = Number(parts[1]);
  const month = Number(parts[2]);
  const day = Number(parts[3]);
  const ms = Date.UTC(year, month - 1, day);
  return Number.isNaN(ms) ? null : ms;
}

function computeTripDays(startDate?: ISODate, endDate?: ISODate): number | null {
  if (!startDate || !endDate || endDate < startDate) {
    return null;
  }
  const startMs = parseIsoDateUtcMs(startDate);
  const endMs = parseIsoDateUtcMs(endDate);
  if (startMs === null || endMs === null || endMs < startMs) {
    return null;
  }
  return Math.round((endMs - startMs) / 86_400_000) + 1;
}

function initByCategory(): Record<CategoryId | ComputedBucket, Big> {
  const rec = {} as Record<CategoryId | ComputedBucket, Big>;
  for (const id of CATEGORY_IDS) {
    rec[id] = ZERO;
  }
  rec.unlogged = ZERO;
  rec.leftover = ZERO;
  rec.openingCash = ZERO;
  rec.unsettledGroup = ZERO;
  rec.settlementAdjustment = ZERO;
  return rec;
}

interface InternalWalletCalc {
  state: WalletState;
  sgdPerMinor: Big;
}

export function computeTripLedger(input: TripData, accounts: Account[]): TripLedger {
  const { trip, wallets, transfers, expenses, settlements, balanceChecks } = input;
  const warnings: LedgerWarning[] = [];

  const accountsById = new Map<ID, Account>(accounts.map((a) => [a.id, a]));
  const walletsById = new Map(wallets.map((w) => [w.id, w]));

  // Group transfers, checks, and wallet-paid expenses by walletId
  const transfersByWallet = new Map<ID, Transfer[]>();
  for (const t of transfers) {
    if (!walletsById.has(t.walletId)) {
      warnings.push({
        code: 'missing_wallet',
        message: `Transfer references unknown wallet ${t.walletId}`,
        entityId: t.id,
      });
      continue;
    }
    const list = transfersByWallet.get(t.walletId) ?? [];
    list.push(t);
    transfersByWallet.set(t.walletId, list);
  }

  const checksByWallet = new Map<ID, BalanceCheck[]>();
  for (const c of balanceChecks) {
    if (!walletsById.has(c.walletId)) {
      warnings.push({
        code: 'missing_wallet',
        message: `Balance check references unknown wallet ${c.walletId}`,
        entityId: c.id,
      });
      continue;
    }
    const list = checksByWallet.get(c.walletId) ?? [];
    list.push(c);
    checksByWallet.set(c.walletId, list);
  }

  const walletExpensesByWallet = new Map<ID, Expense[]>();
  for (const e of expenses) {
    if (e.paidBy === 'me' && e.payment?.method === 'wallet') {
      if (!walletsById.has(e.payment.walletId)) {
        warnings.push({
          code: 'missing_wallet',
          message: `Expense "${e.description}" references unknown wallet ${e.payment.walletId}`,
          entityId: e.id,
        });
        continue;
      }
      const list = walletExpensesByWallet.get(e.payment.walletId) ?? [];
      list.push(e);
      walletExpensesByWallet.set(e.payment.walletId, list);
    }
  }

  // ---------------------------------------------------------------------------
  // Pass 1A: Compute per-wallet local balances and buy-in funding
  // (Opening balance and convert-backs are excluded from effective rate)
  // ---------------------------------------------------------------------------
  interface WalletRaw {
    wallet: TripData['wallets'][number];
    fundedSGD: Big;
    convertedBackSGD: Big;
    netCostSGD: Big;
    fundedLocal: Minor;
    convertedBackLocal: Minor;
    netLocalAcquired: Minor;
    spentLocal: Minor;
    expectedLocal: Minor;
    unloggedLocal: Minor;
    remainingLocal: Minor;
    lastCheck: BalanceCheck | null;
  }

  const walletRaws: WalletRaw[] = [];
  // Aggregate per-currency buy-in cost/units for fallback rate chain (funded only)
  const walletAggByCurrency = new Map<CurrencyCode, { costSGD: Big; localMinor: Minor }>();

  for (const wallet of wallets) {
    const wTransfers = transfersByWallet.get(wallet.id) ?? [];
    const wExpenses = walletExpensesByWallet.get(wallet.id) ?? [];
    const wChecks = checksByWallet.get(wallet.id) ?? [];

    let fundedSGD = ZERO;
    let convertedBackSGD = ZERO;
    let fundedLocal = 0;
    let convertedBackLocal = 0;

    for (const t of wTransfers) {
      const converted = toSGD(t.homeAmount, t.homeCurrency, trip.rates, t.rateOverride);
      if (converted.missingRate) {
        warnings.push({
          code: 'missing_rate',
          message: `Missing ${t.homeCurrency}->SGD rate for transfer on ${t.date}`,
          entityId: t.id,
          currency: t.homeCurrency,
        });
      }
      if (t.type === 'fund') {
        fundedSGD = fundedSGD.plus(converted.sgd);
        fundedLocal += t.localAmount;
      } else {
        convertedBackSGD = convertedBackSGD.plus(converted.sgd);
        convertedBackLocal += t.localAmount;
      }
    }

    const netCostSGD = fundedSGD.minus(convertedBackSGD);
    const netLocalAcquired = wallet.openingBalance + fundedLocal - convertedBackLocal;

    if (netLocalAcquired < 0) {
      warnings.push({
        code: 'negative_wallet_funding',
        message: `Wallet "${wallet.name}" has negative net acquired balance`,
        entityId: wallet.id,
        currency: wallet.currency,
      });
    }

    let spentLocal = 0;
    for (const e of wExpenses) {
      if (e.payment?.method === 'wallet') {
        spentLocal += e.payment.total;
      }
    }

    const expectedLocal = netLocalAcquired - spentLocal;

    // Latest balance check by date, tie-broken by createdAt
    let lastCheck: BalanceCheck | null = null;
    if (wChecks.length > 0) {
      const sorted = [...wChecks].sort((a, b) => {
        if (a.date !== b.date) {
          return a.date < b.date ? -1 : 1;
        }
        return a.createdAt - b.createdAt;
      });
      lastCheck = sorted[sorted.length - 1];
    }

    let unloggedLocal = 0;
    let remainingLocal = expectedLocal;
    if (lastCheck) {
      const d = lastCheck.date;
      let fundedUpToD = 0;
      let convertedBackUpToD = 0;
      for (const t of wTransfers) {
        if (t.date <= d) {
          if (t.type === 'fund') {
            fundedUpToD += t.localAmount;
          } else {
            convertedBackUpToD += t.localAmount;
          }
        }
      }
      let spentUpToD = 0;
      for (const e of wExpenses) {
        if (e.date <= d && e.payment?.method === 'wallet') {
          spentUpToD += e.payment.total;
        }
      }
      const expectedAtCheck =
        wallet.openingBalance + fundedUpToD - convertedBackUpToD - spentUpToD;
      unloggedLocal = expectedAtCheck - lastCheck.counted;
      remainingLocal = expectedLocal - unloggedLocal;
    }

    if (fundedLocal > 0 && fundedSGD.gt(0)) {
      const cur = wallet.currency.toUpperCase();
      const agg = walletAggByCurrency.get(cur) ?? { costSGD: ZERO, localMinor: 0 };
      agg.costSGD = agg.costSGD.plus(fundedSGD);
      agg.localMinor += fundedLocal;
      walletAggByCurrency.set(cur, agg);
    }

    walletRaws.push({
      wallet,
      fundedSGD,
      convertedBackSGD,
      netCostSGD,
      fundedLocal,
      convertedBackLocal,
      netLocalAcquired,
      spentLocal,
      expectedLocal,
      unloggedLocal,
      remainingLocal,
      lastCheck,
    });
  }

  // ---------------------------------------------------------------------------
  // Pass 2: Build fallback currency rates (SGD per 1 major unit)
  // Order:
  //   1) SGD -> 1
  //   2) Per-record rateOverride
  //   3) Weighted average buy-in rate of funded wallets in that currency
  //   4) trip.rates[currency]
  //   5) Missing rate warning -> 0
  // ---------------------------------------------------------------------------
  const walletRateByCurrency = new Map<CurrencyCode, Big>();
  for (const [cur, agg] of walletAggByCurrency.entries()) {
    if (agg.localMinor > 0 && agg.costSGD.gt(0)) {
      walletRateByCurrency.set(cur, agg.costSGD.div(fromMinor(agg.localMinor, cur)));
    }
  }

  const warnedMissingRateCurrencies = new Set<CurrencyCode>();

  function lookupSgdPerUnit(
    currency: CurrencyCode,
    rateOverride?: DecimalString,
  ): Big | null {
    const cur = currency.toUpperCase();
    if (cur === 'SGD') {
      return new Big(1);
    }
    if (rateOverride) {
      const overrideRate = getTripSgdPerUnit(cur, {}, rateOverride);
      if (overrideRate) {
        return overrideRate;
      }
    }
    const fromWallets = walletRateByCurrency.get(cur);
    if (fromWallets) {
      return fromWallets;
    }
    const fromTrip = getTripSgdPerUnit(cur, trip.rates);
    if (fromTrip) {
      return fromTrip;
    }
    return null;
  }

  function resolveSgdPerUnit(
    currency: CurrencyCode,
    rateOverride: DecimalString | undefined,
    entityId: ID,
  ): Big {
    const cur = currency.toUpperCase();
    const found = lookupSgdPerUnit(cur, rateOverride);
    if (found) {
      return found;
    }
    warnedMissingRateCurrencies.add(cur);
    warnings.push({
      code: 'missing_rate',
      message: `Missing exchange rate for ${cur}`,
      entityId,
      currency: cur,
    });
    return ZERO;
  }

  // ---------------------------------------------------------------------------
  // Pass 1B: Finalize per-wallet SGD valuations using buy-in or fallback rate
  // ---------------------------------------------------------------------------
  const walletCalcs = new Map<ID, InternalWalletCalc>();
  const walletStates: WalletState[] = [];
  const walletFundingSources: TripLedger['sources']['walletFunding'] = [];

  let totalWalletNetCostSGD = ZERO;
  let totalOpeningSGD = ZERO;
  let totalUnloggedSGD = ZERO;
  let totalLeftoverSGD = ZERO;
  let totalConvertBackFxSGD = ZERO;

  for (const raw of walletRaws) {
    const {
      wallet,
      fundedSGD,
      convertedBackSGD,
      netCostSGD,
      fundedLocal,
      convertedBackLocal,
      netLocalAcquired,
      spentLocal,
      expectedLocal,
      unloggedLocal,
      remainingLocal,
      lastCheck,
    } = raw;

    let sgdPerMinor = ZERO;
    let sgdPerLocalUnit: Big | null = null;
    let effectiveRatePerSGD: Big | null = null;
    let rateSource: WalletState['rateSource'] = 'none';

    if (fundedLocal > 0) {
      sgdPerMinor = fundedSGD.div(fundedLocal);
      sgdPerLocalUnit = sgdPerMinor.times(minorFactor(wallet.currency));
      if (fundedSGD.gt(0)) {
        effectiveRatePerSGD = fromMinor(fundedLocal, wallet.currency).div(fundedSGD);
      }
      rateSource = 'buyIn';
    } else {
      const cur = wallet.currency.toUpperCase();
      const fallbackRate = lookupSgdPerUnit(cur);
      if (fallbackRate && fallbackRate.gt(0)) {
        sgdPerLocalUnit = fallbackRate;
        sgdPerMinor = fallbackRate.div(minorFactor(cur));
        effectiveRatePerSGD = new Big(1).div(fallbackRate);
        rateSource = 'fallback';
      } else if (wallet.openingBalance > 0 || spentLocal !== 0 || convertedBackLocal > 0) {
        if (!warnedMissingRateCurrencies.has(cur)) {
          warnedMissingRateCurrencies.add(cur);
          warnings.push({
            code: 'missing_rate',
            message: `Missing exchange rate for ${cur} wallet "${wallet.name}"`,
            entityId: wallet.id,
            currency: cur,
          });
        }
      }
    }

    const openingSGD = sgdPerMinor.times(wallet.openingBalance);
    const unloggedSGD = sgdPerMinor.times(unloggedLocal);
    const leftoverSGD = sgdPerMinor.times(remainingLocal);
    const convertBackFxSGD = sgdPerMinor.times(convertedBackLocal).minus(convertedBackSGD);

    totalWalletNetCostSGD = totalWalletNetCostSGD.plus(netCostSGD);
    totalOpeningSGD = totalOpeningSGD.plus(openingSGD);
    totalUnloggedSGD = totalUnloggedSGD.plus(unloggedSGD);
    totalLeftoverSGD = totalLeftoverSGD.plus(leftoverSGD);
    totalConvertBackFxSGD = totalConvertBackFxSGD.plus(convertBackFxSGD);

    const state: WalletState = {
      wallet,
      fundedSGD,
      convertedBackSGD,
      netCostSGD,
      fundedLocal,
      convertedBackLocal,
      netLocalAcquired,
      spentLocal,
      sgdPerLocalUnit,
      effectiveRatePerSGD,
      rateSource,
      expectedLocal,
      unloggedLocal,
      remainingLocal,
      openingSGD,
      unloggedSGD,
      leftoverSGD,
      convertBackFxSGD,
      lastCheck,
    };

    walletStates.push(state);
    walletCalcs.set(wallet.id, { state, sgdPerMinor });
    walletFundingSources.push({
      walletId: wallet.id,
      fundedSgd: fundedSGD,
      convertedBackSgd: convertedBackSGD,
      netSgd: netCostSGD,
    });
  }

  // ---------------------------------------------------------------------------
  // Pass 3: Value expenses across both ledgers
  // ---------------------------------------------------------------------------
  const byCategory = initByCategory();
  const byDayMap = new Map<ISODate, Big>();
  const groundByDayMap = new Map<ISODate, Big>();
  const byPlaceMap = new Map<string, Big>();
  const expenseValuations: Record<ID, ExpenseValuation> = {};
  const accountSourcesMap = new Map<ID, { sgd: Big; estimatedSgd: Big }>();

  const owedLocal: Record<CurrencyCode, Minor> = {};
  const oweLocal: Record<CurrencyCode, Minor> = {};
  const owedSGDByCur = new Map<CurrencyCode, Big>();
  const oweSGDByCur = new Map<CurrencyCode, Big>();

  let totalAccountPaymentSGD = ZERO;
  let totalOwedSGD = ZERO;
  let totalOweSGD = ZERO;

  let estimatedCount = 0;
  let estimatedTotalSGD = ZERO;
  const estimatedExpenseIds: ID[] = [];

  for (const e of expenses) {
    const cur = e.currency.toUpperCase();
    let shareSGD = ZERO;
    let paymentSGD = ZERO;
    let owedSGD = ZERO;
    let oweSGD = ZERO;
    let isEstimated = false;

    if (e.paidBy === 'friend') {
      const sgdPerUnit = resolveSgdPerUnit(cur, e.rateOverride, e.id);
      shareSGD = fromMinor(e.share, cur).times(sgdPerUnit);
      oweSGD = shareSGD;
      if (e.share !== 0) {
        oweLocal[cur] = (oweLocal[cur] ?? 0) + e.share;
      }
    } else if (e.payment) {
      if (e.payment.total > 0 && e.share > e.payment.total) {
        warnings.push({
          code: 'share_exceeds_total',
          message: `Expense "${e.description}" has share greater than total paid`,
          entityId: e.id,
        });
      }

      if (e.payment.method === 'wallet') {
        const calc = walletCalcs.get(e.payment.walletId);
        if (calc) {
          shareSGD = calc.sgdPerMinor.times(e.share);
          const owedMinor = e.payment.total - e.share;
          owedSGD = calc.sgdPerMinor.times(owedMinor);
          if (owedMinor !== 0) {
            owedLocal[cur] = (owedLocal[cur] ?? 0) + owedMinor;
          }
        }
      } else {
        // Account payment (direct SGD/MYR or foreign card tap)
        const acct = accountsById.get(e.payment.accountId);
        if (!acct) {
          warnings.push({
            code: 'missing_account',
            message: `Expense "${e.description}" references unknown account ${e.payment.accountId}`,
            entityId: e.id,
          });
        } else {
          if (cur === acct.billingCurrency) {
            const res = toSGD(
              e.payment.total,
              acct.billingCurrency,
              trip.rates,
              e.rateOverride,
            );
            if (res.missingRate) {
              warnings.push({
                code: 'missing_rate',
                message: `Missing ${acct.billingCurrency}->SGD rate for "${e.description}"`,
                entityId: e.id,
                currency: acct.billingCurrency,
              });
            }
            paymentSGD = res.sgd;
          } else if (e.payment.billedAmount !== undefined) {
            const res = toSGD(
              e.payment.billedAmount,
              acct.billingCurrency,
              trip.rates,
              e.rateOverride,
            );
            if (res.missingRate) {
              warnings.push({
                code: 'missing_rate',
                message: `Missing ${acct.billingCurrency}->SGD rate for billed "${e.description}"`,
                entityId: e.id,
                currency: acct.billingCurrency,
              });
            }
            paymentSGD = res.sgd;
          } else {
            isEstimated = true;
            const sgdPerUnit = resolveSgdPerUnit(cur, e.rateOverride, e.id);
            paymentSGD = fromMinor(e.payment.total, cur).times(sgdPerUnit);
          }

          totalAccountPaymentSGD = totalAccountPaymentSGD.plus(paymentSGD);

          const src = accountSourcesMap.get(acct.id) ?? { sgd: ZERO, estimatedSgd: ZERO };
          src.sgd = src.sgd.plus(paymentSGD);
          if (isEstimated) {
            src.estimatedSgd = src.estimatedSgd.plus(paymentSGD);
            estimatedCount += 1;
            estimatedTotalSGD = estimatedTotalSGD.plus(paymentSGD);
            estimatedExpenseIds.push(e.id);
          }
          accountSourcesMap.set(acct.id, src);

          if (e.payment.total !== 0) {
            const sgdPerMinor = paymentSGD.div(e.payment.total);
            shareSGD = sgdPerMinor.times(e.share);
            const owedMinor = e.payment.total - e.share;
            owedSGD = sgdPerMinor.times(owedMinor);
            if (owedMinor !== 0) {
              owedLocal[cur] = (owedLocal[cur] ?? 0) + owedMinor;
            }
          }
        }
      }
    }

    expenseValuations[e.id] = {
      expenseId: e.id,
      shareSGD,
      paymentSGD,
      owedSGD,
      oweSGD,
      isEstimated,
    };

    byCategory[e.category] = byCategory[e.category].plus(shareSGD);

    totalOwedSGD = totalOwedSGD.plus(owedSGD);
    totalOweSGD = totalOweSGD.plus(oweSGD);
    if (!owedSGD.eq(0)) {
      owedSGDByCur.set(cur, (owedSGDByCur.get(cur) ?? ZERO).plus(owedSGD));
    }
    if (!oweSGD.eq(0)) {
      oweSGDByCur.set(cur, (oweSGDByCur.get(cur) ?? ZERO).plus(oweSGD));
    }

    byDayMap.set(e.date, (byDayMap.get(e.date) ?? ZERO).plus(shareSGD));
    if (!isBookingCategory(e.category)) {
      groundByDayMap.set(e.date, (groundByDayMap.get(e.date) ?? ZERO).plus(shareSGD));
    }

    const trimmedPlace = e.place?.trim();
    if (trimmedPlace) {
      byPlaceMap.set(trimmedPlace, (byPlaceMap.get(trimmedPlace) ?? ZERO).plus(shareSGD));
    }
  }

  // Strip zeroed currencies from owedLocal / oweLocal and compute netLocal per currency
  for (const key of Object.keys(owedLocal)) {
    if (owedLocal[key] === 0) {
      delete owedLocal[key];
    }
  }
  for (const key of Object.keys(oweLocal)) {
    if (oweLocal[key] === 0) {
      delete oweLocal[key];
    }
  }

  const netLocal: Record<CurrencyCode, Minor> = {};
  const groupCurrencies = new Set([...Object.keys(owedLocal), ...Object.keys(oweLocal)]);
  for (const cur of groupCurrencies) {
    const net = (owedLocal[cur] ?? 0) - (oweLocal[cur] ?? 0);
    if (net !== 0) {
      netLocal[cur] = net;
    }
  }

  // ---------------------------------------------------------------------------
  // Pass 4: Settlements & Group reconciliation
  // ---------------------------------------------------------------------------
  let receivedSgd = ZERO;
  let paidSgd = ZERO;
  let hasLegacySettlement = false;
  const clearedLocal: Record<CurrencyCode, Minor> = {};

  for (const s of settlements) {
    const res = toSGD(s.amount, s.currency, trip.rates, s.rateOverride);
    if (res.missingRate) {
      warnings.push({
        code: 'missing_rate',
        message: `Missing ${s.currency}->SGD rate for settlement on ${s.date}`,
        entityId: s.id,
        currency: s.currency,
      });
    }
    if (s.direction === 'received') {
      receivedSgd = receivedSgd.plus(res.sgd);
    } else {
      paidSgd = paidSgd.plus(res.sgd);
    }

    if (s.cleared === undefined) {
      hasLegacySettlement = true;
    } else {
      for (const item of s.cleared) {
        if (item.amount === 0) continue;
        const cur = item.currency.toUpperCase();
        clearedLocal[cur] = (clearedLocal[cur] ?? 0) + item.amount;
      }
    }
  }

  for (const key of Object.keys(clearedLocal)) {
    if (clearedLocal[key] === 0) {
      delete clearedLocal[key];
    }
  }

  // S = received - paid (received reduces totalSGD; paid increases totalSGD)
  const settledSGD = receivedSgd.minus(paidSgd);
  // G = owed - owe
  const netValuedSGD = totalOwedSGD.minus(totalOweSGD);
  const groupDeltaSGD = netValuedSGD.minus(settledSGD);

  const remainingLocal: Record<CurrencyCode, Minor> = {};
  const remainingValuedSGD: Record<CurrencyCode, Big> = {};
  let unsettledSGD = ZERO;
  let adjustmentSGD = ZERO;
  let isSettled = true;

  if (hasLegacySettlement) {
    // Legacy one-shot settlement (pre-itemized): treat entire group balance as settled
    adjustmentSGD = groupDeltaSGD;
    isSettled = true;
  } else {
    const allGroupCurrencies = new Set([
      ...Object.keys(netLocal),
      ...Object.keys(clearedLocal),
    ]);
    for (const cur of allGroupCurrencies) {
      const clearedForCur = clearedLocal[cur] ?? 0;
      const rem = (netLocal[cur] ?? 0) - clearedForCur;
      if (rem === 0) continue;
      remainingLocal[cur] = rem;
      let remSGD: Big;
      if (clearedForCur === 0) {
        // Untouched by settlements: preserve exact expense-side valuation
        remSGD = (owedSGDByCur.get(cur) ?? ZERO).minus(oweSGDByCur.get(cur) ?? ZERO);
      } else {
        const rate = lookupSgdPerUnit(cur);
        if (rate) {
          remSGD = fromMinor(rem, cur).times(rate);
        } else {
          if (!warnedMissingRateCurrencies.has(cur)) {
            warnedMissingRateCurrencies.add(cur);
            warnings.push({
              code: 'missing_rate',
              message: `Missing exchange rate for ${cur}`,
              currency: cur,
            });
          }
          remSGD = ZERO;
        }
      }
      remainingValuedSGD[cur] = remSGD;
      unsettledSGD = unsettledSGD.plus(remSGD);
    }

    isSettled = Object.keys(remainingLocal).length === 0;
    adjustmentSGD = groupDeltaSGD.minus(unsettledSGD);
  }

  const fxDifferenceSGD = adjustmentSGD.plus(totalConvertBackFxSGD);
  byCategory.unsettledGroup = unsettledSGD;
  byCategory.settlementAdjustment = fxDifferenceSGD;

  // Collect resolved SGD-per-unit rates for UI previews (e.g. SettlementForm)
  const currencyRates: Record<CurrencyCode, Big> = {};
  const rateCandidateCurrencies = new Set<CurrencyCode>([
    'SGD',
    ...Object.keys(trip.rates).map((c) => c.toUpperCase()),
    ...walletRateByCurrency.keys(),
    ...Object.keys(netLocal),
    ...Object.keys(clearedLocal),
  ]);
  if (trip.defaultCurrency) {
    rateCandidateCurrencies.add(trip.defaultCurrency.toUpperCase());
  }
  for (const cur of rateCandidateCurrencies) {
    const rate = lookupSgdPerUnit(cur);
    if (rate) {
      currencyRates[cur] = rate;
    }
  }

  // ---------------------------------------------------------------------------
  // Pass 5: Totals, spending slices, per-person, per-day, and sorted summaries
  // ---------------------------------------------------------------------------
  byCategory.unlogged = totalUnloggedSGD;
  byCategory.leftover = totalLeftoverSGD;
  byCategory.openingCash = totalOpeningSGD.neg();

  const bookingsSGD = byCategory.flights.plus(byCategory.accommodation);
  const groundByCategory = {} as Record<GroundCategoryId | 'unlogged', Big>;
  let groundSGD = totalUnloggedSGD;
  for (const catId of GROUND_CATEGORY_IDS) {
    groundByCategory[catId] = byCategory[catId];
    groundSGD = groundSGD.plus(byCategory[catId]);
  }
  groundByCategory.unlogged = totalUnloggedSGD;

  const spentSoFarSGD = bookingsSGD.plus(groundSGD);

  const totalSGD = totalWalletNetCostSGD.plus(totalAccountPaymentSGD).minus(settledSGD);
  const unitSize = Math.max(1, trip.unitSize || 1);
  const perPersonSGD = totalSGD.div(unitSize);

  const tripDays = computeTripDays(trip.startDate, trip.endDate);
  const perDaySGD = tripDays !== null ? groundSGD.div(tripDays) : null;

  const byDay = [...byDayMap.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([date, sgd]) => ({ date, sgd }));

  const groundByDay = [...groundByDayMap.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([date, sgd]) => ({ date, sgd }));

  const byPlace = [...byPlaceMap.entries()]
    .sort(([, a], [, b]) => b.cmp(a))
    .map(([place, sgd]) => ({ place, sgd }));

  const byAccount = [...accountSourcesMap.entries()].map(([accountId, val]) => ({
    accountId,
    sgd: val.sgd,
    estimatedSgd: val.estimatedSgd,
  }));

  return {
    totalSGD,
    perPersonSGD,
    perDaySGD,
    tripDays,
    byCategory,
    byDay,
    byPlace,
    spending: {
      groundSGD,
      groundByCategory,
      groundByDay,
      bookingsSGD,
      unloggedSGD: totalUnloggedSGD,
      leftoverSGD: totalLeftoverSGD,
      openingSGD: totalOpeningSGD,
      spentSoFarSGD,
    },
    wallets: walletStates,
    expenseValuations,
    sources: {
      byAccount,
      walletFunding: walletFundingSources,
      settlements: { receivedSgd, paidSgd },
    },
    group: {
      owedLocal,
      oweLocal,
      netLocal,
      clearedLocal,
      remainingLocal,
      remainingValuedSGD,
      netValuedSGD,
      settledSGD,
      unsettledSGD,
      adjustmentSGD,
      isSettled,
    },
    fxDifferenceSGD,
    currencyRates,
    estimated: {
      count: estimatedCount,
      sgd: estimatedTotalSGD,
      expenseIds: estimatedExpenseIds,
    },
    warnings,
  };
}
