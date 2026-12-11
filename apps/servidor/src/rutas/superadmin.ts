import { etiquetarDesconexion } from '../historialConexion';
import { correoSinErrata, ERRATA_CORREO } from '@tumbite/compartido';
import { SQL_SIN_VERIFICAR } from '../verificarCelularEnlace';
import { cargoDeUsuario, esGerenteSql } from '../gerentesZona';
import { exigirCorreoQueRecibe } from '../dominioCorreo';
import { leerLugar, lugarDeFila } from '../lugarEspera';
import { esServicioMonitoreo, lugarEscrito } from '@tumbite/compartido';
import { avisarPasoComida } from '../avisosComida';
import { rutaSinIds } from '../errores';
import { type ClaveFalta, type Falta, queTeFalta } from '../queTeFalta';
import { aptosDeVarios } from '../activacion';
import { ALTA_REPARTIDOR } from '../zonaConductor';
import { guardarConfigQuejas, leerConfigQuejas } from '../devoluciones';
import { hacerOPedirAprobacion } from '../finanzas/controlDual';
import { Hono } from 'hono';
import {
  sentenciasReactivarNegociosDe,
  revisarUnion,
  unirCuentas,
  sentenciasReactivarPapeles,
  sentenciasSuspenderNegociosDe,
  suspenderPapelConductor,
} from '../cuentaUnica';
import { z } from 'zod';
import { zAnioVehiculoOVacio, zPlaca } from '@tumbite/compartido';
import { vehiculoDesdeDatosReparto } from '../vehiculoDeReparto';
import {
  correoCanonico,
  diasRestantes,
  nombreConMarca,
  resumenEtiquetas,
  telefonoCanonico,
  telefonoParaMostrar,
} from '@tumbite/compartido';
import type { Env } from '../env';
import { anotarEvento, cancelarConReembolso } from '../manager';
import { soltarPedido } from './operacion';
import { parametrosLista } from './buscadorInterno';
import { contadoresMonitoreo, listarMonitoreo, resumenCierresViajes } from '../monitoreo';
import { fichaPedido } from '../fichaOperacion';
import { conDetenidos } from '../llegadaEstimada';
import { conciliar } from '../conciliacion';
import { crearStripe } from '../stripe';
import { pruebasDisputa } from '../disputas';
import { type Variables, base, exigir } from '../sesion';
import { hashClave, nuevoId, nuevoToken } from '../cripto';
import { borrarCuenta } from '../borrarCuenta';
import { correoRebotado, esFrenoTemporal, reboteVigenteSql, sinDirecciones } from '../correo';
import {
  CORREO_FRENADO,
  CORREO_NO_EXISTE,
  CORREO_NO_SALIO,
  exigirEnvio,
  mandarConfirmacion,
} from './cuentas';
import { ErrorDatos, leerCuerpo } from '../validar';
import { sqlFiltroCuentas } from './cuentaPrueba';
import { aprobadosNoElegibles } from '../aprobadosNoElegibles';
import { accesoDe, alcanceObjetoSql, alcancePedidos, alcanceViajes } from '../accesoInterno';

/**
 * Superadmin a escala (pensado para millones de cuentas): ciudades, repartidores con su ID
 * «PAÍS-CIUDAD-número», clientes y fichas completas. Toda lista va paginada por clave (nunca OFFSET)
 * y todo buscador usa un índice (ID exacto o que empiece por…, nombre que empiece por…, correo,
 * teléfono). Candado C-SUPERADMIN-ESCALA.
 */
export const superadmin = new Hono<{ Bindings: Env; Variables: Variables }>();

const POR_PAGINA = 50;

// C-ID-DEL-PAIS (21 nov 2026): el ID sale de la zona REAL del conductor (nunca la ciudad por defecto de la tabla)
// y se corrige solo si quedó con el país equivocado. La lógica vive en cuentaPais.ts.
export { asegurarCodigoRepartidor, codigoCiudad } from '../cuentaPais';
import { asegurarCodigoRepartidor, codigoCiudad, zonaRealDe, zonaRealSql } from '../cuentaPais';
import { saldoLibro } from '../internacional/libro';
import { bonoBienvenidaDe, topesSaldoDe } from '../saldoConductores';
import { paisDelRepartidor } from './internacional';
import { COLUMNAS_BONO_SQL, type FilaBono, bonosDeClientes } from '../clientesNuevos';

const hoy = () => new Date().toISOString().slice(0, 10);
/** «vigente», «vencido», «por vencer» (30 días) o «sin datos». */
export function estadoVencimiento(fecha: string | null | undefined, ahora = hoy()): string {
  if (!fecha) return 'sin_datos';
  if (fecha < ahora) return 'vencido';
  const en30 = new Date(Date.parse(`${ahora}T00:00:00Z`) + 30 * 86_400_000)
    .toISOString()
    .slice(0, 10);
  return fecha <= en30 ? 'por_vencer' : 'vigente';
}

// ───────────────────────── El repartidor: sus datos ─────────────────────────

const fecha = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Usa el formato AAAA-MM-DD.')
  .or(z.literal(''))
  .default('');
const esquemaDatosRepartidor = z.object({
  vehiculoTipo: z.enum(['', 'carro', 'moto', 'scooter', 'bicicleta', 'a_pie']),
  marca: z.string().trim().max(60).default(''),
  modelo: z.string().trim().max(60).default(''),
  // C-CASILLA-CON-SU-TIPO: el año (4 dígitos, 1990 al año que viene) y la placa (letras y números).
  anio: zAnioVehiculoOVacio().default(''),
  color: z.string().trim().max(30).default(''),
  placa: zPlaca().default(''),
  licenciaNumero: z.string().trim().max(30).default(''),
  licenciaEstado: z.string().trim().max(40).default(''),
  licenciaVence: fecha,
  seguroAseguradora: z.string().trim().max(80).default(''),
  seguroPoliza: z.string().trim().max(60).default(''),
  seguroVence: fecha,
});

type FilaDatos = {
  vehiculo_tipo: string;
  marca: string;
  modelo: string;
  anio: number | null;
  color: string;
  placa: string;
  licencia_numero: string;
  licencia_estado: string;
  licencia_vence: string | null;
  seguro_aseguradora: string;
  seguro_poliza: string;
  seguro_vence: string | null;
  seguro_tumbite: number;
  antecedentes: string;
  antecedentes_fecha: string | null;
};
function aDatos(f: FilaDatos | null) {
  return {
    vehiculoTipo: f?.vehiculo_tipo ?? '',
    marca: f?.marca ?? '',
    modelo: f?.modelo ?? '',
    anio: f?.anio ?? null,
    color: f?.color ?? '',
    placa: f?.placa ?? '',
    licenciaNumero: f?.licencia_numero ?? '',
    licenciaEstado: f?.licencia_estado ?? '',
    licenciaVence: f?.licencia_vence ?? null,
    seguroAseguradora: f?.seguro_aseguradora ?? '',
    seguroPoliza: f?.seguro_poliza ?? '',
    seguroVence: f?.seguro_vence ?? null,
    seguroTumbite: Boolean(f?.seguro_tumbite),
    antecedentes: f?.antecedentes ?? 'pendiente',
    antecedentesFecha: f?.antecedentes_fecha ?? null,
    estadoLicencia: estadoVencimiento(f?.licencia_vence),
    estadoSeguro: f?.seguro_tumbite ? 'vigente' : estadoVencimiento(f?.seguro_vence),
  };
}

superadmin.get('/repartidor/datos', async (c) => {
  const u = exigir(c, 'repartidor');
  const db = base(c);
  await db.prepare(ALTA_REPARTIDOR).bind(u.id).run();
  const codigo = await asegurarCodigoRepartidor(db, u.id);
  const f = await db
    .prepare('SELECT * FROM repartidor_datos WHERE usuario_id = ?')
    .bind(u.id)
    .first<FilaDatos>();
  return c.json({ codigo, datos: aDatos(f) });
});

/** G4b: interruptor «papeles_vehiculo_obligatorios» (config); apagado por defecto. */
export async function papelesObligatorios(db: D1Database): Promise<boolean> {
  const f = await db
    .prepare("SELECT valor FROM config WHERE clave = 'papeles_vehiculo_obligatorios'")
    .first<{ valor: string }>();
  return f?.valor === '1';
}

superadmin.put('/repartidor/datos', async (c) => {
  const u = exigir(c, 'repartidor');
  const d = await leerCuerpo(c, esquemaDatosRepartidor);
  const motor =
    d.vehiculoTipo === 'carro' || d.vehiculoTipo === 'moto' || d.vehiculoTipo === 'scooter';
  if (motor && !d.placa) throw new ErrorDatos('Escribe la placa del vehículo.', 'placa');
  if (motor && !d.licenciaNumero)
    throw new ErrorDatos('Escribe el número de tu licencia.', 'licenciaNumero');
  // G4b (como DoorDash): con el interruptor encendido, en carro o moto también se pide el seguro.
  if (motor && !d.seguroPoliza && (await papelesObligatorios(base(c))))
    throw new ErrorDatos('Escribe la póliza de tu seguro.', 'seguroPoliza');
  await base(c)
    .prepare(
      `INSERT INTO repartidor_datos (usuario_id, vehiculo_tipo, marca, modelo, anio, color, placa, licencia_numero, licencia_estado,
        licencia_vence, seguro_aseguradora, seguro_poliza, seguro_vence, actualizado_en)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?, datetime('now'))
       ON CONFLICT(usuario_id) DO UPDATE SET vehiculo_tipo=excluded.vehiculo_tipo, marca=excluded.marca, modelo=excluded.modelo,
        anio=excluded.anio, color=excluded.color, placa=excluded.placa, licencia_numero=excluded.licencia_numero,
        licencia_estado=excluded.licencia_estado, licencia_vence=excluded.licencia_vence, seguro_aseguradora=excluded.seguro_aseguradora,
        seguro_poliza=excluded.seguro_poliza, seguro_vence=excluded.seguro_vence, actualizado_en=datetime('now')`,
    )
    .bind(
      u.id,
      d.vehiculoTipo,
      d.marca,
      d.modelo,
      d.anio === '' ? null : d.anio,
      d.color,
      d.placa,
      d.licenciaNumero,
      d.licenciaEstado,
      d.licenciaVence || null,
      d.seguroAseguradora,
      d.seguroPoliza,
      d.seguroVence || null,
    )
    .run();
  // C-VEHICULO-DE-REPARTO: sin ningún vehículo real, lo escrito aquí se vuelve su vehículo (antes se
  // quedaba solo en estos datos y el panel decía «todavía no registra ninguno»).
  let vehiculoId: string | null = null;
  try {
    vehiculoId = await vehiculoDesdeDatosReparto(base(c), u.id, d);
  } catch (e) {
    // Lo de arriba ya quedó guardado; el vehículo se pide después en «Agrega tu vehículo».
    console.error('datos de reparto: no se pudo crear el vehículo real', u.id, e);
  }
  return c.json({ ok: true, vehiculoId });
});

// ───────────────────────── El restaurante: su empresa ─────────────────────────

const esquemaEmpresa = z.object({
  nombreLegal: z.string().trim().max(160).default(''),
  tipoEmpresa: z.string().trim().max(60).default(''),
  direccionFiscal: z.string().trim().max(240).default(''),
  duenoNombre: z.string().trim().max(120).default(''),
  duenoTelefono: z.string().trim().max(40).default(''),
  duenoCorreo: z
    .string()
    .trim()
    .email()
    .max(200)
    .refine(correoSinErrata, ERRATA_CORREO)
    .or(z.literal(''))
    .default(''),
  managerNombre: z.string().trim().max(120).default(''),
  managerTelefono: z.string().trim().max(40).default(''),
  managerCorreo: z
    .string()
    .trim()
    .email()
    .max(200)
    .refine(correoSinErrata, ERRATA_CORREO)
    .or(z.literal(''))
    .default(''),
  horario: z.string().trim().max(400).default(''),
  sitioWeb: z.string().trim().max(200).default(''),
});
type FilaEmpresa = Record<string, string>;
const aEmpresa = (f: FilaEmpresa | null) => ({
  nombreLegal: f?.nombre_legal ?? '',
  tipoEmpresa: f?.tipo_empresa ?? '',
  direccionFiscal: f?.direccion_fiscal ?? '',
  duenoNombre: f?.dueno_nombre ?? '',
  duenoTelefono: f?.dueno_telefono ?? '',
  duenoCorreo: f?.dueno_correo ?? '',
  managerNombre: f?.manager_nombre ?? '',
  managerTelefono: f?.manager_telefono ?? '',
  managerCorreo: f?.manager_correo ?? '',
  horario: f?.horario ?? '',
  sitioWeb: f?.sitio_web ?? '',
});

async function miRestaurante(db: D1Database, duenoId: string): Promise<string> {
  const r = await db
    .prepare('SELECT id FROM restaurantes WHERE dueno_id = ?')
    .bind(duenoId)
    .first<{ id: string }>();
  if (!r) throw new ErrorDatos('Primero crea tu comercio.', undefined, 404);
  return r.id;
}

superadmin.get('/mi-restaurante/empresa', async (c) => {
  const u = exigir(c, 'restaurante');
  const db = base(c);
  const rid = await miRestaurante(db, u.id);
  const f = await db
    .prepare('SELECT * FROM restaurante_empresa WHERE restaurante_id = ?')
    .bind(rid)
    .first<FilaEmpresa>();
  return c.json({ empresa: aEmpresa(f) });
});

