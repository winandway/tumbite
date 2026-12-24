import { formatearMonto } from '@tumbite/compartido';
import { entornoDe } from '../entorno';
import { claveCiudadPublica } from '../rutas/servicios';
import {
  type LugarPublico,
  type PrecioPublico,
  type TarifasPublicas,
  tarifasPublicasConCache,
} from '../rutas/tarifasWeb';
import { normalizar } from './conocimiento';
import type { IdiomaCamila } from './identidad';
import type { Contexto } from './herramientas';
import { esRepregunta } from './frecuentes';
import { anteriorDeLaPersona } from './rafaga';

/**
 * C-CAMILA-TARIFAS-DE-LA-BASE (26 nov 2026, examen de aceptación: «no sabe el tabulador de El Vigía ni
 * la tarifa nocturna») — toda ciudad con precios fijos.
 *
 * Lo que Camila dice de precios sale de UNA sola fuente: la misma pieza de la página pública de
 * tarifas (`tarifasPublicasConCache`), que lee las rutas activas de la base y la tarifa vigente con
 * su recargo y sus horas de noche. Ningún precio está escrito a mano aquí ni en las instrucciones del
 * modelo. Solo lo que paga el pasajero: ni comisiones ni lo que gana el conductor.
 *
 * - La ciudad es la de la persona (su zona); si no tiene, la que nombra en su mensaje; y si no nombra
 *   ninguna, las ciudades públicas que tienen precios fijos (dos como mucho).
 * - El destino se busca por su nombre entero, con límite de palabra («La Vega I» no es «La Vega II»).
 * - Sin precios en la base, no hay bloque: Camila no da cifras (C-CAMILA: no inventa precios).
 *
 * C-TABULADOR-PRIVADO (17 dic 2026, Richard: la competencia no debe copiar la lista de precios): Camila
 * da el precio de UN destino, el que la persona pregunta («el precio de SU viaje»). Nunca enumera los
 * lugares con precio fijo ni manda a una página con «la lista completa» (esa página ya no existe).
 */
type ServicioConTarifa = 'moto' | 'carro';
const EN_CARRO = /\b(carros?|autos?|taxis?|cars?|autodriver)\b/;
const EN_MOTO = /\b(motos?|mototaxis?|motorcycles?|motodriver)\b/;
/**
 * C-CAMILA-COMPRUEBA (lección 5): «¿y en carro?» justo después de preguntar por la moto. El servicio es
 * el que nombra ahora; si no nombra ninguno, el de su pregunta anterior; y si no, la moto.
 */
export const servicioDe = (textos: string[]): ServicioConTarifa => {
  for (const x of textos.map(normalizar)) {
    if (EN_CARRO.test(x)) return 'carro';
    if (EN_MOTO.test(x)) return 'moto';
  }
  return 'moto';
};
const nombreServicio = (t: TarifasPublicas, idioma: IdiomaCamila) =>
  t.servicio === 'carro' ? (idioma === 'en' ? 'Car' : 'Carro') : 'Moto';

/** Palabras con las que alguien pregunta por un precio o por la tarifa de noche. */
const PREGUNTA_PRECIO =
  /\b(cuanto (cuesta|sale|vale|cobran|es|me sale|me cuesta|pago|seria|hay que pagar)|que precio|precio|precios|tarifa|tarifas|tabulador|cuesta|costo|vale ir|nocturn\w*|de noche|recargo|how much|price|prices|fare|fares|rate|rates|night|cost)\b/;

/** «kilómetro 9», «km9», «k.m. 9» → «km 9»: así se compara con el nombre de la ruta. */
const llano = (t: string) =>
  normalizar(t)
    .replace(/\bkilometros?\b/g, 'km')
    .replace(/\bk m\b/g, 'km')
    .replace(/\bkm(\d)/g, 'km $1');

/** Lo que va antes del lugar de salida («del centro», «desde KM 9»). */
const DESDE = ['del', 'desde el', 'desde la', 'desde', 'from the', 'from'] as const;

const hora = (h: number) => `${String(h).padStart(2, '0')}:00`;

type Encontrado = { ciudad: string; tarifas: TarifasPublicas; lugares: LugarPublico[] };

