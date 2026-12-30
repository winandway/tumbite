import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as lecturas from './ubicacionParaConectar';

// C-UBICACION-DEL-PASO. Se ejecutan los tres emisores reales de Inicio contra una API en memoria.
const inicio = ts.createSourceFile(
  'Inicio.tsx',
  readFileSync(join(__dirname, 'Inicio.tsx'), 'utf8'),
  ts.ScriptTarget.Latest,
  true,
  ts.ScriptKind.TSX,
);
const piezas = new Map<string, string>();
function recoger(n: ts.Node) {
  if (
    ts.isFunctionDeclaration(n) &&
    n.name &&
    ['accionFalta', 'ubicacionAlConectar'].includes(n.name.text)
  )
    piezas.set(n.name.text, n.getText());
  if (
    ts.isVariableDeclaration(n) &&
    n.name.getText() === 'leerEnCamino' &&
    n.initializer &&
    ts.isCallExpression(n.initializer)
  )
    piezas.set('leerEnCamino', n.initializer.arguments[0]!.getText());
  if (
    ts.isJsxAttribute(n) &&
    n.name.getText() === 'api' &&
    (n.parent.parent as ts.JsxOpeningLikeElement).tagName.getText() === 'ViajeActivo'
  ) {
    const objeto = (n.initializer as ts.JsxExpression).expression as ts.ObjectLiteralExpression;
    const pedir = objeto.properties.find(
      (p) => p.name?.getText() === 'pedir',
    ) as ts.PropertyAssignment;
    piezas.set('paso', pedir.initializer.getText());
  }
  n.forEachChild(recoger);
}
recoger(inicio);
const fuente = ts.transpileModule(
  `
  ${piezas.get('accionFalta')}
  ${piezas.get('ubicacionAlConectar')}
  const leerEnCamino = ${piezas.get('leerEnCamino')};
  const paso = ${piezas.get('paso')};
  ({accionFalta, leerEnCamino, paso})
`,
  { compilerOptions: { target: ts.ScriptTarget.ES2022 } },
).outputText;
const viajeId = 'operacion-A';
const enviadaEn = 1800000000000;
beforeEach(() => {
  vi.spyOn(Date, 'now').mockReturnValue(enviadaEn);
});
afterEach(() => vi.restoreAllMocks());
const punto = {
  coords: { latitude: 10.001, longitude: 5.002, accuracy: 7 },
  timestamp: enviadaEn - 3210,
  mocked: false,
};
const esperado = {
  lat: 10.001,
  lng: 5.002,
  precision: 7,
  simulada: false,
  leidaEn: punto.timestamp,
  enviadaEn,
  edadMs: 3210,
};
const ruta = (paso: string, id = viajeId) => `/datos/conductor/operaciones/${id}/${paso}`;
const url = '/datos/repartidor/ubicacion';
function pantalla(lectura: unknown = punto) {
  const pedir = vi
    .fn<
      (metodo: string, ruta: string, cuerpo?: unknown, extra?: unknown) => Promise<{ ok: boolean }>
    >()
    .mockResolvedValue({ ok: true });
  const ubicacionConLimite = vi.fn(async () => lectura);
  const viajeActivoRef: { current: { id: string } | null } = { current: { id: viajeId } };
  const lecturaDelPaso = { current: null as unknown };
  const nada = () => undefined;
  const funciones = runInNewContext(fuente, {
    ...lecturas,
    Date: { now: () => enviadaEn },
    viajeMostrado: { id: viajeId },
    viajeRastreadoId: viajeId,
    viajeActivoRef,
    api: { pedir },
    lecturaDelPaso,
    lecturaDe: (p: typeof punto) => ({ tomadaEn: p.timestamp }),
    ultimaLectura: { current: lectura },
    ubicacionConLimite,
    permisoUbicacion: async () => true,
    faltaDelTelefono: async () => null,
    cargarFaltas: nada,
    setAqui: nada,
    setPrecision: nada,
    setGpsSimulado: nada,
    esViajeNoEsTuyo: () => false,
    t: { ubicacionTarda: 'sin ubicación' },
  }) as {
    paso: (m: string, r: string, d?: unknown, e?: unknown) => Promise<unknown>;
    leerEnCamino: () => Promise<boolean>;
    accionFalta: (a: string) => Promise<unknown>;
  };
  return { ...funciones, pedir, ubicacionConLimite, lecturaDelPaso, viajeActivoRef };
}
describe('C-UBICACION-DEL-PASO · pulsaciones de Driver', () => {
  it.each(['llegue', 'iniciar', 'terminar', 'no-se-presento', 'paradas/2/llegue'])(
    'conserva la captura y el viaje en %s sin tocar la petición del paso',
    async (accion) => {
      const h = pantalla();
      const datos = { prueba: true },
        extra = { cabeceras: { 'idempotency-key': 'paso-id' } };
      await h.paso('POST', ruta(accion), datos, extra);
      expect(h.pedir.mock.calls).toEqual([
        ['POST', url, { ...esperado, viajeId }],
        ['POST', ruta(accion), datos, extra],
      ]);
      expect(h.lecturaDelPaso.current).toEqual({ tomadaEn: punto.timestamp });
    },
  );
  it('al entregar comida conserva la captura sin atribuirla a un viaje', async () => {
    const h = pantalla();
    h.viajeActivoRef.current = null;
    expect(await h.leerEnCamino()).toBe(true);
    expect(h.pedir.mock.calls).toEqual([['POST', url, esperado]]);
  });
  it('la lectura demorada de un pedido no pasa al viaje que acaba de empezar', async () => {
    const h = pantalla();
    h.viajeActivoRef.current = null;
    const envio = h.leerEnCamino();
    h.viajeActivoRef.current = { id: viajeId };
    await envio;
    expect(h.pedir).not.toHaveBeenCalled();
  });
  it('el botón de ubicación conserva el instante original y el viaje en pantalla', async () => {
    const h = pantalla();
    await h.accionFalta('ubicacion');
    expect(h.pedir.mock.calls).toEqual([['POST', url, { ...esperado, viajeId }]]);
  });
  it.each([0, NaN, undefined, enviadaEn + 60000, enviadaEn - 60000, enviadaEn - 86400001])(
    'no inventa la hora si la captura es inválida o vieja (%s)',
    async (timestamp) => {
      const h = pantalla({ ...punto, timestamp });
      await h.paso('POST', ruta('iniciar'));
      h.viajeActivoRef.current = null;
      await h.leerEnCamino();
      expect(h.pedir.mock.calls.map((c) => c[1])).toEqual([ruta('iniciar')]);
      expect(h.lecturaDelPaso.current).toBeNull();
    },
  );
  it.each([50, 800, 4000])(
    'con el GPS %s ms por delante del reloj del teléfono, el paso conserva su posición',
    async (adelanto) => {
      const timestamp = enviadaEn + adelanto;
      const h = pantalla({ ...punto, timestamp });
      for (const accion of ['llegue', 'iniciar', 'terminar', 'no-se-presento']) {
        h.pedir.mockClear();
        await h.paso('POST', ruta(accion));
        expect(h.pedir.mock.calls[0]).toEqual([
          'POST',
          url,
          { ...esperado, leidaEn: timestamp, edadMs: 0, viajeId },
        ]);
        expect(h.lecturaDelPaso.current).toEqual({ tomadaEn: timestamp });
      }
    },
  );
  it('conectar y los pasos toleran el mismo adelanto, ni un milisegundo más', async () => {
    const conectar = (timestamp: number) =>
      lecturas.ubicacionParaConectar({
        reciente: { ...punto, timestamp },
        ahora: enviadaEn,
        leer: async () => null,
        ultimaConocida: async () => null,
      });
    const tope = enviadaEn + lecturas.ADELANTO_TOLERADO_MS;
    for (const [timestamp, sirve] of [
      [tope, true],
      [tope + 1, false],
    ] as const) {
      expect(lecturas.ubicacionPuntual({ ...punto, timestamp }, null) !== null).toBe(sirve);
      expect((await conectar(timestamp)) !== null).toBe(sirve);
    }
  });
  it('conserva la marca de simulación para el servidor', async () => {
    const h = pantalla({ ...punto, mocked: true });
    await h.paso('POST', ruta('llegue'));
    expect(h.pedir.mock.calls[0]?.[2]).toEqual({ ...esperado, viajeId, simulada: true });
  });
  it.each(['liberar', 'paradas/2/seguir', 'paradas/2/saltar'])(
    'no pide GPS en %s',
    async (accion) => {
      const h = pantalla();
      await h.paso('POST', ruta(accion));
      expect(h.ubicacionConLimite).not.toHaveBeenCalled();
      expect(h.pedir).toHaveBeenCalledTimes(1);
    },
  );
  it('una respuesta tardía del GPS no toca el viaje que sustituyó al anterior', async () => {
    const h = pantalla();
    const enCurso = h.paso('POST', ruta('terminar'));
    h.viajeActivoRef.current = { id: 'operacion-B' };
    await enCurso;
    expect(h.pedir.mock.calls.map((c) => c[1])).toEqual([ruta('terminar')]);
    expect(h.lecturaDelPaso.current).toBeNull();
  });
  it('no adjunta la posición a una petición de otro viaje', async () => {
    const h = pantalla();
    await h.paso('POST', ruta('llegue', 'operacion-B'));
    expect(h.pedir.mock.calls.map((c) => c[1])).toEqual([ruta('llegue', 'operacion-B')]);
  });
});