superadmin.put('/mi-restaurante/empresa', async (c) => {
  const u = exigir(c, 'restaurante');
  const d = await leerCuerpo(c, esquemaEmpresa);
  const db = base(c);
  const rid = await miRestaurante(db, u.id);
  await db
    .prepare(
      `INSERT INTO restaurante_empresa (restaurante_id, nombre_legal, tipo_empresa, direccion_fiscal, dueno_nombre, dueno_telefono, dueno_correo,
        manager_nombre, manager_telefono, manager_correo, horario, sitio_web, actualizado_en)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?, datetime('now'))
       ON CONFLICT(restaurante_id) DO UPDATE SET nombre_legal=excluded.nombre_legal, tipo_empresa=excluded.tipo_empresa,
        direccion_fiscal=excluded.direccion_fiscal, dueno_nombre=excluded.dueno_nombre, dueno_telefono=excluded.dueno_telefono,
        dueno_correo=excluded.dueno_correo, manager_nombre=excluded.manager_nombre, manager_telefono=excluded.manager_telefono,
        manager_correo=excluded.manager_correo, horario=excluded.horario, sitio_web=excluded.sitio_web, actualizado_en=datetime('now')`,
    )
    .bind(
      rid,
      d.nombreLegal,
      d.tipoEmpresa,
      d.direccionFiscal,
      d.duenoNombre,
      d.duenoTelefono,
      d.duenoCorreo,
      d.managerNombre,
      d.managerTelefono,
      d.managerCorreo,
      d.horario,
      d.sitioWeb,
    )
    .run();
  return c.json({ ok: true });
});

/**
 * Cada cuenta de repartidor tiene su ficha y su ID. Completa de a poco (200 por llamada) las que
 * falten, para que ninguna se quede afuera de las listas.
 */
async function completarRepartidores(db: D1Database) {
  await db
    .prepare(
      "INSERT OR IGNORE INTO repartidores (usuario_id) SELECT id FROM usuarios WHERE rol = 'repartidor' AND activo = 1 AND id NOT IN (SELECT usuario_id FROM repartidores) LIMIT 200",
    )
    .run();
  const { results } = await db
    .prepare('SELECT usuario_id FROM repartidores WHERE codigo IS NULL LIMIT 200')
    .all<{ usuario_id: string }>();
  for (const r of results) await asegurarCodigoRepartidor(db, r.usuario_id);
}

// ───────────────────────── Superadmin: ciudades ─────────────────────────

/**
 * C-HORARIO-EMPLEADO (15 nov 2026): las ciudades activas con su zona horaria, para Configuración →
 * Horario («qué hora es allá» y el selector de zona). Solo lectura de la tabla de zonas (pequeña).
 */
superadmin.get('/admin/horario/ciudades', async (c) => {
  exigir(c, 'admin');
  const { results } = await base(c)
    .prepare(
      'SELECT id, nombre, pais, zona_horaria FROM zonas WHERE activa = 1 ORDER BY pais, nombre LIMIT 500',
    )
    .all<{ id: string; nombre: string; pais: string; zona_horaria: string }>();
  return c.json({
    ciudades: results.map((z) => ({
      id: z.id,
      nombre: z.nombre,
      pais: z.pais,
      zonaHoraria: z.zona_horaria,
    })),
  });
});

superadmin.get('/admin/ciudades', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  await completarRepartidores(db);
  const { results } = await db
    .prepare(
      `SELECT z.id, z.nombre, z.pais, z.codigo_ciudad, z.activa,
        (SELECT COUNT(*) FROM restaurantes r WHERE r.zona_id = z.id) AS restaurantes,
        (SELECT COUNT(*) FROM repartidores d WHERE d.zona_id = z.id) AS repartidores,
        (SELECT COUNT(*) FROM repartidores d WHERE d.zona_id = z.id AND d.conectado = 1) AS conectados,
        (SELECT COUNT(*) FROM usuarios u WHERE u.rol = 'cliente' AND u.zona_id = z.id AND u.activo = 1) AS clientes,
        (SELECT COUNT(*) FROM pedidos p WHERE p.zona_id = z.id AND p.estado = 'entregado' AND p.creado_en >= datetime('now','-30 days')) AS pedidos30
       FROM zonas z ORDER BY z.pais, z.nombre`,
    )
    .all<Record<string, unknown>>();
  return c.json({
    ciudades: results.map((z) => ({
      id: String(z.id),
      nombre: String(z.nombre),
      pais: String(z.pais),
      codigo: codigoCiudad({
        codigo_ciudad: z.codigo_ciudad as string | null,
        nombre: String(z.nombre),
      }),
      activa: Boolean(z.activa),
      restaurantes: Number(z.restaurantes),
      repartidores: Number(z.repartidores),
      conectados: Number(z.conectados),
      clientes: Number(z.clientes),
      pedidos30: Number(z.pedidos30),
    })),
  });
});

// ───────────────────────── Superadmin: repartidores ─────────────────────────

/** C-PLAZO-PAPELES: con cuántos días o menos un plazo cuenta como «por vencer» en la lista. */
export const DIAS_PLAZO_POR_VENCER = 10;

function plazoDeFila(estado: string | null, vence: string | null) {
  if (!estado || !vence) return { papeles: 'sin_plazo', diasPlazo: null, plazoVence: null };
  const dias = diasRestantes(vence);
  const vencido = estado === 'vencido' || (estado === 'en_plazo' && dias <= 0);
  return {
    papeles: estado === 'completo' ? 'completo' : vencido ? 'vencido' : 'en_plazo',
    diasPlazo: estado === 'en_plazo' && !vencido ? dias : null,
    plazoVence: estado === 'completo' ? null : vence,
  };
}

/** C-REGISTRO-TODO-EL-PAIS: el lugar de una fila de la lista y si espera su ciudad. */
function lugarDeLista(r: Record<string, unknown>) {
  const lugar = lugarDeFila(r as never);
  return {
    lugar,
    lugarEscrito: lugar ? lugarEscrito(lugar) : null,
    enEspera: Number(r.sin_zona) === 1 && Boolean(lugar),
    estadoZona:
      Number(r.sin_zona) !== 1
        ? ('con_zona' as const)
        : lugar
          ? ('en_espera' as const)
          : ('sin_zona' as const),
  };
}

/**
 * C-LISTAS-MAS-NUEVO-ARRIBA (1 dic 2026, Richard por Gerencia: «arriba sale una cuenta del 23 nov y los
 * del 1 dic quedan abajo») — todos los países. Las listas de Clientes y Repartidores van SIEMPRE del
 * más nuevo al más viejo. La página siguiente se pide con «fecha|id» del último de la página (orden
 * estable aunque dos cuentas nazcan en el mismo segundo). Un cursor viejo (sin «|») vuelve a empezar.
 */
export function despuesPorFecha(despues: string): { sql: string; valores: unknown[] } | null {
  const i = despues.lastIndexOf('|');
  if (i <= 0) return null;
  const fecha = despues.slice(0, i);
  const id = despues.slice(i + 1);
  if (!/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}$/.test(fecha) || !id) return null;
  return {
    sql: '(u.creado_en < ? OR (u.creado_en = ? AND u.id < ?))',
    valores: [fecha, fecha, id],
  };
}
const ORDEN_MAS_NUEVO = 'ORDER BY u.creado_en DESC, u.id DESC';
const cursorDe = (r: Record<string, unknown> | undefined) =>
  r ? `${String(r.alta ?? r.creado ?? '')}|${String(r.id)}` : '';

superadmin.get('/admin/repartidores', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  await completarRepartidores(db);
  const zona = c.req.query('zona') ?? '';
  const q = (c.req.query('q') ?? '').trim();
  const despues = c.req.query('despues') ?? '';
  const filtros: string[] = ["u.rol = 'repartidor'", 'u.activo = 1'];
  const valores: unknown[] = [];
  // C-CUENTA-PRUEBA: «Cuentas: reales» por defecto; las de prueba aparte.
  const cuentas = sqlFiltroCuentas(c.req.query('cuentas'));
  if (cuentas) filtros.push(cuentas);
  // C-SIN-ZONA-VISIBLE: «sin zona» = sin ciudad real (ni invitación, ni elección, ni ubicación).
  // C-REGISTRO-TODO-EL-PAIS: «en espera de su ciudad» = sin ciudad real pero dijo dónde vive; «sin
  // zona» queda para quien todavía no dijo dónde vive (eso sí es tarea del equipo).
  if (zona === 'sin_zona') filtros.push(`${zonaRealSql('d', 'u')} IS NULL AND u.lugar_id IS NULL`);
  else if (zona === 'en_espera')
    filtros.push(`${zonaRealSql('d', 'u')} IS NULL AND u.lugar_id IS NOT NULL`);
  else if (zona) {
    filtros.push('d.zona_id = ?');
    valores.push(zona);
  }
  if (q) {
    // ID (US-MIA-000123 o parte), correo, teléfono o nombre: siempre «empieza por», con índice.
    if (/^[A-Za-z]{2}-/.test(q) || /^\d+$/.test(q)) {
      // C-ID-DEL-PAIS: también por un ID viejo (reasignado).
      const patron = /^\d+$/.test(q) ? `%-${q.padStart(6, '0')}` : `${q.toUpperCase()}%`;
      filtros.push(
        '(d.codigo LIKE ? OR d.usuario_id IN (SELECT usuario_id FROM codigos_repartidor_anteriores WHERE codigo LIKE ?))',
      );
      valores.push(patron, patron);
    } else if (q.includes('@')) {
      filtros.push('u.correo = ?');
      valores.push(q.toLowerCase());
    } else {
      filtros.push('u.nombre LIKE ?');
      valores.push(`${q}%`);
    }
  }
  // C-REGISTRO-TODO-EL-PAIS: por el país (el de su ciudad real o, si espera, el de donde vive), por
  // el estado y por la ciudad donde vive.
  const paisQ = (c.req.query('pais') ?? '').trim().toUpperCase();
  if (/^[A-Z]{2}$/.test(paisQ)) {
    filtros.push(
      `COALESCE(CASE WHEN ${zonaRealSql('d', 'u')} IS NULL THEN u.lugar_pais END, (SELECT zp.pais FROM zonas zp WHERE zp.id = d.zona_id)) = ?`,
    );
    valores.push(paisQ);
  }
  const estadoQ = (c.req.query('estado') ?? '').trim().toUpperCase();
  if (/^[A-Z]{1,3}$/.test(estadoQ)) {
    filtros.push('u.lugar_estado = ?');
    valores.push(estadoQ);
  }
  // C-ASIGNAR-EQUIPO: «Sin equipo» = conductores que no están en el equipo de nadie ni lideran uno.
  const equipoQ = c.req.query('equipo') ?? '';
  if (equipoQ === 'sin_equipo')
    filtros.push(
      'NOT EXISTS (SELECT 1 FROM miembros_equipo me WHERE me.usuario_id = u.id) AND NOT EXISTS (SELECT 1 FROM equipos el WHERE el.lider_id = u.id AND el.activo = 1)',
    );
  // C-CODIGO-LLEGA: «Celular sin verificar» (la misma condición del contador y del envío a todos).
  if (c.req.query('celular') === 'sin_verificar') filtros.push(`(${SQL_SIN_VERIFICAR})`);
  const lugarQ = (c.req.query('lugarId') ?? '').trim();
  if (/^[a-z]{2,4}:[A-Za-z0-9_-]{1,24}$/.test(lugarQ)) {
    filtros.push('u.lugar_id = ?');
    valores.push(lugarQ);
  }
  const tras = despuesPorFecha(despues);
  if (tras) {
    filtros.push(tras.sql);
    valores.push(...tras.valores);
  }
  // C-PLAZO-PAPELES: «con plazo por vencer» = le quedan DIAS_PLAZO_POR_VENCER días o menos y todavía
  // no completa sus papeles (por el índice de estado y fecha); «vencido» = ya está en pausa.
  const plazo = c.req.query('plazo') ?? '';
  if (plazo === 'por_vencer')
    filtros.push(
      `pp.estado = 'en_plazo' AND pp.vence_en > datetime('now') AND pp.vence_en <= datetime('now', '+${DIAS_PLAZO_POR_VENCER} days')`,
    );
  else if (plazo === 'vencido')
    filtros.push(
      "(pp.estado = 'vencido' OR (pp.estado = 'en_plazo' AND pp.vence_en <= datetime('now')))",
    );
  else if (plazo === 'en_plazo')
    filtros.push("pp.estado = 'en_plazo' AND pp.vence_en > datetime('now')");
  // C-PERMISOS-FINOS: solo los de la zona (y los servicios) de trabajo de quien mira, en la consulta.
  const alc = alcanceObjetoSql(accesoDe(c), 'repartidor', 'u.id');
  if (alc.sql) {
    filtros.push(alc.sql.replace(/^ AND /, ''));
    valores.push(...alc.valores);
  }
  const { results } = await db
    .prepare(
      `SELECT u.id, u.nombre, u.correo, u.telefono, u.es_prueba, ${esGerenteSql('u.id')} AS es_gerente, d.codigo, d.zona_id AS zonaId, ${zonaRealSql('d', 'u')} IS NULL AS sin_zona,
        u.lugar_pais, u.lugar_estado, u.lugar_municipio, u.lugar_ciudad, u.lugar_id, u.lugar_lat, u.lugar_lng, u.creado_en AS creado, d.conectado, d.puntos, d.ubicacion_en AS visto, d.tipo,
        (SELECT COUNT(*) FROM pedidos p WHERE p.repartidor_id = u.id AND p.estado = 'entregado') AS entregas,
        (SELECT e.nombre || ' · ' || lu.nombre FROM miembros_equipo me JOIN equipos e ON e.id = me.equipo_id JOIN usuarios lu ON lu.id = e.lider_id WHERE me.usuario_id = u.id) AS equipo,
        x.vehiculo_tipo AS vehiculo, x.placa, x.seguro_vence, x.seguro_tumbite, x.licencia_vence, x.antecedentes,
        pp.estado AS plazo_estado, pp.vence_en AS plazo_vence
       FROM repartidores d JOIN usuarios u ON u.id = d.usuario_id LEFT JOIN repartidor_datos x ON x.usuario_id = d.usuario_id
       LEFT JOIN plazo_papeles pp ON pp.conductor_id = d.usuario_id
       WHERE ${filtros.join(' AND ')} ${ORDEN_MAS_NUEVO} LIMIT ?`,
    )
    .bind(...valores, POR_PAGINA + 1)
    .all<Record<string, unknown>>();
  const hayMas = results.length > POR_PAGINA;
  const pagina = results.slice(0, POR_PAGINA);
  // C-BARRA-ACTIVACION: «listo para recibir carreras» con la MISMA vista del reparto, una sola lectura
  // por página (nunca una por fila).
  const listos = await aptosDeVarios(
    db,
    pagina.map((r) => String(r.id)),
  );
  return c.json({
    repartidores: pagina.map((r) => ({
      id: String(r.id),
      listo: listos.has(String(r.id)),
      codigo: r.codigo ? String(r.codigo) : '',
      // C-LISTAS-MAS-NUEVO-ARRIBA: para «Nuevo hoy» en la lista.
      alta: r.creado ? String(r.creado) : null,
      nombre: String(r.nombre),
      correo: String(r.correo),
      telefono: String(r.telefono ?? ''),
      zonaId: String(r.zonaId),
      // C-REGISTRO-TODO-EL-PAIS: «Sin zona» solo si tampoco dijo dónde vive; si lo dijo, «En espera de
      // su ciudad», con su ciudad escrita.
      ...lugarDeLista(r),
      sinZona: Number(r.sin_zona) === 1 && !r.lugar_id,
      esPrueba: Number(r.es_prueba) === 1,
      // C-GERENTE-ZONA: el chulito azul del Gerente de Zona.
      esGerente: Number(r.es_gerente) === 1,
      conectado: Boolean(r.conectado),
      puntos: Number(r.puntos),
      tipo: String(r.tipo ?? 'independiente'),
      entregas: Number(r.entregas ?? 0),
      // C-ASIGNAR-EQUIPO: «Equipo · Gerente», o null si está suelto.
      equipo: r.equipo ? String(r.equipo) : null,
      visto: r.visto ? String(r.visto) : null,
      vehiculo: String(r.vehiculo ?? ''),
      placa: String(r.placa ?? ''),
      seguro: r.seguro_tumbite ? 'vigente' : estadoVencimiento(r.seguro_vence as string | null),
      licencia: estadoVencimiento(r.licencia_vence as string | null),
      antecedentes: String(r.antecedentes ?? 'pendiente'),
      // C-PLAZO-PAPELES: el estado de sus papeles y los días que le quedan (null = sin plazo).
      ...plazoDeFila(r.plazo_estado as string | null, r.plazo_vence as string | null),
    })),
    siguiente: hayMas ? cursorDe(pagina.at(-1)) : null,
    // C-SIN-ZONA-VISIBLE: cuántas cuentas reales siguen sin ciudad (el aviso del panel). Solo en la
    // primera página, para no repetir la cuenta al pasar de página.
    sinZona: despues
      ? null
      : Number(
          (
            await db
              .prepare(
                `SELECT COUNT(*) AS n FROM repartidores d JOIN usuarios u ON u.id = d.usuario_id
                  WHERE u.rol = 'repartidor' AND u.activo = 1 AND COALESCE(u.es_prueba, 0) = 0
                    AND ${zonaRealSql('d', 'u')} IS NULL AND u.lugar_id IS NULL`,
              )
              .first<{ n: number }>()
          )?.n ?? 0,
        ),
  });
});

