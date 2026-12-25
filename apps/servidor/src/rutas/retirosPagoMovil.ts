import { Hono } from 'hono';
import { z } from 'zod';
import { nuevoId } from '../cripto';
import type { Env } from '../env';
import { guardarFoto } from '../fotoLimpia';
import {
  RETIRO_PAGO_MOVIL_MAXIMO,
  anularRetiroPagoMovil,
  revisarCapturaRetiro,
  capturaDe,
  correosRevisorExtra,
  estadoRetiroPagoMovil,
  pagarRetiroPagoMovil,
  pedirRetiroPagoMovil,
  prefijoCaptura,
  retiroDeZona,
  retirosDeLaZona,
  retirosParaElEquipo,
} from '../retirosPagoMovil';
import {
  corregirMiRetiro,
  corregirRetiroDeZona,
  devolverRetiroDeZona,
} from '../retirosPagoMovilCambios';
import { enManoDelGerente } from '../cajaGerente';
import { avisarFondoBsBajo } from '../fondoBsGerente';
import { limiteIntentos } from '../seguridad';
import { type Variables, base, exigir } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';
import { exigirAgente, exigirPinDeSesion, zPin } from './agentes';
import { exigirTopeOperador, firmar, nombreCorto } from '../gerentesOperaciones';
import { MAX_FOTO_BYTES, tipoReal } from './fotos';

/**
 * C-RETIRO-PAGO-MOVIL (7 dic 2026): las rutas del retiro que paga el Gerente de Zona.
 * - `/repartidor/retiro-pago-movil`: el conductor mira, pide y ve la captura de lo pagado.
 * - C-RETIRO-CORREGIR-DATOS: el conductor corrige su pago móvil (PATCH) mientras siga por pagar; el
 *   Gerente lo corrige (`/fix`) o lo devuelve (`/return`), con su PIN.
 * - `/agent/withdrawals*`: «Retiros por pagar» del Gerente (sesión propia del agente, solo su zona).
 * - `/admin/retiros-pago-movil*`: el equipo ve todos, con su captura, y anula uno por pagar.
 */
export const retirosPagoMovil = new Hono<{ Bindings: Env; Variables: Variables }>();

const zDatosPagoMovil = {
  banco: z.string().trim().min(1).max(60),
  cedula: z.string().trim().min(1).max(20),
  telefono: z.string().trim().min(1).max(20),
};

async function servirCaptura(env: Env, clave: string | null) {
  const archivo = clave && env.BUCKET ? await env.BUCKET.get(clave) : null;
  if (!archivo) throw new ErrorDatos('Eso ya no está disponible.', undefined, 404);
  return new Response(archivo.body, {
    headers: {
      'content-type': archivo.httpMetadata?.contentType ?? 'image/jpeg',
      'cache-control': 'private, no-store',
    },
  });
}

// ───────────────────────────── El conductor ─────────────────────────────

retirosPagoMovil.get('/repartidor/retiro-pago-movil', async (c) => {
  const u = exigir(c, 'repartidor');
  return c.json(await estadoRetiroPagoMovil(base(c), u.id));
});

retirosPagoMovil.post('/repartidor/retiro-pago-movil', limiteIntentos(20, 60_000), async (c) => {
  const u = exigir(c, 'repartidor');
  const d = await leerCuerpo(
    c,
    z.object({
      monto: z.number().int().min(1).max(RETIRO_PAGO_MOVIL_MAXIMO),
      ...zDatosPagoMovil,
    }),
  );
  return c.json({ retiro: await pedirRetiroPagoMovil(base(c), u.id, d) }, 201);
});

/** C-RETIRO-CORREGIR-DATOS: corrige banco, cédula o celular de SU retiro por pagar (nunca el monto). */
retirosPagoMovil.patch(
  '/repartidor/retiro-pago-movil/:id',
  limiteIntentos(20, 60_000),
  async (c) => {
    const u = exigir(c, 'repartidor');
    const d = await leerCuerpo(c, z.object(zDatosPagoMovil));
    const db = base(c);
    await corregirMiRetiro(db, u.id, c.req.param('id'), d);
    return c.json(await estadoRetiroPagoMovil(db, u.id));
  },
);

retirosPagoMovil.get('/repartidor/retiro-pago-movil/:id/captura', async (c) => {
  const u = exigir(c, 'repartidor');
  return servirCaptura(c.env, await capturaDe(base(c), c.req.param('id'), { conductorId: u.id }));
});

