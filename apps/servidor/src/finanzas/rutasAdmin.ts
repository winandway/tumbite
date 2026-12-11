import { Hono } from 'hono';
import { z } from 'zod';
import {
  MODALIDADES,
  SERVICIOS_FINANCIEROS,
  TIPOS_CUENTA,
  desgloseServicioLogistico,
  esquemaCancelacion,
  esquemaRegla,
  QUIEN_PAGA,
} from '@tumbite/compartido';
import { verificarClave } from '../cripto';
import type { Env } from '../env';
import { type Variables, base, exigir } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';
import { hacerOPedirAprobacion } from './controlDual';
import {
  esquemaConfigRecargas,
  guardarConfigRecargas,
  leerConfigRecargas,
  movimientosEmpresa,
  empresaFinanciera,
  saldoEmpresa,
} from './billetera';
import {
  ahoraSql,
  filaPolitica,
  listarPoliticas,
  politicaPublica,
  sentenciaAuditoriaFin,
} from './politicas';
import { conciliarFinanzas, ultimaConciliacion } from './reloj';

/**
 * Divoox · Fase 4: SUPERADMIN financiero (prefijo /datos). Solo rol admin. Los ajustes manuales y
 * los reembolsos además piden la contraseña del administrador (permiso reforzado) y un motivo; todo
 * queda en la auditoría inmutable. Ningún cambio de tarifa es retroactivo.
 */
export const finanzasAdmin = new Hono<{ Bindings: Env; Variables: Variables }>();

const fechaHora = z
  .string()
  .refine(
    (s) =>
      /^\d{4}-\d{2}-\d{2}$/.test(s) ||
      /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}$/.test(s) ||
      /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}$/.test(s),
    'Fecha en formato AAAA-MM-DD HH:MM.',
  )
  .transform((s) => {
    const x = s.replace('T', ' ');
    return x.length === 10 ? `${x} 00:00:00` : x.length === 16 ? `${x}:00` : x;
  });

async function reforzado(c: Parameters<typeof base>[0], clave: string) {
  const u = exigir(c, 'admin');
  const f = await base(c)
    .prepare('SELECT clave_hash FROM usuarios WHERE id = ?')
    .bind(u.id)
    .first<{ clave_hash: string }>();
  if (!f || !(await verificarClave(clave, f.clave_hash)))
    throw new ErrorDatos('La contraseña no es correcta.', 'clave', 403);
  return u;
}

finanzasAdmin.get('/admin/finanzas/politicas', async (c) => {
  exigir(c, 'admin');
  return c.json({
    politicas: await listarPoliticas(base(c), {
      servicio: c.req.query('servicio') || undefined,
      pais: c.req.query('pais') || undefined,
    }),
    // C-COMISIONES-POR-CIUDAD: la hora del servidor, para decir qué rige sin el reloj del navegador.
    ahora: ahoraSql(),
  });
});

const esquemaPolitica = z
  .object({
    nombre: z.string().trim().min(3).max(120),
    servicio: z.enum(SERVICIOS_FINANCIEROS),
    tipoCuenta: z.enum(TIPOS_CUENTA),
    pais: z.string().regex(/^([A-Z]{2}|\*)$/, 'País en dos letras (o * para todos).'),
    ciudad: z.string().trim().min(2).max(80).nullable().default(null),
    empresaId: z.string().uuid().nullable().default(null),
    modalidad: z.enum(MODALIDADES),
    moneda: z.string().length(3).toUpperCase(),
    regla: esquemaRegla,
    descuentoPb: z.number().int().min(0).max(10_000).default(0),
    vigenteDesde: fechaHora.optional(),
    vigenteHasta: fechaHora.nullable().default(null),
    prioridad: z.number().int().min(-100).max(100).default(0),
    motivo: z.string().trim().min(5).max(500),
    revisionLegalAprobada: z.boolean().default(false),
    revisionLegalNota: z.string().trim().max(1000).default(''),
  })
  .refine((p) => !p.revisionLegalAprobada || p.revisionLegalNota.length >= 10, {
    message: 'Escribe la referencia de la revisión legal y comercial aprobada.',
    path: ['revisionLegalNota'],
  });

