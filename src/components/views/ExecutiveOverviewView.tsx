import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  BarChart,
} from 'recharts';
import { ArrowRight, Download } from 'lucide-react';
import type { AnalyticsSnapshot, FilterState, ViewId } from '@/src/types/retail';
import {
  downloadCsv,
  formatGBP,
  formatGBPCompact,
  formatInteger,
  formatPercent,
} from '@/src/lib/formatters';
import { useTheme } from '@/src/lib/theme';
import { BenchmarkValidationPanel } from '@/src/components/BenchmarkValidationPanel';
import { MetricIconBadge, MetricInlineIcon } from '@/src/components/MetricAccent';

interface ExecutiveOverviewViewProps {
  snapshot: AnalyticsSnapshot;
  filters: FilterState;
  onChangeFilters: (next: FilterState) => void;
  onNavigate: (view: ViewId) => void;
}

export function ExecutiveOverviewView({
  snapshot,
  filters,
  onChangeFilters,
  onNavigate,
}: ExecutiveOverviewViewProps) {
  const { chartPalette } = useTheme();
  const { kpis, monthlyTrends, channels, locations, september2026Benchmarks, september2026Available } = snapshot;

  const isShortfall = kpis.revenueGap !== null && kpis.revenueGap > 0;
  const gapLabel =
    kpis.revenueGap === null
      ? 'No target in scope'
      : isShortfall
        ? `${formatGBP(kpis.revenueGap, 0)} shortfall`
        : `${formatGBP(Math.abs(kpis.revenueGap), 0)} surplus`;

  const exportMonthlyCsv = () => {
    downloadCsv(
      `retailpulse-monthly-summary-${filters.month}.csv`,
      [
        'Month',
        'Net Revenue (GBP)',
        'Revenue Target (GBP)',
        'Achievement %',
        'Gross Profit (GBP)',
        'Gross Margin %',
        'Completed Orders',
        'Cancelled Orders',
        'AOV (GBP)',
        'Returned Revenue (GBP)',
      ],
      monthlyTrends.map((m) => [
        m.yearMonth,
        m.netRevenue.toFixed(2),
        m.target !== null ? m.target.toFixed(2) : '',
        m.targetAchievementPct !== null ? m.targetAchievementPct.toFixed(2) : '',
        m.grossProfit.toFixed(2),
        m.grossMarginPct.toFixed(2),
        m.completedOrders,
        m.cancelledOrders,
        m.aov.toFixed(2),
        m.returnedRevenue.toFixed(2),
      ]),
    );
  };

  const tooltipStyle = {
    backgroundColor: chartPalette.tooltipBg,
    border: `1px solid ${chartPalette.tooltipBorder}`,
    borderRadius: '8px',
    fontSize: '12px',
    color: chartPalette.tooltipText,
    boxShadow: 'var(--rp-shadow-float)',
  };

  return (
    <div className="space-y-6">
      {/* KPI Summary Strip */}
      <section
        aria-label="Key business metrics"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 rp-card rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-[var(--rp-border)] print-kpi-grid print-avoid-break"
      >
        <div className="p-5 bg-transparent">
          <div className="w-6 h-[2px] rounded-full bg-[var(--rp-accent)]/70 mb-2.5" aria-hidden="true" />
          <div className="text-xs font-medium text-[var(--rp-text-secondary)] bg-transparent">Net Revenue</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-[var(--rp-text-primary)] tabular-nums tracking-tight bg-transparent">
            {formatGBP(kpis.netRevenue, 0)}
          </div>
          <div className="mt-2.5 flex items-center gap-1.5 text-xs text-[var(--rp-text-secondary)] tabular-nums bg-transparent">
            <MetricIconBadge metric="returns" size="sm" />
            <span className="bg-transparent">
              Returns reversed:{' '}
              <span className="font-medium text-[var(--rp-negative-text)] bg-transparent">
                {formatGBP(kpis.returnedRevenue, 0)} ({formatPercent(kpis.returnRatePct, 1)})
              </span>
            </span>
          </div>
        </div>

        <div className="p-5 bg-transparent">
          <div className="w-6 h-[2px] rounded-full bg-[var(--rp-chart-2)]/75 mb-2.5" aria-hidden="true" />
          <div className="text-xs font-medium text-[var(--rp-text-secondary)] bg-transparent">Gross Profit</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-[var(--rp-text-primary)] tabular-nums tracking-tight bg-transparent">
            {formatGBP(kpis.grossProfit, 2)}
          </div>
          <div className="mt-2.5 flex items-center gap-1.5 text-xs text-[var(--rp-text-secondary)] tabular-nums bg-transparent">
            <MetricIconBadge metric="grossMargin" size="sm" />
            <span className="bg-transparent">
              Gross margin:{' '}
              <span className="font-medium text-[var(--rp-champagne)] bg-transparent">
                {formatPercent(kpis.grossMarginPct, 2)}
              </span>
            </span>
          </div>
        </div>

        <div className="p-5 bg-transparent">
          <div className="w-6 h-[2px] rounded-full bg-[var(--rp-champagne)]/75 mb-2.5" aria-hidden="true" />
          <div className="text-xs font-medium text-[var(--rp-text-secondary)] bg-transparent">Target Achievement</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-[var(--rp-champagne)] tabular-nums tracking-tight bg-transparent">
            {kpis.targetAchievementPct !== null ? formatPercent(kpis.targetAchievementPct, 2) : '—'}
          </div>
          <div
            className={`mt-2.5 flex items-center gap-1.5 text-xs tabular-nums bg-transparent ${
              kpis.revenueGap === null
                ? 'text-[var(--rp-text-secondary)]'
                : isShortfall
                  ? 'text-[var(--rp-negative-text)] font-medium'
                  : 'text-[var(--rp-positive-text)] font-medium'
            }`}
          >
            {isShortfall && <MetricIconBadge metric="shortfall" size="sm" />}
            <span className="bg-transparent">{gapLabel}</span>
          </div>
        </div>

        <div className="p-5 bg-transparent">
          <div className="w-6 h-[2px] rounded-full bg-[var(--rp-chart-3)]/75 mb-2.5" aria-hidden="true" />
          <div className="text-xs font-medium text-[var(--rp-text-secondary)] bg-transparent">Completed Orders</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-[var(--rp-text-primary)] tabular-nums tracking-tight bg-transparent">
            {formatInteger(kpis.completedOrders)}
          </div>
          <div className="mt-2.5 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xs text-[var(--rp-text-secondary)] tabular-nums bg-transparent">
            <span className="inline-flex items-center gap-1.5 bg-transparent">
              <MetricIconBadge metric="aov" size="sm" />
              <span className="bg-transparent">
                AOV:{' '}
                <span className="font-medium text-[var(--rp-accent)] bg-transparent">
                  {formatGBP(kpis.averageOrderValue, 2)}
                </span>
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5 bg-transparent">
              <MetricIconBadge metric="cancelled" size="sm" />
              <span className="bg-transparent">
                <span className="font-medium text-[var(--rp-warning-text)] bg-transparent">
                  {formatInteger(kpis.cancelledOrders)}
                </span>{' '}
                cancelled excl.
              </span>
            </span>
          </div>
        </div>
      </section>

      {kpis.targetScopedNote && (
        <div className="text-xs text-[var(--rp-warning-text)] bg-[var(--rp-warning-soft)] border border-[var(--rp-warning-border)] rounded-lg px-4 py-2.5">
          {kpis.targetScopedNote}
        </div>
      )}

      {/* Secondary operational metrics strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4 print-kpi-grid print-avoid-break">
        <div className="rp-card rounded-xl px-4 py-3.5">
          <div className="w-4 h-[2px] rounded-full bg-[var(--rp-champagne)]/65 mb-2" aria-hidden="true" />
          <div className="text-xs text-[var(--rp-text-secondary)] bg-transparent">Revenue Target</div>
          <div className="mt-1 font-mono text-base font-semibold text-[var(--rp-text-primary)] tabular-nums bg-transparent">
            {kpis.revenueTarget !== null ? formatGBP(kpis.revenueTarget, 0) : '—'}
          </div>
        </div>
        <div className="rp-card rounded-xl px-4 py-3.5">
          <div className="w-4 h-[2px] rounded-full bg-[var(--rp-chart-2)]/65 mb-2" aria-hidden="true" />
          <div className="text-xs text-[var(--rp-text-secondary)] bg-transparent">Repeat Customer Rate</div>
          <div className="mt-1 font-mono text-base font-semibold text-[var(--rp-text-primary)] tabular-nums bg-transparent">
            {formatPercent(kpis.repeatCustomerRatePct, 1)}
          </div>
        </div>
        <div className="rp-card rounded-xl px-4 py-3.5">
          <div className="w-4 h-[2px] rounded-full bg-[var(--rp-chart-3)]/65 mb-2" aria-hidden="true" />
          <div className="text-xs text-[var(--rp-text-secondary)] bg-transparent">Discount Rate</div>
          <div className="mt-1 font-mono text-base font-semibold text-[var(--rp-text-primary)] tabular-nums bg-transparent">
            {formatPercent(kpis.discountRatePct, 2)}
          </div>
        </div>
        <div className="rp-card rounded-xl px-4 py-3.5">
          <div className="w-4 h-[2px] rounded-full bg-[var(--rp-metric-coral)]/70 mb-2" aria-hidden="true" />
          <div className="flex items-center gap-1.5 text-xs text-[var(--rp-text-secondary)] bg-transparent">
            <MetricIconBadge metric="returns" size="xs" />
            <span className="bg-transparent">Reversed Return Cost</span>
          </div>
          <div className="mt-1.5 font-mono text-base font-semibold text-[var(--rp-negative-text)] tabular-nums bg-transparent">
            {formatGBP(kpis.reversedReturnCost, 2)}
          </div>
        </div>
      </section>

      {/* Main Chart Row */}
      <section className="rp-card rounded-xl p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-3 mb-5">
          <div>
            <h2 className="text-base font-semibold text-[var(--rp-text-primary)]">
              Monthly Net Revenue, Target &amp; Gross Profit
            </h2>
            <p className="text-xs text-[var(--rp-text-secondary)] mt-0.5">
              Completed orders net of returns allocated to original sale dates. Click any bar to filter that month.
            </p>
          </div>
          <button
            type="button"
            onClick={exportMonthlyCsv}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rp-btn-secondary rounded-lg whitespace-nowrap cursor-pointer no-print"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
        </div>

        <div className="h-[320px] w-full print-chart-primary">
          {monthlyTrends.length === 0 ? (
            <div className="h-full flex items-center justify-center text-sm text-[var(--rp-text-secondary)]">
              No monthly transaction records available for the selected filters.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={monthlyTrends} margin={{ top: 8, right: 16, left: 4, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={chartPalette.grid} vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 12, fill: chartPalette.axis }}
                  axisLine={{ stroke: chartPalette.axisLine }}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={(v) => formatGBPCompact(Number(v))}
                  tick={{ fontSize: 11, fill: chartPalette.axis }}
                  axisLine={false}
                  tickLine={false}
                  width={68}
                />
                <Tooltip
                  formatter={(value: unknown, name: unknown) => [
                    formatGBP(Number(value), 0),
                    String(name),
                  ]}
                  contentStyle={tooltipStyle}
                  itemStyle={{ color: chartPalette.tooltipText }}
                  labelStyle={{ color: chartPalette.tooltipMuted, marginBottom: '4px' }}
                  cursor={{ fill: chartPalette.primary, fillOpacity: 0.08 }}
                />
                <Bar
                  dataKey="netRevenue"
                  name="Net Revenue"
                  fill={chartPalette.primary}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={44}
                  cursor="pointer"
                  onClick={(entry) => {
                    const ym = (entry?.payload as { yearMonth?: string } | undefined)?.yearMonth;
                    if (ym) {
                      onChangeFilters({
                        ...filters,
                        month: filters.month === ym ? 'all' : ym,
                      });
                    }
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="target"
                  name="Revenue Target"
                  stroke={chartPalette.champagne}
                  strokeWidth={2}
                  strokeDasharray="5 4"
                  dot={{ r: 3.5, fill: chartPalette.champagne, strokeWidth: 0 }}
                  activeDot={{ r: 5, fill: chartPalette.champagne }}
                  connectNulls={false}
                />
                <Line
                  type="monotone"
                  dataKey="grossProfit"
                  name="Gross Profit"
                  stroke={chartPalette.secondary}
                  strokeWidth={2}
                  dot={{ r: 3, fill: chartPalette.secondary, strokeWidth: 0 }}
                  activeDot={{ r: 5, fill: chartPalette.secondary }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          )}
        </div>
      </section>

      {/* Secondary charts & tables */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch print-section-stack">
        <section className="xl:col-span-7 rp-card rounded-xl p-5 print-avoid-break">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h3 className="inline-flex items-center gap-2 text-base font-semibold text-[var(--rp-text-primary)]">
              <MetricIconBadge metric="grossMargin" size="sm" />
              <span>Gross Margin Trend (%)</span>
            </h3>
            <span className="text-xs text-[var(--rp-text-secondary)]">By original sale month</span>
          </div>
          <div className="h-[240px] print-chart-secondary">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyTrends} margin={{ top: 8, right: 8, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={chartPalette.grid} vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 12, fill: chartPalette.axis }}
                  axisLine={{ stroke: chartPalette.axisLine }}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={(v) => `${v}%`}
                  tick={{ fontSize: 11, fill: chartPalette.axis }}
                  axisLine={false}
                  tickLine={false}
                  width={48}
                />
                <Tooltip
                  formatter={(value: unknown) => [formatPercent(Number(value), 2), 'Gross Margin']}
                  contentStyle={tooltipStyle}
                  itemStyle={{ color: chartPalette.tooltipText }}
                  labelStyle={{ color: chartPalette.tooltipMuted, marginBottom: '4px' }}
                  cursor={{ fill: chartPalette.tertiary, fillOpacity: 0.1 }}
                />
                <Bar
                  dataKey="grossMarginPct"
                  name="Gross Margin %"
                  fill={chartPalette.tertiary}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={40}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="xl:col-span-5 rp-card rounded-xl p-5 flex flex-col">
          <div className="flex items-baseline justify-between gap-2 mb-4">
            <h3 className="text-base font-semibold text-[var(--rp-text-primary)]">Channel Performance</h3>
            <span className="text-xs text-[var(--rp-text-secondary)]">{snapshot.periodLabel}</span>
          </div>
          <div className="overflow-x-auto flex-1">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--rp-border)] text-xs font-medium text-[var(--rp-text-secondary)]">
                  <th className="text-left pb-2.5">Channel</th>
                  <th className="text-right pb-2.5">Revenue</th>
                  <th className="text-right pb-2.5">Share</th>
                  <th className="text-right pb-2.5">
                    <span className="inline-flex items-center justify-end gap-1">
                      <MetricInlineIcon metric="grossMarginPct" className="w-3 h-3" />
                      Margin
                    </span>
                  </th>
                  <th className="text-right pb-2.5">Orders</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--rp-border)]">
                {channels.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-xs text-[var(--rp-text-secondary)]">
                      No channel activity in scope.
                    </td>
                  </tr>
                ) : (
                  channels.map((ch) => (
                    <tr
                      key={ch.channel}
                      onClick={() =>
                        onChangeFilters({
                          ...filters,
                          channel: filters.channel === ch.channel ? 'all' : ch.channel,
                        })
                      }
                      className="rp-row-hover cursor-pointer"
                    >
                      <td className="py-2.5 font-medium text-[var(--rp-text-primary)]">{ch.channel}</td>
                      <td className="py-2.5 text-right font-mono text-xs tabular-nums text-[var(--rp-text-primary)]">
                        {formatGBP(ch.netRevenue, 0)}
                      </td>
                      <td className="py-2.5 text-right font-mono text-xs tabular-nums text-[var(--rp-text-secondary)]">
                        {formatPercent(ch.sharePct, 1)}
                      </td>
                      <td className="py-2.5 text-right font-mono text-xs tabular-nums text-[var(--rp-text-secondary)]">
                        {formatPercent(ch.grossMarginPct, 1)}
                      </td>
                      <td className="py-2.5 text-right font-mono text-xs tabular-nums text-[var(--rp-text-secondary)]">
                        {formatInteger(ch.completedOrders)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <div className="mt-4 pt-3 border-t border-[var(--rp-border)] flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--rp-text-secondary)]">
            <span className="inline-flex items-center gap-1.5 tabular-nums">
              <MetricIconBadge metric="cancelled" size="xs" />
              <span>
                Cancelled order value excluded:{' '}
                <span className="font-medium text-[var(--rp-warning-text)]">
                  {formatGBP(kpis.cancelledValue, 0)}
                </span>
              </span>
            </span>
            <button
              type="button"
              onClick={() => onNavigate('insights')}
              className="inline-flex items-center gap-1 text-[var(--rp-accent)] font-medium hover:underline cursor-pointer whitespace-nowrap no-print"
            >
              AI Analysis
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        </section>
      </div>

      {/* Location Summary Table */}
      <section className="rp-card rounded-xl overflow-hidden print-avoid-break">
        <div className="px-5 py-4 border-b border-[var(--rp-border)] flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-[var(--rp-text-primary)]">Location Target Attainment</h3>
            <p className="text-xs text-[var(--rp-text-secondary)] mt-0.5">
              Targets aggregated strictly from the Targets worksheet at Month × Location grain. Click a store to filter.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('products')}
            className="inline-flex items-center gap-1 text-xs font-medium text-[var(--rp-accent)] hover:underline cursor-pointer whitespace-nowrap no-print"
          >
            Explore products &amp; stores
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-[var(--rp-border)] bg-[var(--rp-bg-raised)] text-xs font-medium text-[var(--rp-text-secondary)]">
                <th className="text-left px-5 py-2.5">Location</th>
                <th className="text-left px-4 py-2.5">Region</th>
                <th className="text-right px-4 py-2.5">Net Revenue</th>
                <th className="text-right px-4 py-2.5">Target</th>
                <th className="text-right px-4 py-2.5">Attainment</th>
                <th className="text-right px-4 py-2.5">Gap</th>
                <th className="text-right px-5 py-2.5">
                  <span className="inline-flex items-center justify-end gap-1">
                    <MetricInlineIcon metric="grossMarginPct" className="w-3 h-3" />
                    Gross Margin
                  </span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--rp-border)]">
              {locations.map((loc) => {
                const under = loc.revenueGap !== null && loc.revenueGap > 0;
                return (
                  <tr
                    key={loc.locationId}
                    onClick={() =>
                      onChangeFilters({
                        ...filters,
                        locationId: filters.locationId === loc.locationId ? 'all' : loc.locationId,
                      })
                    }
                    className="rp-row-hover cursor-pointer"
                  >
                    <td className="px-5 py-2.5 font-medium text-[var(--rp-text-primary)]">{loc.locationName}</td>
                    <td className="px-4 py-2.5 text-xs text-[var(--rp-text-secondary)]">{loc.region}</td>
                    <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums text-[var(--rp-text-primary)]">
                      {formatGBP(loc.netRevenue, 0)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums text-[var(--rp-text-secondary)]">
                      {loc.target !== null ? formatGBP(loc.target, 0) : '—'}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums text-[var(--rp-text-primary)]">
                      {loc.targetAchievementPct !== null ? formatPercent(loc.targetAchievementPct, 1) : '—'}
                    </td>
                    <td
                      className={`px-4 py-2.5 text-right font-mono text-xs tabular-nums whitespace-nowrap ${
                        loc.revenueGap === null
                          ? 'text-[var(--rp-text-secondary)]'
                          : under
                            ? 'text-[var(--rp-negative-text)]'
                            : 'text-[var(--rp-positive-text)]'
                      }`}
                    >
                      {loc.revenueGap === null ? (
                        '—'
                      ) : under ? (
                        <span className="inline-flex items-center justify-end gap-1">
                          <MetricInlineIcon metric="shortfall" className="w-3 h-3" />
                          <span>-{formatGBP(Math.abs(loc.revenueGap), 0)}</span>
                        </span>
                      ) : (
                        `+${formatGBP(Math.abs(loc.revenueGap), 0)}`
                      )}
                    </td>
                    <td className="px-5 py-2.5 text-right font-mono text-xs tabular-nums text-[var(--rp-champagne)]">
                      {formatPercent(loc.grossMarginPct, 1)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* September 2026 Validation Benchmark Panel */}
      <BenchmarkValidationPanel rows={september2026Benchmarks} available={september2026Available} />
    </div>
  );
}