// ───────────────────────────── El Gerente de Zona ─────────────────────────────

retirosPagoMovil.get('/agent/withdrawals', async (c) => {
  const a = await exigirAgente(c);
  const db = base(c);
  const r = await retirosDeLaZona(db, a, correosRevisorExtra(c.env));
  // C-GERENTE-OPERACIONES: quién pagó cada uno («Carlos R.» de Operaciones o el Gerente).
  const firmas = await db
    .prepare(
      `SELECT f.objeto, o.nombre FROM operaciones_firmas f JOIN gerentes_operaciones o ON o.id = f.operador_id
        WHERE f.agente_id = ? AND f.tipo = 'retiro' AND f.creado_en > datetime('now', '-31 days')`,
    )
    .bind(a.id)
    .all<{ objeto: string; nombre: string }>();
  const quien = new Map(firmas.results.map((f) => [f.objeto, nombreCorto(f.nombre)]));
  return c.json({
    ...r,
    // C-GERENTE-OPERACIONES: el dinero de Divoox en la mano del Gerente nunca va a su Gerente de
    // Operaciones (él lleva su propia caja en «Mi caja»).
    caja: a.operador ? undefined : await enManoDelGerente(db, a.id),
    retiros: r.retiros.map((x) => ({ ...x, hechoPor: quien.get(x.id) ?? null })),
  });
});

/** La captura de la transferencia (obligatoria): privada, y solo vale para ESE retiro. */
retirosPagoMovil.post('/agent/withdrawals/:id/proof', limiteIntentos(20, 60_000), async (c) => {
  const a = await exigirAgente(c);
  const f = await retiroDeZona(base(c), a, c.req.param('id'), correosRevisorExtra(c.env));
  if (f.estado !== 'pendiente')
    throw new ErrorDatos('Ese retiro ya no está por pagar.', undefined, 409);
  const bytes = new Uint8Array(await c.req.arrayBuffer());
  if (bytes.byteLength === 0) throw new ErrorDatos('No llegó ninguna foto.', 'foto', 400);
  if (bytes.byteLength > MAX_FOTO_BYTES)
    throw new ErrorDatos('La foto pesa demasiado. El máximo es 3 MB.', 'foto', 413);
  const tipo = tipoReal(bytes);
  if (!tipo) throw new ErrorDatos('Sube una foto en JPG, PNG o WebP.', 'foto', 415);
  if (!c.env.BUCKET)
    throw new ErrorDatos(
      'El almacén de fotos no está disponible en este momento. Intenta más tarde.',
      undefined,
      503,
    );
  const clave = `${prefijoCaptura(f.id)}${nuevoId()}`;
  await guardarFoto(c.env.BUCKET, clave, bytes, tipo, { cacheControl: 'private, no-store' });
  return c.json({ captura: `foto:${clave}` }, 201);
});

retirosPagoMovil.post('/agent/withdrawals/:id/pay', limiteIntentos(20, 60_000), async (c) => {
  const a = await exigirAgente(c);
  const d = await leerCuerpo(
    c,
    z.object({
      captura: z.string().trim().min(1).max(300),
      referencia: z.string().trim().max(40).default(''),
      // C-CAJA-GERENTE: lo que muestra la captura (centavos de bolívares, o de dólares sin tasa).
      // Si no cuadra con lo que había que transferir, queda «en revisión» en su caja.
      montoCaptura: z.number().int().min(1).max(1_000_000_000_00),
      // C-REFERENCIA-UNICA-RETIRO: «El número es correcto» (paga, pero queda en revisión del equipo).
      confirmarReferencia: z.boolean().default(false),
      // C-RETIRO-CORREGIR-DATOS: el banco, la cédula y el celular que tenía en pantalla al transferir.
      vistos: z.object(zDatosPagoMovil).optional(),
    }),
  );
  const db = base(c);
  const id = c.req.param('id');
  // C-GERENTE-OPERACIONES: su tope de pagos del día (si el Gerente le puso uno) y su firma.
  if (a.operador) {
    const f = await retiroDeZona(db, a, id);
    if (f.estado === 'pendiente') await exigirTopeOperador(db, a, 'pago', Number(f.monto));
  }
  const retiro = await pagarRetiroPagoMovil(c.env, db, a, { id, ...d });
  if (retiro.estado === 'pagado') {
    const persona = await db
      .prepare(
        'SELECT u.nombre FROM retiros_pago_movil r JOIN usuarios u ON u.id = r.conductor_id WHERE r.id = ?',
      )
      .bind(id)
      .first<{ nombre: string }>();
    await firmar(db, a, {
      tipo: 'retiro',
      objeto: id,
      persona: persona?.nombre,
      monto: retiro.monto,
    });
  }
  // C-GERENTE-DOS-CAJAS: si su fondo en bolívares quedó bajo, el equipo lo ve. Nunca frena el pago.
  await avisarFondoBsBajo(db, a.id).catch((e: unknown) =>
    console.error('gerente: aviso de fondo bajo en bolívares', e),
  );
  return c.json({ retiro });
});

