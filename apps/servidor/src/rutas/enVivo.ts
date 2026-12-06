import { Hono } from 'hono';
import { z } from 'zod';
import {
  MONEDA_SALDO_DIVOOX,
  VERSION_TERMINOS,
  mensajeTelefono,
  semaforoZona,
  zNombreCompleto,
} from '@tumbite/compartido';
import { accesoDe, dentroDelAlcance, filtroAlcance } from '../accesoInterno';
import { hashClave, nuevoId, nuevoToken } from '../cripto';
import { TelefonoInvalido, telefonoParaGuardar, zonaRealSql } from '../cuentaPais';
import { sentenciaTerminosPapel } from '../cuentaUnica';
import type { Env } from '../env';
import { cargarSaldoCliente } from '../saldoCliente';
import { detalleSaldo } from '../saldoLotes';
import { type Variables, base, exigir } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';
import { correoDeCelular, cuentaConCelular } from './altaEquipo';

/**
 * C-EN-VIVO-ZONA (roadmap 0.5b-1) y C-PILOTO-TABLERO (roadmap P4), 30 nov 2026, Richard vía
 * Gerencia — todos los países. SOLO LECTURA, salvo el alta de un cliente piloto.
 *
 * `GET /admin/en-vivo`: cada zona en vivo, como el tablero de operación de los grandes: conductores
 * aprobados, conectados, libres, ocupados y en pausa; clientes con la app abierta (abrieron la app o
 * cotizaron en los últimos 15 minutos); pedidos por minuto; espera promedio hasta tener conductor;
 * pedidos esperando y sin conductor; y el semáforo (`semaforoZona`). Un número FIJO de consultas
 * agrupadas, tenga Divoox tres zonas o trescientas (la lección de C-RESUMEN-RAPIDO).
 *
 * `/admin/piloto/*`: la prueba piloto de una ciudad. Los clientes piloto son cuentas de cliente
 * marcadas de prueba (C-CUENTA-PRUEBA: los reportes las dejan fuera), creadas por el equipo con el
 * consentimiento de la persona y, si se quiere, con su saldo de regalo (la MISMA carga de siempre,
 * con sus topes y su revisión). El tablero de la prueba cuenta TODO lo de la zona en 24 horas: es la
 * prueba.
 */
export const enVivo = new Hono<{ Bindings: Env; Variables: Variables }>();

const n = (x: number | null | undefined) => Number(x ?? 0);
/** Segundos entre dos fechas de SQLite, dentro de la consulta. */
const SEG = (a: string, b: string) => `((julianday(${a}) - julianday(${b})) * 86400)`;

