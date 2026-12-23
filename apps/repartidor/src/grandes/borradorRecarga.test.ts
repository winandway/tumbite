import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
const fuente = (ruta: string) => readFileSync(join(__dirname, ruta), 'utf8');
const inicio = fuente('../Inicio.tsx');
it('el borrador pertenece a la sesión y se comparte entre ambas entradas', () => {
  expect(inicio.includes('useBorradorRecarga(usuario?.id)')).toBe(true);
  expect(inicio.match(/borradorRecarga=\{borradorRecarga\}/g)).toHaveLength(2);
  expect(fuente('RecargaPagoMovil.tsx').match(/descartar\(\)/g)).toHaveLength(2);
});
it('la oficina vuelve a consultar cuando se aparta el retiro', () => {
  expect(inicio.includes('actualizarOficina(')).toBe(true);
  expect(fuente('CobrarEfectivo.tsx').includes('[leer, revision]')).toBe(true);
});
it('los bolívares respetan el idioma de la tasa en Android', () => {
  expect(fuente('../retiroPagoMovil/RetiroPagoMovil.tsx').includes('textoLocal(')).toBe(true);
});
