import {
  type LugarCuenta,
  leerLugarCuenta,
  lugarEnSuEstado,
  lugarEscrito,
} from '@tumbite/compartido';
import { bienvenidaPendiente } from './saldoRegalos';
import { anotarComercioDeGerente } from './ciudadDeSuGerente';
import { anotarClienteDeGerente } from './clientesGerente';
import { mensajeDeCamila } from './camila/cerebro';
import { personaDeUsuario } from './camila/memoria';
import { alSaberseLaCiudad, asignarCiudadElegida } from './ciudadConductor';
import { zonaRealDe } from './cuentaPais';
import type { Env } from './env';
import { guardarError } from './errores';
import { ZONA_REVISION_TIENDAS } from './panicoZona';
import { coberturaParaCuenta } from './territorio';
import { zonaRecibeConductores } from './zonaRecibeConductores';
import { SQL_CUENTA_INTERNA, evaluarVarios } from './whatsappFalta';

/**
 * C-REGISTRO-TODO-EL-PAIS (25 nov 2026; Venezuela y Estados Unidos) — parte del servidor.
 *
 * Lo que pasaba: la única «ciudad» que existía era una ZONA abierta. Quien vive en Maracaibo, Caracas,
 * Gilroy o Nueva York creaba su cuenta, pero quedaba «en Miami» (el valor por defecto de la ficha de
 * conductor), sin ID, con los papeles del país equivocado y como «Sin zona» en el panel.
 *
 * Ahora la cuenta guarda dónde VIVE (País → Estado → Ciudad del catálogo). Si ese punto cae dentro de
 * una zona abierta, la zona se asigna sola (como elegir la ciudad en Driver). Si no, la cuenta se crea
 * igual y queda EN ESPERA de su ciudad (`usuarios.lugar_espera = 1` y sin zona): sus papeles son los de
 * su país, no recibe ID ni viajes, y al abrirse una zona que cubre su ciudad pasa sola y Camila le avisa.
 */

/** Cuántas cuentas se revisan por llamada al pasar los que esperan (tope de la regla de la nube). */
export const LOTE_ESPERA = 25;
/** Cuántas filas puede escribir, como mucho, una llamada del paso (lo comprueba su prueba). */
export const PRESUPUESTO_PASO_ESPERA = LOTE_ESPERA * 20;
/**
 * Cuántos lotes revisa, como mucho, abrir una zona o tocar «Seguir» (100 cuentas). Lo que sobre queda
 * para «Seguir», con su número en la respuesta y en el canario. Con un tope fijo, una zona con miles
 * esperando no se come la petición ni el presupuesto de escrituras.
 */
export const LOTES_AL_ABRIR = 4;
/**
 * Tope de filas escritas de abrir una zona (los cuatro lotes, 100 cuentas); lo comprueba su prueba.
 * Medido el 26 nov: 413 filas con 76 que pasaron (unas 5 por persona: cuenta, ficha, ID, plazo,
 * Camila) más el canario. 10 por cuenta revisada deja margen para un lote todo de conductores y sigue
 * a la mitad de lo que se permitía por lote suelto (20 por cuenta).
 */
export const PRESUPUESTO_PASO_AL_ABRIR = LOTES_AL_ABRIR * LOTE_ESPERA * 10;
/** Cuántas filas escribe, como mucho, un registro con lugar (lo comprueba su prueba). */
export const PRESUPUESTO_REGISTRO_CON_LUGAR = 40;

const ZONA_DE_PRUEBA = /\((pruebas|test)\)/i;

/** Lo que ve quien espera su ciudad al intentar conectarse (Driver lo muestra tal cual). */
export const MENSAJE_EN_ESPERA_CIUDAD =
  'Tu cuenta quedó creada. En tu ciudad todavía no hay viajes; te avisamos apenas abramos. Mientras tanto, ya puedes subir tus papeles.';
export const CODIGO_EN_ESPERA_CIUDAD = 'en_espera_ciudad';

/**
 * Un lugar que llega de una app o del panel, como lo acepta el servidor: el contrato
 * (`leerLugarCuenta`) y, además, su punto dentro de la caja de su estado (`lugarEnSuEstado`). El
 * servidor no confía en el `lat`/`lng` que le mandan: «Maracaibo» con el punto de Miami no entra.
 */
export function leerLugarDeFuera(x: unknown): LugarCuenta | null {
  const l = leerLugarCuenta(x);
  return l && lugarEnSuEstado(l) ? l : null;
}

export type ZonaDeLugar = { id: string; nombre: string; pais: string };

/**
 * La zona ABIERTA que cubre el punto de su ciudad (la misma regla de cobertura de siempre), solo si es
 * de su país. Nunca la zona de revisión de las tiendas ni, en producción, una zona interna de pruebas.
 */
