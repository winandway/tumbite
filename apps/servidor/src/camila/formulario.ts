import {
  errorNombre,
  errorPlaca,
  errorAnioVehiculo,
  nombreLimpio,
  sugerirCorreo,
  fichasDe,
  queParaLaPersona,
  type Idioma,
} from '@tumbite/compartido';
import type { Env } from '../env';
import type { Persona } from './memoria';
import type { IdiomaCamila } from './identidad';
import { separarFoto } from './fotoWhatsapp';

/**
 * C-CAMILA-FORMULARIO (1 dic 2026, Richard por Gerencia: «que tome el control por WhatsApp de los datos
 * de cada usuario») — todos los países. El formulario por conversación de Camila: pide UN dato a la vez,
 * lo valida con las mismas reglas del formulario de la web y del registro, lo guarda y sigue con el
 * próximo. Al final confirma qué quedó guardado y qué le falta.
 *
 * - «Postulación a Gerente de Zona»: desde el 23 dic 2026 Camila NO la toma (Richard: «es un formulario
 *   que está en la página», C-GERENTE-SOLO-EN-LA-PAGINA): contesta con el enlace. Estas preguntas quedan
 *   solo para quien la tenía a medias. Son los datos del formulario de divoox.com/zone-managers y se
 *   guarda con `guardarPostulacionGerente` (la misma tabla, el mismo aviso al equipo, visible en
 *   «Postulaciones de Gerente de Zona»). La puede hacer cualquiera (la web también es pública); el
 *   celular sale del número que escribe por WhatsApp.
 * - «Mi ficha» (solo con cuenta, y solo la ficha de ESA cuenta): nombre completo, ciudad (de la lista de
 *   ciudades abiertas, sin listarlas nunca) y vehículo (con `registrarVehiculoDeConductor`, las mismas
 *   reglas de Driver). Cada cambio queda en la auditoría.
 * - Nunca cambia correo, teléfono ni datos de cobro (eso pide código de verificación y va aparte).
 * - «cancelar», «salir», «después» lo detienen en cualquier momento; lo ya guardado queda.
 * Ficha de cómo lo hacen los grandes: docs/investigaciones-rea/2026-12-01-camila-formulario-whatsapp.md
 */

export type TipoFormulario = 'postulacion' | 'ficha' | 'documentos';
type Datos = Record<string, string>;
type Estado = { tipo: TipoFormulario; campo: string; datos: Datos };
export type Turno = { respuesta: string; herramienta: string };

type Ctx = {
  env: Env;
  db: D1Database;
  persona: Persona;
  idioma: IdiomaCamila;
  sinCuenta: boolean;
  /** Por WhatsApp se pueden mandar fotos (documentos) en la conversación. */
  canal?: string;
};

const normal = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9@.+ -]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const SALIR =
  /^(cancelar|cancela|salir|despues|luego|ahora no|no gracias|parar|stop|cancel|later|exit|not now)\b/;
const SI = /^(si|sii|claro|ok|okay|dale|de una|por supuesto|acepto|yes|yeah|sure|i accept)\b/;
const NO = /^(no|nop|nope|negativo)\b/;
/** Lo pide para sí («quiero ser…», «cómo me postulo a…»). «¿Quién va a ser el gerente?» no es pedirlo. */
const PIDE_SER_GERENTE = [
  /(?:^|\b(?:quiero|quisiera|deseo|gustaria|puedo|podria|necesito|para|como|llegar a|llego a) )(?:ser|hacerme|volverme) (?:(?:el|la|un|una|nuevo|nueva|buen) ){0,3}gerente\b/,
  /\b(?:postul\w*|aplicar|me hago)\b.{0,30}\bgerente\b/,
  /\b(?:become|apply)\b.{0,30}\bzone manager\b/,
  /\b(?:want|like|how|can i) (?:to )?be (?:a |the )?(?:new )?zone manager\b/,
];
export const quiereSerGerente = (n: string) => PIDE_SER_GERENTE.some((r) => r.test(n));
export const QUIERE_MANDAR_DOCUMENTOS =
  /\b(mandar|enviar|subir|mando|envio|te mando|te envio)\b.{0,25}\b(cedula|documentos?|identificacion|fotos?|send|upload)\b|\b(send|upload)\b.{0,20}\b(id|documents?|photos?)\b/;
/** Nombra el documento («mi cédula»), no solo «una foto», que puede ser de cualquier cosa. */
const NOMBRA_DOCUMENTO = /\b(cedula|documentos?|identificacion|id|documents?)\b/;
/** C-CAMILA-SEGURIDAD: cambiar el correo o el celular nunca se hace por aquí (pide su código en la app). */
export const QUIERE_CAMBIO_SENSIBLE =
  /\b(cambiar|cambia|cambiarme|actualizar|modificar|corregir|poner otro|otro)\b.{0,25}\b(correo|email|mail|celular|telefono|numero de telefono)\b|\b(change|update)\b.{0,20}\b(email|phone|phone number)\b/;
export const QUIERE_COMPLETAR_FICHA =
  /\b(completar|terminar|actualizar|llenar|arreglar)\b.{0,25}\b(mis datos|datos|perfil|ficha|registro|cuenta)\b|\bcomplete my (profile|details|account)\b/;

const es = (c: Ctx) => c.idioma !== 'en';
const t = (c: Ctx, textoEs: string, textoEn: string) => (es(c) ? textoEs : textoEn);

// ───────────────────────── estado (una fila por persona) ─────────────────────────

async function leerEstado(db: D1Database, personaId: string): Promise<Estado | null> {
  const f = await db
    .prepare(
      "SELECT tipo, campo, datos_json FROM camila_formularios WHERE persona_id = ? AND actualizado_en > datetime('now', '-3 days')",
    )
    .bind(personaId)
    .first<{ tipo: TipoFormulario; campo: string; datos_json: string }>();
  if (!f) return null;
  let datos: Datos;
  try {
    datos = JSON.parse(f.datos_json) as Datos;
  } catch {
    datos = {};
  }
  return { tipo: f.tipo, campo: f.campo, datos };
}

