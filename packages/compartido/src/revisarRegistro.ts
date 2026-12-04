import { leerTelefono, mensajeTelefono, telefonoParaMostrar } from './pais/telefono';
import type { Idioma } from './idiomas';
import { lugarEscrito, type LugarCuenta } from './lugarCuenta';
import { textosSelectorLugar } from './selectorLugar';
import { errorNombre } from './casillas';
import { correoConErrata } from './sugerirCorreo';

/**
 * C-REVISA-TUS-DATOS (19 nov 2026, orden de Richard) — todos los países. Al crear la cuenta, nada se
 * manda solo: primero «Revisa tus datos», con el correo arriba y en grande, y la cuenta se crea solo
 * con el toque en «Crear mi cuenta». Esta es la lógica pura que comparten la web y las tres apps:
 * la validación de cada casilla (el error se dice al lado de la casilla) y la lista de datos que se
 * muestran para revisar. La contraseña nunca entra en esa lista.
 *
 * La sugerencia del dominio mal escrito (gmial.com → gmail.com) vive en `sugerirCorreo.ts`.
 */

/**
 * C-REGISTRO-OTRO-PAIS (26 nov 2026): el catálogo de «¿Dónde vives?» trae Venezuela y Estados Unidos,
 * pero Divoox también trabaja en otros países (Colombia, Perú). Quien vive en otro país toca «Otro
 * país» y se registra como siempre: el borrador guarda esta marca, al servidor no va ningún lugar y la
 * ciudad sale de su ubicación (como antes del selector). Nunca un registro trancado por el país.
 */
export const LUGAR_OTRO_PAIS = 'otro-pais';

/** ¿Ya dijo dónde vive? (una ciudad del catálogo u «Otro país»). */
export const lugarRespondido = (texto: string | null | undefined) =>
  texto === LUGAR_OTRO_PAIS || lugarDeBorrador(texto) !== null;

/** El lugar guardado en el borrador (texto JSON) → objeto; null si no hay o no sirve. */
export function lugarDeBorrador(texto: string | null | undefined): LugarCuenta | null {
  if (!texto) return null;
  try {
    const o = JSON.parse(texto) as LugarCuenta;
    return o && typeof o.ciudad === 'string' && typeof o.lugarId === 'string' ? o : null;
  } catch {
    // Un borrador viejo o roto: como si no hubiera elegido.
    return null;
  }
}

/** Las casillas del registro que se validan y se revisan. */
export type CasillaRegistro =
  'nombre' | 'correo' | 'telefono' | 'fechaNacimiento' | 'invitacion' | 'clave' | 'lugar';

export type DatosRegistroEscritos = {
  nombre: string;
  correo: string;
  telefono: string;
  clave: string;
  fechaNacimiento?: string;
  invitacion?: string;
  /** C-TELEFONO-E164: el país del celular elegido en la pantalla (ISO de dos letras). */
  paisTelefono?: string | null;
  /** C-REGISTRO-TODO-EL-PAIS: dónde vive, como texto JSON del borrador (LugarCuenta). */
  lugar?: string;
};

export type FalloCasilla = { campo: CasillaRegistro; mensaje: string };

/** Una fila de «Revisa tus datos» (todo menos el correo, que va arriba y aparte). */
export type FilaRevision = { campo: CasillaRegistro; etiqueta: string; valor: string };

