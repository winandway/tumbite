import { z } from 'zod';
import {
  AREAS_CANDIDATO,
  HORARIO_CANDIDATO,
  HORAS_CANDIDATO,
  INVERSION_CANDIDATO,
  TEXTO_AREA,
  TEXTO_HORARIO,
  TEXTO_HORAS_CANDIDATO,
  TEXTO_INVERSION,
  errorCelularServidor,
  errorCorreo,
  errorNombre,
  nombreLimpio,
  textoDe,
  textoPerfil,
  type Idioma,
} from '@tumbite/compartido';
import type { Env } from './env';
import { nuevoId } from './cripto';
import { enviarCorreo, esCorreoDePrueba } from './correo';
import { rutaSuperadmin } from './superadmin';
import { nombreVisible } from './invitacionGerente';
import {
  camposPerfil,
  columnasPerfil,
  correoUnaVez,
  experienciaDe,
  lineasPerfil,
  perfilDe,
  revisarPerfil,
  traePerfil,
} from './candidatoCapital';

/**
 * C-CANDIDATO-GERENTE (15 dic 2026, orden de Richard por Gerencia; todos los países). Quien se
 * registra en una ciudad sin servicio, o con servicio pero sin Gerente de Zona, recibe la invitación a
 * ser su Gerente de Zona (nunca «no hay servicio» ni «no hay gerente»). El formulario corto se guarda
 * en la MISMA tabla que la postulación de la web (`postulaciones_gerente`, origen «registro»): una sola
 * lista de candidatos en el superadmin, con su contador en el menú.
 */

/** El esquema del formulario corto, con sus avisos en el idioma de quien escribe. */
export function esquemaCandidato(idioma: Idioma) {
  const en = idioma === 'en';
  const texto = (min: number, max: number, es: string, ing: string) =>
    z
      .string()
      .trim()
      .min(min, { error: en ? ing : es })
      .max(max, { error: en ? `Up to ${max} characters.` : `Hasta ${max} caracteres.` });
  const elige = { error: en ? 'Choose an option.' : 'Elige una opción.' };
  return z
    .object({
      nombre: z
        .string()
        .superRefine((v, ctx) => {
          const m = errorNombre(v, idioma, true);
          if (m) ctx.addIssue({ code: 'custom', message: m });
        })
        .transform(nombreLimpio),
      celular: z.string().trim().max(30).default(''),
      correo: z.string().trim().max(160).default(''),
      pais: texto(2, 80, 'Elige tu país.', 'Choose your country.'),
      zona: texto(2, 120, 'Escribe tu ciudad o zona.', 'Enter your city or area.'),
      horas: z.enum(HORAS_CANDIDATO, {
        error: en ? 'Choose how much time.' : 'Elige cuánto tiempo.',
      }),
      horario: z.enum(HORARIO_CANDIDATO, {
        error: en ? 'Choose a time.' : 'Elige un horario.',
      }),
      idioma: z.enum(['es', 'en']).default('es'),
      // Lo que mandan las versiones de las apps que ya están en las tiendas (antes del perfil). Las
      // nuevas mandan el perfil de emprendedor en su lugar; una de las dos formas tiene que venir entera.
      areas: z.array(z.enum(AREAS_CANDIDATO)).max(AREAS_CANDIDATO.length).optional(),
      conoceConductores: z.enum(['si', 'no'], elige).optional(),
      conoceDetalle: z.string().trim().max(600).default(''),
      inversion: z.enum(INVERSION_CANDIDATO, elige).optional(),
      porque: z.string().trim().max(1500).optional(),
      // C-CANDIDATO-CAPITAL: el perfil de emprendedor (si llega una pregunta, se exigen todas).
      ...camposPerfil(idioma),
    })
    .superRefine((d, ctx) => {
      if (traePerfil(d)) revisarPerfil(d, ctx, idioma, true);
      else {
        // Una versión vieja de la app: sus preguntas de siempre siguen siendo obligatorias.
        if (!d.areas?.length)
          ctx.addIssue({
            code: 'custom',
            path: ['areas'],
            message: en ? 'Choose at least one.' : 'Elige al menos una.',
          });
        if (!d.conoceConductores)
          ctx.addIssue({
            code: 'custom',
            path: ['conoceConductores'],
            message: en ? 'Choose yes or no.' : 'Elige sí o no.',
          });
        if (!d.inversion)
          ctx.addIssue({ code: 'custom', path: ['inversion'], message: elige.error });
        if ((d.porque ?? '').length < 10)
          ctx.addIssue({
            code: 'custom',
            path: ['porque'],
            message: en ? 'Tell us why you are interested.' : 'Cuéntanos por qué te interesa.',
          });
      }
      if (!d.celular && !d.correo) {
        ctx.addIssue({
          code: 'custom',
          path: ['celular'],
          message: en
            ? 'Leave your mobile or your email so we can call you.'
            : 'Deja tu celular o tu correo para poder llamarte.',
        });
        return;
      }
      if (d.celular) {
        const m = !d.celular.startsWith('+')
          ? en
            ? 'Start with your country code, for example +58 or +1.'
            : 'Empieza con el código de tu país, por ejemplo +58 o +1.'
          : errorCelularServidor(d.celular, null, idioma);
        if (m) ctx.addIssue({ code: 'custom', path: ['celular'], message: m });
      }
      if (d.correo) {
        const m = errorCorreo(d.correo, idioma);
        if (m) ctx.addIssue({ code: 'custom', path: ['correo'], message: m });
      }
    })
    .transform((d) => ({
      ...d,
      celular: d.celular.replace(/[^\d+]/g, ''),
      correo: d.correo.toLowerCase(),
      perfil: perfilDe(d),
    }));
}