/**
 * C-FICHA-SIN-CONTRADICCION (21 nov 2026, ficha del primer líder de El Vigía: decía «nada aprobado ni
 * plazo abierto» con el plazo abierto). El estado de arriba sale de la MISMA regla que reparte los
 * viajes (`conductores_elegibles`) y, si no recibe, dice el primer paso que le falta, en el orden en
 * que lo pide esa regla.
 */
export type FaltaParaViajes = ClaveFalta;
/**
 * C-QUE-TE-FALTA (23 nov 2026): la ficha dice lo que de verdad le falta (antes decía «Le falta registrar
 * su vehículo» con una moto guardada). Sale de la MISMA pieza que ve el conductor en Driver.
 */
export async function queLeFaltaParaViajes(
  db: D1Database,
  id: string,
  env?: Env,
): Promise<{ recibeViajes: boolean; falta: FaltaParaViajes | null; faltas: Falta[] }> {
  const r = await queTeFalta(db, id, env);
  return { recibeViajes: r.recibeViajes, falta: r.faltas[0]?.clave ?? null, faltas: r.faltas };
}

// C-APROBADOS-NO-ELEGIBLES (23 nov 2026, Richard): los conductores con vehículo aprobado que el reparto
// no tomaría aunque abran Driver, con su motivo. Solo lee; misma regla que el reparto.
superadmin.get('/admin/repartidores/no-elegibles', async (c) => {
  exigir(c, 'admin');
  const lista = await aprobadosNoElegibles(
    base(c),
    50,
    alcanceObjetoSql(accesoDe(c), 'repartidor', 'd.usuario_id'),
  );
  c.header('cache-control', 'private, no-store');
  return c.json({ conductores: lista.filter((x) => !x.esPrueba && !x.esRevisor) });
});

superadmin.get('/admin/repartidores/:id', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const id = c.req.param('id');
  await asegurarCodigoRepartidor(db, id);
  const r = await db
    .prepare(
      `SELECT u.id, u.nombre, u.correo, u.telefono, u.fecha_nacimiento, u.idioma, u.creado_en, u.correo_confirmado_en, u.telefono_verificado_en, u.activo, u.es_prueba,
        (SELECT p.estado FROM usuario_papeles p WHERE p.usuario_id = u.id AND p.papel = 'repartidor') AS estado_papel,
        d.codigo, d.zona_id, d.conectado, d.puntos, d.lat, d.lng, d.ubicacion_en, d.tipo, z.nombre AS ciudad
       FROM usuarios u JOIN repartidores d ON d.usuario_id = u.id LEFT JOIN zonas z ON z.id = d.zona_id WHERE u.id = ?`,
    )
    .bind(id)
    .first<Record<string, unknown>>();
  if (!r) throw new ErrorDatos('Ese repartidor no existe.', undefined, 404);
  const datos = await db
    .prepare('SELECT * FROM repartidor_datos WHERE usuario_id = ?')
    .bind(id)
    .first<FilaDatos>();
  const { results: entregas } = await db
    .prepare(
      `SELECT p.id, p.estado, p.creado_en AS fecha, p.entregado_en AS entregado, p.pago_repartidor AS gana, p.propina, p.moneda,
        p.distancia_km AS km, r.nombre AS restaurante
       FROM pedidos p JOIN restaurantes r ON r.id = p.restaurante_id WHERE p.repartidor_id = ? ORDER BY p.creado_en DESC LIMIT 50`,
    )
    .bind(id)
    .all();
  // C-MONEDA-RECORRIDO: lo ganado se suma por moneda (un repartidor puede trabajar en varias ciudades).
  const { results: porMoneda } = await db
    .prepare(
      `SELECT moneda, COUNT(*) AS entregas, COALESCE(SUM(pago_repartidor),0) AS ganado, COALESCE(SUM(propina),0) AS propinas
       FROM pedidos WHERE repartidor_id = ? AND estado = 'entregado' GROUP BY moneda`,
    )
    .bind(id)
    .all<{ moneda: string | null; entregas: number; ganado: number; propinas: number }>();
  // C-FICHA-TODOS-LOS-SERVICIOS (24 nov 2026): los viajes terminados (Moto, Carro, Envíos…) también
  // cuentan, por moneda: lo que le quedó al conductor es el total del viaje menos lo que se le cobró de
  // su reserva (comisión y tarifa de servicio). Por el índice de operaciones del conductor.
  const { results: porMonedaViajes } = await db
    .prepare(
      `SELECT COALESCE(q.moneda, 'USD') AS moneda, COUNT(*) AS viajes,
              COALESCE(SUM(COALESCE(v.total_final_centavos, q.total, 0)), 0) AS total,
              COALESCE(SUM((SELECT -l.monto FROM libro l
                             WHERE l.referencia = 'reserva_viaje:' || o.id || ':' || o.conductor_id || ':cobrada:reservado')), 0) AS cobrado
         FROM operaciones o JOIN viajes v ON v.operacion_id = o.id
         LEFT JOIN cotizaciones_viaje q ON q.id = v.cotizacion_id
        WHERE o.conductor_id = ? AND v.estado = 'terminado'
        GROUP BY 1`,
    )
    .bind(id)
    .all<{ moneda: string; viajes: number; total: number; cobrado: number }>();
  for (const v of porMonedaViajes) {
    const ganadoViajes = Math.max(0, Number(v.total) - Number(v.cobrado));
    const fila = porMoneda.find((x) => (x.moneda ?? 'USD') === v.moneda);
    if (fila) {
      fila.entregas = Number(fila.entregas) + Number(v.viajes);
      fila.ganado = Number(fila.ganado) + ganadoViajes;
    } else
      porMoneda.push({
        moneda: v.moneda,
        entregas: Number(v.viajes),
        ganado: ganadoViajes,
        propinas: 0,
      });
  }
  const enDolares = porMoneda.find((x) => (x.moneda ?? 'USD') === 'USD');
  // Su saldo prepago (el bolsillo «prepago» del libro, en la moneda de su país).
  const prepago = await (async () => {
    const { pais, moneda } = await paisDelRepartidor(db, id);
    return {
      monto: await saldoLibro(db, id, 'prepago', pais, moneda),
      moneda,
      pais,
      // C-FICHA-CARGAR-SALDO: lo máximo que se carga de una vez en su moneda (el mismo tope de la ruta).
      cargaMaxima: topesSaldoDe(moneda).cargaMaxima,
    };
  })();
  const saldo = await db
    .prepare('SELECT COALESCE(SUM(monto),0) AS s FROM movimientos WHERE usuario_id = ?')
    .bind(id)
    .first<{ s: number }>();
  const cal = await db
    .prepare(
      // F18: sin las notas que el cliente marcó como culpa del restaurante.
      // C-FICHA-TODOS-LOS-SERVICIOS: más las estrellas que le dieron los pasajeros en sus viajes.
      `SELECT AVG(e) AS p, COUNT(e) AS n FROM (
         SELECT c.estrellas_repartidor AS e FROM calificaciones c JOIN pedidos p ON p.id = c.pedido_id
          WHERE p.repartidor_id = ?1 AND COALESCE(c.culpa_restaurante, 0) = 0 AND c.estrellas_repartidor IS NOT NULL
         UNION ALL
         SELECT k.estrellas FROM operaciones o JOIN calificaciones_viaje k ON k.operacion_id = o.id AND k.de = 'pasajero'
          WHERE o.conductor_id = ?1)`,
    )
    .bind(id)
    .first<{ p: number | null; n: number }>();
  const { results: quejas } = await db
    .prepare(
      `SELECT t.id, t.asunto, t.estado, t.actualizado_en AS fecha FROM tickets t
       WHERE t.usuario_id = ? OR t.pedido_id IN (SELECT id FROM pedidos WHERE repartidor_id = ?) ORDER BY t.actualizado_en DESC LIMIT 30`,
    )
    .bind(id, id)
    .all();
  const kyc = await kycResumen(db, id);
  // C-ELOGIOS-MOTIVOS: elogios y motivos de las malas notas (estos solo los ve el equipo).
  const { results: etq } = await db
    .prepare(
      `SELECT tipo, etiqueta, COUNT(*) AS n FROM calificaciones_etiquetas
        WHERE repartidor_id = ? AND para = 'repartidor' GROUP BY tipo, etiqueta`,
    )
    .bind(id)
    .all<{ tipo: string; etiqueta: string; n: number }>();
  // C-GERENTE-ZONA: si tiene el cargo, la ficha lo dice y enlaza a Gerentes de Zona.
  const cargo = await cargoDeUsuario(db, id);
  return c.json({
    repartidor: {
      esGerente: Boolean(cargo),
      gerenteId: cargo?.id ?? null,
      kyc,
      // C-BONO-VISIBLE: el bono de bienvenida de su ciudad, entregado o con su motivo.
      bono: await bonoBienvenidaDe(db, id),
      elogios: resumenEtiquetas(
        'repartidor',
        'elogios',
        etq.filter((x) => x.tipo === 'elogio'),
      ),
      motivos: resumenEtiquetas(
        'repartidor',
        'motivos',
        etq.filter((x) => x.tipo === 'motivo'),
      ),
      id: String(r.id),
      codigo: String(r.codigo ?? ''),
      nombre: String(r.nombre),
      esPrueba: Number(r.es_prueba) === 1,
      correo: String(r.correo),
      // C-TELEFONO-E164: con el código del país, como se marca desde cualquier lado («+58 424-…»).
      telefono: telefonoParaMostrar(
        r.telefono ? String(r.telefono) : '',
        (await zonaRealDe(db, id))?.pais ?? null,
      ),
      // C-ID-DEL-PAIS: los ID que tuvo antes (siguen encontrándose en el buscador).
      codigosAnteriores: (
        await db
          .prepare(
            'SELECT codigo FROM codigos_repartidor_anteriores WHERE usuario_id = ? ORDER BY cambiado_en',
          )
          .bind(id)
          .all<{ codigo: string }>()
      ).results.map((x) => x.codigo),
      fechaNacimiento: r.fecha_nacimiento ? String(r.fecha_nacimiento) : null,
      idioma: String(r.idioma),
      alta: String(r.creado_en),
      correoConfirmado: Boolean(r.correo_confirmado_en),
      // C-CELULAR-VERIFICADO: el chulito verde junto al celular en la ficha.
      telefonoVerificado: Boolean(r.telefono_verificado_en),
      correoEstado: await estadoCorreoDe(db, id),
      historialCorreo: await historialCorreoDe(db, id),
      // C-CUENTA-UNICA-SUSPENSION: con el papel de conductor suspendido, la ficha lo dice y ofrece
      // «Reactivar» (que lo devuelve), aunque la persona siga pudiendo pedir.
      activo: Number(r.activo ?? 1) === 1 && r.estado_papel !== 'suspendido',
      papelSuspendido: r.estado_papel === 'suspendido',
      // C-SIN-ZONA-VISIBLE: sin ciudad real se dice «sin zona» (nunca la ciudad por defecto de la tabla).
      ...(await (async () => {
        const real = await zonaRealDe(db, id);
        // C-REGISTRO-TODO-EL-PAIS: dónde vive y, sin ciudad real, «en espera de su ciudad».
        const lugar = (await leerLugar(db, id))?.lugar ?? null;
        return {
          ciudad: real ? real.nombre : '',
          sinZona: !real && !lugar,
          enEspera: !real && Boolean(lugar),
          lugar,
          lugarEscrito: lugar ? lugarEscrito(lugar) : null,
        };
      })()),
      tipo: String(r.tipo),
      conectado: Boolean(r.conectado),
      // C-EN-LINEA-DE-VERDAD (21 nov 2026): «En línea» solo si de verdad puede recibir viajes (un
      // servicio aprobado, o su plazo de papeles abierto, con su vehículo). Conectado sin nada de eso
      // la ficha lo dice: «Conectado, todavía no recibe viajes».
      ...(await queLeFaltaParaViajes(db, id, c.env)),
      // C-QUE-TE-FALTA: los vehículos de verdad (la tabla `vehiculos`), no los datos viejos de reparto.
      vehiculos: (
        await db
          .prepare(
            `SELECT v.id, v.tipo, v.marca, v.modelo, v.anio, v.color, v.placa, v.placa_estado AS placaEstado,
                    v.plazas, v.carroceria, v.estado, v.motivo, (r.vehiculo_activo_id = v.id) AS activo
               FROM vehiculos v LEFT JOIN repartidores r ON r.usuario_id = v.conductor_id
              WHERE v.conductor_id = ? AND v.estado != 'retirado' ORDER BY v.creado_en`,
          )
          .bind(id)
          .all<Record<string, string | number | null>>()
      ).results.map((v) => ({ ...v, activo: Number(v.activo) === 1 })),
      // C-FICHA-VEHICULO-EQUIPO: las fotos y papeles vigentes de cada vehículo (para verlos y cambiarlos).
      documentosVehiculo: (
        await db
          .prepare(
            `SELECT d.id, d.vehiculo_id AS vehiculoId, d.tipo, d.estado, d.vence_en AS venceEn
               FROM vehiculo_documentos d JOIN vehiculos v ON v.id = d.vehiculo_id
              WHERE v.conductor_id = ? AND v.estado != 'retirado' AND d.estado != 'reemplazado'
              ORDER BY d.creado_en LIMIT 100`,
          )
          .bind(id)
          .all<{
            id: string;
            vehiculoId: string;
            tipo: string;
            estado: string;
            venceEn: string | null;
          }>()
      ).results,
      // C-FICHA-SIN-CONTRADICCION: la línea que lidera (o a la que pertenece), aparte del contrato.
      linea: await db
        .prepare(
          `SELECT e.nombre, CASE WHEN e.lider_id = ?1 THEN 'lider' ELSE 'miembro' END AS rol
             FROM equipos e JOIN lineas l ON l.equipo_id = e.id
            WHERE e.lider_id = ?1 OR e.id = (SELECT equipo_id FROM miembros_equipo WHERE usuario_id = ?1)
            LIMIT 1`,
        )
        .bind(id)
        .first<{ nombre: string; rol: 'lider' | 'miembro' }>(),
      puntos: Number(r.puntos),
      ubicacion:
        r.lat != null && r.lng != null
          ? {
              lat: Number(r.lat),
              lng: Number(r.lng),
              cuando: r.ubicacion_en ? String(r.ubicacion_en) : null,
            }
          : null,
      datos: aDatos(datos),
      entregas: porMoneda.reduce((s, x) => s + Number(x.entregas), 0),
      // En dólares (como siempre); las demás monedas van aparte en «porMoneda», nunca sumadas.
      ganado: Number(enDolares?.ganado ?? 0),
      propinas: Number(enDolares?.propinas ?? 0),
      porMoneda: porMoneda.map((x) => ({
        moneda: x.moneda ?? 'USD',
        entregas: Number(x.entregas),
        ganado: Number(x.ganado),
        propinas: Number(x.propinas),
      })),
      // Saldo de la billetera de Stripe (solo pedidos con tarjeta: dólares).
      saldo: Number(saldo?.s ?? 0),
      // C-FICHA-TODOS-LOS-SERVICIOS: su saldo prepago, con el que paga las comisiones.
      saldoPrepago: prepago,
      calificacion: cal?.p == null ? null : Math.round(cal.p * 10) / 10,
      calificaciones: Number(cal?.n ?? 0),
      historial: entregas,
      quejas,
    },
  });
});

