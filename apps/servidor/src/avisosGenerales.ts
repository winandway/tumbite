import { TOPE_DESPERTAR_POR_MINUTO } from './despertarConTope';
import {
  BOTONES_AVISO_GENERAL,
  type AvisoGeneralConductor,
  type BotonAvisoGeneral,
  LARGO_AVISO_GENERAL,
  TOPE_AVISOS_GENERALES_DIA,
  esBotonAvisoGeneral,
  resumenParaCelular,
  versionMayor,
  versionMenor,
} from '@tumbite/compartido';
import type { Env } from './env';
import { ZONA_REAL_SQL } from './cuentaPais';
import { problemasDeTexto } from './marketing';
import { NOVEDADES_CONDUCTORES, type NovedadConductores } from './novedadesConductores';
import { bajaDelRegistro, enviarALosTelefonos, idiomaAviso } from './notificaciones';
import { OMITIDO_EN_PRUEBAS } from './destinosDePruebas';
import { guardarTickets } from './recibosAvisos';
import { nuevoId } from './cripto';

/**
 * C-AVISOS-GENERALES (13 dic 2026, Richard por Gerencia: «programar las notificaciones generales para
 * todos los conductores de todo lo que se haga») — todos los países.
 *
 * - El equipo (o el Gerente de Zona, solo para su ciudad y con su permiso encendido) escribe un aviso
 *   en español y en inglés, elige a quién (todos, un país, una ciudad, una versión de Driver), le pone
 *   si quiere una imagen y un botón que abre una pantalla de la app, lo ve como llega al celular y lo
 *   manda ahora o programado a la hora de la ciudad. Antes de salir, confirma el número de conductores.
 * - Al salir se anota una fila por conductor (`avisos_generales_destinos`); el reloj los manda por
 *   lotes de 100, con tres intentos (a los 2 y a los 10 minutos) y el motivo del que falla.
 * - Tope para no molestar: como mucho TOPE_AVISOS_GENERALES_DIA avisos generales al celular en 24 horas.
 *   El que pasa el tope (o no tiene celular con avisos) lo encuentra igual en «Avisos» de Driver.
 *   Un aviso urgente no cuenta el tope.
 * - Cada conductor ve sus avisos en «Avisos» de Driver (iPhone, Android y web) con el punto de lo no
 *   leído, que se vacía al abrir (C-CAMPANA-SE-VACIA). Abrir uno anota UNA vez que lo abrió.
 * - Novedades automáticas: lo que trae cada tren para los conductores (`novedadesConductores.ts`) queda
 *   como BORRADOR; nunca sale solo.
 * - Mirar no escribe. El reloj lee una vez por vuelta y escribe solo cuando hay algo que mandar.
 */

export type FiltroAviso = {
  pais: string;
  zonaId: string;
  versionOp: '' | 'menor' | 'desde';
  version: string;
};

export type TextosAviso = {
  tituloEs: string;
  cuerpoEs: string;
  tituloEn: string;
  cuerpoEn: string;
};

/** Nombres que nunca van en un aviso a conductores (no se nombran proveedores en pantallas). */
const PROVEEDORES =
  /\b(expo|twilio|cloudflare|deepseek|openai|gemini|stripe|firebase|yadominios)\b/i;

/** La misma revisión de Marketing, con párrafos en el texto y sin nombres de proveedores. */
export function revisarAvisoGeneral(d: TextosAviso): string[] {
  const p: string[] = [];
  p.push(...problemasDeTexto(d.tituloEs, LARGO_AVISO_GENERAL.titulo, 'Título en español'));
  p.push(...problemasDeTexto(d.tituloEn, LARGO_AVISO_GENERAL.titulo, 'Title in English'));
  for (const [texto, etiqueta] of [
    [d.cuerpoEs, 'Mensaje en español'],
    [d.cuerpoEn, 'Message in English'],
  ] as const) {
    if (texto.trim().length > LARGO_AVISO_GENERAL.cuerpo)
      p.push(`${etiqueta}: no puede pasar de ${LARGO_AVISO_GENERAL.cuerpo} caracteres.`);
    const parrafos = texto.split(/\n+/).filter((x) => x.trim());
    if (!parrafos.length) p.push(`${etiqueta}: escríbelo.`);
    for (const parrafo of parrafos)
      p.push(...problemasDeTexto(parrafo.trim(), LARGO_AVISO_GENERAL.cuerpo, etiqueta));
  }
  for (const [texto, etiqueta] of [
    [d.tituloEs, 'Título en español'],
    [d.cuerpoEs, 'Mensaje en español'],
    [d.tituloEn, 'Title in English'],
    [d.cuerpoEn, 'Message in English'],
  ] as const)
    if (PROVEEDORES.test(texto))
      p.push(`${etiqueta}: no nombres a los proveedores; habla de Divoox y de la app.`);
  return [...new Set(p)];
}