/**
 * Guarda en qué paso va. El idioma con el que empezó queda en `_idioma`: una respuesta corta («MI»,
 * «2020», «sí») no alcanza para saber el idioma y el formulario sigue en el suyo hasta el final.
 */
async function guardarEstado(c: Ctx, e: Estado) {
  const datos = { ...e.datos, _idioma: e.datos._idioma ?? (c.idioma === 'en' ? 'en' : 'es') };
  await c.db
    .prepare(
      `INSERT INTO camila_formularios (persona_id, tipo, campo, datos_json) VALUES (?, ?, ?, ?)
       ON CONFLICT(persona_id) DO UPDATE SET tipo = excluded.tipo, campo = excluded.campo,
         datos_json = excluded.datos_json, actualizado_en = datetime('now')`,
    )
    .bind(c.persona.id, e.tipo, e.campo, JSON.stringify(datos).slice(0, 8000))
    .run();
}

/** El formulario en curso sigue en el idioma en que empezó. */
function conIdiomaDelFormulario(c: Ctx, estado: Estado | null): Ctx {
  const idioma = estado?.datos._idioma;
  return idioma === 'en' || idioma === 'es' ? { ...c, idioma } : c;
}

async function borrarEstado(db: D1Database, personaId: string) {
  await db.prepare('DELETE FROM camila_formularios WHERE persona_id = ?').bind(personaId).run();
}

// ───────────────────────── postulación a Gerente de Zona ─────────────────────────

type Paso = {
  campo: string;
  pregunta: (c: Ctx, d: Datos) => string;
  /** Devuelve el valor guardable o un aviso de error (en el idioma de la persona). */
  leer: (c: Ctx, crudo: string, d: Datos) => { valor: string } | { error: string };
  /** Se salta si ya hay dato (de la cuenta) o si no aplica. */
  saltar?: (d: Datos) => boolean;
};

const HORAS = new Map([
  ['1', '1-2'],
  ['2', '3-4'],
  ['3', '5-6'],
  ['4', 'completo'],
]);

const libre =
  (min: number, max: number, avisoEs: string, avisoEn: string) =>
  (c: Ctx, crudo: string): { valor: string } | { error: string } => {
    const v = crudo.trim();
    if (v.length < min) return { error: t(c, avisoEs, avisoEn) };
    return { valor: v.slice(0, max) };
  };

const siNo = (c: Ctx, crudo: string): { valor: string } | { error: string } => {
  const n = normal(crudo);
  if (SI.test(n)) return { valor: 'si' };
  if (NO.test(n)) return { valor: 'no' };
  return { error: t(c, 'Respóndeme «sí» o «no».', 'Just answer “yes” or “no.”') };
};

