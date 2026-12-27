import { SQL_QUIEN_VA } from './panicoQuienVa';
import { avisoEmergenciaViaje } from './avisos';
import { smsEquipo } from './avisosEquipo';
import type { Env } from './env';
import { conRespaldo } from './emergenciaColumnas';
import { avisarAlertasZona } from './panicoAlertasZona';
import {
  CANALES_PANICO,
  type Correr,
  canalesDe,
  canalesHechos,
  claveSalio,
  correrConMarca,
  sacarAvisos,
  sinFrenar,
  tomarTurno,
} from './panicoSalida';
import { correoPanicoEquipo } from './panicoUbicacionNueva';
import {
  type Panico,
  avisarResponsableZona,
  panicoCorto,
  smsDePanicoPermitido,
  textoPanico,
  tipoDeSms,
} from './panicoZona';
import {
  type LugarPanico,
  edadDe,
  elegirLugar,
  textoLugar,
  textoOtra,
  ubicacionGuardada,
} from './ubicacionPanico';

/**
 * C-EMERGENCIA-SIN-FRENO (27 dic 2026) — todos los países. Los avisos de una emergencia (de un viaje o de
 * un repartidor), en un solo sitio: los usan la ruta del botón y el reloj, que completa los que no constan.
 */

/** Todos los avisos de la emergencia de un viaje. Nunca lanza: cada canal lleva su respaldo. */
export function avisarEmergenciaViaje(
  env: Env,
  db: D1Database,
  panico: Panico & { rol: 'pasajero' | 'conductor'; lugar: LugarPanico },
  operacionId: string,
  correr: Correr,
  /** El SMS al equipo cuando no es el de siempre («PIDE AYUDA»), con su versión corta. */
  alEquipo?: { texto: string; corto: string },
): Promise<void> {
  const { lugar } = panico;
  return sacarAvisos(
    [
      // C-PANICO-CENTRAL (24 nov 2026): el pánico de un VIAJE también va por SMS al equipo (antes, solo
      // el del repartidor), como pánico: sale a cualquier país y cuenta en su tope diario. Sin montos.
      // C-PANICO-SMS-POR-PERSONA: quien toca el botón una y otra vez no gasta los SMS de todos.
      correr('equipo_sms', async () => {
        const tipo = await tipoDeSms(db, panico);
        if (!tipo) return null;
        const { texto, corto } = alEquipo ?? {
          texto: textoPanico(panico, 'un viaje'),
          corto: panicoCorto(panico, 'un viaje'),
        };
        return smsEquipo(env, 'sistema', texto, tipo, corto);
      }),
      // C-PANICO-ZONA: SMS (y aviso al celular) a la persona responsable de la zona del viaje.
      avisarResponsableZona(env, db, panico, correr),
      // C-PANICO-ALERTAS-ZONA: WhatsApp, SMS y correo a quien atiende los pánicos de la ciudad (permiso
      // y consentimiento propio).
      correr('alertas', () =>
        avisarAlertasZona(env, db, {
          emergenciaId: panico.panicoId ?? null,
          zonaId: panico.zonaId ?? null,
          actorId: panico.usuarioId,
          nombre: panico.nombre,
          rol: panico.rol,
          pideAyuda: panico.pideAyuda,
        }),
      ),
    ],
    () =>
      correr('correo', () =>
        avisoEmergenciaViaje(env, {
          operacionId,
          rol: panico.rol,
          pideAyuda: panico.pideAyuda,
          nombre: panico.nombre,
          donde: [
            textoLugar(lugar),
            textoOtra(lugar),
            panico.llamadaAbierta ? `La app abrió la llamada al ${panico.llamadaAbierta}.` : '',
            panico.panicoId ? '' : 'El caso no se pudo guardar: no aparece en el panel.',
          ]
            .filter(Boolean)
            .join('\n'),
        }),
      ),
  );
}