/** El texto de un aviso en un idioma, con {ciudad} puesto. */
export function textoDeAviso(a: TextosAviso, idioma: 'es' | 'en', ciudad: string) {
  const en = idioma === 'en';
  const lugar = ciudad.trim() || (en ? 'your city' : 'tu ciudad');
  return {
    titulo: (en ? a.tituloEn : a.tituloEs).replaceAll('{ciudad}', lugar),
    cuerpo: (en ? a.cuerpoEn : a.cuerpoEs).replaceAll('{ciudad}', lugar),
  };
}

// ───────────────────────────── A quién le llega ─────────────────────────────

type Conductor = { id: string; idioma: string; zonaId: string; ciudad: string; pais: string };
type Telefono = {
  visto_en: string;
  token: string;
  usuarioId: string;
  idioma: string | null;
  version: string | null;
};

/** Los conductores activos con su ciudad real (la de su ficha o su cuenta) y su país. */
/**
 * C-COLAS-DE-TODOS-LOS-ESTADOS (18 dic 2026): un aviso del equipo vive en la central, pero sus
 * conductores y sus celulares viven en la base de su estado. En la central (con estados encendidos) se
 * leen también las bases de cada estado encendido; un reflejo nunca cuenta (su cuenta vive en otra base).
 */
async function basesDelAviso(db: D1Database, env?: Env): Promise<D1Database[]> {
  if (!env || env.CELDA || env.DB !== db) return [db];
  const { baseDeCelda, listaEncendidas } = await import('./celdas');
  return [db, ...listaEncendidas(env).flatMap((c) => baseDeCelda(env, c) ?? [])];
}

async function conductores(bases: D1Database[]): Promise<Conductor[]> {
  const vistos = new Set<string>();
  const todos = (await Promise.all(bases.map(conductoresDe))).flat();
  return todos.filter((c) => (vistos.has(c.id) ? false : (vistos.add(c.id), true)));
}

async function conductoresDe(db: D1Database): Promise<Conductor[]> {
  const { results } = await db
    .prepare(
      `SELECT u.id, COALESCE(u.idioma, '') AS idioma, COALESCE(z.id, '') AS zonaId,
              COALESCE(z.nombre, '') AS ciudad, COALESCE(z.pais, u.lugar_pais, '') AS pais
         FROM usuarios u
         LEFT JOIN repartidores r ON r.usuario_id = u.id
         LEFT JOIN zonas z ON z.id = ${ZONA_REAL_SQL}
        WHERE u.rol = 'repartidor' AND u.activo = 1 AND u.clave_hash IS NOT '!reflejo'`,
    )
    .all<Conductor>();
  return results;
}

/** Los teléfonos con Driver (o sin app anotada, los de antes) de los conductores activos. */
async function telefonosDriver(bases: D1Database[], ids?: string[]): Promise<Telefono[]> {
  return (await Promise.all(bases.map((db) => telefonosDriverDe(db, ids)))).flat();
}

async function telefonosDriverDe(db: D1Database, ids?: string[]): Promise<Telefono[]> {
  if (ids && !ids.length) return [];
  const sql = `SELECT d.token,d.visto_en, d.usuario_id AS usuarioId, d.idioma, d.version FROM dispositivos d
      WHERE d.activo = 1 AND (d.app IS NULL OR d.app = 'repartidor')`;
  if (!ids) {
    const { results } = await db
      .prepare(
        `${sql} AND d.usuario_id IN (SELECT id FROM usuarios WHERE rol = 'repartidor' AND activo = 1 AND clave_hash IS NOT '!reflejo')`,
      )
      .all<Telefono>();
    return results;
  }
  const r: Telefono[] = [];
  for (let i = 0; i < ids.length; i += 90) {
    const parte = ids.slice(i, i + 90);
    const { results } = await db
      .prepare(`${sql} AND d.usuario_id IN (${parte.map(() => '?').join(',')})`)
      .bind(...parte)
      .all<Telefono>();
    r.push(...results);
  }
  return r;
}

const porPersona = (tel: Telefono[]) => {
  const m = new Map<string, Telefono[]>();
  for (const t of tel) m.set(t.usuarioId, [...(m.get(t.usuarioId) ?? []), t]);
  return m;
};

/** La versión más nueva de Driver que tiene esa persona en alguno de sus teléfonos. */
const versionDe = (tel: Telefono[] | undefined) =>
  (tel ?? []).reduce<string | null>((v, t) => versionMayor(v, t.version), null);