const PASOS_POSTULACION: Paso[] = [
  {
    campo: 'nombre',
    saltar: (d) => Boolean(d.nombre),
    pregunta: (c) => t(c, '¿Cuál es tu nombre completo?', 'What is your full name?'),
    leer: (c, crudo) => {
      const m = errorNombre(crudo, c.idioma as Idioma, true);
      return m ? { error: m } : { valor: nombreLimpio(crudo) };
    },
  },
  {
    campo: 'documento',
    pregunta: (c) =>
      t(c, '¿Cuál es tu número de cédula o documento de identidad?', 'What is your ID number?'),
    leer: libre(4, 30, 'Escríbeme tu número de documento.', 'Send me your ID number.'),
  },
  {
    campo: 'correo',
    saltar: (d) => Boolean(d.correo),
    pregunta: (c) => t(c, '¿A qué correo te escribimos?', 'What email should we use?'),
    leer: (c, crudo, d) => {
      const v = crudo.trim().toLowerCase();
      // La errata que se confirmó con «sí».
      if (d._sugerido && SI.test(normal(crudo))) return { valor: d._sugerido };
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v))
        return {
          error: t(
            c,
            'Ese correo no se ve completo. Escríbelo de nuevo.',
            'That email looks incomplete. Please type it again.',
          ),
        };
      const sugerido = sugerirCorreo(v);
      if (sugerido && sugerido !== v) {
        d._sugerido = sugerido;
        return {
          error: t(
            c,
            `¿Quisiste decir ${sugerido}? Responde «sí» o escribe el correcto.`,
            `Did you mean ${sugerido}? Answer “yes” or type the right one.`,
          ),
        };
      }
      return { valor: v };
    },
  },
  {
    campo: 'celular',
    saltar: (d) => Boolean(d.celular),
    pregunta: (c) =>
      t(
        c,
        '¿Cuál es tu número de celular, con el código de tu país? Por ejemplo, +58 412 000 0000.',
        'What is your mobile number, with your country code? For example, +1 248 000 0000.',
      ),
    leer: (c, crudo) => {
      const v = crudo.replace(/[^\d+]/g, '');
      return /^\+\d{8,15}$/.test(v)
        ? { valor: v }
        : {
            error: t(
              c,
              'Empieza con el código de tu país, por ejemplo +58 o +1.',
              'Start with your country code, for example +58 or +1.',
            ),
          };
    },
  },
  {
    campo: 'pais',
    saltar: (d) => Boolean(d.pais),
    pregunta: (c) => t(c, '¿En qué país vives?', 'What country do you live in?'),
    leer: libre(2, 80, 'Escríbeme tu país.', 'Tell me your country.'),
  },
  {
    campo: 'zona',
    pregunta: (c) =>
      t(
        c,
        '¿En qué ciudad o zona quieres ser Gerente?',
        'In which city or area do you want to be a Zone Manager?',
      ),
    leer: libre(2, 120, 'Escríbeme tu ciudad o zona.', 'Tell me your city or area.'),
  },
  {
    campo: 'tieneLocal',
    pregunta: (c) =>
      t(
        c,
        '¿Tienes un local u oficina para atender a tu equipo?',
        'Do you have a shop or office to meet your team?',
      ),
    leer: siNo,
  },
  {
    campo: 'localDireccion',
    saltar: (d) => d.tieneLocal !== 'si',
    pregunta: (c) =>
      t(c, '¿Cuál es la dirección del local?', 'What is the address of your shop or office?'),
    leer: libre(6, 240, 'Escríbeme la dirección completa.', 'Send me the full address.'),
  },
  {
    campo: 'dedicacion',
    pregunta: (c) => t(c, '¿A qué te dedicas hoy?', 'What do you do today?'),
    leer: libre(3, 300, 'Cuéntame un poco más.', 'Tell me a little more.'),
  },
  {
    campo: 'experiencia',
    pregunta: (c) =>
      t(
        c,
        'Cuéntame tu experiencia dirigiendo gente o un negocio.',
        'Tell me about your experience leading people or a business.',
      ),
    leer: libre(
      10,
      1500,
      'Cuéntame un poco más, con tus palabras.',
      'Tell me a bit more, in your own words.',
    ),
  },
  {
    campo: 'horas',
    pregunta: (c) =>
      t(
        c,
        '¿Cuántas horas al día le dedicarías?\n\n1. De 1 a 2\n2. De 3 a 4\n3. De 5 a 6\n4. Tiempo completo\n\nResponde con el número.',
        'How many hours a day would you give it?\n\n1. 1 to 2\n2. 3 to 4\n3. 5 to 6\n4. Full time\n\nAnswer with the number.',
      ),
    leer: (c, crudo) => {
      const n = normal(crudo).match(/^[1-4]\b/)?.[0];
      const v = n ? HORAS.get(n) : /completo|full/.test(normal(crudo)) ? 'completo' : undefined;
      return v
        ? { valor: v }
        : {
            error: t(
              c,
              'Respóndeme con un número del 1 al 4.',
              'Answer with a number from 1 to 4.',
            ),
          };
    },
  },
  {
    campo: 'comoConsigue',
    pregunta: (c) =>
      t(
        c,
        '¿Cómo conseguirías conductores, negocios y clientes en tu zona?',
        'How would you bring in drivers, businesses and customers in your area?',
      ),
    leer: libre(10, 1500, 'Cuéntame un poco más.', 'Tell me a little more.'),
  },
  {
    campo: 'conoceLineas',
    pregunta: (c) =>
      t(
        c,
        '¿Conoces líneas de taxi o mototaxi en tu zona?',
        'Do you know taxi or moto-taxi groups in your area?',
      ),
    leer: siNo,
  },
  {
    campo: 'lineasDetalle',
    saltar: (d) => d.conoceLineas !== 'si',
    pregunta: (c) => t(c, '¿Cuáles? Cuéntame un poco.', 'Which ones? Tell me a little.'),
    leer: libre(2, 600, 'Cuéntame cuáles.', 'Tell me which ones.'),
  },
  {
    campo: 'redes',
    pregunta: (c) =>
      t(
        c,
        '¿Tienes redes sociales para compartir? Escribe el enlace o el usuario, o «no».',
        'Any social media to share? Send the link or username, or “no.”',
      ),
    leer: (_c, crudo) => ({ valor: NO.test(normal(crudo)) ? '' : crudo.trim().slice(0, 300) }),
  },
  {
    campo: 'porque',
    pregunta: (c) => t(c, '¿Por qué quieres el cargo?', 'Why do you want the role?'),
    leer: libre(
      10,
      1500,
      'Cuéntame un poco más, con tus palabras.',
      'Tell me a bit more, in your own words.',
    ),
  },
  {
    campo: 'acepta',
    pregunta: (c) =>
      t(
        c,
        'Último paso.\n\nPara enviarla, ¿aceptas los Términos (https://divoox.com/es/terms) y la Política de privacidad (https://divoox.com/es/privacy), y que la Gerencia te contacte?',
        'Last step.\n\nTo send it, do you accept the Terms (https://divoox.com/terms) and the Privacy Policy (https://divoox.com/privacy), and being contacted by Divoox Management?',
      ),
    leer: (c, crudo) =>
      SI.test(normal(crudo))
        ? { valor: 'si' }
        : { error: t(c, 'Para enviarla necesito tu «sí».', 'I need your “yes” to send it.') },
  },
];

/** Dónde se postula: solo en la página, con entrevistas (Richard, 23 dic 2026). Nunca se ofrece. */
export const PAGINA_GERENTES = 'https://divoox.com/zone-managers';

/** El celular de quien escribe: el de WhatsApp o el de su cuenta. */
async function celularDeQuienEscribe(c: Ctx): Promise<string> {
  if (c.persona.telefono) return c.persona.telefono;
  if (!c.persona.usuario_id || c.sinCuenta) return '';
  const u = await c.db
    .prepare('SELECT telefono FROM usuarios WHERE id = ?')
    .bind(c.persona.usuario_id)
    .first<{ telefono: string | null }>();
  return u?.telefono?.startsWith('+') ? u.telefono : '';
}

// ───────────────────────── mi ficha ─────────────────────────

type DatosFicha = {
  usuarioId: string;
  nombre: string;
  rol: string;
  zonaId: string | null;
  pais: string | null;
  vehiculos: number;
};

async function leerFicha(c: Ctx): Promise<DatosFicha | null> {
  if (!c.persona.usuario_id || c.sinCuenta) return null;
  const u = await c.db
    .prepare(
      `SELECT u.id, u.nombre, u.rol, u.zona_id, COALESCE(z.pais, u.lugar_pais) AS pais,
         (SELECT COUNT(*) FROM vehiculos v WHERE v.conductor_id = u.id AND v.estado != 'retirado') AS vehiculos
         FROM usuarios u LEFT JOIN zonas z ON z.id = u.zona_id WHERE u.id = ? AND u.activo = 1`,
    )
    .bind(c.persona.usuario_id)
    .first<{
      id: string;
      nombre: string;
      rol: string;
      zona_id: string | null;
      pais: string | null;
      vehiculos: number;
    }>();
  if (!u) return null;
  return {
    usuarioId: u.id,
    nombre: u.nombre,
    rol: u.rol,
    zonaId: u.zona_id,
    pais: u.pais,
    vehiculos: Number(u.vehiculos ?? 0),
  };
}