const ES = {
  titulo: 'Revisa tus datos',
  // C-SIN-EXITO-FALSO (24 nov 2026): nada aquí suena a «ya está»; la cuenta todavía no existe.
  intro: 'Tu cuenta todavía no está creada. Revisa que todo esté bien y toca «Crear mi cuenta».',
  etiquetaCorreo: 'Tu correo',
  correoPregunta:
    '¿Está bien escrito? Cuando crees tu cuenta, aquí te llegará el enlace para activarla.',
  revisaCasillas: 'Revisa lo marcado en rojo:',
  editar: 'Editar',
  crearMiCuenta: 'Crear mi cuenta',
  creando: 'Creando tu cuenta…',
  editarDatos: 'Editar datos',
  continuar: 'Continuar',
  etiquetas: {
    nombre: 'Nombre',
    telefono: 'Celular',
    fechaNacimiento: 'Cumpleaños',
    invitacion: 'Código de invitación',
    correo: 'Correo',
    clave: 'Contraseña',
    lugar: 'Ciudad',
  },
  errores: {
    correoVacio: 'Escribe tu correo.',
    correoEspacios: 'El correo no lleva espacios.',
    correoSinArroba: 'Al correo le falta la arroba (@).',
    correoDosArrobas: 'El correo lleva una sola arroba (@).',
    correoSinUsuario: 'Falta lo que va antes de la arroba.',
    correoSinDominio: 'Falta el dominio después de la arroba, por ejemplo gmail.com.',
    correoTerminacion: 'Revisa el final del correo, por ejemplo .com.',
    correoErrata: 'Lo que va después de la arroba tiene un error. ¿Quisiste decir {correo}?',
    nombreVacio: 'Escribe tu nombre.',
    telefonoFalta: 'Escribe tu celular. Lo necesitamos para confirmar tu cuenta.',
    telefonoLetras: 'El celular lleva solo números.',
    telefonoCorto: 'Al celular le faltan números.',
    telefonoLargo: 'El celular tiene números de más.',
    claveCorta: 'La contraseña lleva al menos 8 caracteres.',
    invitacion: 'El código lleva solo letras y números.',
    lugar: 'Elige dónde vives.',
  },
  meses: [
    'enero',
    'febrero',
    'marzo',
    'abril',
    'mayo',
    'junio',
    'julio',
    'agosto',
    'septiembre',
    'octubre',
    'noviembre',
    'diciembre',
  ],
};

const EN: typeof ES = {
  titulo: 'Review your details',
  intro:
    'Your account isn’t created yet. Check that everything is right and tap “Create my account.”',
  etiquetaCorreo: 'Your email',
  correoPregunta:
    'Is it spelled right? Once you create your account, the link to activate it will arrive here.',
  revisaCasillas: 'Check what’s marked in red:',
  editar: 'Edit',
  crearMiCuenta: 'Create my account',
  creando: 'Creating your account…',
  editarDatos: 'Edit details',
  continuar: 'Continue',
  etiquetas: {
    nombre: 'Name',
    telefono: 'Mobile phone',
    fechaNacimiento: 'Birthday',
    invitacion: 'Invitation code',
    correo: 'Email',
    clave: 'Password',
    lugar: 'City',
  },
  errores: {
    correoVacio: 'Enter your email.',
    correoEspacios: 'An email can’t have spaces.',
    correoSinArroba: 'Your email is missing the @.',
    correoDosArrobas: 'An email has only one @.',
    correoSinUsuario: 'Add the part before the @.',
    correoSinDominio: 'Add the domain after the @, for example gmail.com.',
    correoTerminacion: 'Check the end of your email, for example .com.',
    correoErrata: 'The part after the @ has a typo. Did you mean {correo}?',
    nombreVacio: 'Enter your name.',
    telefonoFalta: 'Enter your cell phone. We need it to confirm your account.',
    telefonoLetras: 'Use numbers only.',
    telefonoCorto: 'Your phone number is missing digits.',
    telefonoLargo: 'Your phone number has too many digits.',
    claveCorta: 'Your password needs at least 8 characters.',
    invitacion: 'The code uses letters and numbers only.',
    lugar: 'Choose where you live.',
  },
  meses: [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ],
};

/** Los textos de «Revisa tus datos» en el idioma de la persona. */
export const textosRevisar = (idioma: Idioma) => (idioma === 'en' ? EN : ES);

/** El correo como se manda: sin espacios a los lados y en minúsculas. */
export const correoLimpio = (correo: string) => correo.trim().toLowerCase();

/**
 * Los trozos en que un correo largo puede partirse al mostrarlo en grande sin cortar palabras:
 * después de cada punto, guion o guion bajo de lo que va antes de la arroba, y el dominio entero
 * (con su arroba) como último trozo. Unidos, dan exactamente el mismo correo.
 */
