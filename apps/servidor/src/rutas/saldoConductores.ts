import { gerentesDeVarios } from '../gerentesZona';
import { Hono } from 'hono';
import {
  TOPE_REGALOS_ZONA,
  anotarFirmaTope,
  exigirFirmaTope,
  programasDeRegalo,
} from '../topeRegalosZona';
import { esDueno } from '../accesoInterno';
import { z } from 'zod';
import type { Env } from '../env';
import { type Variables, base, exigir } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';
import { hacerOPedirAprobacion } from '../finanzas/controlDual';
import {
  cargarSaldoConductor,
  fiadoMaximoDe,
  idCargaConClave,
  cuentaDeConductor,
  topesSaldoDe,
  cargasDeConductor,
  conductoresDeCiudad,
  guardarRegaloConductorNuevo,
  VIGENCIA_REGALO_MAXIMA_DIAS,
  leerRegalosConductorNuevo,
  regalosASaldo,
  darRegaloConductorNuevo,
} from '../saldoConductores';
import { guardarRegaloComercio, leerRegalosComercio } from '../regaloComercio';
import { deudaFiado } from '../saldoFiadoSql';
import { CLASES_CARGA, etiquetaMotivoRecibo, formatearMonto } from '@tumbite/compartido';

/**
 * C-SALDO-CONDUCTOR (17 nov 2026): la vista de conductores por ciudad del superadmin, la carga
 * manual de saldo (con la doble firma del dinero), el regalo de arranque por ciudad y el «pasar a mi
 * saldo» de los regalos del conductor. La lógica vive en `saldoConductores.ts`.
 */
export const saldoConductores = new Hono<{ Bindings: Env; Variables: Variables }>();

saldoConductores.get('/admin/conductores-ciudad', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const { results: zonas } = await db
    .prepare(
      // Todas las ciudades activas, aunque todavía no tengan conductores (se les puede preparar el
      // regalo de arranque antes de que llegue el primero).
      `SELECT z.id, z.nombre, z.pais, z.moneda FROM zonas z
        WHERE z.activa = 1 ORDER BY z.pais DESC, z.nombre LIMIT 200`,
    )
    .all<{ id: string; nombre: string; pais: string; moneda: string }>();
  const pedida = c.req.query('zona');
  const zona = zonas.find((z) => z.id === pedida) ?? zonas[0];
  const ciudad = zona ? await conductoresDeCiudad(db, zona.id) : null;
  // C-GERENTE-ZONA: el chulito azul del Gerente de Zona (una lectura para la ciudad).
  const gerentes = await gerentesDeVarios(db, ciudad?.conductores.map((x) => x.id) ?? []);
  return c.json({
    zonas,
    ciudad: ciudad && {
      ...ciudad,
      conductores: ciudad.conductores.map((x) => ({ ...x, esGerente: gerentes.has(x.id) })),
    },
    regalosNuevos: await leerRegalosConductorNuevo(db),
    regalosComercio: await leerRegalosComercio(db),
    // C-TOPES-SALDO-MONEDA: los topes de la moneda de la ciudad elegida.
    topes: topesSaldoDe(zona?.moneda),
  });
});

saldoConductores.get('/admin/conductores-ciudad/:id/cargas', async (c) => {
  exigir(c, 'admin');
  return c.json({ cargas: await cargasDeConductor(base(c), c.req.param('id')) });
});

/** Cargar saldo a mano: bajo el límite de la persona lo hace de una vez; por encima, con otra firma. */
saldoConductores.post('/admin/conductores-ciudad/:id/saldo', async (c) => {
  exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z
      .object({
        // El tope depende de la moneda del conductor: se comprueba abajo, antes de pedir la firma.
        monto: z.number().int().min(1),
        // C-FIADO-RECIBO: el motivo de la lista fija. Sin él (pantallas anteriores) vale el texto.
        clase: z.enum(CLASES_CARGA).optional(),
        motivo: z.string().trim().max(120).default(''),
        nota: z.string().trim().max(80).default(''),
        comprobante: z.string().trim().max(80).default(''),
        // La clave del pedido: el mismo toque dos veces es una sola carga.
        clave: z.string().trim().min(8).max(80).optional(),
      })
      .refine((v) => v.clase !== undefined || v.motivo.length >= 3, {
        message: 'Elige el motivo de la carga.',
        path: ['motivo'],
      }),
  );
  const conductorId = c.req.param('id');
  const db = base(c);
  const cuenta = await cuentaDeConductor(db, conductorId);
  if (d.monto > topesSaldoDe(cuenta.moneda).cargaMaxima)
    throw new ErrorDatos('Esa carga pasa el máximo permitido de Divoox por carga.', 'monto', 400);
  const motivo = d.clase ? etiquetaMotivoRecibo(d.clase, 'es') : d.motivo;
  if (d.clave) {
    // Si esa carga ya se hizo, se devuelve tal cual: no vuelve a pasar por el control del dinero.
    const id = await idCargaConClave(conductorId, d.clave);
    if (
      await db.prepare('SELECT 1 AS si FROM cargas_saldo_conductor WHERE id = ?').bind(id).first()
    )
      return c.json(
        await cargarSaldoConductor(db, {
          conductorId,
          monto: d.monto,
          motivo,
          comprobante: d.comprobante,
          autorId: '',
          clase: d.clase,
          nota: d.nota,
          clave: d.clave,
        }),
      );
  }
  if (d.clase === 'fiado') {
    // Antes de pedir firmas: un fiado que pasaría el tope de deuda se rechaza diciendo cuánto debe.
    const debe = await deudaFiado(db, conductorId, cuenta.moneda);
    const tope = fiadoMaximoDe(cuenta.moneda);
    if (debe + d.monto > tope)
      throw new ErrorDatos(
        `Esta persona ya debe ${formatearMonto(debe, cuenta.moneda, 'es')} de fiado. Con esta carga pasaría el máximo de ${formatearMonto(tope, cuenta.moneda, 'es')} que se le puede fiar.`,
        'monto',
        422,
      );
  }
  return hacerOPedirAprobacion(c, {
    tipo: 'saldo_conductor',
    objeto: conductorId,
    monto: d.monto,
    motivo,
    datos: {
      conductorId,
      monto: d.monto,
      motivo,
      comprobante: d.comprobante,
      clase: d.clase ?? '',
      nota: d.nota,
      clave: d.clave ?? '',
    },
  });
});

