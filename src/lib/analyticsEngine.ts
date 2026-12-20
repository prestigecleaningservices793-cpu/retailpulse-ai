import type {
  AcquisitionSourceRow,
  AnalyticsSnapshot,
  BenchmarkRow,
  CategoryPerformanceRow,
  ChannelPerformanceRow,
  CustomerSummaryRow,
  DiscountBandRow,
  FilterState,
  FrequencyBandRow,
  KpiMetrics,
  LocationPerformanceRow,
  MonthlyTrendPoint,
  OrderValueBandRow,
  ProductPerformanceRow,
  RetailModel,
  ReturnReasonRow,
  SaleRecord,
  TargetRecord,
  VerifiedAiContext,
} from '@/src/types/retail';
import { formatMonthLabel } from '@/src/lib/formatters';

export const SEPT_2026_BENCHMARKS = {
  netRevenue: 179698,
  grossProfit: 52586.83,
  grossMarginPct: 29.26,
  completedOrders: 530,
  averageOrderValue: 339.05,
  revenueTarget: 203600,
  gapToTarget: 23902,
  targetAchievementPct: 88.26,
};

function matchesFilters(s: SaleRecord, filters: FilterState): boolean {
  if (filters.month !== 'all' && s.yearMonth !== filters.month) return false;
  if (filters.locationId !== 'all' && s.locationId !== filters.locationId) return false;
  if (filters.category !== 'all' && s.category !== filters.category) return false;
  if (filters.channel !== 'all' && s.channel !== filters.channel) return false;
  return true;
}

function sumTargets(targets: TargetRecord[], filters: FilterState): {
  value: number | null;
  scopedNote: string | null;
} {
  if (targets.length === 0) {
    return { value: null, scopedNote: 'No Targets worksheet loaded.' };
  }
  const hasCategoryFilter = filters.category !== 'all';
  const hasChannelFilter = filters.channel !== 'all';
  const targetsHaveCategory = targets.some((t) => Boolean(t.category));

  const matched = targets.filter((t) => {
    if (filters.month !== 'all' && t.yearMonth !== filters.month) return false;
    if (filters.locationId !== 'all' && t.locationId !== filters.locationId && t.locationId !== 'ALL') {
      return false;
    }
    if (hasCategoryFilter && targetsHaveCategory && t.category && t.category !== filters.category) {
      return false;
    }
    return true;
  });

  if (matched.length === 0) {
    return { value: null, scopedNote: 'No target rows match the selected period/location.' };
  }

  let scopedNote: string | null = null;
  if (hasChannelFilter || (hasCategoryFilter && !targetsHaveCategory)) {
    scopedNote = 'Targets are defined at Month × Location grain; showing full target for selected period & location.';
  }

  const total = matched.reduce((acc, t) => acc + t.revenueTarget, 0);
  return { value: total, scopedNote };
}

