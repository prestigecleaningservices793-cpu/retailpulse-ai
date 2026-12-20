import type {
  CleaningReport,
  CleaningStepLog,
  CustomerRecord,
  DataQualityIssue,
  DuplicateRowLog,
  LocationRecord,
  ProductRecord,
  ReferenceRow,
  RetailModel,
  ReturnRecord,
  SaleRecord,
  SheetKey,
  SheetSummary,
  TargetRecord,
} from '@/src/types/retail';
import { normalizeHeader, type ParsedSheet, type ParsedWorkbook } from '@/src/lib/excelIngestion';

const REQUIRED_SHEETS: Array<{ key: SheetKey; label: string }> = [
  { key: 'sales', label: 'Sales' },
  { key: 'products', label: 'Products' },
  { key: 'customers', label: 'Customers' },
  { key: 'locations', label: 'Locations' },
  { key: 'targets', label: 'Targets' },
  { key: 'returns', label: 'Returns' },
  { key: 'dictionary', label: 'Dictionary' },
  { key: 'startHere', label: 'Start Here' },
];

class ColumnResolver {
  private readonly normalizedToActual = new Map<string, string>();
  private readonly claimedColumns = new Set<string>();
  public readonly mappedFields: Record<string, string> = {};

  constructor(private readonly headers: string[]) {
    for (const h of headers) {
      this.normalizedToActual.set(normalizeHeader(h), h);
    }
  }

  public find(
    fieldName: string,
    candidates: string[],
    options?: { allowShared?: boolean; excludeIfIncludes?: string[] },
  ): string | null {
    const exclude = (options?.excludeIfIncludes ?? []).map((t) => t.toLowerCase());
    const isAllowed = (actual: string) => {
      if (!options?.allowShared && this.claimedColumns.has(actual)) return false;
      const lower = actual.toLowerCase();
      if (exclude.some((t) => lower.includes(t))) return false;
      return true;
    };

    // 1. Exact normalized match
    for (const candidate of candidates) {
      const actual = this.normalizedToActual.get(normalizeHeader(candidate));
      if (actual && isAllowed(actual)) {
        this.claimedColumns.add(actual);
        this.mappedFields[fieldName] = actual;
        return actual;
      }
    }

    // 2. Safe one-way fuzzy match: column header contains candidate (never the reverse)
    for (const candidate of candidates) {
      const norm = normalizeHeader(candidate);
      if (norm.length < 4) continue;
      for (const [k, actual] of this.normalizedToActual.entries()) {
        if (k.includes(norm) && isAllowed(actual)) {
          this.claimedColumns.add(actual);
          this.mappedFields[fieldName] = actual;
          return actual;
        }
      }
    }
    return null;
  }

  public get(row: Record<string, unknown>, actualCol: string | null): unknown {
    if (!actualCol) return null;
    return row[actualCol] ?? null;
  }
}

function toCleanString(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value).replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
}

function toTitleCase(input: string): string {
  if (!input) return '';
  return input
    .toLowerCase()
    .split(' ')
    .map((word) => {
      if (['uk', 'gb', 'sku', 'id', 'tv', 'seo', 'ppc', 'crm', 'vat', 'b2b', 'b2c'].includes(word)) {
        return word.toUpperCase();
      }
      if (word.includes('-')) {
        return word
          .split('-')
          .map((part) => (part ? part[0].toUpperCase() + part.slice(1) : ''))
          .join('-');
      }
      return word ? word[0].toUpperCase() + word.slice(1) : '';
    })
    .join(' ');
}

function standardiseChannel(raw: string): { value: string; changed: boolean } {
  const clean = toCleanString(raw);
  if (!clean) return { value: 'Unknown', changed: raw !== 'Unknown' };
  const lower = clean.toLowerCase();
  let canonical = toTitleCase(clean);
  if (['online', 'web', 'website', 'ecommerce', 'e-commerce', 'e commerce', 'digital', 'online store'].includes(lower)) {
    canonical = 'Online';
  } else if (['in-store', 'in store', 'instore', 'store', 'retail store', 'physical', 'pos', 'brick and mortar'].includes(lower)) {
    canonical = 'In-Store';
  } else if (['mobile app', 'app', 'mobile', 'ios', 'android'].includes(lower)) {
    canonical = 'Mobile App';
  } else if (['click & collect', 'click and collect', 'bopis', 'c&c'].includes(lower)) {
    canonical = 'Click & Collect';
  } else if (['marketplace', 'third party', '3p'].includes(lower)) {
    canonical = 'Marketplace';
  }
  return { value: canonical, changed: canonical !== String(raw ?? '') };
}

function standardiseStatus(raw: string): { value: string; isCancelled: boolean; isCompleted: boolean; changed: boolean } {
  const clean = toCleanString(raw);
  const lower = clean.toLowerCase();
  if (!clean) {
    return { value: 'Completed', isCancelled: false, isCompleted: true, changed: false };
  }
  if (lower.includes('cancel') || lower.includes('void') || lower.includes('abort')) {
    return { value: 'Cancelled', isCancelled: true, isCompleted: false, changed: clean !== 'Cancelled' };
  }
  if (lower.includes('pending') || lower.includes('draft') || lower.includes('hold')) {
    return { value: 'Pending', isCancelled: false, isCompleted: false, changed: clean !== 'Pending' };
  }
  if (lower.includes('return') || lower.includes('refund')) {
    // Completed sale that later had a return — keep as Completed so return reversal logic handles it cleanly without double-excluding
    return { value: 'Completed (Returned)', isCancelled: false, isCompleted: true, changed: false };
  }
  return { value: 'Completed', isCancelled: false, isCompleted: true, changed: clean !== 'Completed' };
}