/** ¿Este conductor entra en el filtro? La versión solo cuenta si se sabe. */
function entra(c: Conductor, tel: Telefono[] | undefined, f: FiltroAviso): boolean {
  if (f.pais && c.pais !== f.pais) return false;
  if (f.zonaId && c.zonaId !== f.zonaId) return false;
  if (f.versionOp && f.version) {
    const v = versionDe(tel);
    if (!v) return false;
    if (f.versionOp === 'menor' && !versionMenor(v, f.version)) return false;
    if (f.versionOp === 'desde' && versionMenor(v, f.version)) return false;
  }
  return true;
}

export type AlcanceAviso = { conductores: number; conCelular: number; celulares: number };

export async function destinatariosAviso(db: D1Database, f: FiltroAviso, env?: Env) {
  const bases = await basesDelAviso(db, env);
  const [gente, tel] = await Promise.all([conductores(bases), telefonosDriver(bases)]);
  const suyos = porPersona(tel);
  return gente
    .filter((c) => entra(c, suyos.get(c.id), f))
    .map((c) => ({ ...c, telefonos: suyos.get(c.id) ?? [] }));
}

/** Cuántos conductores y celulares alcanza un aviso, antes de mandarlo. Solo lee. */
export async function alcanceAviso(
  db: D1Database,
  f: FiltroAviso,
  env?: Env,
): Promise<AlcanceAviso> {
  const lista = await destinatariosAviso(db, f, env);
  return {
    conductores: lista.length,
    conCelular: lista.filter((c) => c.telefonos.length > 0).length,
    celulares: lista.reduce((n, c) => n + c.telefonos.length, 0),
  };
}

// ───────────────────────────── Guardado ─────────────────────────────

export type FilaAviso = {
  id: string;
  estado: 'borrador' | 'programado' | 'enviando' | 'enviado' | 'cancelado' | 'descartado';
  origen: 'panel' | 'gerente' | 'tren';
  clave_origen: string | null;
  titulo_es: string;
  cuerpo_es: string;
  titulo_en: string;
  cuerpo_en: string;
  imagen_url: string;
  boton: string;
  urgente: number;
  pais: string;
  zona_id: string;
  version_op: '' | 'menor' | 'desde';
  version: string;
  programado_para: string | null;
  zona_horaria: string;
  destinatarios: number;
  creado_por: string;
  creado_en: string;
  enviado_por: string;
  enviado_en: string | null;
  terminado_en: string | null;
};

export const textosDe = (a: FilaAviso): TextosAviso => ({
  tituloEs: a.titulo_es,
  cuerpoEs: a.cuerpo_es,
  tituloEn: a.titulo_en,
  cuerpoEn: a.cuerpo_en,
});

export const filtroDe = (a: FilaAviso): FiltroAviso => ({
  pais: a.pais,
  zonaId: a.zona_id,
  versionOp: a.version_op,
  version: a.version,
});

export async function leerAviso(db: D1Database, id: string) {
  return db.prepare('SELECT * FROM avisos_generales WHERE id = ?').bind(id).first<FilaAviso>();
}

/**
 * Anota a quién le toca (una fila por conductor, en tandas de 45) y lo pone a salir. Si el aviso ya
 * no estaba esperando (alguien lo canceló o ya salió), no hace nada.
 */
export async function ponerASalir(db: D1Database, aviso: FilaAviso, quien: string, env?: Env) {
  const tomado = await db
    .prepare(
      `UPDATE avisos_generales SET estado = 'enviando', enviado_en = datetime('now'),
              enviado_por = CASE WHEN ? <> '' THEN ? ELSE enviado_por END
        WHERE id = ? AND estado IN ('borrador', 'programado')`,
    )
    .bind(quien, quien, aviso.id)
    .run();
  if (!tomado.meta?.changes) return 0;
  const lista = await destinatariosAviso(db, filtroDe(aviso), env);
  const sentencias: D1PreparedStatement[] = [];
  for (let i = 0; i < lista.length; i += 45) {
    const parte = lista.slice(i, i + 45);
    sentencias.push(
      db
        .prepare(
          `INSERT OR IGNORE INTO avisos_generales_destinos (aviso_id, usuario_id) VALUES ${parte
            .map(() => '(?, ?)')
            .join(', ')}`,
        )
        .bind(...parte.flatMap((c) => [aviso.id, c.id])),
    );
  }
  sentencias.push(
    db
      .prepare(
        lista.length
          ? 'UPDATE avisos_generales SET destinatarios = ? WHERE id = ?'
          : "UPDATE avisos_generales SET destinatarios = ?, estado = 'enviado', terminado_en = datetime('now') WHERE id = ?",
      )
      .bind(lista.length, aviso.id),
  );
  for (let i = 0; i < sentencias.length; i += 50) await db.batch(sentencias.slice(i, i + 50));
  return lista.length;
}