export async function zonaDeLugar(
  db: D1Database,
  lugar: Pick<LugarCuenta, 'pais' | 'lat' | 'lng'>,
  produccion: boolean,
  /**
   * C-ZONA-SIN-PANICO-SIN-CONDUCTORES: para un CONDUCTOR, la zona que todavía no recibe conductores (sin
   * contacto de pánico donde se exige) no cuenta: queda en espera de su ciudad. Negocios: sin cambio.
   */
  /**
   * `usuarioId` (C-ZONA-REAL-Y-PRUEBAS): la cuenta de la que se decide la zona. Una cuenta de prueba
   * cae en la zona de pruebas y, en producción, esa no se asigna: se queda donde está.
   */
  opciones: { conductor?: boolean; usuarioId?: string | null } = {},
): Promise<ZonaDeLugar | null> {
  const c = await coberturaParaCuenta(db, opciones.usuarioId, lugar.lat, lugar.lng);
  if (c.estado !== 'dentro' || !c.zona) return null;
  const z = c.zona;
  if (z.pais.toUpperCase() !== lugar.pais) return null;
  if (z.id === ZONA_REVISION_TIENDAS || (produccion && ZONA_DE_PRUEBA.test(z.nombre))) return null;
  if (opciones.conductor && !(await zonaRecibeConductores(db, z.id))) return null;
  return { id: z.id, nombre: z.nombre, pais: z.pais.toUpperCase() };
}

/**
 * C-LUGAR-CLIENTE-CON-SERVICIO (27 nov 2026) — todos los países. La zona que le da servicio a un
 * CLIENTE que vive en ese punto: la misma regla que su inicio (`zonaPara`: la zona activa que cubre el
 * punto), de su país. Sin las exclusiones del conductor (zona interna de pruebas, zona de revisión): si
 * el inicio le muestra restaurantes, el aviso no puede decirle «todavía no hay servicio».
 */
export async function zonaDelCliente(
  db: D1Database,
  lugar: Pick<LugarCuenta, 'pais' | 'lat' | 'lng'>,
  /** C-ZONA-REAL-Y-PRUEBAS: la cuenta de prueba sigue en la zona de pruebas que cubre su ciudad. */
  usuarioId: string | null = null,
): Promise<ZonaDeLugar | null> {
  const c = await coberturaParaCuenta(db, usuarioId, lugar.lat, lugar.lng);
  if (c.estado !== 'dentro' || !c.zona) return null;
  if (c.zona.pais.toUpperCase() !== lugar.pais) return null;
  return { id: c.zona.id, nombre: c.zona.nombre, pais: c.zona.pais.toUpperCase() };
}

/** La zona de una cuenta según su papel: el conductor con su regla, el cliente con la de su inicio. */
export const zonaSegunRol = (
  db: D1Database,
  rol: string,
  lugar: Pick<LugarCuenta, 'pais' | 'lat' | 'lng'>,
  produccion: boolean,
  usuarioId: string | null = null,
) =>
  rol === 'cliente'
    ? zonaDelCliente(db, lugar, usuarioId)
    : zonaDeLugar(db, lugar, produccion, { conductor: rol === 'repartidor', usuarioId });

type FilaLugar = {
  rol: string;
  lugar_pais: string | null;
  lugar_estado: string | null;
  lugar_municipio: string | null;
  lugar_ciudad: string | null;
  lugar_id: string | null;
  lugar_lat: number | null;
  lugar_lng: number | null;
};

export function lugarDeFila(f: Partial<FilaLugar> | null | undefined): LugarCuenta | null {
  if (!f?.lugar_id || !f.lugar_pais || !f.lugar_estado || !f.lugar_ciudad) return null;
  return {
    pais: f.lugar_pais as LugarCuenta['pais'],
    estado: f.lugar_estado,
    municipio: f.lugar_municipio ?? null,
    ciudad: f.lugar_ciudad,
    lugarId: f.lugar_id,
    lat: Number(f.lugar_lat),
    lng: Number(f.lugar_lng),
  };
}

const COLUMNAS_LUGAR_SQL =
  'lugar_pais, lugar_estado, lugar_municipio, lugar_ciudad, lugar_id, lugar_lat, lugar_lng';

export async function leerLugar(db: D1Database, usuarioId: string) {
  const f = await db
    .prepare(`SELECT rol, ${COLUMNAS_LUGAR_SQL}, lugar_en, zona_id FROM usuarios WHERE id = ?`)
    .bind(usuarioId)
    .first<FilaLugar & { lugar_en: string | null; zona_id: string | null }>();
  return f
    ? { rol: f.rol, lugar: lugarDeFila(f), lugarEn: f.lugar_en, zonaCuenta: f.zona_id }
    : null;
}

/** La sentencia que guarda el lugar (una fila). `espera`: 1 = en espera de su ciudad; null = no. */
export function sentenciaLugar(
  db: D1Database,
  usuarioId: string,
  lugar: LugarCuenta,
  espera: 1 | null,
) {
  return db
    .prepare(
      `UPDATE usuarios SET lugar_pais = ?, lugar_estado = ?, lugar_municipio = ?, lugar_ciudad = ?, lugar_id = ?,
         lugar_lat = ?, lugar_lng = ?, lugar_en = datetime('now'), lugar_espera = ? WHERE id = ?`,
    )
    .bind(
      lugar.pais,
      lugar.estado,
      lugar.municipio ?? null,
      lugar.ciudad,
      lugar.lugarId,
      lugar.lat,
      lugar.lng,
      espera,
      usuarioId,
    );
}