export function trozosDeCorreo(correo: string): string[] {
  const i = correo.lastIndexOf('@');
  const usuario = i < 0 ? correo : correo.slice(0, i);
  const dominio = i < 0 ? '' : correo.slice(i);
  const trozos = usuario.split(/(?<=[._-])/).filter(Boolean);
  if (dominio) trozos.push(dominio);
  return trozos;
}

/** Por qué el correo no sirve todavía, en palabras; null si está bien formado. */
export function errorCorreo(correo: string, idioma: Idioma): string | null {
  const e = textosRevisar(idioma).errores;
  const limpio = correo.trim();
  if (!limpio) return e.correoVacio;
  if (/\s/.test(limpio)) return e.correoEspacios;
  const partes = limpio.split('@');
  if (partes.length === 1) return e.correoSinArroba;
  if (partes.length > 2) return e.correoDosArrobas;
  const [usuario = '', dominio = ''] = partes;
  if (!usuario) return e.correoSinUsuario;
  if (!dominio || !dominio.includes('.') || dominio.startsWith('.')) return e.correoSinDominio;
  if (dominio.includes('..') || !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(dominio))
    return e.correoTerminacion;
  // C-CORREO-ERRATA: gmsil.com, gmial.com, hotmial.com… nunca reciben lo que les mandamos.
  const bien = correoConErrata(limpio);
  if (bien) return e.correoErrata.replace('{correo}', bien);
  return null;
}

/**
 * Lo que queda en la casilla del celular mientras se escribe: solo números (y un «+» al principio,
 * para el código del país). Las letras, espacios y guiones no entran.
 */
export function soloNumerosTelefono(texto: string): string {
  const mas = texto.trimStart().startsWith('+') ? '+' : '';
  return mas + texto.replace(/\D/g, '');
}

/**
 * El celular es opcional en la web del panel; en el registro de cliente y conductor es obligatorio
 * (C-TELEFONO-AL-REGISTRARSE: la cuenta no queda lista sin el código). Escrito, solo números.
 * C-TELEFONO-E164: con el país del celular (o un «+»), se valida con libphonenumber como lo hará el
 * servidor (que exista en ese país y sea celular); sin país, de 7 a 15 cifras como siempre.
 */
export function errorTelefono(
  telefono: string,
  idioma: Idioma,
  pais?: string | null,
  obligatorio = false,
): string | null {
  const e = textosRevisar(idioma).errores;
  const limpio = telefono.trim();
  if (!limpio) return obligatorio ? e.telefonoFalta : null;
  if (!/^\+?\d+$/.test(limpio)) return e.telefonoLetras;
  if (pais || limpio.startsWith('+')) {
    const r = leerTelefono(limpio, pais, { soloCelular: true });
    if (!r.ok && r.motivo !== 'sin_pais') return mensajeTelefono(r.motivo, idioma);
    if (r.ok) return null;
  }
  const cifras = limpio.replace(/\D/g, '').length;
  if (cifras < 7) return e.telefonoCorto;
  if (cifras > 15) return e.telefonoLargo;
  return null;
}

