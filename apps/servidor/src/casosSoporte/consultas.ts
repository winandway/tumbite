import { centavosATexto } from '@tumbite/compartido';
import { baseDeLaCuenta, baseDeLaZona, todasLasBases } from '../basesDelPais';
import { zonaRealSql } from '../cuentaPais';
import { saldoLibro } from '../internacional/libro';
import { paisDeZona } from '../internacional/paises';
import { queTeFalta } from '../queTeFalta';
import { HORAS_RETIRO_PAGO_MOVIL } from '../retirosPagoMovil';
import { horaDe } from './hora';

/**
 * C-CASOS-SOPORTE-CONSULTAS (25 dic 2026, Richard) — todos los países. Lo que Camila consulta por
 * dentro para contestarle a una gerencia. Límites (cada uno con su prueba en rojo en
 * `consultas.test.ts`):
 * - SOLO LEE. Aquí no hay una sola escritura: no mueve dinero ni aprueba identidades.
 * - Solo personas de las ciudades de ese Gerente (o de la flota de ese Fleet Partner). De otra zona no
 *   devuelve nada, ni siquiera que la cuenta existe.
 * - Nunca una foto ni una cédula completa: dice el estado, deja ver solo el final del número y enlaza
 *   a la ficha del panel.
 */
export type Alcance = { zonas: string[]; socioId?: string | null };
export type Idioma = 'es' | 'en';
export const TEMAS_CONSULTA = [
  'identidad',
  'documentos',
  'saldo',
  'retiros',
  'viajes',
  'cuenta',
] as const;
export type TemaConsulta = (typeof TEMAS_CONSULTA)[number];

export type Afectado = {
  id: string;
  nombre: string;
  rol: 'repartidor' | 'cliente' | 'restaurante';
  tipo: 'conductor' | 'cliente' | 'comercio';
  zonaId: string;
  activo: boolean;
};

const final = (v: string | null | undefined, n: number) => {
  const d = String(v ?? '').replace(/\D/g, '');
  return d.length > n ? d.slice(-n) : '';
};
/** «termina en 123»: nunca el número entero. */
export const cedulaTapada = (v: string | null | undefined, i: Idioma) => {
  const f = final(v, 3);
  return f
    ? i === 'en'
      ? `ending in ${f}`
      : `termina en ${f}`
    : i === 'en'
      ? 'not on file'
      : 'sin registrar';
};
export const celularTapado = (v: string | null | undefined, i: Idioma) => {
  const f = final(v, 4);
  return f
    ? i === 'en'
      ? `ending in ${f}`
      : `termina en ${f}`
    : i === 'en'
      ? 'not on file'
      : 'sin registrar';
};

const ZONA_DE_CUENTA = `CASE u.rol WHEN 'repartidor' THEN ${zonaRealSql('r', 'u')}
   WHEN 'restaurante' THEN (SELECT t.zona_id FROM restaurantes t WHERE t.dueno_id = u.id LIMIT 1)
   ELSE u.zona_id END`;
const NOMBRE_DE_CUENTA = `CASE u.rol WHEN 'restaurante' THEN COALESCE((SELECT t.nombre FROM restaurantes t WHERE t.dueno_id = u.id LIMIT 1), u.nombre) ELSE u.nombre END`;
const TIPO: Record<string, Afectado['tipo']> = {
  repartidor: 'conductor',
  cliente: 'cliente',
  restaurante: 'comercio',
};

const lista = (zonas: string[]) => JSON.stringify(zonas.slice(0, 60));
const DENTRO = (a: Alcance) =>
  a.socioId
    ? 'EXISTS (SELECT 1 FROM flota_socio f WHERE f.usuario_id = u.id AND f.socio_id = ?2)'
    : `${ZONA_DE_CUENTA} IN (SELECT value FROM json_each(?2))`;
const llave = (a: Alcance) => (a.socioId ? a.socioId : lista(a.zonas));

/**
 * C-CASOS-DESDE-EL-ESTADO: las bases donde viven las cuentas que alcanza quien pregunta. Las de sus ciudades;
 * para una flota, todas: un conductor suyo puede ser de otro estado.
 */
async function basesDe(db: D1Database, a: Alcance) {
  if (a.socioId) return todasLasBases(db);
  const bases = new Set<D1Database>();
  for (const z of a.zonas.slice(0, 60)) bases.add(await baseDeLaZona(db, z));
  return [...bases];
}
/** La copia que queda en la base de la que se mudó una cuenta no es una cuenta. */
const DE_VERDAD = "u.clave_hash <> '!reflejo'";

type FilaAfectado = {
  id: string;
  nombre: string;
  rol: string;
  zona_id: string | null;
  activo: number;
};
const aAfectado = (f: FilaAfectado): Afectado => ({
  id: f.id,
  nombre: f.nombre,
  rol: f.rol as Afectado['rol'],
  tipo: TIPO[f.rol] ?? 'cliente',
  zonaId: f.zona_id ?? '',
  activo: Number(f.activo) === 1,
});