export type CandidatoValido = z.output<ReturnType<typeof esquemaCandidato>>;

/** El correo al equipo: todo lo que escribió la persona y el enlace a su ficha. */
export function correoEquipoCandidato(d: CandidatoValido, enlace: string, prueba: boolean) {
  const es = (t: Record<string, { es: string; en: string }>, k: string) => textoDe(t, k, 'es');
  const viejo = d.perfil
    ? []
    : [
        `Experiencia: ${(d.areas ?? []).map((a) => es(TEXTO_AREA, a)).join(', ') || '—'}`,
        `¿Conoce conductores o grupos de taxi o moto?: ${d.conoceConductores === 'si' ? 'Sí' : 'No'}${d.conoceDetalle ? ` · ${d.conoceDetalle}` : ''}`,
        `Publicidad local: ${d.inversion ? es(TEXTO_INVERSION, d.inversion) : '—'}`,
        '',
        `Por qué le interesa:\n${d.porque ?? ''}`,
      ];
  return [
    prueba ? '(MARCADA COMO PRUEBA: no es una postulación real.)' : '',
    'Llegó desde el registro de la app o la web (zona sin servicio o sin Gerente).',
    `Nombre: ${d.nombre}`,
    `Celular: ${d.celular || '—'}`,
    `Correo: ${d.correo || '—'}`,
    `País: ${d.pais}`,
    `Ciudad o zona: ${d.zona}`,
    `Tiempo: ${es(TEXTO_HORAS_CANDIDATO, d.horas)}`,
    `Mejor horario para llamarlo: ${es(TEXTO_HORARIO, d.horario)}`,
    ...viejo,
    '',
    ...lineasPerfil(d.perfil),
    '',
    `Verlo en el panel: ${enlace}`,
  ]
    .filter((l, i) => i > 0 || l)
    .join('\n');
}

function adminsDe(env: Env): string[] {
  return (env.ADMIN_CORREOS ?? '')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);
}

