import * as XLSX from 'xlsx';
import type { SheetKey } from '@/src/types/retail';

export interface ParsedSheet {
  key: SheetKey;
  sheetName: string;
  headers: string[];
  rows: Array<{ rowNumber: number; data: Record<string, unknown> }>;
}

export interface ParsedWorkbook {
  fileName: string;
  fileSizeBytes: number;
  sheets: Partial<Record<SheetKey, ParsedSheet>>;
  allSheetNames: string[];
}

export const EXPECTED_WORKSHEETS: Array<{ key: SheetKey; label: string }> = [
  { key: 'sales', label: 'Sales' },
  { key: 'products', label: 'Products' },
  { key: 'customers', label: 'Customers' },
  { key: 'locations', label: 'Locations' },
  { key: 'targets', label: 'Targets' },
  { key: 'returns', label: 'Returns' },
  { key: 'dictionary', label: 'Dictionary' },
  { key: 'startHere', label: 'Start Here' },
];

const SHEET_PATTERNS: Array<{ key: SheetKey; exact: string[]; includes: string[] }> = [
  { key: 'sales', exact: ['sales', 'sales data', 'transactions', 'orders'], includes: ['sale', 'order', 'transaction'] },
  { key: 'products', exact: ['products', 'product', 'sku', 'catalog', 'catalogue'], includes: ['product', 'sku'] },
  { key: 'customers', exact: ['customers', 'customer', 'clients'], includes: ['customer', 'client'] },
  { key: 'locations', exact: ['locations', 'location', 'stores', 'store', 'branches'], includes: ['location', 'store', 'branch'] },
  { key: 'targets', exact: ['targets', 'target', 'budgets', 'budget', 'goals'], includes: ['target', 'budget'] },
  { key: 'returns', exact: ['returns', 'return', 'refunds', 'refund'], includes: ['return', 'refund'] },
  { key: 'dictionary', exact: ['dictionary', 'data dictionary', 'schema', 'glossary'], includes: ['dict', 'glossary'] },
  { key: 'startHere', exact: ['start here', 'starthere', 'start_here', 'readme', 'brief', 'instructions', 'overview'], includes: ['start', 'brief', 'readme', 'instruction'] },
];

const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function normalizeHeader(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[\u00a0\s_\-/\\().,:;%£$]+/g, '')
    .trim();
}

function matchSheetKey(name: string, assigned: Set<SheetKey>): SheetKey | null {
  const clean = name.toLowerCase().replace(/\s+/g, ' ').trim();
  const compact = clean.replace(/[_\-\s]+/g, '');
  for (const p of SHEET_PATTERNS) {
    if (assigned.has(p.key)) continue;
    if (p.exact.some((candidate) => candidate === clean || candidate.replace(/[_\-\s]+/g, '') === compact)) {
      return p.key;
    }
  }
  for (const p of SHEET_PATTERNS) {
    if (assigned.has(p.key)) continue;
    if (p.includes.some((token) => clean.includes(token))) {
      return p.key;
    }
  }
  return null;
}

function isValidExcelSignature(bytes: Uint8Array): { valid: boolean; kind: 'ooxml' | 'ole2' | 'unknown' } {
  if (bytes.length < 4) return { valid: false, kind: 'unknown' };
  // OOXML (.xlsx / .xlsm) is a ZIP archive starting with "PK\x03\x04", "PK\x05\x06", or "PK\x07\x08"
  const isZip =
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    ((bytes[2] === 0x03 && bytes[3] === 0x04) ||
      (bytes[2] === 0x05 && bytes[3] === 0x06) ||
      (bytes[2] === 0x07 && bytes[3] === 0x08));
  if (isZip) return { valid: true, kind: 'ooxml' };

  // Legacy Excel (.xls) OLE2 Compound File Binary signature: D0 CF 11 E0
  const isOle2 =
    bytes[0] === 0xd0 &&
    bytes[1] === 0xcf &&
    bytes[2] === 0x11 &&
    bytes[3] === 0xe0;
  if (isOle2) return { valid: true, kind: 'ole2' };

  return { valid: false, kind: 'unknown' };
}

function cellValueToDisplay(val: unknown): string {
  if (val === null || val === undefined) return '';
  if (val instanceof Date) {
    return Number.isNaN(val.getTime()) ? '' : val.toISOString().slice(0, 10);
  }
  return String(val).replace(/\u00a0/g, ' ').trim();
}

