import { Hono } from 'hono';
import { z } from 'zod';
import {
  PERMISOS_GERENTE_CONSTRUIDOS,
  PERMISO_REGISTROS,
  PERMISO_REGISTROS_CONTACTO,
} from '@tumbite/compartido';
import type { Env } from '../env';
import { type Variables, base, exigir } from '../sesion';
import { leerCuerpo } from '../validar';
import { limiteIntentos } from '../seguridad';
import { exigirAgente } from './agentes';
import {
  exigirPermisoGerente,
  listarGerencia,
  ponerPermisoGerente,
  ponerPermisoMasivo,
  tienePermisoGerente,
} from '../permisosGerente';
import { leerRegistrosCiudad } from '../registrosCiudad';

/**
 * C-PALANCAS-GERENTE (12 dic 2026, Richard por Gerencia) — todos los países.
 *
 * - Panel del gerente: `GET /agent/signups`, los registros de SUS ciudades. Lleva la puerta única
 *   `exigirPermisoGerente`; la ciudad sale del gerente en la base, nunca de la petición.
 * - Superadministrador: ver a todos los gerentes con sus palancas, mover una, o moverla para toda una
 *   ciudad o un papel. Solo él (`dinero.configurar`, toda la empresa), con bitácora.
 */
export const permisosGerenteRutas = new Hono<{ Bindings: Env; Variables: Variables }>();

permisosGerenteRutas.get('/agent/signups', limiteIntentos(60, 60_000), async (c) => {
  const a = await exigirAgente(c);
  const db = base(c);
  const { alcance } = await exigirPermisoGerente(db, a, PERMISO_REGISTROS);
  const contacto = await tienePermisoGerente(db, a, PERMISO_REGISTROS_CONTACTO);
  return c.json(await leerRegistrosCiudad(db, a, { alcance, conContacto: contacto.activo }));
});

permisosGerenteRutas.get('/admin/permisos-gerentes', async (c) => {
  exigir(c, 'admin');
  return c.json({
    permisos: PERMISOS_GERENTE_CONSTRUIDOS,
    ciudades: await listarGerencia(base(c)),
  });
});

const papel = z.enum(['gerente', 'operaciones']);

permisosGerenteRutas.put('/admin/permisos-gerentes', async (c) => {
  const u = exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z.object({
      tipo: papel,
      id: z.string().min(1).max(80),
      permiso: z.string().min(1).max(60),
      activo: z.boolean(),
      alcance: z.enum(['zonas', 'pais']).optional(),
    }),
  );
  return c.json(await ponerPermisoGerente(base(c), u.id, d));
});

permisosGerenteRutas.put('/admin/permisos-gerentes/todos', async (c) => {
  const u = exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z.object({
      permiso: z.string().min(1).max(60),
      activo: z.boolean(),
      zonaId: z.string().min(1).max(40).optional(),
      papel: papel.optional(),
    }),
  );
  return c.json(await ponerPermisoMasivo(base(c), u.id, d));
});
