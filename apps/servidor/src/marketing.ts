import type { Idioma } from '@tumbite/compartido';
import type { Env } from './env';
import { enviarALosTelefonos } from './notificaciones';

/**
 * C-MARKETING-AVISOS (5 dic 2026): los avisos al celular que el equipo manda por grupos, siempre
 * desde una plantilla ya escrita y revisada. Nunca se escribe texto suelto en el momento: así no
 * salen avisos con faltas, con el nombre viejo (Tumbite) ni con promesas que no existen.
 *
 * Públicos: clientes, repartidores (todos), moto y carro.
 * Las plantillas de fábrica viven aquí; las del equipo, en la tabla plantillas_aviso.
 */

export type Publico = 'clientes' | 'repartidores' | 'moto' | 'carro';
export const PUBLICOS: readonly Publico[] = ['clientes', 'repartidores', 'moto', 'carro'];

export type Plantilla = {
  id: string;
  nombre: string;
  publico: Publico;
  tituloEs: string;
  cuerpoEs: string;
  tituloEn: string;
  cuerpoEn: string;
  /** Cuándo conviene usarla, para que nadie mande un aviso que no toca. */
  cuandoEs?: string;
  cuandoEn?: string;
  /** true = la escribió el equipo y se puede borrar; las de fábrica no. */
  propio?: boolean;
};

/**
 * Las plantillas de fábrica: cortas, en español y en inglés, sin emojis y sin fechas fijas (una
 * fecha escrita envejece y se manda equivocada). El único dato variable es {ciudad}.
 */