const esquemaRevision = z.object({
  tipo: z.enum(['independiente', 'empleado']).optional(),
  antecedentes: z.enum(['pendiente', 'aprobado', 'rechazado']).optional(),
  seguroTumbite: z.boolean().optional(),
});

/** El superadmin marca la verificación de antecedentes y si el repartidor va con el seguro de Divoox. */
superadmin.patch('/admin/repartidores/:id', async (c) => {
  exigir(c, 'admin');
  const d = await leerCuerpo(c, esquemaRevision);
  const db = base(c);
  const id = c.req.param('id');
  const existe = await db
    .prepare("SELECT 1 FROM usuarios WHERE id = ? AND rol = 'repartidor'")
    .bind(id)
    .first();
  if (!existe) throw new ErrorDatos('Ese repartidor no existe.', undefined, 404);
  await db.prepare(ALTA_REPARTIDOR).bind(id).run();
  await asegurarCodigoRepartidor(db, id);
  if (d.tipo)
    await db
      .prepare('UPDATE repartidores SET tipo = ? WHERE usuario_id = ?')
      .bind(d.tipo, id)
      .run();
  await db.prepare('INSERT OR IGNORE INTO repartidor_datos (usuario_id) VALUES (?)').bind(id).run();
  if (d.antecedentes)
    await db
      .prepare(
        "UPDATE repartidor_datos SET antecedentes = ?, antecedentes_fecha = datetime('now') WHERE usuario_id = ?",
      )
      .bind(d.antecedentes, id)
      .run();
  if (d.seguroTumbite !== undefined)
    await db
      .prepare('UPDATE repartidor_datos SET seguro_tumbite = ? WHERE usuario_id = ?')
      .bind(d.seguroTumbite ? 1 : 0, id)
      .run();
  return c.json({ ok: true });
});

// ───────────────────────── Superadmin: clientes ─────────────────────────

superadmin.get('/admin/clientes', async (c) => {
  exigir(c, 'admin');
  const zona = c.req.query('zona') ?? '';
  const q = (c.req.query('q') ?? '').trim();
  const despues = c.req.query('despues') ?? '';
  const filtros: string[] = ["u.rol = 'cliente'", 'u.activo = 1'];
  const valores: unknown[] = [];
  const cuentas = sqlFiltroCuentas(c.req.query('cuentas'));
  if (cuentas) filtros.push(cuentas);
  // C-CODIGO-LLEGA: «Celular sin verificar» (la misma condición del contador y del envío a todos).
  if (c.req.query('celular') === 'sin_verificar') filtros.push(`(${SQL_SIN_VERIFICAR})`);
  if (zona) {
    filtros.push('u.zona_id = ?');
    valores.push(zona);
  }
  if (q) {
    if (q.includes('@')) {
      filtros.push('u.correo = ?');
      valores.push(q.toLowerCase());
    } else if (/^[+\d][\d\s()-]{5,}$/.test(q)) {
      filtros.push('u.telefono LIKE ?');
      valores.push(`${q.replace(/[^\d+]/g, '')}%`);
    } else if (/^[0-9a-f]{8}-/.test(q)) {
      filtros.push('u.id = ?');
      valores.push(q);
    } else {
      filtros.push('u.nombre LIKE ?');
      valores.push(`${q}%`);
    }
  }
  const tras = despuesPorFecha(despues);
  if (tras) {
    filtros.push(tras.sql);
    valores.push(...tras.valores);
  }
  // C-PERMISOS-FINOS: solo los clientes de su alcance (regla en `condCliente`), en la consulta.
  const alc = alcanceObjetoSql(accesoDe(c), 'cliente', 'u.id');
  if (alc.sql) {
    filtros.push(alc.sql.replace(/^ AND /, ''));
    valores.push(...alc.valores);
  }
  const { results } = await base(c)
    .prepare(
      `SELECT u.id, u.nombre, u.correo, u.telefono, u.zona_id AS zonaId, u.creado_en AS alta, u.es_prueba,
              u.telefono_verificado_en, u.correo_confirmado_en,
              ${esGerenteSql('u.id')} AS es_gerente
       FROM usuarios u WHERE ${filtros.join(' AND ')} ${ORDEN_MAS_NUEVO} LIMIT ?`,
    )
    .bind(...valores, POR_PAGINA + 1)
    .all<Record<string, unknown>>();
  const hayMas = results.length > POR_PAGINA;
  const pagina = results
    .slice(0, POR_PAGINA)
    .map(
      ({
        es_prueba,
        es_gerente,
        telefono_verificado_en,
        correo_confirmado_en,
        ...r
      }): Record<string, unknown> => ({
        ...r,
        esPrueba: Number(es_prueba) === 1,
        esGerente: Number(es_gerente) === 1,
        // C-CELULAR-VERIFICADO: chulito verde o «Sin verificar» junto al celular y el correo.
        telefonoVerificado: Boolean(telefono_verificado_en),
        correoConfirmado: Boolean(correo_confirmado_en),
      }),
    );
  return c.json({
    clientes: pagina,
    siguiente: hayMas ? cursorDe(pagina.at(-1)) : null,
  });
});

/** C-FICHA-CLIENTE-SALDO: el regalo de bienvenida de un cliente (la misma pieza que la lista). */
async function bonoDeUnCliente(db: D1Database, id: string) {
  const f = await db
    .prepare(`SELECT ${COLUMNAS_BONO_SQL('+0 minutes')} FROM usuarios u WHERE u.id = ?`)
    .bind(id)
    .first<FilaBono>();
  return f ? ((await bonosDeClientes(db, [f])).get(id) ?? null) : null;
}

