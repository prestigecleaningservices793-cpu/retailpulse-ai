export type SheetKey =
  | 'sales'
  | 'products'
  | 'customers'
  | 'locations'
  | 'targets'
  | 'returns'
  | 'dictionary'
  | 'startHere';

export type ViewId =
  | 'overview'
  | 'products'
  | 'customers'
  | 'insights'
  | 'quality';

export interface SaleRecord {
  rowNumber: number;
  saleId: string;
  orderId: string;
  saleDate: string; // YYYY-MM-DD
  yearMonth: string; // YYYY-MM
  customerId: string;
  productId: string;
  locationId: string;
  channel: string;
  quantity: number;
  unitPrice: number;
  unitCost: number;
  discountPct: number; // 0..100
  discountAmount: number;
  grossLineAmount: number;
  netBeforeReturns: number;
  costBeforeReturns: number;
  status: string;
  isCancelled: boolean;
  isCompleted: boolean;
  rawStatus: string;
  // Return allocation fields (allocated to original sale & original sale date)
  returnedQty: number;
  returnedRevenue: number;
  returnedCost: number;
  returnCount: number;
  returnReasons: string[];
  // Net values after return allocation
  netUnits: number;
  netRevenue: number;
  netCost: number;
  grossProfit: number;
  // Enriched lookup fields (read-only joins preserving grain)
  productName: string;
  category: string;
  subcategory: string;
  locationName: string;
  region: string;
  city: string;
  customerName: string;
  acquisitionSource: string;
}

export interface ProductRecord {
  productId: string;
  sku: string;
  productName: string;
  category: string;
  subcategory: string;
  brand: string;
  catalogUnitPrice: number;
  catalogUnitCost: number;
  active: boolean;
}

export interface CustomerRecord {
  customerId: string;
  customerName: string;
  email: string;
  segment: string;
  acquisitionSource: string;
  rawAcquisitionSource: string;
  signupDate: string;
  city: string;
  region: string;
  sourceWasMissing: boolean;
}

export interface LocationRecord {
  locationId: string;
  locationName: string;
  city: string;
  region: string;
  storeType: string;
  channel: string;
  openDate: string;
}

export interface TargetRecord {
  rowNumber: number;
  yearMonth: string; // YYYY-MM
  locationId: string;
  locationName: string;
  category?: string;
  revenueTarget: number;
  marginTargetPct?: number;
  ordersTarget?: number;
}

export interface ReturnRecord {
  rowNumber: number;
  returnId: string;
  saleId: string;
  orderId: string;
  productId: string;
  returnDate: string; // YYYY-MM-DD
  returnedQty: number;
  refundAmount: number;
  reason: string;
  allocatedSaleKey: string | null;
  allocatedSaleDate: string | null;
  allocatedUnitCost: number;
  reversedCost: number;
  matchMethod: 'saleId' | 'orderProduct' | 'orderOnly' | 'unmatched';
}

export interface ReferenceRow {
  sheet: 'dictionary' | 'startHere';
  rowNumber: number;
  values: Record<string, string>;
}

export interface DuplicateRowLog {
  rowNumber: number;
  saleId: string;
  orderId: string;
  saleDate: string;
  productId: string;
  locationId: string;
  customerId: string;
  quantity: number;
  netAmount: number;
  keptRowNumber: number;
  reason: string;
}

export interface CleaningStepLog {
  id: string;
  step: string;
  dataset: string;
  affectedCount: number;
  severity: 'info' | 'warning' | 'fixed';
  summary: string;
  examples: string[];
}

export interface DataQualityIssue {
  id: string;
  dataset: string;
  severity: 'error' | 'warning' | 'info';
  code: string;
  message: string;
  rowCount: number;
  sampleRows: string[];
}

export interface SheetSummary {
  key: SheetKey;
  label: string;
  found: boolean;
  sheetName: string | null;
  rawRowCount: number;
  cleanRowCount: number;
  detectedColumns: string[];
  mappedFields: Record<string, string>;
}