saldoConductores.put('/admin/regalo-conductor-nuevo/:zona', async (c) => {
  const u = exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z.object({
      // Los topes dependen de la moneda de la ciudad: los comprueba `guardarRegaloConductorNuevo`.
      monto: z.number().int().min(1),
      presupuesto: z.number().int().min(1),
      activo: z.boolean(),
      // C-REGALO-CONDUCTOR-TOPE-VENCE: vacío = sin tope del día / el regalo no vence.
      topeDiario: z.number().int().min(1).nullable().default(null),
      vigenciaDias: z
        .number()
        .int()
        .min(1)
        .max(VIGENCIA_REGALO_MAXIMA_DIAS)
        .nullable()
        .default(null),
      // C-REGALOS-TOPE-ZONA: el motivo del dueño cuando el cambio pide su firma.
      motivo: z.string().trim().max(300).nullable().optional(),
    }),
  );
  const ciudad = await base(c)
    .prepare('SELECT moneda FROM zonas WHERE id = ?')
    .bind(c.req.param('zona'))
    .first<{ moneda: string }>();
  const topes = topesSaldoDe(ciudad?.moneda);
  if (d.monto > topes.regaloNuevoMaximo)
    throw new ErrorDatos(
      'Ese regalo pasa el máximo permitido de Divoox por conductor.',
      'monto',
      400,
    );
  if (d.presupuesto > topes.presupuestoRegaloNuevoMaximo)
    throw new ErrorDatos('Ese presupuesto pasa el máximo permitido de Divoox.', 'presupuesto', 400);
  const db = base(c);
  const { motivo, ...datos } = d;
  const firma = await exigirFirmaTope(c.env, db, u, {
    programa: 'conductor_nuevo',
    zonaId: c.req.param('zona'),
    motivo,
    despues: {
      activo: d.activo,
      monto: d.monto,
      presupuesto: d.presupuesto,
      diario: d.topeDiario,
      moneda: (ciudad?.moneda ?? 'USD').toUpperCase(),
    },
  });
  const regalo = await guardarRegaloConductorNuevo(db, {
    zonaId: c.req.param('zona'),
    ...datos,
    autorId: u.id,
  });
  await anotarFirmaTope(db, u.id, firma);
  return c.json({ regalo });
});

/**
 * C-REGALOS-TOPE-ZONA: qué programas de regalo hay encendidos en cada zona, con lo gastado, la suma de
 * la zona frente al tope (100 USD, 25 USD al día) y si quien mira es el dueño (el único que firma).
 * Solo lee.
 */
saldoConductores.get('/admin/regalos-zona', async (c) => {
  const u = exigir(c, 'admin');
  const db = base(c);
  c.header('cache-control', 'private, no-store');
  const [programas, zonas] = await Promise.all([
    programasDeRegalo(db),
    db
      .prepare('SELECT id, nombre, pais, moneda FROM zonas LIMIT 500')
      .all<{ id: string; nombre: string; pais: string; moneda: string | null }>()
      .then((r) => r.results),
  ]);
  return c.json({
    programas,
    zonas,
    tope: TOPE_REGALOS_ZONA,
    dueno: esDueno(c.env, u.correo),
  });
});

/**
 * El conductor pasa a su saldo, con un toque, lo que Divoox le debe por regalos de pasajeros.
 * C-GANANCIAS-A-SALDO: `monto` (centavos) pasa solo esa parte; sin él, todo.
 */