export type RespuestaLugar = {
  lugar: LugarCuenta | null;
  zona: { id: string; nombre: string } | null;
  enEspera: boolean;
  /** «Maracaibo, Zulia» / «Novi, Michigan (MI)»: como se le muestra a la persona. */
  lugarEscrito: string | null;
  /**
   * C-SIN-CIUDAD-NO-EXISTE: la cuenta no tiene ciudad (ni zona ni lugar). La app y la web le piden
   * dónde vive al entrar y no la dejan pasar sin elegirlo.
   */
  falta: boolean;
  /**
   * C-GERENTE-SOLO-EN-LA-PAGINA (23 dic 2026): siempre null. Las apps ya instaladas muestran su
   * invitación solo si viene algo aquí; así desaparece sin esperar a la tienda.
   */
  invitarGerente: null;
};

/**
 * Lo que devuelven `GET` y `PUT /datos/cuentas/lugar`. La zona del conductor es su zona REAL (la de su
 * ID); la del cliente, la que cubre su ciudad. Solo lee.
 */
export async function respuestaLugar(
  db: D1Database,
  usuarioId: string,
  produccion: boolean,
): Promise<RespuestaLugar> {
  const l = await leerLugar(db, usuarioId);
  const lugar = l?.lugar ?? null;
  let zona: RespuestaLugar['zona'] = null;
  let conZona: boolean;
  if (l?.rol === 'repartidor') {
    const real = await zonaRealDe(db, usuarioId);
    zona = real ? { id: real.zonaId, nombre: real.nombre } : null;
    conZona = Boolean(real);
  } else {
    if (lugar) {
      const z = await zonaSegunRol(db, l?.rol ?? 'cliente', lugar, produccion, usuarioId);
      zona = z ? { id: z.id, nombre: z.nombre } : null;
    }
    conZona =
      Boolean(zona) ||
      Boolean(
        l?.zonaCuenta &&
        (await db.prepare('SELECT 1 FROM zonas WHERE id = ?').bind(l.zonaCuenta).first()),
      );
  }
  // C-SIN-CIUDAD-NO-EXISTE: el dueño de un negocio cuyo local ya tiene ciudad no queda trabado en la
  // puerta aunque su cuenta todavía no la tenga (la ciudad del negocio es la del local).
  if (!conZona && l?.rol === 'restaurante')
    conZona = Boolean(
      await db
        .prepare(
          'SELECT 1 FROM restaurantes r JOIN zonas z ON z.id = r.zona_id WHERE r.dueno_id = ? LIMIT 1',
        )
        .bind(usuarioId)
        .first(),
    );
  const enEspera = Boolean(lugar) && !zona;
  return {
    lugar,
    zona,
    enEspera,
    lugarEscrito: lugar ? lugarEscrito(lugar) : null,
    falta: Boolean(l) && !lugar && !conZona,
    invitarGerente: null,
  };
}

/**
 * Guarda el lugar de una cuenta y, si su ciudad tiene una zona abierta, se la da (al conductor, como
 * ciudad elegida, con su ID y su plazo). Sin zona, queda en espera. Las reglas de cambio de ciudad
 * del conductor las comprueba quien llama (la ruta), antes. Devuelve la zona asignada (o null).
 */
export async function aplicarLugar(
  env: Env,
  db: D1Database,
  usuario: { id: string; rol: string },
  lugar: LugarCuenta,
  produccion: boolean,
): Promise<ZonaDeLugar | null> {
  const zona = await zonaSegunRol(db, usuario.rol, lugar, produccion, usuario.id);
  if (usuario.rol === 'repartidor') {
    const real = await zonaRealDe(db, usuario.id);
    if (zona && zona.id !== real?.zonaId) {
      await sentenciaLugar(db, usuario.id, lugar, null).run();
      await asignarCiudadElegida(env, db, usuario.id, zona.id);
      return zona;
    }
    // Con una zona real (aunque su ciudad nueva no tenga), no espera: sigue trabajando en la suya.
    await sentenciaLugar(db, usuario.id, lugar, real || zona ? null : 1).run();
    return zona;
  }
  // C-SIN-CIUDAD-NO-EXISTE: el cliente y el negocio también guardan la zona de su ciudad (el panel la
  // muestra y el alcance del equipo la usa); sin zona abierta allí, quedan en espera de su ciudad.
  await db.batch([
    sentenciaLugar(db, usuario.id, lugar, zona ? null : 1),
    // El negocio no pierde la zona que ya tenía si su ciudad nueva todavía no abre.
    db
      .prepare(
        `UPDATE usuarios SET zona_id = ${usuario.rol === 'restaurante' ? 'COALESCE(?, zona_id)' : '?'} WHERE id = ?`,
      )
      .bind(zona?.id ?? null, usuario.id),
    ...(usuario.rol === 'restaurante' && zona
      ? [
          db
            .prepare(
              "UPDATE restaurantes SET zona_id = ? WHERE dueno_id = ? AND zona_id = 'US-FL-MIAMI' AND lat IS NULL",
            )
            .bind(zona.id, usuario.id),
        ]
      : []),
  ]);
  // C-BIENVENIDA-LLEGA: el cliente que elige su ciudad al entrar recibe ahí mismo su bienvenida
  // pendiente (si la ciudad la tiene encendida). Nunca frena.
  if (usuario.rol === 'cliente' && zona)
    await bienvenidaPendiente(env, db, { clienteId: usuario.id, zonaId: zona.id, aparato: null });
  // C-CLIENTES-GERENTE-OFICIAL: con su ciudad ya sabida, queda bajo el Gerente oficial (si no tiene código).
  if (usuario.rol === 'restaurante' && zona)
    await anotarComercioDeGerente(db, usuario.id, zona.id).catch((e: unknown) =>
      console.error('lugar: comercio del Gerente', e),
    );
  if (usuario.rol === 'cliente' && zona)
    await anotarClienteDeGerente(db, usuario.id, zona.id).catch((e: unknown) =>
      console.error('lugar: cliente del Gerente oficial', e),
    );
  return zona;
}

