import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { crearTarjetaBurbuja, textosBurbuja } from './logica';

/** C-BURBUJA-DRIVER (31 dic 2026; todos los países · Driver Android): la tarjeta del permiso. */
function celular() {
  const guardado = new Map<string, string>();
  return {
    leer: (k: string) => guardado.get(k) ?? null,
    guardar: (k: string, v: string) => void guardado.set(k, v),
  };
}

describe('C-BURBUJA-DRIVER · la tarjeta del permiso no estorba', () => {
  it('solo a quien está en el grupo de la burbuja y le falta el permiso', async () => {
    for (const estado of [null, 'control', 'visible', 'oculta'] as const)
      expect(await crearTarjetaBurbuja(celular()).toca(estado, '2027-01-02'), String(estado)).toBe(
        false,
      );
    expect(await crearTarjetaBurbuja(celular()).toca('sin_permiso', '2027-01-02')).toBe(true);
  });

  it('dos veces en total, nunca dos días seguidos, aunque Driver se abra de nuevo', async () => {
    const cel = celular();
    const dias = ['01', '01', '02', '03', '04', '05', '09', '20'];
    const salio = [];
    for (const d of dias)
      if (await crearTarjetaBurbuja(cel).toca('sin_permiso', `2027-01-${d}`)) salio.push(d);
    expect(salio).toEqual(['01', '03']);
  });

  it('moverse por Driver el mismo día no la gasta; al otro día se va', async () => {
    const t = crearTarjetaBurbuja(celular());
    expect(await t.toca('sin_permiso', '2027-01-01')).toBe(true);
    expect(await t.toca('sin_permiso', '2027-01-01')).toBe(true);
    expect(await t.toca('sin_permiso', '2027-01-02')).toBe(false);
    expect(await t.toca('sin_permiso', '2027-01-03')).toBe(true);
  });

  it('cerrada (o tocado el botón) no vuelve nunca, ni al abrir Driver otra vez', async () => {
    const cel = celular();
    const t = crearTarjetaBurbuja(cel);
    await t.toca('sin_permiso', '2027-01-01');
    await t.cerrar();
    expect(await t.toca('sin_permiso', '2027-01-01')).toBe(false);
    expect(await crearTarjetaBurbuja(cel).toca('sin_permiso', '2027-01-09')).toBe(false);
  });

  it('si el celular no puede anotar que la vio, no sale, y nada lanza', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const roto = {
      leer: () => null,
      guardar: () => Promise.reject(new Error('sin espacio')),
    };
    const t = crearTarjetaBurbuja(roto);
    expect(await t.toca('sin_permiso', '2027-01-01')).toBe(false);
    await t.cerrar();
    expect(await t.toca('sin_permiso', '2027-01-03')).toBe(false);
    vi.restoreAllMocks();
  });

  it('en los dos idiomas, sin prometer que mejora nada, y puesta en los dos inicios', () => {
    expect(textosBurbuja('en').titulo).not.toBe(textosBurbuja('es').titulo);
    for (const i of ['es', 'en'])
      expect(JSON.stringify(textosBurbuja(i))).not.toMatch(
        /señal|gps|batería|mejor|más pedidos|signal|battery|better|more (rides|orders)/i,
      );
    const inicio = readFileSync(join(__dirname, '..', 'Inicio.tsx'), 'utf8');
    expect(inicio.match(/<TarjetaBurbuja conectado/g)).toHaveLength(2);
  });
});