enVivo.get('/admin/en-vivo', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const al = filtroAlcance(accesoDe(c), { zona: 'z.id' });
  const { results: zonas } = await db
    .prepare(
      `SELECT z.id, z.nombre, z.pais, (cp.zona_id IS NOT NULL) AS piloto FROM zonas z
         LEFT JOIN ciudades_piloto cp ON cp.zona_id = z.id
        WHERE (z.activa = 1 OR cp.zona_id IS NOT NULL)${al.sql}
        ORDER BY (cp.zona_id IS NOT NULL) DESC, z.nombre`,
    )
    .bind(...al.valores)
    .all<{ id: string; nombre: string; pais: string; piloto: number }>();
  type Fila = Record<string, number | string | null> & { zona: string | null };
  const porZona = (filas: Fila[]) => new Map(filas.map((f) => [String(f.zona), f]));
  const [conductores, clientes, viajes, comida, esperas] = await Promise.all([
    db
      .prepare(
        `SELECT ${zonaRealSql('d', 'u')} AS zona,
           SUM(CASE WHEN EXISTS (SELECT 1 FROM vehiculos v WHERE v.conductor_id = d.usuario_id AND v.estado = 'aprobado') THEN 1 ELSE 0 END) AS aprobados,
           SUM(CASE WHEN d.conectado = 1 THEN 1 ELSE 0 END) AS conectados,
           SUM(CASE WHEN d.conectado = 1 AND d.pausado = 1 THEN 1 ELSE 0 END) AS pausados,
           SUM(CASE WHEN d.conectado = 1 AND (
                 EXISTS (SELECT 1 FROM operaciones o WHERE o.conductor_id = d.usuario_id AND o.estado_general IN ('asignada', 'en_curso'))
              OR EXISTS (SELECT 1 FROM pedidos p WHERE p.repartidor_id = d.usuario_id AND p.estado IN ('aceptado', 'listo', 'en_camino'))
             ) THEN 1 ELSE 0 END) AS ocupados
         FROM repartidores d JOIN usuarios u ON u.id = d.usuario_id GROUP BY 1`,
      )
      .all<Fila>(),
    db
      .prepare(
        `SELECT zona, COUNT(DISTINCT id) AS abiertos FROM (
           SELECT u.zona_id AS zona, u.id FROM dispositivos dv JOIN usuarios u ON u.id = dv.usuario_id
            WHERE dv.visto_en >= datetime('now', '-15 minutes') AND u.rol = 'cliente'
              AND (dv.app = 'cliente' OR dv.app IS NULL)
           UNION
           SELECT c.zona_id AS zona, c.cliente_id AS id FROM cotizaciones_viaje c
            WHERE c.creado_en >= datetime('now', '-15 minutes')
         ) GROUP BY zona`,
      )
      .all<Fila>(),
    db
      .prepare(
        `SELECT o.zona_id AS zona,
           SUM(CASE WHEN o.creado_en >= datetime('now', '-15 minutes') THEN 1 ELSE 0 END) AS ultimos15,
           SUM(CASE WHEN o.creado_en >= datetime('now', '-60 minutes') THEN 1 ELSE 0 END) AS hora,
           SUM(CASE WHEN o.estado_general = 'buscando' THEN 1 ELSE 0 END) AS buscando,
           MIN(CASE WHEN o.estado_general = 'buscando' THEN o.creado_en END) AS buscando_desde,
           SUM(CASE WHEN o.estado_general = 'sin_conductor' AND o.actualizado_en >= datetime('now', '-60 minutes') THEN 1 ELSE 0 END) AS sin_conductor
         FROM operaciones o
        WHERE o.creado_en >= datetime('now', '-1 day') AND o.estado_general <> 'pago_pendiente'
        GROUP BY o.zona_id`,
      )
      .all<Fila>(),
    db
      .prepare(
        `SELECT p.zona_id AS zona,
           SUM(CASE WHEN p.creado_en >= datetime('now', '-15 minutes') THEN 1 ELSE 0 END) AS ultimos15,
           SUM(CASE WHEN p.creado_en >= datetime('now', '-60 minutes') THEN 1 ELSE 0 END) AS hora,
           SUM(CASE WHEN p.estado IN ('aceptado', 'listo') AND p.repartidor_id IS NULL THEN 1 ELSE 0 END) AS esperando,
           MIN(CASE WHEN p.estado IN ('aceptado', 'listo') AND p.repartidor_id IS NULL THEN p.creado_en END) AS esperando_desde
         FROM pedidos p
        WHERE p.creado_en >= datetime('now', '-1 day') AND p.estado <> 'pago_pendiente'
        GROUP BY p.zona_id`,
      )
      .all<Fila>(),
    db
      .prepare(
        `SELECT o.zona_id AS zona, AVG(${SEG('v.asignado_en', 'o.creado_en')}) AS espera, COUNT(*) AS asignados
         FROM operaciones o JOIN viajes v ON v.operacion_id = o.id
        WHERE o.tipo_operacion = 'viaje_pasajero' AND o.creado_en >= datetime('now', '-2 hours')
          AND v.asignado_en >= datetime('now', '-60 minutes')
        GROUP BY o.zona_id`,
      )
      .all<Fila>(),
  ]);
  const mC = porZona(conductores.results);
  const mCl = porZona(clientes.results);
  const mV = porZona(viajes.results);
  const mP = porZona(comida.results);
  const mE = porZona(esperas.results);
  const ahora = Date.now();
  const desde = (f: unknown) =>
    typeof f === 'string' ? Math.max(0, (ahora - Date.parse(`${f.replace(' ', 'T')}Z`)) / 1000) : 0;
  c.header('Cache-Control', 'private, no-store');
  return c.json({
    generadoEn: new Date(ahora).toISOString(),
    zonas: zonas.map((z) => {
      const d = mC.get(z.id);
      const v = mV.get(z.id);
      const p = mP.get(z.id);
      const e = mE.get(z.id);
      const conectados = n(d?.conectados as number);
      const pausados = n(d?.pausados as number);
      const ocupados = n(d?.ocupados as number);
      const libres = Math.max(0, conectados - pausados - ocupados);
      const esperando = n(v?.buscando as number) + n(p?.esperando as number);
      const medidas = {
        libres,
        conectados,
        esperando,
        esperaMasLargaS: Math.round(Math.max(desde(v?.buscando_desde), desde(p?.esperando_desde))),
        esperaPromedioS:
          e && n(e.asignados as number) > 0 ? Math.round(n(e.espera as number)) : null,
        sinConductorHora: n(v?.sin_conductor as number),
      };
      return {
        id: z.id,
        nombre: z.nombre,
        pais: z.pais,
        piloto: Boolean(z.piloto),
        conductores: {
          aprobados: n(d?.aprobados as number),
          conectados,
          libres,
          ocupados,
          pausados,
        },
        clientesAppAbierta: n(mCl.get(z.id)?.abiertos as number),
        pedidosPorMinuto:
          Math.round(((n(v?.ultimos15 as number) + n(p?.ultimos15 as number)) / 15) * 10) / 10,
        pedidosUltimaHora: n(v?.hora as number) + n(p?.hora as number),
        ...medidas,
        semaforo: semaforoZona(medidas),
      };
    }),
  });
});