// ───────────────────────────── El envío (lo corre el reloj) ─────────────────────────────

/** Reintentos: el segundo a los 2 minutos, el tercero a los 10; después queda fallido. */
export const REINTENTOS_AVISO_MIN = [2, 10] as const;
export const INTENTOS_AVISO = REINTENTOS_AVISO_MIN.length + 1;
/**
 * Cuántos conductores atiende el reloj por vuelta (cada minuto). C-BASE-CARGA: antes 300 (y 100 en el
 * mismo segundo al mandarlo): cada aviso despierta teléfonos que abren Driver juntos. Ahora el tope
 * común de las tareas que despiertan conductores: mil en media hora.
 */
export const CONDUCTORES_POR_VUELTA = TOPE_DESPERTAR_POR_MINUTO;

export type VueltaAvisos = {
  programadosSalieron: number;
  enviados: number;
  tope: number;
  sinTelefono: number;
  reintentos: number;
  fallidos: number;
  terminados: number;
};

type Pendiente = {
  aviso_id: string;
  usuario_id: string;
  intentos: number;
  titulo_es: string;
  cuerpo_es: string;
  titulo_en: string;
  cuerpo_en: string;
  boton: string;
  urgente: number;
  imagen_url: string;
  idioma: string;
  ciudad: string;
};

export async function procesarAvisosGenerales(
  env: Env,
  db: D1Database,
  porVuelta = CONDUCTORES_POR_VUELTA,
): Promise<VueltaAvisos> {
  const r: VueltaAvisos = {
    programadosSalieron: 0,
    enviados: 0,
    tope: 0,
    sinTelefono: 0,
    reintentos: 0,
    fallidos: 0,
    terminados: 0,
  };
  // Una lectura por vuelta cuando no hay nada: el índice por estado.
  const vivos = await db
    .prepare(
      `SELECT * FROM avisos_generales WHERE estado IN ('programado', 'enviando')
        ORDER BY COALESCE(enviado_en, programado_para)`,
    )
    .all<FilaAviso>();
  if (!vivos.results.length) return r;
  const ahora = new Date().toISOString().slice(0, 19).replace('T', ' ');
  for (const a of vivos.results)
    if (a.estado === 'programado' && a.programado_para && a.programado_para <= ahora) {
      await ponerASalir(db, a, '', env);
      r.programadosSalieron++;
    }
  const { results: pendientes } = await db
    .prepare(
      `SELECT d.aviso_id, d.usuario_id, d.intentos, a.titulo_es, a.cuerpo_es, a.titulo_en, a.cuerpo_en,
              a.boton, a.urgente, a.imagen_url, COALESCE(u.idioma, '') AS idioma,
              COALESCE(z.nombre, '') AS ciudad
         FROM avisos_generales_destinos d
         JOIN avisos_generales a ON a.id = d.aviso_id AND a.estado = 'enviando'
         JOIN usuarios u ON u.id = d.usuario_id
         LEFT JOIN repartidores r ON r.usuario_id = u.id
         LEFT JOIN zonas z ON z.id = ${ZONA_REAL_SQL}
        WHERE d.estado = 'pendiente' AND (d.proximo_intento IS NULL OR d.proximo_intento <= datetime('now'))
        ORDER BY a.enviado_en, d.usuario_id LIMIT ?`,
    )
    .bind(porVuelta)
    .all<Pendiente>();
  if (pendientes.length) await mandarPendientes(env, db, pendientes, r);
  r.terminados = Number(
    (
      await db
        .prepare(
          `UPDATE avisos_generales SET estado = 'enviado', terminado_en = datetime('now')
            WHERE estado = 'enviando' AND NOT EXISTS (
              SELECT 1 FROM avisos_generales_destinos d
               WHERE d.aviso_id = avisos_generales.id AND d.estado = 'pendiente')`,
        )
        .run()
    ).meta?.changes ?? 0,
  );
  return r;
}

