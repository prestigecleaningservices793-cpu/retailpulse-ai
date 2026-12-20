import { useState } from 'react';
import { Download, AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import type { AnalyticsSnapshot, RetailModel } from '@/src/types/retail';
import {
  downloadCsv,
  downloadJson,
  formatDateUK,
  formatGBP,
  formatInteger,
} from '@/src/lib/formatters';
import { BenchmarkValidationPanel } from '@/src/components/BenchmarkValidationPanel';
import { MetricIconBadge } from '@/src/components/MetricAccent';

interface DataQualityAuditViewProps {
  model: RetailModel;
  snapshot: AnalyticsSnapshot;
}

type AuditTab = 'pipeline' | 'duplicates' | 'returns' | 'dictionary' | 'startHere';

export function DataQualityAuditView({ model, snapshot }: DataQualityAuditViewProps) {
  const [tab, setTab] = useState<AuditTab>('pipeline');
  const { cleaningReport } = model;

  const exportDuplicatesCsv = () => {
    downloadCsv(
      'retailpulse-removed-duplicates.csv',
      ['Removed Row', 'Kept Row', 'Sale ID', 'Order ID', 'Sale Date', 'Product ID', 'Location ID', 'Customer ID', 'Qty', 'Net Amount (GBP)', 'Reason'],
      cleaningReport.removedDuplicates.map((d) => [
        d.rowNumber,
        d.keptRowNumber,
        d.saleId,
        d.orderId,
        d.saleDate,
        d.productId,
        d.locationId,
        d.customerId,
        d.quantity,
        d.netAmount.toFixed(2),
        d.reason,
      ]),
    );
  };

  const exportAuditJson = () => {
    downloadJson('retailpulse-data-quality-report.json', {
      cleaningReport,
      september2026Benchmarks: snapshot.september2026Benchmarks,
    });
  };

  return (
    <div className="space-y-6">
      {/* Cleaning Summary Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-6 rp-card rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-[var(--rp-border)]">
        <div className="p-4">
          <div className="text-xs text-[var(--rp-text-secondary)]">Raw Sales Rows</div>
          <div className="mt-1.5 font-mono text-xl font-semibold text-[var(--rp-text-primary)] tabular-nums">
            {formatInteger(cleaningReport.rawSalesCount)}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-[var(--rp-text-secondary)]">Duplicates Removed</div>
          <div className="mt-1.5 font-mono text-xl font-semibold text-[var(--rp-accent)] tabular-nums">
            {formatInteger(cleaningReport.duplicateRowsRemoved)}
          </div>
        </div>
        <div className="p-4">
          <div className="flex items-center gap-1.5 text-xs text-[var(--rp-text-secondary)]">
            <MetricIconBadge metric="cancelled" size="xs" />
            <span>Cancelled Preserved</span>
          </div>
          <div className="mt-1.5 font-mono text-xl font-semibold text-[var(--rp-warning-text)] tabular-nums">
            {formatInteger(cleaningReport.cancelledRowsPreserved)}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-[var(--rp-text-secondary)]">Missing Sources Fixed</div>
          <div className="mt-1.5 font-mono text-xl font-semibold text-[var(--rp-text-primary)] tabular-nums">
            {formatInteger(cleaningReport.missingSourcesFilled)}
          </div>
        </div>
        <div className="p-4">
          <div className="flex items-center gap-1.5 text-xs text-[var(--rp-text-secondary)]">
            <MetricIconBadge metric="returns" size="xs" />
            <span>Returns Allocated</span>
          </div>
          <div className="mt-1.5 font-mono text-xl font-semibold text-[var(--rp-negative-text)] tabular-nums">
            {formatInteger(cleaningReport.matchedReturnsCount)} / {formatInteger(cleaningReport.totalReturnsCount)}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-[var(--rp-text-secondary)]">Text Standardised</div>
          <div className="mt-1.5 font-mono text-xl font-semibold text-[var(--rp-text-primary)] tabular-nums">
            {formatInteger(cleaningReport.textStandardisedCount)}
          </div>
        </div>
      </section>

      {/* Sept 2026 Benchmarks */}
      <BenchmarkValidationPanel
        rows={snapshot.september2026Benchmarks}
        available={snapshot.september2026Available}
      />

      {/* Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex flex-wrap items-center gap-1 p-1 rp-raised rounded-xl no-print">
          {(
            [
              { id: 'pipeline', label: 'Cleaning Log & Schema' },
              { id: 'duplicates', label: `Duplicates (${cleaningReport.duplicateRowsRemoved})` },
              { id: 'returns', label: `Returns Audit (${cleaningReport.totalReturnsCount})` },
              { id: 'dictionary', label: `Dictionary (${model.dictionaryRows.length})` },
              { id: 'startHere', label: `Start Here (${model.startHereRows.length})` },
            ] as Array<{ id: AuditTab; label: string }>
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap cursor-pointer ${
                tab === item.id
                  ? 'bg-[var(--rp-accent-soft)] text-[var(--rp-accent)]'
                  : 'text-[var(--rp-text-secondary)] hover:text-[var(--rp-text-primary)]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={exportAuditJson}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rp-btn-secondary rounded-lg cursor-pointer no-print"
        >
          <Download className="w-3.5 h-3.5" />
          Export Audit JSON
        </button>
      </div>

      {tab === 'pipeline' && (
        <div className="space-y-6">
          {/* Issues */}
          {cleaningReport.issues.length > 0 && (
            <section className="rp-card rounded-xl p-5 space-y-3">
              <h3 className="text-base font-semibold text-[var(--rp-text-primary)]">Validation Warnings &amp; Checks</h3>
              {cleaningReport.issues.map((issue) => (
                <div
                  key={issue.id}
                  className="p-3.5 rounded-lg rp-raised flex items-start gap-3 text-sm"
                >
                  <AlertTriangle
                    className={`w-4 h-4 shrink-0 mt-0.5 ${
                      issue.severity === 'error'
                        ? 'text-[var(--rp-negative-text)]'
                        : 'text-[var(--rp-warning-text)]'
                    }`}
                  />
                  <div>
                    <div className="font-medium text-[var(--rp-text-primary)]">
                      {issue.dataset} · {issue.code}
                    </div>
                    <div className="text-xs text-[var(--rp-text-secondary)] mt-0.5">{issue.message}</div>
                    {issue.sampleRows.length > 0 && (
                      <div className="mt-1.5 font-mono text-[11px] text-[var(--rp-text-secondary)]">
                        Samples: {issue.sampleRows.join(' | ')}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </section>
          )}

          {/* Cleaning log steps */}
          <section className="rp-card rounded-xl p-5">
            <h3 className="text-base font-semibold text-[var(--rp-text-primary)] mb-4">Cleaning Pipeline Execution Log</h3>
            <div className="divide-y divide-[var(--rp-border)]">
              {cleaningReport.cleaningSteps.length === 0 ? (
                <div className="py-4 text-sm text-[var(--rp-text-secondary)]">
                  No automated modifications were required on the uploaded tables.
                </div>
              ) : (
                cleaningReport.cleaningSteps.map((step) => (
                  <div key={step.id} className="py-3.5 flex items-start justify-between gap-4">
                    <div className="flex items-start gap-3">
                      {step.severity === 'fixed' ? (
                        <CheckCircle2 className="w-4 h-4 text-[var(--rp-positive-text)] shrink-0 mt-0.5" />
                      ) : step.severity === 'warning' ? (
                        <AlertTriangle className="w-4 h-4 text-[var(--rp-warning-text)] shrink-0 mt-0.5" />
                      ) : (
                        <Info className="w-4 h-4 text-[var(--rp-text-secondary)] shrink-0 mt-0.5" />
                      )}
                      <div>
                        <div className="text-sm font-medium text-[var(--rp-text-primary)]">
                          {step.step} <span className="text-xs font-normal text-[var(--rp-text-secondary)]">· {step.dataset}</span>
                        </div>
                        <p className="text-xs text-[var(--rp-text-secondary)] mt-0.5">{step.summary}</p>
                        {step.examples.length > 0 && (
                          <div className="mt-1.5 font-mono text-[11px] text-[var(--rp-text-secondary)]">
                            {step.examples.join('  |  ')}
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="font-mono text-xs font-medium text-[var(--rp-text-primary)] tabular-nums whitespace-nowrap">
                      {formatInteger(step.affectedCount)} rows
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>

          {/* Sheet coverage table */}
          <section className="rp-card rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[var(--rp-border)]">
              <h3 className="text-base font-semibold text-[var(--rp-text-primary)]">Worksheet Validation Matrix</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="border-b border-[var(--rp-border)] bg-[var(--rp-bg-raised)] text-xs font-medium text-[var(--rp-text-secondary)]">
                    <th className="text-left px-5 py-2.5">Worksheet</th>
                    <th className="text-left px-4 py-2.5">Matched Tab</th>
                    <th className="text-right px-4 py-2.5">Raw Rows</th>
                    <th className="text-right px-4 py-2.5">Clean Rows</th>
                    <th className="text-left px-5 py-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--rp-border)]">
                  {cleaningReport.sheets.map((s) => (
                    <tr key={s.key} className="rp-row-hover">
                      <td className="px-5 py-2.5 font-medium text-[var(--rp-text-primary)]">{s.label}</td>
                      <td className="px-4 py-2.5 font-mono text-xs text-[var(--rp-text-secondary)]">{s.sheetName ?? '—'}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums text-[var(--rp-text-secondary)]">
                        {formatInteger(s.rawRowCount)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums text-[var(--rp-text-primary)]">
                        {formatInteger(s.cleanRowCount)}
                      </td>
                      <td className="px-5 py-2.5 text-xs">
                        {s.found ? (
                          <span className="text-[var(--rp-positive-text)] font-medium">Loaded</span>
                        ) : (
                          <span className="text-[var(--rp-warning-text)] font-medium">Missing</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {tab === 'duplicates' && (
        <section className="rp-card rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[var(--rp-border)] flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-[var(--rp-text-primary)]">
                Removed Duplicate Sales Rows ({cleaningReport.removedDuplicates.length})
              </h3>
              <p className="text-xs text-[var(--rp-text-secondary)] mt-0.5">
                First occurrence retained in the analytical model; duplicate rows logged here for verification.
              </p>
            </div>
            {cleaningReport.removedDuplicates.length > 0 && (
              <button
                type="button"
                onClick={exportDuplicatesCsv}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rp-btn-secondary rounded-lg cursor-pointer no-print"
              >
                <Download className="w-3.5 h-3.5" />
                Export CSV
              </button>
            )}
          </div>
          {cleaningReport.removedDuplicates.length === 0 ? (
            <div className="p-8 text-center text-sm text-[var(--rp-text-secondary)]">
              No duplicate sales rows were detected in this workbook.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[var(--rp-border)] bg-[var(--rp-bg-raised)] font-medium text-[var(--rp-text-secondary)]">
                    <th className="text-right px-4 py-2.5">Removed Row</th>
                    <th className="text-right px-3 py-2.5">Kept Row</th>
                    <th className="text-left px-3 py-2.5">Sale / Order ID</th>
                    <th className="text-left px-3 py-2.5">Sale Date</th>
                    <th className="text-left px-3 py-2.5">Product</th>
                    <th className="text-right px-3 py-2.5">Net £</th>
                    <th className="text-left px-4 py-2.5">Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--rp-border)]">
                  {cleaningReport.removedDuplicates.map((d, idx) => (
                    <tr key={`${d.rowNumber}-${idx}`} className="rp-row-hover">
                      <td className="px-4 py-2 text-right font-mono tabular-nums text-[var(--rp-negative-text)]">{d.rowNumber}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-[var(--rp-accent)]">{d.keptRowNumber}</td>
                      <td className="px-3 py-2 font-mono text-[var(--rp-text-primary)]">{d.saleId} / {d.orderId}</td>
                      <td className="px-3 py-2 font-mono tabular-nums text-[var(--rp-text-secondary)]">{formatDateUK(d.saleDate)}</td>
                      <td className="px-3 py-2 font-mono text-[var(--rp-text-secondary)]">{d.productId}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-[var(--rp-text-primary)]">{formatGBP(d.netAmount, 2)}</td>
                      <td className="px-4 py-2 text-[var(--rp-text-secondary)]">{d.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {tab === 'returns' && (
        <section className="rp-card rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[var(--rp-border)]">
            <h3 className="inline-flex items-center gap-2 text-base font-semibold text-[var(--rp-text-primary)]">
              <MetricIconBadge metric="returns" size="sm" />
              <span>Return Allocation &amp; Original Cost Reversal Audit</span>
            </h3>
            <p className="text-xs text-[var(--rp-text-secondary)] mt-0.5">
              Total refunded: {formatGBP(cleaningReport.totalRefundValue, 2)} · Total original transaction cost reversed:{' '}
              {formatGBP(cleaningReport.totalReversedCost, 2)}
            </p>
          </div>
          {model.returns.length === 0 ? (
            <div className="p-8 text-center text-sm text-[var(--rp-text-secondary)]">No return records found in this workbook.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[var(--rp-border)] bg-[var(--rp-bg-raised)] font-medium text-[var(--rp-text-secondary)]">
                    <th className="text-left px-4 py-2.5">Return ID</th>
                    <th className="text-left px-3 py-2.5">Order / Sale Ref</th>
                    <th className="text-left px-3 py-2.5">Allocated Sale Date</th>
                    <th className="text-left px-3 py-2.5">Match</th>
                    <th className="text-right px-3 py-2.5">Qty</th>
                    <th className="text-right px-3 py-2.5">Refund £</th>
                    <th className="text-right px-3 py-2.5">Orig. Unit Cost</th>
                    <th className="text-right px-4 py-2.5">Reversed Cost</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--rp-border)]">
                  {model.returns.slice(0, 100).map((r) => (
                    <tr key={r.returnId + r.rowNumber} className="rp-row-hover">
                      <td className="px-4 py-2 font-mono text-[var(--rp-text-primary)]">{r.returnId}</td>
                      <td className="px-3 py-2 font-mono text-[var(--rp-text-secondary)]">{r.orderId || r.saleId || '—'}</td>
                      <td className="px-3 py-2 font-mono tabular-nums text-[var(--rp-text-primary)]">{formatDateUK(r.allocatedSaleDate)}</td>
                      <td className={`px-3 py-2 ${r.matchMethod === 'unmatched' ? 'text-[var(--rp-warning-text)] font-medium' : 'text-[var(--rp-text-secondary)]'}`}>
                        {r.matchMethod}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-[var(--rp-text-primary)]">{r.returnedQty}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-[var(--rp-text-primary)]">{formatGBP(r.refundAmount, 2)}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-[var(--rp-text-secondary)]">{formatGBP(r.allocatedUnitCost, 2)}</td>
                      <td className="px-4 py-2 text-right font-mono tabular-nums font-medium text-[var(--rp-text-primary)]">{formatGBP(r.reversedCost, 2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {tab === 'dictionary' && (
        <section className="rp-card rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[var(--rp-border)]">
            <h3 className="text-base font-semibold text-[var(--rp-text-primary)]">Workbook Data Dictionary</h3>
          </div>
          {model.dictionaryRows.length === 0 ? (
            <div className="p-8 text-center text-sm text-[var(--rp-text-secondary)]">No Dictionary worksheet rows found.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[var(--rp-border)] bg-[var(--rp-bg-raised)] font-medium text-[var(--rp-text-secondary)]">
                    {model.dictionaryHeaders.map((h) => (
                      <th key={h} className="text-left px-4 py-2.5 whitespace-nowrap">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--rp-border)]">
                  {model.dictionaryRows.map((row) => (
                    <tr key={row.rowNumber} className="rp-row-hover">
                      {model.dictionaryHeaders.map((h) => (
                        <td key={h} className="px-4 py-2 text-[var(--rp-text-primary)] align-top">{row.values[h] || '—'}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {tab === 'startHere' && (
        <section className="rp-card rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[var(--rp-border)]">
            <h3 className="text-base font-semibold text-[var(--rp-text-primary)]">Workbook Start Here Brief</h3>
          </div>
          {model.startHereRows.length === 0 ? (
            <div className="p-8 text-center text-sm text-[var(--rp-text-secondary)]">No Start Here worksheet rows found.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[var(--rp-border)] bg-[var(--rp-bg-raised)] font-medium text-[var(--rp-text-secondary)]">
                    {model.startHereHeaders.map((h) => (
                      <th key={h} className="text-left px-4 py-2.5 whitespace-nowrap">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--rp-border)]">
                  {model.startHereRows.map((row) => (
                    <tr key={row.rowNumber} className="rp-row-hover">
                      {model.startHereHeaders.map((h) => (
                        <td key={h} className="px-4 py-2 text-[var(--rp-text-primary)] align-top">{row.values[h] || '—'}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