export const PLANTILLAS_BASE: readonly Plantilla[] = [
  // ── Clientes ──────────────────────────────────────────────────────────────
  {
    id: 'cli-ciudad-activa',
    nombre: 'La ciudad ya está abierta',
    publico: 'clientes',
    tituloEs: 'Divoox ya está en {ciudad}',
    cuerpoEs: 'Ya puedes pedir tu viaje. Hay conductores cerca y tu moto sale en minutos.',
    tituloEn: 'Divoox is now in {ciudad}',
    cuerpoEn: 'You can request your ride now. Drivers are nearby and your ride leaves in minutes.',
    cuandoEs: 'Cuando una ciudad abre al público o se enciende el servicio.',
    cuandoEn: 'When a city opens to the public or the service turns on.',
  },
  {
    id: 'cli-conductores-cerca',
    nombre: 'Hay conductores cerca',
    publico: 'clientes',
    tituloEs: 'Hay conductores cerca de ti',
    cuerpoEs: 'En {ciudad} hay conductores disponibles ahora. Pide tu viaje y llega en minutos.',
    tituloEn: 'Drivers are near you',
    cuerpoEn:
      'There are drivers available in {ciudad} right now. Request your ride and arrive in minutes.',
    cuandoEs: 'Hora pico o cuando quieras mover gente a pedir.',
    cuandoEn: 'Peak hours or whenever you want to bring people in to order.',
  },
  {
    id: 'cli-motos-esperando',
    nombre: 'Hay motos esperando',
    publico: 'clientes',
    tituloEs: 'Hay motos esperando por ti',
    cuerpoEs: 'En {ciudad} hay motos disponibles. Pide tu carrera y llega en minutos.',
    tituloEn: 'Rides are waiting for you',
    cuerpoEn: 'There are rides available in {ciudad}. Request yours and arrive in minutes.',
    cuandoEs: 'Ciudades donde el servicio de moto ya está encendido.',
    cuandoEn: 'Cities where the motorcycle service is already on.',
  },
  {
    id: 'cli-regalo-5',
    nombre: 'Regalo de bienvenida de $5',
    publico: 'clientes',
    tituloEs: 'Tu regalo de $5 está listo',
    cuerpoEs: 'Tienes $5 de regalo para tu primer viaje. Ya puedes usarlos en la app.',
    tituloEn: 'Your $5 gift is ready',
    cuerpoEn: 'You have a $5 gift for your first ride. You can use it in the app now.',
    cuandoEs: 'Solo si el regalo de bienvenida está activo para esas personas.',
    cuandoEn: 'Only when the welcome gift is active for those people.',
  },
  {
    id: 'cli-regalo-5-dias',
    nombre: 'Regalo de $5 por 5 días',
    publico: 'clientes',
    tituloEs: 'Tu regalo de $5 vence pronto',
    cuerpoEs:
      'Tienes $5 de regalo y 5 días para usarlos en tu primer viaje. Pide ahora desde la app.',
    tituloEn: 'Your $5 gift expires soon',
    cuerpoEn:
      'You have a $5 gift and 5 days to use it on your first ride. Request it now in the app.',
    cuandoEs: 'Solo si esos clientes tienen el regalo de $5 con vencimiento de 5 días.',
    cuandoEn: 'Only if those customers have the $5 gift with a 5-day expiry.',
  },
  {
    id: 'cli-prueba-ciudad',
    nombre: 'Pruebas antes de abrir',
    publico: 'clientes',
    tituloEs: 'Ayúdanos a probar en {ciudad}',
    cuerpoEs: 'Estamos haciendo pruebas antes de abrir. Pide un viaje y cuéntanos cómo te fue.',
    tituloEn: 'Help us test in {ciudad}',
    cuerpoEn: "We're testing before we open. Take a ride and tell us how it went.",
    cuandoEs: 'Antes del lanzamiento, con las personas que ya tienen cuenta.',
    cuandoEn: 'Before launch, with the people who already have an account.',
  },
  {
    id: 'cli-vuelve',
    nombre: 'Cliente que no ha vuelto',
    publico: 'clientes',
    tituloEs: 'Hay conductores cerca de ti',
    cuerpoEs: 'Hace tiempo que no viajas con Divoox. En {ciudad} hay conductores disponibles.',
    tituloEn: 'Drivers are near you',
    cuerpoEn: "It's been a while since your last Divoox ride. Drivers are available in {ciudad}.",
    cuandoEs: 'Clientes que llevan semanas sin pedir un viaje.',
    cuandoEn: 'Customers who have not requested a ride in weeks.',
  },
  {
    id: 'cli-fin-de-semana',
    nombre: 'Fin de semana',
    publico: 'clientes',
    tituloEs: 'Tu viaje para el fin de semana',
    cuerpoEs:
      'Es fin de semana y hay conductores disponibles en {ciudad}. Pide tu viaje en minutos.',
    tituloEn: 'Your weekend ride',
    cuerpoEn:
      'It is the weekend and drivers are available in {ciudad}. Request your ride in minutes.',
    cuandoEs: 'Viernes o sábado, cuando hay más gente saliendo.',
    cuandoEn: 'Friday or Saturday, when more people are going out.',
  },
  {
    id: 'cli-lluvia',
    nombre: 'Día de lluvia',
    publico: 'clientes',
    tituloEs: '¿Llueve por allá?',
    cuerpoEs: 'No te mojes. En {ciudad} hay conductores disponibles; pide tu viaje desde la app.',
    tituloEn: 'Raining where you are?',
    cuerpoEn: 'Stay dry. Drivers are available in {ciudad}; request your ride from the app.',
    cuandoEs: 'Días de lluvia, cuando la gente prefiere no caminar.',
    cuandoEn: 'Rainy days, when people prefer not to walk.',
  },
  {
    id: 'cli-noche',
    nombre: 'Salida de noche',
    publico: 'clientes',
    tituloEs: '¿Sales esta noche?',
    cuerpoEs:
      'Hay conductores disponibles en {ciudad}. Pide tu viaje y evita buscar estacionamiento.',
    tituloEn: 'Going out tonight?',
    cuerpoEn: 'Drivers are available in {ciudad}. Request your ride and skip looking for parking.',
    cuandoEs: 'Jueves a sábado por la noche.',
    cuandoEn: 'Thursday through Saturday night.',
  },
  {
    id: 'cli-comparte-viaje',
    nombre: 'Comparte tu viaje',
    publico: 'clientes',
    tituloEs: 'Viaja con más tranquilidad',
    cuerpoEs:
      'Dentro del viaje puedes compartir tu ruta con un contacto de confianza. Pide cuando quieras.',
    tituloEn: 'Ride with more peace of mind',
    cuerpoEn: 'During your ride you can share your route with a trusted contact. Request anytime.',
    cuandoEs: 'Para reforzar la confianza; no promete seguridad absoluta.',
    cuandoEn: 'To build trust; it does not promise absolute safety.',
  },

  // ── Repartidores de moto ──────────────────────────────────────────────────
  {
    id: 'moto-carreras-ahora',
    nombre: 'Carreras saliendo ahora',
    publico: 'moto',
    tituloEs: 'Hay carreras en tu zona',
    cuerpoEs: 'En {ciudad} hay carreras saliendo en 1 a 3 minutos. Activa la app y conéctate.',
    tituloEn: 'Rides are waiting in your area',
    cuerpoEn: 'Rides in {ciudad} are going out in 1 to 3 minutes. Open the app and go online.',
    cuandoEs: 'Cuando hay demanda y quieres que los conductores se conecten.',
    cuandoEn: 'When demand is high and you want drivers to go online.',
  },
  {
    id: 'moto-alta-demanda',
    nombre: 'Alta demanda',
    publico: 'moto',
    tituloEs: 'Alta demanda en tu zona',
    cuerpoEs: 'Ahora es el momento de más carreras en {ciudad}. Conéctate y aprovecha.',
    tituloEn: 'High demand in your area',
    cuerpoEn: 'This is the busiest time for rides in {ciudad}. Go online and take them.',
    cuandoEs: 'Hora pico con muchas solicitudes.',
    cuandoEn: 'Peak hour with many requests.',
  },
  {
    id: 'moto-vuelve',
    nombre: 'Motodriver que no se conecta',
    publico: 'moto',
    tituloEs: 'Hay carreras esperando por ti',
    cuerpoEs: 'Hace días que no te conectas. En {ciudad} hay carreras disponibles ahora.',
    tituloEn: 'Rides are waiting for you',
    cuerpoEn: 'You have not been online for a few days. Rides are available in {ciudad} right now.',
    cuandoEs: 'Conductores que llevan días sin conectarse.',
    cuandoEn: 'Drivers who have not gone online for days.',
  },
  {
    id: 'moto-documentos',
    nombre: 'Documentos pendientes',
    publico: 'moto',
    tituloEs: 'Completa tus documentos',
    cuerpoEs: 'Termina tus documentos en la app para empezar a recibir carreras en {ciudad}.',
    tituloEn: 'Finish your documents',
    cuerpoEn: 'Complete your documents in the app to start getting rides in {ciudad}.',
    cuandoEs: 'Conductores registrados que todavía no pueden recibir viajes.',
    cuandoEn: 'Registered drivers who cannot take rides yet.',
  },
  {
    id: 'moto-prueba',
    nombre: 'Prueba con conductores',
    publico: 'moto',
    tituloEs: 'Estamos probando en {ciudad}',
    cuerpoEs: 'Conéctate y ayúdanos a probar las carreras. Tu apoyo decide el lanzamiento.',
    tituloEn: 'We are testing in {ciudad}',
    cuerpoEn: 'Go online and help us test rides. Your support decides the launch.',
    cuandoEs: 'Antes del lanzamiento, con los conductores ya registrados.',
    cuandoEn: 'Before launch, with drivers who are already registered.',
  },
  {
    id: 'moto-ciudad-activa',
    nombre: 'La ciudad ya recibe carreras',
    publico: 'moto',
    tituloEs: 'Tu ciudad ya está activa',
    cuerpoEs: 'Divoox ya recibe viajes en {ciudad}. Conéctate y empieza a tomar carreras.',
    tituloEn: 'Your city is live',
    cuerpoEn: 'Divoox is taking rides in {ciudad}. Go online and start accepting trips.',
    cuandoEs: 'El día que la ciudad abre al público.',
    cuandoEn: 'The day a city opens to the public.',
  },
  {
    id: 'moto-lluvia',
    nombre: 'Lluvia y demanda',
    publico: 'moto',
    tituloEs: 'Llueve y hay demanda',
    cuerpoEs: 'En {ciudad} están pidiendo viajes ahora. Si puedes salir con cuidado, conéctate.',
    tituloEn: 'Rain means demand',
    cuerpoEn: 'People in {ciudad} are requesting rides now. If you can ride safely, go online.',
    cuandoEs: 'Días de lluvia; siempre invita a salir con cuidado.',
    cuandoEn: 'Rainy days; always reminds them to ride safely.',
  },
  {
    id: 'moto-turno-manana',
    nombre: 'Carreras de la mañana',
    publico: 'moto',
    tituloEs: 'Carreras de la mañana',
    cuerpoEs: 'En {ciudad} empiezan a salir viajes. Conéctate y arranca el día con carreras.',
    tituloEn: 'Morning rides',
    cuerpoEn: 'Trips are starting in {ciudad}. Go online and start your day with rides.',
    cuandoEs: 'Primera hora de la mañana.',
    cuandoEn: 'Early morning.',
  },
  {
    id: 'moto-turno-noche',
    nombre: 'Carreras de la noche',
    publico: 'moto',
    tituloEs: 'Carreras de la noche',
    cuerpoEs: 'En {ciudad} hay viajes esta noche. Conéctate y aprovecha el turno.',
    tituloEn: 'Night rides',
    cuerpoEn: 'There are trips in {ciudad} tonight. Go online and take the shift.',
    cuandoEs: 'Al empezar la noche.',
    cuandoEn: 'At the start of the evening.',
  },

  // ── Repartidores de carro ─────────────────────────────────────────────────
  {
    id: 'carro-viajes-ahora',
    nombre: 'Viajes saliendo ahora',
    publico: 'carro',
    tituloEs: 'Hay viajes en tu zona',
    cuerpoEs: 'En {ciudad} hay viajes disponibles ahora. Activa la app y conéctate.',
    tituloEn: 'Trips are waiting in your area',
    cuerpoEn: 'Trips are available in {ciudad} right now. Open the app and go online.',
    cuandoEs: 'Cuando hay demanda de viajes en carro.',
    cuandoEn: 'When there is demand for car trips.',
  },
  {
    id: 'carro-alta-demanda',
    nombre: 'Alta demanda en carro',
    publico: 'carro',
    tituloEs: 'Alta demanda en tu zona',
    cuerpoEs: 'Ahora es el momento de más viajes en {ciudad}. Conéctate y aprovecha.',
    tituloEn: 'High demand in your area',
    cuerpoEn: 'This is the busiest time for trips in {ciudad}. Go online and take them.',
    cuandoEs: 'Hora pico con muchas solicitudes.',
    cuandoEn: 'Peak hour with many requests.',
  },
  {
    id: 'carro-vuelve',
    nombre: 'Autodriver que no se conecta',
    publico: 'carro',
    tituloEs: 'Hay viajes esperando por ti',
    cuerpoEs: 'Hace días que no te conectas. En {ciudad} hay viajes disponibles ahora.',
    tituloEn: 'Trips are waiting for you',
    cuerpoEn: 'You have not been online for a few days. Trips are available in {ciudad} right now.',
    cuandoEs: 'Conductores que llevan días sin conectarse.',
    cuandoEn: 'Drivers who have not gone online for days.',
  },
  {
    id: 'carro-ciudad-activa',
    nombre: 'La ciudad ya recibe viajes en carro',
    publico: 'carro',
    tituloEs: 'Tu ciudad ya está activa',
    cuerpoEs: 'Divoox ya recibe viajes en {ciudad}. Conéctate y empieza a tomar carreras.',
    tituloEn: 'Your city is live',
    cuerpoEn: 'Divoox is taking rides in {ciudad}. Go online and start accepting trips.',
    cuandoEs: 'El día que la ciudad abre al público.',
    cuandoEn: 'The day a city opens to the public.',
  },
  {
    id: 'carro-documentos',
    nombre: 'Documentos pendientes en carro',
    publico: 'carro',
    tituloEs: 'Completa tus documentos',
    cuerpoEs: 'Termina tus documentos en la app para empezar a recibir viajes en {ciudad}.',
    tituloEn: 'Finish your documents',
    cuerpoEn: 'Complete your documents in the app to start getting trips in {ciudad}.',
    cuandoEs: 'Conductores registrados que todavía no pueden recibir viajes.',
    cuandoEn: 'Registered drivers who cannot take trips yet.',
  },
  {
    id: 'carro-prueba',
    nombre: 'Prueba con Autodrivers',
    publico: 'carro',
    tituloEs: 'Estamos probando en {ciudad}',
    cuerpoEs: 'Conéctate y ayúdanos a probar los viajes. Tu apoyo decide el lanzamiento.',
    tituloEn: 'We are testing in {ciudad}',
    cuerpoEn: 'Go online and help us test trips. Your support decides the launch.',
    cuandoEs: 'Antes del lanzamiento, con los conductores ya registrados.',
    cuandoEn: 'Before launch, with drivers who are already registered.',
  },

  // ── Todos los repartidores ────────────────────────────────────────────────
  {
    id: 'rep-novedad',
    nombre: 'Novedad para conductores',
    publico: 'repartidores',
    tituloEs: 'Novedades para conductores',
    cuerpoEs: 'Entra a la app y revisa las novedades. Hay carreras en {ciudad}.',
    tituloEn: 'Driver updates',
    cuerpoEn: 'Open the app and check the news. There are rides in {ciudad}.',
    cuandoEs: 'Anuncio general a todos los conductores.',
    cuandoEn: 'A general announcement to all drivers.',
  },
  {
    id: 'rep-prueba-general',
    nombre: 'Prueba general con conductores',
    publico: 'repartidores',
    tituloEs: 'Estamos probando en {ciudad}',
    cuerpoEs: 'Conéctate y ayúdanos a probar. Tu apoyo decide el lanzamiento.',
    tituloEn: 'We are testing in {ciudad}',
    cuerpoEn: 'Go online and help us test. Your support decides the launch.',
    cuandoEs: 'Pruebas antes del lanzamiento, sin separar por vehículo.',
    cuandoEn: 'Pre-launch tests, without separating by vehicle.',
  },
];