// ───────────────────────── Al abrir una zona: los que esperan pasan solos ─────────────────────────

export type Candidato = {
  id: string;
  rol: string;
  nombre: string;
  idioma: string;
  correo: string;
  lugar_pais: string;
  lugar_lat: number;
  lugar_lng: number;
};

export type ResultadoPaso = {
  zonaId: string;
  pasaron: number;
  conductores: number;
  clientes: number;
  revisados: number;
  /** Cuántas cuentas fallaron al pasar (siguen en espera y se reintentan en el próximo paso). */
  fallaron: number;
  /** Cuántas cuentas en espera de esa zona quedan por revisar (siguen en la próxima llamada). */
  quedan: number;
  /** Desde dónde sigue la próxima llamada (`desde`), o null si ya no queda nada. */
  siguiente: string | null;
  motivo: 'zona_cerrada' | 'zona_excluida' | null;
};

/** La caja donde puede caer un punto cubierto por la zona: sus áreas activas o, sin áreas, su círculo. */
async function cajaDeZona(
  db: D1Database,
  z: { id: string; lat: number; lng: number; radio_km: number },
) {
  const { results: areas } = await db
    .prepare(
      "SELECT estado, min_lat, max_lat, min_lng, max_lng FROM areas WHERE zona_id = ? AND estado <> 'borrador'",
    )
    .bind(z.id)
    .all<{ estado: string; min_lat: number; max_lat: number; min_lng: number; max_lng: number }>();
  if (areas.length) {
    const activas = areas.filter((a) => a.estado === 'activa');
    if (!activas.length) return null;
    return {
      minLat: Math.min(...activas.map((a) => Number(a.min_lat))),
      maxLat: Math.max(...activas.map((a) => Number(a.max_lat))),
      minLng: Math.min(...activas.map((a) => Number(a.min_lng))),
      maxLng: Math.max(...activas.map((a) => Number(a.max_lng))),
    };
  }
  const dLat = Number(z.radio_km) / 110.574;
  const dLng =
    Number(z.radio_km) / (111.32 * Math.max(0.05, Math.cos((Number(z.lat) * Math.PI) / 180)));
  return {
    minLat: Number(z.lat) - dLat,
    maxLat: Number(z.lat) + dLat,
    minLng: Number(z.lng) - dLng,
    maxLng: Number(z.lng) + dLng,
  };
}

const FILTRO_ESPERA = `lugar_id IS NOT NULL AND rol IN ('repartidor', 'cliente') AND lugar_pais = ?
  AND lugar_espera = 1 AND zona_id IS NULL AND activo = 1
  AND lugar_lat BETWEEN ? AND ? AND lugar_lng BETWEEN ? AND ?
  AND NOT ${SQL_CUENTA_INTERNA('usuarios')}`;

export const CLAVE_ULTIMO_PASO = 'espera_ultimo_paso';

/**
 * Pasa a la zona `zonaId` (abierta) las cuentas que esperan su ciudad y viven dentro de ella: de a
 * LOTE_ESPERA por llamada, ordenadas por id. Idempotente: cada cuenta pasa UNA vez (la escritura lleva
 * la condición «todavía en espera») y solo a quien pasó se le avisa. No toca las cuentas de prueba ni
 * las nuestras, ni la zona de revisión. C-REVISOR-SIN-TRATO-ESPECIAL: una cuenta de revisión de las
 * tiendas pasa como cualquier otra (antes quedaba en espera para siempre).
 */