/** Guarda el candidato (una fila) y avisa al equipo. Los correos nunca frenan la respuesta. */
export async function guardarCandidato(
  env: Env,
  db: D1Database,
  d: CandidatoValido,
  cuentaId: string | null,
  sitio: string,
  esPruebaCuenta: boolean,
): Promise<string> {
  const id = nuevoId();
  const prueba = esPruebaCuenta || (d.correo ? esCorreoDePrueba(d.correo) : false);
  const perfil = columnasPerfil(d.perfil);
  const p = d.perfil;
  await db
    .prepare(
      `INSERT INTO postulaciones_gerente (id, nombre, documento, celular, correo, pais, zona,
           experiencia, horas, conoce_lineas, lineas_detalle, porque, idioma, es_prueba,
           origen, cuenta_id, areas, inversion, horario_llamada, estimado, prioridad, perfil_json,
           dedicacion, como_consigue, redes, tiene_local)
         VALUES (?, ?, '', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'registro', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      id,
      d.nombre,
      d.celular,
      d.correo,
      d.pais,
      d.zona,
      p ? experienciaDe(p) : (d.areas ?? []).map((a) => textoDe(TEXTO_AREA, a, 'es')).join(', '),
      d.horas,
      (p ? p.lineas !== 'no' : d.conoceConductores === 'si') ? 1 : 0,
      p ? '' : d.conoceConductores === 'si' ? d.conoceDetalle : '',
      p ? p.plan : (d.porque ?? ''),
      d.idioma,
      prueba ? 1 : 0,
      cuentaId,
      (d.areas ?? []).join(','),
      d.inversion ?? '',
      d.horario,
      perfil.estimado,
      perfil.prioridad,
      perfil.json,
      p ? textoPerfil('cargo', p.cargo, 'es') : '',
      p ? p.plan : '',
      p ? p.instagram : '',
      p?.local === 'si' ? 1 : 0,
    )
    .run();
  const ruta = await rutaSuperadmin(env);
  const enlace = `${sitio}/panel${ruta ? `/${ruta}` : ''}/zone-manager-applications/${id}`;
  for (const para of adminsDe(env))
    await enviarCorreo(env, {
      de: 'avisos',
      para,
      idioma: 'es',
      ...(d.correo ? { responderA: d.correo } : {}),
      asunto: `${prueba ? '[PRUEBA] ' : ''}Candidato a Gerente de Zona · ${d.nombre} · ${d.zona}, ${d.pais}`,
      texto: correoEquipoCandidato(d, enlace, prueba),
    }).catch((e: unknown) => console.warn('candidato gerente: correo al equipo', e));
  // C-CANDIDATO-CAPITAL: «Recibimos tu postulación» (si dejó correo), una sola vez y anotado.
  await correoUnaVez(env, db, id, 'recibida');
  return id;
}

/**
 * «Demanda por zona»: cuántas personas se registraron en cada ciudad sin servicio (las que esperan su
 * ciudad) y en cada zona abierta sin Gerente, con cuántos candidatos hay ahí. Solo lee; sin cuentas de
 * prueba. Para saber dónde buscar Gerente primero.
 */
export async function demandaPorZona(db: D1Database) {
  const [espera, sinGerente, candidatos] = await db.batch([
    db.prepare(
      `SELECT lugar_pais AS pais, lugar_estado AS estado, lugar_ciudad AS ciudad,
              COUNT(*) AS personas,
              SUM(rol = 'cliente') AS clientes,
              SUM(rol = 'repartidor') AS conductores,
              SUM(rol = 'restaurante') AS negocios
         FROM usuarios
        WHERE lugar_espera = 1 AND zona_id IS NULL AND activo = 1 AND es_prueba = 0
          AND lugar_ciudad IS NOT NULL
        GROUP BY lugar_pais, lugar_estado, lugar_ciudad
        ORDER BY personas DESC LIMIT 200`,
    ),
    db.prepare(
      `SELECT z.id AS zona_id, z.nombre AS ciudad, z.pais AS pais,
              COUNT(u.id) AS personas,
              SUM(u.rol = 'cliente') AS clientes,
              SUM(u.rol = 'repartidor') AS conductores,
              SUM(u.rol = 'restaurante') AS negocios
         FROM zonas z
         JOIN usuarios u ON u.zona_id = z.id AND u.activo = 1 AND u.es_prueba = 0
        WHERE NOT EXISTS (SELECT 1 FROM gerentes_zona g WHERE g.zona_id = z.id AND g.fin_en IS NULL)
          AND z.nombre NOT LIKE '%(pruebas)%'
        GROUP BY z.id
        ORDER BY personas DESC LIMIT 200`,
    ),
    db.prepare(
      `SELECT lower(trim(zona)) AS zona, COUNT(*) AS candidatos
         FROM postulaciones_gerente WHERE es_prueba = 0 AND estado != 'rechazada'
        GROUP BY 1`,
    ),
  ]);
  const porZona = new Map<string, number>();
  for (const r of (candidatos?.results ?? []) as { zona: string; candidatos: number }[])
    porZona.set(r.zona, Number(r.candidatos));
  const cand = (ciudad: string) => porZona.get(ciudad.trim().toLowerCase()) ?? 0;
  type Fila = {
    pais: string | null;
    estado?: string | null;
    ciudad: string;
    personas: number;
    clientes: number;
    conductores: number;
    negocios: number;
    zona_id?: string;
  };
  const filas = (rs: unknown[] | undefined, motivo: 'sin_servicio' | 'sin_gerente') =>
    ((rs ?? []) as Fila[]).map((r) => ({
      motivo,
      pais: r.pais ?? '',
      estado: r.estado ?? null,
      ciudad: motivo === 'sin_gerente' ? nombreVisible(r.ciudad) : r.ciudad,
      zonaId: r.zona_id ?? null,
      personas: Number(r.personas ?? 0),
      clientes: Number(r.clientes ?? 0),
      conductores: Number(r.conductores ?? 0),
      negocios: Number(r.negocios ?? 0),
      candidatos: cand(motivo === 'sin_gerente' ? nombreVisible(r.ciudad) : r.ciudad),
    }));
  return [...filas(espera?.results, 'sin_servicio'), ...filas(sinGerente?.results, 'sin_gerente')]
    .sort((a, b) => b.personas - a.personas)
    .slice(0, 300);
}