/** La cuenta, solo si es de las ciudades (o de la flota) de quien pregunta. Si no, null. */
export async function afectadoEnAlcance(db: D1Database, usuarioId: string, a: Alcance) {
  if (!a.socioId && !a.zonas.length) return null;
  for (const base of await basesDe(db, a)) {
    const f = await base
      .prepare(
        `SELECT u.id, ${NOMBRE_DE_CUENTA} AS nombre, u.rol, ${ZONA_DE_CUENTA} AS zona_id, u.activo
           FROM usuarios u LEFT JOIN repartidores r ON r.usuario_id = u.id
          WHERE u.id = ?1 AND u.rol IN ('repartidor', 'cliente', 'restaurante') AND ${DE_VERDAD}
            AND NOT (u.activo = 0 AND u.nombre = 'Cuenta borrada') AND ${DENTRO(a)}`,
      )
      .bind(usuarioId, llave(a))
      .first<FilaAfectado>();
    if (f) return aAfectado(f);
  }
  return null;
}

export const sinAcentosSql = (campo: string) =>
  [...'áéíóúüñ'].reduce(
    (s, c, i) => `replace(${s},'${c}','${'aeiouun'.charAt(i)}')`,
    `lower(${campo})`,
  );

/**
 * Busca a un afectado por nombre, celular (su final) o los últimos números de la cédula, solo dentro
 * del alcance de quien pregunta. Como mucho cinco.
 */
const sinTildes = (t: string) =>
  t
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * Los nombres que puede traer una pregunta, del más probable al menos: el texto entero si es corto
 * («Carlos Ruiz»), las palabras seguidas con mayúscula («¿Qué pasa con Ramiro Quintero?») y lo que va
 * después del último «de», «con» o «a» («retiro de jean castillo»). Sin números.
 */
export function nombresPosibles(texto: string): string[] {
  const salida: string[] = [];
  const sumar = (t: string) => {
    const n = sinTildes(t).replace(/\d/g, '').replace(/\s+/g, ' ').trim();
    if (n.length >= 3 && n.split(' ').length <= 4 && !salida.includes(n)) salida.push(n);
  };
  sumar(texto);
  // Las palabras seguidas que empiezan con mayúscula (de dos a cuatro).
  let seguidas: string[] = [];
  for (const palabra of [...texto.split(/\s+/), '']) {
    const limpia = palabra.replace(/[^\p{L}]/gu, '');
    if (/^\p{Lu}\p{L}+$/u.test(limpia) && seguidas.length < 4) seguidas.push(limpia);
    else {
      if (seguidas.length >= 2) sumar(seguidas.join(' '));
      seguidas = /^\p{Lu}\p{L}+$/u.test(limpia) ? [limpia] : [];
    }
  }
  const cola = /.*\s(?:de|con|a|of|with|for)\s+(.+)$/i.exec(
    texto.replace(/[¿?¡!.,;:]/g, ' ').trim(),
  )?.[1];
  if (cola) sumar(cola);
  for (const m of texto.matchAll(/(?<=\s)\p{Lu}\p{L}{3,}/gu)) sumar(m[0]);
  return salida.slice(0, 4);
}

export async function buscarAfectados(db: D1Database, texto: string, a: Alcance) {
  if (!a.socioId && !a.zonas.length) return [];
  const numero = sinTildes(texto).replace(/\D/g, '');
  const bases = await basesDe(db, a);
  const enUna = async (base: D1Database, nombre: string, final: string) => {
    const { results } = await base
      .prepare(
        `SELECT u.id, ${NOMBRE_DE_CUENTA} AS nombre, u.rol, ${ZONA_DE_CUENTA} AS zona_id, u.activo
         FROM usuarios u LEFT JOIN repartidores r ON r.usuario_id = u.id
        WHERE u.rol IN ('repartidor', 'cliente', 'restaurante') AND ${DE_VERDAD}
          AND NOT (u.activo = 0 AND u.nombre = 'Cuenta borrada') AND ${DENTRO(a)}
          AND (
            (?3 <> '' AND instr(${sinAcentosSql(NOMBRE_DE_CUENTA)}, ?3) > 0)
            OR (?4 <> '' AND substr(replace(replace(replace(coalesce(nullif(u.telefono_canonico, ''), u.telefono, ''), '-', ''), ' ', ''), '+', ''), -length(?4)) = ?4)
            OR (?4 <> '' AND EXISTS (SELECT 1 FROM datos_documento d WHERE d.usuario_id = u.id
                  AND substr(replace(replace(replace(d.numero, '-', ''), '.', ''), ' ', ''), -length(?4)) = ?4))
          )
        ORDER BY nombre LIMIT 6`,
      )
      .bind('', llave(a), nombre, final)
      .all<FilaAfectado>();
    return results;
  };
  const buscar = async (nombre: string, final: string) => {
    const filas: FilaAfectado[] = [];
    for (const base of bases) filas.push(...(await enUna(base, nombre, final)));
    return filas.slice(0, 5).map(aAfectado);
  };
  // Primero por los números (final del celular o de la cédula): es lo más exacto.
  if (numero.length >= 4) {
    const porNumero = await buscar('', numero);
    if (porNumero.length) return porNumero;
  }
  for (const nombre of nombresPosibles(texto)) {
    const hallados = await buscar(nombre, '');
    if (hallados.length) return hallados;
  }
  return [];
}