/** Los mismos rangos que vigila la prueba C-SIN-EMOJIS. */
function tieneEmoji(texto: string): boolean {
  for (const c of texto) {
    const n = c.codePointAt(0) ?? 0;
    if (
      (n >= 0x1f300 && n <= 0x1faff) ||
      (n >= 0x2600 && n <= 0x27bf) ||
      n === 0x2b50 ||
      (n >= 0x23f0 && n <= 0x23ff) ||
      n === 0x25b6 ||
      n === 0xfe0f
    )
      return true;
  }
  return false;
}

/** Errores de escritura que ya han salido en avisos reales. Se avisan con su corrección. */
const ERRORES: [RegExp, string][] = [
  [/\btumbite\b/i, 'El nombre del producto es Divoox, no Tumbite.'],
  [/\bdivox\b/i, 'Divoox se escribe con dos O.'],
  [/\bdivooxx\b/i, 'Divoox se escribe con dos O.'],
  [/\bbienbenid[oa]s?\b/i, 'Bienvenido se escribe con v.'],
  [/\bgratiz\b/i, 'Gratis se escribe con s.'],
  [/\ba\s+(sido|estado|ido|hecho|dicho|visto)\b/i, 'Ahí va «ha» con h: ha sido, ha estado.'],
  [
    /\bay\s+(carreras|viajes|motos|conductores|gente|personas|disponibles)\b/i,
    'Ahí va «hay» con h: hay carreras, hay viajes.',
  ],
];

