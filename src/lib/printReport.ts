import type { AnalyticsSnapshot, BenchmarkRow } from '@/src/types/retail';
import { formatGBP, formatInteger, formatPercent } from '@/src/lib/formatters';

function escapeHtml(value: unknown): string {
  const str = value === null || value === undefined ? '' : String(value);
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatBenchmarkValue(value: number | null, kind: BenchmarkRow['format']): string {
  if (value === null) return '—';
  switch (kind) {
    case 'currency':
      return formatGBP(value, 0);
    case 'currencyExact':
      return formatGBP(value, 2);
    case 'percent':
      return formatPercent(value, 2);
    case 'integer':
      return formatInteger(value);
  }
}

const ALLOWED_SVG_TAGS = new Set([
  'svg',
  'g',
  'path',
  'rect',
  'line',
  'circle',
  'ellipse',
  'polygon',
  'polyline',
  'text',
  'tspan',
  'defs',
  'clippath',
  'lineargradient',
  'stop',
]);

const DARK_TO_LIGHT_SVG_COLORS: Record<string, string> = {
  '#39c6b0': '#087F78',
  '#e8b96a': '#A66B19',
  '#a8bcb9': '#627572',
  '#234047': '#DCE6E2',
  '#2b4e56': '#C7D6D0',
  '#2c4f57': '#9FB8B1',
  '#1b3439': '#FFFFFF',
  '#325962': '#D5E1DC',
  '#eaf3f1': '#172B2A',
};

function remapSvgColor(value: string): string {
  return value.replace(/#[0-9a-f]{6}\b/gi, (match) => {
    const mapped = DARK_TO_LIGHT_SVG_COLORS[match.toLowerCase()];
    return mapped ?? match;
  });
}

function sanitizeSvgElement(source: SVGSVGElement): string {
  const clone = source.cloneNode(true) as SVGSVGElement;
  const walk = (node: Element) => {
    const tag = node.tagName.toLowerCase();
    if (!ALLOWED_SVG_TAGS.has(tag)) {
      node.remove();
      return;
    }
    for (const attr of Array.from(node.attributes)) {
      const name = attr.name.toLowerCase();
      if (name.startsWith('on') || name === 'href' || name === 'xlink:href') {
        node.removeAttribute(attr.name);
        continue;
      }
      if (
        name === 'fill' ||
        name === 'stroke' ||
        name === 'stop-color' ||
        name === 'style'
      ) {
        const remapped = remapSvgColor(attr.value);
        if (remapped !== attr.value) {
          node.setAttribute(attr.name, remapped);
        }
      }
    }
    for (const child of Array.from(node.children)) {
      walk(child);
    }
  };
  walk(clone);
  clone.style.maxWidth = '100%';
  clone.style.height = 'auto';
  clone.setAttribute('preserveAspectRatio', 'xMidYMid meet');
  return new XMLSerializer().serializeToString(clone);
}