type Hechos = { titulo: string; lineas: string[] };
const dice = (i: Idioma) => (es: string, en: string) => (i === 'en' ? en : es);

const ESTADO_KYC: Record<string, [string, string]> = {
  sin_enviar: ['sin enviar', 'not submitted'],
  pendiente: ['en revisión', 'under review'],
  aprobado: ['aprobada', 'approved'],
  rechazado: ['rechazada', 'rejected'],
  aprobada: ['aprobada', 'approved'],
  rechazada: ['rechazada', 'rejected'],
  reemplazado: ['reemplazado', 'replaced'],
  vencido: ['vencido', 'expired'],
  suspendido: ['suspendido', 'suspended'],
  registrado: ['registrado, sin enviar a revisión', 'registered, not submitted'],
  en_revision: ['en revisión', 'under review'],
  retirado: ['retirado', 'removed'],
};
const estadoEn = (v: string | null | undefined, i: Idioma) => {
  const par = ESTADO_KYC[String(v ?? '')];
  return par ? par[i === 'en' ? 1 : 0] : String(v ?? '');
};

const PASO: Record<string, [string, string]> = {
  doc_frente: ['documento de identidad (frente)', 'ID document (front)'],
  doc_reverso: ['documento de identidad (reverso)', 'ID document (back)'],
  licencia_frente: ['licencia (frente)', 'license (front)'],
  licencia_reverso: ['licencia (reverso)', 'license (back)'],
  seguro: ['seguro', 'insurance'],
  cara: ['foto de la cara', 'face photo'],
};
// eslint-disable-next-line security/detect-object-injection -- PASO es un catálogo fijo; un valor que no esté cae en el texto tal cual
const pasoEn = (v: string, i: Idioma) => PASO[v]?.[i === 'en' ? 1 : 0] ?? v.replace(/_/g, ' ');

async function identidad(db: D1Database, p: Afectado, i: Idioma): Promise<Hechos> {
  const cuando = await horaDe(db, p.zonaId, i);
  const d = dice(i);
  const [kyc, fotos, docs, pedidos, cedula] = await Promise.all([
    db
      .prepare('SELECT estado, motivo FROM kyc WHERE usuario_id = ?')
      .bind(p.id)
      .first<{ estado: string; motivo: string | null }>(),
    db
      .prepare(
        "SELECT paso, motivo FROM verificacion_fotos WHERE conductor_id = ? AND estado = 'repetir' ORDER BY creado_en DESC LIMIT 6",
      )
      .bind(p.id)
      .all<{ paso: string; motivo: string | null }>(),
    db
      .prepare(
        "SELECT tipo, estado, motivo FROM conductor_documentos WHERE conductor_id = ? AND estado <> 'reemplazado' ORDER BY creado_en DESC LIMIT 8",
      )
      .bind(p.id)
      .all<{ tipo: string; estado: string; motivo: string | null }>(),
    db
      .prepare(
        'SELECT clave, motivo, vence_en FROM pedidos_reemplazo WHERE conductor_id = ? AND resuelto_en IS NULL ORDER BY vence_en LIMIT 6',
      )
      .bind(p.id)
      .all<{ clave: string; motivo: string; vence_en: string }>(),
    db
      .prepare('SELECT numero, estado FROM datos_documento WHERE usuario_id = ?')
      .bind(p.id)
      .first<{ numero: string; estado: string }>(),
  ]);
  const lineas = [
    d(
      `Verificación de identidad: ${estadoEn(kyc?.estado ?? 'sin_enviar', i)}${kyc?.motivo ? ` (${kyc.motivo})` : ''}.`,
      `Identity verification: ${estadoEn(kyc?.estado ?? 'sin_enviar', i)}${kyc?.motivo ? ` (${kyc.motivo})` : ''}.`,
    ),
    d(
      `Cédula en el sistema: ${cedulaTapada(cedula?.numero, i)}${cedula ? (cedula.estado === 'confirmado' ? ', confirmada' : ', por confirmar') : ''}.`,
      `ID number on file: ${cedulaTapada(cedula?.numero, i)}${cedula ? (cedula.estado === 'confirmado' ? ', confirmed' : ', not confirmed yet') : ''}.`,
    ),
    ...docs.results.map((x) =>
      d(
        `${x.tipo.replace(/_/g, ' ')}: ${estadoEn(x.estado, i)}${x.motivo ? ` (${x.motivo})` : ''}.`,
        `${x.tipo.replace(/_/g, ' ')}: ${estadoEn(x.estado, i)}${x.motivo ? ` (${x.motivo})` : ''}.`,
      ),
    ),
    ...fotos.results.map((x) =>
      d(
        `Se le pidió repetir: ${pasoEn(x.paso, i)}${x.motivo ? `. Motivo: ${x.motivo}` : ''}.`,
        `Asked to retake: ${pasoEn(x.paso, i)}${x.motivo ? `. Reason: ${x.motivo}` : ''}.`,
      ),
    ),
    ...pedidos.results.map((x) =>
      d(
        `Pedido de nuevo: ${x.clave.replace(/_/g, ' ')}. Motivo: ${x.motivo} (vence el ${cuando(x.vence_en)}).`,
        `Requested again: ${x.clave.replace(/_/g, ' ')}. Reason: ${x.motivo} (due ${cuando(x.vence_en)}).`,
      ),
    ),
  ];
  return { titulo: d('Identidad y verificación', 'Identity and verification'), lineas };
}

