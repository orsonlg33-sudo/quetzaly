import assert from 'node:assert/strict';
import { maskDetails } from '../scan-test/maskDetails';

const same = (s: string) => assert.equal(maskDetails(s), s);
const hides = (s: string, ...secrets: string[]) => {
  const out = maskDetails(s);
  for (const x of secrets) assert.ok(!out.includes(x), `"${x}" leaked in "${out}"`);
  return out;
};

// What the scanner needs must survive
for (const s of ['TOTAL Q 94.15', 'TOTAL $ 1,234.56', 'Fecha: 14/12/2026 18:42', '20-DIC-2026 09:15', 'Fecha 20-12-2026 09:15:33', '2026-12-20 10:00',
  'TARJETA $ 2750.00', 'TARJETA Q 1275.00', 'VISA 1275.00', 'EFECTIVO Q 100.00', '1 CHILAQUILES $ 145.00', 'SUPERMERCADO EL VOLCÁN', 'PROPINA SUG. 15% $ 41.25']) same(s);

hides('TARJETA ****1234', '1234');
assert.ok(hides('TARJETA ****1234 $ 275.00', '1234').includes('$ 275.00'));
hides('VISA TERMINACION 9876', '9876');
hides('XXXX XXXX XXXX 4417', '4417');
hides('4111 1111 1111 1111', '4111', '1111');
hides('NIT: 1234567-8', '1234567');
hides('N.I.T. 1234567K', '1234567');
hides('RFC: XAXX010101000', 'XAXX');
hides('GOLO850101AB1', 'GOLO');
hides('TEL 5555 1234 / 81-1234-5678', '5555', '5678');
hides('Cliente: Juan Pérez', 'Juan', 'Pérez');
hides('NOMBRE JUAN PEREZ', 'JUAN');
hides('Le atendió: María', 'María');
hides('CLIENTE:\nJUAN PEREZ\nTOTAL Q 5.00', 'JUAN');
assert.ok(maskDetails('CLIENTE:\nJUAN PEREZ\nTOTAL Q 5.00').includes('TOTAL Q 5.00'));
hides('juan@mail.com', 'juan');
hides('AUT: 1A2B3C4D-1111-2222-3333-444455556666', '1A2B3C4D', '4444');
hides('Folio 0001234567 20-12-2026', '0001234567');
assert.ok(maskDetails('Folio 0001234567 20-12-2026').includes('20-12-2026'));
console.log('All detail-hiding tests passed.');