superadmin.get('/admin/clientes/:id', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const id = c.req.param('id');
  const u = await db
    .prepare(
      `SELECT u.id, u.nombre, u.correo, u.telefono, u.fecha_nacimiento, u.idioma, u.creado_en, u.correo_confirmado_en, u.telefono_verificado_en, u.zona_id, u.activo, u.es_prueba, z.nombre AS ciudad, u.lugar_ciudad
       FROM usuarios u LEFT JOIN zonas z ON z.id = u.zona_id WHERE u.id = ? AND u.rol = 'cliente'`,
    )
    .bind(id)
    .first<Record<string, unknown>>();
  if (!u) throw new ErrorDatos('Ese cliente no existe.', undefined, 404);
  const { results: compras } = await db
    .prepare(
      `SELECT p.id, p.estado, p.total, p.moneda, p.creado_en AS fecha, p.direccion, r.nombre AS restaurante, ur.nombre AS repartidor, d.codigo AS repartidorCodigo
       FROM pedidos p JOIN restaurantes r ON r.id = p.restaurante_id LEFT JOIN usuarios ur ON ur.id = p.repartidor_id
       LEFT JOIN repartidores d ON d.usuario_id = p.repartidor_id
       WHERE p.cliente_id = ? AND p.estado <> 'pago_pendiente' ORDER BY p.creado_en DESC LIMIT 100`,
    )
    .bind(id)
    .all();
  // C-MONEDA-RECORRIDO: lo gastado, por moneda (nunca se suman dólares con pesos).
  const { results: gastos } = await db
    .prepare(
      "SELECT moneda, COUNT(*) AS n, COALESCE(SUM(total),0) AS gastado FROM pedidos WHERE cliente_id = ? AND estado = 'entregado' GROUP BY moneda",
    )
    .bind(id)
    .all<{ moneda: string | null; n: number; gastado: number }>();
  const { results: quejas } = await db
    .prepare(
      'SELECT id, asunto, estado, actualizado_en AS fecha FROM tickets WHERE usuario_id = ? ORDER BY actualizado_en DESC LIMIT 30',
    )
    .bind(id)
    .all();
  // C-CALIFICA-CLIENTE: lo que dicen los repartidores de este cliente (solo lo ve soporte).
  const notas = await db
    .prepare(
      'SELECT AVG(estrellas) AS promedio, COUNT(*) AS n FROM calificaciones_cliente WHERE cliente_id = ?',
    )
    .bind(id)
    .first<{ promedio: number | null; n: number }>();
  const { results: ultimasNotas } = await db
    .prepare(
      'SELECT pedido_id AS pedidoId, estrellas, motivo, comentario, creado_en AS fecha FROM calificaciones_cliente WHERE cliente_id = ? ORDER BY creado_en DESC LIMIT 10',
    )
    .bind(id)
    .all();
  return c.json({
    cliente: {
      id: String(u.id),
      nombre: String(u.nombre),
      esPrueba: Number(u.es_prueba) === 1,
      correo: String(u.correo),
      telefono: String(u.telefono ?? ''),
      fechaNacimiento: u.fecha_nacimiento ? String(u.fecha_nacimiento) : null,
      idioma: String(u.idioma),
      alta: String(u.creado_en),
      correoConfirmado: Boolean(u.correo_confirmado_en),
      // C-CELULAR-VERIFICADO: el chulito verde junto al celular en la ficha.
      telefonoVerificado: Boolean(u.telefono_verificado_en),
      // C-CORREGIR-CORREO: confirmado, sin confirmar o rebotado (el buzón no existe o está bloqueado).
      correoEstado: await estadoCorreoDe(db, id),
      historialCorreo: await historialCorreoDe(db, id),
      activo: Number(u.activo ?? 1) === 1,
      // C-FICHA-CIUDAD-REAL (3 dic 2026, Gerencia): como el tablero de Clientes, la ciudad real que dio
      // al registrarse aunque todavía no tenga servicio («Caja Seca · sin servicio»); nunca una raya.
      ciudad: u.ciudad ? String(u.ciudad) : u.lugar_ciudad ? String(u.lugar_ciudad) : null,
      sinServicio: !u.ciudad && Boolean(u.lugar_ciudad),
      notaRepartidores: {
        promedio: notas?.promedio == null ? null : Math.round(Number(notas.promedio) * 10) / 10,
        cuantas: Number(notas?.n ?? 0),
        ultimas: ultimasNotas,
      },
      pedidos: gastos.reduce((s, x) => s + Number(x.n), 0),
      gastado: Number(gastos.find((x) => (x.moneda ?? 'USD') === 'USD')?.gastado ?? 0),
      gastadoPorMoneda: gastos.map((x) => ({
        moneda: x.moneda ?? 'USD',
        monto: Number(x.gastado),
      })),
      compras,
      quejas,
      // C-FICHA-CLIENTE-SALDO: su regalo de bienvenida, igual que en la lista de clientes nuevos.
      bono: await bonoDeUnCliente(db, id),
    },
  });
});

/** Estado de la verificación de identidad para mostrar en las fichas (sin las fotos). */
async function kycResumen(db: D1Database, usuarioId: string) {
  const k = await db
    .prepare('SELECT estado, enviado_en, revisado_en FROM kyc WHERE usuario_id = ?')
    .bind(usuarioId)
    .first<{ estado: string; enviado_en: string | null; revisado_en: string | null }>();
  return {
    usuarioId,
    estado: k?.estado ?? 'sin_enviar',
    enviadoEn: k?.enviado_en ?? null,
    revisadoEn: k?.revisado_en ?? null,
  };
}

// ───────────────────────── Superadmin: pedidos en curso ─────────────────────────

/**
 * «Pedidos en curso»: los pedidos y viajes de un estado (Vivos · Cerrados · Todos), una ciudad y un
 * servicio, de a 50 con «Cargar más» (paginación por clave). Lo escrito se busca con la misma pieza del buscador de
 * arriba (C-BUSCADOR-SERIO): un código encuentra el pedido aunque esté cerrado o en otra ciudad.
 */
superadmin.get('/admin/pedidos', async (c) => {
  exigir(c, 'admin');
  // C-MONITOREO-SERVICIOS: pedidos y viajes juntos, con pestaña de servicio y sus contadores.
  const lista = await listarMonitoreo(base(c), {
    ...parametrosLista((k) => c.req.query(k)),
    // C-PERMISOS-FINOS: solo los pedidos y viajes de la zona de trabajo de quien mira.
    alcance: alcancePedidos(c),
    dentroViaje: await alcanceViajes(c),
  });
  // C-RASTREO-VIVO: la marca «detenido» o «sin señal» de cada vivo (solo lectura, por llave).
  return c.json({ ...lista, pedidos: await conDetenidos(base(c), lista.pedidos) });
});

/** C-MONITOREO-SERVICIOS: vivos y en problemas de cada pestaña (lecturas acotadas, solo lectura). */
superadmin.get('/admin/pedidos/contadores', async (c) => {
  exigir(c, 'admin');
  // C-PERMISOS-FINOS: los números cuentan solo lo de la zona y los servicios de quien mira.
  return c.json(
    await contadoresMonitoreo(base(c), (c.req.query('zona') ?? '').slice(0, 60), {
      alcance: alcancePedidos(c),
      dentroViaje: await alcanceViajes(c),
    }),
  );
});

/**
 * C-CIERRES-A-LA-VISTA (7 dic 2026): qué pasó con los viajes de los últimos días (completados, quién
 * canceló y en qué momento, sin conductor, «no se presentó») para la ciudad y el servicio elegidos.
 */
superadmin.get('/admin/pedidos/cierres', async (c) => {
  exigir(c, 'admin');
  const dias = Number(c.req.query('dias') ?? 7);
  const servicio = c.req.query('servicio') ?? 'todos';
  return c.json(
    await resumenCierresViajes(base(c), {
      zona: (c.req.query('zona') ?? '').slice(0, 60),
      dias: [1, 7, 30].includes(dias) ? dias : 7,
      servicio: esServicioMonitoreo(servicio) ? servicio : 'todos',
      dentroViaje: await alcanceViajes(c),
    }),
  );
});

// ───────────────────────── Superadmin: ficha del pedido ─────────────────────────

/**
 * C-FICHA-OPERACION (15 nov 2026): la ficha completa del pedido (línea de tiempo única, tiempos
 * contra lo previsto, dónde compró y dónde entregó con sus fotos, cierre y cobro). Solo lectura.
 */
superadmin.get('/admin/pedidos/:id', async (c) => {
  exigir(c, 'admin');
  return c.json({ pedido: await fichaPedido(base(c), c.req.param('id')) });
});

/** Soporte autoriza entregar sin la comprobación del GPS; queda quién y cuándo en la bitácora. */
superadmin.post('/admin/pedidos/:id/autorizar-ubicacion', async (c) => {
  const u = exigir(c, 'admin');
  const db = base(c);
  const id = c.req.param('id');
  const r = await db
    .prepare(
      "UPDATE excepciones_ubicacion SET autorizado_en = datetime('now'), autorizado_por = ? WHERE pedido_id = ? AND autorizado_en IS NULL",
    )
    .bind(u.nombre, id)
    .run();
  if (!r.meta.changes)
    throw new ErrorDatos('Este pedido no tiene una excepción pendiente.', undefined, 409);
  await anotarEvento(db, id, 'ubicacion_autorizada', u.nombre);
  return c.json({ ok: true });
});

// ───────────────────────── Superadmin: dinero vigilado ─────────────────────────

/** Las conciliaciones de los últimos días; con ?dia= se vuelve a calcular ese día. */
superadmin.get('/admin/conciliacion', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const dia = c.req.query('dia');
  if (dia && /^\d{4}-\d{2}-\d{2}$/.test(dia)) await conciliar(db, dia);
  const { results } = await db
    .prepare(
      `SELECT c.*, EXISTS (SELECT 1 FROM conciliacion_excepciones e WHERE e.dia = c.dia AND e.pedidos = c.pedidos
         AND e.vendido = c.vendido AND e.detalle = c.detalle) AS excusado
       FROM conciliaciones c ORDER BY c.dia DESC LIMIT 14`,
    )
    .all<Record<string, unknown>>();
  return c.json({
    conciliaciones: results.map((r) => ({
      dia: String(r.dia),
      pedidos: Number(r.pedidos),
      vendido: Number(r.vendido),
      capturado: Number(r.capturado),
      devuelto: Number(r.devuelto),
      abonado: Number(r.abonado),
      retirado: Number(r.retirado),
      cuadra: Number(r.cuadra) === 1,
      // C-DINERO-30-DIAS (NXT-1): el día no cuadra pero tiene su excepción con motivo.
      excusado: Number(r.excusado) === 1,
      detalle: JSON.parse(String(r.detalle ?? '{}')) as Record<string, unknown>,
    })),
  });
});

/**
 * Apple Pay y Google Pay en la web: Stripe exige registrar el dominio una vez. Se hace desde aquí
 * con la llave del servidor (nunca desde el navegador).
 */
superadmin.post('/admin/stripe/dominio', async (c) => {
  exigir(c, 'admin');
  const { dominio } = await leerCuerpo(
    c,
    z.object({
      dominio: z
        .string()
        .trim()
        .regex(/^[a-z0-9.-]+\.[a-z]{2,}$/i),
    }),
  );
  const stripe = crearStripe(c.env.STRIPE_SECRET_KEY);
  if (!stripe)
    throw new ErrorDatos(
      'Los pagos todavía no están activados. Te avisamos muy pronto.',
      undefined,
      422,
    );
  const r = await stripe.post<{
    id: string;
    apple_pay?: { status?: string };
    google_pay?: { status?: string };
  }>('/payment_method_domains', { domain_name: dominio });
  return c.json({
    ok: true,
    id: r.id,
    applePay: r.apple_pay?.status ?? 'desconocido',
    googlePay: r.google_pay?.status ?? 'desconocido',
  });
});

// ───────────────────────── Superadmin: ficha del restaurante ─────────────────────────