/** Todos los avisos de la emergencia de un repartidor. Nunca lanza: cada canal lleva su respaldo. */
export function avisarEmergenciaRepartidor(
  env: Env,
  db: D1Database,
  panico: Panico & { rol: 'repartidor'; lugar: LugarPanico },
  p: { codigo?: string | null; pedidoId?: string | null },
  correr: Correr,
): Promise<void> {
  const { lugar } = panico;
  const quien = `${panico.nombre || 'sin nombre'} (${p.codigo || 'sin código'}`;
  const telefono = panico.telefono ?? 'sin teléfono';
  const donde = [textoLugar(lugar), textoOtra(lugar)].filter(Boolean).join(' ');
  const llamada = panico.llamadaAbierta ? ` y abrió la llamada al ${panico.llamadaAbierta}` : '';
  return sacarAvisos(
    [
      // C-PANICO-SMS-POR-PERSONA: quien toca el botón una y otra vez no gasta los SMS de todos.
      correr('equipo_sms', async () =>
        (await smsDePanicoPermitido(db, panico.usuarioId))
          ? smsEquipo(
              env,
              'sistema',
              `Divoox EMERGENCIA: ${quien}, tel. ${telefono}) tocó el botón de emergencia${llamada}. ${textoLugar(lugar)}`,
              undefined,
              panicoCorto(panico, 'un reparto'),
            )
          : null,
      ),
      // C-PANICO-ZONA: SMS (y aviso al celular) a la persona responsable de la zona del repartidor.
      avisarResponsableZona(env, db, panico, correr),
    ],
    () =>
      correr('correo', () =>
        correoPanicoEquipo(env, {
          asunto: `EMERGENCIA de un repartidor: ${quien})`,
          texto: `El repartidor ${quien}, teléfono ${telefono}) tocó el botón de emergencia${llamada}.\n\nDónde: ${donde}\nPedido: ${p.pedidoId ?? 'ninguno'}${panico.panicoId ? '' : '\nEl caso no se pudo guardar.'}\n\nLlámalo ya.`,
        }),
      ),
  );
}

/** Minutos desde el botón en que el reloj mira si faltan avisos: cuatro intentos como mucho. */
const COMPLETAR_MIN = [1, 2, 4, 8] as const;
/**
 * C-TOQUE-SIN-CURSO-SUBE (27 dic 2026, orden de Gerencia): lo mismo para un toque SIN nada en curso, que
 * nació callado. A los 5 minutos sin que nadie lo atienda sale la tanda completa; las otras vueltas son
 * solo para el canal que haya fallado.
 */
const SUBIR_MIN = [5, 6, 8, 12] as const;
/** Si el reloj estuvo parado, todavía sale dentro de esta hora. */
const SUBIR_HASTA_MIN = 60;
const claveVuelta = (id: string, vuelta: number) => `panico:${id}:reloj:${vuelta}`;
const claveDe = (columna: string) =>
  [
    ...CANALES_PANICO.map((k) => claveSalio('|', k)),
    ...[...COMPLETAR_MIN, ...SUBIR_MIN].map((_, i) => claveVuelta('|', i + 1)),
  ]
    .map((clave) => {
      const [antes, despues] = clave.split('|');
      return `'${antes}' || ${columna} || '${despues}'`;
    })
    .join(', ');
const salieronDe = (columna: string) =>
  `(SELECT json_group_array(f.clave) FROM flex_avisos f WHERE f.clave IN (${claveDe(columna)}))`;
const minutosDe = (e: string) =>
  `CAST((julianday('now') - julianday(${e}.creado_en)) * 1440 AS INTEGER)`;