// ───────────────────────── Prueba piloto (P4) ─────────────────────────

/** La zona del pedido, dentro del alcance de quien mira (un Gerente de Zona, solo las suyas). */
async function zonaVisible(c: Parameters<typeof exigir>[0], zonaId: string | undefined) {
  if (!zonaId) throw new ErrorDatos('Elige la ciudad.', 'zona', 422);
  const z = await base(c)
    .prepare('SELECT id, nombre, pais FROM zonas WHERE id = ?')
    .bind(zonaId)
    .first<{ id: string; nombre: string; pais: string }>();
  if (!z || !dentroDelAlcance(accesoDe(c), { zona: z.id, pais: z.pais, servicio: null }))
    throw new ErrorDatos('No encontramos esa ciudad.', 'zona', 404);
  return z;
}

enVivo.get('/admin/piloto/clientes', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const zona = await zonaVisible(c, c.req.query('zona'));
  const { results } = await db
    .prepare(
      `SELECT id, nombre, telefono, creado_en, telefono_verificado_en IS NOT NULL AS tel_ok FROM usuarios
        WHERE rol = 'cliente' AND es_prueba = 1 AND zona_id = ? AND activo = 1
        ORDER BY creado_en DESC LIMIT 100`,
    )
    .bind(zona.id)
    .all<{
      id: string;
      nombre: string;
      telefono: string | null;
      creado_en: string;
      tel_ok: number | null;
    }>();
  const saldos = await Promise.all(results.map((u) => detalleSaldo(db, u.id)));
  return c.json({
    zona: { id: zona.id, nombre: zona.nombre },
    moneda: MONEDA_SALDO_DIVOOX,
    clientes: results.map((u, i) => {
      const s = saldos.at(i);
      return {
        id: u.id,
        nombre: u.nombre,
        telefono: u.telefono,
        // C-CELULAR-VERIFICADO: chulito verde o «Sin verificar» junto al celular.
        telefonoVerificado: Number(u.tel_ok) === 1,
        creadoEn: u.creado_en,
        saldo: s?.disponible ?? 0,
        regalo: s?.regalo ?? 0,
      };
    }),
  });
});

