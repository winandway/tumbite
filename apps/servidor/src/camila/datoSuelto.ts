import { enmascararCorreo, enmascararTelefono, telefonoCanonico } from '@tumbite/compartido';
import type { Env } from '../env';
import { CODIGO_REENVIOS_AGOTADOS, mandarConfirmacion } from '../rutas/cuentas';
import { ErrorDatos } from '../validar';
import type { IdiomaCamila } from './identidad';
import type { Persona } from './memoria';

/**
 * C-CAMILA-DATO-SUELTO (1 dic 2026, Richard) — todos los países. Un Gerente de Zona de El Vigía
 * recibió el correo de Camila «tu correo sigue sin confirmar» y contestó por WhatsApp solo con su
 * número. Camila le dio la frase genérica («una persona te responderá») y nadie lo atendió.
 *
 * Cuando alguien con cuenta le contesta a Camila con un dato suelto (un número de teléfono, un correo o
 * un código), Camila entiende qué pasa SIN IA (va antes del permiso de IA, como el formulario):
 * - busca SU cuenta (la de la conversación; nunca la de otra persona),
 * - le dice en qué va: correo, celular y papeles,
 * - y le vuelve a mandar lo que falte (el correo de confirmación, una vez cada 10 minutos).
 * Sin cuenta en la conversación no hace nada aquí: no se revela si un número o un correo tienen cuenta.
 */
export type DatoSuelto = { tipo: 'telefono' | 'correo' | 'codigo'; valor: string };

const SOLO_CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
/** Palabras que pueden acompañar al dato sin que deje de ser «un dato suelto». */
const RELLENO =
  /\b(mi|es|el|este|ese|numero|número|telefono|teléfono|celular|cel|correo|email|mail|codigo|código|aqui|aquí|esta|está|my|number|phone|is|the|code|here|ok|hola|hello|hi|buenas|gracias|thanks)\b/giu;

/** ¿El mensaje es solo un dato (con, a lo sumo, unas palabras de relleno)? */
export function leerDatoSuelto(texto: string): DatoSuelto | null {
  const limpio = texto.trim().replace(/[.,;:!¡?¿]+$/u, '');
  if (!limpio || limpio.length > 60) return null;
  if (SOLO_CORREO.test(limpio)) return { tipo: 'correo', valor: limpio.toLowerCase() };
  const sinRelleno = limpio.replace(RELLENO, ' ').replace(/[:=]/g, ' ').trim();
  if (SOLO_CORREO.test(sinRelleno)) return { tipo: 'correo', valor: sinRelleno.toLowerCase() };
  // Solo dígitos y los signos con que se escribe un teléfono.
  if (!/^[+\d][\d\s().-]*$/.test(sinRelleno)) return null;
  const digitos = sinRelleno.replace(/\D/g, '');
  if (digitos.length >= 7 && digitos.length <= 15) return { tipo: 'telefono', valor: digitos };
  if (digitos.length >= 4 && digitos.length <= 6) return { tipo: 'codigo', valor: digitos };
  return null;
}

type Cuenta = {
  id: string;
  nombre: string;
  correo: string;
  idioma: string | null;
  rol: string;
  telefono: string | null;
  telefono_canonico: string | null;
  correo_ok: number;
  telefono_ok: number;
  kyc: string | null;
  pais: string | null;
  reenviado: number;
};

const APP: Record<string, { es: string; en: string }> = {
  repartidor: { es: 'Divoox Driver', en: 'Divoox Driver' },
  restaurante: { es: 'el panel de tu restaurante', en: 'your restaurant dashboard' },
  cliente: { es: 'la app de Divoox', en: 'the Divoox app' },
};

