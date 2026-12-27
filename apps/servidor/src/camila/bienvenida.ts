import { nombrePropio } from '@tumbite/compartido';
import type { Env } from '../env';
import { gerenteParaConductor } from '../gerenteContacto';
import { mensajeDeCamila } from './cerebro';
import {
  contadorDelLider,
  correoBienvenidaLider,
  liderDe,
  marcarAvisoActivo,
  textoBienvenidaLider,
} from './lideres';
import { anotarPais, personaDeUsuario } from './memoria';

/**
 * C-CAMILA-BIENVENIDA (17 nov 2026) — todos los países. Lo que Camila hace sola, sin que nadie escriba:
 * - al registrarse un conductor: su bienvenida con el paso a paso (en el chat de la app y por correo),
 *   y si quedó en el equipo de un líder (C-REFERIDOS-EQUIPOS), el líder recibe el contador;
 * - al quedar aprobado (primer servicio aprobado): el líder recibe el contador (una sola vez);
 * - al crearse un equipo: el líder recibe el correo de bienvenida con el plan para registrar a su gente.
 * Nunca frena el registro ni la aprobación: cualquier fallo queda en el registro de errores.
 */
/**
 * La bienvenida se presenta UNA sola vez: «Soy Camila, del equipo de soporte». Nunca dice «asistente
 * virtual» (C-CAMILA-SIN-AVISO) y nunca ofrece por sí sola hablar con una persona.
 */
/** Lo que la bienvenida dice del Gerente de Zona del conductor (sale de «Datos para mi equipo»). */
export type GerenteEnBienvenida = {
  nombre: string;
  /** Solo si el conductor es de la zona del Gerente y el Gerente lo cargó (C-GERENTE-CONTACTO). */
  grupoUrl: string | null;
  /** Dígitos con su código de país (sin «+»), o null si el Gerente no tiene WhatsApp. */
  whatsapp: string | null;
  /** C-CONTACTO-DE-ATENCION: quien atiende, si no es el propio Gerente de Zona. */
  atiende?: { nombre: string; whatsapp: string | null } | null;
};

/**
 * C-CAMILA-BIENVENIDA-GERENTE (6 dic 2026, Richard por Gerencia): después de «escríbeme por aquí», el
 * grupo de WhatsApp del equipo de SU Gerente y el contacto del Gerente. Si el Gerente no cargó el
 * enlace, esa línea no sale; sin Gerente, la bienvenida termina como siempre.
 */
function lineasGerente(g: GerenteEnBienvenida | null | undefined, idioma: 'es' | 'en') {
  if (!g?.nombre) return '';
  const lineas: string[] = [];
  if (g.grupoUrl)
    lineas.push(
      idioma === 'en'
        ? `Join the WhatsApp group of ${g.nombre}'s team: ${g.grupoUrl}`
        : `Únete al grupo de WhatsApp del equipo de ${g.nombre}: ${g.grupoUrl}`,
    );
  const wa = g.whatsapp ? `, WhatsApp +${g.whatsapp}` : '';
  lineas.push(
    idioma === 'en'
      ? `Your Zone Manager: ${g.nombre}${wa}`
      : `Tu Gerente de Zona: ${g.nombre}${wa}`,
  );
  // C-CONTACTO-DE-ATENCION: quien atiende a los conductores de la zona, con su cargo.
  if (g.atiende) {
    const w = g.atiende.whatsapp ? `, WhatsApp +${g.atiende.whatsapp}` : '';
    lineas.push(
      idioma === 'en'
        ? `Operations Manager, here to help you: ${g.atiende.nombre}${w}`
        : `Gerente de operaciones, para atenderte: ${g.atiende.nombre}${w}`,
    );
  }
  return `\n\n${lineas.join('\n')}`;
}