const esquemaClientePiloto = z.object({
  zonaId: z.string().min(2).max(40),
  nombre: zNombreCompleto('es'),
  telefono: z.string().trim().min(6).max(30),
  idioma: z.enum(['es', 'en']).default('es'),
  /** La persona aceptó participar en la prueba y que la contactemos (lo marca quien la registra). */
  consentimiento: z.literal(true, {
    error: 'Marca que la persona aceptó participar en la prueba.',
  }),
  /** Centavos de saldo de regalo (opcional). Pasa por los topes y la revisión de siempre. */
  regalo: z.number().int().min(1).max(1_000_000).optional(),
  vigenciaDias: z.number().int().min(1).max(365).optional(),
});

enVivo.post('/admin/saldo-clientes/piloto', async (c) => {
  const admin = exigir(c, 'admin');
  const db = base(c);
  const d = await leerCuerpo(c, esquemaClientePiloto);
  const zona = await zonaVisible(c, d.zonaId);
  let tel: { telefono: string | null; canonico: string | null };
  try {
    tel = telefonoParaGuardar(d.telefono, zona.pais.toUpperCase());
  } catch (e) {
    if (e instanceof TelefonoInvalido)
      throw new ErrorDatos(mensajeTelefono(e.motivo, d.idioma), 'telefono', 422);
    throw e;
  }
  if (!tel.canonico) throw new ErrorDatos('Escribe el celular.', 'telefono', 422);
  const bloqueado = await db
    .prepare("SELECT 1 FROM bloqueos_identidad WHERE tipo = 'telefono' AND valor = ?")
    .bind(tel.canonico)
    .first();
  if (bloqueado)
    throw new ErrorDatos('Ese celular no puede abrir una cuenta en Divoox.', 'telefono', 403);
  const ya = await cuentaConCelular(db, tel.canonico);
  if (ya)
    return c.json(
      {
        error: `Ese celular ya tiene una cuenta (${ya.nombre}).`,
        campo: 'telefono',
        codigo: 'telefono_con_cuenta',
        cuenta: { id: ya.id, nombre: ya.nombre, rol: ya.rol },
      },
      409,
    );
  const id = nuevoId();
  const correo = correoDeCelular(tel.canonico);
  await db.batch([
    db
      .prepare(
        `INSERT INTO usuarios (id, correo, nombre, telefono, rol, idioma, clave_hash, correo_canonico,
           telefono_canonico, zona_id, alta_equipo_por, es_prueba)
         VALUES (?, ?, ?, ?, 'cliente', ?, ?, ?, ?, ?, ?, 1)`,
      )
      .bind(
        id,
        correo,
        d.nombre,
        tel.telefono,
        d.idioma,
        await hashClave(nuevoToken()),
        correo,
        tel.canonico,
        zona.id,
        admin.id,
      ),
    db
      .prepare('INSERT OR IGNORE INTO terminos_aceptados (usuario_id, version) VALUES (?, ?)')
      .bind(id, VERSION_TERMINOS),
    sentenciaTerminosPapel(db, id, 'cliente'),
  ]);
  // El regalo, con la MISMA carga del panel de saldo (topes, revisión, libro). Si no pasa, la cuenta
  // queda creada igual y se dice por qué (se puede cargar después desde Saldo de clientes).
  let regalo: { estado: 'cargado' | 'no_cargado'; saldo?: number; error?: string } | null = null;
  if (d.regalo) {
    try {
      const r = await cargarSaldoCliente(c.env, db, {
        clienteId: id,
        monto: d.regalo,
        motivo: 'carrera_regalo',
        nota: `Prueba piloto ${zona.nombre}`,
        comprobante: '',
        autorId: admin.id,
        idempotencia: `piloto-${id}`,
        vigenciaDias: d.vigenciaDias ?? null,
      });
      regalo = { estado: 'cargado', saldo: r.saldo };
    } catch (e) {
      regalo = { estado: 'no_cargado', error: e instanceof Error ? e.message : String(e) };
    }
  }
  return c.json({ id, nombre: d.nombre, telefono: tel.telefono, regalo }, 201);
});

