import { nuevoId } from '../cripto';
import { baseDeLosCasos } from '../basesDelPais';
import { sinMarcas } from './marcasArchivo';
import type { Env } from '../env';
import { ErrorDatos } from '../validar';
import { cuentaSoloPersonas, soloPersonas } from './atencionPersonas';
import { normalizar } from './conocimiento';
import { esCasoDeDinero } from './dinero';
import { empresaFlexDe } from './flex';
import { limpiarDato } from './fallos';
import { estaMolesta, pideHumano } from './identidad';
import { confirmaResultado, falloBreve, pedirResultado } from './inteligencia';
import {
  canalesParaElModelo,
  fichaDeUsuario,
  leerAjustes,
  permitidoSql,
  personaPorId,
  REPITEN_OTRO_CANAL,
} from './memoria';
import { anotarErrorModelo, iaDisponible, preguntarAlModelo } from './modelo';
import { noPideNada } from './retomarCasos';

/**
 * C-CAMILA-PROBLEMAS (24 dic 2026, Richard: «que Camila descubra los problemas repetitivos y aprenda
 * de todas las soluciones que ya dimos por WhatsApp, correos y tickets») — todos los países, cada
 * uno por separado. Ficha: docs/investigaciones-rea/2026-12-24-camila-problemas-repetidos.md.
 *
 * 1. DESCUBRIR. Cada caso de Camila y cada ticket ya cerrado se mira UNA sola vez (su fila en
 *    camila_problema_casos es la marca). Se anota a qué problema pertenece, de qué país y de qué tipo
 *    de usuario. La lista dice cuántas cuentas distintas lo tuvieron, desde cuándo y si sigue creciendo.
 * 2. APRENDER. Si una persona del equipo contestó y la persona CONFIRMÓ que le funcionó, la solución
 *    se guarda escrita en general: nunca un nombre, un celular, una placa, una dirección, un monto ni
 *    nada de la cuenta de nadie. El silencio se cuenta aparte («presunto») y no enseña nada.
 * 3. USAR. Cuando tres cuentas distintas tuvieron el mismo problema, la solución queda como propuesta.
 *    El equipo la aprueba con un toque (como en C-CAMILA-APRENDE: Camila no usa nada sin aprobar) y
 *    desde ahí Camila la contesta sola, solo a personas de ESE país y de ESE tipo. Lo que el equipo
 *    corrige o apaga no se vuelve a escribir solo. Dos «sigue igual» la apagan.
 *
 * Lo que NUNCA se aprende: dinero, reembolsos, saldos, bonos, verificación de identidad, seguridad ni
 * nada legal. Esos problemas se cuentan (son los que más importan), pero siempre los atiende el equipo.
 * Gasto: solo el modelo de Camila, y solo con la mitad de su tope diario (la otra mitad es de las
 * conversaciones en vivo). Sin IA o con el tope gastado, la pasada espera: no se pierde ningún caso.
 * Todo se apaga con un interruptor (el análisis y el uso en vivo), sin publicar nada.
 */
export const UMBRAL_REPETIDO = 3;
export const UMBRAL_ROJO = 5;
export const LOTE_PROBLEMAS = 6;
export const FALLOS_PARA_APAGAR = 2;
/**
 * Por caso, contando las filas de los índices como las cuenta la base: el gasto de la llamada (2), su
 * marca (2), el problema con sus cuatro índices (5) y sus dos ajustes (3). Más el avance.
 */
export const ESCRITURAS_POR_CASO = 12;
export const PRESUPUESTO_PROBLEMAS = LOTE_PROBLEMAS * ESCRITURAS_POR_CASO + 2;
/** Un caso con el que el modelo falla dos pasadas seguidas se deja sin clasificar, con su aviso. */
const INTENTOS_POR_CASO = 2;
const HORAS_DE_ESPERA = 72;
const DIAS_ATRAS = 120;
const MINUTOS_ENTRE_PASADAS = 5;
/** La marca del mensaje con que Camila usó una solución aprobada (distinta de la de las guías). */
export const MARCA_SOLUCION = 'solucion:';

export type PapelProblema = 'cliente' | 'conductor' | 'comercio' | 'empresa' | 'visitante';
export const papelDeRol = (rol: string | null | undefined, empresa = false): PapelProblema =>
  empresa
    ? 'empresa'
    : rol === 'repartidor'
      ? 'conductor'
      : rol === 'restaurante'
        ? 'comercio'
        : rol === 'cliente'
          ? 'cliente'
          : 'visitante';

/** Lo que nunca se aprende ni se contesta solo: dinero, identidad, seguridad y legales. */
const RAICES_QUE_NO_SE_APRENDEN = [
  'pago',
  'pague',
  'pagar',
  'pagu',
  'cobr',
  'saldo',
  'plata',
  'dinero',
  'descont',
  'descuent',
  'bono',
  'regalo',
  'cupon',
  'comision',
  'reembols',
  'devolu',
  'devuelv',
  'reintegr',
  'retir',
  'recarg',
  'tarjeta',
  'factura',
  'transfer',
  'deposit',
  'zelle',
  'cedula',
  'identidad',
  'verif',
  'selfie',
  'pasaporte',
  'antecedente',
  'contrasena',
  'clave',
  'denuncia',
  'demanda',
  'legal',
  'abogad',
  'policia',
  'accidente',
  'robo',
  'robaron',
  'asalt',
  'acoso',
  'amenaz',
  'fraude',
  'estafa',
  'emergencia',
  'panico',
  'seguro',
  'poliza',
  'suspend',
  'bloque',
  'refund',
  'payment',
  'paid',
  'charge',
  'balance',
  'money',
  'bonus',
  'coupon',
  'payout',
  'withdraw',
  'card',
  'invoice',
  'identity',
  'password',
  'lawsuit',
  'lawyer',
  'police',
  'stolen',
  'harass',
  'threat',
  'fraud',
  'scam',
  'emergency',
  'insurance',
  'banned',
  // Entrar a la cuenta, códigos y documentos: identidad.
  'cuenta',
  'codigo',
  'pin',
  'sesion',
  'document',
  'licencia',
  'papeles',
  'aprob',
  'rechaz',
  'elimin',
  'borrar',
  'account',
  'login',
  'code',
  'license',
  'approv',
  'reject',
  'delete',
  // Lo que se gana, lo que se cobra y el efectivo: dinero.
  'ganancia',
  'tarifa',
  'precio',
  'monto',
  'billetera',
  'vuelto',
  'efectivo',
  'deuda',
  'multa',
  'propina',
  'earning',
  'fare',
  'price',
  'wallet',
  'cash',
  'tip',
  'debt',
  // Choques y heridos: seguridad.
  'choc',
  'choque',
  'herid',
  'lesion',
  'crash',
  'injur',
];
const tocaLoQueNoSeAprende = (texto: string) =>
  normalizar(texto)
    .split(' ')
    .some((palabra) => RAICES_QUE_NO_SE_APRENDEN.some((raiz) => palabra.startsWith(raiz)));
