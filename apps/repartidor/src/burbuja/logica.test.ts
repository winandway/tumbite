import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { crearTarjetaBurbuja, estaALaVista, textosBurbuja } from './logica';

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
    for (const d of dias) {
      const t = crearTarjetaBurbuja(cel);
      if (!(await t.toca('sin_permiso', `2027-01-${d}`))) continue;
      salio.push(d);
      expect(await t.vista(`2027-01-${d}`)).toBe(true);
    }
    expect(salio).toEqual(['01', '03']);
  });

  it('moverse por Driver el mismo día no la gasta; al otro día se va', async () => {
    const t = crearTarjetaBurbuja(celular());
    expect(await t.toca('sin_permiso', '2027-01-01')).toBe(true);
    await t.vista('2027-01-01');
    await t.vista('2027-01-01');
    expect(await t.toca('sin_permiso', '2027-01-01')).toBe(true);
    expect(await t.toca('sin_permiso', '2027-01-02')).toBe(false);
    expect(await t.toca('sin_permiso', '2027-01-03')).toBe(true);
  });

  it('si no la llegó a ver (hoja cerrada, más abajo), no gasta ninguna de sus dos salidas', async () => {
    const cel = celular();
    for (const d of ['01', '02', '03', '04'])
      expect(await crearTarjetaBurbuja(cel).toca('sin_permiso', `2027-01-${d}`), d).toBe(true);
    const t = crearTarjetaBurbuja(cel);
    await t.vista('2027-01-05');
    expect(await crearTarjetaBurbuja(cel).toca('sin_permiso', '2027-01-06')).toBe(false);
    expect(await crearTarjetaBurbuja(cel).toca('sin_permiso', '2027-01-07')).toBe(true);
    const altoVentana = 900;
    expect(estaALaVista({ y: 300, alto: 240, altoVentana })).toBe(true);
    expect(estaALaVista({ y: 900, alto: 240, altoVentana }), 'debajo').toBe(false);
    expect(estaALaVista({ y: 700, alto: 240, altoVentana }), 'asoma').toBe(false);
    expect(estaALaVista({ y: -200, alto: 240, altoVentana }), 'arriba').toBe(false);
    expect(estaALaVista({ y: 0, alto: 0, altoVentana }), 'sin medir').toBe(false);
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
    // Con el aviso de la ubicación perdida no sale, y con una oferta encima no cuenta como vista.
    expect(
      inicio.match(
        /<TarjetaBurbuja\s+conectado=\{[^}]*!ubicacionPerdida\.sin\}\s+tapada=\{ofertas\.length > 0 \|\| ofertasViaje\.length > 0\}/g,
      ),
    ).toHaveLength(2);
    expect(inicio.match(/<TarjetaBurbuja/g)).toHaveLength(2);
  });
});