saldoConductores.post('/repartidor/regalos/a-saldo', async (c) => {
  const u = exigir(c, 'repartidor');
  const d = await leerCuerpo(
    c,
    z.object({ monto: z.number().int().min(1).max(100_000_000).optional() }),
  );
  const clave = c.req.header('idempotency-key');
  if (clave !== undefined && (!/^[A-Za-z0-9_-]{8,80}$/.test(clave) || !d.monto))
    throw new ErrorDatos('Revisa el monto y la clave de la solicitud.', undefined, 400);
  return c.json(await regalosASaldo(base(c), u.id, d.monto, clave));
});

// C-REGALO-COMERCIO-NUEVO: el regalo de bienvenida del negocio por ciudad (mismas reglas que el del
// conductor). Se lee y se cambia desde «Saldo de conductores», al lado del regalo de arranque.
saldoConductores.get('/admin/regalo-comercio-nuevo', async (c) => {
  exigir(c, 'admin');
  return c.json({ regalos: await leerRegalosComercio(base(c)) });
});

saldoConductores.put('/admin/regalo-comercio-nuevo/:zona', async (c) => {
  const u = exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z.object({
      monto: z.number().int().min(1),
      presupuesto: z.number().int().min(1),
      activo: z.boolean(),
      topeDiario: z.number().int().min(1).nullable().default(null),
      vigenciaDias: z
        .number()
        .int()
        .min(1)
        .max(VIGENCIA_REGALO_MAXIMA_DIAS)
        .nullable()
        .default(null),
      // C-REGALOS-TOPE-ZONA: el motivo del dueño cuando el cambio pide su firma.
      motivo: z.string().trim().max(300).nullable().optional(),
    }),
  );
  const db = base(c);
  const { motivo, ...datos } = d;
  const zonaCom = await db
    .prepare('SELECT moneda FROM zonas WHERE id = ?')
    .bind(c.req.param('zona'))
    .first<{ moneda: string }>();
  const firma = await exigirFirmaTope(c.env, db, u, {
    programa: 'comercio_nuevo',
    zonaId: c.req.param('zona'),
    motivo,
    despues: {
      activo: d.activo,
      monto: d.monto,
      presupuesto: d.presupuesto,
      diario: d.topeDiario,
      moneda: (zonaCom?.moneda ?? 'USD').toUpperCase(),
    },
  });
  const regalo = await guardarRegaloComercio(db, {
    zonaId: c.req.param('zona'),
    ...datos,
    autorId: u.id,
  });
  await anotarFirmaTope(db, u.id, firma);
  return c.json({ regalo });
});

/**
 * C-REGALO-ARRANQUE-LOTE (30 nov 2026, roadmap 0.45): en Verificaciones, el equipo marca varios
 * conductores y les da el regalo de arranque de su ciudad de una vez. Una vez en la vida y dentro del
 * presupuesto de cada ciudad (la misma pieza de siempre, en modo «a mano»). Cada uno dice qué pasó y
 * todo queda en la auditoría con el nombre de quien lo dio.
 */
export const MAX_REGALO_LOTE = 50;
saldoConductores.post('/admin/regalo-arranque/lote', async (c) => {
  const u = exigir(c, 'admin');
  const db = base(c);
  const d = await leerCuerpo(
    c,
    z.object({ ids: z.array(z.string().trim().min(1).max(64)).min(1).max(MAX_REGALO_LOTE) }),
  );
  const ids = [...new Set(d.ids)];
  const resultados: {
    id: string;
    nombre: string;
    monto: number;
    motivo: 'dado' | 'ya_lo_tenia' | 'sin_regalo_en_su_ciudad' | 'no_es_conductor';
  }[] = [];
  for (const id of ids) {
    const f = await db
      .prepare(
        `SELECT u.nombre, u.rol, r.zona_id,
                EXISTS (SELECT 1 FROM cargas_saldo_conductor c WHERE c.conductor_id = u.id AND c.tipo = 'regalo_nuevo') AS ya
           FROM usuarios u LEFT JOIN repartidores r ON r.usuario_id = u.id WHERE u.id = ?`,
      )
      .bind(id)
      .first<{ nombre: string; rol: string; zona_id: string | null; ya: number }>();
    if (!f || f.rol !== 'repartidor' || !f.zona_id) {
      resultados.push({ id, nombre: f?.nombre ?? '', monto: 0, motivo: 'no_es_conductor' });
      continue;
    }
    if (Number(f.ya) === 1) {
      resultados.push({ id, nombre: f.nombre, monto: 0, motivo: 'ya_lo_tenia' });
      continue;
    }
    const monto = await darRegaloConductorNuevo(db, id, c.env, { manual: true });
    resultados.push({
      id,
      nombre: f.nombre,
      monto,
      motivo: monto > 0 ? 'dado' : 'sin_regalo_en_su_ciudad',
    });
  }
  const dados = resultados.filter((r) => r.motivo === 'dado');
  if (dados.length)
    await db
      .prepare(
        'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
      )
      .bind(
        u.id,
        'regalo_arranque_lote',
        dados.map((r) => r.id).join(','),
        null,
        JSON.stringify(dados.map((r) => ({ id: r.id, monto: r.monto }))),
      )
      .run();
  return c.json({ resultados, dados: dados.length });
});