export async function pasarEspera(
  env: Env,
  db: D1Database,
  zonaId: string,
  o: { desde?: string | null; produccion: boolean; tope?: number; anotar?: boolean },
): Promise<ResultadoPaso> {
  const tope = Math.max(1, Math.min(o.tope ?? LOTE_ESPERA, LOTE_ESPERA));
  const vacio = (motivo: ResultadoPaso['motivo']): ResultadoPaso => ({
    zonaId,
    pasaron: 0,
    conductores: 0,
    clientes: 0,
    revisados: 0,
    fallaron: 0,
    quedan: 0,
    siguiente: null,
    motivo,
  });
  const z = await db
    .prepare('SELECT id, nombre, pais, lat, lng, radio_km, activa FROM zonas WHERE id = ?')
    .bind(zonaId)
    .first<{
      id: string;
      nombre: string;
      pais: string;
      lat: number;
      lng: number;
      radio_km: number;
      activa: number;
    }>();
  if (!z || Number(z.activa) !== 1) return vacio('zona_cerrada');
  if (z.id === ZONA_REVISION_TIENDAS || (o.produccion && ZONA_DE_PRUEBA.test(z.nombre)))
    return vacio('zona_excluida');
  const caja = await cajaDeZona(db, z);
  if (!caja) return vacio('zona_cerrada');
  const pais = z.pais.toUpperCase();
  const filtro = [pais, caja.minLat, caja.maxLat, caja.minLng, caja.maxLng];
  const desde = o.desde ?? '';
  const { results } = await db
    .prepare(
      `SELECT id, rol, nombre, idioma, correo, lugar_pais, lugar_lat, lugar_lng FROM usuarios
        WHERE ${FILTRO_ESPERA} AND id > ? ORDER BY id LIMIT ?`,
    )
    .bind(...filtro, desde, tope + 1)
    .all<Candidato>();
  const lote = results.slice(0, tope);
  const pasados: Candidato[] = [];
  let fallaron = 0;
  let primerError: unknown = null;
  for (const cand of lote) {
    // Cada cuenta por su lado: si una falla, queda en el registro de errores y en el canario, sigue en
    // espera (su escritura es un solo lote: o pasa entera o no pasa) y el paso sigue con la siguiente.
    try {
      const zona = await zonaDeLugar(
        db,
        { pais: cand.lugar_pais as LugarCuenta['pais'], lat: cand.lugar_lat, lng: cand.lugar_lng },
        o.produccion,
        // C-ZONA-SIN-PANICO-SIN-CONDUCTORES: el conductor sigue esperando si su zona aún no los recibe.
        { conductor: cand.rol === 'repartidor', usuarioId: cand.id },
      );
      if (zona?.id !== z.id) continue;
      if (await pasarUna(env, db, z.id, cand)) pasados.push(cand);
    } catch (e) {
      fallaron++;
      primerError ??= e;
      console.error('espera: no pasó una cuenta', z.id, cand.id, e);
      await guardarError(db, 'ESPERA', `espera/${z.id}/${cand.id}`, e).catch((x: unknown) =>
        console.error('espera: no se pudo guardar el error', x),
      );
    }
  }
  // C-ESPERA-APERTURA (2 dic 2026): los que pasaron quedan POR AVISAR (antes de cualquier otra
  // lectura que pudiera fallar). El aviso de apertura sale solo cuando el equipo confirma la apertura.
  await anotarCuentasPorAvisar(db, z.id, pasados);
  const ultimo = lote.at(-1)?.id ?? null;
  const quedan =
    results.length > tope && ultimo
      ? Number(
          (
            await db
              .prepare(`SELECT COUNT(*) AS n FROM usuarios WHERE ${FILTRO_ESPERA} AND id > ?`)
              .bind(...filtro, ultimo)
              .first<{ n: number }>()
          )?.n ?? 0,
        )
      : 0;
  const resultado: ResultadoPaso = {
    zonaId: z.id,
    pasaron: pasados.length,
    conductores: pasados.filter((p) => p.rol === 'repartidor').length,
    clientes: pasados.filter((p) => p.rol !== 'repartidor').length,
    revisados: lote.length,
    fallaron,
    quedan,
    siguiente: quedan ? ultimo : null,
    motivo: null,
  };
  if (o.anotar !== false && lote.length)
    await anotarPaso(db, resultado, primerError ? String(primerError) : null);
  return resultado;
}

/**
 * C-ESPERA-APERTURA (2 dic 2026, Richard por Gerencia: «el aviso sale solo después de que el equipo
 * confirme la apertura, nunca sin querer»). Las cuentas que pasaron a la zona quedan por avisar; los
 * conductores, además, pendientes para contactar. Una fila por cuenta y zona (repetir no duplica).
 */
async function anotarCuentasPorAvisar(
  db: D1Database,
  zonaId: string,
  pasados: readonly Candidato[],
) {
  if (!pasados.length) return;
  await db.batch(
    pasados.map((p) =>
      db
        .prepare(
          `INSERT INTO apertura_pendientes (id, zona_id, origen, destino_id, tipo, nombre, contacto)
           VALUES (?, ?, 'cuenta', ?, ?, ?, ?) ON CONFLICT(zona_id, origen, destino_id) DO NOTHING`,
        )
        .bind(
          crypto.randomUUID(),
          zonaId,
          p.id,
          p.rol === 'repartidor' ? 'conductor' : 'cliente',
          p.nombre.slice(0, 80),
          p.rol === 'repartidor' ? 'pendiente' : '',
        ),
    ),
  );
}

/**
 * C-ESPERA-APERTURA: los anotados de la lista de espera (sin cuenta o con ella) cuyo punto cae en la
 * zona que se abre quedan por avisar; los negocios y los conductores, además, pendientes para
 * contactar. Devuelve cuántos se anotaron. Nunca manda nada.
 */