const TIPOS_VEHICULO: Record<string, string> = {
  moto: 'moto',
  carro: 'carro',
  auto: 'carro',
  car: 'carro',
  motorcycle: 'moto',
};

const PASOS_FICHA: (Paso & { aplica: (f: DatosFicha, d: Datos) => boolean })[] = [
  {
    campo: 'nombre',
    aplica: (f, d) => !d.nombre && Boolean(errorNombre(f.nombre, 'es', true)),
    pregunta: (c) =>
      t(
        c,
        '¿Cuál es tu nombre completo, con tu apellido?',
        'What is your full name, with your last name?',
      ),
    leer: (c, crudo) => {
      const m = errorNombre(crudo, c.idioma as Idioma, true);
      return m ? { error: m } : { valor: nombreLimpio(crudo) };
    },
  },
  {
    campo: 'ciudad',
    aplica: (f, d) => f.rol === 'repartidor' && !f.zonaId && !d.ciudad && d._sinCiudad !== '1',
    pregunta: (c) => t(c, '¿En qué ciudad vas a trabajar?', 'Which city will you work in?'),
    leer: libre(2, 80, 'Escríbeme el nombre de tu ciudad.', 'Tell me the name of your city.'),
  },
  {
    campo: 'tipo',
    aplica: (f, d) => f.rol === 'repartidor' && f.vehiculos === 0 && !d.tipo,
    pregunta: (c) =>
      t(c, '¿Con qué vas a trabajar: moto o carro?', 'What will you drive: motorcycle or car?'),
    leer: (c, crudo) => {
      const n = normal(crudo);
      const tipo = Object.entries(TIPOS_VEHICULO).find(([k]) => n.includes(k))?.[1];
      return tipo
        ? { valor: tipo }
        : { error: t(c, 'Respóndeme «moto» o «carro».', 'Answer “motorcycle” or “car.”') };
    },
  },
  {
    campo: 'marca',
    aplica: (f, d) => Boolean(d.tipo) && !d.marca && f.vehiculos === 0,
    pregunta: (c) => t(c, '¿De qué marca es?', 'What make is it?'),
    leer: libre(2, 40, 'Escríbeme la marca.', 'Tell me the make.'),
  },
  {
    campo: 'modelo',
    aplica: (f, d) => Boolean(d.tipo) && !d.modelo && f.vehiculos === 0,
    pregunta: (c) => t(c, '¿Qué modelo?', 'What model?'),
    leer: libre(1, 40, 'Escríbeme el modelo.', 'Tell me the model.'),
  },
  {
    campo: 'color',
    aplica: (f, d) => Boolean(d.tipo) && !d.color && f.vehiculos === 0,
    pregunta: (c) => t(c, '¿De qué color es?', 'What color is it?'),
    leer: libre(3, 30, 'Escríbeme el color.', 'Tell me the color.'),
  },
  {
    campo: 'anio',
    aplica: (f, d) => Boolean(d.tipo) && !d.anio && f.vehiculos === 0,
    pregunta: (c) => t(c, '¿De qué año es?', 'What year is it?'),
    leer: (c, crudo) => {
      const v = crudo.trim().match(/\d{4}/)?.[0] ?? crudo.trim();
      const m = errorAnioVehiculo(v, c.idioma as Idioma);
      return m ? { error: m } : { valor: v };
    },
  },
  {
    campo: 'placa',
    aplica: (f, d) => Boolean(d.tipo) && !d.placa && f.vehiculos === 0,
    pregunta: (c) => t(c, '¿Cuál es la placa?', 'What is the license plate?'),
    leer: (c, crudo, d) => {
      const v = crudo.toUpperCase().replace(/[\s-]/g, '');
      const m = errorPlaca(v, c.idioma as Idioma, d._pais || null);
      return m ? { error: m } : { valor: v };
    },
  },
  {
    campo: 'placaEstado',
    aplica: (f, d) => Boolean(d.placa) && !d.placaEstado && f.pais === 'US' && f.vehiculos === 0,
    pregunta: (c) =>
      t(
        c,
        '¿Qué estado emitió la placa? Dos letras, por ejemplo MI.',
        'Which state issued the plate? Two letters, for example MI.',
      ),
    leer: (c, crudo) => {
      const v = crudo.trim().toUpperCase();
      return /^[A-Z]{2}$/.test(v)
        ? { valor: v }
        : { error: t(c, 'Son dos letras, por ejemplo MI.', 'Two letters, for example MI.') };
    },
  },
];

async function auditar(db: D1Database, usuarioId: string, accion: string, despues: unknown) {
  await db
    .prepare(
      'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, NULL, ?)',
    )
    .bind(
      usuarioId,
      accion,
      `usuario:${usuarioId}`,
      JSON.stringify({ ...((despues as object) ?? {}), por: 'camila' }),
    )
    .run();
}

/** La ciudad escrita, contra las ciudades abiertas (sin listarlas nunca). */
async function ciudadDe(db: D1Database, escrito: string, pais: string | null) {
  const buscado = normal(escrito);
  const { results } = await db
    .prepare('SELECT id, nombre, pais FROM zonas WHERE activa = 1')
    .all<{ id: string; nombre: string; pais: string }>();
  const candidatas = results.filter((z) => !pais || z.pais === pais);
  const exacta = candidatas.filter((z) => normal(z.nombre) === buscado);
  if (exacta.length === 1) return exacta[0]!;
  const parecida = candidatas.filter(
    (z) => normal(z.nombre).includes(buscado) || buscado.includes(normal(z.nombre).split(' (')[0]!),
  );
  return parecida.length === 1 ? parecida[0]! : null;
}