finanzasAdmin.post('/admin/finanzas/politicas', async (c) => {
  const u = exigir(c, 'admin');
  const d = await leerCuerpo(c, esquemaPolitica);
  const db = base(c);
  const ahora = ahoraSql();
  const desde = d.vigenteDesde ?? ahora;
  // Nunca retroactiva: una política nueva rige desde ahora en adelante.
  if (desde < ahora.slice(0, 16))
    throw new ErrorDatos('Una política nueva no puede empezar en el pasado.', 'vigenteDesde', 409);
  if (d.vigenteHasta && d.vigenteHasta <= desde)
    throw new ErrorDatos('La fecha final va después de la inicial.', 'vigenteHasta', 409);
  if (d.empresaId) await empresaFinanciera(db, d.empresaId);
  const id = crypto.randomUUID();
  await db.batch([
    db
      .prepare(
        `INSERT INTO politicas_financieras (id, nombre, servicio, tipo_cuenta, pais, ciudad, empresa_id, modalidad, moneda, regla_json,
           descuento_pb, vigente_desde, vigente_hasta, prioridad, revision_legal_aprobada, revision_legal_nota, motivo, creado_por)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        id,
        d.nombre,
        d.servicio,
        d.tipoCuenta,
        d.pais,
        d.ciudad,
        d.empresaId,
        d.modalidad,
        d.moneda,
        JSON.stringify(d.regla),
        d.descuentoPb,
        desde,
        d.vigenteHasta,
        d.prioridad,
        d.revisionLegalAprobada ? 1 : 0,
        d.revisionLegalNota,
        d.motivo,
        u.id,
      ),
    sentenciaAuditoriaFin(db, {
      actorId: u.id,
      accion: 'politica.crear',
      objeto: id,
      empresaId: d.empresaId,
      detalle: d,
    }),
  ]);
  return c.json({ politica: politicaPublica((await filaPolitica(db, id))!) }, 201);
});

/**
 * C-CANCELACION-POLITICA: políticas de cancelación por servicio y país. No se editan: crear una
 * nueva cierra la anterior del mismo servicio y país desde ahora (nunca hacia atrás).
 */
finanzasAdmin.get('/admin/finanzas/cancelaciones', async (c) => {
  exigir(c, 'admin');
  const { results } = await base(c)
    .prepare(
      'SELECT * FROM politicas_cancelacion ORDER BY activa DESC, servicio, pais, creado_en DESC LIMIT 200',
    )
    .all<Record<string, unknown>>();
  return c.json({
    politicas: results.map((f) => ({
      id: f.id,
      servicio: f.servicio,
      pais: f.pais,
      moneda: f.moneda,
      regla: JSON.parse(String(f.regla_json)) as unknown,
      vigenteDesde: f.vigente_desde,
      vigenteHasta: f.vigente_hasta,
      activa: Boolean(f.activa),
      revisionLegalAprobada: Boolean(f.revision_legal_aprobada),
      motivo: f.motivo,
    })),
  });
});

finanzasAdmin.post('/admin/finanzas/cancelaciones', async (c) => {
  const u = exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z.object({
      servicio: z.enum(SERVICIOS_FINANCIEROS),
      pais: z
        .string()
        .trim()
        .toUpperCase()
        .regex(/^([A-Z]{2}|\*)$/),
      moneda: z.string().trim().toUpperCase().length(3),
      regla: esquemaCancelacion,
      revisionLegalAprobada: z.boolean().default(false),
      motivo: z.string().trim().min(3, { error: 'Escribe el motivo.' }).max(300),
    }),
  );
  const db = base(c);
  const ahora = ahoraSql();
  const id = crypto.randomUUID();
  await db.batch([
    db
      .prepare(
        `UPDATE politicas_cancelacion SET activa = 0, vigente_hasta = ?
          WHERE servicio = ? AND pais = ? AND UPPER(moneda) = ? AND activa = 1`,
      )
      .bind(ahora, d.servicio, d.pais, d.moneda),
    db
      .prepare(
        `INSERT INTO politicas_cancelacion (id, servicio, pais, moneda, regla_json, vigente_desde, revision_legal_aprobada, motivo, creado_por)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        id,
        d.servicio,
        d.pais,
        d.moneda,
        JSON.stringify(d.regla),
        ahora,
        d.revisionLegalAprobada ? 1 : 0,
        d.motivo,
        u.id,
      ),
    sentenciaAuditoriaFin(db, {
      actorId: u.id,
      accion: 'cancelacion.crear',
      objeto: id,
      detalle: d,
    }),
  ]);
  return c.json({ id }, 201);
});