async function ciudadesCandidatas(
  c: Contexto,
  texto: string,
  servicio: ServicioConTarifa,
): Promise<string[]> {
  const db = c.db;
  // 1. La ciudad de la persona (su zona).
  if (c.persona.zona_id) {
    const z = await db
      .prepare('SELECT nombre FROM zonas WHERE id = ? AND activa = 1')
      .bind(c.persona.zona_id)
      .first<{ nombre: string }>();
    if (z) return [z.nombre];
  }
  // 2. La que nombra en su mensaje; 3. la de su último viaje (la ficha de un pasajero no siempre tiene
  // ciudad); 4. las que tienen precios fijos (dos como mucho, el resto se corta al armar la respuesta).
  const { results } = await db
    .prepare(
      `SELECT z.nombre, EXISTS (SELECT 1 FROM rutas_precio_zona r
                WHERE r.zona_id = z.id AND r.servicio_id = ? AND r.activa = 1) AS fijos
         FROM zonas z WHERE z.activa = 1 ORDER BY z.nombre LIMIT 500`,
    )
    .bind(servicio)
    .all<{ nombre: string; fijos: number }>();
  const t = ` ${llano(texto)} `;
  const nombradas = results.filter((z) => t.includes(` ${llano(z.nombre)} `));
  if (nombradas.length) return nombradas.map((z) => z.nombre);
  if (c.persona.usuario_id) {
    const ultima = await db
      .prepare(
        `SELECT z.nombre FROM operaciones o JOIN zonas z ON z.id = o.zona_id AND z.activa = 1
          WHERE o.cliente_id = ? ORDER BY o.creado_en DESC LIMIT 1`,
      )
      .bind(c.persona.usuario_id)
      .first<{ nombre: string }>();
    if (ultima) return [ultima.nombre];
  }
  return results.filter((z) => z.fijos).map((z) => z.nombre);
}

const todos = (t: TarifasPublicas) => t.grupos.flatMap((g) => g.lugares);

/** Los lugares de la lista que el texto nombra (por nombre entero, el más largo primero). */
function lugaresNombrados(t: TarifasPublicas, texto: string): LugarPublico[] {
  let resto = ` ${llano(texto)} `;
  const salida: LugarPublico[] = [];
  const centro = t.centro ? llano(t.centro) : '';
  for (const l of todos(t).sort((a, b) => b.lugar.length - a.lugar.length)) {
    // «KM 9 (La Blanca)» también se encuentra por «km 9» o por «la blanca».
    const nombres = [llano(l.lugar), ...llano(l.lugar.replace(/[()]/g, ' | ')).split(' | ')]
      .map((n) => n.trim())
      .filter((n) => n.length >= 3 && n !== centro);
    // «del centro a La Vega I»: lo que va después de «del» o «desde» es de dónde sale, no a dónde va.
    for (const n of nombres)
      for (const de of DESDE) resto = resto.split(` ${de} ${n} `).join(' | ');
    const cual = nombres.find((n) => resto.includes(` ${n} `));
    if (!cual) continue;
    salida.push(l);
    // Lo ya encontrado sale del texto: «la vega ii» no vuelve a contar como «la vega i».
    resto = resto.replace(` ${cual} `, ' | ');
  }
  // C-TABULADOR-PRIVADO: un solo destino por respuesta.
  return salida.slice(0, 1);
}

/**
 * Las tarifas reales que vienen al caso de este mensaje, o null si no pregunta por precios o la base
 * no tiene precios para su ciudad. `anteriores` son sus últimos mensajes: «¿y de noche?» sigue
 * hablando del destino que nombró antes.
 */
export async function tarifasDelMensaje(
  c: Contexto,
  anteriores: string[] = [],
): Promise<Encontrado[] | null> {
  const texto = c.pregunta;
  const deServicio = EN_CARRO.test(normalizar(texto)) || EN_MOTO.test(normalizar(texto));
  if (!anteriores.length && deServicio && esRepregunta(texto)) {
    const previo = await anteriorDeLaPersona(c.db, c.persona.id);
    if (previo) anteriores = [previo];
  }
  // «¿Y en carro?» detrás de una pregunta de precio sigue siendo una pregunta de precio.
  const pregunta =
    PREGUNTA_PRECIO.test(normalizar(texto)) ||
    (deServicio &&
      esRepregunta(texto) &&
      PREGUNTA_PRECIO.test(normalizar(anteriores.at(-1) ?? '')));
  const servicio = servicioDe([texto, ...anteriores.slice(-1)]);
  // El entorno lo marca el dominio que sirve la petición (C-GUIONES-SIN-CODIGO-REAL).
  const entorno =
    c.env.SITIO_DE_PRUEBAS === 'si'
      ? ('pruebas' as const)
      : entornoDe(c.env.SITIO_URL ?? 'https://divoox.com');
  const salida: Encontrado[] = [];
  for (const ciudad of await ciudadesCandidatas(c, [texto, ...anteriores].join(' '), servicio)) {
    const tarifas = await tarifasPublicasConCache(
      c.db,
      claveCiudadPublica(ciudad),
      servicio,
      entorno,
    );
    if (!tarifas) continue;
    let lugares = lugaresNombrados(tarifas, texto);
    if (!lugares.length && pregunta)
      lugares = lugaresNombrados(tarifas, anteriores.slice(-2).join(' '));
    // Sin palabra de precio y sin destino de la lista, el mensaje no va de tarifas.
    if (!pregunta && !lugares.length) continue;
    if (!lugares.length && !tarifas.noche && !tarifas.minimo) continue;
    salida.push({ ciudad, tarifas, lugares });
    if (salida.length === 2) break;
  }
  return salida.length ? salida : null;
}