// ───────────────────────── el turno ─────────────────────────

function siguientePaso<P extends Paso>(pasos: P[], d: Datos, aplica?: (p: P) => boolean): P | null {
  return (
    pasos.find((p) => !(p.campo in d) && !p.saltar?.(d) && (aplica ? aplica(p) : true)) ?? null
  );
}

async function cerrarPostulacion(c: Ctx, d: Datos): Promise<Turno> {
  const { esquemaPostulacion, guardarPostulacionGerente } =
    await import('../rutas/postulacionesGerente');
  const leido = esquemaPostulacion(c.idioma as Idioma).safeParse({
    ...d,
    localDireccion: d.localDireccion ?? '',
    lineasDetalle: d.lineasDetalle ?? '',
    redes: d.redes ?? '',
    acepta: true,
    idioma: c.idioma,
  });
  if (!leido.success) {
    // Un dato no pasó la regla del formulario de la web: se vuelve a pedir ESE dato.
    const campo = String(leido.error.issues[0]?.path?.[0] ?? '');
    const paso = PASOS_POSTULACION.find((p) => p.campo === campo);
    const aviso = leido.error.issues[0]?.message ?? '';
    if (paso) {
      const datos = Object.fromEntries(Object.entries(d).filter(([k]) => k !== campo));
      await guardarEstado(c, { tipo: 'postulacion', campo, datos });
      return { respuesta: `${aviso}\n\n${paso.pregunta(c, datos)}`, herramienta: 'formulario' };
    }
    await borrarEstado(c.db, c.persona.id);
    return { respuesta: aviso, herramienta: 'formulario' };
  }
  const sitio = (c.env.SITIO_URL ?? 'https://divoox.com').replace(/\/+$/, '');
  await guardarPostulacionGerente(c.env, c.db, leido.data, sitio);
  await borrarEstado(c.db, c.persona.id);
  const primero = leido.data.nombre.split(/\s+/)[0] ?? '';
  return {
    herramienta: 'postulacion_gerente',
    respuesta: t(
      c,
      `¡Listo, ${primero}! Recibí tu postulación como Gerente de Zona.\n\nQuedó guardado:\n• Zona: ${leido.data.zona}, ${leido.data.pais}\n• Correo: ${leido.data.correo}\n• Celular: ${leido.data.celular}\n\nLa Gerencia la va a revisar y te contacta por teléfono o por correo.`,
      `Done, ${primero}! I received your Zone Manager application.\n\nSaved:\n• Area: ${leido.data.zona}, ${leido.data.pais}\n• Email: ${leido.data.correo}\n• Phone: ${leido.data.celular}\n\nDivoox Management will review it and contact you by phone or email.`,
    ),
  };
}

async function resumenFicha(c: Ctx, guardado: string[], trasFotos = false): Promise<Turno> {
  await borrarEstado(c.db, c.persona.id);
  let faltan: string[] = [];
  if (c.persona.usuario_id) {
    try {
      const { barraActivacion } = await import('../activacion');
      const { faltanDeBarra } = await import('../kycSimple');
      const barra = await barraActivacion(c.db, c.persona.usuario_id, c.env);
      faltan = fichasDe(faltanDeBarra(barra), c.idioma as Idioma)
        .filter((f) => !f.loHaceDivoox)
        .map((f) => queParaLaPersona(f.que, c.idioma as Idioma));
    } catch (e) {
      console.error('camila: lo que falta tras la ficha', e);
    }
  }
  const lineas = [
    guardado.length
      ? t(
          c,
          `Listo. Quedó guardado:\n${guardado.map((g) => `• ${g}`).join('\n')}`,
          `Done. Saved:\n${guardado.map((g) => `• ${g}`).join('\n')}`,
        )
      : trasFotos
        ? t(
            c,
            'Ya tengo todas las fotos que se pueden mandar por aquí.',
            'I have all the photos that can be sent here.',
          )
        : t(c, 'Tu ficha ya tiene esos datos.', 'Your profile already has that.'),
    faltan.length
      ? t(
          c,
          `Todavía te falta:\n${faltan.map((f) => `• ${f}`).join('\n')}`,
          `You still need:\n${faltan.map((f) => `• ${f}`).join('\n')}`,
        )
      : '',
  ].filter(Boolean);
  const texto = lineas.join('\n\n');
  // C-CAMILA-DOCUMENTOS: por WhatsApp, si le faltan fotos de su documento o de su vehículo, se las pide
  // ahí mismo, una por una.
  const ficha = await leerFicha(c);
  const documentos = ficha ? await empezarDocumentos(c, ficha, texto) : null;
  return documentos ?? { respuesta: texto, herramienta: 'ficha_lista' };
}

/** Guarda en su ficha lo que ya está completo (nombre, ciudad o el vehículo entero). */
async function guardarEnFicha(
  c: Ctx,
  f: DatosFicha,
  campo: string,
  d: Datos,
): Promise<string | null> {
  if (campo === 'nombre') {
    await c.db
      .prepare('UPDATE usuarios SET nombre = ? WHERE id = ?')
      .bind(d.nombre, f.usuarioId)
      .run();
    await auditar(c.db, f.usuarioId, 'camila.ficha_nombre', { nombre: d.nombre });
    return t(c, `Nombre: ${d.nombre}`, `Name: ${d.nombre}`);
  }
  if (campo === 'ciudad') {
    const zona = await ciudadDe(c.db, d.ciudad ?? '', f.pais);
    if (!zona) return null;
    // C-ZONA-SIN-PANICO-SIN-CONDUCTORES: Camila tampoco le da una ciudad que aún no recibe conductores.
    const { zonaRecibeConductores } = await import('../zonaRecibeConductores');
    if (!(await zonaRecibeConductores(c.db, zona.id))) return null;
    const { asignarCiudadElegida } = await import('../ciudadConductor');
    await asignarCiudadElegida(c.env, c.db, f.usuarioId, zona.id);
    await auditar(c.db, f.usuarioId, 'camila.ficha_ciudad', { zonaId: zona.id });
    return t(c, `Ciudad: ${zona.nombre}`, `City: ${zona.nombre}`);
  }
  return null;
}