function problemasDeTexto(texto: string, max: number, etiqueta: string): string[] {
  const p: string[] = [];
  if (!texto.trim()) return [`${etiqueta}: escríbelo.`];
  if (texto !== texto.trim()) p.push(`${etiqueta}: no empieces ni termines con espacios.`);
  const v = texto.trim();
  if (v.length > max) p.push(`${etiqueta}: no puede pasar de ${max} caracteres.`);
  if (/\s{2,}/.test(v)) p.push(`${etiqueta}: tiene espacios dobles.`);
  if (/\s+[.,;:!?]/.test(v)) p.push(`${etiqueta}: sobra un espacio antes de un signo.`);
  if (/([a-zA-ZáéíóúüñÁÉÍÓÚÜÑ])\1{2,}/.test(v))
    p.push(`${etiqueta}: no alargues letras (por ejemplo, «holaaa»).`);
  if (/[!?]{2,}/.test(v)) p.push(`${etiqueta}: no repitas signos de exclamación o pregunta.`);
  if (tieneEmoji(v)) p.push(`${etiqueta}: sin emojis.`);
  const letras = v.replace(/[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/g, '');
  const mayusculas = (letras.match(/[A-ZÁÉÍÓÚÜÑ]/g) ?? []).length;
  if (letras.length >= 12 && mayusculas / letras.length > 0.6)
    p.push(`${etiqueta}: no lo escribas todo en mayúsculas.`);
  if (/^[a-záéíóúüñ]/.test(v)) p.push(`${etiqueta}: empieza con mayúscula.`);
  for (const m of v.matchAll(/\{([^}]*)\}/g))
    if (m[1] !== 'ciudad')
      p.push(`${etiqueta}: solo puedes usar el dato {ciudad}; «{${m[1]}}» no existe.`);
  for (const [patron, correccion] of ERRORES)
    if (patron.test(v)) p.push(`${etiqueta}: ${correccion}`);
  return p;
}

