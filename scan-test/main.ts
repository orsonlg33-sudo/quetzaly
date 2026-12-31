import { maskDetails } from './maskDetails';
import type { WorkerReply, WorkerRequest } from './worker';

interface Receipt { text: string; total: string; ms: number }
interface Saved {
  loadMs: number | null;
  /** Milliseconds for each scan in the ten-scan test */
  test: number[];
  testTotalsRight: number;
  errors: string[];
  crashes: string[];
  receipts: Receipt[];
  /** What was running. Still set on the next visit only if the page was killed. */
  running: string | null;
}

const KEY = 'quetzaly-scan-test';
const SCANS = 10;
const MAX_SIDE = 1900;
const empty = (): Saved => ({ loadMs: null, test: [], testTotalsRight: 0, errors: [], crashes: [], receipts: [], running: null });

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const stressButton = $<HTMLButtonElement>('stress');
const photoInput = $<HTMLInputElement>('photos');
const photoButton = document.querySelector<HTMLElement>('label.button')!;
const copyButton = $<HTMLButtonElement>('copy');

let saved = empty();
try {
  saved = { ...empty(), ...JSON.parse(localStorage.getItem(KEY) || '{}') };
} catch {
  // Start fresh if storage is unavailable or damaged
}

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(saved));
  } catch {
    // The test still works without it, but cannot notice a crash
  }
}

function setRunning(what: string | null) {
  saved.running = what;
  save();
}

/* ---------- reading ---------- */

let worker: Worker | null = null;
let nextId = 0;

function ask(request: { kind: 'load' } | { kind: 'read'; image: ArrayBuffer }): Promise<{ ms: number; text: string }> {
  worker ??= new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  const target = worker;
  const id = nextId++;
  return new Promise((resolve, reject) => {
    const done = () => {
      target.removeEventListener('message', onMessage);
      target.removeEventListener('error', onError);
    };
    const onMessage = (event: MessageEvent<WorkerReply>) => {
      if (event.data.id !== id) return;
      done();
      if (event.data.ok) resolve(event.data);
      else reject(new Error(event.data.error));
    };
    const onError = (event: ErrorEvent) => {
      done();
      worker = null; // the next attempt starts a new one
      reject(new Error(event.message || 'The reader stopped'));
    };
    target.addEventListener('message', onMessage);
    target.addEventListener('error', onError);
    const message: WorkerRequest = { id, ...request };
    target.postMessage(message, request.kind === 'read' ? [request.image] : []);
  });
}

