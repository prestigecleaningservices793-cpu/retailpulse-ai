import { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ComposedChart,
  Line,
} from 'recharts';
import { Search, Download, X, ArrowUpDown } from 'lucide-react';
import type { AnalyticsSnapshot, ProductPerformanceRow, RetailModel } from '@/src/types/retail';
import {
  downloadCsv,
  formatGBP,
  formatGBPCompact,
  formatInteger,
  formatPercent,
} from '@/src/lib/formatters';
import { useTheme } from '@/src/lib/theme';
import { MetricIconBadge, MetricInlineIcon } from '@/src/components/MetricAccent';

interface ProductLocationViewProps {
  model: RetailModel;
  snapshot: AnalyticsSnapshot;
}

type ExplorerTab = 'products' | 'categories' | 'locations' | 'discounts';
type ProductSortKey = 'netRevenue' | 'grossProfit' | 'grossMarginPct' | 'discountRatePct' | 'returnRatePct' | 'netUnits';

export function ProductLocationView({ model, snapshot }: ProductLocationViewProps) {
  const { chartPalette } = useTheme();
  const [tab, setTab] = useState<ExplorerTab>('products');
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState<ProductSortKey>('netRevenue');
  const [sortAsc, setSortAsc] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<ProductPerformanceRow | null>(null);

  const tooltipStyle = {
    backgroundColor: chartPalette.tooltipBg,
    border: `1px solid ${chartPalette.tooltipBorder}`,
    borderRadius: '8px',
    fontSize: '12px',
    color: chartPalette.tooltipText,
    boxShadow: 'var(--rp-shadow-float)',
  };

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = q
      ? snapshot.products.filter(
          (p) =>
            p.productName.toLowerCase().includes(q) ||
            p.productId.toLowerCase().includes(q) ||
            p.category.toLowerCase().includes(q) ||
            p.subcategory.toLowerCase().includes(q),
        )
      : snapshot.products;

    return [...list].sort((a, b) => {
      const diff = a[sortKey] - b[sortKey];
      return sortAsc ? diff : -diff;
    });
  }, [snapshot.products, search, sortKey, sortAsc]);

  const toggleSort = (key: ProductSortKey) => {
    if (sortKey === key) setSortAsc(!sortAsc);
    else {
      setSortKey(key);
      setSortAsc(false);
    }
  };

  const selectedProductSales = useMemo(() => {
    if (!selectedProduct) return [];
    return model.sales
      .filter((s) => s.productId === selectedProduct.productId && s.isCompleted)
      .filter((s) => {
        if (snapshot.filters.month !== 'all' && s.yearMonth !== snapshot.filters.month) return false;
        if (snapshot.filters.locationId !== 'all' && s.locationId !== snapshot.filters.locationId) return false;
        if (snapshot.filters.channel !== 'all' && s.channel !== snapshot.filters.channel) return false;
        return true;
      })
      .sort((a, b) => b.saleDate.localeCompare(a.saleDate));
  }, [selectedProduct, model.sales, snapshot.filters]);

  const exportProductsCsv = () => {
    downloadCsv(
      `retailpulse-products-${snapshot.filters.month}.csv`,
      [
        'Product ID',
        'Product Name',
        'Category',
        'Subcategory',
        'Net Units',
        'Net Revenue (GBP)',
        'Revenue Share %',
        'Gross Profit (GBP)',
        'Gross Margin %',
        'Discount Total (GBP)',
        'Discount Rate %',
        'Returned Units',
        'Returned Revenue (GBP)',
        'Return Rate %',
      ],
      filteredProducts.map((p) => [
        p.productId,
        p.productName,
        p.category,
        p.subcategory,
        p.netUnits,
        p.netRevenue.toFixed(2),
        p.revenueSharePct.toFixed(2),
        p.grossProfit.toFixed(2),
        p.grossMarginPct.toFixed(2),
        p.discountTotal.toFixed(2),
        p.discountRatePct.toFixed(2),
        p.returnedUnits,
        p.returnedRevenue.toFixed(2),
        p.returnRatePct.toFixed(2),
      ]),
    );
  };

  return (
    <div className="space-y-6">
      {/* Sub-view segmented controls */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex items-center gap-1 p-1 rp-raised rounded-xl no-print">
          {(
            [
              { id: 'products', label: 'Products' },
              { id: 'categories', label: 'Categories' },
              { id: 'locations', label: 'Locations' },
              { id: 'discounts', label: 'Discounts & Returns' },
            ] as Array<{ id: ExplorerTab; label: string }>
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap cursor-pointer ${
                tab === item.id
                  ? 'bg-[var(--rp-accent-soft)] text-[var(--rp-accent)]'
                  : 'text-[var(--rp-text-secondary)] hover:text-[var(--rp-text-primary)]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className="text-xs text-[var(--rp-text-secondary)] tabular-nums">
          {snapshot.products.length} active products · {snapshot.locations.length} locations · {snapshot.periodLabel}
        </div>
      </div>

      {tab === 'products' && (
        <section className="rp-card rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[var(--rp-border)] flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[var(--rp-text-primary)]">Product Contribution &amp; Margin</h2>
              <p className="text-xs text-[var(--rp-text-secondary)] mt-0.5">
                Click any product row to inspect transaction lines, discounts, and return allocations.
              </p>
            </div>
            <div className="flex items-center gap-2 no-print">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[var(--rp-text-secondary)] absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search SKU or category"
                  className="pl-8 pr-3 py-1.5 text-xs rp-input rounded-lg w-52"
                />
              </div>
              <button
                type="button"
                onClick={exportProductsCsv}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rp-btn-secondary rounded-lg cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                CSV
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b border-[var(--rp-border)] bg-[var(--rp-bg-raised)] text-xs font-medium text-[var(--rp-text-secondary)]">
                  <th className="text-left px-5 py-2.5">Product</th>
                  <th className="text-left px-3 py-2.5">Category</th>
                  {(
                    [
                      ['netUnits', 'Units'],
                      ['netRevenue', 'Net Revenue'],
                      ['grossProfit', 'Gross Profit'],
                      ['grossMarginPct', 'Margin %'],
                      ['discountRatePct', 'Discount %'],
                      ['returnRatePct', 'Return %'],
                    ] as Array<[ProductSortKey, string]>
                  ).map(([key, label]) => (
                    <th key={key} className="text-right px-3 py-2.5 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => toggleSort(key)}
                        className={`inline-flex items-center gap-1 hover:text-[var(--rp-text-primary)] cursor-pointer ${
                          sortKey === key ? 'text-[var(--rp-accent)]' : ''
                        }`}
                      >
                        {key === 'grossMarginPct' && (
                          <MetricInlineIcon metric="grossMarginPct" className="w-3 h-3" />
                        )}
                        {key === 'returnRatePct' && (
                          <MetricInlineIcon metric="returns" className="w-3 h-3" />
                        )}
                        {label}
                        <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--rp-border)]">
                {filteredProducts.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-sm text-[var(--rp-text-secondary)]">
                      No products match your search or current filters.
                    </td>
                  </tr>
                ) : (
                  filteredProducts.slice(0, 100).map((p) => (
                    <tr
                      key={p.productId}
                      onClick={() => setSelectedProduct(p)}
                      className="rp-row-hover cursor-pointer"
                    >
                      <td className="px-5 py-2.5">
                        <div className="font-medium text-[var(--rp-text-primary)]">{p.productName}</div>
                        <div className="text-xs font-mono text-[var(--rp-text-secondary)]">{p.productId}</div>
                      </td>
                      <td className="px-3 py-2.5 text-xs text-[var(--rp-text-secondary)]">{p.category}</td>
                      <td className="px-3 py-2.5 text-right font-mono text-xs tabular-nums text-[var(--rp-text-secondary)]">
                        {formatInteger(p.netUnits)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-xs font-medium tabular-nums text-[var(--rp-text-primary)]">
                        {formatGBP(p.netRevenue, 0)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-xs tabular-nums text-[var(--rp-text-secondary)]">
                        {formatGBP(p.grossProfit, 2)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-xs tabular-nums text-[var(--rp-champagne)]">
                        {formatPercent(p.grossMarginPct, 1)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-xs tabular-nums text-[var(--rp-text-secondary)]">
                        {formatPercent(p.discountRatePct, 1)}
                      </td>
                      <td
                        className={`px-3 py-2.5 text-right font-mono text-xs tabular-nums ${
                          p.returnRatePct >= 10
                            ? 'text-[var(--rp-negative-text)] font-medium'
                            : 'text-[var(--rp-text-secondary)]'
                        }`}
                      >
                        {formatPercent(p.returnRatePct, 1)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          {filteredProducts.length > 100 && (
            <div className="px-5 py-3 border-t border-[var(--rp-border)] text-xs text-[var(--rp-text-secondary)]">
              Showing top 100 of {filteredProducts.length} products. Export CSV for the full table.
            </div>
          )}
        </section>
      )}

      {tab === 'categories' && (
        <div className="space-y-6">
          <section className="rp-card rounded-xl p-5">
            <h2 className="text-base font-semibold text-[var(--rp-text-primary)] mb-1">
              Category Revenue &amp; Gross Margin
            </h2>
            <p className="text-xs text-[var(--rp-text-secondary)] mb-4">
              Compares net revenue contribution (bars) against gross margin percentage (line).
            </p>
            <div className="h-[300px]">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={snapshot.categories} margin={{ top: 8, right: 16, left: 0, bottom: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={chartPalette.grid} vertical={false} />
                  <XAxis dataKey="category" tick={{ fontSize: 12, fill: chartPalette.axis }} axisLine={{ stroke: chartPalette.axisLine }} tickLine={false} />
                  <YAxis yAxisId="rev" tickFormatter={(v) => formatGBPCompact(Number(v))} tick={{ fontSize: 11, fill: chartPalette.axis }} axisLine={false} tickLine={false} width={64} />
                  <YAxis yAxisId="mgn" orientation="right" tickFormatter={(v) => `${v}%`} tick={{ fontSize: 11, fill: chartPalette.axis }} axisLine={false} tickLine={false} width={48} />
                  <Tooltip
                    formatter={(val: unknown, name: unknown) =>
                      String(name).includes('%')
                        ? [formatPercent(Number(val), 2), String(name)]
                        : [formatGBP(Number(val), 0), String(name)]
                    }
                    contentStyle={tooltipStyle}
                    itemStyle={{ color: chartPalette.tooltipText }}
                    labelStyle={{ color: chartPalette.tooltipMuted, marginBottom: '4px' }}
                    cursor={{ fill: chartPalette.primary, fillOpacity: 0.08 }}
                  />
                  <Bar yAxisId="rev" dataKey="netRevenue" name="Net Revenue" fill={chartPalette.primary} radius={[4, 4, 0, 0]} maxBarSize={48} />
                  <Line yAxisId="mgn" type="monotone" dataKey="grossMarginPct" name="Gross Margin %" stroke={chartPalette.champagne} strokeWidth={2} dot={{ r: 3.5, fill: chartPalette.champagne, strokeWidth: 0 }} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section className="rp-card rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="border-b border-[var(--rp-border)] bg-[var(--rp-bg-raised)] text-xs font-medium text-[var(--rp-text-secondary)]">
                    <th className="text-left px-5 py-2.5">Category</th>
                    <th className="text-right px-4 py-2.5">Net Revenue</th>
                    <th className="text-right px-4 py-2.5">Share</th>
                    <th className="text-right px-4 py-2.5">Gross Profit</th>
                    <th className="text-right px-4 py-2.5">
                      <span className="inline-flex items-center justify-end gap-1">
                        <MetricInlineIcon metric="grossMarginPct" className="w-3 h-3" />
                        Margin %
                      </span>
                    </th>
                    <th className="text-right px-4 py-2.5">Discount %</th>
                    <th className="text-right px-5 py-2.5">
                      <span className="inline-flex items-center justify-end gap-1">
                        <MetricInlineIcon metric="returns" className="w-3 h-3" />
                        Return Rate
                      </span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--rp-border)]">
                  {snapshot.categories.map((c) => (
                    <tr key={c.category} className="rp-row-hover">
                      <td className="px-5 py-2.5 font-medium text-[var(--rp-text-primary)]">{c.category}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums text-[var(--rp-text-primary)]">{formatGBP(c.netRevenue, 0)}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums text-[var(--rp-text-secondary)]">{formatPercent(c.revenueSharePct, 1)}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums text-[var(--rp-text-secondary)]">{formatGBP(c.grossProfit, 2)}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums font-medium text-[var(--rp-champagne)]">{formatPercent(c.grossMarginPct, 2)}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums text-[var(--rp-text-secondary)]">{formatPercent(c.discountRatePct, 1)}</td>
                      <td className="px-5 py-2.5 text-right font-mono text-xs tabular-nums text-[var(--rp-negative-text)]">{formatPercent(c.returnRatePct, 1)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {tab === 'locations' && (
        <div className="space-y-6">
          <section className="rp-card rounded-xl p-5">
            <h2 className="text-base font-semibold text-[var(--rp-text-primary)] mb-1">Location Revenue vs Target</h2>
            <p className="text-xs text-[var(--rp-text-secondary)] mb-4">
              Side-by-side comparison at Location grain without target duplication.
            </p>
            <div className="h-[300px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={snapshot.locations} margin={{ top: 8, right: 16, left: 0, bottom: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={chartPalette.grid} vertical={false} />
                  <XAxis dataKey="locationName" tick={{ fontSize: 11, fill: chartPalette.axis }} axisLine={{ stroke: chartPalette.axisLine }} tickLine={false} />
                  <YAxis tickFormatter={(v) => formatGBPCompact(Number(v))} tick={{ fontSize: 11, fill: chartPalette.axis }} axisLine={false} tickLine={false} width={64} />
                  <Tooltip
                    formatter={(val: unknown, name: unknown) => [formatGBP(Number(val), 0), String(name)]}
                    contentStyle={tooltipStyle}
                    itemStyle={{ color: chartPalette.tooltipText }}
                    labelStyle={{ color: chartPalette.tooltipMuted, marginBottom: '4px' }}
                    cursor={{ fill: chartPalette.primary, fillOpacity: 0.08 }}
                  />
                  <Bar dataKey="netRevenue" name="Net Revenue" fill={chartPalette.primary} radius={[4, 4, 0, 0]} maxBarSize={36} />
                  <Bar dataKey="target" name="Revenue Target" fill={chartPalette.champagne} radius={[4, 4, 0, 0]} maxBarSize={36} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section className="rp-card rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="border-b border-[var(--rp-border)] bg-[var(--rp-bg-raised)] text-xs font-medium text-[var(--rp-text-secondary)]">
                    <th className="text-left px-5 py-2.5">Location</th>
                    <th className="text-left px-3 py-2.5">Region</th>
                    <th className="text-right px-3 py-2.5">Revenue</th>
                    <th className="text-right px-3 py-2.5">Target</th>
                    <th className="text-right px-3 py-2.5">Attain %</th>
                    <th className="text-right px-3 py-2.5">
                      <span className="inline-flex items-center justify-end gap-1">
                        <MetricInlineIcon metric="grossMarginPct" className="w-3 h-3" />
                        Margin %
                      </span>
                    </th>
                    <th className="text-right px-3 py-2.5">
                      <span className="inline-flex items-center justify-end gap-1">
                        <MetricInlineIcon metric="aov" className="w-3 h-3" />
                        AOV
                      </span>
                    </th>
                    <th className="text-right px-3 py-2.5">Disc %</th>
                    <th className="text-right px-5 py-2.5">
                      <span className="inline-flex items-center justify-end gap-1">
                        <MetricInlineIcon metric="returns" className="w-3 h-3" />
                        Return %
                      </span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--rp-border)]">
                  {snapshot.locations.map((loc) => (
                    <tr key={loc.locationId} className="rp-row-hover">
                      <td className="px-5 py-2.5">
                        <div className="font-medium text-[var(--rp-text-primary)]">{loc.locationName}</div>
                        <div className="text-xs text-[var(--rp-text-secondary)]">{loc.storeType}</div>
                      </td>
                      <td className="px-3 py-2.5 text-xs text-[var(--rp-text-secondary)]">{loc.region}</td>
                      <td className="px-3 py-2.5 text-right font-mono text-xs tabular-nums font-medium text-[var(--rp-text-primary)]">{formatGBP(loc.netRevenue, 0)}</td>
                      <td className="px-3 py-2.5 text-right font-mono text-xs tabular-nums text-[var(--rp-text-secondary)]">{loc.target !== null ? formatGBP(loc.target, 0) : '—'}</td>
                      <td className="px-3 py-2.5 text-right font-mono text-xs tabular-nums text-[var(--rp-text-primary)]">{loc.targetAchievementPct !== null ? formatPercent(loc.targetAchievementPct, 1) : '—'}</td>
                      <td className="px-3 py-2.5 text-right font-mono text-xs tabular-nums text-[var(--rp-champagne)]">{formatPercent(loc.grossMarginPct, 1)}</td>
                      <td className="px-3 py-2.5 text-right font-mono text-xs tabular-nums text-[var(--rp-accent)]">{formatGBP(loc.aov, 2)}</td>
                      <td className="px-3 py-2.5 text-right font-mono text-xs tabular-nums text-[var(--rp-text-secondary)]">{formatPercent(loc.discountRatePct, 1)}</td>
                      <td className="px-5 py-2.5 text-right font-mono text-xs tabular-nums text-[var(--rp-negative-text)]">{formatPercent(loc.returnRatePct, 1)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {tab === 'discounts' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          <section className="xl:col-span-6 rp-card rounded-xl p-5">
            <h2 className="text-base font-semibold text-[var(--rp-text-primary)] mb-1">Discount Band Margin Impact</h2>
            <p className="text-xs text-[var(--rp-text-secondary)] mb-4">
              Gross margin percentage and net revenue by applied line discount tier.
            </p>
            <div className="h-[260px]">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={snapshot.discountBands} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={chartPalette.grid} vertical={false} />
                  <XAxis dataKey="band" tick={{ fontSize: 11, fill: chartPalette.axis }} axisLine={{ stroke: chartPalette.axisLine }} tickLine={false} />
                  <YAxis yAxisId="rev" tickFormatter={(v) => formatGBPCompact(Number(v))} tick={{ fontSize: 11, fill: chartPalette.axis }} axisLine={false} tickLine={false} width={60} />
                  <YAxis yAxisId="mgn" orientation="right" tickFormatter={(v) => `${v}%`} tick={{ fontSize: 11, fill: chartPalette.axis }} axisLine={false} tickLine={false} width={44} />
                  <Tooltip
                    formatter={(val: unknown, name: unknown) =>
                      String(name).includes('%')
                        ? [formatPercent(Number(val), 2), String(name)]
                        : [formatGBP(Number(val), 0), String(name)]
                    }
                    contentStyle={tooltipStyle}
                    itemStyle={{ color: chartPalette.tooltipText }}
                    labelStyle={{ color: chartPalette.tooltipMuted, marginBottom: '4px' }}
                    cursor={{ fill: chartPalette.secondary, fillOpacity: 0.08 }}
                  />
                  <Bar yAxisId="rev" dataKey="netRevenue" name="Net Revenue" fill={chartPalette.secondary} radius={[4, 4, 0, 0]} maxBarSize={42} />
                  <Line yAxisId="mgn" type="monotone" dataKey="grossMarginPct" name="Gross Margin %" stroke={chartPalette.negative} strokeWidth={2} dot={{ r: 3.5, fill: chartPalette.negative, strokeWidth: 0 }} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-4 overflow-x-auto border-t border-[var(--rp-border)] pt-3">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-[var(--rp-text-secondary)]">
                    <th className="text-left pb-2">Band</th>
                    <th className="text-right pb-2">Lines</th>
                    <th className="text-right pb-2">Discount £</th>
                    <th className="text-right pb-2">
                      <span className="inline-flex items-center justify-end gap-1">
                        <MetricInlineIcon metric="grossMarginPct" className="w-3 h-3" />
                        Margin %
                      </span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--rp-border)]">
                  {snapshot.discountBands.map((d) => (
                    <tr key={d.band} className="rp-row-hover">
                      <td className="py-2 font-medium text-[var(--rp-text-primary)]">{d.band}</td>
                      <td className="py-2 text-right font-mono tabular-nums text-[var(--rp-text-secondary)]">{formatInteger(d.orderLines)}</td>
                      <td className="py-2 text-right font-mono tabular-nums text-[var(--rp-text-secondary)]">{formatGBP(d.discountTotal, 0)}</td>
                      <td className="py-2 text-right font-mono tabular-nums font-medium text-[var(--rp-champagne)]">{formatPercent(d.grossMarginPct, 2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="xl:col-span-6 rp-card rounded-xl p-5">
            <h2 className="inline-flex items-center gap-2 text-base font-semibold text-[var(--rp-text-primary)] mb-1">
              <MetricIconBadge metric="returns" size="sm" />
              <span>Return Reasons &amp; Cost Reversals</span>
            </h2>
            <p className="text-xs text-[var(--rp-text-secondary)] mb-4">
              Allocated back to original sale dates using original transaction unit costs.
            </p>
            {snapshot.returnReasons.length === 0 ? (
              <div className="h-[260px] flex items-center justify-center text-sm text-[var(--rp-text-secondary)]">
                No matched returns fall within the active filters.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--rp-border)] text-xs font-medium text-[var(--rp-text-secondary)]">
                      <th className="text-left pb-2.5">Reason</th>
                      <th className="text-right pb-2.5">Count</th>
                      <th className="text-right pb-2.5">Units</th>
                      <th className="text-right pb-2.5">Refund £</th>
                      <th className="text-right pb-2.5">Cost Rev.</th>
                      <th className="text-right pb-2.5">Share</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--rp-border)]">
                    {snapshot.returnReasons.map((r) => (
                      <tr key={r.reason} className="rp-row-hover">
                        <td className="py-2.5 font-medium text-[var(--rp-text-primary)]">{r.reason}</td>
                        <td className="py-2.5 text-right font-mono text-xs tabular-nums text-[var(--rp-text-secondary)]">{formatInteger(r.count)}</td>
                        <td className="py-2.5 text-right font-mono text-xs tabular-nums text-[var(--rp-text-secondary)]">{formatInteger(r.returnedUnits)}</td>
                        <td className="py-2.5 text-right font-mono text-xs tabular-nums text-[var(--rp-text-primary)]">{formatGBP(r.refundValue, 2)}</td>
                        <td className="py-2.5 text-right font-mono text-xs tabular-nums text-[var(--rp-text-secondary)]">{formatGBP(r.reversedCost, 2)}</td>
                        <td className="py-2.5 text-right font-mono text-xs tabular-nums text-[var(--rp-text-secondary)]">{formatPercent(r.sharePct, 1)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* Product Drill-down Drawer */}
      {selectedProduct && (
        <div className="fixed inset-0 z-50 flex justify-end no-print">
          <div className="fixed inset-0 bg-[var(--rp-backdrop)]" onClick={() => setSelectedProduct(null)} />
          <div className="relative z-10 w-full max-w-xl bg-[var(--rp-bg-card)] h-full border-l border-[var(--rp-border)] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-[var(--rp-border)] flex items-start justify-between gap-4">
              <div>
                <div className="text-xs text-[var(--rp-text-secondary)] font-mono">
                  {selectedProduct.productId} · {selectedProduct.category}
                </div>
                <h3 className="text-lg font-semibold text-[var(--rp-text-primary)] mt-0.5">
                  {selectedProduct.productName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedProduct(null)}
                className="p-1.5 text-[var(--rp-text-secondary)] hover:text-[var(--rp-text-primary)] rounded-lg hover:bg-[var(--rp-bg-raised)] cursor-pointer"
                aria-label="Close product detail drawer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto flex-1 space-y-6">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div className="p-3 rp-raised rounded-lg">
                  <div className="text-xs text-[var(--rp-text-secondary)]">Net Revenue</div>
                  <div className="font-mono text-sm font-semibold mt-0.5 tabular-nums text-[var(--rp-text-primary)]">{formatGBP(selectedProduct.netRevenue, 2)}</div>
                </div>
                <div className="p-3 rp-raised rounded-lg">
                  <div className="flex items-center gap-1.5 text-xs text-[var(--rp-text-secondary)]">
                    <MetricIconBadge metric="grossMargin" size="xs" />
                    <span>Gross Margin</span>
                  </div>
                  <div className="font-mono text-sm font-semibold mt-1 tabular-nums text-[var(--rp-champagne)]">{formatPercent(selectedProduct.grossMarginPct, 2)}</div>
                </div>
                <div className="p-3 rp-raised rounded-lg">
                  <div className="flex items-center gap-1.5 text-xs text-[var(--rp-text-secondary)]">
                    <MetricIconBadge metric="returns" size="xs" />
                    <span>Return Rate</span>
                  </div>
                  <div className={`font-mono text-sm font-semibold mt-1 tabular-nums ${selectedProduct.returnRatePct > 0 ? 'text-[var(--rp-negative-text)]' : 'text-[var(--rp-text-primary)]'}`}>{formatPercent(selectedProduct.returnRatePct, 2)}</div>
                </div>
              </div>

              <div>
                <h4 className="text-sm font-semibold text-[var(--rp-text-primary)] mb-3">
                  Completed Transaction Lines ({selectedProductSales.length})
                </h4>
                <div className="overflow-x-auto border border-[var(--rp-border)] rounded-lg">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="bg-[var(--rp-bg-raised)] border-b border-[var(--rp-border)] text-[var(--rp-text-secondary)]">
                        <th className="text-left px-3 py-2">Date</th>
                        <th className="text-left px-3 py-2">Location</th>
                        <th className="text-right px-3 py-2">Qty</th>
                        <th className="text-right px-3 py-2">Ret.</th>
                        <th className="text-right px-3 py-2">Net £</th>
                        <th className="text-right px-3 py-2">GP £</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--rp-border)]">
                      {selectedProductSales.slice(0, 60).map((s) => (
                        <tr key={s.saleId} className="rp-row-hover">
                          <td className="px-3 py-2 font-mono tabular-nums whitespace-nowrap text-[var(--rp-text-primary)]">{s.saleDate}</td>
                          <td className="px-3 py-2 truncate max-w-[140px] text-[var(--rp-text-secondary)]">{s.locationName}</td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums text-[var(--rp-text-primary)]">{s.quantity}</td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums text-[var(--rp-negative-text)]">{s.returnedQty || '—'}</td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums text-[var(--rp-text-primary)]">{formatGBP(s.netRevenue, 2)}</td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums text-[var(--rp-text-secondary)]">{formatGBP(s.grossProfit, 2)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