export type NuevaPlantilla = {
  nombre: string;
  publico: Publico;
  tituloEs: string;
  cuerpoEs: string;
  tituloEn: string;
  cuerpoEn: string;
};

/** La revisión que ve el equipo antes de guardar. Si devuelve algo, no se guarda. */
export function revisarPlantilla(d: NuevaPlantilla): string[] {
  const p: string[] = [];
  if (d.nombre.trim().length < 3) p.push('Nombre: escríbelo (al menos 3 letras).');
  if (d.nombre.trim().length > 60) p.push('Nombre: no puede pasar de 60 caracteres.');
  if (tieneEmoji(d.nombre)) p.push('Nombre: sin emojis.');
  for (const [patron, correccion] of ERRORES)
    if (patron.test(d.nombre)) p.push(`Nombre: ${correccion}`);
  if (!PUBLICOS.includes(d.publico)) p.push('Público: elige a quién va dirigido.');
  p.push(...problemasDeTexto(d.tituloEs, 60, 'Título en español'));
  p.push(...problemasDeTexto(d.cuerpoEs, 180, 'Mensaje en español'));
  p.push(...problemasDeTexto(d.tituloEn, 60, 'Title in English'));
  p.push(...problemasDeTexto(d.cuerpoEn, 180, 'Message in English'));
  return p;
}