/**
 * C-RETIRO-CORREGIR-DATOS: corregir a qué pago móvil se transfiere y devolver el retiro mueven dinero
 * de otra persona: llevan el PIN de quien está en el panel, como pagar en efectivo.
 */
retirosPagoMovil.post('/agent/withdrawals/:id/fix', limiteIntentos(20, 60_000), async (c) => {
  const a = await exigirAgente(c);
  const { pin, ...d } = await leerCuerpo(c, z.object({ ...zDatosPagoMovil, pin: zPin }));
  const db = base(c);
  await exigirPinDeSesion(db, a, pin);
  await corregirRetiroDeZona(c.env, db, a, c.req.param('id'), d);
  return c.json({ ok: true });
});

retirosPagoMovil.post('/agent/withdrawals/:id/return', limiteIntentos(20, 60_000), async (c) => {
  const a = await exigirAgente(c);
  const { pin, motivo } = await leerCuerpo(
    c,
    z.object({ motivo: z.string().trim().min(5).max(200), pin: zPin }),
  );
  const db = base(c);
  await exigirPinDeSesion(db, a, pin);
  await devolverRetiroDeZona(c.env, db, a, c.req.param('id'), motivo);
  return c.json({ ok: true });
});

retirosPagoMovil.get('/agent/withdrawals/:id/proof', async (c) => {
  const a = await exigirAgente(c);
  return servirCaptura(c.env, await capturaDe(base(c), c.req.param('id'), { zonaId: a.zona_id }));
});

// ───────────────────────────── El equipo ─────────────────────────────

retirosPagoMovil.get('/admin/retiros-pago-movil', async (c) => {
  exigir(c, 'admin');
  const estado = c.req.query('estado');
  return c.json(
    await retirosParaElEquipo(
      base(c),
      estado && ['pendiente', 'pagado', 'anulado'].includes(estado) ? estado : undefined,
      correosRevisorExtra(c.env),
    ),
  );
});

retirosPagoMovil.get('/admin/retiros-pago-movil/:id/captura', async (c) => {
  exigir(c, 'admin');
  return servirCaptura(c.env, await capturaDe(base(c), c.req.param('id')));
});

/** C-CAJA-GERENTE: el equipo revisa la captura de un retiro pagado que no cuadra. */
retirosPagoMovil.post('/admin/retiros-pago-movil/:id/revision', async (c) => {
  const u = exigir(c, 'admin');
  const { resultado } = await leerCuerpo(c, z.object({ resultado: z.enum(['ok', 'no_coincide']) }));
  const db = base(c);
  await revisarCapturaRetiro(db, c.req.param('id'), resultado, u.id);
  await db
    .prepare(
      'INSERT INTO auditoria_admin (actor_id, accion, objeto, despues_json) VALUES (?, ?, ?, ?)',
    )
    .bind(u.id, 'retiro_pago_movil_revision', c.req.param('id'), JSON.stringify({ resultado }))
    .run();
  return c.json({ ok: true });
});

retirosPagoMovil.post('/admin/retiros-pago-movil/:id/anular', async (c) => {
  const u = exigir(c, 'admin');
  const { motivo } = await leerCuerpo(c, z.object({ motivo: z.string().trim().min(5).max(200) }));
  const db = base(c);
  await anularRetiroPagoMovil(db, c.req.param('id'), motivo);
  await db
    .prepare(
      'INSERT INTO auditoria_admin (actor_id, accion, objeto, despues_json) VALUES (?, ?, ?, ?)',
    )
    .bind(u.id, 'retiro_pago_movil_anular', c.req.param('id'), JSON.stringify({ motivo }))
    .run();
  return c.json(await retirosParaElEquipo(db, undefined, correosRevisorExtra(c.env)));
});
