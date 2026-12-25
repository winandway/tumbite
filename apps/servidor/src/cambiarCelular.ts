import { enviarCorreo, esCorreoDePrueba } from './correo';
import { nuevoId } from './cripto';
import { telefonoParaGuardar } from './cuentaPais';
import type { Env } from './env';
import { ErrorDatos } from './validar';

/**
 * C-CAMBIAR-CELULAR (24 dic 2026, Richard: «una persona que quiera cambiar de número… que dé la opción
 * de cambiarlo, que agregue un nuevo número»). Todos los países.
 *
 * Qué había: con el celular ya confirmado, la pantalla del código respondía «escribe a soporte», y
 * guardar el perfil cambiaba el número SIN código y lo dejaba marcado como confirmado.
 *
 * Qué queda (el estándar de las apps grandes: contraseña + código al número nuevo):
 *  - la persona escribe su número nuevo y su contraseña (`POST /datos/cuentas/telefono/cambiar`);
 *  - el número nuevo queda SIN confirmar y la pantalla del código lo pide (la misma del registro, con
 *    sus topes); donde el código no tiene por dónde salir, la puerta se abre sola, como siempre;
 *  - el permiso de SMS no pasa al número nuevo (C-SMS-CONSENTIMIENTO);
 *  - cada cambio queda anotado (de qué número a cuál) y la persona recibe un aviso por correo;
 *  - no más de MAX_CAMBIOS_CELULAR_DIA al día por cuenta;
 *  - el conductor conectado se desconecta primero, y si hoy ya no puede salir un código al número
 *    nuevo, el cambio no se hace (nadie queda frente a un código que no puede recibir);
 *  - el número nuevo, mientras no se confirme, no sirve para recuperar la cuenta (`recuperarCodigo.ts`).
 * Guardar el perfil (`PATCH /datos/cuentas/yo`) ya no cambia un celular confirmado.
 */
export const MAX_CAMBIOS_CELULAR_DIA = 3;

export const CELULAR_CONFIRMADO_SE_CAMBIA_APARTE =
  'Tu celular ya está confirmado. Para cambiarlo, entra a Configuración y toca «Cambiar número».';

export const DEMASIADOS_CAMBIOS_HOY =
  'Cambiaste tu celular varias veces hoy. Inténtalo mañana o escribe a soporte.';

export const CONDUCTOR_CONECTADO_NO_CAMBIA = 'Desconéctate antes de cambiar tu número de celular.';

type Celular = { telefono: string | null; canonico: string | null };

/**
 * ¿El número que escribió la persona es el que ya tiene? Las cuentas de antes pueden tener el celular
 * guardado como lo escribieron (sin formato internacional y sin su llave): se compara también leyendo
 * el guardado con el mismo país, para no tomar por «otro número» el mismo escrito de otra forma.
 */
export function esElMismoCelular(
  guardado: Celular,
  escrito: Celular,
  pais: string | null,
): boolean {
  if (!guardado.telefono || !escrito.telefono) return false;
  if (guardado.telefono === escrito.telefono) return true;
  if (guardado.canonico && guardado.canonico === escrito.canonico) return true;
  try {
    return telefonoParaGuardar(guardado.telefono, pais).telefono === escrito.telefono;
  } catch {
    // El guardado no se deja leer como número: no es el mismo que uno bien escrito.
    return false;
  }
}

/** El conductor conectado (puede tener un viaje) no cambia su número: primero se desconecta. */
export async function exigirConductorDesconectado(db: D1Database, usuarioId: string, rol: string) {
  if (rol !== 'repartidor') return;
  const f = await db
    .prepare('SELECT conectado FROM repartidores WHERE usuario_id = ?')
    .bind(usuarioId)
    .first<{ conectado: number }>();
  if (Number(f?.conectado ?? 0))
    throw new ErrorDatos(CONDUCTOR_CONECTADO_NO_CAMBIA, 'telefono', 409);
}