superadmin.get('/admin/restaurantes/:id', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const id = c.req.param('id');
  const r = await db
    .prepare(
      `SELECT r.*, u.nombre AS dueno_cuenta, u.correo AS dueno_cuenta_correo, u.telefono AS dueno_cuenta_telefono, u.telefono_verificado_en AS dueno_telefono_verificado_en, u.correo_confirmado_en AS dueno_correo_confirmado_en, z.nombre AS ciudad, z.moneda AS zona_moneda
       FROM restaurantes r JOIN usuarios u ON u.id = r.dueno_id LEFT JOIN zonas z ON z.id = r.zona_id WHERE r.id = ?`,
    )
    .bind(id)
    .first<Record<string, unknown>>();
  if (!r) throw new ErrorDatos('Ese restaurante no existe.', undefined, 404);
  const empresa = await db
    .prepare('SELECT * FROM restaurante_empresa WHERE restaurante_id = ?')
    .bind(id)
    .first<FilaEmpresa>();
  const menu = await db
    .prepare(
      'SELECT COUNT(*) AS n, SUM(CASE WHEN disponible = 1 THEN 1 ELSE 0 END) AS disponibles FROM platos WHERE restaurante_id = ? AND eliminado = 0',
    )
    .bind(id)
    .first<{ n: number; disponibles: number | null }>();
  const ventas = await db
    .prepare(
      `SELECT COUNT(*) AS n, COALESCE(SUM(subtotal),0) AS ventas, COALESCE(SUM(comision),0) AS comision
       FROM pedidos WHERE restaurante_id = ? AND estado = 'entregado' AND creado_en >= datetime('now','-30 days') AND moneda = ?`,
    )
    // C-MONEDA-RECORRIDO: las cifras en la moneda del restaurante, sin mezclar otras.
    .bind(id, String(r.zona_moneda ?? 'USD'))
    .first<{ n: number; ventas: number; comision: number }>();
  const cal = await db
    .prepare(
      'SELECT AVG(c.estrellas_restaurante) AS p, COUNT(c.estrellas_restaurante) AS n FROM calificaciones c JOIN pedidos p ON p.id = c.pedido_id WHERE p.restaurante_id = ?',
    )
    .bind(id)
    .first<{ p: number | null; n: number }>();
  const { results: pedidos } = await db
    .prepare(
      "SELECT p.id, p.estado, p.total, p.moneda, p.creado_en AS fecha, u.nombre AS cliente FROM pedidos p JOIN usuarios u ON u.id = p.cliente_id WHERE p.restaurante_id = ? AND p.estado <> 'pago_pendiente' ORDER BY p.creado_en DESC LIMIT 30",
    )
    .bind(id)
    .all();
  const { results: quejas } = await db
    .prepare(
      `SELECT t.id, t.asunto, t.estado, t.actualizado_en AS fecha FROM tickets t
       WHERE t.pedido_id IN (SELECT id FROM pedidos WHERE restaurante_id = ?) OR t.usuario_id = ? ORDER BY t.actualizado_en DESC LIMIT 30`,
    )
    .bind(id, String(r.dueno_id))
    .all();
  const kyc = await kycResumen(db, String(r.dueno_id));
  return c.json({
    restaurante: {
      kyc,
      id: String(r.id),
      // C-CORREGIR-CORREO: la cuenta del dueño (para corregir su correo desde la ficha).
      duenoId: String(r.dueno_id),
      duenoActivo: await db
        .prepare('SELECT activo FROM usuarios WHERE id = ?')
        .bind(String(r.dueno_id))
        .first<{ activo: number }>()
        .then((x) => Number(x?.activo ?? 1) === 1),
      correoEstado: await estadoCorreoDe(db, String(r.dueno_id)),
      historialCorreo: await historialCorreoDe(db, String(r.dueno_id)),
      nombre: String(r.nombre),
      categoria: String(r.categoria ?? ''),
      direccion: String(r.direccion ?? ''),
      telefono: String(r.telefono ?? ''),
      ciudad: r.ciudad ? String(r.ciudad) : String(r.zona_id),
      plan: String(r.plan),
      estado: String(r.estado),
      abierto: Boolean(r.abierto),
      alta: String(r.creado_en),
      cuenta: {
        nombre: String(r.dueno_cuenta),
        correo: String(r.dueno_cuenta_correo),
        telefono: String(r.dueno_cuenta_telefono ?? ''),
        // C-CELULAR-VERIFICADO: chulito verde o «Sin verificar» junto al celular y el correo del dueño.
        telefonoVerificado: Boolean(r.dueno_telefono_verificado_en),
        correoConfirmado: Boolean(r.dueno_correo_confirmado_en),
      },
      empresa: aEmpresa(empresa),
      platos: Number(menu?.n ?? 0),
      platosDisponibles: Number(menu?.disponibles ?? 0),
      moneda: String(r.zona_moneda ?? 'USD'),
      pedidos30: Number(ventas?.n ?? 0),
      ventas30: Number(ventas?.ventas ?? 0),
      comision30: Number(ventas?.comision ?? 0),
      calificacion: cal?.p == null ? null : Math.round(cal.p * 10) / 10,
      calificaciones: Number(cal?.n ?? 0),
      ultimosPedidos: pedidos,
      quejas,
    },
  });
});

// ───────────────────────── Superadmin: acciones sobre pedidos y cuentas (auditoría final, punto 26) ─────────────────────────

/** Cancelar un pedido vivo y devolverle el dinero al cliente (anulación o reembolso, según esté el cobro). */
superadmin.post('/admin/pedidos/:id/cancelar', async (c) => {
  const u = exigir(c, 'admin');
  const { motivo } = await leerCuerpo(
    c,
    z.object({ motivo: z.string().trim().min(3, { error: 'Escribe el motivo.' }).max(300) }),
  );
  const db = base(c);
  const id = c.req.param('id');
  const ok = await cancelarConReembolso(c.env, db, id, {
    desde: ['pago_pendiente', 'pagado', 'aceptado', 'listo', 'en_camino'],
    actorId: u.id,
  });
  if (!ok) throw new ErrorDatos('Este pedido ya no se puede cancelar.', undefined, 409);
  await anotarEvento(db, id, 'cancelado_por_soporte', motivo);
  // C-AVISOS-COMIDA: cliente, restaurante y conductor se enteran (antes, nadie).
  await avisarPasoComida(c.env, db, id, 'cancelado_soporte');
  return c.json({ ok: true });
});

/** Quitarle el pedido al repartidor asignado: vuelve a la fila y se ofrece a otro. */
superadmin.post('/admin/pedidos/:id/soltar-repartidor', async (c) => {
  exigir(c, 'admin');
  const { motivo } = await leerCuerpo(
    c,
    z.object({ motivo: z.string().trim().max(300).default('') }),
  );
  const db = base(c);
  const id = c.req.param('id');
  const f = await db
    .prepare(
      "SELECT repartidor_id, estado FROM pedidos WHERE id = ? AND estado IN ('aceptado','listo')",
    )
    .bind(id)
    .first<{ repartidor_id: string | null; estado: string }>();
  if (!f?.repartidor_id)
    throw new ErrorDatos('Este pedido no tiene repartidor asignado o ya salió.', undefined, 409);
  // C-AVISOS-COMIDA: el conductor sabe que soporte le quitó el pedido.
  if (await soltarPedido(db, id, f.repartidor_id, `soporte: ${motivo}`))
    await avisarPasoComida(c.env, db, id, 'soltado_soporte', f.repartidor_id);
  await anotarEvento(db, id, 'repartidor_quitado_por_soporte', motivo);
  return c.json({ ok: true });
});

/** Suspender o reactivar una cuenta (cliente o repartidor). Suspendida: sus sesiones mueren y no puede entrar. */
superadmin.patch('/admin/usuarios/:id', async (c) => {
  const admin = exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z.object({
      activo: z.boolean(),
      motivo: z.string().trim().max(300).default(''),
      // C-IDENTIDAD-UNICA: cerrada por mala conducta: su correo y su teléfono no vuelven a entrar.
      malaConducta: z.boolean().default(false),
      // C-CUENTA-UNICA-SUSPENSION: por qué. Fraude o seguridad suspenden a la persona entera (y sus
      // restaurantes); papeles vencidos, solo el papel de conductor (sigue pudiendo pedir).
      // Sin tipo (panel viejo): a un conductor se le suspende solo el papel de conductor, lo más
      // seguro (nunca le quita la cuenta de cliente por un descuido); a los demás, como siempre.
      motivoTipo: z.enum(['fraude', 'seguridad', 'papeles', 'otro']).optional(),
    }),
  );
  const db = base(c);
  const id = c.req.param('id');
  const u = await db
    .prepare(
      "SELECT id, rol, correo, telefono FROM usuarios WHERE id = ? AND rol IN ('cliente','repartidor','restaurante')",
    )
    .bind(id)
    .first<{ id: string; rol: string; correo: string; telefono: string | null }>();
  if (!u) throw new ErrorDatos('Esa cuenta no existe.', undefined, 404);
  const motivoTipo = d.motivoTipo ?? (u.rol === 'repartidor' ? 'papeles' : 'otro');
  // C-CUENTA-UNICA-SUSPENSION: los papeles vencidos de un conductor suspenden solo ese papel.
  if (!d.activo && motivoTipo === 'papeles' && !d.malaConducta) {
    if (u.rol !== 'repartidor')
      throw new ErrorDatos('Solo un conductor se suspende por papeles.', 'motivoTipo', 422);
    await suspenderPapelConductor(db, id, d.motivo);
    console.warn('papel de conductor suspendido por soporte', id, d.motivo);
    return c.json({ activo: true, papelConductor: 'suspendido' });
  }
  // Un restaurante (cuenta de negocio) suspendido por fraude o seguridad arrastra a su dueño.
  const duenoDelNegocio =
    !d.activo && (motivoTipo === 'fraude' || motivoTipo === 'seguridad' || d.malaConducta)
      ? await db
          .prepare('SELECT persona_id FROM duenos_negocio WHERE negocio_id = ?')
          .bind(id)
          .first<{ persona_id: string }>()
      : null;
  if (!d.activo && d.malaConducta) {
    if (d.motivo.length < 5)
      throw new ErrorDatos('Escribe el motivo de la mala conducta.', 'motivo');
    const tel = telefonoCanonico(u.telefono);
    await db.batch([
      db
        .prepare(
          "INSERT OR IGNORE INTO bloqueos_identidad (tipo, valor, usuario_origen, motivo, creado_por) VALUES ('correo', ?, ?, ?, ?)",
        )
        .bind(correoCanonico(u.correo), id, d.motivo, admin.id),
      ...(tel
        ? [
            db
              .prepare(
                "INSERT OR IGNORE INTO bloqueos_identidad (tipo, valor, usuario_origen, motivo, creado_por) VALUES ('telefono', ?, ?, ?, ?)",
              )
              .bind(tel, id, d.motivo, admin.id),
          ]
        : []),
      // C-KYC-AUTO: su cara queda en la lista para reconocerla si vuelve con otro correo.
      db.prepare('UPDATE huellas_caras SET mala_conducta = 1 WHERE usuario_id = ?').bind(id),
    ]);
  }
  const fraude = motivoTipo === 'fraude' || motivoTipo === 'seguridad' || d.malaConducta;
  const personas = duenoDelNegocio ? [id, duenoDelNegocio.persona_id] : [id];
  await db.batch([
    ...personas.map((p) =>
      db.prepare('UPDATE usuarios SET activo = ? WHERE id = ?').bind(d.activo ? 1 : 0, p),
    ),
    ...(d.activo
      ? // Vuelven también los restaurantes que cayeron por la suspensión de esta persona (solo esos).
        [...sentenciasReactivarPapeles(db, id), ...sentenciasReactivarNegociosDe(db, id)]
      : personas.flatMap((p) => [
          db.prepare('DELETE FROM sesiones WHERE usuario_id = ?').bind(p),
          db.prepare('UPDATE repartidores SET conectado = 0 WHERE usuario_id = ?').bind(p),
          etiquetarDesconexion(db, p, 'cuenta_suspendida', 'equipo'),
          // La persona suspendida por fraude o seguridad pierde también sus restaurantes.
          ...(fraude ? sentenciasSuspenderNegociosDe(db, p) : []),
        ])),
  ]);
  console.warn(`cuenta ${d.activo ? 'reactivada' : 'suspendida'} por soporte`, id, d.motivo);
  return c.json({ activo: d.activo });
});

/**
 * C-CUENTA-UNICA-UNIR (24 nov 2026): unir dos cuentas de la misma persona (una de conductor y una de
 * cliente con correos distintos). Nunca se unen solas: el equipo mira la revisión y confirma.
 */
const esquemaUnir = z.object({
  conductorId: z.string().trim().min(1).max(80),
  clienteId: z.string().trim().min(1).max(80),
});
// Revisar es un POST a propósito: solo el equipo central (con permiso de cambiar) mira dos cuentas juntas.
superadmin.post('/admin/cuentas/unir/revisar', async (c) => {
  exigir(c, 'admin');
  const d = await leerCuerpo(c, esquemaUnir);
  return c.json(await revisarUnion(base(c), d.conductorId, d.clienteId));
});
superadmin.post('/admin/cuentas/unir', async (c) => {
  const admin = exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    esquemaUnir.extend({
      motivo: z.string().trim().min(5, { error: 'Escribe por qué se unen.' }).max(300),
      confirmo: z.literal(true, { error: 'Confirma que es la misma persona.' }),
    }),
  );
  const r = await unirCuentas(base(c), d.conductorId, d.clienteId, admin.id, d.motivo);
  console.warn('cuentas unidas por el equipo', d.conductorId, d.clienteId, admin.id);
  return c.json({ ok: true, ...r });
});

/** Correo enmascarado para el registro: las dos primeras letras y el dominio. */
export function correoEnmascarado(correo: string): string {
  const [local = '', dominio = ''] = correo.split('@');
  return `${local.slice(0, 2)}…@${dominio}`;
}

/**
 * C-CORREGIR-CORREO (20 nov 2026): el estado del correo de una cuenta para la ficha del superadmin.
 * «rebotado» sale de la misma lista que usa el canario (`correos_rebotados`).
 */
export async function estadoCorreoDe(
  db: D1Database,
  usuarioId: string,
): Promise<'confirmado' | 'sin_confirmar' | 'rebotado' | 'frenado'> {
  const f = await db
    .prepare(
      `SELECT correo_confirmado_en AS conf,
         (SELECT r.motivo FROM correos_rebotados r
           WHERE r.correo = lower(usuarios.correo) AND ${reboteVigenteSql('r')}) AS rebote
       FROM usuarios WHERE id = ?`,
    )
    .bind(usuarioId)
    .first<{ conf: string | null; rebote: string | null }>();
  // Un rebote vigente manda aunque la cuenta haya confirmado antes: hoy su correo no recibe.
  // C-REBOTE-TEMPORAL: un freno temporal del proveedor no es un buzón muerto.
  if (f?.rebote) return esFrenoTemporal(f.rebote) ? 'frenado' : 'rebotado';
  return f?.conf ? 'confirmado' : 'sin_confirmar';
}