async function documentos(db: D1Database, p: Afectado, i: Idioma): Promise<Hechos> {
  const d = dice(i);
  const { results: vehiculos } = await db
    .prepare(
      `SELECT v.id, v.tipo, v.placa, v.estado, v.motivo, (v.id = r.vehiculo_activo_id) AS activo
         FROM vehiculos v LEFT JOIN repartidores r ON r.usuario_id = v.conductor_id
        WHERE v.conductor_id = ? AND v.estado <> 'retirado' ORDER BY activo DESC, v.creado_en DESC LIMIT 3`,
    )
    .bind(p.id)
    .all<{
      id: string;
      tipo: string;
      placa: string | null;
      estado: string;
      motivo: string | null;
      activo: number;
    }>();
  if (!vehiculos.length)
    return {
      titulo: d('Vehículo y documentos', 'Vehicle and documents'),
      lineas: [d('No tiene ningún vehículo registrado.', 'No vehicle registered.')],
    };
  const lineas: string[] = [];
  for (const v of vehiculos) {
    lineas.push(
      d(
        `${v.tipo}${Number(v.activo) ? ' (el que usa)' : ''}, placa ${v.placa || 'sin placa'}: ${estadoEn(v.estado, i)}${v.motivo ? ` (${v.motivo})` : ''}.`,
        `${v.tipo}${Number(v.activo) ? ' (in use)' : ''}, plate ${v.placa || 'none'}: ${estadoEn(v.estado, i)}${v.motivo ? ` (${v.motivo})` : ''}.`,
      ),
    );
    const { results: docs } = await db
      .prepare(
        "SELECT tipo, estado, motivo, vence_en FROM vehiculo_documentos WHERE vehiculo_id = ? AND estado <> 'reemplazado' ORDER BY creado_en DESC LIMIT 12",
      )
      .bind(v.id)
      .all<{ tipo: string; estado: string; motivo: string | null; vence_en: string | null }>();
    const vistos = new Set<string>();
    for (const x of docs) {
      if (vistos.has(x.tipo)) continue;
      vistos.add(x.tipo);
      lineas.push(
        d(
          `· ${x.tipo.replace(/_/g, ' ')}: ${estadoEn(x.estado, i)}${x.motivo ? ` (${x.motivo})` : ''}${x.vence_en ? `, vence ${x.vence_en.slice(0, 10)}` : ''}.`,
          `· ${x.tipo.replace(/_/g, ' ')}: ${estadoEn(x.estado, i)}${x.motivo ? ` (${x.motivo})` : ''}${x.vence_en ? `, expires ${x.vence_en.slice(0, 10)}` : ''}.`,
        ),
      );
    }
    if (!vistos.has('seguro'))
      lineas.push(d('· seguro: no lo ha enviado.', '· insurance: not submitted.'));
  }
  return { titulo: d('Vehículo y documentos', 'Vehicle and documents'), lineas };
}

const FALTA: Record<string, [string, string]> = {
  cara: ['falta la foto de la cara', 'face photo missing'],
  documento: ['falta el documento de identidad', 'ID document missing'],
  identidad: [
    'la identidad está en revisión o por completar',
    'identity under review or incomplete',
  ],
  telefono: ['falta confirmar el celular', 'phone not confirmed'],
  sin_vehiculo: ['no tiene vehículo registrado', 'no vehicle registered'],
  sin_placa: ['el vehículo no tiene placa', 'vehicle has no plate'],
  foto_vehiculo: ['falta la foto del vehículo', 'vehicle photo missing'],
  vehiculo_rechazado: ['el vehículo fue rechazado', 'vehicle was rejected'],
  vehiculo_sin_enviar: [
    'el vehículo no se ha enviado a revisión',
    'vehicle not submitted for review',
  ],
  vehiculo_en_revision: ['el vehículo está en revisión', 'vehicle under review'],
  vehiculo_sin_activar: [
    'no ha elegido el vehículo con el que trabaja',
    'no active vehicle chosen',
  ],
  papeles_sin_enviar: ['faltan papeles por enviar', 'documents not submitted'],
  servicio_no_disponible: [
    'el servicio no está abierto en su ciudad',
    'service not open in the city',
  ],
  sin_habilitacion: ['no está habilitado para el servicio', 'not enabled for the service'],
  sin_servicio_encendido: [
    'no tiene ningún servicio encendido en la app',
    'no service turned on in the app',
  ],
  sin_saldo: [
    'no tiene saldo suficiente para recibir viajes',
    'not enough balance to receive trips',
  ],
  sin_pago_movil: ['no ha registrado su pago móvil', 'mobile payment not set up'],
  pago_movil_en_revision: ['su pago móvil está en revisión', 'mobile payment under review'],
  ubicacion_vieja: ['la app no está mandando su ubicación', 'the app is not sending location'],
  sin_restaurantes: ['no hay comercios abiertos cerca', 'no open merchants nearby'],
  desconectado: ['está desconectado', 'is offline'],
};