async function mandarPendientes(
  env: Env,
  db: D1Database,
  pendientes: Pendiente[],
  r: VueltaAvisos,
) {
  const ids = [...new Set(pendientes.map((p) => p.usuario_id))];
  // El tope de 24 horas: cuántos avisos generales le salieron ya al celular a cada uno.
  const recibidos = new Map<string, number>();
  for (let i = 0; i < ids.length; i += 90) {
    const parte = ids.slice(i, i + 90);
    const { results } = await db
      .prepare(
        `SELECT usuario_id, COUNT(*) AS n FROM avisos_generales_destinos
          WHERE estado = 'enviado' AND enviado_en > datetime('now', '-24 hours')
            AND usuario_id IN (${parte.map(() => '?').join(',')}) GROUP BY usuario_id`,
      )
      .bind(...parte)
      .all<{ usuario_id: string; n: number }>();
    for (const f of results) recibidos.set(f.usuario_id, Number(f.n));
  }
  const telefonos = porPersona(await telefonosDriver(await basesDelAviso(db, env), ids));
  type Decision = {
    p: Pendiente;
    estado: 'enviado' | 'tope' | 'sin_telefono' | 'pendiente' | 'fallido';
    error: string;
  };
  const decisiones: Decision[] = [];
  const aMandar: { p: Pendiente; d: Decision }[] = [];
  for (const p of pendientes) {
    const suyos = telefonos.get(p.usuario_id) ?? [];
    const ya = recibidos.get(p.usuario_id) ?? 0;
    if (!suyos.length) {
      decisiones.push({ p, estado: 'sin_telefono', error: '' });
      continue;
    }
    if (!p.urgente && ya >= TOPE_AVISOS_GENERALES_DIA) {
      decisiones.push({ p, estado: 'tope', error: '' });
      continue;
    }
    recibidos.set(p.usuario_id, ya + 1);
    const d: Decision = { p, estado: 'pendiente', error: '' };
    decisiones.push(d);
    aMandar.push({ p, d });
  }
  // Un mensaje por teléfono, en el idioma de ese teléfono (o el de la cuenta).
  const mensajes = aMandar.flatMap(({ p, d }) =>
    (telefonos.get(p.usuario_id) ?? []).map((t) => {
      const idioma = idiomaAviso(t.idioma, p.idioma);
      const texto = textoDeAviso(
        {
          tituloEs: p.titulo_es,
          cuerpoEs: p.cuerpo_es,
          tituloEn: p.titulo_en,
          cuerpoEn: p.cuerpo_en,
        },
        idioma,
        p.ciudad,
      );
      return {
        d,
        mensaje: {
          to: t.token,
          title: texto.titulo,
          body: resumenParaCelular(texto.cuerpo),
          data: {
            tipo: 'aviso_general',
            avisoId: p.aviso_id,
            ...(esBotonAvisoGeneral(p.boton) ? { boton: p.boton } : {}),
          },
        },
      };
    }),
  );
  const bien = new Set<Decision>();
  const muertos = new Set<string>();
  // C-PRUEBAS-SOLO-AUTORIZADOS: en el sitio de pruebas, los que no pueden recibir (siguen activos).
  const omitidos = new Set<string>();
  const motivo = new Map<Decision, string>();
  const registros = new Map([...telefonos.values()].flat().map((t) => [t.token, t]));
  const tickets = new Map<
    string,
    { usuarioId: string; token: string; id: string; visto_en?: string }[]
  >();
  for (let i = 0; i < mensajes.length; i += 100) {
    const lote = mensajes.slice(i, i + 100);
    const res = await enviarALosTelefonos(
      env,
      lote.map((x) => x.mensaje),
    );
    const tomados = new Set(res.tickets.map((t) => t.token));
    for (const t of res.noRegistrados) muertos.add(t);
    for (const t of res.omitidos ?? []) omitidos.add(t);
    for (const x of lote) {
      if (tomados.has(x.mensaje.to)) bien.add(x.d);
      else if (!res.noRegistrados.includes(x.mensaje.to) && !motivo.has(x.d))
        motivo.set(x.d, (res.motivo ?? 'sin respuesta').slice(0, 160));
    }
    for (const t of res.tickets) {
      const x = lote.find((y) => y.mensaje.to === t.token);
      if (!x) continue;
      const lista = tickets.get(x.d.p.aviso_id) ?? [];
      lista.push({
        visto_en: registros.get(t.token)?.visto_en,
        usuarioId: x.d.p.usuario_id,
        token: t.token,
        id: t.id,
      });
      tickets.set(x.d.p.aviso_id, lista);
    }
  }
  for (const { p, d } of aMandar) {
    if (bien.has(d)) {
      d.estado = 'enviado';
      continue;
    }
    const suyos = telefonos.get(p.usuario_id) ?? [];
    const vivos = suyos.filter((t) => !muertos.has(t.token) && !omitidos.has(t.token));
    if (!vivos.length) {
      d.estado = 'sin_telefono';
      if (suyos.some((t) => omitidos.has(t.token))) d.error = OMITIDO_EN_PRUEBAS;
      continue;
    }
    d.error = motivo.get(d) ?? 'sin respuesta';
    d.estado = p.intentos + 1 >= INTENTOS_AVISO ? 'fallido' : 'pendiente';
  }
  const sentencias: D1PreparedStatement[] = [];
  for (const d of decisiones) {
    if (d.estado === 'enviado') r.enviados++;
    else if (d.estado === 'tope') r.tope++;
    else if (d.estado === 'sin_telefono') r.sinTelefono++;
    else if (d.estado === 'fallido') r.fallidos++;
    else r.reintentos++;
    const intentos =
      d.estado === 'tope' || d.estado === 'sin_telefono' ? d.p.intentos : d.p.intentos + 1;
    const espera =
      REINTENTOS_AVISO_MIN[Math.min(d.p.intentos, REINTENTOS_AVISO_MIN.length - 1)] ?? 10;
    sentencias.push(
      db
        .prepare(
          `UPDATE avisos_generales_destinos SET estado = ?, intentos = ?, error = ?,
                  proximo_intento = CASE WHEN ? = 'pendiente' THEN datetime('now', ?) END,
                  enviado_en = CASE WHEN ? = 'pendiente' THEN NULL ELSE datetime('now') END
            WHERE aviso_id = ? AND usuario_id = ?`,
        )
        .bind(
          d.estado,
          intentos,
          d.error,
          d.estado,
          `+${espera} minutes`,
          d.estado,
          d.p.aviso_id,
          d.p.usuario_id,
        ),
    );
  }

  for (const token of muertos) sentencias.push(bajaDelRegistro(db, token, registros.get(token)));
  for (let i = 0; i < sentencias.length; i += 50) await db.batch(sentencias.slice(i, i + 50));
  // C-RECIBOS-AVISOS: el recibo de entrega de cada aviso que se tomó («cuántos llegaron»).
  for (const [avisoId, lista] of tickets)
    await guardarTickets(db, avisoId, lista).catch((e: unknown) =>
      console.error('avisos generales: no se pudieron guardar los tickets', e),
    );
}