enVivo.get('/admin/piloto/tablero', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const zona = await zonaVisible(c, c.req.query('zona'));
  const [cuentas, tiempos, ultimas] = await Promise.all([
    db
      .prepare(
        `SELECT
           COUNT(*) AS pedidas,
           SUM(CASE WHEN v.estado = 'terminado' THEN 1 ELSE 0 END) AS hechas,
           SUM(CASE WHEN v.estado IN ('buscando', 'asignado', 'conductor_llego', 'en_curso') THEN 1 ELSE 0 END) AS en_curso,
           SUM(CASE WHEN v.estado = 'cancelado' THEN 1 ELSE 0 END) AS canceladas,
           SUM(CASE WHEN v.estado = 'sin_conductor' THEN 1 ELSE 0 END) AS sin_conductor,
           SUM(CASE WHEN v.estado = 'no_show' THEN 1 ELSE 0 END) AS no_show
         FROM operaciones o JOIN viajes v ON v.operacion_id = o.id
        WHERE o.tipo_operacion = 'viaje_pasajero' AND o.creado_en >= datetime('now', '-1 day')
          AND o.zona_id = ? AND v.estado <> 'pago_pendiente'`,
      )
      .bind(zona.id)
      .first<Record<string, number | null>>(),
    db
      .prepare(
        `SELECT
           AVG(CASE WHEN v.asignado_en IS NOT NULL THEN ${SEG('v.asignado_en', 'o.creado_en')} END) AS asignar,
           AVG(CASE WHEN v.llego_en IS NOT NULL AND v.asignado_en IS NOT NULL THEN ${SEG('v.llego_en', 'v.asignado_en')} END) AS llegar,
           AVG(CASE WHEN v.terminado_en IS NOT NULL AND v.iniciado_en IS NOT NULL THEN ${SEG('v.terminado_en', 'v.iniciado_en')} END) AS viaje
         FROM operaciones o JOIN viajes v ON v.operacion_id = o.id
        WHERE o.tipo_operacion = 'viaje_pasajero' AND o.creado_en >= datetime('now', '-1 day') AND o.zona_id = ?`,
      )
      .bind(zona.id)
      .first<Record<string, number | null>>(),
    db
      .prepare(
        `SELECT o.id, v.estado, o.creado_en, v.motivo_transicion AS motivo, v.total_final_centavos AS total,
                uc.nombre AS cliente, ud.nombre AS conductor,
                ${SEG('v.asignado_en', 'o.creado_en')} AS asignar_s
           FROM operaciones o JOIN viajes v ON v.operacion_id = o.id
           JOIN usuarios uc ON uc.id = o.cliente_id
           LEFT JOIN usuarios ud ON ud.id = o.conductor_id
          WHERE o.tipo_operacion = 'viaje_pasajero' AND o.creado_en >= datetime('now', '-1 day')
            AND o.zona_id = ? AND v.estado <> 'pago_pendiente'
          ORDER BY o.creado_en DESC LIMIT 10`,
      )
      .bind(zona.id)
      .all<{
        id: string;
        estado: string;
        creado_en: string;
        motivo: string;
        total: number | null;
        cliente: string;
        conductor: string | null;
        asignar_s: number | null;
      }>(),
  ]);
  const seg = (x: number | null | undefined) => (x == null ? null : Math.round(Number(x)));
  c.header('Cache-Control', 'private, no-store');
  return c.json({
    zona: { id: zona.id, nombre: zona.nombre },
    carreras: {
      pedidas: n(cuentas?.pedidas),
      hechas: n(cuentas?.hechas),
      enCurso: n(cuentas?.en_curso),
      canceladas: n(cuentas?.canceladas),
      sinConductor: n(cuentas?.sin_conductor),
      noShow: n(cuentas?.no_show),
    },
    tiempos: {
      asignarS: seg(tiempos?.asignar),
      llegarS: seg(tiempos?.llegar),
      viajeS: seg(tiempos?.viaje),
    },
    ultimas: ultimas.results.map((u) => ({
      id: u.id,
      estado: u.estado,
      creadoEn: u.creado_en,
      motivo: u.motivo,
      total: u.total,
      cliente: u.cliente,
      conductor: u.conductor,
      asignarS: seg(u.asignar_s),
    })),
  });
});
