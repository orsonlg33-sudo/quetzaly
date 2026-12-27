/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Category, FinanceEntry, TransactionType } from '../types/finance';

/** Lower-cases, drops accents and splits into words, so "Café Barista" matches "cafe". */
function words(text: string): string[] {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length >= 3);
}

/**
 * Suggests a category from how similar notes were filed before.
 * Each past entry votes by the share of the typed words it contains; ties go to
 * the most recent. Returns null when nothing matches at least half the words.
 */
export function suggestCategory(
  note: string,
  type: TransactionType,
  entries: FinanceEntry[],
  categories: Category[]
): Category | null {
  const typed = [...new Set(words(note))];
  if (typed.length === 0) return null;

  const available = new Map(categories.filter((c) => c.type === type && !c.isArchived).map((c) => [c.id, c]));
  const scores = new Map<string, { score: number; latest: string }>();

  for (const entry of entries) {
    if (entry.type !== type || !entry.note || entry.isSample || !available.has(entry.categoryId)) continue;
    const past = new Set(words(entry.note));
    const overlap = typed.filter((w) => past.has(w)).length / typed.length;
    if (overlap < 0.5) continue;
    const current = scores.get(entry.categoryId) || { score: 0, latest: '' };
    current.score += overlap;
    if (entry.date > current.latest) current.latest = entry.date;
    scores.set(entry.categoryId, current);
  }

  const best = [...scores.entries()].sort(
    ([, a], [, b]) => b.score - a.score || b.latest.localeCompare(a.latest)
  )[0];
  return best ? available.get(best[0]) || null : null;
}