const monto = (centavos: number, moneda: string) => `${centavosATexto(centavos)} ${moneda}`;

async function saldo(db: D1Database, p: Afectado, i: Idioma): Promise<Hechos> {
  const cuando = await horaDe(db, p.zonaId, i);
  const d = dice(i);
  const titulo = d('Saldo, recargas y viajes que no llegan', 'Balance, top-ups and missing trips');
  if (p.rol !== 'repartidor' || !p.zonaId)
    return {
      titulo,
      lineas: [d('Esta cuenta no es de conductor.', 'This is not a driver account.')],
    };
  const { pais, moneda } = await paisDeZona(db, p.zonaId);
  const [prepago, falta, recargas] = await Promise.all([
    saldoLibro(db, p.id, 'prepago', pais, moneda),
    queTeFalta(db, p.id),
    db
      .prepare(
        'SELECT monto, bs, estado, motivo, creado_en, atendida_en FROM recargas_pago_movil WHERE conductor_id = ? ORDER BY creado_en DESC LIMIT 4',
      )
      .bind(p.id)
      .all<{
        monto: number;
        bs: number | null;
        estado: string;
        motivo: string | null;
        creado_en: string;
        atendida_en: string | null;
      }>()
      .catch(() => ({ results: [] })),
  ]);
  const lineas = [
    d(
      `Saldo para trabajar: ${monto(prepago, moneda)}.`,
      `Working balance: ${monto(prepago, moneda)}.`,
    ),
    falta.recibeViajes
      ? d('Hoy sí puede recibir viajes.', 'Can receive trips right now.')
      : d(
          `Hoy NO recibe viajes porque: ${falta.faltas.map((f) => FALTA[f.clave]?.[0] ?? f.clave).join('; ') || 'no se ve el motivo desde aquí'}.`,
          `NOT receiving trips because: ${falta.faltas.map((f) => FALTA[f.clave]?.[1] ?? f.clave).join('; ') || 'the reason is not visible from here'}.`,
        ),
    ...recargas.results.map((r) =>
      d(
        `Recarga del ${cuando(r.creado_en)} por ${monto(r.monto, moneda)}: ${r.estado === 'pendiente' ? 'por confirmar' : r.estado}${r.motivo ? ` (${r.motivo})` : ''}.`,
        `Top-up on ${cuando(r.creado_en)} for ${monto(r.monto, moneda)}: ${r.estado === 'pendiente' ? 'awaiting confirmation' : r.estado === 'aprobada' ? 'approved' : 'rejected'}${r.motivo ? ` (${r.motivo})` : ''}.`,
      ),
    ),
  ];
  return { titulo, lineas };
}

