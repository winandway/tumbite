import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { textoCuandoPaga, textoMudanza } from '@tumbite/compartido';
import {
  botonDelPaso,
  diaLargo,
  diaTitulo,
  enMinuscula,
  franja,
  pesoEscrito,
  textoDias,
} from './logica';
import { TEXTOS_CAMIONES } from './textos';

/**
 * C-CAMIONES-DISENO-APROBADO (Richard, 26 dic 2026): «que no se rompa el diseño que yo aprobé… como me
 * lo mostraste en el HTML, así lo quiero». Las pantallas del conductor contra la demostración aprobada
 * (docs/disenos/camiones-demo). Si esto falla se corrige la app, no la referencia.
 */
type Pantalla = { app: string; textos: string[]; fuera: { texto: string; motivo: string }[] };
const RAIZ = join(import.meta.dirname, '..', '..', '..', '..');
const REFERENCIA = JSON.parse(
  readFileSync(join(RAIZ, 'docs/disenos/camiones-demo/referencia.json'), 'utf8'),
) as {
  anadidos: { pantalla: string; texto: string; despuesDe: string }[];
  pantallas: Record<string, Pantalla>;
};
const PANTALLAS = new Map(
  Object.entries(REFERENCIA.pantallas).filter(([, p]) => p.app === 'driver'),
);
const anadidosA = (id: string) => REFERENCIA.anadidos.filter((x) => x.pantalla === id);
function aprobado(id: string): string[] {
  const p = PANTALLAS.get(id);
  if (!p) throw new Error(`No está en la referencia: ${id}`);
  const fuera = new Set(p.fuera.map((f) => f.texto));
  const sale = p.textos.filter((x) => !fuera.has(x));
  for (const a of anadidosA(id)) sale.splice(sale.indexOf(a.despuesDe) + 1, 0, a.texto);
  return sale;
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
      t.ayudantesYPisos,
      textoMudanza({ quienCarga: 'conductor', pisoRecoger: 0, pisoEntregar: 2 }, 'conductor', 'es'),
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
      t.cuandoTePagan,
      textoCuandoPaga({ cuandoPaga: 'al_entregar', precio: 18_000, moneda: 'USD' }, 'es'),
      botonDelPaso(contratado, 'es')?.texto ?? '',
      t.escribirle('Ana'),
      t.problema,
    ],
  ],
]);
/** La hoja que salta sola: no está en la demostración, la pidió Richard el 26 dic 2026. */
const HOJA_CARGAS = [
  t.hojaTitulo,
  t.deUnaAOtra('Valencia', 'Valera'),
  `${pesoEscrito(5_000, 'es')} · ${diaLargo(DIA, 'es')}`,
  LLEVA,
  t.paraTu(enMinuscula('Camión 350')),
  t.cuantoCobrarias,
  t.enviarPrecio,
  t.noInteresa,
  t.mientras,
  t.perdidaTomada('Valencia', 'Valera'),
  t.perdidaVencida('Valencia', 'Valera'),
  t.animo,
  t.cerrar,
];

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

  it('la hoja que salta sola: las palabras de Richard, en orden, con el estilo de la oferta aprobada', () => {
    expect(HOJA_CARGAS).toEqual(anadidosA('driverHojaCargas').map((a) => a.texto));
    const f = leer('HojaCargas.tsx');
    enOrden(f.slice(f.indexOf('function CuerpoHojaCargas')), [
      'color: COLOR.marca',
      '{t.hojaTitulo}',
      '<Perdidas',
      't.cerrar',
      'borderColor: COLOR.texto',
      't.deUnaAOtra(',
      '{c.queLleva}',
      't.paraTu(',
      't.cuantoCobrarias',
      '<TarjetaGanancia',
      't.enviarPrecio',
      't.noInteresa',
    ]);
    expect(f).toMatch(/<Boton\s+exito\s+texto=\{t\.enviarPrecio\}/);
    // Lo perdido va en gris: sin rojo y sin botones.
    const perdidas = f.slice(f.indexOf('function Perdidas'));
    expect(perdidas).not.toMatch(/COLOR\.(error|marca)|<Boton|Pressable/);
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
      'filasDeLaCarga(',
      '[t.ayudantesYPisos,',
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
      't.cuandoTePagan',
      '<FilasDeDocumentos',
      'testID={`camiones-avanzar-${a.id}`}',
      't.escribirle(a.cliente)',
      'texto={t.problema}',
    ]);
    expect(tarjeta).toMatch(/<Boton\s+exito\s+texto=\{boton\.texto\}/);
  });

  it('el acuerdo: cuándo se le paga, con los tres momentos y la nota aprobada', () => {
    expect([t.cuandoTePagan, t.alCargar, t.mitadYMitad, t.alEntregar, t.cuandoNota]).toEqual(
      anadidosA('propuestaPago').map((a) => a.texto),
    );
    enOrden(leer('FormularioAcuerdo.tsx'), [
      'pregunta={t.cuandoTePagan}',
      't.alCargar',
      't.mitadYMitad',
      't.alEntregar',
      '{t.cuandoNota}',
      'testID="camiones-acuerdo-enviar"',
    ]);
  });

  it('C-CAMIONES-LEVES-ANDROID: con la letra grande el dato baja de renglón, nunca una letra por línea', () => {
    for (const [app, pieza] of [
      ['repartidor', 'export function DatosDeCarga'],
      ['cliente', 'export function Renglones'],
    ] as const) {
      const p = readFileSync(
        join(__dirname, '..', '..', '..', app, 'src/camiones/piezas.tsx'),
        'utf8',
      );
      const renglon = p.slice(p.indexOf(pieza)).split('\n}\n')[0];
      expect(renglon, app).toContain("flexWrap: 'wrap'");
      expect(renglon, app).toContain("minWidth: '35%'");
    }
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

  it('lo que le queda con el precio de referencia va en verde, en su tarjeta clara', () => {
    const p = leer('piezas.tsx');
    const tarjeta = p.slice(p.indexOf('camiones-referencia-te-queda'), p.indexOf('{teQueda}<'));
    expect(tarjeta).toContain('backgroundColor: COLOR.exitoSuave');
    expect(tarjeta).toContain('color: COLOR.exito }');
  });
});