export function downloadPrintableA4Report(options: {
  title: string;
  sourceFileName: string;
  snapshot: AnalyticsSnapshot;
  cleaningSummaryLine: string;
}): void {
  const { title, sourceFileName, snapshot, cleaningSummaryLine } = options;
  const { kpis, channels, locations, september2026Benchmarks } = snapshot;

  // Capture currently rendered Recharts SVGs safely (if present on Executive Overview)
  const chartSvgs = Array.from(
    document.querySelectorAll<SVGSVGElement>('main svg.recharts-surface'),
  ).map(sanitizeSvgElement);

  const printedDate = new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date());

  const isShortfall = kpis.revenueGap !== null && kpis.revenueGap > 0;
  const gapLabel =
    kpis.revenueGap === null
      ? 'No target in scope'
      : isShortfall
        ? `${formatGBP(kpis.revenueGap, 0)} shortfall`
        : `${formatGBP(Math.abs(kpis.revenueGap), 0)} surplus`;

  const channelRowsHtml = channels
    .map(
      (ch) => `<tr>
        <td>${escapeHtml(ch.channel)}</td>
        <td class="num">${escapeHtml(formatGBP(ch.netRevenue, 0))}</td>
        <td class="num">${escapeHtml(formatPercent(ch.sharePct, 1))}</td>
        <td class="num">${escapeHtml(formatPercent(ch.grossMarginPct, 1))}</td>
        <td class="num">${escapeHtml(formatInteger(ch.completedOrders))}</td>
      </tr>`,
    )
    .join('');

  const iconBadgeHtml = (kind: 'returns' | 'grossMargin' | 'shortfall' | 'aov' | 'cancelled'): string => {
    const svgMap: Record<typeof kind, string> = {
      returns:
        '<svg viewBox="0 0 24 24" width="9" height="9" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>',
      grossMargin:
        '<svg viewBox="0 0 24 24" width="9" height="9" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 16v5"/><path d="M16 14v7"/><path d="M20 10v11"/><path d="m22 3-8.646 8.646a.5.5 0 0 1-.708 0L9.354 8.354a.5.5 0 0 0-.707 0L2 15"/><path d="M4 18v3"/><path d="M8 14v7"/></svg>',
      shortfall:
        '<svg viewBox="0 0 24 24" width="9" height="9" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 17h6v-6"/><path d="m22 17-8.5-8.5-5 5L2 7"/></svg>',
      aov:
        '<svg viewBox="0 0 24 24" width="9" height="9" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 11-1 9"/><path d="m19 11-4-7"/><path d="M2 11h20"/><path d="m3.5 11 1.6 7.4a2 2 0 0 0 2 1.6h9.8a2 2 0 0 0 2-1.6l1.7-7.4"/><path d="M4.5 15.5h15"/><path d="m5 11 4-7"/><path d="m9 11 1 9"/></svg>',
      cancelled:
        '<svg viewBox="0 0 24 24" width="9" height="9" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="m4.9 4.9 14.2 14.2"/></svg>',
    };
    const cls =
      kind === 'returns' || kind === 'shortfall'
        ? 'chip chip-coral'
        : kind === 'grossMargin'
          ? 'chip chip-champagne'
          : kind === 'aov'
            ? 'chip chip-teal'
            : 'chip chip-amber';
    return `<span class="${cls}" aria-hidden="true">${svgMap[kind]}</span>`;
  };

  const locationRowsHtml = locations
    .map((loc) => {
      const under = loc.revenueGap !== null && loc.revenueGap > 0;
      const gapText =
        loc.revenueGap === null
          ? '—'
          : `${under ? '-' : '+'}${formatGBP(Math.abs(loc.revenueGap), 0)}`;
      return `<tr>
        <td>${escapeHtml(loc.locationName)}</td>
        <td>${escapeHtml(loc.region)}</td>
        <td class="num">${escapeHtml(formatGBP(loc.netRevenue, 0))}</td>
        <td class="num">${escapeHtml(loc.target !== null ? formatGBP(loc.target, 0) : '—')}</td>
        <td class="num">${escapeHtml(loc.targetAchievementPct !== null ? formatPercent(loc.targetAchievementPct, 1) : '—')}</td>
        <td class="num ${loc.revenueGap === null ? '' : under ? 'neg' : 'pos'}">${escapeHtml(gapText)}</td>
        <td class="num champagne">${escapeHtml(formatPercent(loc.grossMarginPct, 1))}</td>
      </tr>`;
    })
    .join('');

  const benchmarkRowsHtml = september2026Benchmarks
    .map((r) => {
      const statusLabel =
        r.status === 'match' ? 'Reconciled' : r.status === 'variance' ? 'Variance' : 'Pending data';
      const statusCls = r.status === 'match' ? 'pos' : r.status === 'variance' ? 'warn' : '';
      const varianceText =
        r.variance === null
          ? '—'
          : `${r.variance > 0 ? '+' : ''}${formatBenchmarkValue(r.variance, r.format)}`;
      const isShortfallGap = r.key === 'gapToTarget' && r.calculatedValue !== null && r.calculatedValue > 0;
      const metricIcon =
        r.key === 'grossMarginPct'
          ? iconBadgeHtml('grossMargin')
          : r.key === 'averageOrderValue'
            ? iconBadgeHtml('aov')
            : isShortfallGap
              ? iconBadgeHtml('shortfall')
              : '';
      const valueCls =
        r.key === 'grossMarginPct'
          ? 'champagne'
          : r.key === 'averageOrderValue'
            ? 'teal'
            : isShortfallGap
              ? 'neg'
              : '';
      return `<tr>
        <td><span class="inline-metric">${metricIcon}<span>${escapeHtml(r.metric)}</span></span></td>
        <td class="num">${escapeHtml(formatBenchmarkValue(r.referenceValue, r.format))}</td>
        <td class="num ${valueCls}"><strong>${escapeHtml(formatBenchmarkValue(r.calculatedValue, r.format))}</strong></td>
        <td class="num">${escapeHtml(varianceText)}</td>
        <td class="${statusCls}">${escapeHtml(statusLabel)}</td>
      </tr>`;
    })
    .join('');

  const primaryChartHtml = chartSvgs[0]
    ? `<section class="card">
        <h2>Monthly Net Revenue, Target &amp; Gross Profit</h2>
        <div class="chart-wrap">${chartSvgs[0]}</div>
      </section>`
    : '';

  const secondaryChartHtml = chartSvgs[1]
    ? `<section class="card">
        <h2>Gross Margin Trend (%)</h2>
        <div class="chart-wrap">${chartSvgs[1]}</div>
      </section>`
    : '';

  const html = `<!doctype html>
<html lang="en-GB">
<head>
  <meta charset="UTF-8" />
  <title>BrightMart Retail – ${escapeHtml(title)}</title>
  <style>
    @page { size: A4 portrait; margin: 12mm; }
    * { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      color: #172B2A;
      background: #F4F7F5;
      margin: 0;
      padding: 20px;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .toolbar {
      max-width: 820px;
      margin: 0 auto 14px;
      display: flex;
      justify-content: flex-end;
    }
    .print-btn {
      background: #087F78;
      color: #FFFFFF;
      border: 0;
      padding: 8px 16px;
      border-radius: 6px;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
    }
    .print-btn:hover {
      background: #066761;
    }
    .sheet {
      max-width: 820px;
      margin: 0 auto;
      background: #FFFFFF;
      padding: 24px;
      border: 1px solid #D5E1DC;
      border-radius: 8px;
    }
    header {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      border-bottom: 2px solid #087F78;
      padding-bottom: 10px;
      margin-bottom: 14px;
    }
    .kicker { font-size: 11px; color: #087F78; font-weight: 600; }
    .kicker-accent { color: #A66B19; }
    h1 { font-size: 20px; margin: 2px 0 0; color: #172B2A; }
    h2 { font-size: 13px; margin: 0 0 8px; color: #172B2A; }
    .meta { font-size: 11px; color: #627572; text-align: right; font-variant-numeric: tabular-nums; }
    .submeta {
      display: flex;
      justify-content: space-between;
      font-size: 11px;
      color: #627572;
      margin-bottom: 14px;
    }
    .submeta strong { color: #172B2A; }
    .kpis {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      border: 1px solid #D5E1DC;
      border-radius: 6px;
      margin-bottom: 14px;
      break-inside: avoid;
      background: #FFFFFF;
    }
    .kpi { padding: 10px 12px; border-left: 1px solid #D5E1DC; }
    .kpi:first-child { border-left: 0; }
    .kpi-label { font-size: 11px; color: #627572; }
    .kpi-val { font-size: 17px; font-weight: 700; margin-top: 3px; font-variant-numeric: tabular-nums; color: #172B2A; }
    .kpi-val-champagne { color: #A66B19; }
    .kpi-sub { font-size: 9.5px; color: #627572; margin-top: 4px; display: flex; flex-wrap: wrap; align-items: center; gap: 4px; }
    .kpi-sub-stack { display: flex; flex-direction: column; gap: 3px; }
    .inline-metric { display: inline-flex; align-items: center; gap: 5px; }
    .chip {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 15px;
      height: 15px;
      border-radius: 4px;
      border: 1px solid transparent;
      flex-shrink: 0;
    }
    .chip-coral { background: rgba(240, 120, 120, 0.12); border-color: rgba(217, 83, 83, 0.28); color: #D95353; }
    .chip-champagne { background: rgba(166, 107, 25, 0.10); border-color: rgba(166, 107, 25, 0.28); color: #A66B19; }
    .chip-teal { background: #DCF0EE; border-color: rgba(8, 127, 120, 0.26); color: #087F78; }
    .chip-amber { background: rgba(240, 180, 93, 0.15); border-color: rgba(201, 134, 34, 0.30); color: #C98622; }
    .card {
      border: 1px solid #D5E1DC;
      border-radius: 6px;
      padding: 12px 14px;
      margin-bottom: 14px;
      background: #FFFFFF;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .chart-wrap svg { width: 100%; height: auto; display: block; }
    table { width: 100%; border-collapse: collapse; font-size: 11px; }
    thead { display: table-header-group; }
    th, td { padding: 6px 8px; border-bottom: 1px solid #D5E1DC; text-align: left; }
    th { background: #F0F6F3; color: #627572; font-weight: 600; font-size: 10px; }
    tr { break-inside: avoid; page-break-inside: avoid; }
    .num { text-align: right; font-variant-numeric: tabular-nums; font-family: ui-monospace, SFMono-Regular, monospace; }
    .pos { color: #1B7E58; font-weight: 600; }
    .neg { color: #B83D3D; font-weight: 600; }
    .warn { color: #976113; font-weight: 600; }
    .champagne { color: #A66B19; font-weight: 600; }
    .teal { color: #087F78; font-weight: 600; }
    @media print {
      body { background: #FFFFFF; padding: 0; }
      .toolbar { display: none; }
      .sheet { border: 0; padding: 0; max-width: none; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <button class="print-btn" onclick="window.print()">Print / Save as PDF</button>
  </div>
  <div class="sheet">
    <header>
      <div>
        <div class="kicker">BrightMart Retail · RetailPulse <span class="kicker-accent">AI</span></div>
        <h1>${escapeHtml(title)}</h1>
      </div>
      <div class="meta">
        <div>Source: ${escapeHtml(sourceFileName)}</div>
        <div>Printed: ${escapeHtml(printedDate)}</div>
      </div>
    </header>
    <div class="submeta">
      <span>Reporting period: <strong>${escapeHtml(snapshot.periodLabel)}</strong></span>
      <span>${escapeHtml(cleaningSummaryLine)}</span>
    </div>
    <section class="kpis">
      <div class="kpi">
        <div class="kpi-label">Net Revenue</div>
        <div class="kpi-val">${escapeHtml(formatGBP(kpis.netRevenue, 0))}</div>
        <div class="kpi-sub">${iconBadgeHtml('returns')}<span>Returns: <span class="neg">${escapeHtml(formatGBP(kpis.returnedRevenue, 0))} (${escapeHtml(formatPercent(kpis.returnRatePct, 1))})</span></span></div>
      </div>
      <div class="kpi">
        <div class="kpi-label">Gross Profit</div>
        <div class="kpi-val">${escapeHtml(formatGBP(kpis.grossProfit, 2))}</div>
        <div class="kpi-sub">${iconBadgeHtml('grossMargin')}<span>Margin: <span class="champagne">${escapeHtml(formatPercent(kpis.grossMarginPct, 2))}</span></span></div>
      </div>
      <div class="kpi">
        <div class="kpi-label">Target Achievement</div>
        <div class="kpi-val kpi-val-champagne">${escapeHtml(kpis.targetAchievementPct !== null ? formatPercent(kpis.targetAchievementPct, 2) : '—')}</div>
        <div class="kpi-sub ${kpis.revenueGap === null ? '' : isShortfall ? 'neg' : 'pos'}">${isShortfall ? iconBadgeHtml('shortfall') : ''}<span>${escapeHtml(gapLabel)}</span></div>
      </div>
      <div class="kpi">
        <div class="kpi-label">Completed Orders</div>
        <div class="kpi-val">${escapeHtml(formatInteger(kpis.completedOrders))}</div>
        <div class="kpi-sub kpi-sub-stack">
          <span class="inline-metric">${iconBadgeHtml('aov')}<span>AOV: <span class="teal">${escapeHtml(formatGBP(kpis.averageOrderValue, 2))}</span></span></span>
          <span class="inline-metric">${iconBadgeHtml('cancelled')}<span><span class="warn">${escapeHtml(formatInteger(kpis.cancelledOrders))}</span> cancelled excl.</span></span>
        </div>
      </div>
    </section>
    ${primaryChartHtml}
    ${secondaryChartHtml}
    <section class="card">
      <h2>Channel Performance</h2>
      <table>
        <thead><tr><th>Channel</th><th class="num">Revenue</th><th class="num">Share</th><th class="num">Margin</th><th class="num">Orders</th></tr></thead>
        <tbody>${channelRowsHtml || '<tr><td colspan="5">No channel activity in scope.</td></tr>'}</tbody>
      </table>
    </section>
    <section class="card">
      <h2>Location Target Attainment</h2>
      <table>
        <thead><tr><th>Location</th><th>Region</th><th class="num">Net Revenue</th><th class="num">Target</th><th class="num">Attainment</th><th class="num">Gap</th><th class="num">Gross Margin</th></tr></thead>
        <tbody>${locationRowsHtml}</tbody>
      </table>
    </section>
    <section class="card">
      <h2>September 2026 Validation Benchmarks</h2>
      <table>
        <thead><tr><th>Metric</th><th class="num">Brief Reference</th><th class="num">Calculated</th><th class="num">Variance</th><th>Status</th></tr></thead>
        <tbody>${benchmarkRowsHtml}</tbody>
      </table>
    </section>
  </div>
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `BrightMart-${title.replace(/[^a-zA-Z0-9]+/g, '-')}-${snapshot.filters.month}.html`;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