/** Valida las casillas que esa pantalla muestra, en su orden. Vacío = todo bien. */
export function validarRegistro(
  datos: DatosRegistroEscritos,
  idioma: Idioma,
  casillas: readonly CasillaRegistro[],
  opciones: { telefonoObligatorio?: boolean } = {},
): FalloCasilla[] {
  const e = textosRevisar(idioma).errores;
  const fallos: FalloCasilla[] = [];
  const fallo = (campo: CasillaRegistro, mensaje: string | null) => {
    if (mensaje) fallos.push({ campo, mensaje });
  };
  for (const campo of casillas) {
    // C-CASILLA-CON-SU-TIPO: «Nombre y apellido» lleva solo letras (nada de @ ni números) y las dos
    // palabras; la misma regla que el servidor.
    if (campo === 'nombre') fallo(campo, errorNombre(datos.nombre, idioma, true));
    else if (campo === 'correo') fallo(campo, errorCorreo(datos.correo, idioma));
    else if (campo === 'telefono')
      fallo(
        campo,
        errorTelefono(datos.telefono, idioma, datos.paisTelefono, opciones.telefonoObligatorio),
      );
    else if (campo === 'clave') fallo(campo, datos.clave.length < 8 ? e.claveCorta : null);
    else if (campo === 'invitacion') {
      const codigo = (datos.invitacion ?? '').trim();
      fallo(campo, codigo && !/^[A-Z0-9-]{1,20}$/i.test(codigo) ? e.invitacion : null);
    } else if (campo === 'lugar') fallo(campo, lugarRespondido(datos.lugar) ? null : e.lugar);
    // La fecha la valida su propia casilla (CampoFecha): a medias queda vacía y no bloquea.
  }
  return fallos;
}

/**
 * C-SIN-EXITO-FALSO (24 nov 2026): al tocar «Continuar» con casillas mal, junto al botón se dice cuáles
 * («Revisa lo marcado en rojo: Celular, Contraseña.»). Antes el error salía solo al lado de la casilla,
 * arriba y fuera de la vista, y el botón parecía no responder. Vacío si no hay fallos.
 */
export function resumenFallos(fallos: readonly FalloCasilla[], idioma: Idioma): string {
  if (!fallos.length) return '';
  const t = textosRevisar(idioma);
  const nombres = new Map<string, string>(Object.entries(t.etiquetas));
  const lista = [...new Set(fallos.map((f) => nombres.get(f.campo) ?? f.campo))].join(', ');
  return `${t.revisaCasillas} ${lista}.`;
}

/** «AAAA-MM-DD» → «15 de marzo de 1990» / «March 15, 1990». Otra cosa: tal cual. */
export function fechaParaLeer(iso: string, idioma: Idioma): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return iso;
  const mes = textosRevisar(idioma).meses.at(Number(m[2]) - 1);
  if (!mes) return iso;
  const dia = Number(m[3]);
  return idioma === 'en' ? `${mes} ${dia}, ${m[1]}` : `${dia} de ${mes} de ${m[1]}`;
}

/**
 * Los datos que se muestran debajo del correo, más pequeños, cada uno con su «Editar». Solo los que
 * esa pantalla pide; los opcionales vacíos no salen. Nunca el correo (va arriba) ni la contraseña.
 */
export function filasParaRevisar(
  datos: DatosRegistroEscritos,
  idioma: Idioma,
  casillas: readonly CasillaRegistro[],
): FilaRevision[] {
  const t = textosRevisar(idioma).etiquetas;
  const filas: FilaRevision[] = [];
  for (const campo of casillas) {
    if (campo === 'nombre' && datos.nombre.trim())
      filas.push({ campo, etiqueta: t.nombre, valor: datos.nombre.trim() });
    else if (campo === 'telefono' && datos.telefono.trim())
      filas.push({
        campo,
        etiqueta: t.telefono,
        // C-TELEFONO-E164: se repasa como quedará guardado, con el código del país.
        valor: telefonoParaMostrar(datos.telefono.trim(), datos.paisTelefono),
      });
    else if (campo === 'fechaNacimiento' && datos.fechaNacimiento)
      filas.push({
        campo,
        etiqueta: t.fechaNacimiento,
        valor: fechaParaLeer(datos.fechaNacimiento, idioma),
      });
    else if (campo === 'lugar' && lugarRespondido(datos.lugar)) {
      const l = lugarDeBorrador(datos.lugar);
      filas.push({
        campo,
        etiqueta: t.lugar,
        valor: l ? lugarEscrito(l) : textosSelectorLugar(idioma).otroPais,
      });
    } else if (campo === 'invitacion' && datos.invitacion?.trim())
      filas.push({ campo, etiqueta: t.invitacion, valor: datos.invitacion.trim().toUpperCase() });
  }
  return filas;
}