function computeKpis(
  salesRows: SaleRecord[],
  targets: TargetRecord[],
  filters: FilterState,
): KpiMetrics {
  const completedLines = salesRows.filter((s) => s.isCompleted);
  const cancelledLines = salesRows.filter((s) => s.isCancelled);

  const grossBeforeReturns = completedLines.reduce((acc, s) => acc + s.netBeforeReturns, 0);
  const discountTotal = completedLines.reduce((acc, s) => acc + s.discountAmount, 0);
  const grossListTotal = completedLines.reduce((acc, s) => acc + s.grossLineAmount, 0);
  const returnedRevenue = completedLines.reduce((acc, s) => acc + s.returnedRevenue, 0);
  const returnedUnits = completedLines.reduce((acc, s) => acc + s.returnedQty, 0);
  const netUnits = completedLines.reduce((acc, s) => acc + s.netUnits, 0);
  const reversedReturnCost = completedLines.reduce((acc, s) => acc + s.returnedCost, 0);
  const netRevenue = completedLines.reduce((acc, s) => acc + s.netRevenue, 0);
  const grossProfit = completedLines.reduce((acc, s) => acc + s.grossProfit, 0);

  const completedOrderIds = new Set(completedLines.map((s) => s.orderId));
  const cancelledOrderIds = new Set(cancelledLines.map((s) => s.orderId));
  const completedOrders = completedOrderIds.size;
  const cancelledOrders = cancelledOrderIds.size;
  const cancelledValue = cancelledLines.reduce((acc, s) => acc + s.netBeforeReturns, 0);

  const grossMarginPct = netRevenue > 0 ? (grossProfit / netRevenue) * 100 : 0;
  const averageOrderValue = completedOrders > 0 ? netRevenue / completedOrders : 0;
  const discountRatePct = grossListTotal > 0 ? (discountTotal / grossListTotal) * 100 : 0;
  const returnRatePct = grossBeforeReturns > 0 ? (returnedRevenue / grossBeforeReturns) * 100 : 0;

  // Customer repeat rate within the active filtered scope
  const ordersByCustomer = new Map<string, Set<string>>();
  for (const s of completedLines) {
    if (!s.customerId || s.customerId === 'UNKNOWN') continue;
    const set = ordersByCustomer.get(s.customerId) ?? new Set<string>();
    set.add(s.orderId);
    ordersByCustomer.set(s.customerId, set);
  }
  const activeCustomers = ordersByCustomer.size;
  let repeatCustomers = 0;
  ordersByCustomer.forEach((orderSet) => {
    if (orderSet.size >= 2) repeatCustomers++;
  });
  const newCustomers = activeCustomers - repeatCustomers;
  const repeatCustomerRatePct = activeCustomers > 0 ? (repeatCustomers / activeCustomers) * 100 : 0;

  const targetRes = sumTargets(targets, filters);
  const revenueTarget = targetRes.value;
  const revenueGap = revenueTarget !== null ? revenueTarget - netRevenue : null;
  const targetAchievementPct =
    revenueTarget !== null && revenueTarget > 0 ? (netRevenue / revenueTarget) * 100 : null;

  return {
    netRevenue,
    grossBeforeReturns,
    discountTotal,
    discountRatePct,
    returnedRevenue,
    returnRatePct,
    returnedUnits,
    netUnits,
    grossProfit,
    grossMarginPct,
    completedOrders,
    cancelledOrders,
    cancelledValue,
    averageOrderValue,
    revenueTarget,
    targetScopedNote: targetRes.scopedNote,
    revenueGap,
    targetAchievementPct,
    activeCustomers,
    repeatCustomers,
    newCustomers,
    repeatCustomerRatePct,
    orderLinesCompleted: completedLines.length,
    reversedReturnCost,
  };
}

function buildSept2026Benchmarks(model: RetailModel): {
  available: boolean;
  rows: BenchmarkRow[];
} {
  const septFilters: FilterState = {
    month: '2026-09',
    locationId: 'all',
    category: 'all',
    channel: 'all',
  };
  const septRows = model.sales.filter((s) => s.yearMonth === '2026-09');
  const available = septRows.length > 0;
  const k = available ? computeKpis(septRows, model.targets, septFilters) : null;

  const row = (
    metric: string,
    key: string,
    referenceValue: number,
    calculatedValue: number | null,
    format: BenchmarkRow['format'],
    tolerance: number,
    note?: string,
  ): BenchmarkRow => {
    if (calculatedValue === null || !available) {
      return {
        metric,
        key,
        referenceValue,
        calculatedValue: null,
        format,
        tolerance,
        variance: null,
        status: 'unavailable',
        note: 'No September 2026 sales rows detected in uploaded workbook.',
      };
    }
    const variance = calculatedValue - referenceValue;
    return {
      metric,
      key,
      referenceValue,
      calculatedValue,
      format,
      tolerance,
      variance,
      status: Math.abs(variance) <= tolerance ? 'match' : 'variance',
      note,
    };
  };

  return {
    available,
    rows: [
      row('Net Revenue', 'netRevenue', SEPT_2026_BENCHMARKS.netRevenue, k ? k.netRevenue : null, 'currency', 1),
      row('Gross Profit', 'grossProfit', SEPT_2026_BENCHMARKS.grossProfit, k ? k.grossProfit : null, 'currencyExact', 0.5),
      row('Gross Margin', 'grossMarginPct', SEPT_2026_BENCHMARKS.grossMarginPct, k ? k.grossMarginPct : null, 'percent', 0.05),
      row('Completed Orders', 'completedOrders', SEPT_2026_BENCHMARKS.completedOrders, k ? k.completedOrders : null, 'integer', 0),
      row('Average Order Value', 'averageOrderValue', SEPT_2026_BENCHMARKS.averageOrderValue, k ? k.averageOrderValue : null, 'currencyExact', 0.1),
      row('Revenue Target', 'revenueTarget', SEPT_2026_BENCHMARKS.revenueTarget, k ? k.revenueTarget : null, 'currency', 1),
      row('Gap to Target', 'gapToTarget', SEPT_2026_BENCHMARKS.gapToTarget, k ? k.revenueGap : null, 'currency', 1),
      row('Target Achievement', 'targetAchievementPct', SEPT_2026_BENCHMARKS.targetAchievementPct, k ? k.targetAchievementPct : null, 'percent', 0.05),
    ],
  };
}