// ───────────────────────────── La bandeja del conductor ─────────────────────────────

export const DIAS_BANDEJA_AVISOS = 30;

/** Los avisos generales de un conductor, en su idioma. Solo lee. */
export async function bandejaConductor(
  db: D1Database,
  usuarioId: string,
  idioma: 'es' | 'en',
): Promise<AvisoGeneralConductor[]> {
  const { results } = await db
    .prepare(
      `SELECT a.id, a.titulo_es, a.cuerpo_es, a.titulo_en, a.cuerpo_en, a.imagen_url, a.boton,
              a.urgente, d.enviado_en AS en, d.abierto_en,
              (SELECT COALESCE(z.nombre, '') FROM usuarios u LEFT JOIN repartidores r ON r.usuario_id = u.id
                 LEFT JOIN zonas z ON z.id = ${ZONA_REAL_SQL} WHERE u.id = d.usuario_id) AS ciudad
         FROM avisos_generales_destinos d JOIN avisos_generales a ON a.id = d.aviso_id
        WHERE d.usuario_id = ? AND d.estado <> 'pendiente' AND d.enviado_en IS NOT NULL
          AND d.enviado_en > datetime('now', ?)
        ORDER BY d.enviado_en DESC LIMIT 20`,
    )
    .bind(usuarioId, `-${DIAS_BANDEJA_AVISOS} days`)
    .all<{
      id: string;
      titulo_es: string;
      cuerpo_es: string;
      titulo_en: string;
      cuerpo_en: string;
      imagen_url: string;
      boton: string;
      urgente: number;
      en: string;
      abierto_en: string | null;
      ciudad: string | null;
    }>();
  return results.map((f) => {
    const t = textoDeAviso(
      {
        tituloEs: f.titulo_es,
        cuerpoEs: f.cuerpo_es,
        tituloEn: f.titulo_en,
        cuerpoEn: f.cuerpo_en,
      },
      idioma,
      f.ciudad ?? '',
    );
    const boton: BotonAvisoGeneral | null = esBotonAvisoGeneral(f.boton) ? f.boton : null;
    return {
      id: f.id,
      titulo: t.titulo,
      cuerpo: t.cuerpo,
      imagen: f.imagen_url || null,
      boton,
      // eslint-disable-next-line security/detect-object-injection -- llave de una lista cerrada de este archivo
      textoBoton: boton ? BOTONES_AVISO_GENERAL[boton][idioma] : null,
      urgente: Number(f.urgente) === 1,
      en: f.en,
      abierto: Boolean(f.abierto_en),
    };
  });
}