export function textoDePlantilla(p: Plantilla, idioma: Idioma, ciudad: string) {
  const en = idioma === 'en';
  const lugar = ciudad.trim() || (en ? 'your city' : 'tu ciudad');
  return {
    titulo: (en ? p.tituloEn : p.tituloEs).replaceAll('{ciudad}', lugar),
    cuerpo: (en ? p.cuerpoEn : p.cuerpoEs).replaceAll('{ciudad}', lugar),
  };
}

export async function listarPlantillas(db: D1Database): Promise<Plantilla[]> {
  const { results } = await db
    .prepare(
      `SELECT id, nombre, publico, titulo_es AS tituloEs, cuerpo_es AS cuerpoEs,
              titulo_en AS tituloEn, cuerpo_en AS cuerpoEn
         FROM plantillas_aviso ORDER BY creado_en DESC`,
    )
    .all<Plantilla>();
  return [
    ...PLANTILLAS_BASE.map((p) => ({ ...p, propio: false })),
    ...results.map((p) => ({ ...p, propio: true })),
  ];
}

export async function plantillaPorId(db: D1Database, id: string): Promise<Plantilla | null> {
  const base = PLANTILLAS_BASE.find((p) => p.id === id);
  if (base) return { ...base, propio: false };
  const f = await db
    .prepare(
      `SELECT id, nombre, publico, titulo_es AS tituloEs, cuerpo_es AS cuerpoEs,
              titulo_en AS tituloEn, cuerpo_en AS cuerpoEn
         FROM plantillas_aviso WHERE id = ?`,
    )
    .bind(id)
    .first<Plantilla>();
  return f ? { ...f, propio: true } : null;
}

/**
 * La ciudad de cada persona. La cuenta casi nunca la trae: se toma la de su último viaje o pedido
 * y, si se anotó en la lista de espera con ese correo, la de la lista. Así los avisos llegan a los
 * registrados de una ciudad aunque nunca hayan pedido todavía.
 */