function findHeaderRowIndex(matrix: unknown[][]): number {
  const maxScan = Math.min(matrix.length, 12);
  let bestIdx = 0;
  let bestScore = -1;

  for (let i = 0; i < maxScan; i++) {
    const row = Array.isArray(matrix[i]) ? matrix[i] : [];
    let nonEmpty = 0;
    let stringCells = 0;
    for (const cell of row) {
      const text = cellValueToDisplay(cell);
      if (text !== '') {
        nonEmpty++;
        if (typeof cell === 'string') stringCells++;
      }
    }
    const score = nonEmpty * 2 + stringCells;
    if (nonEmpty >= 2 && score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }
  return bestIdx;
}

function extractSheetRows(
  worksheet: XLSX.WorkSheet,
  isReference: boolean,
): {
  headers: string[];
  rows: Array<{ rowNumber: number; data: Record<string, unknown> }>;
} {
  if (!worksheet['!ref']) {
    return { headers: [], rows: [] };
  }

  // raw: true + cellDates: false prevents SheetJS local-timezone off-by-one shifts;
  // cleaningPipeline.parseDateIso converts Excel serial numbers strictly in UTC.
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(worksheet, {
    header: 1,
    defval: null,
    raw: true,
    blankrows: true,
  });

  if (!Array.isArray(matrix) || matrix.length === 0) {
    return { headers: [], rows: [] };
  }

  const headerIdx = isReference ? 0 : findHeaderRowIndex(matrix);
  const headerRow = Array.isArray(matrix[headerIdx]) ? matrix[headerIdx] : [];
  const colToHeader = new Map<number, string>();
  const usedHeaders = new Set<string>();
  const headers: string[] = [];

  for (let c = 0; c < headerRow.length; c++) {
    const rawText = cellValueToDisplay(headerRow[c]);
    if (!rawText) continue;
    let header = UNSAFE_KEYS.has(rawText) ? `col_${rawText}` : rawText;
    let suffix = 2;
    while (usedHeaders.has(header) || UNSAFE_KEYS.has(header)) {
      header = `${rawText} (${suffix++})`;
    }
    usedHeaders.add(header);
    colToHeader.set(c, header);
    headers.push(header);
  }

  // Handle narrative reference tabs (Start Here / Dictionary) where row 1 is a title banner
  if (isReference && headers.length <= 1) {
    let maxCol = 0;
    for (const row of matrix) {
      if (Array.isArray(row) && row.length > maxCol) {
        maxCol = row.length;
      }
    }
    const cappedCols = Math.min(maxCol, 10);
    if (cappedCols === 0) {
      return { headers: [], rows: [] };
    }
    const fallbackHeaders: string[] = [];
    for (let c = 0; c < cappedCols; c++) {
      fallbackHeaders.push(`Column ${c + 1}`);
    }
    const refRows: Array<{ rowNumber: number; data: Record<string, unknown> }> = [];
    for (let i = 0; i < matrix.length; i++) {
      const row = Array.isArray(matrix[i]) ? matrix[i] : [];
      const data: Record<string, unknown> = Object.create(null);
      let hasAny = false;
      for (let c = 0; c < cappedCols; c++) {
        const val = c < row.length ? row[c] : null;
        if (val !== null && val !== undefined && cellValueToDisplay(val) !== '') {
          data[fallbackHeaders[c]] = val;
          hasAny = true;
        } else {
          data[fallbackHeaders[c]] = '';
        }
      }
      if (hasAny) {
        refRows.push({ rowNumber: i + 1, data });
      }
    }
    return { headers: fallbackHeaders, rows: refRows };
  }

  if (headers.length === 0) {
    return { headers: [], rows: [] };
  }

  const rows: Array<{ rowNumber: number; data: Record<string, unknown> }> = [];
  for (let i = headerIdx + 1; i < matrix.length; i++) {
    const row = Array.isArray(matrix[i]) ? matrix[i] : [];
    const data: Record<string, unknown> = Object.create(null);
    let hasValue = false;
    colToHeader.forEach((header, colIdx) => {
      const val = colIdx < row.length ? row[colIdx] : null;
      if (val !== null && val !== undefined && cellValueToDisplay(val) !== '') {
        hasValue = true;
      }
      data[header] = val ?? null;
    });
    if (hasValue) {
      rows.push({ rowNumber: i + 1, data });
    }
  }

  return { headers, rows };
}

export async function parseExcelBuffer(
  buffer: ArrayBuffer,
  fileName: string,
  fileSizeBytes: number,
): Promise<ParsedWorkbook> {
  if (!(buffer instanceof ArrayBuffer) || buffer.byteLength === 0) {
    throw new Error(`"${fileName}" appears to be empty. Please upload a valid Excel workbook.`);
  }

  const bytes = new Uint8Array(buffer);
  const sig = isValidExcelSignature(bytes);
  if (!sig.valid) {
    throw new Error(
      `"${fileName}" is not a readable Excel workbook (.xlsx, .xlsm, or .xls). Check that the file is not corrupted or renamed from another format (such as CSV or HTML).`,
    );
  }

  let workbook: XLSX.WorkBook;
  try {
    workbook = XLSX.read(bytes, {
      type: 'array',
      cellDates: false,
      cellNF: true,
      cellFormula: false,
    });
  } catch (err) {
    const detail = err instanceof Error ? err.message : 'Unrecognised workbook format.';
    throw new Error(`Unable to read "${fileName}" as an Excel workbook: ${detail}`);
  }

  if (!workbook || typeof workbook !== 'object') {
    throw new Error(`Unable to read "${fileName}": the Excel parser returned no workbook data.`);
  }

  if (!Array.isArray(workbook.SheetNames) || workbook.SheetNames.length === 0) {
    throw new Error(`"${fileName}" contains no readable worksheets.`);
  }

  if (!workbook.Sheets || typeof workbook.Sheets !== 'object') {
    throw new Error(`"${fileName}" is missing its worksheet data structure (workbook.Sheets).`);
  }

  const sheets: Partial<Record<SheetKey, ParsedSheet>> = {};
  const assigned = new Set<SheetKey>();
  const allSheetNames: string[] = [];

  for (const sheetName of workbook.SheetNames) {
    if (typeof sheetName !== 'string' || !sheetName.trim()) continue;
    allSheetNames.push(sheetName);

    const worksheet = Object.prototype.hasOwnProperty.call(workbook.Sheets, sheetName)
      ? workbook.Sheets[sheetName]
      : undefined;
    if (!worksheet || typeof worksheet !== 'object') {
      continue;
    }

    const key = matchSheetKey(sheetName, assigned);
    if (!key) continue;
    assigned.add(key);

    const isRef = key === 'dictionary' || key === 'startHere';
    const { headers, rows } = extractSheetRows(worksheet, isRef);
    sheets[key] = {
      key,
      sheetName,
      headers,
      rows,
    };
  }

  // Confirm all eight expected worksheets exist
  const missing = EXPECTED_WORKSHEETS.filter((spec) => !sheets[spec.key]);
  if (missing.length > 0) {
    const missingNames = missing.map((m) => m.label).join(', ');
    const foundNames = allSheetNames.length > 0 ? allSheetNames.join(', ') : 'none';
    throw new Error(
      `Workbook "${fileName}" is missing required worksheet(s): ${missingNames}. Found worksheet(s): ${foundNames}.`,
    );
  }

  return {
    fileName,
    fileSizeBytes,
    sheets,
    allSheetNames,
  };
}

export async function downloadBlankTemplate(): Promise<void> {
  const wb = XLSX.utils.book_new();

  const specs: Array<{ name: string; rows: string[][] }> = [
    {
      name: 'Sales',
      rows: [
        [
          'Sale ID',
          'Order ID',
          'Sale Date',
          'Customer ID',
          'Product ID',
          'Location ID',
          'Channel',
          'Quantity',
          'Unit Price',
          'Unit Cost',
          'Discount %',
          'Discount Amount',
          'Order Status',
        ],
      ],
    },
    {
      name: 'Products',
      rows: [
        ['Product ID', 'SKU', 'Product Name', 'Category', 'Subcategory', 'Brand', 'Unit Price', 'Unit Cost', 'Active'],
      ],
    },
    {
      name: 'Customers',
      rows: [
        ['Customer ID', 'Customer Name', 'Email', 'Segment', 'Acquisition Source', 'Signup Date', 'City', 'Region'],
      ],
    },
    {
      name: 'Locations',
      rows: [['Location ID', 'Location Name', 'City', 'Region', 'Store Type', 'Channel', 'Open Date']],
    },
    {
      name: 'Targets',
      rows: [['Month', 'Location ID', 'Revenue Target', 'Gross Margin Target %', 'Orders Target']],
    },
    {
      name: 'Returns',
      rows: [['Return ID', 'Sale ID', 'Order ID', 'Product ID', 'Return Date', 'Quantity Returned', 'Refund Amount', 'Return Reason']],
    },
    {
      name: 'Dictionary',
      rows: [['Table', 'Field', 'Description', 'Grain / Rule']],
    },
    {
      name: 'Start Here',
      rows: [
        ['Section', 'Notes'],
        [
          'Expected Workbook',
          'Upload RetailPulse_AI_Sample_Dataset.xlsx directly in RetailPulse AI to run automated cleaning, validation, and analytics.',
        ],
      ],
    },
  ];

  for (const spec of specs) {
    const ws = XLSX.utils.aoa_to_sheet(spec.rows);
    ws['!cols'] = spec.rows[0].map(() => ({ wch: 20 }));
    XLSX.utils.book_append_sheet(wb, ws, spec.name);
  }

  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
  const blob = new Blob([out], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'RetailPulse_Workbook_Template.xlsx';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
