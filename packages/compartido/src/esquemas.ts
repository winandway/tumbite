import { z } from 'zod';
import { zCelular, zNombreCompleto } from './casillas';
import { correoConErrata } from './sugerirCorreo';

/** Esquemas de datos compartidos: el servidor valida con ellos y las apps los usan para sus tipos. */

export const ROLES = ['cliente', 'repartidor', 'restaurante', 'admin'] as const;
export type Rol = (typeof ROLES)[number];
export const ROLES_PUBLICOS = ['cliente', 'repartidor', 'restaurante'] as const;

/** C-CORREO-ERRATA: el mensaje del servidor (su traducción vive en mensajesEn.ts). */
export const MENSAJE_CORREO_ERRATA =
  'Revisa tu correo: lo que va después de la arroba tiene un error de escritura.';

/** Para `.refine(correoSinErrata, ERRATA_CORREO)` en cualquier casilla de correo (vacío pasa). */
export const correoSinErrata = (v: string | undefined) => !v || !correoConErrata(v);
export const ERRATA_CORREO = { error: MENSAJE_CORREO_ERRATA } as const;

/**
 * C-CORREO-ERRATA (30 nov 2026, todos los países): todo correo NUEVO de una cuenta pasa por aquí.
 * Rechaza las erratas seguras de los proveedores grandes (gmsil.com, gmial.com, hotmial.com…).
 */
export const zCorreoNuevo = () =>
  z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email({ error: 'Escribe un correo válido.' }))
    .refine(correoSinErrata, ERRATA_CORREO);

const correo = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email({ error: 'Escribe un correo válido.' }));
const clave = z
  .string()
  .min(8, { error: 'La contraseña debe tener al menos 8 caracteres.' })
  .max(200, { error: 'La contraseña es demasiado larga.' });

export const esquemaRegistro = z
  .object({
    // C-CASILLA-CON-SU-TIPO (27 nov 2026): nombre y apellido, solo letras; nunca un correo ni números.
    nombre: zNombreCompleto(),
    correo: zCorreoNuevo(),
    clave,
    rol: z.enum(ROLES_PUBLICOS),
    // C-CASILLA-CON-SU-TIPO: el celular lleva solo números (y el «+»); nunca letras.
    telefono: zCelular().pipe(z.string().trim().max(30)).optional(),
    fechaNacimiento: z.iso.date({ error: 'La fecha debe ser AAAA-MM-DD.' }).optional(),
    idioma: z.enum(['es', 'en']).default('en'),
    // C-SMS-CONSENTIMIENTO: la casilla de SMS, aparte y sin marcar. No marcarla no impide registrarse.
    smsConsentimiento: z.boolean().default(false),
    canal: z.enum(['web', 'app']).optional(),
    // C-REFERIDOS-EQUIPOS: el código con el que lo invitaron (de un equipo o de una persona).
    invitacion: z.string().trim().max(20).optional(),
    // C-ENLACE-INVITA-SOLO (14 dic 2026): el código del enlace con que se abrió la app. Nunca frena el
    // registro: si no vale se ignora en silencio (no hay casilla donde decirlo, C-REGISTRO-SIN-CODIGO).
    invitacionSola: z.string().trim().max(40).optional(),
    // C-TELEFONO-E164: el país del celular que eligió en la pantalla (el número se lee con él).
    paisTelefono: z.string().trim().toUpperCase().length(2).optional(),
    // C-TELEFONO-AL-REGISTRARSE (22 nov 2026): la app trae la pantalla del código por SMS. Solo esas
    // cuentas quedan obligadas a confirmar el celular (las apps viejas no la tienen: nadie se atrapa).
    verificaTelefono: z.boolean().optional(),
    // C-REGISTRO-TODO-EL-PAIS (25 nov 2026): dónde vive (`LugarCuenta`, lugarCuenta.ts). Opcional: las
    // apps viejas no lo mandan. El servidor lo lee con `leerLugarCuenta`; uno mal formado se ignora
    // (queda en el registro de errores) y nunca impide crear la cuenta.
    lugar: z.unknown().optional(),
    // C-META-MEDICION (30 nov 2026): de dónde llegó (anuncio, campaña, equipo). La app manda el
    // Play Install Referrer tal cual; la web lo deja en la cookie `divoox_origen`. Opcional: el
    // servidor lo lee con cuidado (medicionMeta.ts) y uno raro se ignora, nunca impide registrarse.
    origen: z.object({ installReferrer: z.string().max(1000).optional() }).optional(),
  })
  .refine((d) => !d.correo.endsWith('@windoce.com') || /soporte/i.test(d.nombre), {
    error: 'Las cuentas de nuestro equipo deben llevar «Soporte» en el nombre.',
    path: ['nombre'],
  });
export type DatosRegistro = z.input<typeof esquemaRegistro>;

export const esquemaEntrar = z.object({
  correo,
  clave: z.string().min(1, { error: 'Escribe tu contraseña.' }).max(200),
  // C-CUENTA-UNICA: la app sabe ofrecer el papel que falta (las publicadas antes no lo mandan).
  cuentaUnica: z.boolean().optional(),
  // C-CUENTA-UNICA: la persona tocó «Activar mi cuenta de cliente» / «Empezar mi registro de conductor»
  // y marcó la casilla de los términos de ese papel.
  activarPapel: z.boolean().optional(),
  aceptaTerminosPapel: z.boolean().optional(),
});
export type DatosEntrar = z.infer<typeof esquemaEntrar>;

export const esquemaUsuario = z.object({
  id: z.string(),
  nombre: z.string(),
  correo: z.string(),
  rol: z.enum(ROLES),
  idioma: z.enum(['es', 'en']),
});
export type Usuario = z.infer<typeof esquemaUsuario>;

export type RespuestaSesion = {
  token: string;
  usuario: Usuario;
  /** C-META-MEDICION: el id del evento de registro que el servidor mandó a Meta (solo en la web). */
  metaEventId?: string;
};