function standardiseAcquisitionSource(raw: unknown): { value: string; wasMissing: boolean; changed: boolean } {
  const clean = toCleanString(raw);
  const lower = clean.toLowerCase();
  if (
    !clean ||
    ['n/a', 'na', 'null', 'none', '-', '--', 'nil', 'missing', 'unknown', 'tbd', 'unassigned', 'unspecified', '?'].includes(lower)
  ) {
    const isActuallyMissing = !clean || ['n/a', 'na', 'null', 'none', '-', '--', 'nil', 'missing', 'tbd', 'unassigned', 'unspecified', '?'].includes(lower);
    return { value: 'Unknown', wasMissing: isActuallyMissing, changed: clean !== 'Unknown' };
  }
  let canonical = toTitleCase(clean);
  if (['organic search', 'organic', 'seo', 'google organic'].includes(lower)) canonical = 'Organic Search';
  else if (['paid search', 'ppc', 'sem', 'google ads', 'paid google'].includes(lower)) canonical = 'Paid Search';
  else if (['paid social', 'social ads', 'meta ads', 'facebook ads', 'instagram ads'].includes(lower)) canonical = 'Paid Social';
  else if (['organic social', 'social media', 'social'].includes(lower)) canonical = 'Social Media';
  else if (['email', 'email marketing', 'newsletter', 'crm', 'direct email'].includes(lower)) canonical = 'Email';
  else if (['direct', 'walk-in', 'walk in', 'in-store walk-in'].includes(lower)) canonical = 'Direct';
  else if (['referral', 'word of mouth', 'friend', 'refer a friend'].includes(lower)) canonical = 'Referral';
  else if (['affiliate', 'partner'].includes(lower)) canonical = 'Affiliate';
  return { value: canonical, wasMissing: false, changed: canonical !== String(raw ?? '') };
}

function standardiseTextField(raw: unknown, fallback = 'Unspecified'): { value: string; changed: boolean } {
  const clean = toCleanString(raw);
  if (!clean) return { value: fallback, changed: false };
  const canonical = toTitleCase(clean);
  return { value: canonical, changed: canonical !== String(raw ?? '') };
}

function parseNumber(value: unknown, fallback = 0): number {
  if (value === null || value === undefined || value === '') return fallback;
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : fallback;
  }
  const str = String(value).replace(/[£$,\s%]/g, '').replace(/[()]/g, (m) => (m === '(' ? '-' : ''));
  const num = Number(str);
  return Number.isFinite(num) ? num : fallback;
}

