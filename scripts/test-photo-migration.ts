/** Receipt photos: upgrade from database version 3, then edit, back up, restore and delete. */
import 'fake-indexeddb/auto';
import assert from 'node:assert/strict';
import { getAllEntries, updateEntry, deleteEntry, addEntry, loadEntryPhoto, exportDatabase, importDatabase, isBetterRate, refreshPendingRates } from '../src/lib/db';
import { FinanceEntry } from '../src/types/finance';

const PHOTO = 'data:image/jpeg;base64,AAAA';
const make = (id: string, extra: Partial<FinanceEntry> = {}): FinanceEntry => ({
  id, type: 'expense', amount: 10000, currency: 'MXN', homeAmount: 10000, rate: 1, rateStatus: 'fetched',
  rateEditedManually: false, date: '2026-12-01', categoryId: 'c', createdAt: 1, updatedAt: 1, ...extra,
});

await new Promise<void>((resolve, reject) => {
  const req = indexedDB.open('kumo_finance_db', 3);
  req.onupgradeneeded = () => {
    for (const s of ['entries', 'categories', 'limits', 'recurring', 'recurring_occurrences']) req.result.createObjectStore(s, { keyPath: 'id' });
    req.result.createObjectStore('settings', { keyPath: 'key' });
  };
  req.onsuccess = () => {
    const tx = req.result.transaction('entries', 'readwrite');
    tx.objectStore('entries').put(make('with', { photoUrl: PHOTO, note: 'Lunch' }));
    tx.objectStore('entries').put(make('without'));
    tx.oncomplete = () => { req.result.close(); resolve(); };
  };
  req.onerror = () => reject(req.error);
});

const get = async (id: string) => (await getAllEntries()).find((e) => e.id === id)!;
assert.equal((await getAllEntries()).length, 2, 'every entry survives');
let e = await get('with');
assert.equal(e.photoUrl, undefined);
assert.equal(e.hasPhoto, true);
assert.equal(e.note, 'Lunch');
assert.equal((await loadEntryPhoto(e)).photoUrl, PHOTO, 'photo survives the upgrade');
assert.equal((await get('without')).hasPhoto, undefined);

await updateEntry({ ...e, amount: 5 });
e = await get('with');
assert.equal((await loadEntryPhoto(e)).photoUrl, PHOTO, 'editing an amount keeps the photo');

const full = (await exportDatabase(true)).backup;
const light = (await exportDatabase(false)).backup;
assert.equal(full.data.entries.find((x: FinanceEntry) => x.id === 'with').photoUrl, PHOTO);
assert.equal(full.schemaVersion, 3, 'backup format is unchanged');
assert.ok(!JSON.stringify(light).includes('hoto'), 'a backup without photos does not mention them');

const deleted = await loadEntryPhoto(e);
await deleteEntry('with');
await addEntry(deleted);
assert.equal((await loadEntryPhoto(await get('with'))).photoUrl, PHOTO, 'undoing a delete restores the photo');

await updateEntry({ ...(await get('with')), photoUrl: undefined, hasPhoto: false });
assert.equal((await loadEntryPhoto({ ...e, hasPhoto: true })).photoUrl, undefined, 'removing a photo deletes it');

for (const mode of ['replace', 'merge'] as const) {
  if (mode === 'merge') await deleteEntry('with');
  await importDatabase(JSON.parse(JSON.stringify(full)), mode);
  assert.equal((await loadEntryPhoto(await get('with'))).photoUrl, PHOTO, `${mode} import restores the photo`);
}

// Past entries keep their value when today's rate moves
const gtq = make('gtq', { currency: 'GTQ', rate: 2.3, homeAmount: 23000, rateStatus: 'estimated', rateSource: 'ExchangeRate-API', rateDate: '2026-12-03' });
await addEntry(gtq);
await refreshPendingRates('MXN', async () => ({ rate: 2.55, rateStatus: 'estimated', source: 'ExchangeRate-API', rateDate: '2026-12-20' }));
assert.equal((await get('gtq')).homeAmount, 23000);
assert.equal(isBetterRate(gtq, { rate: 2.4, rateStatus: 'fetched', rateDate: '2026-12-01' }), true, 'the real rate still wins');
assert.equal(isBetterRate({ ...gtq, rateStatus: 'pending', rate: 0 }, { rate: 2.4, rateStatus: 'estimated' }), true, 'pending entries still convert');
console.log('All photo-storage and rate tests passed.');
process.exit(0);