/** Le falta algún canal: así los ya avisados no ocupan el lugar de uno pendiente. */
const faltaAlgunoSql = (e: string, tabla: 'emergencias_viaje' | 'incidentes_repartidor') => {
  const canales = canalesDe(tabla);
  const claves = canales.map((k) => `'panico:' || ${e}.id || ':salio:${k}'`).join(', ');
  return `(SELECT COUNT(*) FROM flex_avisos f WHERE f.clave IN (${claves})) < ${canales.length}`;
};
/**
 * Sin cerrar y sin tomar. Con algo en curso o pidiendo ayuda, desde el primer minuto; sin nada en curso
 * (`en_curso` = 0, que solo anota el código nuevo: los de antes lo tienen vacío y nunca entran por ahí),
 * desde los 5 y si la persona no dijo que fue sin querer. «No contesta» no cuenta como atendido.
 */
const SQL_RECIENTES = `SELECT e.id, 'viaje' AS tipo, e.actor_id AS actor, ${minutosDe('e')} AS minutos, ${salieronDe('e.id')} AS claves,
         COALESCE(e.en_curso, 1) = 0 AND COALESCE(e.respuesta, '') <> 'ayuda' AS callado
    FROM emergencias_viaje e
   WHERE e.atendida_en IS NULL AND e.tomada_en IS NULL
     AND e.creado_en BETWEEN datetime('now', '-${SUBIR_HASTA_MIN} minutes') AND datetime('now', '-1 minute')
     AND CASE WHEN COALESCE(e.en_curso, 1) <> 0 OR e.respuesta = 'ayuda'
              THEN e.creado_en >= datetime('now', '-10 minutes')
              ELSE COALESCE(e.respuesta, '') <> 'bien' AND e.creado_en <= datetime('now', '-${SUBIR_MIN[0]} minutes')
                   AND ${faltaAlgunoSql('e', 'emergencias_viaje')} END
  UNION ALL
  SELECT i.id, 'repartidor', i.repartidor_id, ${minutosDe('i')}, ${salieronDe('i.id')},
         COALESCE(i.en_curso, 1) = 0
    FROM incidentes_repartidor i
   WHERE i.tipo = 'emergencia' AND i.atendida_en IS NULL AND i.tomada_en IS NULL
     AND i.creado_en BETWEEN datetime('now', '-${SUBIR_HASTA_MIN} minutes') AND datetime('now', '-1 minute')
     AND CASE WHEN COALESCE(i.en_curso, 1) <> 0 THEN i.creado_en >= datetime('now', '-10 minutes')
              ELSE i.creado_en <= datetime('now', '-${SUBIR_MIN[0]} minutes')
                   AND ${faltaAlgunoSql('i', 'incidentes_repartidor')} END
   LIMIT 40`;
type Reciente = {
  id: string;
  tipo: 'viaje' | 'repartidor';
  actor: string;
  minutos: number;
  claves: string;
  /** 1 = tocó sin nada en curso: hasta aquí solo salió un SMS, o ninguno. */
  callado: number;
};
type FilaCaso = {
  actor: string;
  rol: 'pasajero' | 'conductor';
  operacion: string;
  zona: string | null;
  nombre: string;
  telefono: string | null;
  codigo: string | null;
  pedido_id: string | null;
  referencia?: string;
  respuesta?: string | null;
  lat: number | null;
  lng: number | null;
  ubicacion_en?: string | null;
};

/**
 * Una vuelta del reloj: los avisos que NO constan de una emergencia reciente (la petición murió después
 * de guardar, o un proveedor falló) salen solos, sin que nadie vuelva a tocar. Mirar no escribe: solo
 * escribe si falta alguno. Devuelve cuántos casos completó. Un toque sin nada en curso que nadie atendió
 * en 5 minutos entra por el mismo camino: no le consta ningún canal, así que salen todos.
 */
