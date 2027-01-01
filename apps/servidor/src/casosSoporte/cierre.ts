import type { Env } from '../env';
import { correosEquipo } from '../avisosEquipo';
import { baseDeLaCuenta } from '../basesDelPais';
import { enviarCorreo } from '../correo';
import { notificar } from '../notificaciones';
import { type CierreAprendido, aprenderDeCierre } from './aprendizaje';
import { type Aprendido, type PasoPublico, type ResultadoPaso, cerrarCaso } from './casos';
import { contactoDe, personaPorId } from './codigos';
import { type CasoPublico, notasPublicas, numeroDeCaso, ultimaDelEquipo } from './publico';

/**
 * C-CASOS-SOPORTE (25 dic 2026, Richard) — todos los países. Cerrar un caso de punta a punta: la nota
 * final y su correo a quien lo pidió, lo aprendido en su grupo, el aviso al tercero afectado por el
 * canal que ya usa, y el aviso al equipo cuando el problema se repite por tercera vez.
 */
export type Cierre = {
  quien: string;
  paso: PasoPublico;
  aprendido: Aprendido;
  tema: string;
  frases?: string;
  interna?: string;
  /** Lo que se le dice al conductor, cliente o comercio afectado. Sin esto, no se le avisa. */
  avisoAlAfectado?: string;
};

const TITULO_AFECTADO = { es: 'Tu caso quedó resuelto', en: 'Your case is resolved' } as const;

/** El aviso al tercero: la campana de su app y, si lo tiene confirmado, su correo. */
async function avisarAlAfectado(env: Env, db: D1Database, caso: CasoPublico, texto: string) {
  const cuerpo = texto.replace(/\s+/g, ' ').trim().slice(0, 300);
  if (!caso.afectado_id || !cuerpo) return 'sin_aviso' as const;
  // Su cuenta, sus teléfonos y su campana están en la base donde vive.
  const suya = await baseDeLaCuenta(db, caso.afectado_id, caso.zona_id);
  const u = await suya
    .prepare('SELECT correo, correo_confirmado_en, idioma, activo FROM usuarios WHERE id = ?')
    .bind(caso.afectado_id)
    .first<{
      correo: string;
      correo_confirmado_en: string | null;
      idioma: string | null;
      activo: number;
    }>();
  if (!u || Number(u.activo) !== 1) return 'sin_aviso' as const;
  const idioma = u.idioma === 'en' ? 'en' : 'es';
  await notificar(env, suya, caso.afectado_id, (i) => ({
    titulo: TITULO_AFECTADO[i === 'en' ? 'en' : 'es'],
    cuerpo,
    datos: { tipo: 'caso_soporte' },
  })).catch((e: unknown) => console.error('casos de soporte: aviso al afectado', String(e)));
  if (u.correo_confirmado_en && !/\.invalid$/i.test(u.correo))
    await enviarCorreo(env, {
      de: 'soporte',
      para: u.correo,
      // eslint-disable-next-line security/detect-object-injection -- idioma es una unión cerrada (es | en)
      asunto: TITULO_AFECTADO[idioma],
      texto: `${cuerpo}\n\n${idioma === 'en' ? 'Divoox Support' : 'Soporte Divoox'}`,
      idioma,
      prioridad: 'normal',
      tipo: 'caso_soporte',
    }).catch((e: unknown) => console.error('casos de soporte: correo al afectado', String(e)));
  return 'avisado' as const;
}

/** El problema se repitió por tercera vez: sube a la fila. Se le dice al equipo, una sola vez. */
async function avisarQueSubio(
  env: Env,
  tema: string,
  problema: string,
  veces: number,
  pais: string,
) {
  const destinos = await correosEquipo(env, 'sistema');
  await Promise.all(
    destinos.map((para) =>
      enviarCorreo(env, {
        de: 'avisos',
        para,
        asunto: `Problema repetido en casos de gerencias: ${tema}`,
        texto: [
          `El problema «${tema}» (${pais}) ya salió ${veces} veces en casos de gerencias.`,
          problema,
          'Subió solo a la fila para arreglarlo de raíz. Está en el panel, en Casos › Lo aprendido.',
        ].join('\n\n'),
        idioma: 'es',
        prioridad: 'normal',
        tipo: 'caso_soporte_equipo',
        historial: false,
      }).catch((e: unknown) => console.error('casos de soporte: aviso de repetido', String(e))),
    ),
  );
}

export type ResultadoCierre = ResultadoPaso & {
  afectado: 'avisado' | 'sin_aviso';
  solucionId: string | null;
  veces: number;
  subioALaFila: boolean;
};

export async function cerrarConTodo(
  env: Env,
  db: D1Database,
  casoId: string,
  d: Cierre,
): Promise<ResultadoCierre> {
  const r = await cerrarCaso(env, db, casoId, {
    quien: d.quien,
    paso: d.paso,
    aprendido: d.aprendido,
    ...(d.interna ? { interna: d.interna } : {}),
  });
  const persona = await personaPorId(db, r.caso.persona_id);
  const contacto = persona ? await contactoDe(db, persona) : null;
  const final = ultimaDelEquipo(await notasPublicas(db, casoId));
  const aprender: CierreAprendido = {
    casoId,
    pais: r.caso.pais,
    tipo: r.caso.tipo,
    tema: d.tema,
    ...(d.frases ? { frases: d.frases } : {}),
    aprendido: d.aprendido,
    correo: [final?.hicimos, final?.falta, final?.te_toca].filter(Boolean).join('\n'),
    nombres: [contacto?.nombre ?? '', r.caso.afectado_nombre],
    quien: d.quien,
  };
  // Lo aprendido nunca tumba un cierre que ya quedó hecho.
  const aprendido = await aprenderDeCierre(db, aprender).catch((e: unknown) => {
    console.error(`casos de soporte: ${numeroDeCaso(r.caso.numero)} cerró sin aprender`, String(e));
    return null;
  });
  if (aprendido?.subio)
    await avisarQueSubio(
      env,
      aprendido.grupo.tema,
      aprendido.grupo.problema,
      aprendido.grupo.veces,
      aprendido.grupo.pais,
    );
  const afectado = d.avisoAlAfectado
    ? await avisarAlAfectado(env, db, r.caso, d.avisoAlAfectado)
    : ('sin_aviso' as const);
  return {
    ...r,
    afectado,
    solucionId: aprendido?.grupo.id ?? null,
    veces: aprendido?.grupo.veces ?? 0,
    subioALaFila: aprendido?.subio ?? false,
  };
}
