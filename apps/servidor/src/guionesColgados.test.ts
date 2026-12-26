import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { DETROIT_PRUEBAS } from './rutas/diagnosticoCarro';

/**
 * C-GUIONES-CIERRAN-COLGADOS (26 dic 2026) — todos los países. Un empuje nuevo cancela la vista previa
 * a mitad del guion de Carro y el viaje queda abierto en su base, que se conserva. La vuelta siguiente
 * moría con «El Autodriver de pruebas tiene un viaje abierto»: el guion pedía «terminar», el servidor
 * contestaba 409 «Te falta una parada» y nadie miraba la respuesta. Vista en ROJO con esa lógica.
 */
const raiz = (f: string) => fileURLToPath(new URL(`../../../${f}`, import.meta.url).href);
type Respuesta = { estado: number; d: any };
type Pedir = (
  metodo: string,
  ruta: string,
  cuerpo?: unknown,
  token?: string,
  cabeceras?: Record<string, string>,
) => Promise<Respuesta>;
type Cerrar = (o: {
  pedir: Pedir;
  vuelta: string;
  pasajeros: { token: string; servicios?: string[] }[];
  conductores: { nombre: string; pais?: string; token: string }[];
  avisar?: (t: string) => void;
  dormir?: (ms: number) => Promise<void>;
}) => Promise<void>;
const { cerrarColgados } = (await import(raiz('scripts/staging/cerrarColgados.mjs'))) as {
  cerrarColgados: Cerrar;
};

const SEC = `reloj-${crypto.randomUUID()}`;
const ORIGEN = {
  lat: DETROIT_PRUEBAS.lat,
  lng: DETROIT_PRUEBAS.lng,
  direccion: 'Campus Martius',
};
const DESTINO = { lat: 42.36, lng: -83.07, direccion: 'Midtown' };
const PARADAS = [
  { lat: 42.34, lng: -83.05, direccion: 'Primera parada' },
  { lat: 42.35, lng: -83.06, direccion: 'Segunda parada' },
];

/** El sitio de pruebas con un viaje de Carro dejado a mitad por una vuelta que se cortó. */
async function vueltaCortada() {
  const m = mundo({ RELOJ_SECRETO: SEC }, { host: 'staging.tumbite.com' });
  let n = 0;
  const pedir: Pedir = async (metodo, ruta, cuerpo, token, cabeceras) => {
    const r = await m.llamar(metodo, ruta, cuerpo, token, cabeceras);
    return { estado: r.estado, d: r.datos };
  };
  const interno = (ruta: string, cuerpo: unknown = {}) =>
    pedir('POST', `/datos/interno/diagnostico/carro/${ruta}`, cuerpo, undefined, {
      'x-reloj-secreto': SEC,
    });
  const bien = (r: Respuesta) => {
    expect(r.estado, JSON.stringify(r.d)).toBeLessThan(300);
    return r.d;
  };
  const { tokens } = bien(await interno('armar'));
  bien(await interno('conductor', { quien: 'us', ...ORIGEN }));
  const paso = async (id: string, nombre: string, cuerpo: unknown = {}) =>
    bien(
      await pedir(
        'POST',
        `/datos/conductor/operaciones/${id}/${nombre}`,
        cuerpo,
        tokens.conductorUs,
        {
          'idempotency-key': `corte-${++n}-${nombre.replace(/\W/g, '-')}`,
        },
      ),
    );
  const cotizar = async (paradas: typeof PARADAS = []) =>
    bien(
      await pedir(
        'POST',
        '/datos/viajes/cotizar',
        {
          servicio: 'carro',
          origen: ORIGEN,
          destino: DESTINO,
          ...(paradas.length ? { paradas } : {}),
        },
        tokens.cliente,
      ),
    ).cotizacion;
  const pedirViaje = async (paradas: typeof PARADAS = [], extra = {}) => {
    const cot = await cotizar(paradas);
    return bien(
      await pedir(
        'POST',
        '/datos/viajes',
        { cotizacionId: cot.id, metodoPago: 'efectivo', ...extra },
        tokens.cliente,
      ),
    ).viaje.id as string;
  };
  /** Lleva el viaje hasta ese punto y ahí «muere» la vuelta. */
  const dejarEn = async (
    punto: 'buscando' | 'asignado' | 'conductor_llego' | 'en_curso' | 'en_parada',
    paradas: typeof PARADAS = [],
  ) => {
    const id = await pedirViaje(paradas);
    if (punto === 'buscando') return id;
    bien(await pedir('GET', '/datos/conductor/operaciones/ofertas', undefined, tokens.conductorUs));
    await paso(id, 'aceptar');
    if (punto === 'asignado') return id;
    await paso(id, 'llegue');
    if (punto === 'conductor_llego') return id;
    await paso(id, 'iniciar', { conPasajero: true });
    if (punto === 'en_curso') return id;
    bien(await interno('mover', { quien: 'us', ...PARADAS[0] }));
    await paso(id, 'paradas/1/llegue');
    return id;
  };
  const avisos: string[] = [];
  const cerrar = (extra: Partial<Parameters<Cerrar>[0]> = {}) =>
    cerrarColgados({
      pedir,
      vuelta: 'vuelta-nueva',
      pasajeros: [{ token: tokens.cliente }],
      conductores: [
        { nombre: 'Autodriver de El Vigía', pais: 'VE', token: tokens.conductorVe },
        { nombre: 'Autodriver de Detroit', pais: 'US', token: tokens.conductorUs },
      ],
      avisar: (t) => avisos.push(t),
      dormir: () => Promise.resolve(),
      ...extra,
    });
  const estado = async (id: string) =>
    (
      await m.DB.prepare('SELECT estado FROM viajes WHERE operacion_id = ?')
        .bind(id)
        .first<{ estado: string }>()
    )?.estado;
  const deudas = async () =>
    Number(
      (await m.DB.prepare('SELECT COUNT(*) AS n FROM deudas_pasajero').first<{ n: number }>())?.n,
    );
  /** Lo que hace el guion al empezar: si algo sigue abierto, 409. */
  const preparar = async () => (await interno('conductor', { quien: 'us', ...ORIGEN })).estado;
  return { m, pedir, tokens, dejarEn, pedirViaje, cerrar, estado, deudas, preparar, avisos };
}

describe('C-GUIONES-CIERRAN-COLGADOS: una vuelta cortada no frena la siguiente', () => {
  it('cortada en curso con dos paradas por hacer', async () => {
    const t = await vueltaCortada();
    const id = await t.dejarEn('en_curso', PARADAS);
    expect(await t.preparar()).toBe(409);
    await t.cerrar();
    expect(await t.estado(id), t.avisos.join('\n')).toBe('terminado');
    expect(await t.preparar()).toBe(200);
  });

  it('cortada detenida en la primera parada, con la segunda por hacer', async () => {
    const t = await vueltaCortada();
    const id = await t.dejarEn('en_parada', PARADAS);
    await t.cerrar();
    expect(await t.estado(id), t.avisos.join('\n')).toBe('terminado');
    expect(await t.preparar()).toBe(200);
  });

  it.each(['buscando', 'asignado', 'conductor_llego', 'en_curso'] as const)(
    'cortada con el viaje «%s»: queda cerrado, sin deuda, y se puede pedir otro',
    async (punto) => {
      const t = await vueltaCortada();
      const id = await t.dejarEn(punto);
      await t.cerrar();
      expect(['terminado', 'cancelado']).toContain(await t.estado(id));
      expect(await t.deudas()).toBe(0);
      expect(await t.preparar()).toBe(200);
      expect(await t.pedirViaje()).toBeTruthy();
    },
  );
});