export function computeAnalyticsSnapshot(
  model: RetailModel,
  filters: FilterState,
): AnalyticsSnapshot {
  const filteredSales = model.sales.filter((s) => matchesFilters(s, filters));
  const completedSales = filteredSales.filter((s) => s.isCompleted);
  const kpis = computeKpis(filteredSales, model.targets, filters);

  // Period label
  const periodLabel =
    filters.month === 'all'
      ? model.cleaningReport.availableMonths.length > 0
        ? `${formatMonthLabel(model.cleaningReport.availableMonths[0])} – ${formatMonthLabel(model.cleaningReport.availableMonths[model.cleaningReport.availableMonths.length - 1])}`
        : 'All Periods'
      : formatMonthLabel(filters.month);

  // --- Monthly Trends (Respects Location/Category/Channel, shows full timeline so users compare trends) ---
  const trendBaseSales = model.sales.filter((s) => {
    if (filters.locationId !== 'all' && s.locationId !== filters.locationId) return false;
    if (filters.category !== 'all' && s.category !== filters.category) return false;
    if (filters.channel !== 'all' && s.channel !== filters.channel) return false;
    return true;
  });

  const monthSet = new Set<string>(model.cleaningReport.availableMonths);
  for (const t of model.targets) {
    if (/^\d{4}-\d{2}$/.test(t.yearMonth)) monthSet.add(t.yearMonth);
  }
  const sortedMonths = Array.from(monthSet).sort();

  const monthlyTrends: MonthlyTrendPoint[] = sortedMonths.map((ym) => {
    const mRows = trendBaseSales.filter((s) => s.yearMonth === ym);
    const mComp = mRows.filter((s) => s.isCompleted);
    const mCanc = mRows.filter((s) => s.isCancelled);
    const rev = mComp.reduce((a, s) => a + s.netRevenue, 0);
    const gp = mComp.reduce((a, s) => a + s.grossProfit, 0);
    const retRev = mComp.reduce((a, s) => a + s.returnedRevenue, 0);
    const ordCount = new Set(mComp.map((s) => s.orderId)).size;
    const cancCount = new Set(mCanc.map((s) => s.orderId)).size;
    const tgt = sumTargets(model.targets, { ...filters, month: ym }).value;
    return {
      yearMonth: ym,
      label: formatMonthLabel(ym),
      netRevenue: rev,
      grossProfit: gp,
      grossMarginPct: rev > 0 ? (gp / rev) * 100 : 0,
      target: tgt,
      targetAchievementPct: tgt !== null && tgt > 0 ? (rev / tgt) * 100 : null,
      completedOrders: ordCount,
      cancelledOrders: cancCount,
      returnedRevenue: retRev,
      aov: ordCount > 0 ? rev / ordCount : 0,
    };
  });

  // --- Product Performance ---
  const prodAgg = new Map<
    string,
    {
      productId: string;
      productName: string;
      category: string;
      subcategory: string;
      netUnits: number;
      netRevenue: number;
      grossBeforeReturns: number;
      grossList: number;
      grossProfit: number;
      discountTotal: number;
      returnedUnits: number;
      returnedRevenue: number;
      orders: Set<string>;
    }
  >();

  for (const s of completedSales) {
    const curr = prodAgg.get(s.productId) ?? {
      productId: s.productId,
      productName: s.productName,
      category: s.category,
      subcategory: s.subcategory,
      netUnits: 0,
      netRevenue: 0,
      grossBeforeReturns: 0,
      grossList: 0,
      grossProfit: 0,
      discountTotal: 0,
      returnedUnits: 0,
      returnedRevenue: 0,
      orders: new Set<string>(),
    };
    curr.netUnits += s.netUnits;
    curr.netRevenue += s.netRevenue;
    curr.grossBeforeReturns += s.netBeforeReturns;
    curr.grossList += s.grossLineAmount;
    curr.grossProfit += s.grossProfit;
    curr.discountTotal += s.discountAmount;
    curr.returnedUnits += s.returnedQty;
    curr.returnedRevenue += s.returnedRevenue;
    curr.orders.add(s.orderId);
    prodAgg.set(s.productId, curr);
  }

  const products: ProductPerformanceRow[] = Array.from(prodAgg.values())
    .map((p) => ({
      productId: p.productId,
      productName: p.productName,
      category: p.category,
      subcategory: p.subcategory,
      netUnits: p.netUnits,
      netRevenue: p.netRevenue,
      grossProfit: p.grossProfit,
      grossMarginPct: p.netRevenue > 0 ? (p.grossProfit / p.netRevenue) * 100 : 0,
      revenueSharePct: kpis.netRevenue > 0 ? (p.netRevenue / kpis.netRevenue) * 100 : 0,
      discountTotal: p.discountTotal,
      discountRatePct: p.grossList > 0 ? (p.discountTotal / p.grossList) * 100 : 0,
      returnedUnits: p.returnedUnits,
      returnedRevenue: p.returnedRevenue,
      returnRatePct: p.grossBeforeReturns > 0 ? (p.returnedRevenue / p.grossBeforeReturns) * 100 : 0,
      completedOrders: p.orders.size,
    }))
    .sort((a, b) => b.netRevenue - a.netRevenue);

  // --- Category Performance ---
  const catAgg = new Map<
    string,
    {
      netRevenue: number;
      grossProfit: number;
      netUnits: number;
      discountTotal: number;
      grossList: number;
      returnedRevenue: number;
      grossBeforeReturns: number;
    }
  >();
  for (const s of completedSales) {
    const c = catAgg.get(s.category) ?? {
      netRevenue: 0,
      grossProfit: 0,
      netUnits: 0,
      discountTotal: 0,
      grossList: 0,
      returnedRevenue: 0,
      grossBeforeReturns: 0,
    };
    c.netRevenue += s.netRevenue;
    c.grossProfit += s.grossProfit;
    c.netUnits += s.netUnits;
    c.discountTotal += s.discountAmount;
    c.grossList += s.grossLineAmount;
    c.returnedRevenue += s.returnedRevenue;
    c.grossBeforeReturns += s.netBeforeReturns;
    catAgg.set(s.category, c);
  }
  const categories: CategoryPerformanceRow[] = Array.from(catAgg.entries())
    .map(([category, c]) => ({
      category,
      netRevenue: c.netRevenue,
      grossProfit: c.grossProfit,
      grossMarginPct: c.netRevenue > 0 ? (c.grossProfit / c.netRevenue) * 100 : 0,
      revenueSharePct: kpis.netRevenue > 0 ? (c.netRevenue / kpis.netRevenue) * 100 : 0,
      netUnits: c.netUnits,
      discountRatePct: c.grossList > 0 ? (c.discountTotal / c.grossList) * 100 : 0,
      returnRatePct: c.grossBeforeReturns > 0 ? (c.returnedRevenue / c.grossBeforeReturns) * 100 : 0,
      returnedRevenue: c.returnedRevenue,
    }))
    .sort((a, b) => b.netRevenue - a.netRevenue);

  // --- Location Performance (Grain-safe targets per location) ---
  const locIds = new Set<string>(model.locations.map((l) => l.locationId));
  for (const s of filteredSales) locIds.add(s.locationId);
  const locLookup = new Map(model.locations.map((l) => [l.locationId, l]));

  const locations: LocationPerformanceRow[] = Array.from(locIds)
    .filter((id) => filters.locationId === 'all' || id === filters.locationId)
    .map((locationId) => {
      const lRows = filteredSales.filter((s) => s.locationId === locationId);
      const lComp = lRows.filter((s) => s.isCompleted);
      const lCanc = lRows.filter((s) => s.isCancelled);
      const meta = locLookup.get(locationId);
      const netRevenue = lComp.reduce((a, s) => a + s.netRevenue, 0);
      const grossProfit = lComp.reduce((a, s) => a + s.grossProfit, 0);
      const grossBeforeReturns = lComp.reduce((a, s) => a + s.netBeforeReturns, 0);
      const returnedRevenue = lComp.reduce((a, s) => a + s.returnedRevenue, 0);
      const discountTotal = lComp.reduce((a, s) => a + s.discountAmount, 0);
      const grossList = lComp.reduce((a, s) => a + s.grossLineAmount, 0);
      const completedOrders = new Set(lComp.map((s) => s.orderId)).size;
      const cancelledOrders = new Set(lCanc.map((s) => s.orderId)).size;
      const tgtRows = model.targets.filter((t) => {
        if (filters.month !== 'all' && t.yearMonth !== filters.month) return false;
        return t.locationId === locationId;
      });
      const target = tgtRows.length > 0 ? tgtRows.reduce((a, t) => a + t.revenueTarget, 0) : null;

      return {
        locationId,
        locationName: meta?.locationName || lRows[0]?.locationName || locationId,
        city: meta?.city || lRows[0]?.city || '—',
        region: meta?.region || lRows[0]?.region || 'UK',
        storeType: meta?.storeType || 'Retail Store',
        netRevenue,
        grossProfit,
        grossMarginPct: netRevenue > 0 ? (grossProfit / netRevenue) * 100 : 0,
        target,
        targetAchievementPct: target !== null && target > 0 ? (netRevenue / target) * 100 : null,
        revenueGap: target !== null ? target - netRevenue : null,
        completedOrders,
        cancelledOrders,
        aov: completedOrders > 0 ? netRevenue / completedOrders : 0,
        returnRatePct: grossBeforeReturns > 0 ? (returnedRevenue / grossBeforeReturns) * 100 : 0,
        discountRatePct: grossList > 0 ? (discountTotal / grossList) * 100 : 0,
      };
    })
    .filter((l) => l.completedOrders > 0 || l.cancelledOrders > 0 || (l.target ?? 0) > 0)
    .sort((a, b) => b.netRevenue - a.netRevenue);

  // --- Channel Performance ---
  const chAgg = new Map<string, { rev: number; gp: number; orders: Set<string> }>();
  for (const s of completedSales) {
    const c = chAgg.get(s.channel) ?? { rev: 0, gp: 0, orders: new Set<string>() };
    c.rev += s.netRevenue;
    c.gp += s.grossProfit;
    c.orders.add(s.orderId);
    chAgg.set(s.channel, c);
  }
  const channels: ChannelPerformanceRow[] = Array.from(chAgg.entries())
    .map(([channel, c]) => ({
      channel,
      netRevenue: c.rev,
      grossProfit: c.gp,
      grossMarginPct: c.rev > 0 ? (c.gp / c.rev) * 100 : 0,
      completedOrders: c.orders.size,
      aov: c.orders.size > 0 ? c.rev / c.orders.size : 0,
      sharePct: kpis.netRevenue > 0 ? (c.rev / kpis.netRevenue) * 100 : 0,
    }))
    .sort((a, b) => b.netRevenue - a.netRevenue);

  // --- Return Reasons (allocated by original sale's filtered set) ---
  const activeSaleIds = new Set(completedSales.map((s) => s.saleId));
  const reasonAgg = new Map<string, { count: number; units: number; refund: number; cost: number }>();
  for (const r of model.returns) {
    if (!r.allocatedSaleKey || !activeSaleIds.has(r.allocatedSaleKey)) continue;
    const curr = reasonAgg.get(r.reason) ?? { count: 0, units: 0, refund: 0, cost: 0 };
    curr.count += 1;
    curr.units += r.returnedQty;
    curr.refund += r.refundAmount;
    curr.cost += r.reversedCost;
    reasonAgg.set(r.reason, curr);
  }
  const totalReasonRefund = Array.from(reasonAgg.values()).reduce((a, r) => a + r.refund, 0);
  const returnReasons: ReturnReasonRow[] = Array.from(reasonAgg.entries())
    .map(([reason, r]) => ({
      reason,
      count: r.count,
      returnedUnits: r.units,
      refundValue: r.refund,
      reversedCost: r.cost,
      sharePct: totalReasonRefund > 0 ? (r.refund / totalReasonRefund) * 100 : 0,
    }))
    .sort((a, b) => b.refundValue - a.refundValue);

  // --- Discount Bands ---
  const discDefs = [
    { band: 'No Discount (0%)', min: -0.01, max: 0.001 },
    { band: 'Low (0.1%–10%)', min: 0.001, max: 10.001 },
    { band: 'Moderate (10.1%–20%)', min: 10.001, max: 20.001 },
    { band: 'Deep (>20%)', min: 20.001, max: 1000 },
  ];
  const discountBands: DiscountBandRow[] = discDefs.map((def) => {
    const rows = completedSales.filter((s) => s.discountPct > def.min && s.discountPct <= def.max);
    const netRev = rows.reduce((a, s) => a + s.netRevenue, 0);
    const gp = rows.reduce((a, s) => a + s.grossProfit, 0);
    const disc = rows.reduce((a, s) => a + s.discountAmount, 0);
    return {
      band: def.band,
      orderLines: rows.length,
      netRevenue: netRev,
      grossProfit: gp,
      grossMarginPct: netRev > 0 ? (gp / netRev) * 100 : 0,
      discountTotal: disc,
    };
  });

  // --- Customer Summaries ---
  const custLookup = new Map(model.customers.map((c) => [c.customerId, c]));
  const custAgg = new Map<
    string,
    {
      orders: Set<string>;
      cancelledOrders: Set<string>;
      netUnits: number;
      netRevenue: number;
      grossProfit: number;
      returnedRevenue: number;
      dates: string[];
      fallbackName: string;
      fallbackSource: string;
      fallbackCity: string;
      fallbackRegion: string;
    }
  >();

  for (const s of filteredSales) {
    if (!s.customerId || s.customerId === 'UNKNOWN') continue;
    const c = custAgg.get(s.customerId) ?? {
      orders: new Set<string>(),
      cancelledOrders: new Set<string>(),
      netUnits: 0,
      netRevenue: 0,
      grossProfit: 0,
      returnedRevenue: 0,
      dates: [],
      fallbackName: s.customerName,
      fallbackSource: s.acquisitionSource,
      fallbackCity: s.city,
      fallbackRegion: s.region,
    };
    if (s.isCompleted) {
      c.orders.add(s.orderId);
      c.netUnits += s.netUnits;
      c.netRevenue += s.netRevenue;
      c.grossProfit += s.grossProfit;
      c.returnedRevenue += s.returnedRevenue;
      if (s.saleDate) c.dates.push(s.saleDate);
    } else if (s.isCancelled) {
      c.cancelledOrders.add(s.orderId);
    }
    custAgg.set(s.customerId, c);
  }

  const customers: CustomerSummaryRow[] = Array.from(custAgg.entries())
    .map(([customerId, c]) => {
      const meta = custLookup.get(customerId);
      const sortedDates = c.dates.sort();
      return {
        customerId,
        customerName: meta?.customerName || c.fallbackName || customerId,
        segment: meta?.segment || 'Standard',
        acquisitionSource: meta?.acquisitionSource || c.fallbackSource || 'Unknown',
        city: meta?.city || c.fallbackCity || 'Unknown',
        region: meta?.region || c.fallbackRegion || 'UK',
        completedOrders: c.orders.size,
        cancelledOrders: c.cancelledOrders.size,
        netUnits: c.netUnits,
        netRevenue: c.netRevenue,
        grossProfit: c.grossProfit,
        aov: c.orders.size > 0 ? c.netRevenue / c.orders.size : 0,
        firstOrderDate: sortedDates[0] ?? '—',
        lastOrderDate: sortedDates[sortedDates.length - 1] ?? '—',
        returnedRevenue: c.returnedRevenue,
        isRepeat: c.orders.size >= 2,
      };
    })
    .filter((c) => c.completedOrders > 0 || c.cancelledOrders > 0)
    .sort((a, b) => b.netRevenue - a.netRevenue);

  // --- Acquisition Source Breakdown ---
  const activeCustomersOnly = customers.filter((c) => c.completedOrders > 0);
  const srcAgg = new Map<
    string,
    { customers: number; repeatCustomers: number; netRevenue: number; grossProfit: number; orders: number }
  >();
  for (const c of activeCustomersOnly) {
    const s = srcAgg.get(c.acquisitionSource) ?? {
      customers: 0,
      repeatCustomers: 0,
      netRevenue: 0,
      grossProfit: 0,
      orders: 0,
    };
    s.customers += 1;
    if (c.isRepeat) s.repeatCustomers += 1;
    s.netRevenue += c.netRevenue;
    s.grossProfit += c.grossProfit;
    s.orders += c.completedOrders;
    srcAgg.set(c.acquisitionSource, s);
  }
  const acquisitionSources: AcquisitionSourceRow[] = Array.from(srcAgg.entries())
    .map(([source, s]) => ({
      source,
      customers: s.customers,
      repeatCustomers: s.repeatCustomers,
      repeatRatePct: s.customers > 0 ? (s.repeatCustomers / s.customers) * 100 : 0,
      netRevenue: s.netRevenue,
      grossProfit: s.grossProfit,
      completedOrders: s.orders,
      aov: s.orders > 0 ? s.netRevenue / s.orders : 0,
      revenueSharePct: kpis.netRevenue > 0 ? (s.netRevenue / kpis.netRevenue) * 100 : 0,
    }))
    .sort((a, b) => b.netRevenue - a.netRevenue);

  // --- Customer Frequency Distribution ---
  const freqDefs = [
    { band: '1 order', match: (n: number) => n === 1 },
    { band: '2 orders', match: (n: number) => n === 2 },
    { band: '3–4 orders', match: (n: number) => n >= 3 && n <= 4 },
    { band: '5+ orders', match: (n: number) => n >= 5 },
  ];
  const totalActiveCust = activeCustomersOnly.length;
  const frequencyBands: FrequencyBandRow[] = freqDefs.map((def) => {
    const subset = activeCustomersOnly.filter((c) => def.match(c.completedOrders));
    const rev = subset.reduce((a, c) => a + c.netRevenue, 0);
    return {
      band: def.band,
      customers: subset.length,
      netRevenue: rev,
      shareCustomersPct: totalActiveCust > 0 ? (subset.length / totalActiveCust) * 100 : 0,
      shareRevenuePct: kpis.netRevenue > 0 ? (rev / kpis.netRevenue) * 100 : 0,
    };
  });

  // --- Order Value Distribution ---
  const orderTotals = new Map<string, number>();
  for (const s of completedSales) {
    orderTotals.set(s.orderId, (orderTotals.get(s.orderId) ?? 0) + s.netRevenue);
  }
  const orderVals = Array.from(orderTotals.values());
  const ovDefs = [
    { band: 'Under £100', min: -1e9, max: 100 },
    { band: '£100–£249', min: 100, max: 250 },
    { band: '£250–£499', min: 250, max: 500 },
    { band: '£500–£999', min: 500, max: 1000 },
    { band: '£1,000+', min: 1000, max: 1e12 },
  ];
  const orderValueBands: OrderValueBandRow[] = ovDefs.map((def) => {
    const matched = orderVals.filter((v) => v >= def.min && v < def.max);
    const rev = matched.reduce((a, v) => a + v, 0);
    return {
      band: def.band,
      orders: matched.length,
      netRevenue: rev,
      shareOrdersPct: orderVals.length > 0 ? (matched.length / orderVals.length) * 100 : 0,
    };
  });

  // --- New vs Repeat Customers by Month (using historical first-purchase month) ---
  const firstPurchaseMonth = new Map<string, string>();
  for (const s of model.sales) {
    if (!s.isCompleted || !s.customerId || s.customerId === 'UNKNOWN') continue;
    const existing = firstPurchaseMonth.get(s.customerId);
    if (!existing || s.yearMonth < existing) {
      firstPurchaseMonth.set(s.customerId, s.yearMonth);
    }
  }
  const newVsRepeatByMonth = sortedMonths.map((ym) => {
    const mCustomers = new Set(
      trendBaseSales
        .filter((s) => s.isCompleted && s.yearMonth === ym && s.customerId && s.customerId !== 'UNKNOWN')
        .map((s) => s.customerId),
    );
    let newC = 0;
    let repC = 0;
    mCustomers.forEach((cid) => {
      if (firstPurchaseMonth.get(cid) === ym) newC++;
      else repC++;
    });
    const total = newC + repC;
    return {
      yearMonth: ym,
      label: formatMonthLabel(ym),
      newCustomers: newC,
      repeatCustomers: repC,
      repeatRatePct: total > 0 ? (repC / total) * 100 : 0,
    };
  });

  const sept = buildSept2026Benchmarks(model);

  return {
    periodLabel,
    filters,
    kpis,
    monthlyTrends,
    products,
    categories,
    locations,
    channels,
    returnReasons,
    discountBands,
    acquisitionSources,
    frequencyBands,
    orderValueBands,
    customers,
    newVsRepeatByMonth,
    september2026Benchmarks: sept.rows,
    september2026Available: sept.available,
  };
}

