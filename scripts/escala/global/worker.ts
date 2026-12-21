import entrada from '../../../apps/servidor/src/index';
import { RUTAS_ARRANQUE } from '../../../apps/servidor/src/arranqueConductor';
import { esCargaDeVistaPrevia } from '../../../apps/servidor/src/vistaPrevia';
import { huellaEsquema } from '../../../apps/servidor/src/esquema';
const nombre = 'divoox-preview-f13-global';
const origen = 'https://divoox-preview-f13-global.divoox-global.workers.dev';
const lecturas = new Set([
  ...RUTAS_ARRANQUE,
  '/datos/cuentas/yo',
  '/datos/version-app/repartidor',
  '/datos/pregunta-corta',
  '/datos/repartidor/ofertas',
  '/datos/conductor/operaciones/ofertas',
  '/datos/repartidor/demanda',
  '/datos/banners',
  '/datos/cuentas/pais-sugerido',
  '/datos/conductor/arranque',
]);
interface Entorno {
  DB: D1Database;
  VISTA_PREVIA_BASE: string;
  LLAVE_F13?: string;
}
let huella: string | undefined;
export default {
  async fetch(req: Request, env: Entorno, ctx: ExecutionContext) {
    const url = new URL(req.url);
    const clave = env.LLAVE_F13;
    const fallo = () => new Response(null, { status: 403 });
    if (
      url.origin !== origen ||
      env.VISTA_PREVIA_BASE !== nombre ||
      !clave ||
      clave.length < 32 ||
      !esCargaDeVistaPrevia(req.url, req.headers.get('x-carga-sondeo') ?? undefined, clave)
    )
      return fallo();
    const control = req.method === 'GET' && url.pathname === '/f13/comprobar';
    if (!control) {
      const perfil = /^Bearer carga-arranque-(\d{6})$/.exec(req.headers.get('authorization') ?? '');
      if (!perfil || Number(perfil[1]) < 1 || Number(perfil[1]) > 300) return fallo();
      if (
        !(req.method === 'GET' && lecturas.has(url.pathname)) &&
        !(req.method === 'POST' && url.pathname === '/datos/repartidor/ubicacion')
      )
        return fallo();
    }
    // Antes de entregar la base a la aplicación, validar ambas marcas y la migración.
    const marca = await env.DB.prepare(
      `SELECT destino,modo,
 (SELECT valor FROM config WHERE clave='vista_previa_base') base,
 (SELECT valor FROM config WHERE clave='esquema_huella') huella,
 (SELECT valor FROM config WHERE clave='pregunta_corta') sondeo
 FROM f13_aislamiento WHERE id=1`,
    )
      .first()
      .catch(() => null);
    if (
      !marca ||
      marca.destino !== nombre ||
      marca.modo !== 'sintetico' ||
      marca.base !== nombre ||
      marca.huella !== (huella ??= huellaEsquema('pruebas')) ||
      marca.sondeo !== JSON.stringify({ driver: { modo: 'todas', ciudades: [] } })
    )
      return new Response(null, { status: 503 });
    if (control) return Response.json({ destino: nombre, modo: 'sintetico', huella });
    return entrada.fetch(
      req,
      {
        DB: env.DB,
        VISTA_PREVIA_BASE: nombre,
        SITIO_URL: origen,
        RELOJ_SECRETO: clave,
        RETIROS_APAGADOS: '1',
        WHATSAPP_PRESUPUESTO_DIA_USD: '0',
      },
      ctx,
    );
  },
};

// La herramienta local llama a la migración del propio paquete minificado.
// No hay ruta HTTP de migración, administración ni SQL.
export { asegurarEsquema as prepararSQLiteLocal } from '../../../apps/servidor/src/esquema';
