import React, { useState } from 'react';
import { Button, Card } from '../ui';
import { chartSummary, formatMonth, lastMonths } from '../../lib/home.mjs';

// Height of the tallest bar (pixels, not a percentage: the column has no fixed height).
const BAR_MAX_PX = 96;

/**
 * Interventions of the last 6 months. Every bar shows its number (colour never carries the value),
 * a screen reader gets one sentence, and « Afficher en tableau » swaps the bars for a real table.
 */
export default function InterventionsChart({ today, rows }) {
  const [table, setTable] = useState(false);
  const months = lastMonths(today, rows);
  const max = Math.max(...months.map((m) => m.count), 1);
  const summary = chartSummary(months);
  const empty = months.every((m) => m.count === 0);

  return (
    <Card
      title="Interventions (6 derniers mois)"
      actions={!empty && (
        <Button size="sm" variant="ghost" aria-pressed={table} onClick={() => setTable((v) => !v)}>
          {table ? 'Afficher le graphique' : 'Afficher en tableau'}
        </Button>
      )}
    >
      {empty ? (
        <p className="py-6 text-center text-sm text-fg-muted">Aucune intervention enregistrée pour le moment. Les entrées de journal de type « intervention » apparaîtront ici.</p>
      ) : table ? (
        <table className="w-full text-sm">
          <caption className="sr-only">{summary}</caption>
          <thead>
            <tr className="text-left text-fg-muted border-b border-line">
              <th scope="col" className="py-2 font-medium">Mois</th>
              <th scope="col" className="py-2 font-medium text-right">Interventions</th>
            </tr>
          </thead>
          <tbody>
            {months.map((m) => (
              <tr key={m.month} className="border-b border-line last:border-0">
                <th scope="row" className="py-2 text-left font-normal capitalize">{formatMonth(m.month, { withYear: true })}</th>
                <td className="py-2 text-right tabular-nums">{m.count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <figure>
          <p className="sr-only">{summary}</p>
          <div aria-hidden="true" className="flex items-end gap-2 h-36 border-b border-line-strong">
            {months.map((m) => (
              <div key={m.month} className="flex-1 flex flex-col items-center justify-end gap-1">
                <span className="text-meta font-semibold text-fg tabular-nums">{m.count}</span>
                <div
                  className="w-full rounded-t bg-primary"
                  style={{ height: m.count > 0 ? `${Math.max(4, Math.round((m.count / max) * BAR_MAX_PX))}px` : '2px', opacity: m.count > 0 ? 1 : 0.35 }}
                />
              </div>
            ))}
          </div>
          <div aria-hidden="true" className="flex gap-2 pt-1">
            {months.map((m) => <span key={m.month} className="flex-1 text-center text-meta text-fg-muted">{formatMonth(m.month)}</span>)}
          </div>
        </figure>
      )}
    </Card>
  );
}
