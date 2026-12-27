import { carroceriaHaceCarga, carroceriaRecibePasajeros } from '@tumbite/compartido';
import { CUMPLE_PEDIDO, esPiezaDeVehiculo, pedidosAbiertos } from './pedidosReemplazo';
import type { ClaveFalta, Falta } from './queTeFalta';

/**
 * C-PEDIDO-SE-SUBE (26 dic 2026, Richard: «cuando a una persona se le pide un documento nuevamente,
 * queda atascada y no puede subir el otro documento») — todos los países. Lo que se le pide de nuevo a
 * un conductor tiene que verse en el inicio de Driver y llevar a su botón «Tomar foto» en un toque,
 * también con la app que ya tiene instalada. Aquí se decide a qué vehículo va lo pedido y cómo se le
 * dice a la app con palabras que la publicada ya entiende. Solo lee.
 */
type Pedido = { clave: string; motivo: string; bloquea: boolean };
export type VehiculoPedido = {
  id: string;
  tipo: string;
  carroceria: string | null;
  estado: string;
};
type DocPedido = { vehiculoId: string; tipo: string; estado: string };

/** El documento que se sube para cumplir cada pedido (el del «vehículo» entero es su foto del frente). */
export const documentoDelPedido = (clave: string): string =>
  clave === 'vehiculo' ? 'foto_frente' : clave;
export const tiposQueCumplen = (clave: string): readonly string[] =>
  Object.entries(CUMPLE_PEDIDO).find(([k]) => k === clave)?.[1] ?? [];
const tresRuedas = (v: { carroceria: string | null }) =>
  v.carroceria === 'motocarga' || v.carroceria === 'motocarro';
/** Donde el vehículo carga, su «interior» es el cajón: así se llama también en lo que se le pide. */
const llevaCajon = (v: VehiculoPedido | null | undefined) =>
  v?.tipo === 'carro' &&
  carroceriaHaceCarga(v.carroceria) &&
  !carroceriaRecibePasajeros(v.carroceria);

const NOMBRES = new Map<string, { es: string; en: string }>([
  ['seguro', { es: 'el seguro', en: 'the insurance' }],
  ['registro', { es: 'el título o registro', en: 'the registration' }],
  ['vehiculo', { es: 'la foto del frente', en: 'the front photo' }],
  ['foto_frente', { es: 'la foto del frente', en: 'the front photo' }],
  ['foto_placa', { es: 'la foto de la placa', en: 'the license plate photo' }],
  ['foto_interior', { es: 'la foto del interior', en: 'the interior photo' }],
  ['foto_equipo_frio', { es: 'la foto del equipo de frío', en: 'the cooling unit photo' }],
  ['permiso_sanitario', { es: 'el permiso sanitario', en: 'the health permit' }],
]);
/** Cómo se nombra la pieza en la frase del inicio. */
export function nombrePieza(clave: string, v: VehiculoPedido | null, en: boolean): string {
  if (clave === 'foto_interior' && llevaCajon(v))
    return en ? 'the cargo area photo' : 'la foto del cajón de carga';
  const n = NOMBRES.get(clave);
  return (en ? n?.en : n?.es) ?? (en ? 'a document' : 'un documento');
}
/** El nombre de la fila donde se sube (para las que la app publicada no sabe nombrar). */
export function nombresDeFila(
  tipos: readonly string[],
  v: VehiculoPedido,
): Record<string, { es: string; en: string }> {
  const sinArticulo = (x: string) => x.replace(/^(el|la|the) /, '');
  const titulo = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
  return Object.fromEntries(
    tipos.map((t) => [
      t,
      {
        es: titulo(sinArticulo(nombrePieza(t, v, false))),
        en: titulo(sinArticulo(nombrePieza(t, v, true))),
      },
    ]),
  );
}

const RANGO = ['aprobado', 'en_revision', 'registrado', 'vencido', 'rechazado'];
/**
 * A qué vehículo va lo pedido (el pedido no lo guarda): el que ya tiene esa pieza, luego el que está
 * usando y luego el de mejor estado. Nunca uno retirado o suspendido: esos no aceptan documentos.
 */
export function vehiculoDelPedido(
  clave: string,
  vehiculos: readonly VehiculoPedido[],
  docs: readonly DocPedido[],
  activoId: string | null,
): VehiculoPedido | null {
  const tipos = tiposQueCumplen(clave);
  const peso = (v: VehiculoPedido) =>
    (docs.some((d) => d.vehiculoId === v.id && tipos.includes(d.tipo)) ? 0 : 100) +
    (v.id === activoId ? 0 : 10) +
    RANGO.indexOf(v.estado);
  return (
    vehiculos.filter((v) => RANGO.includes(v.estado)).sort((a, b) => peso(a) - peso(b))[0] ?? null
  );
}

