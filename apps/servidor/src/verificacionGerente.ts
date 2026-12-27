import type { Env } from './env';
import type { Agente } from './agentes';
import { pedidosAbiertos } from './pedidosReemplazo';
import { subirPiezaKyc } from './rutas/kyc';
import { registrarVehiculoDeConductor, subirDocumentoVehiculo } from './rutas/servicios';
import { ErrorDatos } from './validar';

/**
 * C-GERENTE-COMPLETA-VERIFICACION (7 dic 2026, orden de Richard por la sesión «Panel de control para
 * gerentes URGENTE»: «un conductor que ya se registró solo y le falta algo también se pueda completar
 * desde ahí… que el Gerente vea en qué va cada uno») — todos los países.
 *
 * El Gerente de Zona completa, EN PERSONA, la verificación de un conductor que ya tiene cuenta en SU
 * ciudad: su documento, su cara y su vehículo. Usa las MISMAS piezas que Driver (`subirPiezaKyc`,
 * `subirDocumentoVehiculo`, `registrarVehiculoDeConductor`): mismas carpetas privadas, mismos pedidos
 * de foto que se cierran, mismo envío solo a revisión. Nunca aprueba: lo decide el equipo de Divoox
 * (la base solo deja aprobar una identidad a una persona del equipo). Cada foto queda en la auditoría
 * con el nombre del Gerente.
 */

/** Las fotos que el Gerente puede tomar, con su destino en el sistema (las mismas casillas de Driver). */
const A_KYC = new Map([
  ['doc_frente', 'doc_frente'],
  ['doc_reverso', 'doc_reverso'],
  ['cara', 'selfie'],
] as const);
const A_VEHICULO = new Map([
  ['moto_frente', 'foto_frente'],
  ['moto_placa', 'foto_placa'],
  ['registro', 'registro'],
] as const);
export type CampoCompletar =
  'doc_frente' | 'doc_reverso' | 'cara' | 'moto_frente' | 'moto_placa' | 'registro';
const CAMPOS: CampoCompletar[] = [...A_KYC.keys(), ...A_VEHICULO.keys()];

/** En qué va: el mismo lenguaje que ve el Gerente en su panel. */
export type EstadoPaso = 'falta' | 'en_revision' | 'aprobado' | 'pedido_de_nuevo';

type FilaConductor = { id: string; nombre: string; idioma: string | null; zona_id: string | null };

/** El conductor, solo si es de la ciudad del Gerente. */
async function conductorDeSuCiudad(db: D1Database, a: Agente, conductorId: string) {
  const f = await db
    .prepare(
      `SELECT u.id, u.nombre, u.idioma, COALESCE(r.zona_id, u.zona_id) AS zona_id
         FROM usuarios u LEFT JOIN repartidores r ON r.usuario_id = u.id
        WHERE u.id = ? AND u.rol = 'repartidor'`,
    )
    .bind(conductorId)
    .first<FilaConductor>();
  if (!f || !a.zona_id || f.zona_id !== a.zona_id)
    throw new ErrorDatos('No encontramos a ese conductor en tu ciudad.', undefined, 404);
  return f;
}

type FilaKyc = {
  estado: string | null;
  motivo: string | null;
  doc_frente: string | null;
  doc_reverso: string | null;
  selfie: string | null;
};
type FilaVehiculo = {
  id: string;
  tipo: string;
  marca: string | null;
  modelo: string | null;
  placa: string | null;
  estado: string;
};

