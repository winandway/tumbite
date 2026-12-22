import { Hono } from 'hono';
import { origenDeDivision } from '@tumbite/compartido';
import type { Env } from '../env';
import { type Variables, base } from '../sesion';
import { flexEmpresas } from './empresas';
import { flexDueno } from './altaEmpresa';
import { flexManifiestos } from './manifiestos';
import { flexEtapas } from './etapas';
import { flexCobros } from './cobros';
import { flexTasas } from './tasas';
import { flexRetiro } from './retiro';
import { flexEnvios } from './envios';
import { flexUbicacion } from './ubicacion';
import { flexUbicacionLote } from './ubicacionLote';
import { flexBloquesAbiertos } from './bloquesAbiertos';
import { flexImportacion } from './importacion';
import { flexLotes } from './lotes';
import { flexClasificar } from './clasificar';
import { flexRutasEmpresa } from './rutasEmpresa';
import { flexConductor } from './conductor';
import { flexIntegraciones, despacharIntegraciones } from './integraciones';
import { flexOperaciones } from './operaciones';
import { flexRetencion } from './automatizacion';
import { flexExportar } from './exportar';
import { flexRecargasLocales } from './recargasLocales';
import { flexRutaCalles } from './rutaCalles';
import { flexSeguimientoPublico } from './seguimientoPublico';
import { despues } from './avisosFlex';
import { finanzasEmpresa } from '../finanzas/rutasEmpresa';

/**
 * Divoox Flex · API empresarial v1 (Fase 1). Se monta en /datos/v1/flex (nunca /api: regla de
 * YaDominios). Panel e integraciones usan las MISMAS rutas: cambia solo cómo se autentican
 * (sesión de un miembro o cabecera x-api-key de una clave de la empresa).
 */
export const flex = new Hono<{ Bindings: Env; Variables: Variables }>();
// Fase 3: después de cada escritura que salió bien, se intenta mandar enseguida lo que esa
// empresa tenga en la cola de integraciones (pocos, en segundo plano). El reloj repasa lo demás.
flex.use('*', async (c, next) => {
  await next();
  if (c.req.method === 'GET' || c.res.status >= 400) return;
  const empresaId = /\/empresas\/([^/]+)/.exec(c.req.path)?.[1];
  await despues(c, () =>
    despacharIntegraciones(c.env, base(c), {
      limite: 5,
      presupuestoMs: 8_000,
      ...(empresaId ? { empresaId } : {}),
    }),
  );
});
// C-DOMINIO-DIVISIONES (22 dic 2026): dónde vive el panel de empresas cuando es sitio aparte
// (flex.divoox.com). Pública y sin base: el panel de divoox.com la lee para mudar a la empresa allá.
flex.get('/sitio', (c) => {
  c.header('cache-control', 'public, max-age=300');
  return c.json({ sitio: origenDeDivision(c.env.FLEX_SITIO_URL) });
});
flex.route('/', flexEmpresas);
flex.route('/', flexDueno);
flex.route('/', flexManifiestos);
flex.route('/', flexEtapas);
flex.route('/', flexEnvios);
flex.route('/', flexUbicacion);
flex.route('/', flexUbicacionLote);
flex.route('/', flexBloquesAbiertos);
flex.route('/', flexImportacion);
flex.route('/', flexLotes);
flex.route('/', flexClasificar);
flex.route('/', flexRutasEmpresa);
flex.route('/', flexConductor);
flex.route('/', flexCobros);
flex.route('/', flexTasas);
flex.route('/', flexRetiro);
flex.route('/', flexIntegraciones);
flex.route('/', flexOperaciones);
flex.route('/', flexRetencion);
flex.route('/', flexExportar);
flex.route('/', flexRecargasLocales);
flex.route('/', flexRutaCalles);
flex.route('/', flexSeguimientoPublico);
flex.route('/', finanzasEmpresa);