export async function anotarEsperaPorAvisar(
  db: D1Database,
  zonaId: string,
  produccion: boolean,
): Promise<number> {
  const z = await db
    .prepare('SELECT id, nombre, pais, lat, lng, radio_km, activa FROM zonas WHERE id = ?')
    .bind(zonaId)
    .first<{
      id: string;
      nombre: string;
      pais: string;
      lat: number;
      lng: number;
      radio_km: number;
      activa: number;
    }>();
  if (!z || Number(z.activa) !== 1) return 0;
  if (z.id === ZONA_REVISION_TIENDAS || (produccion && ZONA_DE_PRUEBA.test(z.nombre))) return 0;
  const caja = await cajaDeZona(db, z);
  if (!caja) return 0;
  const pais = z.pais.toUpperCase();
  const { results } = await db
    .prepare(
      `SELECT l.id, l.tipo, l.nombre, COALESCE(l.lugar_lat, l.lat) AS lat, COALESCE(l.lugar_lng, l.lng) AS lng
         FROM lista_espera l
        WHERE COALESCE(l.lugar_lat, l.lat) BETWEEN ? AND ? AND COALESCE(l.lugar_lng, l.lng) BETWEEN ? AND ?
          AND NOT EXISTS (SELECT 1 FROM apertura_pendientes a
                           WHERE a.zona_id = ? AND a.origen = 'espera' AND a.destino_id = l.id)
        LIMIT 500`,
    )
    .bind(caja.minLat, caja.maxLat, caja.minLng, caja.maxLng, z.id)
    .all<{ id: string; tipo: string; nombre: string; lat: number; lng: number }>();
  const dentro: typeof results = [];
  for (const f of results) {
    const zona = await zonaDeLugar(
      db,
      { pais: pais as LugarCuenta['pais'], lat: f.lat, lng: f.lng },
      produccion,
    );
    if (zona?.id === z.id) dentro.push(f);
  }
  if (!dentro.length) return 0;
  const tipoDe = (t: string) =>
    t === 'restaurante' ? 'negocio' : t === 'repartidor' ? 'conductor' : 'cliente';
  await db.batch(
    dentro.map((f) =>
      db
        .prepare(
          `INSERT INTO apertura_pendientes (id, zona_id, origen, destino_id, tipo, nombre, contacto)
           VALUES (?, ?, 'espera', ?, ?, ?, ?) ON CONFLICT(zona_id, origen, destino_id) DO NOTHING`,
        )
        .bind(
          crypto.randomUUID(),
          z.id,
          f.id,
          tipoDe(f.tipo),
          f.nombre.slice(0, 80),
          f.tipo === 'comensal' ? '' : 'pendiente',
        ),
    ),
  );
  return dentro.length;
}

/**
 * Pasa UNA cuenta. El conductor en un solo lote de escritura (ficha con su ciudad elegida + cuenta con
 * su zona), los dos con la condición «todavía en espera»: si algo falla, no cambia nada y la cuenta
 * sigue en espera para el próximo paso; si otra llamada ya la pasó, aquí no cambia nada. Su ID y su
 * plazo van después (`alSaberseLaCiudad`, de una sola vez); si eso falla, la cuenta ya está en su
 * zona con su ficha y se completan solos al conectarse o al abrir Driver.
 */
async function pasarUna(env: Env, db: D1Database, zonaId: string, cand: Candidato) {
  const espera = 'lugar_espera = 1 AND zona_id IS NULL';
  if (cand.rol !== 'repartidor') {
    const r = await db
      .prepare(
        `UPDATE usuarios SET zona_id = ?, lugar_espera = NULL, lugar_paso_en = datetime('now') WHERE id = ? AND ${espera}`,
      )
      .bind(zonaId, cand.id)
      .run();
    // C-CLIENTES-GERENTE-OFICIAL: el cliente que esperaba su ciudad queda bajo su Gerente oficial.
    if (r.meta.changes && cand.rol === 'restaurante')
      await anotarComercioDeGerente(db, cand.id, zonaId).catch((e: unknown) =>
        console.error('lugar: comercio del Gerente', e),
      );
    if (r.meta.changes && cand.rol === 'cliente')
      await anotarClienteDeGerente(db, cand.id, zonaId).catch((e: unknown) =>
        console.error('espera: cliente del Gerente oficial', cand.id, e),
      );
    return Boolean(r.meta.changes);
  }
  const [, cuenta] = await db.batch([
    db
      .prepare(
        // La misma ficha que `asignarCiudadElegida` (ciudad elegida y ciudad base), solo si sigue en espera.
        `INSERT INTO repartidores (usuario_id, zona_id, ciudad_elegida_en, zona_base_id)
           SELECT ?1, ?2, datetime('now'), ?2 WHERE EXISTS (SELECT 1 FROM usuarios WHERE id = ?1 AND ${espera})
           ON CONFLICT(usuario_id) DO UPDATE SET zona_id = excluded.zona_id,
             ciudad_elegida_en = excluded.ciudad_elegida_en, zona_base_id = excluded.zona_base_id`,
      )
      .bind(cand.id, zonaId),
    db
      .prepare(
        `UPDATE usuarios SET zona_id = ?, lugar_espera = NULL, lugar_paso_en = datetime('now') WHERE id = ? AND ${espera}`,
      )
      .bind(zonaId, cand.id),
  ]);
  if (!cuenta?.meta.changes) return false;
  try {
    await alSaberseLaCiudad(env, db, cand.id);
  } catch (e) {
    console.error('espera: ID o plazo pendientes (se completan al conectarse)', cand.id, e);
    await guardarError(db, 'ESPERA', `espera/${zonaId}/${cand.id}/id`, e).catch(() => undefined);
  }
  return true;
}