function parseDateIso(value: unknown): string {
  if (value === null || value === undefined || value === '') return '';
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const y = value.getUTCFullYear();
    const m = String(value.getUTCMonth() + 1).padStart(2, '0');
    const d = String(value.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  if (typeof value === 'number' && value > 20000 && value < 80000) {
    // Excel 1900 epoch serial date
    const epoch = Date.UTC(1899, 11, 30);
    const dt = new Date(epoch + Math.round(value) * 86400000);
    const y = dt.getUTCFullYear();
    const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const d = String(dt.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  const str = toCleanString(value);
  if (!str) return '';

  // YYYY-MM-DD (or with time)
  const isoMatch = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/.exec(str);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2].padStart(2, '0')}-${isoMatch[3].padStart(2, '0')}`;
  }
  // YYYY-MM
  const ymMatch = /^(\d{4})[-/](\d{1,2})$/.exec(str);
  if (ymMatch) {
    return `${ymMatch[1]}-${ymMatch[2].padStart(2, '0')}-01`;
  }
  // UK DD/MM/YYYY or DD-MM-YYYY
  const ukMatch = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/.exec(str);
  if (ukMatch) {
    const first = Number(ukMatch[1]);
    const second = Number(ukMatch[2]);
    // Assume UK DD/MM/YYYY unless second > 12
    const day = second > 12 ? second : first;
    const month = second > 12 ? first : second;
    return `${ukMatch[3]}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }
  // Month name like "Sep 2026" or "September 2026"
  const monthParsed = Date.parse(`1 ${str}`);
  if (!Number.isNaN(monthParsed)) {
    const dt = new Date(monthParsed);
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-01`;
  }
  const direct = Date.parse(str);
  if (!Number.isNaN(direct)) {
    const dt = new Date(direct);
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  }
  return str;
}

function toYearMonth(value: unknown): string {
  const iso = parseDateIso(value);
  if (/^\d{4}-\d{2}/.test(iso)) return iso.slice(0, 7);
  return iso;
}

function parseBool(value: unknown): boolean {
  if (typeof value === 'boolean') return value;
  const s = toCleanString(value).toLowerCase();
  if (!s) return true;
  return !['false', 'no', '0', 'inactive', 'discontinued', 'n'].includes(s);
}

function parseReferenceSheet(sheet: ParsedSheet | undefined, key: 'dictionary' | 'startHere'): {
  headers: string[];
  rows: ReferenceRow[];
} {
  if (!sheet) return { headers: [], rows: [] };
  const rows: ReferenceRow[] = sheet.rows.map((r) => {
    const values: Record<string, string> = {};
    for (const h of sheet.headers) {
      values[h] = toCleanString(r.data[h]);
    }
    return { sheet: key, rowNumber: r.rowNumber, values };
  });
  return { headers: sheet.headers, rows };
}

export function buildCleanRetailModel(parsed: ParsedWorkbook): RetailModel {
  if (!parsed || typeof parsed !== 'object' || !parsed.sheets || typeof parsed.sheets !== 'object') {
    throw new Error('Invalid parsed workbook object: worksheet map is missing.');
  }

  const cleaningSteps: CleaningStepLog[] = [];
  const issues: DataQualityIssue[] = [];
  const textExamples: string[] = [];
  let textStandardisedCount = 0;

  const trackText = (label: string, before: unknown, after: string, changed: boolean) => {
    if (changed) {
      textStandardisedCount++;
      if (textExamples.length < 12) {
        const b = toCleanString(before) || '(blank)';
        const entry = `${label}: "${b}" → "${after}"`;
        if (!textExamples.includes(entry)) textExamples.push(entry);
      }
    }
  };

  // --- 1. PRODUCTS ---
  const productsSheet = parsed.sheets.products;
  const products: ProductRecord[] = [];
  const productMap = new Map<string, ProductRecord>();
  const productResolver = new ColumnResolver(productsSheet?.headers ?? []);
  if (productsSheet) {
    const cId = productResolver.find('productId', ['Product ID', 'ProductID', 'product_id', 'SKU ID', 'Item ID']);
    const cSku = productResolver.find('sku', ['SKU', 'Product Code', 'Code']);
    const cName = productResolver.find('productName', ['Product Name', 'Name', 'Item Name', 'Title', 'Product']);
    const cCat = productResolver.find('category', ['Category', 'Product Category', 'Department']);
    const cSub = productResolver.find('subcategory', ['Subcategory', 'Sub Category', 'Sub-Category', 'Group']);
    const cBrand = productResolver.find('brand', ['Brand', 'Supplier', 'Vendor']);
    const cPrice = productResolver.find('unitPrice', ['Unit Price', 'List Price', 'Price', 'Selling Price', 'RRP']);
    const cCost = productResolver.find('unitCost', ['Unit Cost', 'Cost Price', 'Cost', 'COGS', 'Standard Cost']);
    const cActive = productResolver.find('active', ['Active', 'Is Active', 'Status']);

    for (const r of productsSheet.rows) {
      const productId = toCleanString(productResolver.get(r.data, cId) ?? productResolver.get(r.data, cSku));
      if (!productId) continue;
      const rawCat = productResolver.get(r.data, cCat);
      const cat = standardiseTextField(rawCat, 'Uncategorised');
      trackText('Category', rawCat, cat.value, cat.changed);
      const rawSub = productResolver.get(r.data, cSub);
      const sub = standardiseTextField(rawSub, 'General');
      trackText('Subcategory', rawSub, sub.value, sub.changed);

      const rec: ProductRecord = {
        productId,
        sku: toCleanString(productResolver.get(r.data, cSku)) || productId,
        productName: toCleanString(productResolver.get(r.data, cName)) || productId,
        category: cat.value,
        subcategory: sub.value,
        brand: toCleanString(productResolver.get(r.data, cBrand)) || 'BrightMart',
        catalogUnitPrice: parseNumber(productResolver.get(r.data, cPrice), 0),
        catalogUnitCost: parseNumber(productResolver.get(r.data, cCost), 0),
        active: parseBool(productResolver.get(r.data, cActive)),
      };
      if (!productMap.has(productId)) {
        productMap.set(productId, rec);
        products.push(rec);
      }
    }
  } else {
    issues.push({
      id: 'missing-products',
      dataset: 'Products',
      severity: 'error',
      code: 'SHEET_MISSING',
      message: 'Products worksheet was not found in the uploaded workbook.',
      rowCount: 0,
      sampleRows: [],
    });
  }

  // --- 2. LOCATIONS ---
  const locationsSheet = parsed.sheets.locations;
  const locations: LocationRecord[] = [];
  const locationMap = new Map<string, LocationRecord>();
  const locationNameToId = new Map<string, string>();
  const locationResolver = new ColumnResolver(locationsSheet?.headers ?? []);
  if (locationsSheet) {
    const cId = locationResolver.find('locationId', ['Location ID', 'LocationID', 'Store ID', 'StoreID', 'Branch ID', 'location_id']);
    const cName = locationResolver.find('locationName', ['Location Name', 'Store Name', 'Name', 'Location', 'Store', 'Branch']);
    const cCity = locationResolver.find('city', ['City', 'Town']);
    const cRegion = locationResolver.find('region', ['Region', 'Area', 'Territory', 'Country']);
    const cType = locationResolver.find('storeType', ['Store Type', 'Location Type', 'Type', 'Format']);
    const cChannel = locationResolver.find('channel', ['Channel', 'Primary Channel', 'Sales Channel']);
    const cOpen = locationResolver.find('openDate', ['Open Date', 'Opened', 'Launch Date']);

    for (const r of locationsSheet.rows) {
      const locationId = toCleanString(locationResolver.get(r.data, cId) ?? locationResolver.get(r.data, cName));
      if (!locationId) continue;
      const rawCity = locationResolver.get(r.data, cCity);
      const city = standardiseTextField(rawCity, 'Unknown');
      trackText('City', rawCity, city.value, city.changed);
      const rawRegion = locationResolver.get(r.data, cRegion);
      const region = standardiseTextField(rawRegion, 'UK');
      trackText('Region', rawRegion, region.value, region.changed);
      const rawChannel = locationResolver.get(r.data, cChannel);
      const ch = standardiseChannel(toCleanString(rawChannel));
      trackText('Channel', rawChannel, ch.value, ch.changed);
      const name = toCleanString(locationResolver.get(r.data, cName)) || locationId;

      const rec: LocationRecord = {
        locationId,
        locationName: name,
        city: city.value,
        region: region.value,
        storeType: toCleanString(locationResolver.get(r.data, cType)) || 'Retail Store',
        channel: ch.value,
        openDate: parseDateIso(locationResolver.get(r.data, cOpen)),
      };
      if (!locationMap.has(locationId)) {
        locationMap.set(locationId, rec);
        locationNameToId.set(name.toLowerCase(), locationId);
        locations.push(rec);
      }
    }
  } else {
    issues.push({
      id: 'missing-locations',
      dataset: 'Locations',
      severity: 'error',
      code: 'SHEET_MISSING',
      message: 'Locations worksheet was not found in the uploaded workbook.',
      rowCount: 0,
      sampleRows: [],
    });
  }

  // --- 3. CUSTOMERS ---
  const customersSheet = parsed.sheets.customers;
  const customers: CustomerRecord[] = [];
  const customerMap = new Map<string, CustomerRecord>();
  let missingSourcesFilled = 0;
  const customerResolver = new ColumnResolver(customersSheet?.headers ?? []);
  if (customersSheet) {
    const cId = customerResolver.find('customerId', ['Customer ID', 'CustomerID', 'customer_id', 'Client ID', 'Member ID']);
    const cName = customerResolver.find('customerName', ['Customer Name', 'Full Name', 'Name', 'Customer']);
    const cFirst = customerResolver.find('firstName', ['First Name', 'FirstName']);
    const cLast = customerResolver.find('lastName', ['Last Name', 'LastName', 'Surname']);
    const cEmail = customerResolver.find('email', ['Email', 'Email Address']);
    const cSegment = customerResolver.find('segment', ['Segment', 'Customer Segment', 'Tier', 'Loyalty Tier']);
    const cSource = customerResolver.find('acquisitionSource', ['Acquisition Source', 'Source', 'Marketing Source', 'Channel', 'Acquisition Channel', 'Lead Source']);
    const cSignup = customerResolver.find('signupDate', ['Signup Date', 'Sign Up Date', 'Join Date', 'Created Date', 'Registration Date', 'First Seen']);
    const cCity = customerResolver.find('city', ['City', 'Town']);
    const cRegion = customerResolver.find('region', ['Region', 'Area', 'County']);

    for (const r of customersSheet.rows) {
      const customerId = toCleanString(customerResolver.get(r.data, cId));
      if (!customerId) continue;
      const rawSource = customerResolver.get(r.data, cSource);
      const src = standardiseAcquisitionSource(rawSource);
      if (src.wasMissing) {
        missingSourcesFilled++;
      }
      trackText('Acquisition Source', rawSource, src.value, src.changed && !src.wasMissing);
      const fullName =
        toCleanString(customerResolver.get(r.data, cName)) ||
        [toCleanString(customerResolver.get(r.data, cFirst)), toCleanString(customerResolver.get(r.data, cLast))]
          .filter(Boolean)
          .join(' ') ||
        customerId;
      const city = standardiseTextField(customerResolver.get(r.data, cCity), 'Unknown');
      const region = standardiseTextField(customerResolver.get(r.data, cRegion), 'UK');
      const segment = standardiseTextField(customerResolver.get(r.data, cSegment), 'Standard');

      const rec: CustomerRecord = {
        customerId,
        customerName: fullName,
        email: toCleanString(customerResolver.get(r.data, cEmail)),
        segment: segment.value,
        acquisitionSource: src.value,
        rawAcquisitionSource: toCleanString(rawSource),
        signupDate: parseDateIso(customerResolver.get(r.data, cSignup)),
        city: city.value,
        region: region.value,
        sourceWasMissing: src.wasMissing,
      };
      if (!customerMap.has(customerId)) {
        customerMap.set(customerId, rec);
        customers.push(rec);
      }
    }

    if (missingSourcesFilled > 0) {
      cleaningSteps.push({
        id: 'fill-missing-sources',
        step: 'Impute missing acquisition sources',
        dataset: 'Customers',
        affectedCount: missingSourcesFilled,
        severity: 'fixed',
        summary: `Replaced ${missingSourcesFilled} blank or placeholder acquisition source entries with "Unknown".`,
        examples: ['"(blank)" → "Unknown"', '"N/A" → "Unknown"'],
      });
    }
  } else {
    issues.push({
      id: 'missing-customers',
      dataset: 'Customers',
      severity: 'error',
      code: 'SHEET_MISSING',
      message: 'Customers worksheet was not found in the uploaded workbook.',
      rowCount: 0,
      sampleRows: [],
    });
  }

  // --- 4. SALES (Deduplicate + Standardise + Preserve Cancelled) ---
  const salesSheet = parsed.sheets.sales;
  const sales: SaleRecord[] = [];
  const removedDuplicates: DuplicateRowLog[] = [];
  let cancelledRowsPreserved = 0;
  let orphanProductRefs = 0;
  let orphanCustomerRefs = 0;
  let orphanLocationRefs = 0;
  const orphanProductSamples: string[] = [];
  const orphanCustomerSamples: string[] = [];
  const orphanLocationSamples: string[] = [];
  const salesResolver = new ColumnResolver(salesSheet?.headers ?? []);

  if (salesSheet) {
    const cSaleId = salesResolver.find('saleId', ['Sale ID', 'SaleID', 'Transaction ID', 'Line ID', 'Order Line ID', 'sale_id']);
    const cOrderId =
      salesResolver.find('orderId', ['Order ID', 'OrderID', 'Invoice ID', 'Receipt ID', 'order_id']) ?? cSaleId;
    const cDate = salesResolver.find('saleDate', ['Sale Date', 'Order Date', 'Transaction Date', 'Date', 'sale_date']);
    const cCustId = salesResolver.find('customerId', ['Customer ID', 'CustomerID', 'customer_id', 'Client ID']);
    const cProdId = salesResolver.find('productId', ['Product ID', 'ProductID', 'product_id', 'SKU']);
    const cLocId = salesResolver.find('locationId', ['Location ID', 'LocationID', 'Store ID', 'StoreID', 'Location', 'Store', 'location_id']);
    const cChannel = salesResolver.find('channel', ['Channel', 'Sales Channel', 'Order Channel']);
    const cQty = salesResolver.find('quantity', ['Quantity', 'Qty', 'Units', 'Units Sold', 'Item Qty'], {
      excludeIfIncludes: ['return', 'refund'],
    });
    const cPrice = salesResolver.find('unitPrice', ['Unit Price', 'Selling Price', 'Price', 'Item Price', 'UnitPrice'], {
      excludeIfIncludes: ['cost', 'discount'],
    });
    const cCost = salesResolver.find('unitCost', ['Unit Cost', 'Transaction Unit Cost', 'Original Unit Cost', 'Cost Per Unit', 'Cost Price', 'UnitCost'], {
      excludeIfIncludes: ['total', 'line cost'],
    });
    const cTotalCost = salesResolver.find('totalCost', ['Total Cost', 'Line Cost', 'COGS', 'Cost of Goods'], {
      excludeIfIncludes: ['unit'],
    });
    const cDiscPct = salesResolver.find('discountPct', ['Discount %', 'Discount Percent', 'Discount Percentage', 'Discount Rate', 'DiscountPct', 'Disc %', 'Discount'], {
      excludeIfIncludes: ['amount', 'amt', 'value', '£', 'gbp'],
    });
    const cDiscAmt = salesResolver.find('discountAmount', ['Discount Amount', 'Discount Value', 'DiscountAmt', 'Discount GBP'], {
      excludeIfIncludes: ['%', 'pct', 'percent', 'rate'],
    });
    const cGross = salesResolver.find('grossAmount', ['Gross Amount', 'Gross Revenue', 'Gross Sales', 'Subtotal', 'Gross Total', 'Gross Line Total'], {
      excludeIfIncludes: ['discount', 'profit', 'margin', 'cost', 'return', 'refund'],
    });
    const cNet = salesResolver.find('netAmount', ['Net Amount', 'Net Revenue', 'Net Sales', 'Line Total', 'Total Revenue', 'Sales Amount', 'Revenue', 'Net Total', 'Total'], {
      excludeIfIncludes: ['discount', 'cost', 'profit', 'margin', 'return', 'refund', 'tax', 'vat'],
    });
    const cStatus = salesResolver.find('status', ['Order Status', 'Status', 'Sale Status', 'State']);

    const seenExactSig = new Map<string, number>();
    const seenSaleId = new Map<string, number>();
    const hasDistinctSaleId = Boolean(cSaleId && cSaleId !== cOrderId);

    for (const r of salesSheet.rows) {
      const rawOrderId = toCleanString(salesResolver.get(r.data, cOrderId));
      const rawSaleId = toCleanString(salesResolver.get(r.data, cSaleId));
      const saleId = rawSaleId || (rawOrderId ? `${rawOrderId}-R${r.rowNumber}` : `ROW-${r.rowNumber}`);
      const orderId = rawOrderId || rawSaleId || `ORD-${r.rowNumber}`;
      const saleDate = parseDateIso(salesResolver.get(r.data, cDate));
      const yearMonth = /^\d{4}-\d{2}/.test(saleDate) ? saleDate.slice(0, 7) : 'Unknown';
      const customerId = toCleanString(salesResolver.get(r.data, cCustId)) || 'UNKNOWN';
      const productId = toCleanString(salesResolver.get(r.data, cProdId)) || 'UNKNOWN';
      let locationId = toCleanString(salesResolver.get(r.data, cLocId)) || 'UNKNOWN';

      // Map location name to ID if workbook puts store name inside Sales
      if (!locationMap.has(locationId) && locationNameToId.has(locationId.toLowerCase())) {
        locationId = locationNameToId.get(locationId.toLowerCase())!;
      }

      const product = productMap.get(productId);
      const customer = customerMap.get(customerId);
      const location = locationMap.get(locationId);

      const rawChannel = salesResolver.get(r.data, cChannel);
      const ch = rawChannel !== null && toCleanString(rawChannel) !== ''
        ? standardiseChannel(toCleanString(rawChannel))
        : { value: location?.channel || 'Unknown', changed: false };
      trackText('Sales Channel', rawChannel, ch.value, ch.changed);

      const rawStatus = toCleanString(salesResolver.get(r.data, cStatus));
      const statusInfo = standardiseStatus(rawStatus);
      trackText('Order Status', rawStatus, statusInfo.value, statusInfo.changed);

      const quantity = parseNumber(salesResolver.get(r.data, cQty), 1);
      const unitPriceRaw = salesResolver.get(r.data, cPrice);
      const unitPrice = unitPriceRaw !== null && unitPriceRaw !== ''
        ? parseNumber(unitPriceRaw, product?.catalogUnitPrice ?? 0)
        : product?.catalogUnitPrice ?? 0;

      // Preserve original transaction cost (Sales row takes strict precedence over product catalog)
      const unitCostRaw = salesResolver.get(r.data, cCost);
      const totalCostRaw = salesResolver.get(r.data, cTotalCost);
      let unitCost = 0;
      if (unitCostRaw !== null && unitCostRaw !== '') {
        unitCost = parseNumber(unitCostRaw, product?.catalogUnitCost ?? 0);
      } else if (totalCostRaw !== null && totalCostRaw !== '' && quantity > 0) {
        unitCost = parseNumber(totalCostRaw, 0) / quantity;
      } else {
        unitCost = product?.catalogUnitCost ?? 0;
      }

      const grossExplicit = salesResolver.get(r.data, cGross);
      const grossLineAmount =
        grossExplicit !== null && grossExplicit !== ''
          ? parseNumber(grossExplicit, quantity * unitPrice)
          : quantity * unitPrice;

      // Discount handling: support decimal (0.10) vs percentage (10) vs currency amount
      let discountPct = 0;
      let discountAmount = 0;
      const discAmtRaw = salesResolver.get(r.data, cDiscAmt);
      const discPctRaw = salesResolver.get(r.data, cDiscPct);

      if (discAmtRaw !== null && discAmtRaw !== '') {
        discountAmount = Math.max(0, parseNumber(discAmtRaw, 0));
        discountPct = grossLineAmount > 0 ? (discountAmount / grossLineAmount) * 100 : 0;
      } else if (discPctRaw !== null && discPctRaw !== '') {
        const parsedDisc = parseNumber(discPctRaw, 0);
        if (parsedDisc > 0 && parsedDisc < 1) {
          discountPct = parsedDisc * 100;
        } else {
          discountPct = Math.max(0, Math.min(100, parsedDisc));
        }
        discountAmount = grossLineAmount * (discountPct / 100);
      }

      const netExplicit = salesResolver.get(r.data, cNet);
      let netBeforeReturns = grossLineAmount - discountAmount;
      if (netExplicit !== null && netExplicit !== '') {
        const parsedNet = parseNumber(netExplicit, netBeforeReturns);
        // Respect explicit net amount when consistent or when discount columns weren't provided
        if (discAmtRaw === null && discPctRaw === null && grossLineAmount > parsedNet && parsedNet >= 0) {
          discountAmount = grossLineAmount - parsedNet;
          discountPct = grossLineAmount > 0 ? (discountAmount / grossLineAmount) * 100 : 0;
        }
        netBeforeReturns = parsedNet;
      }

      const costBeforeReturns = quantity * unitCost;

      // Duplicate detection (signature + distinct saleId check)
      const exactSignature = [
        rawSaleId.toUpperCase(),
        rawOrderId.toUpperCase(),
        saleDate,
        customerId.toUpperCase(),
        productId.toUpperCase(),
        locationId.toUpperCase(),
        quantity.toFixed(4),
        unitPrice.toFixed(4),
        discountAmount.toFixed(4),
        netBeforeReturns.toFixed(4),
        statusInfo.value.toUpperCase(),
      ].join('|');

      let dupKeptRow: number | undefined;
      let dupReason = '';

      if (seenExactSig.has(exactSignature)) {
        dupKeptRow = seenExactSig.get(exactSignature);
        dupReason = 'Exact duplicate transaction row';
      } else if (hasDistinctSaleId && rawSaleId && seenSaleId.has(rawSaleId.toUpperCase())) {
        dupKeptRow = seenSaleId.get(rawSaleId.toUpperCase());
        dupReason = `Duplicate Sale ID (${rawSaleId})`;
      }

      if (dupKeptRow !== undefined) {
        removedDuplicates.push({
          rowNumber: r.rowNumber,
          saleId: rawSaleId || saleId,
          orderId,
          saleDate,
          productId,
          locationId,
          customerId,
          quantity,
          netAmount: netBeforeReturns,
          keptRowNumber: dupKeptRow,
          reason: dupReason,
        });
        continue;
      }

      seenExactSig.set(exactSignature, r.rowNumber);
      if (hasDistinctSaleId && rawSaleId) {
        seenSaleId.set(rawSaleId.toUpperCase(), r.rowNumber);
      }

      if (statusInfo.isCancelled) {
        cancelledRowsPreserved++;
      }

      if (products.length > 0 && !product) {
        orphanProductRefs++;
        if (orphanProductSamples.length < 5) orphanProductSamples.push(`Row ${r.rowNumber}: ${productId}`);
      }
      if (customers.length > 0 && !customer) {
        orphanCustomerRefs++;
        if (orphanCustomerSamples.length < 5) orphanCustomerSamples.push(`Row ${r.rowNumber}: ${customerId}`);
      }
      if (locations.length > 0 && !location) {
        orphanLocationRefs++;
        if (orphanLocationSamples.length < 5) orphanLocationSamples.push(`Row ${r.rowNumber}: ${locationId}`);
      }

      sales.push({
        rowNumber: r.rowNumber,
        saleId,
        orderId,
        saleDate,
        yearMonth,
        customerId,
        productId,
        locationId,
        channel: ch.value,
        quantity,
        unitPrice,
        unitCost,
        discountPct,
        discountAmount,
        grossLineAmount,
        netBeforeReturns,
        costBeforeReturns,
        status: statusInfo.value,
        isCancelled: statusInfo.isCancelled,
        isCompleted: statusInfo.isCompleted,
        rawStatus,
        returnedQty: 0,
        returnedRevenue: 0,
        returnedCost: 0,
        returnCount: 0,
        returnReasons: [],
        netUnits: quantity,
        netRevenue: netBeforeReturns,
        netCost: costBeforeReturns,
        grossProfit: netBeforeReturns - costBeforeReturns,
        productName: product?.productName || productId,
        category: product?.category || 'Uncategorised',
        subcategory: product?.subcategory || 'General',
        locationName: location?.locationName || locationId,
        region: location?.region || 'UK',
        city: location?.city || 'Unknown',
        customerName: customer?.customerName || customerId,
        acquisitionSource: customer?.acquisitionSource || 'Unknown',
      });
    }

    if (removedDuplicates.length > 0) {
      cleaningSteps.push({
        id: 'deduplicate-sales',
        step: 'Remove duplicate sales rows',
        dataset: 'Sales',
        affectedCount: removedDuplicates.length,
        severity: 'fixed',
        summary: `Identified and removed ${removedDuplicates.length} duplicate sales row${removedDuplicates.length === 1 ? '' : 's'}, retaining the first occurrence of each record.`,
        examples: removedDuplicates
          .slice(0, 4)
          .map((d) => `Row ${d.rowNumber} (dup of row ${d.keptRowNumber}): ${d.orderId} · ${d.productId}`),
      });
    }

    if (cancelledRowsPreserved > 0) {
      cleaningSteps.push({
        id: 'preserve-cancelled',
        step: 'Preserve cancelled orders (excluded from KPIs)',
        dataset: 'Sales',
        affectedCount: cancelledRowsPreserved,
        severity: 'info',
        summary: `Retained ${cancelledRowsPreserved} cancelled order line${cancelledRowsPreserved === 1 ? '' : 's'} for audit traceability while excluding them from completed-order revenue, profit, AOV, and order count KPIs.`,
        examples: [],
      });
    }
  } else {
    issues.push({
      id: 'missing-sales',
      dataset: 'Sales',
      severity: 'error',
      code: 'SHEET_MISSING',
      message: 'Sales worksheet was not found in the uploaded workbook.',
      rowCount: 0,
      sampleRows: [],
    });
  }

  // --- 5. RETURNS (Allocate to original sales & preserve original transaction cost) ---
  const returnsSheet = parsed.sheets.returns;
  const returns: ReturnRecord[] = [];
  let matchedReturnsCount = 0;
  let unmatchedReturnsCount = 0;
  let totalReversedCost = 0;
  let totalRefundValue = 0;
  const unmatchedSamples: string[] = [];

  // Build grain-safe lookup indices into deduplicated sales
  const saleById = new Map<string, SaleRecord>();
  const salesByOrderProduct = new Map<string, SaleRecord[]>();
  const salesByOrder = new Map<string, SaleRecord[]>();

  for (const s of sales) {
    saleById.set(s.saleId.toUpperCase(), s);
    const opKey = `${s.orderId.toUpperCase()}|${s.productId.toUpperCase()}`;
    const opArr = salesByOrderProduct.get(opKey) ?? [];
    opArr.push(s);
    salesByOrderProduct.set(opKey, opArr);

    const oArr = salesByOrder.get(s.orderId.toUpperCase()) ?? [];
    oArr.push(s);
    salesByOrder.set(s.orderId.toUpperCase(), oArr);
  }

  const returnsResolver = new ColumnResolver(returnsSheet?.headers ?? []);
  if (returnsSheet) {
    const cRetId = returnsResolver.find('returnId', ['Return ID', 'ReturnID', 'Refund ID', 'return_id']);
    const cSaleId = returnsResolver.find('saleId', ['Sale ID', 'SaleID', 'Transaction ID', 'Original Sale ID', 'Line ID', 'Order Line ID']);
    const cOrderId = returnsResolver.find('orderId', ['Order ID', 'OrderID', 'Original Order ID', 'Invoice ID', 'order_id']);
    const cProdId = returnsResolver.find('productId', ['Product ID', 'ProductID', 'SKU', 'product_id']);
    const cDate = returnsResolver.find('returnDate', ['Return Date', 'Refund Date', 'Date', 'return_date']);
    const cQty = returnsResolver.find('returnedQty', ['Quantity Returned', 'Returned Qty', 'Return Quantity', 'Qty Returned', 'Quantity', 'Qty', 'Units Returned']);
    const cRefund = returnsResolver.find('refundAmount', ['Refund Amount', 'Return Amount', 'Returned Revenue', 'Refund Value', 'Amount', 'Credit Amount']);
    const cReason = returnsResolver.find('reason', ['Return Reason', 'Reason', 'Refund Reason', 'Category']);

    for (const r of returnsSheet.rows) {
      const returnId = toCleanString(returnsResolver.get(r.data, cRetId)) || `RET-${r.rowNumber}`;
      const saleId = toCleanString(returnsResolver.get(r.data, cSaleId));
      const orderId = toCleanString(returnsResolver.get(r.data, cOrderId));
      const productId = toCleanString(returnsResolver.get(r.data, cProdId));
      const returnDate = parseDateIso(returnsResolver.get(r.data, cDate));
      const returnedQty = Math.max(0, parseNumber(returnsResolver.get(r.data, cQty), 0));
      const rawRefund = returnsResolver.get(r.data, cRefund);
      const rawReason = returnsResolver.get(r.data, cReason);
      const reason = standardiseTextField(rawReason, 'Unspecified');
      trackText('Return Reason', rawReason, reason.value, reason.changed);

      // Priority match: saleId -> orderId+productId -> unambiguous orderId
      let targetSale: SaleRecord | undefined;
      let matchMethod: ReturnRecord['matchMethod'] = 'unmatched';

      if (saleId && saleById.has(saleId.toUpperCase())) {
        targetSale = saleById.get(saleId.toUpperCase());
        matchMethod = 'saleId';
      } else if (orderId && productId) {
        const candidates = salesByOrderProduct.get(`${orderId.toUpperCase()}|${productId.toUpperCase()}`);
        if (candidates && candidates.length > 0) {
          targetSale = candidates[0];
          matchMethod = 'orderProduct';
        }
      } else if (orderId) {
        const candidates = salesByOrder.get(orderId.toUpperCase());
        if (candidates && candidates.length === 1) {
          targetSale = candidates[0];
          matchMethod = 'orderOnly';
        } else if (candidates && candidates.length > 1) {
          targetSale = candidates[0];
          matchMethod = 'orderOnly';
        }
      }

      let refundAmount = rawRefund !== null && rawRefund !== '' ? Math.abs(parseNumber(rawRefund, 0)) : 0;
      let reversedCost = 0;
      let allocatedUnitCost = 0;

      if (targetSale) {
        matchedReturnsCount++;
        const effectiveQty = returnedQty > 0 ? returnedQty : 0;
        const unitNetPrice = targetSale.quantity > 0 ? targetSale.netBeforeReturns / targetSale.quantity : targetSale.unitPrice;
        if (rawRefund === null || rawRefund === '') {
          refundAmount = effectiveQty * unitNetPrice;
        }
        // Preserve original transaction unit cost from the matched sale record
        allocatedUnitCost = targetSale.unitCost;
        reversedCost = effectiveQty * allocatedUnitCost;

        targetSale.returnedQty += effectiveQty;
        targetSale.returnedRevenue += refundAmount;
        targetSale.returnedCost += reversedCost;
        targetSale.returnCount += 1;
        if (!targetSale.returnReasons.includes(reason.value)) {
          targetSale.returnReasons.push(reason.value);
        }

        // Recompute net line metrics on the original sale date grain
        targetSale.netUnits = Math.max(0, targetSale.quantity - targetSale.returnedQty);
        targetSale.netRevenue = targetSale.netBeforeReturns - targetSale.returnedRevenue;
        targetSale.netCost = targetSale.costBeforeReturns - targetSale.returnedCost;
        targetSale.grossProfit = targetSale.netRevenue - targetSale.netCost;

        totalReversedCost += reversedCost;
        totalRefundValue += refundAmount;
      } else {
        unmatchedReturnsCount++;
        if (unmatchedSamples.length < 5) {
          unmatchedSamples.push(`${returnId} (Order: ${orderId || '—'}, Sale: ${saleId || '—'})`);
        }
      }

      returns.push({
        rowNumber: r.rowNumber,
        returnId,
        saleId,
        orderId,
        productId,
        returnDate,
        returnedQty,
        refundAmount,
        reason: reason.value,
        allocatedSaleKey: targetSale?.saleId ?? null,
        allocatedSaleDate: targetSale?.saleDate ?? null,
        allocatedUnitCost,
        reversedCost,
        matchMethod,
      });
    }

    cleaningSteps.push({
      id: 'allocate-returns',
      step: 'Allocate returns to original sales & reverse original cost',
      dataset: 'Returns',
      affectedCount: matchedReturnsCount,
      severity: unmatchedReturnsCount > 0 ? 'warning' : 'fixed',
      summary: `Allocated ${matchedReturnsCount} of ${returns.length} return record${returns.length === 1 ? '' : 's'} to their original sale lines and sale dates, reversing original transaction costs totalling £${totalReversedCost.toFixed(2)}.`,
      examples: unmatchedReturnsCount > 0 ? [`${unmatchedReturnsCount} unmatched return(s) flagged in audit log.`] : [],
    });

    if (unmatchedReturnsCount > 0) {
      issues.push({
        id: 'orphan-returns',
        dataset: 'Returns',
        severity: 'warning',
        code: 'UNMATCHED_RETURN',
        message: `${unmatchedReturnsCount} return record(s) could not be matched to a deduplicated sale record.`,
        rowCount: unmatchedReturnsCount,
        sampleRows: unmatchedSamples,
      });
    }
  } else {
    issues.push({
      id: 'missing-returns',
      dataset: 'Returns',
      severity: 'warning',
      code: 'SHEET_MISSING',
      message: 'Returns worksheet was not found; return reversals are set to zero.',
      rowCount: 0,
      sampleRows: [],
    });
  }

  // --- 6. TARGETS (Preserved at Month x Location grain; never joined onto sales rows) ---
  const targetsSheet = parsed.sheets.targets;
  const targets: TargetRecord[] = [];
  const targetsResolver = new ColumnResolver(targetsSheet?.headers ?? []);
  if (targetsSheet) {
    const cMonth = targetsResolver.find('yearMonth', ['Month', 'YearMonth', 'Year-Month', 'Period', 'Target Month', 'Date']);
    const cLocId = targetsResolver.find('locationId', ['Location ID', 'LocationID', 'Store ID', 'Location', 'Store', 'location_id']);
    const cCat = targetsResolver.find('category', ['Category', 'Product Category']);
    const cRev = targetsResolver.find('revenueTarget', ['Revenue Target', 'Sales Target', 'Target Revenue', 'Target', 'Budget', 'Monthly Target']);
    const cMargin = targetsResolver.find('marginTargetPct', ['Gross Margin Target %', 'Margin Target %', 'Margin Target', 'Target Margin']);
    const cOrders = targetsResolver.find('ordersTarget', ['Orders Target', 'Order Target', 'Target Orders']);

    for (const r of targetsSheet.rows) {
      const yearMonth = toYearMonth(targetsResolver.get(r.data, cMonth));
      if (!yearMonth) continue;
      let locRaw = toCleanString(targetsResolver.get(r.data, cLocId)) || 'ALL';
      if (!locationMap.has(locRaw) && locationNameToId.has(locRaw.toLowerCase())) {
        locRaw = locationNameToId.get(locRaw.toLowerCase())!;
      }
      const loc = locationMap.get(locRaw);
      const revTarget = parseNumber(targetsResolver.get(r.data, cRev), 0);
      const rawCat = targetsResolver.get(r.data, cCat);
      const marginRaw = targetsResolver.get(r.data, cMargin);
      const ordersRaw = targetsResolver.get(r.data, cOrders);

      targets.push({
        rowNumber: r.rowNumber,
        yearMonth,
        locationId: locRaw,
        locationName: loc?.locationName || (locRaw === 'ALL' ? 'All Locations' : locRaw),
        category: rawCat ? standardiseTextField(rawCat).value : undefined,
        revenueTarget: revTarget,
        marginTargetPct:
          marginRaw !== null && marginRaw !== ''
            ? parseNumber(marginRaw, 0) < 1 && parseNumber(marginRaw, 0) > 0
              ? parseNumber(marginRaw, 0) * 100
              : parseNumber(marginRaw, 0)
            : undefined,
        ordersTarget: ordersRaw !== null && ordersRaw !== '' ? parseNumber(ordersRaw, 0) : undefined,
      });
    }
  } else {
    issues.push({
      id: 'missing-targets',
      dataset: 'Targets',
      severity: 'warning',
      code: 'SHEET_MISSING',
      message: 'Targets worksheet was not found; target achievement and revenue gap KPIs will show as unavailable.',
      rowCount: 0,
      sampleRows: [],
    });
  }

  // Referential integrity notes
  if (orphanProductRefs > 0) {
    issues.push({
      id: 'orphan-products',
      dataset: 'Sales',
      severity: 'warning',
      code: 'ORPHAN_PRODUCT_KEY',
      message: `${orphanProductRefs} sales line(s) reference a Product ID not found in Products.`,
      rowCount: orphanProductRefs,
      sampleRows: orphanProductSamples,
    });
  }
  if (orphanCustomerRefs > 0) {
    issues.push({
      id: 'orphan-customers',
      dataset: 'Sales',
      severity: 'warning',
      code: 'ORPHAN_CUSTOMER_KEY',
      message: `${orphanCustomerRefs} sales line(s) reference a Customer ID not found in Customers.`,
      rowCount: orphanCustomerRefs,
      sampleRows: orphanCustomerSamples,
    });
  }
  if (orphanLocationRefs > 0) {
    issues.push({
      id: 'orphan-locations',
      dataset: 'Sales',
      severity: 'warning',
      code: 'ORPHAN_LOCATION_KEY',
      message: `${orphanLocationRefs} sales line(s) reference a Location ID not found in Locations.`,
      rowCount: orphanLocationRefs,
      sampleRows: orphanLocationSamples,
    });
  }

  if (textStandardisedCount > 0) {
    cleaningSteps.push({
      id: 'standardise-text',
      step: 'Standardise inconsistent text casing and labels',
      dataset: 'All Tables',
      affectedCount: textStandardisedCount,
      severity: 'fixed',
      summary: `Trimmed whitespace, collapsed duplicate spaces, and standardised ${textStandardisedCount} text values across channels, statuses, categories, regions, sources, and return reasons.`,
      examples: textExamples.slice(0, 6),
    });
  }

  // Reference sheets
  const dictRef = parseReferenceSheet(parsed.sheets.dictionary, 'dictionary');
  const startRef = parseReferenceSheet(parsed.sheets.startHere, 'startHere');

  // Sheet summaries
  const resolvers: Partial<Record<SheetKey, Record<string, string>>> = {
    sales: salesResolver.mappedFields,
    products: productResolver.mappedFields,
    customers: customerResolver.mappedFields,
    locations: locationResolver.mappedFields,
    targets: targetsResolver.mappedFields,
    returns: returnsResolver.mappedFields,
  };
  const cleanCounts: Partial<Record<SheetKey, number>> = {
    sales: sales.length,
    products: products.length,
    customers: customers.length,
    locations: locations.length,
    targets: targets.length,
    returns: returns.length,
    dictionary: dictRef.rows.length,
    startHere: startRef.rows.length,
  };

  const sheetSummaries: SheetSummary[] = REQUIRED_SHEETS.map(({ key, label }) => {
    const s = parsed.sheets[key];
    return {
      key,
      label,
      found: Boolean(s),
      sheetName: s?.sheetName ?? null,
      rawRowCount: s?.rows.length ?? 0,
      cleanRowCount: cleanCounts[key] ?? 0,
      detectedColumns: s?.headers ?? [],
      mappedFields: resolvers[key] ?? {},
    };
  });

  // Dates & available months
  const validDates = sales
    .map((s) => s.saleDate)
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
    .sort();
  const monthsSet = new Set<string>();
  for (const s of sales) {
    if (/^\d{4}-\d{2}$/.test(s.yearMonth)) monthsSet.add(s.yearMonth);
  }
  const availableMonths = Array.from(monthsSet).sort();

  const cleaningReport: CleaningReport = {
    fileName: parsed.fileName,
    fileSizeBytes: parsed.fileSizeBytes,
    ingestedAt: new Date().toISOString(),
    sheets: sheetSummaries,
    rawSalesCount: salesSheet?.rows.length ?? 0,
    cleanSalesCount: sales.length,
    duplicateRowsRemoved: removedDuplicates.length,
    cancelledRowsPreserved,
    missingSourcesFilled,
    textStandardisedCount,
    totalReturnsCount: returns.length,
    matchedReturnsCount,
    unmatchedReturnsCount,
    totalReversedCost,
    totalRefundValue,
    dateRangeStart: validDates[0] ?? null,
    dateRangeEnd: validDates[validDates.length - 1] ?? null,
    availableMonths,
    removedDuplicates,
    cleaningSteps,
    issues,
  };

  return {
    sales,
    products,
    customers,
    locations,
    targets,
    returns,
    dictionaryRows: dictRef.rows,
    dictionaryHeaders: dictRef.headers,
    startHereRows: startRef.rows,
    startHereHeaders: startRef.headers,
    cleaningReport,
  };
}