const ZONA_DE = `COALESCE(
  u.zona_id,
  (SELECT o.zona_id FROM operaciones o WHERE o.cliente_id = u.id ORDER BY o.creado_en DESC LIMIT 1),
  (SELECT o.zona_id FROM operaciones o WHERE o.conductor_id = u.id ORDER BY o.creado_en DESC LIMIT 1),
  (SELECT p.zona_id FROM pedidos p WHERE p.cliente_id = u.id ORDER BY p.creado_en DESC LIMIT 1),
  (SELECT p.zona_id FROM pedidos p WHERE p.repartidor_id = u.id ORDER BY p.creado_en DESC LIMIT 1),
  (SELECT le.zona_id FROM lista_espera le
    WHERE le.correo = u.correo COLLATE NOCASE AND le.zona_id IS NOT NULL
    ORDER BY le.creado_en DESC LIMIT 1),
  (SELECT z2.id FROM lista_espera le JOIN zonas z2 ON lower(z2.nombre) = lower(le.ciudad)
    WHERE le.correo = u.correo COLLATE NOCASE AND le.ciudad <> ''
    ORDER BY le.creado_en DESC LIMIT 1),
  r.zona_id
)`;

/** El vehículo del conductor: el activo, o el último que registró. */
const VEHICULO_DE = `COALESCE(
  NULLIF(rd.vehiculo_tipo, ''),
  (SELECT v.tipo FROM vehiculos v WHERE v.id = r.vehiculo_activo_id),
  (SELECT v.tipo FROM vehiculos v WHERE v.conductor_id = u.id ORDER BY v.creado_en DESC LIMIT 1)
)`;

function rolDe(publico: Publico): string {
  switch (publico) {
    case 'clientes':
      return 'cliente';
    default:
      return 'repartidor';
  }
}

/** C-CUENTA-UNICA-AVISOS: a qué app va el aviso. Un teléfono con los dos papeles recibe el suyo. */
function appDe(publico: Publico): string {
  return publico === 'clientes' ? 'cliente' : 'repartidor';
}

function filtroPublico(): string {
  return `(? NOT IN ('moto', 'carro')
    OR (? = 'moto' AND gente.vehiculo IN ('moto', 'scooter'))
    OR (? = 'carro' AND gente.vehiculo = 'carro'))`;
}

/** La ciudad que le corresponde a una persona (para el saludo y el {ciudad} del aviso). */
export async function ciudadDe(db: D1Database, usuarioId: string): Promise<string> {
  const f = await db
    .prepare(
      `SELECT COALESCE(z.nombre, '') AS ciudad
         FROM usuarios u
         LEFT JOIN repartidores r ON r.usuario_id = u.id
         LEFT JOIN repartidor_datos rd ON rd.usuario_id = u.id
         LEFT JOIN zonas z ON z.id = ${ZONA_DE}
        WHERE u.id = ?`,
    )
    .bind(usuarioId)
    .first<{ ciudad: string }>();
  return f?.ciudad ?? '';
}

export type Alcance = { personas: number; conTelefono: number; telefonos: number };

/** Cuántas personas y cuántos teléfonos alcanza un aviso, antes de mandarlo. */
export async function alcanceDe(
  db: D1Database,
  publico: Publico,
  zonaId: string,
): Promise<Alcance> {
  const f = await db
    .prepare(
      `WITH gente AS (
         SELECT u.id, ${ZONA_DE} AS zona_id, ${VEHICULO_DE} AS vehiculo
           FROM usuarios u
           LEFT JOIN repartidores r ON r.usuario_id = u.id
           LEFT JOIN repartidor_datos rd ON rd.usuario_id = u.id
          WHERE u.activo = 1 AND u.rol = ?
       )
       SELECT COUNT(*) AS personas,
              COUNT(DISTINCT CASE WHEN d.token IS NOT NULL THEN gente.id END) AS conTelefono,
              COUNT(d.token) AS telefonos
         FROM gente
         LEFT JOIN dispositivos d ON d.usuario_id = gente.id AND d.activo = 1
           AND (d.app IS NULL OR d.app = ?)
        WHERE (? = '' OR gente.zona_id = ?)
          AND ${filtroPublico()}`,
    )
    .bind(rolDe(publico), appDe(publico), zonaId, zonaId, publico, publico, publico)
    .first<Alcance>();
  return {
    personas: Number(f?.personas ?? 0),
    conTelefono: Number(f?.conTelefono ?? 0),
    telefonos: Number(f?.telefonos ?? 0),
  };
}