export async function completarAvisosPanico(env: Env, db: D1Database): Promise<number> {
  const { results } = await conRespaldo('los avisos por completar', SQL_RECIENTES, (sql) =>
    db.prepare(sql).all<Reciente>(),
  );
  let casos = 0;
  for (const r of results) {
    const claves = new Set(JSON.parse(r.claves) as string[]);
    const canales = canalesDe(r.tipo === 'viaje' ? 'emergencias_viaje' : 'incidentes_repartidor');
    const hechos = canalesHechos(r.id, claves);
    if (canales.every((k) => hechos.has(k))) continue;
    const vuelta = Number(r.callado)
      ? COMPLETAR_MIN.length + SUBIR_MIN.filter((m) => r.minutos >= m).length
      : COMPLETAR_MIN.filter((m) => r.minutos >= m).length;
    if (claves.has(claveVuelta(r.id, vuelta))) continue;
    const anotada = await sinFrenar('la vuelta del reloj', () =>
      db
        .prepare(
          "INSERT OR IGNORE INTO flex_avisos (clave, usuario_id, tipo) VALUES (?, ?, 'panico_completa')",
        )
        .bind(claveVuelta(r.id, vuelta), r.actor)
        .run(),
    );
    // Sin anotar la vuelta o el turno no se manda: el reloj repetiría cada minuto. El botón sí insiste.
    if (!anotada?.meta.changes) continue;
    const salieron = await tomarTurno(db, { id: r.id, actorId: r.actor }, null);
    if (!salieron || canales.every((k) => salieron.has(k))) continue;
    if (await completarCaso(env, db, r, salieron)) casos++;
  }
  return casos;
}

async function completarCaso(
  env: Env,
  db: D1Database,
  r: Reciente,
  salieron: ReadonlySet<string>,
): Promise<boolean> {
  // `e.*`: la hora de la ubicación viene si la columna ya existe; si no, «hora desconocida».
  const f = await sinFrenar('el caso por completar', () =>
    db
      .prepare(
        r.tipo === 'viaje'
          ? `SELECT e.*, e.actor_id AS actor, e.operacion_id AS operacion, o.zona_id AS zona,
                    ${SQL_QUIEN_VA}
               FROM emergencias_viaje e JOIN operaciones o ON o.id = e.operacion_id
               JOIN usuarios u ON u.id = e.actor_id LEFT JOIN viajes v ON v.operacion_id = o.id WHERE e.id = ?`
          : `SELECT i.*, i.repartidor_id AS actor, d.zona_id AS zona, d.codigo, u.nombre, u.telefono
               FROM incidentes_repartidor i JOIN usuarios u ON u.id = i.repartidor_id
               LEFT JOIN repartidores d ON d.usuario_id = i.repartidor_id WHERE i.id = ?`,
      )
      .bind(r.id)
      .first<FilaCaso>(),
  );
  if (!f) return false;
  const correr = correrConMarca(db, { id: r.id, actorId: r.actor }, salieron);
  const enviada = { lat: f.lat, lng: f.lng, edadS: edadDe(f.ubicacion_en) };
  const comun = {
    usuarioId: r.actor,
    zonaId: f.zona,
    nombre: f.nombre,
    telefono: f.telefono,
    panicoId: r.id,
    smsEquipoHecho: true,
  };
  if (r.tipo === 'viaje') {
    const guardada = await ubicacionGuardada(
      db,
      f.rol === 'conductor' ? r.actor : f.operacion,
      f.rol,
    );
    await avisarEmergenciaViaje(
      env,
      db,
      {
        ...comun,
        rol: f.rol,
        lugar: elegirLugar(enviada, guardada, f.rol),
        referencia: f.referencia ?? `Viaje ${f.operacion}`,
        pideAyuda: f.respuesta === 'ayuda',
      },
      f.operacion,
      correr,
    );
  } else
    await avisarEmergenciaRepartidor(
      env,
      db,
      {
        ...comun,
        rol: 'repartidor',
        lugar: elegirLugar(enviada, await ubicacionGuardada(db, r.actor), 'repartidor'),
        referencia: f.pedido_id ? `Pedido ${f.pedido_id}` : '',
      },
      { codigo: f.codigo, pedidoId: f.pedido_id },
      correr,
    );
  return true;
}