/** Anota que lo abrió: UNA escritura la primera vez; después, ninguna. */
export async function marcarAvisoAbierto(db: D1Database, avisoId: string, usuarioId: string) {
  const r = await db
    .prepare(
      `UPDATE avisos_generales_destinos SET abierto_en = datetime('now')
        WHERE aviso_id = ? AND usuario_id = ? AND abierto_en IS NULL AND estado <> 'pendiente'`,
    )
    .bind(avisoId, usuarioId)
    .run();
  return Number(r.meta?.changes ?? 0);
}

// ───────────────────────────── Historial y salud ─────────────────────────────

export type CifrasAviso = {
  destinatarios: number;
  enviados: number;
  llegaron: number;
  abrieron: number;
  fallidos: number;
  soloBandeja: number;
  pendientes: number;
};

/** Las cifras de varios avisos de una vez (dos lecturas agregadas). */
export async function cifrasDe(db: D1Database, ids: string[]): Promise<Map<string, CifrasAviso>> {
  const m = new Map<string, CifrasAviso>();
  for (const id of ids)
    m.set(id, {
      destinatarios: 0,
      enviados: 0,
      llegaron: 0,
      abrieron: 0,
      fallidos: 0,
      soloBandeja: 0,
      pendientes: 0,
    });
  for (let i = 0; i < ids.length; i += 90) {
    const parte = ids.slice(i, i + 90);
    const marcas = parte.map(() => '?').join(',');
    const [destinos, recibos] = await db.batch([
      db
        .prepare(
          `SELECT aviso_id, COUNT(*) AS destinatarios,
                  SUM(estado = 'enviado') AS enviados, SUM(estado = 'fallido') AS fallidos,
                  SUM(estado IN ('tope', 'sin_telefono')) AS soloBandeja,
                  SUM(estado = 'pendiente') AS pendientes, SUM(abierto_en IS NOT NULL) AS abrieron
             FROM avisos_generales_destinos WHERE aviso_id IN (${marcas}) GROUP BY aviso_id`,
        )
        .bind(...parte),
      db
        .prepare(
          `SELECT aviso_id, COUNT(DISTINCT usuario_id) AS llegaron FROM avisos_recibos
            WHERE estado = 'entregado' AND aviso_id IN (${marcas}) GROUP BY aviso_id`,
        )
        .bind(...parte),
    ]);
    for (const f of (destinos?.results ?? []) as Record<string, number | string>[]) {
      const c = m.get(String(f.aviso_id));
      if (!c) continue;
      c.destinatarios = Number(f.destinatarios ?? 0);
      c.enviados = Number(f.enviados ?? 0);
      c.fallidos = Number(f.fallidos ?? 0);
      c.soloBandeja = Number(f.soloBandeja ?? 0);
      c.pendientes = Number(f.pendientes ?? 0);
      c.abrieron = Number(f.abrieron ?? 0);
    }
    for (const f of (recibos?.results ?? []) as Record<string, number | string>[]) {
      const c = m.get(String(f.aviso_id));
      if (c) c.llegaron = Number(f.llegaron ?? 0);
    }
  }
  return m;
}

/** Minutos de gracia antes de que un aviso programado sin salir ponga la pieza en rojo. */
export const MINUTOS_ATRASO_AVISO = 15;

/**
 * La pieza `avisosGenerales` de /datos/salud: roja si un aviso programado lleva más de 15 minutos sin
 * salir (el reloj no lo tomó) o si uno lleva más de una hora saliendo con conductores pendientes.
 */
export async function saludAvisosGenerales(db: D1Database) {
  const f = await db
    .prepare(
      `SELECT
         (SELECT COUNT(*) FROM avisos_generales WHERE estado = 'programado'
            AND programado_para < datetime('now', ?)) AS atrasados,
         (SELECT COUNT(*) FROM avisos_generales WHERE estado = 'enviando'
            AND enviado_en < datetime('now', '-60 minutes')) AS trabados`,
    )
    .bind(`-${MINUTOS_ATRASO_AVISO} minutes`)
    .first<{ atrasados: number; trabados: number }>();
  const atrasados = Number(f?.atrasados ?? 0);
  const trabados = Number(f?.trabados ?? 0);
  return {
    estado: atrasados || trabados ? ('error' as const) : ('ok' as const),
    atrasados,
    trabados,
  };
}

// ───────────────────────────── Novedades automáticas ─────────────────────────────

const CLAVE_NOVEDADES = 'avisos_generales_novedades';