/** Phone photos are far larger than the reader needs, and memory is the thing under test. */
async function shrink(blob: Blob): Promise<ArrayBuffer> {
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
    const out = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
    canvas.width = canvas.height = 0; // Safari holds canvas memory until it is resized
    if (!out) throw new Error('Could not open this photo');
    return await out.arrayBuffer();
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function prepareReader(show: (text: string) => void) {
  show('Downloading and starting the reader…');
  setRunning('starting the reader');
  const { ms } = await ask({ kind: 'load' });
  saved.loadMs ??= ms;
  save();
}

function setBusy(busy: boolean) {
  stressButton.disabled = busy;
  photoInput.disabled = busy;
  photoButton.classList.toggle('disabled', busy);
  copyButton.disabled = busy || !hasResults();
}

function recordError(err: unknown): string {
  const message = err instanceof Error ? err.message : String(err);
  saved.errors.push(`${saved.running ?? 'unknown step'}: ${message}`);
  return message;
}

const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

/* ---------- 1. ten-scan test ---------- */

stressButton.addEventListener('click', async () => {
  const status = $('status');
  const bar = $<HTMLProgressElement>('bar');
  $('progress').hidden = false;
  bar.value = 0;
  saved.test = [];
  saved.testTotalsRight = 0;
  setBusy(true);
  try {
    await prepareReader((t) => (status.textContent = t));
    const response = await fetch('/scan-test/sample.jpg');
    if (!response.ok) throw new Error('Could not download the sample receipt');
    const sample = await response.blob();
    for (let i = 1; i <= SCANS; i++) {
      status.textContent = `Reading ${i} of ${SCANS}…`;
      setRunning(`test scan ${i} of ${SCANS}`);
      const { ms, text } = await ask({ kind: 'read', image: await shrink(sample) });
      saved.test.push(ms);
      if (/^TOTAL\b.*94[.,]15/m.test(text)) saved.testTotalsRight++;
      bar.value = i;
      save();
    }
    status.textContent = `Finished. All ${SCANS} scans completed, the slowest in ${seconds(Math.max(...saved.test))}.`;
  } catch (err) {
    status.textContent = `The test stopped: ${recordError(err)}. Copy the results below and send them.`;
  }
  setRunning(null);
  setBusy(false);
  renderSummary();
});

/* ---------- 2. own receipts ---------- */

photoInput.addEventListener('change', async () => {
  const files = [...(photoInput.files || [])];
  photoInput.value = '';
  if (files.length === 0) return;
  const status = $('photo-status');
  setBusy(true);
  let failed = 0;
  for (const [i, file] of files.entries()) {
    try {
      await prepareReader((t) => (status.textContent = t));
      status.textContent = `Reading photo ${i + 1} of ${files.length}…`;
      setRunning(`photo ${i + 1} of ${files.length}`);
      const { ms, text } = await ask({ kind: 'read', image: await shrink(file) });
      if (!text.trim()) throw new Error('No text found');
      saved.receipts.push({ text: maskDetails(text), total: '', ms });
      save();
      renderReceipts();
    } catch (err) {
      failed++;
      recordError(err);
    }
  }
  setRunning(null);
  status.textContent = failed
    ? `${failed} of ${files.length} could not be read. The reason is included in the results.`
    : 'Done. Check the text and type the correct total for each receipt.';
  setBusy(false);
  renderSummary();
});

function renderReceipts() {
  const list = $('receipts');
  list.replaceChildren(
    ...saved.receipts.map((receipt, i) => {
      const box = document.createElement('div');
      box.className = 'receipt';
      const title = document.createElement('h3');
      title.textContent = `Receipt ${i + 1}, read in ${seconds(receipt.ms)}`;

      const textLabel = document.createElement('label');
      textLabel.className = 'field';
      textLabel.textContent = 'What it read';
      const area = document.createElement('textarea');
      area.rows = 9;
      area.value = receipt.text;
      area.spellcheck = false;
      area.addEventListener('input', () => { receipt.text = area.value; save(); });
      textLabel.append(area);

      const totalLabel = document.createElement('label');
      totalLabel.className = 'field';
      totalLabel.textContent = 'Correct total, with currency';
      const total = document.createElement('input');
      total.type = 'text';
      total.placeholder = 'e.g. Q 94.15';
      total.value = receipt.total;
      total.addEventListener('input', () => { receipt.total = total.value; save(); renderSummary(); });
      totalLabel.append(total);

      const remove = document.createElement('button');
      remove.className = 'quiet';
      remove.textContent = `Remove receipt ${i + 1}`;
      remove.addEventListener('click', () => {
        saved.receipts.splice(i, 1);
        save();
        renderReceipts();
        renderSummary();
      });
      box.append(title, textLabel, totalLabel, remove);
      return box;
    })
  );
}

/* ---------- 3. results ---------- */

function hasResults() {
  return saved.test.length + saved.receipts.length + saved.errors.length + saved.crashes.length > 0;
}

function renderSummary() {
  const parts: string[] = [];
  if (saved.test.length) parts.push(`${saved.test.length} of ${SCANS} test scans finished.`);
  if (saved.receipts.length) {
    const missing = saved.receipts.filter((r) => !r.total.trim()).length;
    parts.push(`${saved.receipts.length} of your receipts read${missing ? `, ${missing} without a correct total` : ''}.`);
  }
  if (saved.crashes.length) parts.push(`Page restarts: ${saved.crashes.length}.`);
  $('summary').textContent = parts.join(' ') || 'No scans yet.';
  copyButton.disabled = !hasResults();

  const crash = $('crash');
  crash.hidden = saved.crashes.length === 0;
  crash.textContent = saved.crashes.length
    ? `The phone closed this page during: ${saved.crashes.at(-1)}. That is a useful result. Please copy the results at the bottom and send them.`
    : '';
}

function report(): string {
  const lines = [
    'QUETZALY SCANNER TEST',
    `Phone: ${navigator.userAgent}`,
    `Screen: ${screen.width}x${screen.height} @${devicePixelRatio}`,
    `Start-up: ${saved.loadMs === null ? 'not reached' : seconds(saved.loadMs)}`,
    `Ten-scan test: ${saved.test.length}/${SCANS} finished, ${saved.testTotalsRight} totals right`,
    `Times: ${saved.test.map(seconds).join(', ') || 'none'}`,
    `Page killed: ${saved.crashes.join('; ') || 'never'}`,
    `Errors: ${saved.errors.join('; ') || 'none'}`,
  ];
  saved.receipts.forEach((r, i) => {
    lines.push('', `--- Receipt ${i + 1} | correct total: ${r.total.trim() || 'not given'} | ${seconds(r.ms)}`, r.text);
  });
  return lines.join('\n');
}

copyButton.addEventListener('click', async () => {
  const text = report();
  try {
    await navigator.clipboard.writeText(text);
    copyButton.textContent = 'Copied. Paste it in the chat';
    setTimeout(() => (copyButton.textContent = 'Copy results'), 4000);
  } catch {
    const box = $<HTMLTextAreaElement>('fallback');
    box.value = text;
    box.hidden = false;
    box.select();
  }
});

$('reset').addEventListener('click', () => {
  saved = empty();
  save();
  $('progress').hidden = true;
  $('photo-status').textContent = '';
  $('fallback').hidden = true;
  renderReceipts();
  renderSummary();
});

/* ---------- start ---------- */

// Leaving normally fires pagehide; being killed for using too much memory does not
window.addEventListener('pagehide', () => setRunning(null));
if (saved.running) {
  saved.crashes.push(saved.running);
  setRunning(null);
}
renderReceipts();
renderSummary();