export function textoBienvenida(
  nombre: string,
  idioma: 'es' | 'en',
  lider?: string | null,
  gerente?: GerenteEnBienvenida | null,
) {
  const primer = nombrePropio(nombre.split(' ')[0] ?? nombre);
  const delLider = lider ? nombrePropio(lider) : null;
  return idioma === 'en'
    ? `Hi ${primer}, welcome to Divoox. I am Camila, from the support team, and I will walk you through it.${delLider ? ` You signed up on ${delLider}'s team.` : ''}

Your steps to start:
1. In Divoox Driver, open Profile, “Start driving.”
2. Send your document and a photo of your face (top-left menu, “My details and vehicle”).
3. Add your vehicle details. The team reviews everything.
4. When you are approved, top up your balance for fees and slide to go online.

If you get stuck on any step, write to me here.${lineasGerente(gerente, idioma)}`
    : `Hola, ${primer}, te doy la bienvenida a Divoox. Soy Camila, del equipo de soporte, y te acompaño en todo el proceso.${delLider ? ` Te registraste en el equipo de ${delLider}.` : ''}

Tus pasos para empezar:
1. En Divoox Driver, abre Perfil, «Empieza a repartir».
2. Manda tu documento y la foto de tu cara (menú de arriba a la izquierda, «Mis datos y vehículo»).
3. Agrega los datos de tu vehículo. El equipo lo revisa todo.
4. Cuando te aprueben, recarga tu saldo para comisiones y desliza para conectarte.

Si te trabas en algún paso, escríbeme por aquí.${lineasGerente(gerente, idioma)}`;
}

async function avisarAlLider(
  env: Env,
  db: D1Database,
  liderId: string,
  quien: string,
  evento: 'registro' | 'activo',
) {
  const n = await contadorDelLider(db, liderId, env);
  if (!n) return;
  const lider = await personaDeUsuario(db, liderId);
  const en = lider.idioma === 'en';
  const texto =
    evento === 'registro'
      ? en
        ? `${quien} just signed up on your team. You have ${n.registrados} signed up and ${n.activos} approved.`
        : `${quien} acaba de registrarse en tu equipo. Llevas ${n.registrados} registrados y ${n.activos} aprobados.`
      : en
        ? `${quien} on your team is now approved and can take trips. You have ${n.registrados} signed up and ${n.activos} approved.`
        : `${quien}, de tu equipo, ya quedó aprobado y puede recibir carreras. Llevas ${n.registrados} registrados y ${n.activos} aprobados.`;
  await mensajeDeCamila(
    env,
    db,
    lider,
    texto,
    ['app', 'correo'],
    en ? 'Your Divoox team' : 'Tu equipo de Divoox',
  );
}

/** Se llama DESPUÉS de unir al conductor a su equipo (si trajo un código de invitación). */
export async function alRegistrarseConductor(
  env: Env,
  db: D1Database,
  u: { id: string; nombre: string; idioma: 'es' | 'en' },
  /** El país desde donde se registra (cabecera de Cloudflare), si su cuenta todavía no tiene ciudad. */
  paisPeticion?: string,
) {
  try {
    const liderId = await liderDe(db, u.id);
    const lider = liderId
      ? await db
          .prepare('SELECT nombre FROM usuarios WHERE id = ?')
          .bind(liderId)
          .first<{ nombre: string }>()
      : null;
    const persona = await anotarPais(db, await personaDeUsuario(db, u.id), paisPeticion);
    // C-CAMILA-BIENVENIDA-GERENTE: el Gerente de SU zona y SU equipo (la misma pieza que «Tu Gerente
    // de Zona» en Driver). Si falla, la bienvenida sale igual, sin esas líneas.
    const g = await gerenteParaConductor(db, u.id).catch((e: unknown) => {
      console.error('camila: Gerente de la bienvenida', e);
      return null;
    });
    const gerente =
      g?.cargo && g.cargo.usuario_id !== u.id
        ? {
            nombre: g.nombre.split(' ')[0] ?? g.nombre,
            grupoUrl: g.grupoUrl,
            whatsapp: g.waDigitos,
            atiende:
              g.atencion.cargo === 'operaciones'
                ? {
                    nombre: g.atencion.nombre.split(' ')[0] ?? g.atencion.nombre,
                    whatsapp: g.atencion.waDigitos,
                  }
                : null,
          }
        : null;
    await mensajeDeCamila(
      env,
      db,
      persona,
      textoBienvenida(u.nombre, u.idioma, lider?.nombre.split(' ')[0] ?? null, gerente),
      // C-CAMILA-BIENVENIDA-GERENTE: también por WhatsApp, como mensaje libre, SOLO si nos escribió por
      // WhatsApp en las últimas 24 horas (la ventana de Meta; enviarPorCanal lo comprueba). Fuera de la
      // ventana no sale nada por ahí: no hay plantilla de bienvenida del conductor.
      ['app', 'correo', 'whatsapp'],
      u.idioma === 'en' ? 'Welcome to Divoox Driver' : 'Bienvenido a Divoox Driver',
    );
    if (liderId) await avisarAlLider(env, db, liderId, u.nombre, 'registro');
  } catch (e) {
    console.error('camila: bienvenida del conductor', e);
  }
}

/** Un conductor que ya tenía cuenta entra a un equipo con el código (después del registro). */
export async function alUnirseAlEquipo(env: Env, db: D1Database, conductorId: string) {
  try {
    const liderId = await liderDe(db, conductorId);
    if (!liderId) return;
    const c = await db
      .prepare('SELECT nombre FROM usuarios WHERE id = ?')
      .bind(conductorId)
      .first<{ nombre: string }>();
    await avisarAlLider(env, db, liderId, c?.nombre ?? '', 'registro');
  } catch (e) {
    console.error('camila: aviso de registro al líder', e);
  }
}

export async function alActivarseConductor(env: Env, db: D1Database, conductorId: string) {
  try {
    const liderId = await liderDe(db, conductorId);
    if (!liderId || !(await marcarAvisoActivo(db, conductorId))) return;
    const c = await db
      .prepare('SELECT nombre FROM usuarios WHERE id = ?')
      .bind(conductorId)
      .first<{ nombre: string }>();
    await avisarAlLider(env, db, liderId, c?.nombre ?? '', 'activo');
  } catch (e) {
    console.error('camila: aviso de activación al líder', e);
  }
}

/** Al crearse un equipo: el líder recibe su plan, por correo y en su chat de Driver. */
export async function alCrearEquipo(env: Env, db: D1Database, liderId: string, codigo: string) {
  try {
    const u = await db
      .prepare('SELECT nombre, correo, idioma FROM usuarios WHERE id = ?')
      .bind(liderId)
      .first<{ nombre: string; correo: string; idioma: string }>();
    if (!u) return;
    const idioma = u.idioma === 'en' ? 'en' : 'es';
    const persona = await personaDeUsuario(db, liderId);
    await mensajeDeCamila(env, db, persona, textoBienvenidaLider(env, u.nombre, codigo, idioma), [
      'app',
    ]);
    await correoBienvenidaLider(env, {
      nombre: u.nombre,
      correo: u.correo,
      idioma,
      codigo,
      personaId: persona.id,
    });
  } catch (e) {
    console.error('camila: bienvenida del líder', e);
  }
}