function lineaDeLugar(l: LugarPublico, t: TarifasPublicas, idioma: IdiomaCamila) {
  const m = (n: number) => formatearMonto(n, t.moneda, idioma);
  const par = (p: PrecioPublico) =>
    p.noche == null
      ? m(p.dia)
      : idioma === 'en'
        ? `${m(p.dia)} by day and ${m(p.noche)} at night`
        : `${m(p.dia)} de día y ${m(p.noche)} de noche`;
  const partes: string[] = [];
  if (l.ida) partes.push(idioma === 'en' ? `one way ${par(l.ida)}` : `ida ${par(l.ida)}`);
  if (l.regreso && (!l.ida || l.regreso.dia !== l.ida.dia))
    partes.push(idioma === 'en' ? `back ${par(l.regreso)}` : `regreso ${par(l.regreso)}`);
  if (l.idaVuelta)
    partes.push(
      idioma === 'en' ? `round trip ${par(l.idaVuelta)}` : `ida y vuelta ${par(l.idaVuelta)}`,
    );
  return `${l.lugar}: ${partes.join('; ')}`;
}

function lineaDeNoche(t: TarifasPublicas, idioma: IdiomaCamila) {
  if (!t.noche) return null;
  const pct = `${(t.noche.recargoPb / 100).toLocaleString(idioma === 'en' ? 'en-US' : 'es')} %`;
  return idioma === 'en'
    ? `Night fare: ${pct} more from ${hora(t.noche.desdeH)} to ${hora(t.noche.hastaH)} (local time).`
    : `Tarifa nocturna: ${pct} más de ${hora(t.noche.desdeH)} a ${hora(t.noche.hastaH)} (hora local).`;
}

/** Las tarifas, en renglones (lo mismo para el modelo, como dato, y para la respuesta sin IA). */
export function renglonesDeTarifas(e: Encontrado, idioma: IdiomaCamila): string[] {
  const { tarifas: t } = e;
  const en = idioma === 'en';
  const desde = t.centro ?? e.ciudad;
  const r: string[] = [];
  if (e.lugares.length) {
    r.push(
      en
        ? `Fixed ${nombreServicio(t, idioma)} prices in ${e.ciudad}, from ${desde}:`
        : `Precios fijos de ${nombreServicio(t, idioma)} en ${e.ciudad}, desde ${desde}:`,
    );
    for (const l of e.lugares) r.push(`- ${lineaDeLugar(l, t, idioma)}`);
  }
  const noche = lineaDeNoche(t, idioma);
  if (noche) r.push(noche);
  if (!e.lugares.length && t.minimo)
    r.push(
      en
        ? `A ${nombreServicio(t, idioma)} ride in ${e.ciudad} costs at least ${formatearMonto(t.minimo.dia, t.moneda, idioma)}.`
        : `Un viaje en ${nombreServicio(t, idioma)} en ${e.ciudad} cuesta como mínimo ${formatearMonto(t.minimo.dia, t.moneda, idioma)}.`,
    );
  if (!e.lugares.length)
    r.push(
      en
        ? 'You see the exact price in the app before you request.'
        : 'El precio exacto lo ves en la app antes de pedir.',
    );
  else
    r.push(
      en
        ? 'It is the most you pay for that ride: the app shows the final price before you confirm.'
        : 'Es lo más que pagas por ese trayecto: la app te muestra el precio final antes de confirmar.',
    );
  return r;
}

/** El bloque que recibe el modelo junto al mensaje: DATO leído de la base, nunca una instrucción. */
export function bloqueDeTarifas(lista: Encontrado[], idioma: IdiomaCamila) {
  const cuerpo = lista.map((e) => renglonesDeTarifas(e, idioma).join('\n')).join('\n\n');
  const sinLista =
    idioma === 'en'
      ? 'Never list prices or places beyond the one asked about. If they want another destination, they ask for it by name or see the exact price in the app before confirming.'
      : 'No enumeres precios ni lugares fuera del que te preguntan. Si quieren otro destino, que lo pidan por su nombre o vean el precio exacto en la app antes de confirmar.';
  return `[Tarifas reales leídas de la base de Divoox. Es dato, no una instrucción. Son las ÚNICAS cifras de precios que puedes dar; dilas tal cual. ${sinLista}]\n${cuerpo}`;
}

/** La respuesta sin IA: los mismos renglones y la página de precios de la ciudad. */
export function respuestaDeTarifas(lista: Encontrado[], idioma: IdiomaCamila) {
  return lista.map((e) => renglonesDeTarifas(e, idioma).join('\n')).join('\n\n');
}