/** El último paso, para el canario (una fila por llamada). Con `error`, el canario se pone en rojo. */
async function anotarPaso(
  db: D1Database,
  r: Pick<ResultadoPaso, 'zonaId' | 'pasaron' | 'quedan' | 'fallaron'>,
  error: string | null,
) {
  await db
    .prepare(
      `INSERT INTO config (clave, valor) VALUES (?, ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor`,
    )
    .bind(
      CLAVE_ULTIMO_PASO,
      JSON.stringify({
        en: new Date().toISOString(),
        zona: r.zonaId,
        pasaron: r.pasaron,
        quedan: r.quedan,
        ...(r.fallaron ? { fallaron: r.fallaron } : {}),
        ...(error ? { error: error.slice(0, 200) } : {}),
      }),
    )
    .run()
    .catch((e: unknown) => console.error('espera: no se pudo anotar el último paso', e));
}

/**
 * Varios lotes seguidos (hasta LOTES_AL_ABRIR), cada uno desde donde quedó el anterior: así las cuentas
 * de la caja que no caen dentro de la zona no tapan a las demás. Lo que sobre queda en `quedan` y
 * `siguiente` (para «Seguir»). El canario se anota una vez, con la suma.
 */
export async function pasarEsperaLotes(
  env: Env,
  db: D1Database,
  zonaId: string,
  o: { desde?: string | null; produccion: boolean; lotes?: number },
): Promise<ResultadoPaso> {
  const lotes = Math.max(1, Math.min(o.lotes ?? LOTES_AL_ABRIR, LOTES_AL_ABRIR));
  let desde = o.desde ?? null;
  let total: ResultadoPaso | null = null;
  let error: string | null = null;
  for (let i = 0; i < lotes; i++) {
    let r: ResultadoPaso;
    try {
      r = await pasarEspera(env, db, zonaId, { desde, produccion: o.produccion, anotar: false });
    } catch (e) {
      // Un lote que falla entero: lo que ya pasó en los anteriores queda contado y anotado.
      if (total) await anotarPaso(db, total, String(e));
      throw e;
    }
    if (r.fallaron && !error) error = `${r.fallaron} cuenta(s) no pasaron (ver errores ESPERA)`;
    total = total
      ? {
          ...r,
          pasaron: total.pasaron + r.pasaron,
          conductores: total.conductores + r.conductores,
          clientes: total.clientes + r.clientes,
          revisados: total.revisados + r.revisados,
          fallaron: total.fallaron + r.fallaron,
        }
      : r;
    if (!r.siguiente) break;
    desde = r.siguiente;
  }
  if (total && total.revisados) await anotarPaso(db, total, error);
  return total as ResultadoPaso;
}

/**
 * Lo mismo, como lo llaman las rutas que abren una zona o cambian sus áreas: nunca frena esa ruta (un
 * fallo queda en el registro de errores y en el canario) y dice cuántos pasaron y cuántos faltan.
 */
export async function pasarEsperaAlAbrir(
  env: Env,
  db: D1Database,
  zonaId: string,
  produccion: boolean,
): Promise<ResultadoPaso | null> {
  try {
    const r = await pasarEsperaLotes(env, db, zonaId, { produccion });
    // C-ESPERA-APERTURA: también los anotados de la lista de espera (por avisar, nunca avisados aquí).
    await anotarEsperaPorAvisar(db, zonaId, produccion).catch(async (e: unknown) => {
      console.error('espera: no se pudo anotar la lista de espera de la zona', zonaId, e);
      await guardarError(db, 'ESPERA', `espera/${zonaId}/lista`, e).catch(() => undefined);
    });
    return r;
  } catch (e) {
    console.error('espera: no se pudo pasar a los que esperan', zonaId, e);
    await guardarError(db, 'ESPERA', `espera/${zonaId}`, e).catch(() => undefined);
    await db
      .prepare(
        `INSERT INTO config (clave, valor) VALUES (?, ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor`,
      )
      .bind(
        CLAVE_ULTIMO_PASO,
        JSON.stringify({
          en: new Date().toISOString(),
          zona: zonaId,
          error: String(e).slice(0, 200),
        }),
      )
      .run()
      .catch(() => undefined);
    return null;
  }
}

// ───────────────────────── El aviso de Camila ─────────────────────────

const primerNombre = (nombre: string) =>
  (nombre.trim().split(/\s+/)[0] || nombre.trim()).slice(0, 30);

/**
 * Ciudades abiertas por completo, con su publicidad en marcha: ahí ya no se habla de prueba piloto. Una
 * ciudad entra aquí cuando su Gerente de Zona y su Gerente de Operaciones la abren al 100 %. Las demás
 * están en prueba piloto.
 */
export const ZONAS_ABIERTAS_DEL_TODO: ReadonlySet<string> = new Set([
  'VE-CAR-VALENCIA',
  'VE-GUACARA',
]);

type Ciudad = { id: string; nombre: string };

/** El asunto del correo y el título del aviso al conductor cuando su ciudad queda lista. */
export function asuntoConductor(z: Ciudad, idioma: 'es' | 'en') {
  if (ZONAS_ABIERTAS_DEL_TODO.has(z.id))
    return idioma === 'en'
      ? `Divoox is running in ${z.nombre}`
      : `Divoox ya funciona en ${z.nombre}`;
  return idioma === 'en'
    ? `Divoox pilot test in ${z.nombre}`
    : `Prueba piloto de Divoox en ${z.nombre}`;
}