/**
 * El turno del formulario: si la persona está en uno, toma su respuesta; si pide empezar uno, lo empieza.
 * Devuelve null cuando el mensaje no es para el formulario (sigue la conversación de siempre).
 */
export async function turnoDeFormulario(entrada: Ctx, recibido: string): Promise<Turno | null> {
  // C-CAMILA-FOTO-WHATSAPP: «(mandó una foto)» la escribe el servidor; no es algo que la persona pida.
  const { hay: mandoFoto, texto: escrito } = separarFoto(recibido);
  const n = normal(escrito);
  let estado = await leerEstado(entrada.db, entrada.persona.id);
  const c = conIdiomaDelFormulario(entrada, estado);
  if (mandoFoto && !escrito && estado?.tipo !== 'documentos') {
    const pasos = estado?.tipo === 'postulacion' ? PASOS_POSTULACION : PASOS_FICHA;
    const paso = estado ? pasos.find((p) => p.campo === estado!.campo) : undefined;
    if (!estado || !paso) return null;
    // Está llenando sus datos: una foto no es la respuesta (antes se guardaba la marca como dato).
    return {
      herramienta: 'formulario',
      respuesta: `${t(c, 'Este dato lo necesito por escrito.', 'I need this one in writing.')}\n\n${paso.pregunta(c, estado.datos)}`,
    };
  }
  if (estado && SALIR.test(n)) {
    await borrarEstado(c.db, c.persona.id);
    return {
      herramienta: 'formulario_cancelado',
      respuesta: t(
        c,
        'Listo, lo dejamos aquí. Lo que ya me diste quedó guardado. Cuando quieras seguimos.',
        'Okay, we stop here. What you already told me is saved. We can continue anytime.',
      ),
    };
  }
  if (!estado) {
    if (QUIERE_CAMBIO_SENSIBLE.test(n))
      return {
        herramienta: 'cambio_sensible',
        respuesta: t(
          c,
          'Por tu seguridad, tu correo y tu celular no los cambio por aquí.\n\nSe cambian dentro de tu app de Divoox, con el código de verificación que te llega.',
          'For your security, I don’t change your email or phone number here.\n\nYou change them inside your Divoox app, with the verification code we send you.',
        ),
      };
    if (quiereSerGerente(n)) {
      if (c.persona.usuario_id) {
        const ya = await c.db
          .prepare('SELECT 1 FROM gerentes_zona WHERE usuario_id = ? AND fin_en IS NULL')
          .bind(c.persona.usuario_id)
          .first();
        if (ya)
          return {
            herramienta: 'ya_es_gerente',
            respuesta: t(
              c,
              'Ya eres Gerente de Zona en Divoox. Tu equipo está en «Mi equipo» de Divoox Driver.',
              'You are already a Divoox Zone Manager. Your team is in “My team” in Divoox Driver.',
            ),
          };
      }
      const celular = await celularDeQuienEscribe(c);
      if (celular) {
        const repetida = await c.db
          .prepare(
            "SELECT 1 FROM postulaciones_gerente WHERE celular = ? AND estado IN ('nueva', 'en_revision') LIMIT 1",
          )
          .bind(celular.replace(/[^\d+]/g, ''))
          .first();
        if (repetida)
          return {
            herramienta: 'postulacion_repetida',
            respuesta: t(
              c,
              'Ya recibimos tu postulación como Gerente de Zona. La Gerencia la está revisando y te contacta por teléfono o por correo.',
              'We already received your Zone Manager application. Divoox Management is reviewing it and will contact you by phone or email.',
            ),
          };
      }
      return {
        herramienta: 'postulacion_en_la_pagina',
        respuesta: t(
          c,
          `Para ser Gerente de Zona, llena el formulario de esta página:\n${PAGINA_GERENTES}\n\nLa Gerencia revisa cada postulación y te contacta si tu perfil encaja.`,
          `To become a Zone Manager, fill out the form on this page:\n${PAGINA_GERENTES}\n\nDivoox Management reviews every application and contacts you if your profile is a match.`,
        ),
      };
    }
    if (QUIERE_MANDAR_DOCUMENTOS.test(n) && c.canal === 'whatsapp') {
      const f = await leerFicha(c);
      if (f) {
        const turno = await empezarDocumentos(c, f, '');
        if (turno) return turno;
        // «Te mando la foto del error» no es un documento: sigue la conversación de siempre.
        if (!NOMBRA_DOCUMENTO.test(n)) return null;
        return {
          herramienta: 'formulario',
          respuesta: t(
            c,
            'Ya tengo tus documentos. Lo que falte se ve en «Qué te falta» de Divoox Driver.',
            'I already have your documents. Anything missing shows in “What you need” in Divoox Driver.',
          ),
        };
      }
    }
    if (QUIERE_COMPLETAR_FICHA.test(n)) {
      const f = await leerFicha(c);
      if (!f)
        return {
          herramienta: 'formulario',
          respuesta: t(
            c,
            'Para completar tus datos, escríbeme desde el celular de tu cuenta de Divoox.',
            'To complete your details, write to me from the phone number on your Divoox account.',
          ),
        };
      const datos: Datos = { _pais: f.pais ?? '' };
      const paso = siguientePaso(PASOS_FICHA, datos, (p) => p.aplica(f, datos));
      if (!paso) return resumenFicha(c, []);
      await guardarEstado(c, { tipo: 'ficha', campo: paso.campo, datos });
      return { herramienta: 'formulario', respuesta: paso.pregunta(c, datos) };
    }
    return null;
  }

  // Está en un formulario: su mensaje es la respuesta al dato que se le pidió.
  if (estado.tipo === 'postulacion') {
    const paso = PASOS_POSTULACION.find((p) => p.campo === estado!.campo);
    if (!paso) {
      await borrarEstado(c.db, c.persona.id);
      return null;
    }
    const datos = { ...estado.datos };
    const r = paso.leer(c, escrito, datos);
    if ('error' in r) {
      await guardarEstado(c, { ...estado, datos });
      return {
        herramienta: 'formulario',
        respuesta: r.error.includes('?') ? r.error : `${r.error}\n\n${paso.pregunta(c, datos)}`,
      };
    }
    datos[paso.campo] = r.valor;
    delete datos._sugerido;
    const otro = siguientePaso(PASOS_POSTULACION, datos);
    if (!otro) return cerrarPostulacion(c, datos);
    estado = { tipo: 'postulacion', campo: otro.campo, datos };
    await guardarEstado(c, estado);
    return { herramienta: 'formulario', respuesta: otro.pregunta(c, datos) };
  }

  if (estado.tipo === 'documentos')
    return {
      herramienta: 'formulario',
      respuesta: `${pedirPieza(c, estado.campo)}\n\n${t(c, 'Si prefieres hacerlo después, escribe «después».', 'If you’d rather do it later, write “later.”')}`,
    };

  // Mi ficha.
  const f = await leerFicha(c);
  if (!f) {
    await borrarEstado(c.db, c.persona.id);
    return null;
  }
  const paso = PASOS_FICHA.find((p) => p.campo === estado!.campo);
  if (!paso) {
    await borrarEstado(c.db, c.persona.id);
    return null;
  }
  const datos = { ...estado.datos };
  const r = paso.leer(c, escrito, datos);
  if ('error' in r)
    return { herramienta: 'formulario', respuesta: `${r.error}\n\n${paso.pregunta(c, datos)}` };
  datos[paso.campo] = r.valor;
  const guardado = (datos._guardado ?? '').split('\n').filter(Boolean);
  const nuevo = await guardarEnFicha(c, f, paso.campo, datos);
  if (paso.campo === 'ciudad' && !nuevo) {
    // No es una ciudad abierta: se dice sin listar ninguna y el formulario sigue con lo demás.
    datos._sinCiudad = '1';
    delete datos.ciudad;
    guardado.push(
      t(
        c,
        `Ciudad: todavía no abrimos en ${r.valor}; te avisamos apenas abramos ahí`,
        `City: we are not in ${r.valor} yet; we will let you know as soon as we open there`,
      ),
    );
  } else if (nuevo) guardado.push(nuevo);
  // El vehículo se guarda entero, con las reglas de Driver, cuando ya están todos sus datos.
  const fichaAhora = { ...f, zonaId: paso.campo === 'ciudad' && nuevo ? 'ya' : f.zonaId };
  let otro = siguientePaso(PASOS_FICHA, datos, (p) => p.aplica(fichaAhora, datos));
  if (!otro && datos.tipo && f.vehiculos === 0) {
    try {
      const { registrarVehiculoDeConductor } = await import('../rutas/servicios');
      await registrarVehiculoDeConductor(
        c.db,
        f.usuarioId,
        {
          tipo: datos.tipo,
          marca: datos.marca ?? '',
          modelo: datos.modelo ?? '',
          color: datos.color ?? '',
          anio: datos.anio ? Number(datos.anio) : null,
          placa: datos.placa ?? '',
          placaEstado: datos.placaEstado ?? '',
        },
        c.idioma as Idioma,
      );
      await auditar(c.db, f.usuarioId, 'camila.ficha_vehiculo', {
        tipo: datos.tipo,
        placa: datos.placa,
      });
      guardado.push(
        t(
          c,
          `Vehículo: ${datos.tipo} ${datos.marca} ${datos.modelo}, ${datos.color}, placa ${datos.placa}`,
          `Vehicle: ${datos.tipo === 'carro' ? 'car' : datos.tipo === 'moto' ? 'motorcycle' : datos.tipo} ${datos.marca} ${datos.modelo}, ${datos.color}, plate ${datos.placa}`,
        ),
      );
    } catch (e) {
      // La regla de Driver no lo dejó (por ejemplo, una placa ya registrada): se pide la placa otra vez.
      const aviso = e instanceof Error ? e.message : String(e);
      delete datos.placa;
      delete datos.placaEstado;
      datos._guardado = guardado.join('\n');
      await guardarEstado(c, { tipo: 'ficha', campo: 'placa', datos });
      return {
        herramienta: 'formulario',
        respuesta: `${aviso}\n\n${t(c, '¿Cuál es la placa?', 'What is the license plate?')}`,
      };
    }
    otro = null;
  }
  if (!otro) return resumenFicha(c, guardado);
  datos._guardado = guardado.join('\n');
  await guardarEstado(c, { tipo: 'ficha', campo: otro.campo, datos });
  return { herramienta: 'formulario', respuesta: otro.pregunta(c, datos) };
}

