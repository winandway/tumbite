import type { Hono } from 'hono';
import type { Env } from '../env';
import { ofrecerProgramadas } from '../programadasAnticipadas';
import { type Variables, base } from '../sesion';
import { ErrorDatos } from '../validar';
import { MOTO_VE } from './diagnosticoMotoVe';

/**
 * C-PROGRAMADA-ANTICIPADA (17 dic 2026) — todos los países. El guion
 * scripts/staging/probar-programadas.mjs hace por la API, como las apps, el camino entero de una
 * carrera programada con aceptación anticipada: el pasajero la programa, sale la oferta de 60 s, el
 * conductor la toma con su comisión apartada, el otro no puede, el pasajero ve quién lo busca, se
 * suelta, se vuelve a tomar desde «Carreras programadas» y el pasajero cancela. Usa las cuentas fijas de
 * Moto en Venezuela (las deja listas probar-moto-venezuela.mjs). Estas rutas viven detrás de la puerta
 * del diagnóstico (solo sitio de pruebas, vista previa o local, con el secreto del reloj) y hacen solo
 * lo que una persona no hace con la app:
 *
 * - conectar al conductor de pruebas en la ciudad (sin abrir la app en un celular);
 * - correr UNA vez la tarea del reloj que ofrece las programadas (sin esperar al minuto).
 */
type App = Hono<{ Bindings: Env; Variables: Variables }>;

export function rutasProgramadasPrueba(diagnostico: App) {
  /** El conductor de pruebas, conectado en la ciudad de Venezuela que mande el guion, con su moto. */
  diagnostico.post('/interno/diagnostico/programadas/conectar', async (c) => {
    const db = base(c);
    const cuerpo = (await c.req.json().catch(() => ({}))) as { zonaId?: unknown };
    const zonaId =
      typeof cuerpo.zonaId === 'string' && /^VE-[A-Z0-9-]{2,30}$/.test(cuerpo.zonaId)
        ? cuerpo.zonaId
        : null;
    if (!zonaId) throw new ErrorDatos('Falta la ciudad de pruebas de Venezuela.', undefined, 422);
    const z = await db
      .prepare("SELECT id, lat, lng FROM zonas WHERE id = ? AND pais = 'VE'")
      .bind(zonaId)
      .first<{ id: string; lat: number; lng: number }>();
    if (!z) throw new ErrorDatos('Primero hay que abrir la ciudad de pruebas.', undefined, 409);
    const v = await db
      .prepare(
        "SELECT id FROM vehiculos WHERE conductor_id = ? AND tipo = 'moto' AND estado = 'aprobado' ORDER BY creado_en DESC LIMIT 1",
      )
      .bind(MOTO_VE.conductor)
      .first<{ id: string }>();
    if (!v)
      throw new ErrorDatos(
        'El conductor de pruebas no tiene una moto aprobada: corre antes probar-moto-venezuela.mjs.',
        undefined,
        409,
      );
    await db
      .prepare(
        `UPDATE repartidores SET conectado = 1, lat = ?, lng = ?, ubicacion_en = datetime('now'),
           zona_id = ?, vehiculo_activo_id = ? WHERE usuario_id = ?`,
      )
      .bind(z.lat, z.lng, z.id, v.id, MOTO_VE.conductor)
      .run();
    return c.json({ ok: true, punto: { lat: z.lat, lng: z.lng } });
  });

  /** Una vuelta de la tarea que ofrece las programadas (la misma del reloj de cada minuto). */
  diagnostico.post('/interno/diagnostico/programadas/ofrecer', async (c) => {
    const r = await ofrecerProgramadas(c.env, base(c));
    return c.json(r);
  });
}