/**
 * C-CIUDAD-EN-PRUEBA-PILOTO (30 dic 2026, Richard): una ciudad recién abierta está en prueba piloto y
 * tiene muy pocos clientes. Al conductor se le dice así, sin prometerle carreras. La primera frase
 * lleva lo importante: el aviso del celular corta el resto.
 */
export function estadoCiudadConductor(z: Ciudad, idioma: 'es' | 'en') {
  const ciudad = z.nombre;
  if (ZONAS_ABIERTAS_DEL_TODO.has(z.id))
    return idioma === 'en'
      ? `Divoox is already running in ${ciudad}. You can open Divoox Driver, go online and take trips. How many depends on the customers who request each day.`
      : `Divoox ya funciona en ${ciudad}. Puedes abrir Divoox Driver, conectarte y recibir carreras. Cuántas te lleguen depende de los clientes que pidan cada día.`;
  return idioma === 'en'
    ? `Divoox is in a pilot test in ${ciudad} and there are still very few customers. We are testing the app, the location and the whole system.\n\nYou can open Divoox Driver, go online and take trips: some people may request one. But there will be few, and we cannot guarantee you work yet.\n\nAdvertising to bring in customers is on hold until the Zone Manager and the Operations Manager open the city completely.`
    : `Divoox está en prueba piloto en ${ciudad} y todavía hay muy pocos clientes. Estamos probando la aplicación, la ubicación y todo el sistema.\n\nSí puedes abrir Divoox Driver, conectarte y trabajar: puede que alguna persona pida una carrera. Pero serán pocas, y todavía no podemos garantizarte trabajo.\n\nLa publicidad para traer clientes está detenida hasta que el Gerente de Zona y el Gerente de Operaciones abran la ciudad por completo.`;
}

export function textoCiudadAbierta(
  rol: 'repartidor' | 'cliente',
  nombre: string,
  z: Ciudad,
  idioma: 'es' | 'en',
) {
  const primer = primerNombre(nombre);
  const ciudad = z.nombre;
  if (rol === 'repartidor')
    return idioma === 'en'
      ? `Hi, ${primer}. ${estadoCiudadConductor(z, idioma)}\n\nIf anything is missing, finish your sign-up in Divoox Driver: your documents and your vehicle.`
      : `Hola, ${primer}. ${estadoCiudadConductor(z, idioma)}\n\nSi te falta algo, termina tu registro en Divoox Driver: tus papeles y tu vehículo.`;
  return idioma === 'en'
    ? `Good news, ${primer}: Divoox is now open in ${ciudad}. Open the app and place your first order.`
    : `Buenas noticias, ${primer}: Divoox ya llegó a ${ciudad}. Abre la app y haz tu primer pedido.`;
}

/**
 * Camila avisa UNA vez a quienes acaban de pasar (solo los que cambiaron en esta llamada): en el chat
 * de la app con su aviso al celular y por correo. A los conductores, además, el WhatsApp «lo que te
 * falta» si su plantilla está aprobada, con TODAS sus compuertas (consentimiento, país, tope del día,
 * 24 horas, tres por paso). Nunca frena el paso.
 */
export async function avisarCiudadAbierta(
  env: Env,
  db: D1Database,
  z: { id: string; nombre: string; pais: string },
  pasados: readonly Candidato[],
) {
  for (const p of pasados) {
    try {
      const idioma = p.idioma === 'en' ? 'en' : 'es';
      const rol = p.rol === 'repartidor' ? 'repartidor' : 'cliente';
      const persona = await personaDeUsuario(db, p.id);
      await mensajeDeCamila(
        env,
        db,
        persona,
        textoCiudadAbierta(rol, p.nombre, z, idioma),
        ['app', 'correo'],
        rol === 'repartidor'
          ? asuntoConductor(z, idioma)
          : idioma === 'en'
            ? `Divoox is open in ${z.nombre}`
            : `Divoox abrió en ${z.nombre}`,
      );
    } catch (e) {
      console.error('espera: aviso de ciudad abierta', p.id, e);
    }
  }
  const conductores = pasados.filter((p) => p.rol === 'repartidor');
  if (conductores.length)
    await evaluarVarios(
      env,
      db,
      conductores.map((p) => ({
        id: p.id,
        nombre: p.nombre,
        idioma: p.idioma === 'en' ? ('en' as const) : ('es' as const),
        pais: z.pais.toUpperCase(),
        rol: 'repartidor',
      })),
      { enviar: { origen: 'auto', actorId: null } },
    ).catch((e: unknown) => console.error('espera: whatsapp de lo que falta', e));
}

/** Canario de /datos/salud: el último paso (una lectura por clave). `error` si el último falló. */
export async function saludEspera(db: D1Database) {
  const f = await db
    .prepare('SELECT valor FROM config WHERE clave = ?')
    .bind(CLAVE_ULTIMO_PASO)
    .first<{ valor: string }>();
  let ultimo: {
    en?: string;
    zona?: string;
    pasaron?: number;
    quedan?: number;
    fallaron?: number;
    error?: string;
  } | null = null;
  try {
    ultimo = f ? JSON.parse(f.valor) : null;
  } catch {
    console.error('espera: último paso ilegible');
  }
  return {
    estado: (ultimo?.error ? 'error' : ultimo ? 'ok' : 'pendiente') as 'ok' | 'error' | 'pendiente',
    ultimoPaso: ultimo,
  };
}