/** Lo que ve el Gerente de un conductor: cada paso con su estado y lo que el equipo pidió de nuevo. */
export async function estadoVerificacion(db: D1Database, a: Agente, conductorId: string) {
  const c = await conductorDeSuCiudad(db, a, conductorId);
  const [kyc, vehiculo, pedidos] = await Promise.all([
    db
      .prepare(
        'SELECT estado, motivo, doc_frente, doc_reverso, selfie FROM kyc WHERE usuario_id = ?',
      )
      .bind(c.id)
      .first<FilaKyc>(),
    db
      .prepare(
        `SELECT id, tipo, marca, modelo, placa, estado FROM vehiculos
          WHERE conductor_id = ? AND estado NOT IN ('retirado', 'suspendido')
          ORDER BY creado_en DESC LIMIT 1`,
      )
      .bind(c.id)
      .first<FilaVehiculo>(),
    pedidosAbiertos(db, c.id),
  ]);
  const docs = vehiculo
    ? (
        await db
          .prepare(
            `SELECT tipo, estado FROM vehiculo_documentos
              WHERE vehiculo_id = ? AND estado IN ('pendiente', 'aprobado', 'rechazado')`,
          )
          .bind(vehiculo.id)
          .all<{ tipo: string; estado: string }>()
      ).results
    : [];
  const pedido = (claves: string[]) => pedidos.some((p) => claves.includes(p.clave));
  const estadoKyc = kyc?.estado || 'sin_enviar';
  const identidad: EstadoPaso =
    estadoKyc === 'aprobado'
      ? 'aprobado'
      : estadoKyc === 'rechazado' || pedido(['cedula', 'cara', 'licencia'])
        ? 'pedido_de_nuevo'
        : estadoKyc === 'pendiente'
          ? 'en_revision'
          : 'falta';
  const vehiculoEstado: EstadoPaso = !vehiculo
    ? 'falta'
    : vehiculo.estado === 'aprobado'
      ? 'aprobado'
      : vehiculo.estado === 'rechazado' ||
          docs.some((d) => d.estado === 'rechazado') ||
          pedido(['foto_frente', 'foto_placa', 'foto_interior', 'registro', 'seguro', 'vehiculo'])
        ? 'pedido_de_nuevo'
        : vehiculo.estado === 'en_revision'
          ? 'en_revision'
          : 'falta';
  const tieneDoc = (tipo: string) =>
    docs.some((d) => d.tipo === tipo && (d.estado === 'pendiente' || d.estado === 'aprobado'));
  return {
    conductor: { id: c.id, nombre: c.nombre },
    identidad,
    motivo: estadoKyc === 'rechazado' && kyc?.motivo ? kyc.motivo : null,
    vehiculo: vehiculo
      ? {
          estado: vehiculoEstado,
          tipo: vehiculo.tipo,
          descripcion: [vehiculo.marca, vehiculo.modelo, vehiculo.placa]
            .filter(Boolean)
            .join(' · '),
        }
      : { estado: vehiculoEstado, tipo: null, descripcion: '' },
    // Qué foto ya está (para que el Gerente tome solo lo que falta).
    tiene: {
      doc_frente: Boolean(kyc?.doc_frente),
      doc_reverso: Boolean(kyc?.doc_reverso),
      cara: Boolean(kyc?.selfie),
      moto_frente: tieneDoc('foto_frente'),
      moto_placa: tieneDoc('foto_placa'),
      registro: tieneDoc('registro'),
    } satisfies Record<CampoCompletar, boolean>,
    pedidos: pedidos.map((p) => ({ clave: p.clave, motivo: p.motivo, venceEn: p.venceEn })),
  };
}

async function bytesDe(v: unknown): Promise<Uint8Array | null> {
  if (!v || typeof v === 'string' || typeof (v as Blob).arrayBuffer !== 'function') return null;
  const b = new Uint8Array(await (v as Blob).arrayBuffer());
  return b.byteLength ? b : null;
}

/**
 * Sube lo que el Gerente tomó. Exige la casilla de consentimiento (la persona está presente y aceptó).
 * Si el conductor no tiene vehículo y llegan fotos del vehículo, lo registra con los datos escritos.
 */