export function buildVerifiedAiContext(
  model: RetailModel,
  snapshot: AnalyticsSnapshot,
): VerifiedAiContext {
  const bottomProducts = [...snapshot.products]
    .filter((p) => p.completedOrders > 0)
    .sort((a, b) => a.grossMarginPct - b.grossMarginPct)
    .slice(0, 8);

  return {
    workbookName: model.cleaningReport.fileName,
    reportingPeriod: snapshot.periodLabel,
    activeFilters: snapshot.filters,
    dateRange: {
      start: model.cleaningReport.dateRangeStart,
      end: model.cleaningReport.dateRangeEnd,
    },
    kpis: snapshot.kpis,
    monthlyTrends: snapshot.monthlyTrends,
    topProducts: snapshot.products.slice(0, 10),
    bottomProducts,
    categories: snapshot.categories,
    locations: snapshot.locations,
    channels: snapshot.channels,
    returnReasons: snapshot.returnReasons.slice(0, 10),
    discountBands: snapshot.discountBands,
    acquisitionSources: snapshot.acquisitionSources,
    frequencyBands: snapshot.frequencyBands,
    dataQualitySummary: {
      duplicateRowsRemoved: model.cleaningReport.duplicateRowsRemoved,
      cancelledRowsPreserved: model.cleaningReport.cancelledRowsPreserved,
      missingSourcesFilled: model.cleaningReport.missingSourcesFilled,
      matchedReturnsCount: model.cleaningReport.matchedReturnsCount,
      unmatchedReturnsCount: model.cleaningReport.unmatchedReturnsCount,
      totalReversedCost: model.cleaningReport.totalReversedCost,
    },
    september2026Benchmarks: snapshot.september2026Benchmarks,
  };
}