/**
 * C-QUIEN-PAGA-VIAJES (23 nov 2026): la palanca de quién paga la comisión de Divoox en los viajes
 * (Moto y Carro), por país y, si hace falta, por ciudad. Cambiarla vale para los viajes que se
 * cotizan desde ahora: cada viaje guarda el valor con que nació. Queda en la auditoría financiera.
 */
finanzasAdmin.get('/admin/finanzas/quien-paga', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const [filas, zonas] = await Promise.all([
    db
      .prepare(
        'SELECT pais, ciudad, servicio, valor, cambiado_por, cambiado_en FROM quien_paga_viajes ORDER BY pais, ciudad, servicio LIMIT 500',
      )
      .all<{
        pais: string;
        ciudad: string;
        servicio: string;
        valor: string;
        cambiado_por: string | null;
        cambiado_en: string;
      }>(),
    db
      .prepare('SELECT id, nombre, pais FROM zonas ORDER BY pais, nombre LIMIT 500')
      .all<{ id: string; nombre: string; pais: string }>(),
  ]);
  return c.json({
    reglas: filas.results.map((f) => ({
      pais: f.pais,
      ciudad: f.ciudad || null,
      // C-QUIEN-PAGA-SERVICIO: null = la regla vale para Moto y Carro.
      servicio: f.servicio || null,
      valor: f.valor,
      cambiadoEn: f.cambiado_en,
    })),
    ciudades: zonas.results.map((z) => ({ id: z.id, nombre: z.nombre, pais: z.pais })),
  });
});

finanzasAdmin.put('/admin/finanzas/quien-paga', async (c) => {
  const u = exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z.object({
      pais: z
        .string()
        .trim()
        .toUpperCase()
        .regex(/^[A-Z]{2}$/, { error: 'Elige el país.' }),
      /** Vacío o ausente: todo el país. */
      ciudad: z.string().trim().max(60).optional(),
      /** C-QUIEN-PAGA-SERVICIO: vacío o ausente = Moto y Carro. */
      servicio: z.enum(['', 'moto', 'carro']).optional(),
      /** «del_pais»: la ciudad deja su regla propia y sigue la del país. */
      valor: z.enum([...QUIEN_PAGA, 'del_pais']),
    }),
  );
  const db = base(c);
  const ciudad = d.ciudad ?? '';
  const servicio = d.servicio ?? '';
  if (ciudad) {
    const z0 = await db
      .prepare('SELECT 1 FROM zonas WHERE id = ? AND pais = ?')
      .bind(ciudad, d.pais)
      .first();
    if (!z0) throw new ErrorDatos('Esa ciudad no es de ese país.', 'ciudad', 422);
  } else if (d.valor === 'del_pais' && !servicio)
    throw new ErrorDatos('Elige quién paga en todo el país.', 'valor', 422);
  const antes = await db
    .prepare('SELECT valor FROM quien_paga_viajes WHERE pais = ? AND ciudad = ? AND servicio = ?')
    .bind(d.pais, ciudad, servicio)
    .first<{ valor: string }>();
  await db.batch([
    d.valor === 'del_pais'
      ? db
          .prepare('DELETE FROM quien_paga_viajes WHERE pais = ? AND ciudad = ? AND servicio = ?')
          .bind(d.pais, ciudad, servicio)
      : db
          .prepare(
            `INSERT INTO quien_paga_viajes (pais, ciudad, servicio, valor, cambiado_por, cambiado_en)
             VALUES (?, ?, ?, ?, ?, datetime('now'))
             ON CONFLICT (pais, ciudad, servicio) DO UPDATE SET valor = excluded.valor,
               cambiado_por = excluded.cambiado_por, cambiado_en = excluded.cambiado_en`,
          )
          .bind(d.pais, ciudad, servicio, d.valor, u.id),
    sentenciaAuditoriaFin(db, {
      actorId: u.id,
      accion: 'quien_paga.cambiar',
      objeto: `${ciudad ? `${d.pais}:${ciudad}` : d.pais}${servicio ? `:${servicio}` : ''}`,
      detalle: { antes: antes?.valor ?? (ciudad ? 'del_pais' : 'conductor'), despues: d.valor },
    }),
  ]);
  return c.json({ ok: true });
});

