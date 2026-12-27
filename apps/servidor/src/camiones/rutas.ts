import { Hono } from 'hono';
import type { Env } from '../env';
import type { Variables } from '../sesion';
import { camionesCliente } from './cliente';
import { camionesConductor } from './conductor';
import { camionesEquipo } from './equipo';
import { camionesLlamada } from './llamada';
import { papelesCamion } from './papelesCamion';
import { camionesPermisos } from './permisos';

/**
 * C-CAMIONES-CLASIFICADOS (26 dic 2026) — Venezuela, visible desde cualquier país. Todas las rutas de
 * Camiones bajo `/datos`. Plano: docs/PLANO-CAMIONES-CLASIFICADOS.md.
 */
export const camiones = new Hono<{ Bindings: Env; Variables: Variables }>();
// Primero las del conductor y las del equipo: sus direcciones son fijas y no chocan con `/camiones/:id`.
camiones.route('/', papelesCamion);
camiones.route('/', camionesConductor);
camiones.route('/', camionesEquipo);
camiones.route('/', camionesLlamada);
camiones.route('/', camionesPermisos);
camiones.route('/', camionesCliente);