export type Destinatario = {
  usuarioId: string;
  idioma: string;
  /** El idioma que eligió ese teléfono; manda sobre el de la cuenta, como en los demás avisos. */
  idiomaAparato: string | null;
  ciudad: string;
  token: string;
};

export async function destinatariosDe(
  db: D1Database,
  publico: Publico,
  zonaId: string,
): Promise<Destinatario[]> {
  const { results } = await db
    .prepare(
      `WITH gente AS (
         SELECT u.id, u.idioma, ${ZONA_DE} AS zona_id, ${VEHICULO_DE} AS vehiculo
           FROM usuarios u
           LEFT JOIN repartidores r ON r.usuario_id = u.id
           LEFT JOIN repartidor_datos rd ON rd.usuario_id = u.id
          WHERE u.activo = 1 AND u.rol = ?
       )
       SELECT gente.id AS usuarioId, gente.idioma, d.idioma AS idiomaAparato,
              COALESCE(z.nombre, '') AS ciudad, d.token
         FROM gente
         JOIN dispositivos d ON d.usuario_id = gente.id AND d.activo = 1
           AND (d.app IS NULL OR d.app = ?)
         LEFT JOIN zonas z ON z.id = gente.zona_id
        WHERE (? = '' OR gente.zona_id = ?)
          AND ${filtroPublico()}
        ORDER BY gente.id, d.token`,
    )
    .bind(rolDe(publico), appDe(publico), zonaId, zonaId, publico, publico, publico)
    .all<Destinatario>();
  return results;
}

export type ResultadoCampana = Alcance & {
  enviados: number;
  fallos: number;
  /** C-RECIBOS-AVISOS: un ticket por aviso que Expo tomó, con su persona. */
  tickets: { usuarioId: string; token: string; id: string }[];
};

/**
 * Manda la plantilla a su público, en el idioma de cada persona y con SU ciudad en {ciudad}.
 * Va en lotes de 100 (el máximo de Expo por llamada). Un teléfono borrado se apaga.
 */
export async function enviarCampana(
  env: Env,
  db: D1Database,
  plantilla: Plantilla,
  publico: Publico,
  zonaId: string,
): Promise<ResultadoCampana> {
  const alcance = await alcanceDe(db, publico, zonaId);
  const gente = await destinatariosDe(db, publico, zonaId);
  let enviados = 0;
  let fallos = 0;
  const borrados = new Set<string>();
  const tickets: ResultadoCampana['tickets'] = [];
  const duenoDe = new Map(gente.map((d) => [d.token, d.usuarioId]));
  for (let i = 0; i < gente.length; i += 100) {
    const lote = gente.slice(i, i + 100);
    const r = await enviarALosTelefonos(
      env,
      lote.map((d) => {
        const idioma =
          d.idiomaAparato === 'en' || d.idiomaAparato === 'es' ? d.idiomaAparato : d.idioma;
        const t = textoDePlantilla(plantilla, idioma === 'en' ? 'en' : 'es', d.ciudad);
        return {
          to: d.token,
          title: t.titulo,
          body: t.cuerpo,
          data: { tipo: 'marketing' },
        };
      }),
    );
    enviados += r.ok;
    fallos += r.fallos;
    for (const token of r.noRegistrados) borrados.add(token);
    for (const t of r.tickets) tickets.push({ ...t, usuarioId: duenoDe.get(t.token) ?? '' });
  }
  if (borrados.size)
    await db.batch(
      [...borrados].map((token) =>
        db.prepare('UPDATE dispositivos SET activo = 0 WHERE token = ?').bind(token),
      ),
    );
  return {
    ...alcance,
    personas: new Set(gente.map((d) => d.usuarioId)).size,
    enviados,
    fallos,
    tickets,
  };
}