/** C-CORREGIR-CORREO: los cambios de correo de la cuenta, para la línea de tiempo de la ficha. */
export async function historialCorreoDe(db: D1Database, usuarioId: string) {
  const { results } = await db
    .prepare(
      `SELECT a.accion, a.antes_json AS antes, a.despues_json AS despues, a.creado_en AS fecha, u.nombre AS quien
       FROM auditoria_admin a LEFT JOIN usuarios u ON u.id = a.actor_id
       WHERE a.objeto = ? AND a.accion IN ('correo_corregido', 'confirmacion_reenviada', 'rebote_quitado')
       ORDER BY a.id DESC LIMIT 20`,
    )
    .bind(`usuario:${usuarioId}`)
    .all<{
      accion: string;
      antes: string | null;
      despues: string | null;
      fecha: string;
      quien: string | null;
    }>();
  const leer = (x: string | null) => {
    try {
      return x ? (JSON.parse(x) as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  };
  return results.map((f) => ({
    accion: f.accion,
    fecha: f.fecha,
    quien: nombreConMarca(f.quien) ?? '—',
    antes: String(leer(f.antes).correo ?? ''),
    despues: String(leer(f.despues).correo ?? ''),
    enviado: leer(f.despues).enviado !== false,
  }));
}

const esquemaCorregirCorreo = z.object({
  correo: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email({ error: 'Escribe un correo válido, por ejemplo nombre@dominio.com.' }))
    .pipe(z.string().max(200)),
  motivo: z.string().trim().max(300).default(''),
});

/** C-CORREGIR-CORREO: el mensaje para soporte cuando la cuenta ya confirmó (ver la ruta). */
export const CORREO_YA_CONFIRMADO =
  'Esta cuenta ya confirmó su correo; el cambio lo hace la persona desde su app.';
/** C-CORREGIR-CORREO: como mucho estos correos por hora a una misma cuenta desde el superadmin. */
export const TOPE_CORREOS_ADMIN_HORA = 3;
const TOPE_CORREOS_ADMIN =
  'Ya mandamos 3 correos a esta cuenta en la última hora. Espera un rato antes de volver a intentarlo.';

/**
 * C-CORREGIR-CORREO: tope por cuenta. Se cuenta en `auditoria_admin` (cada corrección y cada reenvío
 * ya deja su fila), con el índice por objeto: cero escrituras de más.
 */
async function exigirTopeCorreosAdmin(db: D1Database, id: string) {
  const f = await db
    .prepare(
      `SELECT COUNT(*) AS n FROM auditoria_admin
       WHERE objeto = ? AND accion IN ('correo_corregido', 'confirmacion_reenviada')
         AND creado_en > datetime('now', '-1 hour')`,
    )
    .bind(`usuario:${id}`)
    .first<{ n: number }>();
  if (Number(f?.n ?? 0) >= TOPE_CORREOS_ADMIN_HORA)
    throw new ErrorDatos(TOPE_CORREOS_ADMIN, undefined, 429);
}

/**
 * C-CORREGIR-CORREO (20 nov 2026, pedido de Richard): soporte corrige el correo de una cuenta
 * (cliente, conductor o dueño de restaurante) cuando la persona lo escribió mal y no puede
 * confirmarlo. La cuenta queda sin confirmar y se le manda sola la confirmación al correo nuevo, por
 * el mismo camino del producto. Queda en auditoria_admin quién, cuándo y el antes y el después
 * (enmascarados). No cambia la contraseña ni las sesiones.
 *
 * SEGURIDAD (devuelto por el revisor el 20 nov): solo si la cuenta NO confirmó su correo o si su
 * correo rebotó. Cambiar el de una cuenta confirmada era una toma de cuenta: el empleado (o su
 * cuenta robada) ponía un correo suyo, pedía «Olvidé mi contraseña» y se quedaba con las ganancias y
 * los pagos. Una cuenta confirmada cambia su correo desde su app, con su contraseña.
 */
superadmin.post('/admin/usuarios/:id/correo', async (c) => {
  const admin = exigir(c, 'admin');
  const d = await leerCuerpo(c, esquemaCorregirCorreo);
  const db = base(c);
  const id = c.req.param('id');
  const u = await db
    .prepare(
      "SELECT id, nombre, correo, idioma FROM usuarios WHERE id = ? AND activo = 1 AND rol IN ('cliente','repartidor','restaurante')",
    )
    .bind(id)
    .first<{ id: string; nombre: string; correo: string; idioma: string }>();
  if (!u) throw new ErrorDatos('Esa cuenta no existe o está suspendida.', undefined, 404);
  if ((await estadoCorreoDe(db, id)) === 'confirmado')
    throw new ErrorDatos(CORREO_YA_CONFIRMADO, undefined, 409);
  if (u.correo.toLowerCase() === d.correo)
    throw new ErrorDatos('Esa cuenta ya tiene ese correo.', 'correo', 409);
  const otra = await db
    .prepare('SELECT 1 FROM usuarios WHERE correo = ? COLLATE NOCASE AND id <> ?')
    .bind(d.correo, id)
    .first();
  if (otra) throw new ErrorDatos('Ya existe una cuenta con ese correo.', 'correo', 409);
  const bloqueado = await db
    .prepare("SELECT 1 FROM bloqueos_identidad WHERE tipo = 'correo' AND valor = ?")
    .bind(correoCanonico(d.correo))
    .first();
  if (bloqueado)
    throw new ErrorDatos('Ese correo está bloqueado por mala conducta.', 'correo', 409);
  if (await correoRebotado(c.env, d.correo)) throw new ErrorDatos(CORREO_NO_EXISTE, 'correo', 422);
  // C-CORREO-ERRATA: tampoco se corrige hacia un dominio con errata o sin buzón.
  await exigirCorreoQueRecibe(c.req.url, d.correo);
  await exigirTopeCorreosAdmin(db, id);
  try {
    // La condición se repite en el UPDATE: si la persona confirmó entre la revisión y aquí, no se toca.
    const r = await db
      .prepare(
        `UPDATE usuarios SET correo = ?, correo_confirmado_en = NULL
         WHERE id = ? AND (correo_confirmado_en IS NULL OR EXISTS (
           SELECT 1 FROM correos_rebotados x
           WHERE x.correo = lower(usuarios.correo) AND ${reboteVigenteSql('x')}))`,
      )
      .bind(d.correo, id)
      .run();
    if (!r.meta.changes) throw new ErrorDatos(CORREO_YA_CONFIRMADO, undefined, 409);
  } catch (e) {
    // Carrera: otra cuenta tomó ese correo entre la revisión y el cambio (índice único del correo).
    if (e instanceof Error && /UNIQUE constraint failed: usuarios\.correo/.test(e.message))
      throw new ErrorDatos('Ya existe una cuenta con ese correo.', 'correo', 409);
    throw e;
  }
  const envio = await mandarConfirmacion(c.env, db, {
    id,
    nombre: u.nombre,
    correo: d.correo,
    idioma: u.idioma === 'en' ? 'en' : 'es',
  });
  await db
    .prepare(
      'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
    )
    .bind(
      admin.id,
      'correo_corregido',
      `usuario:${id}`,
      JSON.stringify({ correo: correoEnmascarado(u.correo) }),
      JSON.stringify({
        correo: correoEnmascarado(d.correo),
        enviado: envio.ok,
        // El motivo lo escribe una persona: nunca guarda una dirección completa.
        motivo: sinDirecciones(d.motivo),
      }),
    )
    .run();
  return c.json({
    ok: true,
    correoEnviado: envio.ok,
    aviso: envio.ok
      ? null
      : envio.rebotado
        ? esFrenoTemporal(envio.motivo)
          ? CORREO_FRENADO
          : CORREO_NO_EXISTE
        : CORREO_NO_SALIO,
    estado: await estadoCorreoDe(db, id),
  });
});

/** C-CORREGIR-CORREO: reenviar la confirmación desde la ficha (el mismo camino que la app). */
superadmin.post('/admin/usuarios/:id/confirmacion', async (c) => {
  const admin = exigir(c, 'admin');
  // Con «disculpa», el correo lleva arriba la línea de disculpa (solo si el problema fue nuestro).
  const d = await leerCuerpo(c, z.object({ disculpa: z.boolean().default(false) }));
  const db = base(c);
  const id = c.req.param('id');
  const u = await db
    .prepare(
      "SELECT id, nombre, correo, idioma, correo_confirmado_en FROM usuarios WHERE id = ? AND activo = 1 AND rol IN ('cliente','repartidor','restaurante')",
    )
    .bind(id)
    .first<{
      id: string;
      nombre: string;
      correo: string;
      idioma: string;
      correo_confirmado_en: string | null;
    }>();
  if (!u) throw new ErrorDatos('Esa cuenta no existe o está suspendida.', undefined, 404);
  if (u.correo_confirmado_en)
    throw new ErrorDatos('Esa cuenta ya confirmó su correo.', undefined, 409);
  await exigirTopeCorreosAdmin(db, id);
  const envio = await mandarConfirmacion(
    c.env,
    db,
    {
      id,
      nombre: u.nombre,
      correo: u.correo,
      idioma: u.idioma === 'en' ? 'en' : 'es',
    },
    d.disculpa,
  );
  await db
    .prepare(
      'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
    )
    .bind(
      admin.id,
      'confirmacion_reenviada',
      `usuario:${id}`,
      null,
      JSON.stringify({
        correo: correoEnmascarado(u.correo),
        enviado: envio.ok,
        disculpa: d.disculpa,
      }),
    )
    .run();
  exigirEnvio(envio);
  return c.json({ ok: true, estado: await estadoCorreoDe(db, id) });
});

/**
 * C-CORREO-HONESTO (20 nov 2026, devuelto por el revisor): soporte quita el rebote del correo de la
 * cuenta cuando sabe que la dirección ya recibe (la persona creó o desbloqueó el buzón). Con permiso
 * (`clientes.corregir_correo`), alcance de la ficha y su fila en el registro (correo enmascarado).
 */
superadmin.post('/admin/usuarios/:id/rebote/quitar', async (c) => {
  const admin = exigir(c, 'admin');
  const d = await leerCuerpo(c, z.object({ motivo: z.string().trim().max(300).default('') }));
  const db = base(c);
  const id = c.req.param('id');
  const u = await db
    .prepare(
      "SELECT correo FROM usuarios WHERE id = ? AND activo = 1 AND rol IN ('cliente','repartidor','restaurante')",
    )
    .bind(id)
    .first<{ correo: string }>();
  if (!u) throw new ErrorDatos('Esa cuenta no existe o está suspendida.', undefined, 404);
  const r = await db
    .prepare('DELETE FROM correos_rebotados WHERE correo = ?')
    .bind(u.correo.trim().toLowerCase())
    .run();
  if (!r.meta.changes)
    throw new ErrorDatos('El correo de esa cuenta no tiene rebote.', undefined, 409);
  await db
    .prepare(
      'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
    )
    .bind(
      admin.id,
      'rebote_quitado',
      `usuario:${id}`,
      null,
      JSON.stringify({ correo: correoEnmascarado(u.correo), motivo: sinDirecciones(d.motivo) }),
    )
    .run();
  return c.json({ ok: true, estado: await estadoCorreoDe(db, id) });
});

/**
 * C-BORRAR-DESDE-SUPERADMIN (4 nov 2026, Gerencia con autorización de Richard): soporte borra una
 * cuenta (por ejemplo, creada con un correo equivocado) sin entrar con ella, con el MISMO borrado de la
 * app (`borrarCuenta`). Pide escribir BORRAR y un motivo, y deja en auditoria_admin quién y cuándo
 * (sin el correo completo: la cuenta ya no lo tiene). Las cuentas de revisión de las tiendas
 * (revisor.*@windoce.com) no se borran por aquí.
 */
superadmin.post('/admin/usuarios/:id/borrar', async (c) => {
  const admin = exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z.object({
      confirmar: z.enum(['BORRAR', 'DELETE'], { error: 'Escribe BORRAR para confirmar.' }),
      motivo: z.string().trim().min(5, { error: 'Escribe el motivo.' }).max(300),
    }),
  );
  const db = base(c);
  const id = c.req.param('id');
  const u = await db
    .prepare(
      "SELECT id, rol, correo, creado_en FROM usuarios WHERE id = ? AND activo = 1 AND rol IN ('cliente','repartidor','restaurante')",
    )
    .bind(id)
    .first<{ id: string; rol: string; correo: string; creado_en: string }>();
  if (!u) throw new ErrorDatos('Esa cuenta no existe o ya está borrada.', undefined, 404);
  if (/^revisor[.+]/i.test(u.correo) && u.correo.toLowerCase().endsWith('@windoce.com'))
    throw new ErrorDatos('Las cuentas de revisión de las tiendas no se borran.', undefined, 409);
  // C-SALDO-CLIENTE (I4): el equipo borra a sabiendas; el saldo se cierra y el prepago queda en la bandeja.
  await borrarCuenta(c.env, db, u, { saldoAceptado: true });
  const [local = '', dominio = ''] = u.correo.split('@');
  await db
    .prepare(
      'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
    )
    .bind(
      admin.id,
      'cuenta_borrada',
      `usuario:${u.id}`,
      JSON.stringify({
        rol: u.rol,
        correo: `${local.slice(0, 2)}…@${dominio}`,
        creadoEn: u.creado_en,
        motivo: d.motivo,
      }),
      JSON.stringify({ borrada: true }),
    )
    .run();
  return c.json({ ok: true });
});

/**
 * Devolución DESPUÉS de entregar (queja atendida): reembolso parcial o total en Stripe con clave de
 * idempotencia, registro en `devoluciones` y, si se le carga al restaurante o al repartidor, un
 * movimiento compensatorio con autor (nunca se borra historial). Por defecto la asume Divoox:
 * quién paga cada tipo de queja es decisión de Richard (docs/DECISIONES-RICHARD-FASE-2.md).
 */