export async function completarVerificacion(
  env: Env,
  db: D1Database,
  a: Agente,
  conductorId: string,
  forma: Record<string, unknown>,
) {
  if (!a.usuario_id)
    throw new ErrorDatos('Solo el Gerente de Zona completa verificaciones.', undefined, 403);
  const c = await conductorDeSuCiudad(db, a, conductorId);
  if (forma.consentimiento !== 'si')
    throw new ErrorDatos(
      'Marca la casilla: la persona está contigo y aceptó que tomes sus fotos para verificarla.',
      'consentimiento',
      422,
    );
  const fotos = new Map<CampoCompletar, Uint8Array>();
  for (const campo of CAMPOS) {
    const b = await bytesDe(new Map(Object.entries(forma)).get(campo));
    if (b) fotos.set(campo, b);
  }
  if (!fotos.size) throw new ErrorDatos('Toma al menos una foto.', 'doc_frente', 422);
  const conductor = { id: c.id, rol: 'repartidor', nombre: c.nombre, idioma: c.idioma };
  const aprobada = await db
    .prepare("SELECT 1 FROM kyc WHERE usuario_id = ? AND estado = 'aprobado'")
    .bind(c.id)
    .first();
  const kycFotos = [...A_KYC.keys()].filter((k) => fotos.has(k));
  if (kycFotos.length && aprobada)
    throw new ErrorDatos(
      'La identidad de esta persona ya está aprobada. Solo falta lo de su vehículo.',
      kycFotos[0],
      409,
    );
  const vehFotos = [...A_VEHICULO.keys()].filter((k) => fotos.has(k));
  // El vehículo: el que ya tiene, o uno nuevo con los datos escritos.
  let vehiculoId: string | null = null;
  if (vehFotos.length) {
    const v = await db
      .prepare(
        `SELECT id FROM vehiculos WHERE conductor_id = ? AND estado NOT IN ('retirado', 'suspendido')
          ORDER BY creado_en DESC LIMIT 1`,
      )
      .bind(c.id)
      .first<{ id: string }>();
    vehiculoId =
      v?.id ??
      (await registrarVehiculoDeConductor(
        db,
        c.id,
        {
          tipo: 'moto',
          marca: String(forma.marca ?? ''),
          modelo: String(forma.modelo ?? ''),
          color: String(forma.color ?? ''),
          anio: forma.anio ? Number(forma.anio) : null,
          placa: String(forma.placa ?? ''),
          placaEstado: String(forma.placaEstado ?? ''),
        },
        c.idioma === 'en' ? 'en' : 'es',
      ));
  }
  // El consentimiento de la selfie (datos biométricos) lo da la persona en ese momento.
  if (kycFotos.length)
    await db.batch([
      db.prepare('INSERT OR IGNORE INTO kyc (usuario_id) VALUES (?)').bind(c.id),
      db
        .prepare("UPDATE kyc SET consentimiento_en = datetime('now') WHERE usuario_id = ?")
        .bind(c.id),
    ]);
  const subidas: string[] = [];
  for (const campo of kycFotos) {
    await subirPiezaKyc(env, db, conductor, A_KYC.get(campo)!, fotos.get(campo)!);
    // La foto pedida de nuevo ya cerró su pedido adentro (C-PEDIR-NO-QUITA-VERDE), antes de que la mire la
    // revisión automática. Cerrarlo otra vez aquí borraba el que ella acabara de abrir (C-REPETIR-CON-PEDIDO).
    subidas.push(campo);
  }
  for (const campo of vehFotos) {
    await subirDocumentoVehiculo(
      env,
      db,
      c.id,
      vehiculoId!,
      A_VEHICULO.get(campo)!,
      fotos.get(campo)!,
    );
    subidas.push(campo);
  }
  await db
    .prepare(
      'INSERT INTO auditoria_admin (actor_id, accion, objeto, despues_json) VALUES (?, ?, ?, ?)',
    )
    .bind(
      a.usuario_id,
      'conductor.completar_gerente',
      `usuario:${c.id}`,
      JSON.stringify({ agente: a.id, fotos: subidas }),
    )
    .run();
  return estadoVerificacion(db, a, c.id);
}