/** El turno de Camila para un dato suelto, o null si no aplica (sigue el flujo de siempre). */
export async function turnoDatoSuelto(
  c: { env: Env; db: D1Database; persona: Persona; idioma: IdiomaCamila; sinCuenta: boolean },
  escrito: string,
): Promise<{ respuesta: string; herramienta: string } | null> {
  const dato = leerDatoSuelto(escrito);
  if (!dato || !c.persona.usuario_id || c.sinCuenta) return null;
  const u = await c.db
    .prepare(
      `SELECT u.id, u.nombre, u.correo, u.idioma, u.rol, u.telefono, u.telefono_canonico,
              u.correo_confirmado_en IS NOT NULL AS correo_ok,
              u.telefono_verificado_en IS NOT NULL AS telefono_ok,
              k.estado AS kyc, z.pais,
              EXISTS (SELECT 1 FROM confirmaciones f WHERE f.usuario_id = u.id
                        AND f.usada_en IS NULL AND f.creada_en > datetime('now', '-10 minutes')) AS reenviado
         FROM usuarios u
         LEFT JOIN kyc k ON k.usuario_id = u.id
         LEFT JOIN zonas z ON z.id = u.zona_id
        WHERE u.id = ? AND u.activo = 1`,
    )
    .bind(c.persona.usuario_id)
    .first<Cuenta>();
  if (!u) return null;
  const en = c.idioma === 'en';
  const nombre = (u.nombre || '').trim().split(/\s+/)[0] || (en ? 'there' : '');
  const app = (new Map(Object.entries(APP)).get(u.rol) ?? {
    es: 'la app de Divoox',
    en: 'the Divoox app',
  })[en ? 'en' : 'es'];
  const lineas: string[] = [];

  // Lo que escribió, leído contra SU cuenta.
  if (dato.tipo === 'telefono') {
    const suyo = telefonoCanonico(dato.valor, u.pais) ?? dato.valor;
    // La forma normalizada de la cuenta; si falta (cuentas de antes), se saca del teléfono guardado.
    const deLaCuenta = u.telefono_canonico || telefonoCanonico(u.telefono, u.pais);
    const igual = Boolean(deLaCuenta) && suyo === deLaCuenta;
    lineas.push(
      igual
        ? en
          ? 'That is the phone number on your account.'
          : 'Ese es el número de celular de tu cuenta.'
        : u.telefono
          ? en
            ? `That number isn’t the one on your account (it ends in ${enmascararTelefono(u.telefono).slice(-4)}). If you want to change it, you can do it from ${app} when you confirm your phone.`
            : `Ese número no es el de tu cuenta (el de tu cuenta termina en ${enmascararTelefono(u.telefono).slice(-4)}). Si quieres cambiarlo, lo haces en ${app} al confirmar tu celular.`
          : en
            ? `Your account has no phone number yet: add it in ${app}.`
            : `Tu cuenta todavía no tiene celular: agrégalo en ${app}.`,
    );
  } else if (dato.tipo === 'correo') {
    lineas.push(
      dato.valor === u.correo.toLowerCase()
        ? en
          ? 'That is the email on your account.'
          : 'Ese es el correo de tu cuenta.'
        : en
          ? `Your account uses a different email (${enmascararCorreo(u.correo)}).`
          : `Tu cuenta usa otro correo (${enmascararCorreo(u.correo)}).`,
    );
  } else {
    lineas.push(
      en
        ? `Codes are entered in ${app}, not here. Never share a code with anyone, not even with us.`
        : `Los códigos se escriben en ${app}, no aquí. No compartas un código con nadie, ni con nosotros.`,
    );
  }

  // En qué va su cuenta, y lo que falte se le vuelve a mandar.
  let reenviado: 'si' | 'reciente' | 'tope' | 'no' = 'no';
  if (!Number(u.correo_ok)) {
    if (Number(u.reenviado)) reenviado = 'reciente';
    else {
      // C-ENLACE-CORREO-LIGADO: pedírselo a Camila es el mismo reenvío que pide la persona en su app, con
      // el mismo tope diario por cuenta. Alcanzado el tope no es un fallo: se le dice que ya los tiene.
      let tope = false;
      const r = await mandarConfirmacion(
        c.env,
        c.db,
        {
          id: u.id,
          nombre: u.nombre,
          correo: u.correo,
          idioma: u.idioma === 'en' ? 'en' : 'es',
        },
        false,
        true,
      ).catch((e: unknown) => {
        if (e instanceof ErrorDatos && e.codigo === CODIGO_REENVIOS_AGOTADOS) tope = true;
        else console.error('camila: reenviar la confirmación del correo', e);
        return null;
      });
      if (r && !r.ok) console.error('camila: la confirmación no salió', r.motivo);
      reenviado = tope ? 'tope' : r?.ok ? 'si' : 'no';
    }
  }
  const mascara = enmascararCorreo(u.correo);
  lineas.push(
    Number(u.correo_ok)
      ? en
        ? 'Your email: confirmed.'
        : 'Tu correo: confirmado.'
      : reenviado === 'si'
        ? en
          ? `Your email: not confirmed yet. I just sent the confirmation email again to ${mascara}. Tap «Confirm my email» in it, and check your spam folder too.`
          : `Tu correo: sin confirmar. Te acabo de reenviar el correo de confirmación a ${mascara}. Toca «Confirmar mi correo» en ese mensaje, y búscalo también en correo no deseado.`
        : reenviado === 'reciente'
          ? en
            ? `Your email: not confirmed yet. I sent the confirmation email to ${mascara} a few minutes ago: check your inbox and spam folder.`
            : `Tu correo: sin confirmar. Te mandé el correo de confirmación a ${mascara} hace unos minutos: búscalo en tu bandeja y en correo no deseado.`
          : reenviado === 'tope'
            ? en
              ? `Your email: not confirmed yet. I’ve already sent several confirmation emails to ${mascara} today: check your inbox and spam folder. The latest one still works.`
              : `Tu correo: sin confirmar. Hoy ya te mandé varios correos de confirmación a ${mascara}: búscalos en tu bandeja y en correo no deseado. El último sigue sirviendo.`
            : en
              ? `Your email: not confirmed yet. Open ${app} and ask for the confirmation email again.`
              : `Tu correo: sin confirmar. Entra a ${app} y pide otra vez el correo de confirmación.`,
  );
  lineas.push(
    Number(u.telefono_ok)
      ? en
        ? 'Your phone: confirmed.'
        : 'Tu celular: confirmado.'
      : en
        ? `Your phone: not confirmed yet. Open ${app}, tap «Confirm» on «Confirm your phone» and type the 6-digit code we send you by text or WhatsApp.`
        : `Tu celular: sin confirmar. Abre ${app}, toca «Confirmar» en «Confirma tu celular» y escribe el código de 6 números que te llega por SMS o WhatsApp.`,
  );
  if (u.rol === 'repartidor') {
    const k = u.kyc;
    lineas.push(
      k === 'aprobado'
        ? en
          ? 'Your documents: approved.'
          : 'Tus papeles: aprobados.'
        : k === 'pendiente'
          ? en
            ? 'Your documents: our team is reviewing them.'
            : 'Tus papeles: nuestro equipo los está revisando.'
          : k === 'rechazado'
            ? en
              ? `Your documents: something needs fixing. Open ${app} to see what.`
              : `Tus papeles: hay algo que corregir. Abre ${app} para ver qué.`
            : en
              ? `Your documents: not sent yet. Send them from ${app}.`
              : `Tus papeles: todavía no los mandas. Envíalos desde ${app}.`,
    );
  }
  const saludo = en
    ? `Hi, ${nombre}. I found your account.`
    : `Hola, ${nombre}. Ya ubiqué tu cuenta.`;
  return {
    respuesta: [saludo, ...lineas].join('\n\n'),
    herramienta: `dato_suelto:${dato.tipo}`,
  };
}