/** Motivos que dicen que el TEMA es de los que no se aprenden. */
const MOTIVO_SENSIBLE = /dinero|panico|segur|regalo|pago|reembolso/;
/** Motivos que solo dicen que de ESA conversación no se aprende (el tema puede ser cualquiera). */
const MOTIVO_SIN_LECCION = /molest|queja/;
/** Chino, japonés o coreano: el filtro de palabras no los lee, así que nunca se aprende de ahí. */
const OTRA_ESCRITURA = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/;
// C-CAMILA-FOTO-NO-ES-PAPEL: «(mandó un documento)» es una nota del sistema, no habla de un documento.
export const esSensible = (texto: string) =>
  OTRA_ESCRITURA.test(texto) || tocaLoQueNoSeAprende(sinMarcas(texto)) || esCasoDeDinero(texto);

/** Las palabras de un nombre que valen como señal (tres letras o más, sin las partículas). */
const piezasDeNombre = (nombres: (string | null | undefined)[]) => [
  ...new Set(
    nombres
      .flatMap((n) => normalizar(n ?? '').split(' '))
      .filter(
        (p) =>
          p.length >= 3 &&
          !/^(soporte|divoox|cliente|conductor|equipo|camila|driver|del|los|las|san|van|von|dos|the)$/.test(
            p,
          ),
      ),
  ),
];
const nombra = (texto: string, piezas: string[]) => {
  const n = ` ${normalizar(texto)} `;
  return piezas.some((p) => n.includes(` ${p} `));
};

/** Palabras con mayúscula que son de la app o del teléfono, no de una persona. */
const PROPIAS = new Set(
  'divoox driver merchant flex camila whatsapp google play app store apple android iphone ajustes notificaciones configuración settings notifications probar timbre test ring maps waze gps wifi bluetooth soporte support equipo team de del'.split(
    ' ',
  ),
);