export interface CleaningReport {
  fileName: string;
  fileSizeBytes: number;
  ingestedAt: string;
  sheets: SheetSummary[];
  rawSalesCount: number;
  cleanSalesCount: number;
  duplicateRowsRemoved: number;
  cancelledRowsPreserved: number;
  missingSourcesFilled: number;
  textStandardisedCount: number;
  totalReturnsCount: number;
  matchedReturnsCount: number;
  unmatchedReturnsCount: number;
  totalReversedCost: number;
  totalRefundValue: number;
  dateRangeStart: string | null;
  dateRangeEnd: string | null;
  availableMonths: string[];
  removedDuplicates: DuplicateRowLog[];
  cleaningSteps: CleaningStepLog[];
  issues: DataQualityIssue[];
}

export interface RetailModel {
  sales: SaleRecord[]; // Deduplicated, cancelled orders preserved with isCancelled=true
  products: ProductRecord[];
  customers: CustomerRecord[];
  locations: LocationRecord[];
  targets: TargetRecord[];
  returns: ReturnRecord[];
  dictionaryRows: ReferenceRow[];
  dictionaryHeaders: string[];
  startHereRows: ReferenceRow[];
  startHereHeaders: string[];
  cleaningReport: CleaningReport;
}

export interface FilterState {
  month: string; // 'all' or 'YYYY-MM'
  locationId: string; // 'all' or locationId
  category: string; // 'all' or category
  channel: string; // 'all' or channel
}

export interface KpiMetrics {
  netRevenue: number;
  grossBeforeReturns: number;
  discountTotal: number;
  discountRatePct: number;
  returnedRevenue: number;
  returnRatePct: number;
  returnedUnits: number;
  netUnits: number;
  grossProfit: number;
  grossMarginPct: number;
  completedOrders: number;
  cancelledOrders: number;
  cancelledValue: number;
  averageOrderValue: number;
  revenueTarget: number | null;
  targetScopedNote: string | null;
  revenueGap: number | null; // target - netRevenue (positive = shortfall, negative = surplus)
  targetAchievementPct: number | null;
  activeCustomers: number;
  repeatCustomers: number;
  newCustomers: number;
  repeatCustomerRatePct: number;
  orderLinesCompleted: number;
  reversedReturnCost: number;
}

export interface BenchmarkRow {
  metric: string;
  key: string;
  referenceValue: number;
  calculatedValue: number | null;
  format: 'currency' | 'currencyExact' | 'percent' | 'integer';
  tolerance: number;
  variance: number | null;
  status: 'match' | 'variance' | 'unavailable';
  note?: string;
}

export interface MonthlyTrendPoint {
  yearMonth: string;
  label: string;
  netRevenue: number;
  grossProfit: number;
  grossMarginPct: number;
  target: number | null;
  targetAchievementPct: number | null;
  completedOrders: number;
  cancelledOrders: number;
  returnedRevenue: number;
  aov: number;
}

export interface ProductPerformanceRow {
  productId: string;
  productName: string;
  category: string;
  subcategory: string;
  netUnits: number;
  netRevenue: number;
  grossProfit: number;
  grossMarginPct: number;
  revenueSharePct: number;
  discountTotal: number;
  discountRatePct: number;
  returnedUnits: number;
  returnedRevenue: number;
  returnRatePct: number;
  completedOrders: number;
}

export interface CategoryPerformanceRow {
  category: string;
  netRevenue: number;
  grossProfit: number;
  grossMarginPct: number;
  revenueSharePct: number;
  netUnits: number;
  discountRatePct: number;
  returnRatePct: number;
  returnedRevenue: number;
}

export interface LocationPerformanceRow {
  locationId: string;
  locationName: string;
  city: string;
  region: string;
  storeType: string;
  netRevenue: number;
  grossProfit: number;
  grossMarginPct: number;
  target: number | null;
  targetAchievementPct: number | null;
  revenueGap: number | null;
  completedOrders: number;
  cancelledOrders: number;
  aov: number;
  returnRatePct: number;
  discountRatePct: number;
}