// ───────────────────────── documentos por WhatsApp ─────────────────────────

type Pieza = {
  campo: string;
  que: { es: string; en: string };
};
const PIEZAS: Pieza[] = [
  {
    campo: 'doc_frente',
    que: {
      es: 'una foto del frente de tu cédula o documento de identidad, completa y que se lea bien',
      en: 'a photo of the front of your ID, complete and easy to read',
    },
  },
  {
    campo: 'doc_reverso',
    que: {
      es: 'una foto de la parte de atrás de tu documento',
      en: 'a photo of the back of your ID',
    },
  },
  {
    campo: 'foto_frente',
    que: {
      es: 'una foto de tu vehículo de frente, con la placa a la vista',
      en: 'a photo of the front of your vehicle, with the plate visible',
    },
  },
  {
    campo: 'foto_placa',
    que: { es: 'una foto de cerca de la placa', en: 'a close-up photo of the license plate' },
  },
];

/** Las fotos que le faltan a SU verificación y a SU vehículo (la selfie siempre en la app, en vivo). */
async function piezasQueFaltan(
  c: Ctx,
  f: DatosFicha,
): Promise<{ campos: string[]; vehiculoId: string | null }> {
  if (f.rol !== 'repartidor') return { campos: [], vehiculoId: null };
  const k = await c.db
    .prepare('SELECT estado, doc_frente, doc_reverso FROM kyc WHERE usuario_id = ?')
    .bind(f.usuarioId)
    .first<{ estado: string | null; doc_frente: string | null; doc_reverso: string | null }>();
  const campos: string[] = [];
  if (k?.estado !== 'aprobado') {
    if (!k?.doc_frente) campos.push('doc_frente');
    // Solo donde el documento trae datos atrás (EE. UU.); en Venezuela no se pide el reverso.
    if (!k?.doc_reverso && f.pais === 'US') campos.push('doc_reverso');
  }
  const v = await c.db
    .prepare(
      "SELECT id FROM vehiculos WHERE conductor_id = ? AND estado IN ('registrado', 'en_revision', 'rechazado') ORDER BY creado_en DESC LIMIT 1",
    )
    .bind(f.usuarioId)
    .first<{ id: string }>();
  if (v) {
    const { results } = await c.db
      .prepare(
        "SELECT DISTINCT tipo FROM vehiculo_documentos WHERE vehiculo_id = ? AND tipo IN ('foto_frente', 'foto_placa') AND estado IN ('pendiente', 'aprobado')",
      )
      .bind(v.id)
      .all<{ tipo: string }>();
    const tiene = new Set(results.map((r) => r.tipo));
    if (!tiene.has('foto_frente')) campos.push('foto_frente');
    if (!tiene.has('foto_placa')) campos.push('foto_placa');
  }
  return { campos, vehiculoId: v?.id ?? null };
}