async function loDelVehiculo(db: D1Database, id: string) {
  const [v, d, r] = await db.batch([
    db
      .prepare(
        "SELECT id, tipo, carroceria, estado FROM vehiculos WHERE conductor_id = ? AND estado != 'retirado' ORDER BY creado_en",
      )
      .bind(id),
    db
      .prepare(
        "SELECT d.vehiculo_id AS vehiculoId, d.tipo, d.estado FROM vehiculo_documentos d JOIN vehiculos v ON v.id = d.vehiculo_id WHERE v.conductor_id = ? AND d.estado != 'reemplazado'",
      )
      .bind(id),
    db.prepare('SELECT vehiculo_activo_id AS id FROM repartidores WHERE usuario_id = ?').bind(id),
  ]);
  return {
    vehiculos: (v?.results ?? []) as VehiculoPedido[],
    docs: (d?.results ?? []) as DocPedido[],
    activoId: (r?.results.at(0) as { id: string | null } | undefined)?.id ?? null,
  };
}

/**
 * De lo pedido, lo que sale en su inicio con su botón y lo que no tiene dónde subirse (no hay un
 * vehículo que acepte documentos). El resto (cédula, cara, licencia) se manda desde su cuenta.
 */
export async function dondeSeVe(db: D1Database, id: string, claves: readonly string[]) {
  const x = claves.some(esPiezaDeVehiculo) ? await loDelVehiculo(db, id) : null;
  const enInicio = claves.filter(
    (c) =>
      x && esPiezaDeVehiculo(c) && vehiculoDelPedido(c, x.vehiculos, x.docs, x.activoId) !== null,
  );
  const sinDonde = claves.filter((c) => esPiezaDeVehiculo(c) && !enInicio.includes(c));
  return { enInicio, sinDonde };
}

/** Las filas que hay que sumar a la lista del país para que lo pedido tenga dónde subirse. */
export async function filasDeLoPedido(db: D1Database, id: string) {
  const pedidos = (await pedidosAbiertos(db, id)).filter((p) => esPiezaDeVehiculo(p.clave));
  if (!pedidos.length) return [];
  const x = await loDelVehiculo(db, id);
  return pedidos.flatMap((p) => {
    const v = vehiculoDelPedido(p.clave, x.vehiculos, x.docs, x.activoId);
    return v ? [{ vehiculo: v, tipo: documentoDelPedido(p.clave) }] : [];
  });
}

/** Lo que solo pesa cuando ya no falta nada suyo: lo pedido de nuevo se dice antes. */
const DESPUES: ReadonlySet<string> = new Set<ClaveFalta>([
  'sin_servicio_encendido',
  'sin_saldo',
  'sin_pago_movil',
  'pago_movil_en_revision',
  'ubicacion_vieja',
  'desconectado',
]);

/**
 * Suma a «qué te falta» lo que se le pidió de nuevo. Solo para la respuesta de su app: la barra, la luz
 * del panel, el robot y los regalos siguen leyendo `queTeFalta` tal cual (un pedido abierto no le quita
 * nada a quien puede trabajar, C-PEDIR-NO-QUITA-VERDE).
 *
 * Va con la clave que la app publicada ya conoce: `vehiculo_rechazado` («Hay que corregir tu carro», el
 * motivo y «Corregir») abre los papeles del carro o la moto, y «Mi vehículo» en los demás. No se usa
 * `foto_vehiculo`: no enseña el motivo y dice «tu cliente ve esta foto» aunque se pida otra. La app nueva
 * lee `pedido` y abre la foto exacta.
 *
 * `quien: 'opcional'` cuando no hay pausa: la app publicada pinta igual la tarjeta con su botón, pero
 * solo lo de `conductor` cuenta como registro sin terminar. Con `conductor` le decía «Todavía no puedes
 * conectarte» a quien sí puede.
 */
