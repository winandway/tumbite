import { Hono } from 'hono';
import { z } from 'zod';
import type { Env } from '../env';
import { type Variables, base, exigir } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';
import { esDueno } from '../accesoInterno';
import {
  apuntarConductor,
  estadoConductorFundador,
  primeraCarreraDeCliente,
  guardarZonaFundador,
  incluirConductorFundador,
  nombrarBronce,
  sacarConductorFundador,
  resumenFundador,
} from '../fundador';

/**
 * C-PROMO-CONDUCTOR-FUNDADOR — las rutas del programa «El Aguinaldo Divoox».
 * - El conductor ve el programa: participa por defecto (12 dic 2026) y no existe ruta para salirse.
 *   «apuntarme» queda solo para las apps viejas (no escribe nada).
 * - El equipo ve el panel y saca a un conductor que lo pidió por su Gerente de Zona (o lo vuelve a
 *   incluir), con motivo. Solo el DUEÑO enciende o apaga una zona y nombra a un Conductor Fundador
 *   Bronce (con motivo, en la auditoría).
 */
export const fundador = new Hono<{ Bindings: Env; Variables: Variables }>();

fundador.get('/conductor/fundador', async (c) => {
  const u = exigir(c, 'repartidor');
  return c.json({ fundador: await estadoConductorFundador(base(c), u.id) });
});

fundador.post('/conductor/fundador/apuntarme', async (c) => {
  const u = exigir(c, 'repartidor');
  const d = await leerCuerpo(c, z.object({ acepto: z.literal(true) }));
  void d;
  return c.json({ fundador: await apuntarConductor(base(c), u.id) });
});

// La tarjeta del inicio del cliente (solo lee).
fundador.get('/cliente/primera-carrera', async (c) => {
  const u = exigir(c);
  return c.json({
    primeraCarrera: u.rol === 'cliente' ? await primeraCarreraDeCliente(base(c), u.id) : null,
  });
});

fundador.get('/admin/fundador', async (c) => {
  const u = exigir(c, 'admin');
  return c.json({ ...(await resumenFundador(base(c))), dueno: esDueno(c.env, u.correo) });
});

const motivo = z.string().trim().max(300).default('');
const exigirDueno = (env: Env, correo: string) => {
  if (!esDueno(env, correo))
    throw new ErrorDatos('Este cambio lo hace solo el dueño de Divoox. Pídeselo.', undefined, 403);
};
const exigirMotivo = (m: string) => {
  if (m.length < 5)
    throw new ErrorDatos('Escribe el motivo: queda en la auditoría con tu nombre.', 'motivo', 422);
};

fundador.put('/admin/fundador/zonas/:zona', async (c) => {
  const u = exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z.object({
      activa: z.boolean(),
      topeConductores: z.number().int().min(1).max(10_000).default(100),
      carrerasMax: z.number().int().min(1).max(500).default(20),
      montoMax: z.number().int().min(1).max(2_000).default(200),
      topeDiario: z.number().int().min(1).max(50).default(6),
      radioKm: z.number().int().min(1).max(50).default(9),
      // Fecha tope «AAAA-MM-DD» o «AAAA-MM-DD HH:MM:SS» (UTC); null = la que tenía o 30 días.
      venceEn: z
        .string()
        .trim()
        .refine(
          (v) =>
            /^\d{4}-\d{2}-\d{2}$/.test(v.slice(0, 10)) &&
            (v.length === 10 || /^ \d{2}:\d{2}:\d{2}$/.test(v.slice(10))),
          'Escribe la fecha como AAAA-MM-DD.',
        )
        .nullable()
        .default(null)
        .transform((v) => (v && v.length === 10 ? `${v} 23:59:59` : v)),
      motivo,
    }),
  );
  exigirDueno(c.env, u.correo);
  exigirMotivo(d.motivo);
  const zonaId = c.req.param('zona');
  const zona = await base(c).prepare('SELECT 1 FROM zonas WHERE id = ?').bind(zonaId).first();
  if (!zona) throw new ErrorDatos('Esa zona no existe.', 'zona', 404);
  await guardarZonaFundador(base(c), u.id, { zonaId, ...d });
  return c.json(await resumenFundador(base(c)));
});

// La salida del programa existe solo por administración (el conductor se lo pide a su Gerente).
fundador.post('/admin/fundador/conductores/:id/sacar', async (c) => {
  const u = exigir(c, 'admin');
  const d = await leerCuerpo(c, z.object({ motivo }));
  exigirMotivo(d.motivo);
  await sacarConductorFundador(base(c), {
    conductorId: c.req.param('id'),
    autorId: u.id,
    motivo: d.motivo,
  });
  return c.json(await resumenFundador(base(c)));
});

fundador.post('/admin/fundador/conductores/:id/incluir', async (c) => {
  const u = exigir(c, 'admin');
  const d = await leerCuerpo(c, z.object({ motivo }));
  exigirMotivo(d.motivo);
  await incluirConductorFundador(base(c), {
    conductorId: c.req.param('id'),
    autorId: u.id,
    motivo: d.motivo,
  });
  return c.json(await resumenFundador(base(c)));
});

fundador.post('/admin/fundador/bronce', async (c) => {
  const u = exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z.object({
      telefono: z.string().trim().min(7).max(30),
      zonaId: z.string().trim().min(2).max(80),
      motivo,
    }),
  );
  exigirDueno(c.env, u.correo);
  exigirMotivo(d.motivo);
  const r = await nombrarBronce(base(c), { ...d, autorId: u.id });
  return c.json({ nombrado: r, ...(await resumenFundador(base(c))) });
});
