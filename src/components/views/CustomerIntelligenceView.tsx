import { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { Search, Download, X } from 'lucide-react';
import type { AnalyticsSnapshot, CustomerSummaryRow, RetailModel } from '@/src/types/retail';
import {
  downloadCsv,
  formatDateUK,
  formatGBP,
  formatInteger,
  formatPercent,
} from '@/src/lib/formatters';
import { useTheme } from '@/src/lib/theme';
import { MetricIconBadge, MetricInlineIcon } from '@/src/components/MetricAccent';

interface CustomerIntelligenceViewProps {
  model: RetailModel;
  snapshot: AnalyticsSnapshot;
}

export function CustomerIntelligenceView({ model, snapshot }: CustomerIntelligenceViewProps) {
  const { chartPalette } = useTheme();
  const [search, setSearch] = useState('');
  const [segmentFilter, setSegmentFilter] = useState<'all' | 'repeat' | 'oneTime'>('all');
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerSummaryRow | null>(null);

  const tooltipStyle = {
    backgroundColor: chartPalette.tooltipBg,
    border: `1px solid ${chartPalette.tooltipBorder}`,
    borderRadius: '8px',
    fontSize: '12px',
    color: chartPalette.tooltipText,
    boxShadow: 'var(--rp-shadow-float)',
  };

  const unknownRow = snapshot.acquisitionSources.find((a) => a.source === 'Unknown');
  const unknownSharePct =
    unknownRow && snapshot.kpis.activeCustomers > 0
      ? (unknownRow.customers / snapshot.kpis.activeCustomers) * 100
      : 0;

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return snapshot.customers.filter((c) => {
      if (segmentFilter === 'repeat' && !c.isRepeat) return false;
      if (segmentFilter === 'oneTime' && (c.isRepeat || c.completedOrders === 0)) return false;
      if (!q) return true;
      return (
        c.customerName.toLowerCase().includes(q) ||
        c.customerId.toLowerCase().includes(q) ||
        c.acquisitionSource.toLowerCase().includes(q) ||
        c.city.toLowerCase().includes(q)
      );
    });
  }, [snapshot.customers, search, segmentFilter]);

  const customerOrders = useMemo(() => {
    if (!selectedCustomer) return [];
    return model.sales
      .filter((s) => s.customerId === selectedCustomer.customerId)
      .sort((a, b) => b.saleDate.localeCompare(a.saleDate));
  }, [selectedCustomer, model.sales]);

  const exportCustomersCsv = () => {
    downloadCsv(
      `retailpulse-customers-${snapshot.filters.month}.csv`,
      [
        'Customer ID',
        'Name',
        'Acquisition Source',
        'Segment',
        'City',
        'Completed Orders',
        'Cancelled Orders',
        'Net Revenue (GBP)',
        'AOV (GBP)',
        'Returned Revenue (GBP)',
        'Type',
      ],
      filteredCustomers.map((c) => [
        c.customerId,
        c.customerName,
        c.acquisitionSource,
        c.segment,
        c.city,
        c.completedOrders,
        c.cancelledOrders,
        c.netRevenue.toFixed(2),
        c.aov.toFixed(2),
        c.returnedRevenue.toFixed(2),
        c.isRepeat ? 'Repeat' : 'One-Time',
      ]),
    );
  };

  return (
    <div className="space-y-6">
      {/* KPI strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 rp-card rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-[var(--rp-border)]">
        <div className="p-5">
          <div className="text-xs font-medium text-[var(--rp-text-secondary)]">Active Customers</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-[var(--rp-text-primary)] tabular-nums">
            {formatInteger(snapshot.kpis.activeCustomers)}
          </div>
          <div className="mt-1.5 text-xs text-[var(--rp-text-secondary)]">With completed orders in period</div>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-[var(--rp-text-secondary)]">Repeat Customer Rate</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-[var(--rp-champagne)] tabular-nums">
            {formatPercent(snapshot.kpis.repeatCustomerRatePct, 2)}
          </div>
          <div className="mt-1.5 text-xs text-[var(--rp-text-secondary)] tabular-nums">
            {formatInteger(snapshot.kpis.repeatCustomers)} customers with 2+ orders
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-[var(--rp-text-secondary)]">Single-Order Customers</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-[var(--rp-text-primary)] tabular-nums">
            {formatInteger(snapshot.kpis.newCustomers)}
          </div>
          <div className="mt-1.5 text-xs text-[var(--rp-text-secondary)]">1 completed order in selected scope</div>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-[var(--rp-text-secondary)]">Unknown Source Share</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-[var(--rp-text-primary)] tabular-nums">
            {formatPercent(unknownSharePct, 1)}
          </div>
          <div className="mt-1.5 text-xs text-[var(--rp-text-secondary)] tabular-nums">
            {formatInteger(unknownRow?.customers ?? 0)} attributed as Unknown
          </div>
        </div>
      </section>

      {/* New vs Repeat + Acquisition Source */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        <section className="xl:col-span-7 rp-card rounded-xl p-5">
          <h2 className="text-base font-semibold text-[var(--rp-text-primary)] mb-1">
            New vs Repeat Purchasers by Month
          </h2>
          <p className="text-xs text-[var(--rp-text-secondary)] mb-4">
            Classified as New in a customer&apos;s first completed purchase month across the workbook; Repeat thereafter.
          </p>
          <div className="h-[280px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={snapshot.newVsRepeatByMonth} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={chartPalette.grid} vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 12, fill: chartPalette.axis }} axisLine={{ stroke: chartPalette.axisLine }} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: chartPalette.axis }} axisLine={false} tickLine={false} width={44} />
                <Tooltip
                  contentStyle={tooltipStyle}
                  itemStyle={{ color: chartPalette.tooltipText }}
                  labelStyle={{ color: chartPalette.tooltipMuted, marginBottom: '4px' }}
                  cursor={{ fill: chartPalette.primary, fillOpacity: 0.08 }}
                />
                <Legend wrapperStyle={{ fontSize: '12px', color: chartPalette.axis }} />
                <Bar dataKey="newCustomers" name="New Customers" stackId="a" fill={chartPalette.secondary} maxBarSize={42} />
                <Bar dataKey="repeatCustomers" name="Repeat Customers" stackId="a" fill={chartPalette.primary} radius={[4, 4, 0, 0]} maxBarSize={42} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="xl:col-span-5 rp-card rounded-xl p-5">
          <h2 className="text-base font-semibold text-[var(--rp-text-primary)] mb-1">Acquisition Sources</h2>
          <p className="text-xs text-[var(--rp-text-secondary)] mb-4">
            Missing sources are explicitly standardised as Unknown.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b border-[var(--rp-border)] text-xs font-medium text-[var(--rp-text-secondary)]">
                  <th className="text-left pb-2.5">Source</th>
                  <th className="text-right pb-2.5">Cust.</th>
                  <th className="text-right pb-2.5">Repeat %</th>
                  <th className="text-right pb-2.5">Revenue</th>
                  <th className="text-right pb-2.5">
                    <span className="inline-flex items-center justify-end gap-1">
                      <MetricInlineIcon metric="aov" className="w-3 h-3" />
                      AOV
                    </span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--rp-border)]">
                {snapshot.acquisitionSources.map((s) => (
                  <tr key={s.source} className="rp-row-hover">
                    <td className="py-2.5 font-medium text-[var(--rp-text-primary)]">{s.source}</td>
                    <td className="py-2.5 text-right font-mono text-xs tabular-nums text-[var(--rp-text-secondary)]">
                      {formatInteger(s.customers)}
                    </td>
                    <td className="py-2.5 text-right font-mono text-xs tabular-nums text-[var(--rp-text-secondary)]">
                      {formatPercent(s.repeatRatePct, 1)}
                    </td>
                    <td className="py-2.5 text-right font-mono text-xs tabular-nums font-medium text-[var(--rp-text-primary)]">
                      {formatGBP(s.netRevenue, 0)}
                    </td>
                    <td className="py-2.5 text-right font-mono text-xs tabular-nums text-[var(--rp-accent)]">
                      {formatGBP(s.aov, 0)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Order Frequency & Order Value Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rp-card rounded-xl p-5">
          <h3 className="text-base font-semibold text-[var(--rp-text-primary)] mb-3">Purchase Frequency Distribution</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b border-[var(--rp-border)] text-xs font-medium text-[var(--rp-text-secondary)]">
                  <th className="text-left pb-2">Frequency Band</th>
                  <th className="text-right pb-2">Customers</th>
                  <th className="text-right pb-2">% Customers</th>
                  <th className="text-right pb-2">Net Revenue</th>
                  <th className="text-right pb-2">% Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--rp-border)]">
                {snapshot.frequencyBands.map((f) => (
                  <tr key={f.band} className="rp-row-hover">
                    <td className="py-2.5 font-medium text-[var(--rp-text-primary)]">{f.band}</td>
                    <td className="py-2.5 text-right font-mono text-xs tabular-nums text-[var(--rp-text-primary)]">{formatInteger(f.customers)}</td>
                    <td className="py-2.5 text-right font-mono text-xs tabular-nums text-[var(--rp-text-secondary)]">{formatPercent(f.shareCustomersPct, 1)}</td>
                    <td className="py-2.5 text-right font-mono text-xs tabular-nums text-[var(--rp-text-primary)]">{formatGBP(f.netRevenue, 0)}</td>
                    <td className="py-2.5 text-right font-mono text-xs tabular-nums text-[var(--rp-text-secondary)]">{formatPercent(f.shareRevenuePct, 1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="rp-card rounded-xl p-5">
          <h3 className="text-base font-semibold text-[var(--rp-text-primary)] mb-3">Order Value Distribution</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b border-[var(--rp-border)] text-xs font-medium text-[var(--rp-text-secondary)]">
                  <th className="text-left pb-2">Order Value Band</th>
                  <th className="text-right pb-2">Orders</th>
                  <th className="text-right pb-2">% Orders</th>
                  <th className="text-right pb-2">Net Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--rp-border)]">
                {snapshot.orderValueBands.map((o) => (
                  <tr key={o.band} className="rp-row-hover">
                    <td className="py-2.5 font-medium text-[var(--rp-text-primary)]">{o.band}</td>
                    <td className="py-2.5 text-right font-mono text-xs tabular-nums text-[var(--rp-text-primary)]">{formatInteger(o.orders)}</td>
                    <td className="py-2.5 text-right font-mono text-xs tabular-nums text-[var(--rp-text-secondary)]">{formatPercent(o.shareOrdersPct, 1)}</td>
                    <td className="py-2.5 text-right font-mono text-xs tabular-nums text-[var(--rp-text-primary)]">{formatGBP(o.netRevenue, 0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Customer Directory */}
      <section className="rp-card rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[var(--rp-border)] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-[var(--rp-text-primary)]">Customer Directory</h3>
            <p className="text-xs text-[var(--rp-text-secondary)] mt-0.5">
              Click any customer to review order history, cancellations, and return records.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 no-print">
            <div className="inline-flex items-center gap-1 p-0.5 rp-raised rounded-lg">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'repeat', label: 'Repeat' },
                  { id: 'oneTime', label: 'One-time' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSegmentFilter(item.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer ${
                    segmentFilter === item.id
                      ? 'bg-[var(--rp-accent-soft)] text-[var(--rp-accent)]'
                      : 'text-[var(--rp-text-secondary)] hover:text-[var(--rp-text-primary)]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[var(--rp-text-secondary)] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search customer or source"
                className="pl-8 pr-3 py-1.5 text-xs rp-input rounded-lg w-52"
              />
            </div>
            <button
              type="button"
              onClick={exportCustomersCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rp-btn-secondary rounded-lg cursor-pointer"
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
                <th className="text-left px-5 py-2.5">Customer</th>
                <th className="text-left px-3 py-2.5">Source</th>
                <th className="text-left px-3 py-2.5">City</th>
                <th className="text-right px-3 py-2.5">Orders</th>
                <th className="text-right px-3 py-2.5">Net Revenue</th>
                <th className="text-right px-3 py-2.5">
                  <span className="inline-flex items-center justify-end gap-1">
                    <MetricInlineIcon metric="aov" className="w-3 h-3" />
                    AOV
                  </span>
                </th>
                <th className="text-right px-5 py-2.5">Last Order</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--rp-border)]">
              {filteredCustomers.slice(0, 80).map((c) => (
                <tr
                  key={c.customerId}
                  onClick={() => setSelectedCustomer(c)}
                  className="rp-row-hover cursor-pointer"
                >
                  <td className="px-5 py-2.5">
                    <div className="font-medium text-[var(--rp-text-primary)]">{c.customerName}</div>
                    <div className="text-xs font-mono text-[var(--rp-text-secondary)]">
                      {c.customerId} · {c.isRepeat ? 'Repeat' : 'One-time'}
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-xs text-[var(--rp-text-secondary)]">{c.acquisitionSource}</td>
                  <td className="px-3 py-2.5 text-xs text-[var(--rp-text-secondary)]">{c.city}</td>
                  <td className="px-3 py-2.5 text-right font-mono text-xs tabular-nums text-[var(--rp-text-primary)]">{c.completedOrders}</td>
                  <td className="px-3 py-2.5 text-right font-mono text-xs font-medium tabular-nums text-[var(--rp-text-primary)]">{formatGBP(c.netRevenue, 2)}</td>
                  <td className="px-3 py-2.5 text-right font-mono text-xs tabular-nums text-[var(--rp-accent)]">{formatGBP(c.aov, 2)}</td>
                  <td className="px-5 py-2.5 text-right font-mono text-xs tabular-nums text-[var(--rp-text-secondary)]">
                    {formatDateUK(c.lastOrderDate)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {filteredCustomers.length > 80 && (
          <div className="px-5 py-3 border-t border-[var(--rp-border)] text-xs text-[var(--rp-text-secondary)]">
            Showing top 80 of {filteredCustomers.length} customers. Export CSV for the full directory.
          </div>
        )}
      </section>

      {/* Customer Detail Drawer */}
      {selectedCustomer && (
        <div className="fixed inset-0 z-50 flex justify-end no-print">
          <div className="fixed inset-0 bg-[var(--rp-backdrop)]" onClick={() => setSelectedCustomer(null)} />
          <div className="relative z-10 w-full max-w-xl bg-[var(--rp-bg-card)] h-full border-l border-[var(--rp-border)] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-[var(--rp-border)] flex items-start justify-between gap-4">
              <div>
                <div className="text-xs font-mono text-[var(--rp-text-secondary)]">
                  {selectedCustomer.customerId} · {selectedCustomer.acquisitionSource}
                </div>
                <h3 className="text-lg font-semibold text-[var(--rp-text-primary)] mt-0.5">
                  {selectedCustomer.customerName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCustomer(null)}
                className="p-1.5 text-[var(--rp-text-secondary)] hover:text-[var(--rp-text-primary)] hover:bg-[var(--rp-bg-raised)] rounded-lg cursor-pointer"
                aria-label="Close customer detail drawer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto flex-1 space-y-5">
              <div className="grid grid-cols-3 gap-3">
                <div className="p-3 rp-raised rounded-lg">
                  <div className="text-xs text-[var(--rp-text-secondary)]">Net Revenue</div>
                  <div className="font-mono text-sm font-semibold tabular-nums mt-0.5 text-[var(--rp-text-primary)]">{formatGBP(selectedCustomer.netRevenue, 2)}</div>
                </div>
                <div className="p-3 rp-raised rounded-lg">
                  <div className="text-xs text-[var(--rp-text-secondary)]">Completed</div>
                  <div className="font-mono text-sm font-semibold tabular-nums mt-0.5 text-[var(--rp-accent)]">{selectedCustomer.completedOrders} orders</div>
                </div>
                <div className="p-3 rp-raised rounded-lg">
                  <div className="flex items-center gap-1.5 text-xs text-[var(--rp-text-secondary)]">
                    <MetricIconBadge metric="cancelled" size="xs" />
                    <span>Cancelled</span>
                  </div>
                  <div className={`font-mono text-sm font-semibold tabular-nums mt-1 ${selectedCustomer.cancelledOrders > 0 ? 'text-[var(--rp-warning-text)]' : 'text-[var(--rp-text-primary)]'}`}>{selectedCustomer.cancelledOrders} orders</div>
                </div>
              </div>

              <div>
                <h4 className="text-sm font-semibold text-[var(--rp-text-primary)] mb-2.5">
                  Full Transaction History ({customerOrders.length} lines)
                </h4>
                <div className="border border-[var(--rp-border)] rounded-lg overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="bg-[var(--rp-bg-raised)] border-b border-[var(--rp-border)] text-[var(--rp-text-secondary)]">
                        <th className="text-left px-3 py-2">Date</th>
                        <th className="text-left px-3 py-2">Product</th>
                        <th className="text-left px-3 py-2">Status</th>
                        <th className="text-right px-3 py-2">Net £</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--rp-border)]">
                      {customerOrders.map((s) => (
                        <tr key={s.saleId} className="rp-row-hover">
                          <td className="px-3 py-2 font-mono tabular-nums whitespace-nowrap text-[var(--rp-text-primary)]">{formatDateUK(s.saleDate)}</td>
                          <td className="px-3 py-2 truncate max-w-[180px] text-[var(--rp-text-secondary)]">{s.productName}</td>
                          <td className={`px-3 py-2 whitespace-nowrap ${s.isCancelled ? 'text-[var(--rp-negative-text)]' : 'text-[var(--rp-text-secondary)]'}`}>
                            {s.status}
                          </td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums text-[var(--rp-text-primary)]">
                            {s.isCancelled ? `${formatGBP(s.netBeforeReturns, 2)} (excl.)` : formatGBP(s.netRevenue, 2)}
                          </td>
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