const CON_MAYUSCULA = /^\p{Lu}\p{Ll}+$/u;
const FIN_DE_FRASE = /[.!?¿¡:«“"\n]\s*$/;
/**
 * Nombre y apellido de cualquiera: dos o más palabras seguidas con mayúscula (con «de» o «del» en
 * medio), salvo las de la app. La primera palabra de una frase lleva mayúscula sin ser un nombre.
 */
function sinNombresSeguidos(texto: string) {
  const trozos = texto.split(/(\s+)/);
  const esNombre = (i: number) => {
    const w = (trozos.at(i) ?? '').replace(/[.,;:!?»”"]+$/, '');
    const antes = trozos.slice(0, i).join('');
    return (
      CON_MAYUSCULA.test(w) &&
      !PROPIAS.has(w.toLowerCase()) &&
      antes.trim() !== '' &&
      !FIN_DE_FRASE.test(antes)
    );
  };
  const tapar = new Set<number>();
  for (let i = 0; i < trozos.length; i += 2) {
    if (!esNombre(i)) continue;
    // La siguiente palabra (saltando «de» o «del») también es un nombre: son de una persona.
    let k = i + 2;
    if (/^(de|del)$/.test(trozos.at(k) ?? '')) k += 2;
    const cierra = /[.,;:!?]$/.test(trozos.at(i) ?? '');
    if (!cierra && CON_MAYUSCULA.test((trozos.at(k) ?? '').replace(/[.,;:!?»”"]+$/, ''))) {
      if (!PROPIAS.has((trozos.at(k) ?? '').replace(/[.,;:!?»”"]+$/, '').toLowerCase())) {
        tapar.add(i);
        tapar.add(k);
      }
    }
  }
  return trozos.map((x, i) => (tapar.has(i) ? '[nombre]' : x)).join('');
}

/** Quita de un texto todo lo que señala a una persona, antes de que salga de la base. */
export function sinDatosPersonales(
  texto: string,
  max = 400,
  nombres: (string | null | undefined)[] = [],
) {
  const piezas = new Set(piezasDeNombre(nombres));
  // Palabra por palabra: la que es parte del nombre de la persona sale tapada.
  const t = texto
    .slice(0, 4000)
    .split(/([^\p{L}]+)/u)
    .map((trozo) => (piezas.has(normalizar(trozo)) ? '[nombre]' : trozo))
    .join('');
  return limpiarDato(
    sinNombresSeguidos(t)
      // Lo que viene después de «mi clave es», «código:», «password is».
      .replace(
        /\b(clave|contrase[ñn]a|password|passcode|pin|c[oó]digo|code)(\s+(?:es|is|era|was)\b|\s*[:=])\s*\S+/gi,
        '$1 [clave]',
      )
      // Direcciones: desde «calle», «avenida», «casa»… hasta el final de la frase.
      .replace(
        /\b(?:calle|avenida|av\.|carrera|cra\.|urbanizaci[oó]n|urb\.|sector|edificio|edif\.|residencias?|conjunto|casa|apartamento|apto\.?|piso|barrio|manzana|esquina|frente a|al lado de|street|avenue|ave\.|road|boulevard|blvd\.?|apt\.?|suite|building)\s[^.;!?\n]{0,90}/gi,
        '[dirección]',
      )
      // Montos con su moneda («$ 12», «12,50 USD», «Bs. 300»).
      .replace(
        /(?:(?:US)?\$|\bBs\.?S?|\bUSD|\bVES|\bCOP|\bPEN|\bS\/\.?)\s?\d[\d.,]*|\d[\d.,]*\s?(?:\$|USD\b|Bs\b\.?|bol[ií]vares|d[oó]lares|pesos|soles|dollars)/gi,
        '[monto]',
      )
      // Placas (letras y números pegados, con o sin guion).
      .replace(/\b(?=[A-Z0-9-]*\d)(?=[A-Z0-9-]*[A-Z])[A-Z0-9]{2,4}-?[A-Z0-9]{2,4}\b/gi, '[placa]')
      .replace(/\b\d{3,}\b/g, '[número]'),
    max,
  );
}

/** ¿Este texto general trae algo de alguien? (un dato tapado, una cifra, un contacto o un nombre). */
const traeDatos = (t: string, nombres: (string | null | undefined)[]) => {
  const sinGuias = t.replace(/https:\/\/divoox\.com(?:\/es)?\/docs\/[a-z0-9/-]+/gi, '');
  return (
    /[@$]|https?:|www\.|\d{3,}|\[(correo|número|placa|monto|enlace|id|clave|nombre|dirección)\]/i.test(
      sinGuias,
    ) ||
    sinDatosPersonales(sinGuias, 2000) !== limpiarDato(sinGuias, 2000) ||
    nombra(t, piezasDeNombre(nombres))
  );
};

/**
 * La solución ya escrita en general, lista para guardar, o '' si no se puede guardar: trae un dato
 * de alguien, toca un tema que no se aprende, o no dice nada.
 */
export function solucionLimpia(texto: unknown, nombres: (string | null | undefined)[] = []) {
  if (typeof texto !== 'string') return '';
  const t = texto.replace(/[ \t]+/g, ' ').trim();
  if (t.length < 25 || t.length > 900) return '';
  return traeDatos(t, nombres) || esSensible(t) ? '' : t;
}
/** Un título o una frase del problema: corto, sin datos de nadie. '' si no pasa. */
const rotulo = (v: unknown, max: number, nombres: (string | null | undefined)[]) => {
  if (typeof v !== 'string') return '';
  const t = v.replace(/\s+/g, ' ').trim().slice(0, max);
  return t.length < 4 || traeDatos(t, nombres) ? '' : t;
};

const slug = (t: unknown) =>
  typeof t === 'string'
    ? normalizar(t)
        .replace(/ñ/g, 'n')
        .split(' ')
        .filter((p) => p && !/\d/.test(p))
        .slice(0, 6)
        .join('-')
        .slice(0, 48)
    : '';
/** Frases de 1 a 4 palabras, normalizadas, separadas por coma (máximo doce). */
export const frasesLimpias = (v: unknown, nombres: (string | null | undefined)[] = []) => [
  ...new Set(
    (Array.isArray(v) ? v : typeof v === 'string' ? v.split(',') : [])
      .map((x) => (typeof x === 'string' && !traeDatos(x, nombres) ? normalizar(x) : ''))
      .filter((x) => x.length >= 4 && x.length <= 40 && x.split(' ').length <= 4),
  ),
];

/** Una casilla numérica de la cuenta: sirve para contar cuentas distintas sin guardar cuál es. */
export function casilla(id: string) {
  let h = 7;
  for (const c of id) h = (31 * h + c.charCodeAt(0)) % 1_000_003;
  return h + 1;
}

type Linea = { autor: 'persona' | 'equipo' | 'camila'; texto: string; canal: string };
export type Unidad = {
  fuente: 'caso' | 'ticket';
  id: string;
  cuenta: number;
  dia: string;
  pais: string;
  papel: PapelProblema;
  canal: string;
  motivo: string;
  lineas: Linea[];
  /** Volvió a escribir por lo mismo después del cierre: no quedó resuelto. */
  volvio: boolean;
  nombres: (string | null)[];
  /** ¿Su texto puede salir al proveedor de IA? */
  puedeSalir: boolean;
  /** La fecha con que se leyó de la cola (su cierre): con ella avanza el cursor. */
  corte: string;
};
export type Resuelto = '' | 'confirmado' | 'presunto';

const SENALES_DE_ARREGLO =
  /\b(ya (me |se |lo |la |les |nos )?(funciona|funciono|suena|sono|sirve|sirvio|pude|quedo|resolvi|resolvio|soluciono|salio|aparece|aparecio|carga|cargo|abre|abrio|entra|entro|llega|llego|anda|anduvo|deja|dejo|esta bien|esta listo)|listo|resuelto|solucionado|arreglado|me funciono|me sirvio|si funciono|si sirvio|ahora si|it works|it worked|working now|works now|fixed|solved|all good|that worked|sorted)\b/;
const SENALES_DE_QUE_NO =
  /\b(no|nada|nunca|tampoco|sigue|siguen|todavia|aun|pero|igual|otra vez|not|still|but|again|voy a|probare|pruebo|intentare|luego|despues|mas tarde|will try|ll try|let me try|later)\b/;
/**
 * En una conversación YA cerrada: ¿la persona dijo, con sus palabras, que quedó arreglado? Un mensaje
 * corto, sin pregunta, con una señal de arreglo («listo, ya me suena, gracias») y sin nada que la
 * niegue o la deje para después («ya probé pero sigue igual», «listo, voy a probar»).
 */
export function confirmaCierre(texto: string) {
  if (confirmaResultado(texto)) return true;
  if (texto.length > 140 || /[?¿]/.test(texto)) return false;
  const t = normalizar(texto);
  return SENALES_DE_ARREGLO.test(t) && !SENALES_DE_QUE_NO.test(t);
}

/**
 * ¿El equipo lo resolvió? Solo con hechos, nunca lo decide el modelo. «confirmado»: una persona del
 * equipo contestó y después la persona dijo que quedó arreglado. «presunto»: contestó el equipo y la
 * persona solo agradeció o no volvió a escribir. Un «sigue igual», otra pregunta o un caso nuevo por
 * lo mismo dicen que no.
 */
export function quedoResuelto(u: Pick<Unidad, 'lineas' | 'volvio'>): Resuelto {
  const ultima = u.lineas.map((l) => l.autor).lastIndexOf('equipo');
  if (ultima < 0 || u.volvio) return '';
  const despues = u.lineas.slice(ultima + 1).filter((l) => l.autor === 'persona');
  if (despues.some((l) => falloBreve(l.texto))) return '';
  if (!despues.every((l) => confirmaCierre(l.texto) || noPideNada(l.texto))) return '';
  return despues.some((l) => confirmaCierre(l.texto)) ? 'confirmado' : 'presunto';
}

const INSTRUCCIONES = `Lees conversaciones de soporte YA CERRADAS de Divoox, una app de viajes, reparto y envíos, para saber qué problemas se repiten. Respondes SOLO un objeto JSON con estas llaves:
- "es_problema": true si la persona tenía un problema o una duda real. false si solo saludó, es publicidad, un contestador automático o no pide nada.
- "tema": el problema de fondo en 2 a 5 palabras en español, minúsculas, unidas con guiones (ejemplo: "no-suena-la-oferta"). Si es el MISMO problema que uno del catálogo, usa exactamente ese nombre.
- "titulo_es" y "titulo_en": el problema en una frase corta y general, en español y en inglés, sin nombres de personas ni de lugares.
- "frases": de 3 a 6 frases de 2 a 4 palabras con las que la gente describe este problema, en el idioma de la conversación, sin nombres ni números.
- "solucion_es" y "solucion_en": SOLO si alguien del EQUIPO dio pasos que le sirven a cualquier persona con el mismo problema. Escríbelos en general, de tú, en 2 a 5 pasos cortos. PROHIBIDO poner nombres, teléfonos, correos, placas, direcciones, montos, fechas o cualquier dato de una cuenta. Si la respuesta dependía de revisar la cuenta de esa persona, o trata de dinero, pagos, saldo, bonos, identidad, seguridad o algo legal, deja las dos vacías ("").
No inventes pasos que el equipo no dijo.`;

export type Veredicto = {
  esProblema: boolean;
  tema: string;
  tituloEs: string;
  tituloEn: string;
  frases: string[];
  solucionEs: string;
  solucionEn: string;
};

/** Lo que dijo el modelo, ya revisado por el código. null = no se pudo leer. */
export function leerVeredicto(crudo: string, u: Pick<Unidad, 'nombres'>): Veredicto | null {
  let j: Record<string, unknown>;
  try {
    j = JSON.parse(crudo.slice(crudo.indexOf('{'), crudo.lastIndexOf('}') + 1)) as Record<
      string,
      unknown
    >;
  } catch {
    return null;
  }
  const tema = slug(j.tema);
  if (nombra(tema.replaceAll('-', ' '), piezasDeNombre(u.nombres))) return null;
  const legible = tema.replaceAll('-', ' ');
  const es = solucionLimpia(j.solucion_es, u.nombres);
  const en = solucionLimpia(j.solucion_en, u.nombres);
  const tituloEs = rotulo(j.titulo_es, 140, u.nombres) || legible;
  return {
    esProblema: j.es_problema !== false && tema.length >= 5,
    tema,
    tituloEs,
    tituloEn: rotulo(j.titulo_en, 140, u.nombres) || tituloEs,
    frases: frasesLimpias(j.frases, u.nombres).slice(0, 6),
    // La solución va en los dos idiomas o no va.
    solucionEs: es && en ? es : '',
    solucionEn: es && en ? en : '',
  };
}

type Catalogo = { tema: string; titulo: string; frases: string }[];
/** Los problemas más vistos (por su índice de veces): sesenta filas, no la tabla entera. */
async function catalogo(db: D1Database): Promise<Catalogo> {
  const { results } = await db
    .prepare(
      'SELECT tema, titulo_es titulo, frases FROM camila_problemas INDEXED BY camila_problemas_veces ORDER BY veces DESC LIMIT 60',
    )
    .all<{ tema: string; titulo: string; frases: string }>();
  const porTema = new Map<string, Catalogo[number]>();
  for (const r of results) {
    const ya = porTema.get(r.tema);
    if (ya) ya.frases += ',' + r.frases;
    else porTema.set(r.tema, { ...r });
  }
  return [...porTema.values()];
}

const NEGACION = /^(no|nunca|tampoco|ni|not|never|don t|doesn t|didn t|can t|won t|isn t|cannot)$/;
/**
 * Cuánto encaja un texto con las frases de un problema (las de varias palabras pesan más). Una frase
 * que no niega («suena la oferta») no cuenta si la persona la dice negada («no me suena la oferta»),
 * ni al revés: «ya me suena» y «no me suena» son casos distintos.
 */
export function puntos(texto: string, frases: string) {
  const palabras = normalizar(texto)
    .replace(/\b(don|doesn|didn|can|won|isn) t\b/g, 'no')
    .split(' ');
  const t = ` ${palabras.join(' ')} `;
  let n = 0;
  for (const cruda of new Set(frases.split(',').filter(Boolean))) {
    const f = cruda.replace(/\b(don|doesn|didn|can|won|isn) t\b/g, 'no');
    const donde = t.indexOf(` ${f} `);
    if (donde < 0) continue;
    const antes = t.slice(0, donde).trim().split(' ').slice(-2);
    const niega = f.split(' ').some((p) => NEGACION.test(p));
    if (!niega && antes.some((p) => NEGACION.test(p))) continue;
    // Una frase de tres palabras o más ya dice cuál es el problema; una de dos necesita compañía.
    n += Math.min(f.split(' ').length, 3);
  }
  return n;
}

/** Sin proveedor: el problema del catálogo cuyas frases aparecen en lo que escribió la persona. */
export function temaPorFrases(texto: string, cat: Catalogo) {
  const mejores = cat
    .map((c) => ({ tema: c.tema, titulo: c.titulo, n: puntos(texto, c.frases) }))
    .filter((c) => c.n >= 3)
    .sort((a, b) => b.n - a.n);
  return mejores[0] && mejores[0].n > (mejores[1]?.n ?? 0) ? mejores[0] : null;
}

const HUMANA = "(m.herramienta IS NULL OR m.herramienta LIKE 'gerencia:%')";
type Cursor = { fecha: string; id: string };
type Avance = {
  apagado: boolean;
  caso: Cursor;
  ticket: Cursor;
  ultima: string;
  analizados: number;
  problemas: number;
  esperando: '' | 'sin_ia' | 'tope' | 'modelo';
  /** El caso con el que el modelo falló la pasada anterior (se reintenta una vez). */
  tropiezo?: { fuente: 'caso' | 'ticket'; id: string; n: number } | null;
  /** Cuántos quedaron sin clasificar porque el modelo no pudo con ellos. */
  sinClasificar?: number;
};
const avanceNuevo = (): Avance => ({
  apagado: false,
  caso: { fecha: '', id: '' },
  ticket: { fecha: '', id: '' },
  ultima: '',
  analizados: 0,
  problemas: 0,
  esperando: '',
});
export async function leerAvance(db: D1Database): Promise<Avance> {
  const v = await db
    .prepare("SELECT valor FROM config WHERE clave = 'camila_problemas'")
    .first<string>('valor');
  try {
    return v ? { ...avanceNuevo(), ...(JSON.parse(v) as Partial<Avance>) } : avanceNuevo();
  } catch (e) {
    console.error('camila: avance de problemas ilegible, empieza de nuevo', e);
    return avanceNuevo();
  }
}
const guardarAvance = (db: D1Database, a: Avance) =>
  db
    .prepare(
      `INSERT INTO config (clave, valor) VALUES ('camila_problemas', ?)
       ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor, actualizado_en = datetime('now')`,
    )
    .bind(JSON.stringify(a))
    .run();

/** El interruptor «Aprendizaje de soluciones»: apagado, ni se analiza ni Camila usa lo aprendido. */
export async function encenderProblemas(db: D1Database, encendido: boolean) {
  const a = await leerAvance(db);
  await guardarAvance(db, { ...a, apagado: !encendido });
}

async function casosCerrados(db: D1Database, desde: Cursor, max: number): Promise<Unidad[]> {
  if (max <= 0) return [];
  const { results } = await db
    .prepare(
      `SELECT c.id, c.persona_id, c.motivo, c.creado_en, c.cerrado_en,
              EXISTS(SELECT 1 FROM camila_casos o WHERE o.persona_id = c.persona_id AND o.id <> c.id
                 AND o.creado_en > c.cerrado_en
                 AND o.creado_en <= datetime(c.cerrado_en, '+${HORAS_DE_ESPERA} hours')) volvio
         FROM camila_casos c INDEXED BY camila_casos_cerrados
        WHERE c.estado = 'cerrado' AND (c.cerrado_en, c.id) > (?, ?)
          AND c.cerrado_en > datetime('now', '-${DIAS_ATRAS} days')
          AND c.cerrado_en <= datetime('now', '-${HORAS_DE_ESPERA} hours')
        ORDER BY c.cerrado_en, c.id LIMIT ?`,
    )
    .bind(desde.fecha, desde.id, max)
    .all<{
      id: string;
      persona_id: string;
      motivo: string;
      creado_en: string;
      cerrado_en: string;
      volvio: number;
    }>();
  const unidades: Unidad[] = [];
  for (const c of results) {
    const p = await personaPorId(db, c.persona_id);
    // C-CAMILA-SOPORTE-SIN-PERMISO: ningún «no» guardado la saca del análisis; solo queda fuera quien pidió que
    // la atiendan personas. Lo escrito dentro de una app sin su permiso lo quita `canalesParaElModelo`.
    const fuera = !p || soloPersonas(p);
    const { results: ms } =
      p && !fuera
        ? await db
            .prepare(
              `SELECT m.canal, CASE WHEN m.autor = 'equipo' AND NOT ${HUMANA} THEN 'camila' ELSE m.autor END autor,
                      substr(m.texto, 1, 700) texto
                 FROM camila_mensajes m
                WHERE m.persona_id = ?1 AND m.creado_en >= datetime(?2, '-2 hours')
                  AND m.creado_en <= datetime(?3, '+1 hour')
                  AND ${permitidoSql('m', '(SELECT value FROM json_each(?4))')}
                  AND COALESCE(m.herramienta, '') NOT IN ('sin_respuesta', ${REPITEN_OTRO_CANAL})
                ORDER BY m.creado_en DESC, m.rowid DESC LIMIT 40`,
            )
            .bind(p.id, c.creado_en, c.cerrado_en, JSON.stringify(canalesParaElModelo(p)))
            .all<Linea>()
        : { results: [] as Linea[] };
    ms.reverse();
    const cuenta = p?.usuario_id
      ? await db
          .prepare('SELECT rol, nombre FROM usuarios WHERE id = ?')
          .bind(p.usuario_id)
          .first<{ rol: string; nombre: string }>()
      : null;
    const rol = cuenta?.rol ?? null;
    const empresa = p ? await empresaFlexDe(db, p) : null;
    const porCanal = new Map<string, number>();
    for (const m of ms)
      if (m.autor === 'persona') porCanal.set(m.canal, (porCanal.get(m.canal) ?? 0) + 1);
    unidades.push({
      fuente: 'caso',
      id: c.id,
      cuenta: casilla(p?.usuario_id ?? c.persona_id),
      dia: c.creado_en.slice(0, 10),
      pais: (p?.pais ?? '').toUpperCase().slice(0, 2),
      papel: papelDeRol(rol, Boolean(empresa)),
      canal: [...porCanal].sort((a, b) => b[1] - a[1])[0]?.[0] ?? p?.canal_ultimo ?? '',
      motivo: c.motivo ?? '',
      lineas: ms,
      volvio: Boolean(c.volvio),
      nombres: [p?.nombre ?? null, cuenta?.nombre ?? null, empresa],
      puedeSalir: !fuera,
      corte: c.cerrado_en,
    });
  }
  return unidades;
}

async function ticketsCerrados(db: D1Database, desde: Cursor, max: number): Promise<Unidad[]> {
  if (max <= 0) return [];
  const { results } = await db
    .prepare(
      `SELECT t.id, t.tipo, t.pais, t.usuario_id, t.nombre, t.correo, t.asunto, t.creado_en, t.actualizado_en,
              t.datos_json, u.rol, u.nombre nombre_cuenta, u.lugar_pais,
              EXISTS(SELECT 1 FROM empresa_miembros em WHERE em.usuario_id = t.usuario_id AND em.estado = 'activo') empresa,
              EXISTS(SELECT 1 FROM tickets o INDEXED BY tickets_usuario_creado
                      WHERE o.usuario_id = t.usuario_id AND o.id <> t.id AND o.tipo = t.tipo
                        AND o.creado_en > t.actualizado_en
                        AND o.creado_en <= datetime(t.actualizado_en, '+${HORAS_DE_ESPERA} hours')) volvio
         FROM tickets t INDEXED BY tickets_estado LEFT JOIN usuarios u ON u.id = t.usuario_id
        WHERE t.estado = 'cerrado' AND (t.actualizado_en, t.id) > (?, ?)
          AND t.actualizado_en > datetime('now', '-${DIAS_ATRAS} days')
          AND t.actualizado_en <= datetime('now', '-${HORAS_DE_ESPERA} hours')
          AND t.tipo IN ('soporte', 'queja')
        ORDER BY t.actualizado_en, t.id LIMIT ?`,
    )
    .bind(desde.fecha, desde.id, max)
    .all<{
      id: string;
      tipo: string;
      pais: string | null;
      usuario_id: string | null;
      nombre: string | null;
      correo: string | null;
      asunto: string | null;
      creado_en: string;
      actualizado_en: string;
      datos_json: string | null;
      rol: string | null;
      nombre_cuenta: string | null;
      lugar_pais: string | null;
      empresa: number;
      volvio: number;
    }>();
  const unidades: Unidad[] = [];
  for (const t of results) {
    const p = t.usuario_id ? await fichaDeUsuario(db, t.usuario_id) : null;
    const fuera = soloPersonas(p) || (await cuentaSoloPersonas(db, t.usuario_id, t.correo));
    let deCamila: string[] = [];
    let desdeLaWeb = false;
    try {
      const datos = JSON.parse(t.datos_json || '{}') as {
        camila?: Record<string, unknown>;
        desde?: string;
      };
      desdeLaWeb = datos.desde === 'web';
      const k = datos.camila;
      deCamila = [k?.mensajeId, k?.anterior].filter((x): x is string => typeof x === 'string');
    } catch {
      deCamila = [];
    }
    const { results: ms } = fuera
      ? { results: [] as { id: string; autor: string; texto: string }[] }
      : await db
          .prepare(
            'SELECT id, autor, substr(texto, 1, 700) texto FROM ticket_mensajes WHERE ticket_id = ? ORDER BY creado_en DESC, rowid DESC LIMIT 40',
          )
          .bind(t.id)
          .all<{ id: string; autor: string; texto: string }>();
    ms.reverse();
    const lineas: Linea[] = ms.map((m) => ({
      canal: 'ticket',
      autor: m.autor === 'persona' ? 'persona' : deCamila.includes(m.id) ? 'camila' : 'equipo',
      texto: m.texto,
    }));
    if (t.asunto && !fuera) lineas.unshift({ canal: 'ticket', autor: 'persona', texto: t.asunto });
    unidades.push({
      fuente: 'ticket',
      id: t.id,
      cuenta: casilla(t.usuario_id ?? t.correo ?? t.id),
      dia: t.creado_en.slice(0, 10),
      // Los formularios de la app y de la web no traen país: vale el de la cuenta.
      pais: (t.pais || p?.pais || t.lugar_pais || '').toUpperCase().slice(0, 2),
      papel: papelDeRol(t.rol, Boolean(t.empresa)),
      canal: 'ticket',
      motivo: t.tipo === 'queja' ? 'queja' : '',
      lineas,
      volvio: Boolean(t.volvio),
      nombres: [t.nombre, t.nombre_cuenta],
      // Lo escrito DENTRO de una app sale solo con el permiso de la app. De un caso abierto en la web se sabe
      // por dónde entró su primer mensaje; los siguientes pudieron escribirse en la app: con más de uno, no.
      puedeSalir:
        !fuera &&
        Boolean(t.usuario_id) &&
        (Number(p?.permiso_app ?? -1) === 1 ||
          (desdeLaWeb && ms.filter((m) => m.autor === 'persona').length <= 1)),
      corte: t.actualizado_en,
    });
  }
  return unidades;
}

const hablaDe = (u: Unidad) =>
  u.lineas
    .filter((l) => l.autor === 'persona')
    .map((l) => sinMarcas(l.texto))
    .filter(Boolean)
    .join(' \n ');

/** Lo que sale al proveedor: sin nombres, contactos, placas, montos ni números. */
export const guionParaElModelo = (u: Pick<Unidad, 'lineas' | 'nombres'>) =>
  (u.lineas.length > 16 ? [...u.lineas.slice(0, 6), ...u.lineas.slice(-10)] : u.lineas)
    .map((l) => `${l.autor.toUpperCase()}: ${sinDatosPersonales(l.texto, 400, u.nombres)}`)
    .join('\n');

async function conModelo(env: Env, db: D1Database, tope: number, u: Unidad, cat: Catalogo) {
  const r = await preguntarAlModelo(env, db, tope, {
    nivel: 'normal',
    sistema: INSTRUCCIONES,
    turnos: [
      {
        role: 'user',
        parts: [
          {
            text: `CATÁLOGO DE PROBLEMAS YA CONOCIDOS:\n${
              cat.map((c) => `${c.tema}: ${c.titulo}`).join('\n') || '(vacío)'
            }\n\nCONVERSACIÓN (${u.papel}, canal ${u.canal || 'chat'}):\n${guionParaElModelo(u)}`,
          },
        ],
      },
    ],
    herramientas: [],
    json: {},
  });
  if (!r) return 'tope' as const;
  return leerVeredicto(r.partes.map((x) => ('text' in x ? x.text : '')).join(''), u);
}

/**
 * Guarda lo que se supo de un caso, todo en un solo lote: la marca va primero y, si ese caso ya estaba
 * marcado, el lote entero se deshace. Así nunca se cuenta dos veces.
 */
async function anotar(
  db: D1Database,
  u: Unidad,
  v: Veredicto | null,
  /** El TEMA es de los que no se aprenden. */
  sensible: boolean,
  /** De ESTA conversación no se aprende (enojo, queja, pidió una persona, otra escritura). */
  sinLeccion = false,
) {
  const resuelto = quedoResuelto(u);
  const marca = (problema: string | null) =>
    db
      .prepare(
        'INSERT INTO camila_problema_casos (fuente, origen_id, problema_id, cuenta, resuelto, dia) VALUES (?, ?, ?, ?, ?, ?)',
      )
      .bind(u.fuente, u.id, problema, u.cuenta, resuelto, u.dia);
  if (!v?.esProblema) {
    await marca(null).run();
    return null;
  }
  // Un país sin anotar es un grupo aparte («sin país»): nunca se mezcla con uno conocido.
  const ya = await db
    .prepare('SELECT id, frases FROM camila_problemas WHERE tema = ? AND pais = ? AND papel = ?')
    .bind(v.tema, u.pais, u.papel)
    .first<{ id: string; frases: string }>();
  const id = ya?.id ?? nuevoId();
  // Las frases se suman sin repetirse (hasta veinticuatro).
  const frases = [...new Set([...(ya?.frases ?? '').split(','), ...v.frases])]
    .filter(Boolean)
    .slice(0, 24)
    .join(',')
    .slice(0, 500);
  const aprende = !sensible && !sinLeccion && resuelto === 'confirmado' && Boolean(v.solucionEs);
  const fuente = aprende ? `${u.canal || 'chat'} · ${u.dia}` : '';
  await db.batch([
    marca(id),
    db
      .prepare(
        `INSERT INTO camila_problemas (id, tema, pais, papel, titulo_es, titulo_en, frases, sensible, veces,
             confirmados, presuntos, primera_vez, ultima_vez, respuesta_es, respuesta_en, fuente)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, 1, ?9, ?10, ?11, ?11, ?12, ?13, ?14)
           ON CONFLICT(tema, pais, papel) DO UPDATE SET
             veces = veces + 1,
             confirmados = confirmados + excluded.confirmados,
             presuntos = presuntos + excluded.presuntos,
             -- Lo que el equipo ya decidió no lo cambia una conversación más.
             sensible = CASE WHEN estado IN ('aprobada', 'apagada') THEN sensible ELSE MAX(sensible, excluded.sensible) END,
             primera_vez = MIN(primera_vez, excluded.primera_vez),
             ultima_vez = MAX(ultima_vez, excluded.ultima_vez),
             frases = CASE WHEN estado IN ('aprobada', 'apagada') OR excluded.frases = '' THEN frases ELSE excluded.frases END,
             respuesta_es = CASE WHEN estado IN ('sin', 'propuesta') AND excluded.respuesta_es <> '' THEN excluded.respuesta_es ELSE respuesta_es END,
             respuesta_en = CASE WHEN estado IN ('sin', 'propuesta') AND excluded.respuesta_es <> '' THEN excluded.respuesta_en ELSE respuesta_en END,
             fuente = CASE WHEN estado IN ('sin', 'propuesta') AND excluded.respuesta_es <> '' THEN excluded.fuente ELSE fuente END`,
      )
      .bind(
        id,
        v.tema,
        u.pais,
        u.papel,
        v.tituloEs,
        v.tituloEn,
        frases,
        sensible ? 1 : 0,
        resuelto === 'confirmado' ? 1 : 0,
        resuelto === 'presunto' ? 1 : 0,
        u.dia,
        aprende ? v.solucionEs : '',
        aprende ? v.solucionEn : '',
        fuente,
      ),
    // Cuentas distintas (un caso y su ticket, o tres casos de una persona, son UNA cuenta).
    db
      .prepare(
        'UPDATE camila_problemas SET cuentas = (SELECT COUNT(DISTINCT cuenta) FROM camila_problema_casos WHERE problema_id = ?1) WHERE id = ?1',
      )
      .bind(id),
    // A la tercera cuenta, la solución confirmada pasa a la bandeja. Lo que el equipo ya aprobó,
    // corrigió o apagó no se toca.
    db
      .prepare(
        `UPDATE camila_problemas SET estado = 'propuesta'
          WHERE id = ? AND estado = 'sin' AND sensible = 0 AND respuesta_es <> '' AND cuentas >= ${UMBRAL_REPETIDO}`,
      )
      .bind(id),
    // Si resultó ser un tema que no se aprende, la propuesta que hubiera se retira.
    db
      .prepare(
        "UPDATE camila_problemas SET estado = 'sin', respuesta_es = '', respuesta_en = '', fuente = '' WHERE id = ? AND sensible = 1 AND estado = 'propuesta'",
      )
      .bind(id),
  ]);
  return id;
}

export type ResultadoPasada = {
  mirados: number;
  problemas: number;
  esperando: Avance['esperando'];
  apagado?: boolean;
};

/**
 * Una pasada: mira hasta `lote` casos y tickets cerrados, del más viejo al más nuevo. Si no hay IA o
 * se gastó su parte del tope, se detiene SIN avanzar: ese caso se mira en la pasada siguiente. Un
 * fallo del modelo con un caso se anota, ese caso queda sin clasificar y la cola sigue.
 */
export async function analizarProblemas(
  env: Env,
  db: D1Database,
  lote = LOTE_PROBLEMAS,
): Promise<ResultadoPasada> {
  const avance = await leerAvance(db);
  if (avance.apagado) return { mirados: 0, problemas: 0, esperando: '', apagado: true };
  const ajustes = await leerAjustes(db);
  // La mitad del tope del día es de las conversaciones en vivo: el análisis nunca se la come.
  const tope = Math.floor(ajustes.topeDiarioCentavos / 2);
  const ia = await iaDisponible(env, db, tope, ajustes.ia);
  const cat = await catalogo(db);
  const casos = await casosCerrados(db, avance.caso, Math.ceil(lote / 2));
  const tickets = await ticketsCerrados(db, avance.ticket, lote - casos.length);
  const r: ResultadoPasada = { mirados: 0, problemas: 0, esperando: '' };
  for (const u of [...casos, ...tickets]) {
    const avanza = () => {
      avance[u.fuente] = { fecha: u.corte, id: u.id };
    };
    // Antes de gastar nada: un caso ya mirado (su fecha cambió, o se perdió el avance) no se vuelve a pagar.
    const yaMirado = await db
      .prepare('SELECT 1 FROM camila_problema_casos WHERE fuente = ? AND origen_id = ?')
      .bind(u.fuente, u.id)
      .first();
    if (yaMirado) {
      avanza();
      continue;
    }
    const texto = hablaDe(u);
    const sinLeccion =
      OTRA_ESCRITURA.test(texto) ||
      MOTIVO_SIN_LECCION.test(u.motivo) ||
      estaMolesta(texto) ||
      pideHumano(texto);
    const sensible = esSensible(texto) || MOTIVO_SENSIBLE.test(u.motivo);
    let v: Veredicto | null = null;
    if (texto.trim().length >= 8 && !u.lineas.every((l) => noPideNada(l.texto))) {
      if (u.puedeSalir) {
        if (!ia.ok) {
          r.esperando = ia.motivo;
          break;
        }
        const dicho = await conModelo(env, db, tope, u, cat).catch(async (e: unknown) => {
          console.error('camila: el modelo falló al clasificar un caso cerrado', e);
          await anotarErrorModelo(db, e).catch(() => undefined);
          return null;
        });
        if (dicho === 'tope') {
          r.esperando = 'tope';
          break;
        }
        if (!dicho) {
          // Falló o contestó algo ilegible: se reintenta en la pasada siguiente. A la segunda, ese
          // caso se deja sin clasificar con su aviso y la cola sigue.
          const mismo = avance.tropiezo?.fuente === u.fuente && avance.tropiezo.id === u.id;
          const n = (mismo ? (avance.tropiezo?.n ?? 0) : 0) + 1;
          if (n < INTENTOS_POR_CASO) {
            avance.tropiezo = { fuente: u.fuente, id: u.id, n };
            r.esperando = 'modelo';
            break;
          }
          console.error(
            `camila: un ${u.fuente} cerrado quedó sin clasificar tras ${n} intentos del modelo`,
          );
          avance.sinClasificar = (avance.sinClasificar ?? 0) + 1;
        }
        avance.tropiezo = null;
        v = dicho;
      } else {
        // Sin permiso para salir: solo se cuenta si encaja con un problema ya conocido, por sus frases.
        const t = temaPorFrases(texto, cat);
        if (t)
          v = {
            esProblema: true,
            tema: t.tema,
            tituloEs: t.titulo,
            tituloEn: t.titulo,
            frases: [],
            solucionEs: '',
            solucionEn: '',
          };
      }
    }
    // Si otra pasada lo marcó mientras esta le preguntaba al modelo, el lote entero se deshace
    // (la marca va primero): no se cuenta dos veces. Cualquier otro fallo sí se deja ver.
    const id = await anotar(db, u, v, sensible, sinLeccion).catch(async (e: unknown) => {
      const marcado = await db
        .prepare('SELECT 1 FROM camila_problema_casos WHERE fuente = ? AND origen_id = ?')
        .bind(u.fuente, u.id)
        .first();
      if (!marcado) throw e;
      return undefined;
    });
    if (id === undefined) {
      avanza();
      continue;
    }
    r.mirados++;
    if (id) {
      r.problemas++;
      if (v && !cat.some((c) => c.tema === v.tema))
        cat.push({ tema: v.tema, titulo: v.tituloEs, frases: v.frases.join(',') });
    }
    avanza();
  }
  // El interruptor pudo cambiar mientras corría la pasada: se respeta lo que diga ahora.
  const ahora = await leerAvance(db);
  await guardarAvance(db, {
    ...avance,
    apagado: ahora.apagado,
    ultima: new Date().toISOString(),
    analizados: avance.analizados + r.mirados,
    problemas: avance.problemas + r.problemas,
    esperando: r.esperando,
  });
  return r;
}

/** El reloj: una pasada cada MINUTOS_ENTRE_PASADAS, al final de la vuelta y sin quitarle turno a nadie. */
export const TAREA_CAMILA_PROBLEMAS = {
  nombre: 'camila_problemas',
  critica: false,
  fondo: true,
  turnoPropio: true,
  escriturasEsperadas: PRESUPUESTO_PROBLEMAS,
  correr: async (env: Env, db: D1Database) => {
    const a = await leerAvance(db);
    if (a.apagado) return 0;
    if (a.ultima && Date.now() - Date.parse(a.ultima) < MINUTOS_ENTRE_PASADAS * 60_000) return 0;
    return (await analizarProblemas(env, db)).mirados;
  },
};

// ───────────────────────── La bandeja del equipo ─────────────────────────

export type ProblemaDeBandeja = {
  id: string;
  tema: string;
  pais: string;
  papel: PapelProblema;
  tituloEs: string;
  tituloEn: string;
  frases: string;
  veces: number;
  cuentas: number;
  confirmados: number;
  presuntos: number;
  primeraVez: string;
  ultimaVez: string;
  semana: number;
  semanaAnterior: number;
  tendencia: 'sube' | 'igual' | 'baja';
  sensible: boolean;
  /** sin = nadie la ha dado; propuesta = espera el toque del equipo; aprobada; apagada. */
  estado: 'sin' | 'propuesta' | 'aprobada' | 'apagada';
  rojo: boolean;
  respuestaEs: string;
  respuestaEn: string;
  fuente: string;
  usos: number;
  fallos: number;
  apagadaPorFallos: boolean;
};

export async function bandejaDeProblemas(db: D1Database) {
  const { results } = await db
    .prepare(
      `SELECT p.*,
              (SELECT COUNT(*) FROM camila_problema_casos x WHERE x.problema_id = p.id AND x.dia > date('now', '-7 days')) semana,
              (SELECT COUNT(*) FROM camila_problema_casos x WHERE x.problema_id = p.id AND x.dia > date('now', '-14 days') AND x.dia <= date('now', '-7 days')) anterior
         FROM camila_problemas p INDEXED BY camila_problemas_veces
        WHERE p.veces >= ${UMBRAL_REPETIDO} AND p.cuentas >= ${UMBRAL_REPETIDO}
        ORDER BY p.veces DESC LIMIT 200`,
    )
    .all<Record<string, string | number | null>>();
  const problemas: ProblemaDeBandeja[] = results.map((f) => {
    const cuentas = Number(f.cuentas);
    const semana = Number(f.semana);
    const anterior = Number(f.anterior);
    const estado = String(f.estado) as ProblemaDeBandeja['estado'];
    return {
      id: String(f.id),
      tema: String(f.tema),
      pais: String(f.pais ?? ''),
      papel: String(f.papel) as PapelProblema,
      tituloEs: String(f.titulo_es),
      tituloEn: String(f.titulo_en),
      frases: String(f.frases ?? ''),
      veces: Number(f.veces),
      cuentas,
      confirmados: Number(f.confirmados),
      presuntos: Number(f.presuntos),
      primeraVez: String(f.primera_vez),
      ultimaVez: String(f.ultima_vez),
      semana,
      semanaAnterior: anterior,
      tendencia: semana > anterior ? 'sube' : semana < anterior ? 'baja' : 'igual',
      sensible: Number(f.sensible) === 1,
      estado,
      // Se repite mucho y Camila no tiene con qué contestarlo: es un fallo del producto.
      rojo: cuentas >= UMBRAL_ROJO && (estado === 'sin' || estado === 'apagada'),
      respuestaEs: String(f.respuesta_es ?? ''),
      respuestaEn: String(f.respuesta_en ?? ''),
      fuente: String(f.fuente ?? ''),
      usos: Number(f.usos ?? 0),
      fallos: Number(f.fallos ?? 0),
      apagadaPorFallos: estado === 'apagada' && f.decidido_por === 'camila:fallos',
    };
  });
  problemas.sort((a, b) => Number(b.rojo) - Number(a.rojo) || b.cuentas - a.cuentas);
  const a = await leerAvance(db);
  return {
    problemas,
    resumen: {
      encendido: !a.apagado,
      analizados: a.analizados,
      conProblema: a.problemas,
      ultima: a.ultima,
      esperando: a.esperando,
      repetidos: problemas.length,
      enRojo: problemas.filter((p) => p.rojo).length,
      porAprobar: problemas.filter((p) => p.estado === 'propuesta').length,
      activas: problemas.filter((p) => p.estado === 'aprobada').length,
    },
  };
}

/**
 * El equipo aprueba (o corrige) la solución de un problema: desde ahí Camila la usa. Empieza de cero
 * su cuenta de fallos. Un problema de dinero, identidad, seguridad o legales no se puede aprobar.
 */
export async function aprobarSolucion(
  db: D1Database,
  id: string,
  d: {
    tituloEs: string;
    tituloEn: string;
    respuestaEs: string;
    respuestaEn: string;
    frases: string;
    autorId: string;
  },
) {
  const p = await db
    .prepare('SELECT sensible FROM camila_problemas WHERE id = ?')
    .bind(id)
    .first<{ sensible: number }>();
  if (!p) throw new ErrorDatos('No encontramos ese problema.', undefined, 404);
  const textos = [d.tituloEs, d.tituloEn, d.respuestaEs, d.respuestaEn, d.frases].join(' ');
  if (Number(p.sensible) === 1 || esSensible(textos))
    throw new ErrorDatos(
      'Esto toca dinero, identidad, seguridad o algo legal: siempre lo atiende una persona del equipo.',
      'respuestaEs',
      422,
    );
  if (
    [d.tituloEs, d.tituloEn, d.respuestaEs, d.respuestaEn, d.frases].some((x) => traeDatos(x, []))
  )
    throw new ErrorDatos(
      'Escríbela en general: sin nombres, celulares, correos, placas, direcciones, montos ni enlaces que no sean guías de Docs.',
      'respuestaEs',
      422,
    );
  if (!d.respuestaEs.trim() || !d.respuestaEn.trim())
    throw new ErrorDatos(
      'La respuesta va en español y en inglés antes de aprobarla.',
      'respuestaEs',
      422,
    );
  const frases = frasesLimpias(d.frases);
  if (frases.length < 2)
    throw new ErrorDatos(
      'Escribe al menos dos frases con las que la gente describe este problema, separadas por coma.',
      'frases',
      422,
    );
  await db
    .prepare(
      `UPDATE camila_problemas SET estado = 'aprobada', titulo_es = ?, titulo_en = ?, respuesta_es = ?, respuesta_en = ?,
          frases = ?, fallos = 0, decidido_por = ?, decidido_en = datetime('now') WHERE id = ?`,
    )
    .bind(
      d.tituloEs.trim(),
      d.tituloEn.trim(),
      d.respuestaEs.trim(),
      d.respuestaEn.trim(),
      frases.join(','),
      d.autorId,
      id,
    )
    .run();
}

/** El equipo apaga la solución: Camila deja de usarla y el análisis no la vuelve a encender. */
export async function apagarSolucion(db: D1Database, id: string, autorId: string) {
  const r = await db
    .prepare(
      "UPDATE camila_problemas SET estado = 'apagada', decidido_por = ?, decidido_en = datetime('now') WHERE id = ?",
    )
    .bind(autorId, id)
    .run();
  if (!r.meta.changes) throw new ErrorDatos('No encontramos ese problema.', undefined, 404);
}

// ───────────────────────── El uso en vivo ─────────────────────────

/**
 * La solución aprobada que encaja con lo que escribe la persona, o null. Solo de SU país (un país
 * sin anotar no recibe nada) y de SU tipo de usuario; nunca ante dinero, enojo o quien pide una
 * persona, ni en un idioma que el filtro no lee. Dos soluciones igual de cerca: no se adivina.
 */
export async function solucionAprendida(
  db: D1Database,
  texto: string,
  idioma: string,
  quien: { pais: string | null | undefined; papel: PapelProblema },
) {
  const pais = (quien.pais ?? '').toUpperCase().slice(0, 2);
  if (!pais || (idioma !== 'es' && idioma !== 'en')) return null;
  if (texto.length < 8 || texto.length > 400) return null;
  if (esSensible(texto) || estaMolesta(texto) || pideHumano(texto)) return null;
  // C-CASOS-DESDE-EL-ESTADO: lo que el equipo aprobó antes de mudar el estado quedó en la central.
  const central = await baseDeLosCasos(db);
  if ((await leerAvance(central)).apagado) return null;
  const sql = `SELECT id, respuesta_es, respuesta_en, frases FROM camila_problemas INDEXED BY camila_problemas_vivas
        WHERE estado = 'aprobada' AND papel = ? AND pais = ? AND sensible = 0 LIMIT 80`;
  type Viva = { id: string; respuesta_es: string; respuesta_en: string; frases: string };
  const vivas = await Promise.all(
    [...new Set([db, central])].map((b) => b.prepare(sql).bind(quien.papel, pais).all<Viva>()),
  );
  const mejores = vivas
    .flatMap((x) => x.results)
    .map((r) => ({ r, n: puntos(texto, r.frases) }))
    .filter((x) => x.n >= 3)
    .sort((a, b) => b.n - a.n);
  const mejor = mejores[0];
  if (!mejor || mejor.n === (mejores[1]?.n ?? 0)) return null;
  const en = idioma === 'en';
  const cuerpo = en ? mejor.r.respuesta_en : mejor.r.respuesta_es;
  if (!cuerpo) return null;
  return { id: mejor.r.id, marca: MARCA_SOLUCION + mejor.r.id, texto: pedirResultado(cuerpo, en) };
}

/** Camila usó una solución aprendida: se cuenta (para ver en la bandeja si sirve). */
export async function anotarUsoDeSolucion(db: D1Database, id: string) {
  const sql = 'UPDATE camila_problemas SET usos = usos + 1 WHERE id = ?';
  for (const b of new Set([db, await baseDeLosCasos(db)])) await b.prepare(sql).bind(id).run();
}

/**
 * La persona dijo «sigue igual» después de una solución aprendida: se cuenta el fallo y, al segundo,
 * la solución se apaga sola y vuelve a la bandeja para que el equipo la corrija.
 */
export async function anotarFalloDeSolucion(db: D1Database, marca: string | null | undefined) {
  if (!marca?.startsWith(MARCA_SOLUCION)) return false;
  // La solución vive en la central o en la base del estado que la aprendió.
  const central = await baseDeLosCasos(db);
  const enCentral = await central
    .prepare('SELECT 1 AS si FROM camila_problemas WHERE id = ?')
    .bind(marca.slice(MARCA_SOLUCION.length))
    .first();
  const r = await (enCentral ? central : db)
    .prepare(
      `UPDATE camila_problemas SET fallos = fallos + 1,
          estado = CASE WHEN fallos + 1 >= ${FALLOS_PARA_APAGAR} THEN 'apagada' ELSE estado END,
          decidido_por = CASE WHEN fallos + 1 >= ${FALLOS_PARA_APAGAR} THEN 'camila:fallos' ELSE decidido_por END,
          decidido_en = CASE WHEN fallos + 1 >= ${FALLOS_PARA_APAGAR} THEN datetime('now') ELSE decidido_en END
        WHERE id = ? AND estado = 'aprobada'`,
    )
    .bind(marca.slice(MARCA_SOLUCION.length))
    .run();
  return (r.meta.changes ?? 0) > 0;
}