superadmin.post('/admin/pedidos/:id/devolver', async (c) => {
  exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z.object({
      montoCentavos: z.number().int().min(1).max(100_000),
      motivo: z.string().trim().min(3, { error: 'Escribe el motivo.' }).max(300),
      cargarA: z.enum(['tumbite', 'restaurante', 'repartidor']).default('tumbite'),
    }),
  );
  // C-CONTROL-DUAL: por encima del umbral lo aprueba otra persona del equipo.
  const pedidoId = c.req.param('id');
  return hacerOPedirAprobacion(c, {
    tipo: 'devolucion_pedido',
    objeto: pedidoId,
    monto: d.montoCentavos,
    motivo: d.motivo,
    datos: { pedidoId, monto: d.montoCentavos, motivo: d.motivo, cargarA: d.cargarA },
  });
});

/** Reembolso automático por artículo faltante (queja guiada): interruptor y tope (decisión de Richard). */
superadmin.get('/admin/quejas-config', async (c) => {
  exigir(c, 'admin');
  return c.json({ config: await leerConfigQuejas(base(c)) });
});
superadmin.put('/admin/quejas-config', async (c) => {
  exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z.object({ reembolsoAuto: z.boolean(), topeCentavos: z.number().int().min(0).max(100_000) }),
  );
  await guardarConfigQuejas(base(c), d);
  return c.json({ config: d });
});

/** C-ERRORES-VISIBLES: los últimos errores no controlados (sin datos personales). */
superadmin.get('/admin/errores', async (c) => {
  exigir(c, 'admin');
  const { results } = await base(c)
    .prepare(
      'SELECT id, metodo, ruta, mensaje, pila, creado_en FROM errores_servidor ORDER BY id DESC LIMIT 100',
    )
    .all<Record<string, unknown>>();
  return c.json({
    errores: results.map((r) => ({
      id: Number(r.id),
      metodo: String(r.metodo),
      ruta: rutaSinIds(String(r.ruta)),
      mensaje: String(r.mensaje),
      pila: String(r.pila),
      creadoEn: String(r.creado_en),
    })),
  });
});

/** Disputas (contracargos) abiertas o cerradas que avisó Stripe. */
superadmin.get('/admin/disputas', async (c) => {
  exigir(c, 'admin');
  const { results } = await base(c)
    .prepare(
      `SELECT d.id, d.pedido_id, d.monto, d.motivo, d.estado, d.vence_en, d.creado_en, u.nombre AS cliente
         FROM disputas d LEFT JOIN pedidos p ON p.id = d.pedido_id LEFT JOIN usuarios u ON u.id = p.cliente_id
        ORDER BY (d.estado IN ('needs_response','warning_needs_response')) DESC, d.creado_en DESC LIMIT 100`,
    )
    .all<Record<string, unknown>>();
  return c.json({
    disputas: results.map((r) => ({
      id: String(r.id),
      pedidoId: r.pedido_id ? String(r.pedido_id) : null,
      cliente: r.cliente ? String(r.cliente) : null,
      monto: Number(r.monto),
      motivo: String(r.motivo ?? ''),
      estado: String(r.estado ?? ''),
      venceEn: r.vence_en ? String(r.vence_en) : null,
      creadoEn: String(r.creado_en),
    })),
  });
});

/** C-DISPUTAS-PRUEBAS: las pruebas del pedido de una disputa, listas para mandar. */
superadmin.get('/admin/disputas/:id/pruebas', async (c) => {
  exigir(c, 'admin');
  const campos = await pruebasDisputa(base(c), c.req.param('id'));
  if (!campos) throw new ErrorDatos('Esa disputa no tiene un pedido de Divoox.', undefined, 404);
  return c.json({ campos });
});

/**
 * Las guarda en la disputa de Stripe como BORRADOR (submit=false): una persona del equipo las revisa
 * y las envía desde Stripe antes del vencimiento. Nunca se envían solas.
 */
superadmin.post('/admin/disputas/:id/pruebas', async (c) => {
  exigir(c, 'admin');
  const id = c.req.param('id');
  const campos = await pruebasDisputa(base(c), id);
  if (!campos) throw new ErrorDatos('Esa disputa no tiene un pedido de Divoox.', undefined, 404);
  const stripe = crearStripe(c.env.STRIPE_SECRET_KEY);
  if (!stripe) throw new ErrorDatos('Stripe no está configurado.', undefined, 409);
  await stripe.post(
    `/disputes/${encodeURIComponent(id)}`,
    { evidence: campos, submit: false },
    `disputa-pruebas-${id}-${crypto.randomUUID()}`,
  );
  return c.json({ ok: true });
});

/** Cuentas fijas del revisor de las tiendas (Apple y Google), una por app. */
export const CUENTAS_REVISOR = [
  { rol: 'cliente', correo: 'revisor.cliente@windoce.com', nombre: 'Soporte Revisor Cliente' },
  { rol: 'repartidor', correo: 'revisor.driver@windoce.com', nombre: 'Soporte Revisor Driver' },
  {
    rol: 'restaurante',
    correo: 'revisor.restaurante@windoce.com',
    nombre: 'Soporte Revisor Restaurante',
  },
] as const;

/**
 * La SEGUNDA cuenta de revisión de Driver (21 nov 2026, auditor de tiendas): está en una zona con plazo
 * de papeles y asistente, para que el revisor vea el asistente, la cámara con marco y el permiso de IA.
 * Va aparte de CUENTAS_REVISOR a propósito: esa lista tiene una cuenta por rol (así rota su clave) y
 * sus cuentas reciben la entrega de práctica; esta es un conductor nuevo corriente. Se creó a mano en
 * producción; su correo y su clave están en ~/.config/tumbite/revisores-tiendas, línea `repartidor2`
 * (el correo no va aquí: C-CORREO-DIVOOX no deja direcciones de ese dominio en el código).
 */
export const CUENTA_REVISOR_ASISTENTE = {
  rol: 'repartidor',
  nombre: 'Soporte Revisor Driver 2',
  zona: 'VE-ZZ-REVIEW',
} as const;

/** Crea solo cuentas nuevas, en un único lote atómico. Repetir nunca cambia claves. */
superadmin.post('/admin/revisores', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  c.header('Cache-Control', 'no-store');
  const cuentas: { rol: string; correo: string; clave: string | null }[] = [];
  const lote: D1PreparedStatement[] = [];
  for (const r of CUENTAS_REVISOR) {
    // 20 caracteres al azar, fáciles de copiar (sin signos que se pierdan al pegar).
    const clave = nuevoToken()
      .replace(/[^a-zA-Z0-9]/g, '')
      .slice(0, 20);
    const existe = await db
      .prepare('SELECT id FROM usuarios WHERE correo = ?')
      .bind(r.correo)
      .first<{ id: string }>();
    const id = existe?.id ?? nuevoId();
    if (existe) {
      const marcada = await db
        .prepare('SELECT rol FROM revisores WHERE correo = ?')
        .bind(r.correo)
        .first<{ rol: string }>();
      if (marcada?.rol !== r.rol)
        throw new ErrorDatos(
          'Este correo ya pertenece a una cuenta que no es de revisión. No se modificó ninguna cuenta.',
          undefined,
          409,
        );
      // Cuentas de revisión creadas antes del candado C-FRANQUICIA-CORREO-CONFIRMADO (27 oct 2026)
      // quedaron sin el correo confirmado y `esRevisor` ya no las reconoce: se confirman aquí, SOLO
      // si están marcadas como revisor con ese mismo rol (nunca una cuenta ajena). Idempotente.
      lote.push(
        db
          .prepare(
            "UPDATE usuarios SET correo_confirmado_en = COALESCE(correo_confirmado_en, datetime('now')) WHERE id = ? AND rol = ?",
          )
          .bind(id, r.rol),
      );
      cuentas.push({ rol: r.rol, correo: r.correo, clave: null });
      continue;
    }
    lote.push(
      db
        .prepare(
          // Las crea el superadmin: nacen con el correo confirmado (esRevisor lo exige).
          "INSERT INTO usuarios (id, correo, nombre, rol, idioma, clave_hash, correo_confirmado_en) VALUES (?, ?, ?, ?, ?, ?, datetime('now'))",
        )
        .bind(id, r.correo, r.nombre, r.rol, 'en', await hashClave(clave)),
    );
    lote.push(
      db
        .prepare('INSERT OR IGNORE INTO revisores (correo, rol) VALUES (?, ?)')
        .bind(r.correo, r.rol),
    );
    if (r.rol === 'repartidor') {
      lote.push(db.prepare(ALTA_REPARTIDOR).bind(id));
      lote.push(
        db.prepare(
          "INSERT INTO contadores (clave, n) VALUES ('repartidor:US-REV', 1) ON CONFLICT(clave) DO UPDATE SET n = n + 1",
        ),
      );
      lote.push(
        db
          .prepare(
            "UPDATE repartidores SET codigo = 'US-REV-' || printf('%06d', (SELECT n FROM contadores WHERE clave = 'repartidor:US-REV')) WHERE usuario_id = ? AND codigo IS NULL",
          )
          .bind(id),
      );
      lote.push(
        db
          .prepare(
            "INSERT INTO kyc (usuario_id, estado, doc_tipo, enviado_en, revisado_en, revisado_por) VALUES (?, 'aprobado', 'licencia', datetime('now'), datetime('now'), 'revisores') ON CONFLICT(usuario_id) DO UPDATE SET estado = 'aprobado', motivo = '', revisado_en = datetime('now'), proxima_revision = NULL",
          )
          .bind(id),
      );
      lote.push(
        db
          .prepare(
            "INSERT INTO repartidor_datos (usuario_id, vehiculo_tipo, marca, modelo, color, placa, antecedentes, antecedentes_fecha) VALUES (?, 'carro', 'Review', 'Vehicle', 'White', 'REVIEW1', 'aprobado', date('now')) ON CONFLICT(usuario_id) DO UPDATE SET antecedentes = 'aprobado', antecedentes_fecha = date('now')",
          )
          .bind(id),
      );
    }
    if (r.rol === 'restaurante') {
      const rest = await db
        .prepare('SELECT id FROM restaurantes WHERE dueno_id = ?')
        .bind(id)
        .first<{ id: string }>();
      if (rest)
        lote.push(
          db
            .prepare(
              "UPDATE restaurantes SET estado = 'aprobado', abierto = 0, aprobado_en = COALESCE(aprobado_en, datetime('now')) WHERE id = ?",
            )
            .bind(rest.id),
        );
      else
        lote.push(
          db
            .prepare(
              "INSERT INTO restaurantes (id, dueno_id, nombre, descripcion_es, descripcion_en, categoria, telefono, direccion, lat, lng, estado, abierto) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'aprobado', 0)",
            )
            .bind(
              nuevoId(),
              id,
              'Divoox Review Kitchen (Soporte)',
              'Restaurante de prueba para los revisores de las tiendas.',
              'Test restaurant for the app store reviewers.',
              'Pizza',
              // C-REVISION-EN-NOVI: Novi, Michigan, como el restaurante de revisión vivo (21 nov 2026).
              '+1 866 569 5258',
              '27500 Novi Rd, Novi, MI 48377',
              42.4906,
              -83.4705,
            ),
        );
    }
    cuentas.push({ rol: r.rol, correo: r.correo, clave });
  }
  if (lote.length) {
    try {
      await db.batch(lote);
    } catch (e) {
      if (e instanceof Error && /UNIQUE constraint failed/i.test(e.message))
        throw new ErrorDatos(
          'Otra solicitud creó estas cuentas. Vuelve a consultar; no se cambiaron sus contraseñas.',
          undefined,
          409,
        );
      throw e;
    }
  }
  return c.json({ cuentas });
});

/** Rotación explícita de una sola cuenta; nunca forma parte de «crear». */
superadmin.post('/admin/revisores/:rol/clave', async (c) => {
  exigir(c, 'admin');
  await leerCuerpo(c, z.object({ confirmar: z.literal(true) }));
  const r = CUENTAS_REVISOR.find((x) => x.rol === c.req.param('rol'));
  if (!r) throw new ErrorDatos('Cuenta de revisión desconocida.', undefined, 404);
  const db = base(c);
  const cuenta = await db
    .prepare(
      'SELECT u.id FROM usuarios u JOIN revisores r ON r.correo = u.correo AND r.rol = u.rol WHERE u.correo = ? AND u.rol = ? AND u.activo = 1',
    )
    .bind(r.correo, r.rol)
    .first<{ id: string }>();
  if (!cuenta)
    throw new ErrorDatos('Primero crea o revisa esta cuenta de revisión.', undefined, 409);
  const clave = nuevoToken()
    .replace(/[^a-zA-Z0-9]/g, '')
    .slice(0, 20);
  await db.batch([
    db
      .prepare('UPDATE usuarios SET clave_hash = ? WHERE id = ?')
      .bind(await hashClave(clave), cuenta.id),
    db.prepare('DELETE FROM sesiones WHERE usuario_id = ?').bind(cuenta.id),
  ]);
  c.header('Cache-Control', 'no-store');
  return c.json({ rol: r.rol, correo: r.correo, clave });
});