finanzasAdmin.post('/admin/finanzas/politicas/:pid/cerrar', async (c) => {
  const u = exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z.object({ desde: fechaHora.optional(), motivo: z.string().trim().min(5).max(500) }),
  );
  const db = base(c);
  const p = await filaPolitica(db, c.req.param('pid'));
  if (!p) throw new ErrorDatos('Esa política no existe.', undefined, 404);
  const hasta = d.desde ?? ahoraSql();
  if (hasta < ahoraSql().slice(0, 16))
    throw new ErrorDatos('Una política solo se cierra desde ahora en adelante.', 'desde', 409);
  // Si todavía no empezó a regir, cerrarla es apagarla (nunca llegó a cobrar nada).
  const antesDeEmpezar = hasta <= p.vigente_desde;
  await db
    .batch([
      antesDeEmpezar
        ? db
            .prepare(
              "UPDATE politicas_financieras SET activa = 0, cerrada_por = ?, cerrada_en = datetime('now') WHERE id = ?",
            )
            .bind(u.id, p.id)
        : db
            .prepare(
              "UPDATE politicas_financieras SET vigente_hasta = ?, cerrada_por = ?, cerrada_en = datetime('now') WHERE id = ?",
            )
            .bind(hasta, u.id, p.id),
      sentenciaAuditoriaFin(db, {
        actorId: u.id,
        accion: 'politica.cerrar',
        objeto: p.id,
        empresaId: p.empresa_id,
        detalle: { hasta, motivo: d.motivo },
      }),
    ])
    .catch((e: unknown) => {
      const m = String(e instanceof Error ? e.message : e);
      if (m.includes('politica_cierre_retroactivo') || m.includes('CHECK'))
        throw new ErrorDatos('Una política solo se cierra desde ahora en adelante.', 'desde', 409);
      throw e;
    });
  return c.json({ politica: politicaPublica((await filaPolitica(db, p.id))!) });
});

finanzasAdmin.post('/admin/finanzas/politicas/:pid/revision-legal', async (c) => {
  const u = exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z.object({ aprobada: z.boolean(), nota: z.string().trim().min(10).max(1000) }),
  );
  const db = base(c);
  const p = await filaPolitica(db, c.req.param('pid'));
  if (!p) throw new ErrorDatos('Esa política no existe.', undefined, 404);
  await db.batch([
    db
      .prepare(
        'UPDATE politicas_financieras SET revision_legal_aprobada = ?, revision_legal_nota = ? WHERE id = ?',
      )
      .bind(d.aprobada ? 1 : 0, d.nota, p.id),
    sentenciaAuditoriaFin(db, {
      actorId: u.id,
      accion: 'politica.revision_legal',
      objeto: p.id,
      detalle: d,
    }),
  ]);
  return c.json({ politica: politicaPublica((await filaPolitica(db, p.id))!) });
});

finanzasAdmin.get('/admin/finanzas/recargas-config/:pais', async (c) => {
  exigir(c, 'admin');
  return c.json({ config: await leerConfigRecargas(base(c), c.req.param('pais').toUpperCase()) });
});

finanzasAdmin.put('/admin/finanzas/recargas-config/:pais', async (c) => {
  const u = exigir(c, 'admin');
  const d = await leerCuerpo(c, esquemaConfigRecargas);
  const pais = c.req.param('pais').toUpperCase();
  if (!/^[A-Z]{2}$/.test(pais)) throw new ErrorDatos('País en dos letras.', 'pais');
  await guardarConfigRecargas(base(c), pais, d, u.id);
  return c.json({ config: await leerConfigRecargas(base(c), pais) });
});