const pedirPieza = (c: Ctx, campo: string) => {
  const p = PIEZAS.find((x) => x.campo === campo);
  const que = p ? (es(c) ? p.que.es : p.que.en) : '';
  return t(c, `Mándame por aquí ${que}.`, `Send me ${que} here.`);
};

/** ¿Le falta alguna foto de su registro que se pueda mandar por aquí? (para ofrecérselo, sin empezar). */
export async function faltanFotosDelRegistro(c: Ctx) {
  const f = await leerFicha(c);
  return Boolean(f && (await piezasQueFaltan(c, f)).campos.length);
}

/** Empieza a pedir las fotos que faltan (solo por WhatsApp, solo de SU cuenta). */
async function empezarDocumentos(c: Ctx, f: DatosFicha, intro: string): Promise<Turno | null> {
  if (c.canal !== 'whatsapp') return null;
  const { campos, vehiculoId } = await piezasQueFaltan(c, f);
  if (!campos.length) return null;
  await guardarEstado(c, {
    tipo: 'documentos',
    campo: campos[0]!,
    datos: { _vehiculo: vehiculoId ?? '', _pendientes: campos.join(',') },
  });
  return {
    herramienta: 'formulario',
    respuesta: `${intro}${intro ? '\n\n' : ''}${pedirPieza(c, campos[0]!)}`,
  };
}

/**
 * La foto (o el PDF) que llegó por WhatsApp mientras Camila pedía un documento: entra a SU verificación
 * con la misma función de la app (la misma revisión automática y el mismo envío a revisión). Fuera de
 * ese momento devuelve null (la foto queda como siempre en el hilo, sin bajarla).
 */
export async function turnoDeFoto(
  entrada: Ctx,
  bajar: () => Promise<{ bytes: Uint8Array; mime: string } | null>,
): Promise<Turno | null> {
  const estado = await leerEstado(entrada.db, entrada.persona.id);
  if (estado?.tipo !== 'documentos') return null;
  const c = conIdiomaDelFormulario(entrada, estado);
  const f = await leerFicha(c);
  if (!f) {
    await borrarEstado(c.db, c.persona.id);
    return null;
  }
  const foto = await bajar();
  if (!foto)
    return {
      herramienta: 'formulario',
      respuesta: t(
        c,
        'No pude abrir esa foto. ¿Me la mandas otra vez?',
        'I couldn’t open that photo. Could you send it again?',
      ),
    };
  try {
    if (estado.campo === 'doc_frente' || estado.campo === 'doc_reverso') {
      const { subirPiezaKyc } = await import('../rutas/kyc');
      await subirPiezaKyc(
        c.env,
        c.db,
        { id: f.usuarioId, rol: 'repartidor', nombre: f.nombre, idioma: c.idioma },
        estado.campo,
        foto.bytes,
      );
    } else {
      const { subirDocumentoVehiculo } = await import('../rutas/servicios');
      await subirDocumentoVehiculo(
        c.env,
        c.db,
        f.usuarioId,
        estado.datos._vehiculo ?? '',
        estado.campo as 'foto_frente' | 'foto_placa',
        foto.bytes,
      );
    }
  } catch (e) {
    const aviso = e instanceof Error ? e.message : String(e);
    return { herramienta: 'formulario', respuesta: `${aviso}\n\n${pedirPieza(c, estado.campo)}` };
  }
  await auditar(c.db, f.usuarioId, 'camila.documento_whatsapp', { pieza: estado.campo });
  const pendientes = (estado.datos._pendientes ?? '')
    .split(',')
    .filter((x) => x && x !== estado.campo);
  const recibido = t(
    c,
    '¡Recibida, gracias! Ya entró a tu verificación.',
    'Got it, thank you! It is now part of your verification.',
  );
  if (!pendientes.length) {
    const fin = await resumenFicha(c, [], true);
    return { herramienta: 'documentos_listos', respuesta: `${recibido}\n\n${fin.respuesta}` };
  }
  await guardarEstado(c, {
    tipo: 'documentos',
    campo: pendientes[0]!,
    datos: { ...estado.datos, _pendientes: pendientes.join(',') },
  });
  return {
    herramienta: 'formulario',
    respuesta: `${recibido}\n\n${pedirPieza(c, pendientes[0]!)}`,
  };
}