export type FaltaEnApp = Omit<Falta, 'quien'> & { quien: Falta['quien'] | 'opcional' };
export async function conLoPedido<T extends { faltas: Falta[]; gerente: boolean }>(
  db: D1Database,
  id: string,
  r: T,
  en: boolean,
): Promise<Omit<T, 'faltas'> & { faltas: FaltaEnApp[] }> {
  const pedidos = await pedidosAbiertos(db, id);
  if (!pedidos.length) return r;
  const nuevas: { falta: FaltaEnApp; pausa: boolean }[] = [];
  for (const [clave, falta] of [
    ['cara', 'cara'],
    ['cedula', 'identidad'],
  ] as const) {
    // La identidad ya tiene su tarjeta («Hay que repetir una foto»); en pausa, además va de primero.
    // Al Gerente de Zona la identidad se la pide la barra de siempre (C-GERENTE-ZONA).
    if (!r.gerente && pedidos.some((p) => p.clave === clave && p.bloquea))
      nuevas.push({ falta: { clave: falta, quien: 'conductor' }, pausa: true });
  }
  const delVehiculo = pedidos.filter((p) => esPiezaDeVehiculo(p.clave));
  if (delVehiculo.length)
    nuevas.push(...faltasDelVehiculo(delVehiculo, await loDelVehiculo(db, id), en));
  if (!nuevas.length) return r;
  // Ese vehículo ya tenía su tarjeta (lo rechazó el equipo): es una sola, con los dos motivos, y sigue
  // frenando en su sitio. Lo pedido nunca tapa un rechazo de verdad.
  const suya = (f: Falta) =>
    f.quien === 'conductor'
      ? nuevas.find((n) => n.falta.clave === f.clave && n.falta.vehiculoId === f.vehiculoId)
      : undefined;
  const juntas = new Set<FaltaEnApp>();
  const resto = r.faltas.flatMap((f): FaltaEnApp[] => {
    if (f.clave === 'desconectado') return [];
    const n = suya(f);
    if (!n) return [f];
    const motivo = [f.motivo?.trim().replace(/[.\s]*$/, '.'), n.falta.motivo]
      .filter((x) => x && x !== '.')
      .join(' ');
    const junta = { ...n.falta, ...f, vehiculoTipo: n.falta.vehiculoTipo, motivo };
    if (!f.noFrena) delete junta.noFrena;
    if (n.pausa) {
      n.falta = junta;
      return [];
    }
    juntas.add(n.falta);
    return [junta];
  });
  const enPausa = nuevas.filter((x) => x.pausa).map((x) => x.falta);
  const sinPausa = nuevas.filter((x) => !x.pausa && !juntas.has(x.falta)).map((x) => x.falta);
  const corte = resto.findIndex((f) => f.quien === 'divoox' || DESPUES.has(f.clave));
  const i = corte < 0 ? resto.length : corte;
  return { ...r, faltas: [...enPausa, ...resto.slice(0, i), ...sinPausa, ...resto.slice(i)] };
}

function faltasDelVehiculo(
  pedidos: readonly Pedido[],
  x: { vehiculos: VehiculoPedido[]; docs: DocPedido[]; activoId: string | null },
  en: boolean,
): { falta: FaltaEnApp; pausa: boolean }[] {
  // Lo que tiene pausa primero: es lo que lo devuelve a trabajar.
  const enOrden = [...pedidos].sort((a, b) => Number(b.bloquea) - Number(a.bloquea));
  const porVehiculo = new Map<string, { v: VehiculoPedido; suyos: Pedido[] }>();
  for (const p of enOrden) {
    const v = vehiculoDelPedido(p.clave, x.vehiculos, x.docs, x.activoId);
    if (!v) continue;
    const g = porVehiculo.get(v.id) ?? { v, suyos: [] };
    g.suyos.push(p);
    porVehiculo.set(v.id, g);
  }
  return [...porVehiculo.values()].map(({ v, suyos }) => {
    const pausa = suyos.some((p) => p.bloquea);
    const claves = suyos.map((p) => p.clave);
    // La pantalla del carro o la moto enseña el primero de ese tipo que no sea de tres ruedas.
    const laPrimera = x.vehiculos.find((y) => y.tipo === v.tipo && !tresRuedas(y))?.id === v.id;
    const directo = (v.tipo === 'carro' || v.tipo === 'moto') && laPrimera;
    return {
      pausa,
      falta: {
        clave: 'vehiculo_rechazado',
        quien: pausa ? 'conductor' : 'opcional',
        vehiculoId: v.id,
        // Con otro nombre la app abre «Mi vehículo», donde están todos los suyos.
        vehiculoTipo: directo ? v.tipo : comoSeLlama(v),
        motivo: fraseDeLoPedido(suyos, v, en),
        pedido: { clave: claves[0] ?? '', claves },
        ...(pausa ? {} : { noFrena: true }),
      },
    };
  });
}

const comoSeLlama = (v: VehiculoPedido) =>
  tresRuedas(v) ? String(v.carroceria) : v.tipo === 'carro' || v.tipo === 'moto' ? 'otro' : v.tipo;

/** «Mándanos otra vez la foto de la placa: la foto salió borrosa.» Nunca dice que se rechazó. */
export function fraseDeLoPedido(
  pedidos: readonly { clave: string; motivo: string }[],
  v: VehiculoPedido,
  en: boolean,
): string {
  const partes = pedidos.map((p) => {
    const motivo = p.motivo.trim().replace(/[.\s]+$/, '');
    return `${nombrePieza(p.clave, v, en)}${motivo ? `: ${motivo}` : ''}`;
  });
  return `${en ? 'Send us again ' : 'Mándanos otra vez '}${partes.join('. ')}.`.replace(
    /\. (el|la|the) /g,
    (_t, a: string) => `. ${a.charAt(0).toUpperCase()}${a.slice(1)} `,
  );
}