async function retiros(db: D1Database, p: Afectado, i: Idioma): Promise<Hechos> {
  const cuando = await horaDe(db, p.zonaId, i);
  const d = dice(i);
  const { results } = await db
    .prepare(
      `SELECT monto, moneda, banco, cedula, telefono, estado, motivo, revision, creado_en, pagado_en,
              CAST((julianday('now') - julianday(creado_en)) * 24 AS INTEGER) AS horas
         FROM retiros_pago_movil WHERE conductor_id = ? ORDER BY creado_en DESC LIMIT 4`,
    )
    .bind(p.id)
    .all<{
      monto: number;
      moneda: string;
      banco: string | null;
      cedula: string | null;
      telefono: string | null;
      estado: string;
      motivo: string | null;
      revision: string | null;
      creado_en: string;
      pagado_en: string | null;
      horas: number;
    }>();
  const cuenta = await db
    .prepare('SELECT numero FROM datos_documento WHERE usuario_id = ?')
    .bind(p.id)
    .first<{ numero: string }>();
  const lineas = results.map((r) => {
    const noCuadra =
      r.estado === 'pendiente' &&
      cuenta?.numero &&
      r.cedula &&
      final(cuenta.numero, 6) !== final(r.cedula, 6);
    const atrasado = r.estado === 'pendiente' && r.horas > HORAS_RETIRO_PAGO_MOVIL;
    return d(
      `Retiro del ${cuando(r.creado_en)} por ${monto(r.monto, r.moneda)}: ${r.estado}${r.motivo ? ` (${r.motivo})` : ''}. Banco ${r.banco || 'sin banco'}, cédula que ${cedulaTapada(r.cedula, i)}, celular que ${celularTapado(r.telefono, i)}.${atrasado ? ` Lleva ${r.horas} horas: pasó el plazo de ${HORAS_RETIRO_PAGO_MOVIL} horas.` : r.estado === 'pendiente' ? ` Lleva ${r.horas} de ${HORAS_RETIRO_PAGO_MOVIL} horas de plazo.` : ''}${noCuadra ? ' OJO: la cédula del retiro no es la misma que la de su verificación.' : ''}${r.revision && r.revision !== 'ok' ? ` Revisión del pago: ${r.revision.replace(/_/g, ' ')}.` : ''}`,
      `Withdrawal on ${cuando(r.creado_en)} for ${monto(r.monto, r.moneda)}: ${r.estado === 'pendiente' ? 'pending' : r.estado === 'pagado' ? 'paid' : 'canceled'}${r.motivo ? ` (${r.motivo})` : ''}. Bank ${r.banco || 'none'}, ID ${cedulaTapada(r.cedula, i)}, phone ${celularTapado(r.telefono, i)}.${atrasado ? ` ${r.horas} hours old: past the ${HORAS_RETIRO_PAGO_MOVIL}-hour window.` : r.estado === 'pendiente' ? ` ${r.horas} of ${HORAS_RETIRO_PAGO_MOVIL} hours used.` : ''}${noCuadra ? ' NOTE: the ID on the withdrawal does not match the verified one.' : ''}${r.revision && r.revision !== 'ok' ? ` Payment review: ${r.revision.replace(/_/g, ' ')}.` : ''}`,
    );
  });
  return {
    titulo: d('Retiros', 'Withdrawals'),
    lineas: lineas.length ? lineas : [d('No ha pedido retiros.', 'No withdrawals requested.')],
  };
}

const ESTADO_VIAJE: Record<string, [string, string]> = {
  pago_pendiente: ['esperando el pago', 'awaiting payment'],
  buscando: ['buscando conductor', 'looking for a driver'],
  asignado: ['con conductor asignado', 'driver assigned'],
  conductor_llego: ['el conductor llegó', 'driver arrived'],
  en_curso: ['en curso', 'in progress'],
  terminado: ['terminado', 'completed'],
  cancelado: ['cancelado', 'canceled'],
  no_show: ['el pasajero no se presentó', 'passenger no-show'],
  sin_conductor: ['no hubo conductor', 'no driver found'],
};

/** «Soporte» en la base también es el Gerente que lo cerró desde su panel: no se dice quién fue. */
const CERRADO_A_MANO = new Map<string | null, [string, string]>([
  [
    'cerrado_por_soporte_viaje_hecho',
    [
      ' Se cerró a mano desde un panel (el del Gerente o el de Divoox) porque el viaje sí se hizo. Con ese cierre la app no cobró ni pagó nada: si queda un pago o una comisión pendiente, los revisa el equipo.',
      ' It was closed by hand from a panel (the Manager’s or Divoox’s) because the trip did happen. The app charged and paid nothing with that closing: any pending payment or commission is reviewed by the team.',
    ],
  ],
  [
    'cancelado_por_soporte_trabado',
    [
      ' Se cerró a mano desde un panel (el del Gerente o el de Divoox) porque estaba trabado y no se hizo.',
      ' It was closed by hand from a panel (the Manager’s or Divoox’s) because it was stuck and did not happen.',
    ],
  ],
]);

