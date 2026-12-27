import assert from 'node:assert/strict';
import { suggestCategory } from '../src/lib/categorySuggestion';
import { entriesToCsv } from '../src/lib/csvExport';
import { Category, FinanceEntry } from '../src/types/finance';

const cats: Category[] = [
  { id: 'food', name: 'Food, drink', emoji: 'F', color: '', type: 'expense' },
  { id: 'fun', name: 'Fun', emoji: 'U', color: '', type: 'expense' },
  { id: 'old', name: 'Old', emoji: 'O', color: '', type: 'expense', isArchived: true },
];
const make = (note: string, categoryId: string, date = '2026-12-01', extra: Partial<FinanceEntry> = {}): FinanceEntry => ({
  id: note, type: 'expense', amount: 12345, currency: 'GTQ', homeAmount: 28394, rate: 2.3, rateStatus: 'fetched',
  rateEditedManually: false, date, categoryId, note, createdAt: 1, updatedAt: 1, ...extra,
});
const past = [make('Café Barista', 'food'), make('Barista with Ana', 'food'), make('Cinema', 'fun'), make('Gym', 'old')];

assert.equal(suggestCategory('cafe', 'expense', past, cats)?.id, 'food', 'accents are ignored');
assert.equal(suggestCategory('CINEMA', 'expense', past, cats)?.id, 'fun');
assert.equal(suggestCategory('gym', 'expense', past, cats), null, 'archived categories are not suggested');
assert.equal(suggestCategory('cinema', 'income', past, cats), null);
assert.equal(suggestCategory('petrol', 'expense', past, cats), null);
assert.equal(suggestCategory('', 'expense', past, cats), null);

const csv = entriesToCsv([make('=1+1', 'food'), make('say "hi", ok', 'fun', '2026-12-02'), make('x', 'fun', '2026-11-01', { rateStatus: 'pending' })], cats, 'MXN');
const lines = csv.trim().split('\r\n');
assert.equal(lines[1], '2026-12-02,expense,Fun,"say ""hi"", ok",123.45,GTQ,283.94,MXN,2.3,fetched');
assert.ok(lines[2].includes(`"Food, drink",'=1+1,`), 'formulas are neutralised');
assert.equal(lines[3], '2026-11-01,expense,Fun,x,123.45,GTQ,,MXN,,pending');
console.log('All suggestion and CSV tests passed.');