export async function exigirCupoDeCambios(db: D1Database, usuarioId: string) {
  const f = await db
    .prepare(
      "SELECT COUNT(*) AS n FROM cambios_telefono WHERE usuario_id = ? AND creado_en >= datetime('now','-1 day')",
    )
    .bind(usuarioId)
    .first<{ n: number }>();
  if (Number(f?.n ?? 0) >= MAX_CAMBIOS_CELULAR_DIA)
    throw new ErrorDatos(DEMASIADOS_CAMBIOS_HOY, 'telefono', 429);
}

/**
 * El cambio, en un solo lote. La anotación reserva el cupo del día en la MISMA escritura que lo cuenta
 * (dos pedidos a la vez no pasan el tope) y el celular solo cambia si esa anotación entró.
 */
export async function hacerElCambio(
  db: D1Database,
  d: {
    usuarioId: string;
    anterior: string | null;
    telefono: string;
    canonico: string | null;
    ip: string | null;
  },
) {
  const id = nuevoId();
  const r = await db.batch([
    db
      .prepare(
        `INSERT INTO cambios_telefono (id, usuario_id, anterior, nuevo, ip)
         SELECT ?1, ?2, ?3, ?4, ?5
          WHERE (SELECT COUNT(*) FROM cambios_telefono
                  WHERE usuario_id = ?2 AND creado_en >= datetime('now','-1 day')) < ?6`,
      )
      .bind(id, d.usuarioId, d.anterior ?? '', d.telefono, d.ip, MAX_CAMBIOS_CELULAR_DIA),
    db
      .prepare(
        `UPDATE usuarios SET telefono = ?1, telefono_canonico = ?2, telefono_verificado_en = NULL,
           sms_consentido_en = NULL, telefono_exigido_en = datetime('now')
          WHERE id = ?3 AND EXISTS (SELECT 1 FROM cambios_telefono WHERE id = ?4)`,
      )
      .bind(d.telefono, d.canonico, d.usuarioId, id),
  ]);
  if (!r[0]?.meta.changes) throw new ErrorDatos(DEMASIADOS_CAMBIOS_HOY, 'telefono', 429);
}

const AVISO = {
  es: {
    asunto: 'Se cambió el celular de tu cuenta',
    cuerpo: (nombre: string, ultimos: string) => `Hola ${nombre}:

Se cambió el número de celular de tu cuenta de Divoox. El número nuevo termina en ${ultimos}.

Si fuiste tú, no tienes que hacer nada.

Si no fuiste tú, cambia tu contraseña y escríbenos ya a soporte@windoce.com para proteger tu cuenta.

El equipo de Divoox`,
  },
  en: {
    asunto: 'Your account phone number was changed',
    cuerpo: (nombre: string, ultimos: string) => `Hi ${nombre},

The phone number of your Divoox account was changed. The new number ends in ${ultimos}.

If it was you, you don't need to do anything.

If it wasn't you, change your password and write to us right away at soporte@windoce.com to protect your account.

The Divoox team`,
  },
};

/** El aviso de seguridad al correo de la cuenta. Nunca frena el cambio. */
export async function avisarCelularCambiado(
  env: Env,
  u: { nombre: string; correo: string; idioma: string },
  telefonoNuevo: string,
) {
  try {
    if (!u.correo || esCorreoDePrueba(u.correo)) return;
    const t = u.idioma === 'en' ? AVISO.en : AVISO.es;
    await enviarCorreo(env, {
      de: 'avisos',
      para: u.correo,
      asunto: t.asunto,
      texto: t.cuerpo(u.nombre.trim().split(/\s+/)[0] ?? '', telefonoNuevo.slice(-4)),
      idioma: u.idioma === 'en' ? 'en' : 'es',
      // C-CORREO-CUPO: aviso de seguridad, indispensable.
      prioridad: 'indispensable',
      tipo: 'celular cambiado',
    });
  } catch (e) {
    console.error('celular: el aviso del cambio no salió', String(e));
  }
}