async function viajes(db: D1Database, p: Afectado, i: Idioma): Promise<Hechos> {
  const cuando = await horaDe(db, p.zonaId, i);
  const d = dice(i);
  const columna = p.rol === 'repartidor' ? 'o.conductor_id' : 'o.cliente_id';
  const [lista5, deudas, alertas] = await Promise.all([
    db
      .prepare(
        `SELECT o.id, o.servicio_id, o.creado_en, v.estado, v.ultimo_actor, v.motivo_transicion,
                v.metodo_pago, v.total_final_centavos
           FROM operaciones o JOIN viajes v ON v.operacion_id = o.id
          WHERE ${columna} = ? ORDER BY o.creado_en DESC LIMIT 5`,
      )
      .bind(p.id)
      .all<{
        id: string;
        servicio_id: string;
        creado_en: string;
        estado: string;
        ultimo_actor: string | null;
        motivo_transicion: string | null;
        metodo_pago: string | null;
        total_final_centavos: number | null;
      }>(),
    db
      .prepare(
        "SELECT motivo, monto, moneda FROM deudas_pasajero WHERE cliente_id = ? AND estado = 'pendiente' LIMIT 3",
      )
      .bind(p.id)
      .all<{ motivo: string; monto: number; moneda: string }>()
      .catch(() => ({ results: [] })),
    db
      .prepare(
        "SELECT COUNT(*) AS n FROM emergencias_viaje WHERE actor_id = ? AND creado_en > datetime('now', '-30 days')",
      )
      .bind(p.id)
      .first<{ n: number }>()
      .catch(() => null),
  ]);
  const lineas = lista5.results.map((v) => {
    const estado =
      v.motivo_transicion === 'cerrado_por_soporte_viaje_hecho'
        ? d('cerrado', 'closed')
        : (ESTADO_VIAJE[v.estado]?.[i === 'en' ? 1 : 0] ?? v.estado);
    const aMano = CERRADO_A_MANO.get(v.motivo_transicion);
    const cancelo = aMano
      ? d(...aMano)
      : v.estado === 'cancelado' || v.estado === 'no_show'
        ? d(
            ` Lo canceló: ${v.ultimo_actor ?? 'no se sabe'}${v.motivo_transicion ? `. Motivo: ${v.motivo_transicion.replace(/_/g, ' ')}` : ''}.`,
            ` Canceled by: ${v.ultimo_actor ?? 'unknown'}${v.motivo_transicion ? `. Reason: ${v.motivo_transicion.replace(/_/g, ' ')}` : ''}.`,
          )
        : '';
    return d(
      `Viaje ${v.id.slice(0, 6).toUpperCase()} (${v.servicio_id}) del ${cuando(v.creado_en)}: ${estado}.${cancelo}`,
      `Trip ${v.id.slice(0, 6).toUpperCase()} (${v.servicio_id}) on ${cuando(v.creado_en)}: ${estado}.${cancelo}`,
    );
  });
  for (const x of deudas.results)
    lineas.push(
      d(
        `Cargo pendiente por ${x.motivo.replace(/_/g, ' ')}: ${monto(x.monto, x.moneda)}.`,
        `Pending charge for ${x.motivo.replace(/_/g, ' ')}: ${monto(x.monto, x.moneda)}.`,
      ),
    );
  if (Number(alertas?.n ?? 0) > 0)
    lineas.push(
      d(
        `Alertas de seguridad en los últimos 30 días: ${alertas?.n}.`,
        `Safety alerts in the last 30 days: ${alertas?.n}.`,
      ),
    );
  return {
    titulo: d('Viajes', 'Trips'),
    lineas: lineas.length ? lineas : [d('No tiene viajes.', 'No trips.')],
  };
}

async function cuenta(db: D1Database, p: Afectado, i: Idioma): Promise<Hechos> {
  const cuando = await horaDe(db, p.zonaId, i);
  const d = dice(i);
  const app =
    p.rol === 'repartidor' ? 'repartidor' : p.rol === 'restaurante' ? 'restaurante' : 'cliente';
  const [u, r, aparato, version, bloqueos] = await Promise.all([
    db
      .prepare(
        'SELECT activo, telefono, telefono_verificado_en, creado_en FROM usuarios WHERE id = ?',
      )
      .bind(p.id)
      .first<{
        activo: number;
        telefono: string | null;
        telefono_verificado_en: string | null;
        creado_en: string;
      }>(),
    db
      .prepare('SELECT conectado, pausado, ubicacion_en FROM repartidores WHERE usuario_id = ?')
      .bind(p.id)
      .first<{ conectado: number; pausado: number; ubicacion_en: string | null }>(),
    db
      .prepare(
        'SELECT plataforma, version, visto_en, modelo, ubic_fondo, bat_optimizada FROM dispositivos WHERE usuario_id = ? AND app = ? AND activo = 1 ORDER BY visto_en DESC LIMIT 1',
      )
      .bind(p.id, app)
      .first<{
        plataforma: string | null;
        version: string | null;
        visto_en: string | null;
        modelo: string | null;
        ubic_fondo: number | null;
        bat_optimizada: number | null;
      }>()
      .catch(() => null),
    db
      .prepare('SELECT ultima, minima FROM versiones_app WHERE app = ?')
      .bind(app)
      .first<{ ultima: string | null; minima: string | null }>(),
    db
      .prepare(
        "SELECT motivo FROM conductor_bloqueos WHERE conductor_id = ? AND levantado_en IS NULL AND (hasta IS NULL OR hasta > datetime('now')) LIMIT 3",
      )
      .bind(p.id)
      .all<{ motivo: string }>()
      .catch(() => ({ results: [] })),
  ]);
  const lineas = [
    Number(u?.activo) === 1
      ? d('La cuenta está activa.', 'The account is active.')
      : d('La cuenta está desactivada.', 'The account is deactivated.'),
    d(
      `Celular que ${celularTapado(u?.telefono, i)}, ${u?.telefono_verificado_en ? 'confirmado' : 'sin confirmar'}.`,
      `Phone ${celularTapado(u?.telefono, i)}, ${u?.telefono_verificado_en ? 'confirmed' : 'not confirmed'}.`,
    ),
  ];
  if (r)
    lineas.push(
      d(
        `${Number(r.conectado) ? (Number(r.pausado) ? 'Conectado, en pausa' : 'Conectado') : 'Desconectado'} (última ubicación recibida: ${cuando(r.ubicacion_en) || 'nunca'}).`,
        `${Number(r.conectado) ? (Number(r.pausado) ? 'Online, paused' : 'Online') : 'Offline'} (last location received: ${cuando(r.ubicacion_en) || 'never'}).`,
      ),
    );
  if (aparato)
    lineas.push(
      d(
        `App versión ${aparato.version ?? 'desconocida'} en ${aparato.modelo ?? aparato.plataforma ?? 'su teléfono'} (vista por última vez el ${cuando(aparato.visto_en) || '—'}). La versión mínima es ${version?.minima ?? 'ninguna'} y la última ${version?.ultima ?? '—'}.`,
        `App version ${aparato.version ?? 'unknown'} on ${aparato.modelo ?? aparato.plataforma ?? 'their phone'} (last seen ${cuando(aparato.visto_en) || '—'}). Minimum version is ${version?.minima ?? 'none'}, latest ${version?.ultima ?? '—'}.`,
      ),
      ...(p.rol === 'repartidor' && aparato.ubic_fondo !== null
        ? [
            d(
              `Permiso de ubicación todo el tiempo: ${Number(aparato.ubic_fondo) ? 'sí' : 'NO'}. Ahorro de batería sobre la app: ${Number(aparato.bat_optimizada) ? 'SÍ (puede cortarla)' : 'no'}.`,
              `Always-on location permission: ${Number(aparato.ubic_fondo) ? 'yes' : 'NO'}. Battery saver on the app: ${Number(aparato.bat_optimizada) ? 'YES (may cut it off)' : 'no'}.`,
            ),
          ]
        : []),
    );
  else
    lineas.push(
      d('No ha abierto esa app en ningún teléfono.', 'Has not opened that app on any phone.'),
    );
  for (const b of bloqueos.results)
    lineas.push(
      d(
        `Tiene un bloqueo: ${b.motivo.replace(/[_:]/g, ' ')}.`,
        `Has a block: ${b.motivo.replace(/[_:]/g, ' ')}.`,
      ),
    );
  return { titulo: d('Cuenta y acceso', 'Account and access'), lineas };
}