/** La huella del catálogo: cambia solo cuando entra una novedad nueva. */
export const huellaNovedades = (lista: readonly NovedadConductores[] = NOVEDADES_CONDUCTORES) =>
  lista.map((n) => n.clave).join('|');

/**
 * Lo corre el reloj: deja como BORRADOR cada novedad del tren que todavía no esté. Una lectura por
 * vuelta (la huella guardada); escribe solo cuando el catálogo cambió. Nunca manda nada, y lo que
 * Gerencia descartó no vuelve (la clave ya existe). El borrador de una novedad que salió del
 * catálogo queda descartado (C-NOVEDAD-RETIRADA).
 */
export async function sembrarNovedades(
  db: D1Database,
  lista: readonly NovedadConductores[] = NOVEDADES_CONDUCTORES,
) {
  const huella = huellaNovedades(lista);
  const guardada = await db
    .prepare('SELECT valor FROM config WHERE clave = ?')
    .bind(CLAVE_NOVEDADES)
    .first<{ valor: string }>();
  if (guardada?.valor === huella) return 0;
  const r = await db.batch([
    ...lista.map((n) =>
      db
        .prepare(
          `INSERT OR IGNORE INTO avisos_generales
             (id, estado, origen, clave_origen, titulo_es, cuerpo_es, titulo_en, cuerpo_en, boton, pais)
           VALUES (?, 'borrador', 'tren', ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          nuevoId(),
          n.clave,
          n.tituloEs,
          n.cuerpoEs,
          n.tituloEn,
          n.cuerpoEn,
          n.boton ?? '',
          n.pais ?? '',
        ),
    ),
    db
      .prepare(
        `INSERT INTO config (clave, valor) VALUES (?, ?)
           ON CONFLICT (clave) DO UPDATE SET valor = excluded.valor, actualizado_en = datetime('now')`,
      )
      .bind(CLAVE_NOVEDADES, huella),
    // C-NOVEDAD-RETIRADA: el borrador de una novedad que salió del catálogo (el cambio se revirtió)
    // se descarta, para que nadie lo mande por error. Lo enviado o programado no se toca.
    db
      .prepare(
        `UPDATE avisos_generales SET estado = 'descartado'
          WHERE origen = 'tren' AND estado = 'borrador'
            AND clave_origen NOT IN (SELECT value FROM json_each(?))`,
      )
      .bind(JSON.stringify(lista.map((n) => n.clave))),
  ]);
  return r.slice(0, lista.length).reduce((n, x) => n + Number(x.meta?.changes ?? 0), 0);
}

/** De dónde salió cada borrador del tren (para que Gerencia lo sepa en el panel). */
export const desdeDeNovedad = (clave: string | null) =>
  NOVEDADES_CONDUCTORES.find((n) => n.clave === clave)?.desde ?? null;

// ───────────────────────────── La hora de la ciudad ─────────────────────────────

/** El desfase de una zona horaria en una fecha (minutos que la hora local va por delante de UTC). */
function desfase(zonaHoraria: string, en: Date): number {
  try {
    const p = new Intl.DateTimeFormat('en-CA', {
      timeZone: zonaHoraria,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).formatToParts(en);
    const v = (t: string) => Number(p.find((x) => x.type === t)?.value ?? 0);
    const local = Date.UTC(v('year'), v('month') - 1, v('day'), v('hour'), v('minute'));
    return Math.round((local - Math.floor(en.getTime() / 60_000) * 60_000) / 60_000);
  } catch {
    return 0;
  }
}

/** «2026-12-14T09:30» en la hora de la ciudad → «2026-12-14 13:30:00» (UTC, como guarda la base). */
export function horaCiudadAUtc(local: string, zonaHoraria: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(local);
  if (!m) return null;
  const comoUtc = Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!, +m[4]!, +m[5]!);
  if (Number.isNaN(comoUtc)) return null;
  // Dos pasadas: el desfase de esa fecha (cambio de horario incluido).
  let utc = comoUtc - desfase(zonaHoraria, new Date(comoUtc)) * 60_000;
  utc = comoUtc - desfase(zonaHoraria, new Date(utc)) * 60_000;
  return new Date(utc).toISOString().slice(0, 19).replace('T', ' ');
}

/** La fecha de la base (UTC) en la hora de la ciudad, «2026-12-14T09:30». */
export function utcAHoraCiudad(utc: string, zonaHoraria: string): string {
  const t = Date.parse(`${utc.replace(' ', 'T')}Z`);
  if (Number.isNaN(t)) return '';
  return new Date(t + desfase(zonaHoraria, new Date(t)) * 60_000).toISOString().slice(0, 16);
}
