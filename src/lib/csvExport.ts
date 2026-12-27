/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Category, FinanceEntry } from '../types/finance';

const HEADERS = [
  'Date', 'Type', 'Category', 'Note', 'Amount', 'Currency',
  'Home amount', 'Home currency', 'Exchange rate', 'Rate status',
];

function cell(value: string): string {
  // Spreadsheets run text that starts with these as a formula, so quote it
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** All entries as CSV, newest first. A pending entry has no home amount yet, so it is left blank. */
export function entriesToCsv(entries: FinanceEntry[], categories: Category[], homeCurrency: string): string {
  const names = new Map(categories.map((c) => [c.id, c.name]));
  const rows = [...entries]
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)
    .map((e) => {
      const pending = e.rateStatus === 'pending';
      return [
        e.date,
        e.type,
        cell(names.get(e.categoryId) || 'General'),
        cell(e.note || ''),
        (e.amount / 100).toFixed(2),
        e.currency,
        pending ? '' : (e.homeAmount / 100).toFixed(2),
        homeCurrency,
        pending ? '' : String(e.rate),
        e.rateStatus,
      ].join(',');
    });
  return [HEADERS.join(','), ...rows].join('\r\n') + '\r\n';
}