const POR_TEMA: Record<TemaConsulta, (db: D1Database, p: Afectado, i: Idioma) => Promise<Hechos>> =
  {
    identidad,
    documentos,
    saldo,
    retiros,
    viajes,
    cuenta,
  };

/** Lo que aplica a cada tipo de cuenta. */
export const temasDe = (p: Afectado): TemaConsulta[] =>
  p.rol === 'repartidor'
    ? [...TEMAS_CONSULTA]
    : p.rol === 'cliente'
      ? ['viajes', 'cuenta']
      : ['cuenta'];

/**
 * Consulta uno o varios temas de una cuenta. La cuenta ya viene de `afectadoEnAlcance` o
 * `buscarAfectados`: sin eso no hay consulta. Un tema que falla no tumba a los demás.
 */
export async function consultar(db: D1Database, p: Afectado, temas: TemaConsulta[], i: Idioma) {
  const validos = temas.filter((t) => temasDe(p).includes(t));
  const hechos: Hechos[] = [];
  const suya = await baseDeLaCuenta(db, p.id, p.zonaId);
  for (const t of validos) {
    // «t» sale de la lista fija TEMAS_CONSULTA.
    // eslint-disable-next-line security/detect-object-injection
    const f = POR_TEMA[t];
    try {
      hechos.push(await f(suya, p, i));
    } catch (e) {
      console.error(`casos de soporte: la consulta de ${t} falló`, String(e));
    }
  }
  return hechos;
}

/** Los temas que nombra una pregunta. Sin ninguno claro, el resumen de por qué no trabaja. */
export function temasDeLaPregunta(texto: string): TemaConsulta[] {
  const t = texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  const temas: TemaConsulta[] = [];
  if (/verific|identidad|cedula|cara|selfie|licencia|kyc|\bid\b|identity|license|face/.test(t))
    temas.push('identidad');
  if (/document|papel|placa|seguro|vehiculo|moto|carro|foto|plate|insurance|vehicle/.test(t))
    temas.push('documentos');
  if (
    /saldo|recarg|credito|no recibe|no le (llegan|salen|caen)|ofertas|balance|top.?up|not (getting|receiving)/.test(
      t,
    )
  )
    temas.push('saldo');
  if (/retir|pago movil|cobr|withdraw|payout/.test(t)) temas.push('retiros');
  if (/viaje|carrera|cancel|cargo|panico|alerta|trip|ride|charge/.test(t)) temas.push('viajes');
  if (
    /conect|entra|acceso|version|actualiz|permiso|celular|telefono|bloque|login|sign in|update|phone/.test(
      t,
    )
  )
    temas.push('cuenta');
  return temas.length ? temas : ['saldo', 'cuenta'];
}