finanzasAdmin.get('/admin/finanzas/empresas', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const { results } = await db
    .prepare('SELECT id, nombre, pais, moneda, estado FROM empresas ORDER BY nombre LIMIT 500')
    .all<{ id: string; nombre: string; pais: string; moneda: string; estado: string }>();
  const empresas = [];
  for (const e of results) empresas.push({ ...e, saldo: await saldoEmpresa(db, e) });
  return c.json({ empresas });
});

finanzasAdmin.get('/admin/finanzas/empresas/:eid/movimientos', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const e = await empresaFinanciera(db, c.req.param('eid'));
  const [mov, recargas, auditoria] = await Promise.all([
    movimientosEmpresa(db, e, { limite: 200, antesDe: c.req.query('antes') || undefined }),
    db
      .prepare(
        'SELECT * FROM recargas_empresa WHERE empresa_id = ? ORDER BY creado_en DESC LIMIT 100',
      )
      .bind(e.id)
      .all(),
    db
      .prepare('SELECT * FROM finanzas_auditoria WHERE empresa_id = ? ORDER BY id DESC LIMIT 100')
      .bind(e.id)
      .all(),
  ]);
  return c.json({
    empresa: e,
    saldo: await saldoEmpresa(db, e),
    movimientos: mov,
    recargas: recargas.results,
    auditoria: auditoria.results,
  });
});

finanzasAdmin.post('/admin/finanzas/empresas/:eid/ajuste', async (c) => {
  const d = await leerCuerpo(
    c,
    z.object({
      monto: z.number().int(),
      motivo: z.string().trim().min(10).max(500),
      clave: z.string().min(1).max(200),
    }),
  );
  await reforzado(c, d.clave);
  // C-CONTROL-DUAL: por encima del umbral lo aprueba otra persona del equipo.
  const empresaId = c.req.param('eid');
  if (!Number.isSafeInteger(d.monto) || d.monto === 0)
    throw new ErrorDatos('El monto no es válido.', 'monto', 400);
  return hacerOPedirAprobacion(c, {
    tipo: 'ajuste_billetera',
    objeto: empresaId,
    monto: d.monto,
    motivo: d.motivo,
    datos: { empresaId, monto: d.monto, motivo: d.motivo },
  });
});

finanzasAdmin.post('/admin/finanzas/recargas/:rid/reembolsar', async (c) => {
  const d = await leerCuerpo(
    c,
    z.object({
      monto: z.number().int().min(1),
      motivo: z.string().trim().min(10).max(500),
      clave: z.string().min(1).max(200),
    }),
  );
  await reforzado(c, d.clave);
  const recargaId = c.req.param('rid');
  return hacerOPedirAprobacion(c, {
    tipo: 'reembolso_recarga',
    objeto: recargaId,
    monto: d.monto,
    motivo: d.motivo,
    datos: { recargaId, monto: d.monto, motivo: d.motivo },
  });
});

finanzasAdmin.get('/admin/finanzas/conciliacion', async (c) => {
  exigir(c, 'admin');
  return c.json({ ultima: await ultimaConciliacion(base(c)) });
});

finanzasAdmin.post('/admin/finanzas/conciliacion', async (c) => {
  exigir(c, 'admin');
  return c.json({ resultado: await conciliarFinanzas(c.env, base(c)) });
});

finanzasAdmin.post('/admin/finanzas/simular-logistico', async (c) => {
  exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z.object({
      paquetes: z.number().int().min(1).max(10_000),
      tecnologiaPorPaquete: z.number().int().min(0),
      transportePorPaquete: z.number().int().min(0),
      conductorPb: z.number().int().min(0).max(10_000),
      procesadorPb: z.number().int().min(0).max(2000),
      procesadorFijo: z.number().int().min(0),
      impuestoPb: z.number().int().min(0).max(5000),
    }),
  );
  return c.json({ desglose: desgloseServicioLogistico(d) });
});
