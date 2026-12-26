import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { diaLargo, diaTitulo, enMinuscula, botonDelPaso, franja, textoDias } from './logica';
import { TEXTOS_CAMIONES } from './textos';

/**
 * C-CAMIONES-DISENO-APROBADO (Richard, 26 dic 2026): «que no se rompa el diseño que yo aprobé… como me
 * lo mostraste en el HTML, así lo quiero». Las pantallas del conductor contra la demostración aprobada
 * (docs/disenos/camiones-demo). Si esto falla se corrige la app, no la referencia.
 */
type Pantalla = { app: string; textos: string[]; fuera: { texto: string; motivo: string }[] };
const RAIZ = join(import.meta.dirname, '..', '..', '..', '..');
const PANTALLAS = new Map(
  Object.entries(
    (
      JSON.parse(
        readFileSync(join(RAIZ, 'docs/disenos/camiones-demo/referencia.json'), 'utf8'),
      ) as { pantallas: Record<string, Pantalla> }
    ).pantallas,
  ).filter(([, p]) => p.app === 'driver'),
);
function aprobado(id: string): string[] {
  const p = PANTALLAS.get(id);
  if (!p) throw new Error(`No está en la referencia: ${id}`);
  const fuera = new Set(p.fuera.map((f) => f.texto));
  return p.textos.filter((x) => !fuera.has(x));
}

const t = TEXTOS_CAMIONES.es;
const LLEVA = 'Una sala, una nevera y diez cajas';
const DIA = '2026-12-28';
const contratado = { estado: 'aceptado', paso: 'contratado', cliente: 'Ana' } as const;
const APP = new Map<string, string[]>([
  [
    'conductorOferta',
    [
      t.cargaNueva('El Vigía'),
      t.queLleva,
      LLEVA,
      t.ruta,
      t.deA('El Vigía', 'Valencia'),
      t.dia,
      diaTitulo(DIA, 'es'),
      t.tuPrecio,
      '$180.00',
      t.veTuPrecio,
      t.enviarPrecio,
      t.noInteresa,
    ],
  ],
  ['conductorAvisos', []],
  [
    'conductorDriver',
    [
      t.paraMi,
      t.paraMiTexto('Ana'),
      t.recoger,
      'El Vigía, Mérida',
      t.entregar,
      'Valencia, Carabobo',
      t.porElChat,
      t.ahoraNo,
    ],
  ],
  [
    'conductorViaje',
    [
      t.contratado,
      t.fleteDe('Ana', enMinuscula(LLEVA), 'El Vigía', 'Valencia'),
      ...franja('contratado', 'es').map((p) => p.nombre),
      `${textoDias(DIA, '2026-12-26', 'es')} · ${diaLargo(DIA, 'es')}`,
      t.tuGanancia,
      '$153.00',
      t.precioAcordado,
      '$180.00',
      t.comision(15),
      '−$27.00',
      botonDelPaso(contratado, 'es')?.texto ?? '',
      t.escribirle('Ana'),
    ],
  ],
]);

const leer = (n: string) => readFileSync(join(import.meta.dirname, n), 'utf8');
function enOrden(codigo: string, marcas: string[]) {
  let desde = 0;
  for (const m of marcas) {
    const i = codigo.indexOf(m, desde);
    expect(i, `Falta o cambió de lugar: ${m}`).toBeGreaterThanOrEqual(0);
    desde = i + m.length;
  }
}

describe('C-CAMIONES-DISENO-APROBADO · Camiones en Driver', () => {
  it('ninguna pantalla del conductor se queda sin comparar', () => {
    expect([...APP.keys()].sort()).toEqual([...PANTALLAS.keys()].sort());
  });
  it.each([...APP.keys()])('%s: mismas palabras y mismo orden', (id) => {
    expect(APP.get(id)).toEqual(aprobado(id));
  });

  it('la oferta: título rojo, datos, precio, nota y «Enviar mi precio» en verde', () => {
    const f = leer('CargasPublicadas.tsx');
    const tarjeta = f.slice(f.indexOf('testID={`camiones-carga-${c.id}`}'));
    enOrden(tarjeta, [
      'color: COLOR.marca',
      't.cargaNueva(c.ciudad)',
      't.paraMiTexto(c.cliente)',
      '<RutaDriver',
      '<DatosDeCarga',
      '[t.queLleva,',
      '[t.ruta,',
      '[t.dia,',
      'etiqueta={t.tuPrecio}',
      't.veTuPrecio',
      't.noInteresa',
    ]);
    expect(tarjeta).toMatch(/<Boton\s+exito\s+texto=\{t\.enviarPrecio\}/);
  });

  it('el flete: título, resumen, franja, días, ganancia, botón verde y «Escribirle a»', () => {
    const f = leer('MisFletes.tsx');
    const tarjeta = f.slice(f.indexOf('testID={`camiones-flete-${a.id}`}'));
    enOrden(tarjeta, [
      '{t.contratado}',
      't.fleteDe(',
      '<FranjaPasos',
      'testID="camiones-dias"',
      '<TarjetaGanancia',
      'testID={`camiones-avanzar-${a.id}`}',
      't.escribirle(a.cliente)',
    ]);
    expect(tarjeta).toMatch(/<Boton\s+exito\s+texto=\{boton\.texto\}/);
  });

  it('una sola tarjeta verde con lo que gana; la comisión, dentro y en rojo', () => {
    const p = leer('piezas.tsx');
    const g = p.slice(p.indexOf('export function TarjetaGanancia'), p.indexOf('DatosDeCarga({'));
    enOrden(g, [
      'COLOR.exitoSuave',
      '{t.tuGanancia}',
      '<CifraDriver',
      't.precioAcordado',
      't.comision(',
      'color: COLOR.error',
    ]);
    expect(p).toContain('<BarraQueLate');
  });
});