export interface ReturnReasonRow {
  reason: string;
  count: number;
  returnedUnits: number;
  refundValue: number;
  reversedCost: number;
  sharePct: number;
}

export interface DiscountBandRow {
  band: string;
  orderLines: number;
  netRevenue: number;
  grossProfit: number;
  grossMarginPct: number;
  discountTotal: number;
}

export interface ChannelPerformanceRow {
  channel: string;
  netRevenue: number;
  grossProfit: number;
  grossMarginPct: number;
  completedOrders: number;
  aov: number;
  sharePct: number;
}

export interface AcquisitionSourceRow {
  source: string;
  customers: number;
  repeatCustomers: number;
  repeatRatePct: number;
  netRevenue: number;
  grossProfit: number;
  completedOrders: number;
  aov: number;
  revenueSharePct: number;
}

export interface FrequencyBandRow {
  band: string;
  customers: number;
  netRevenue: number;
  shareCustomersPct: number;
  shareRevenuePct: number;
}

export interface OrderValueBandRow {
  band: string;
  orders: number;
  netRevenue: number;
  shareOrdersPct: number;
}

export interface CustomerSummaryRow {
  customerId: string;
  customerName: string;
  segment: string;
  acquisitionSource: string;
  city: string;
  region: string;
  completedOrders: number;
  cancelledOrders: number;
  netUnits: number;
  netRevenue: number;
  grossProfit: number;
  aov: number;
  firstOrderDate: string;
  lastOrderDate: string;
  returnedRevenue: number;
  isRepeat: boolean;
}

export interface AnalyticsSnapshot {
  periodLabel: string;
  filters: FilterState;
  kpis: KpiMetrics;
  monthlyTrends: MonthlyTrendPoint[];
  products: ProductPerformanceRow[];
  categories: CategoryPerformanceRow[];
  locations: LocationPerformanceRow[];
  channels: ChannelPerformanceRow[];
  returnReasons: ReturnReasonRow[];
  discountBands: DiscountBandRow[];
  acquisitionSources: AcquisitionSourceRow[];
  frequencyBands: FrequencyBandRow[];
  orderValueBands: OrderValueBandRow[];
  customers: CustomerSummaryRow[];
  newVsRepeatByMonth: Array<{
    yearMonth: string;
    label: string;
    newCustomers: number;
    repeatCustomers: number;
    repeatRatePct: number;
  }>;
  september2026Benchmarks: BenchmarkRow[];
  september2026Available: boolean;
}

export interface AiInsightItem {
  id: string;
  type: 'observation' | 'hypothesis' | 'recommendation';
  priority: 'high' | 'medium' | 'low';
  title: string;
  statement: string;
  supportingMetric: string;
  reportingPeriod: string;
  investigationQuestion: string;
  evidenceBasis: string;
}

export interface AiInsightResponse {
  executiveSummary: string;
  reportingPeriod: string;
  insights: AiInsightItem[];
  investigationQuestions: string[];
  dataLimitations: string[];
  generatedAt: string;
}

export interface AiChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  citedMetrics?: string[];
  timestamp: string;
}

export interface VerifiedAiContext {
  workbookName: string;
  reportingPeriod: string;
  activeFilters: FilterState;
  dateRange: { start: string | null; end: string | null };
  kpis: KpiMetrics;
  monthlyTrends: MonthlyTrendPoint[];
  topProducts: ProductPerformanceRow[];
  bottomProducts: ProductPerformanceRow[];
  categories: CategoryPerformanceRow[];
  locations: LocationPerformanceRow[];
  channels: ChannelPerformanceRow[];
  returnReasons: ReturnReasonRow[];
  discountBands: DiscountBandRow[];
  acquisitionSources: AcquisitionSourceRow[];
  frequencyBands: FrequencyBandRow[];
  dataQualitySummary: {
    duplicateRowsRemoved: number;
    cancelledRowsPreserved: number;
    missingSourcesFilled: number;
    matchedReturnsCount: number;
    unmatchedReturnsCount: number;
    totalReversedCost: number;
  };
  september2026Benchmarks: BenchmarkRow[];
}
