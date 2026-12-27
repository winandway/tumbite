import { Hono } from 'hono';
import {
  PERMISOS_FICHA_GERENTE,
  PERMISO_CORREGIR_NOMBRE,
  PERMISO_KYC_REVISAR,
  type PermisoInterno,
  permisoDeRuta,
} from '@tumbite/compartido';
import type { Env } from '../env';
import { type UsuarioSesion, type Variables, base } from '../sesion';
import { ErrorDatos } from '../validar';
import { anotarAccion } from '../agentes';
import { exigirAgente, gerenteActivo } from './agentes';
import { personaZona } from '../fichaZona';
import { exigirPermisoGerente, tienePermisoGerente } from '../permisosGerente';
import { HUELLA_PERMISOS } from '../accesoInterno';
import { asegurarCuentaSistemaGerente, nombreCuentaSistema } from '../cuentaSistemaGerente';
import { ponerSesionPuente } from '../puenteSesion';

/**
 * C-KYC-ZONA (15 dic 2026, Richard por Gerencia: «que Loriana y Fernando revisen y decidan la
 * verificación de documentos de los conductores de su zona igual que Verificaciones del superadmin,
 * pero solo de su ciudad») — todos los países.
 *
 * El panel de la ciudad usa la MISMA bandeja y la MISMA ficha del superadministrador: no hay una copia
 * de las reglas. Este puente recibe `/datos/agent/admin/<ruta>` con la sesión del panel del gerente y
 * la pasa a `/datos/admin/<ruta>` como si fuera una persona del equipo interno con:
 * - permiso `kyc.revisar` encendido para esa persona (C-PALANCAS-GERENTE: nace cerrado);
 * - SOLO las rutas de `RUTAS_KYC_ZONA` (lista cerrada; cualquier otra es 403 aunque el permiso exista);
 * - alcance de SU ciudad (el de la zona que mira el panel): fichas de otra ciudad = 404 y las listas
 *   recortadas, con el mismo alcance que ya usa el equipo interno (C-PERMISOS-FINOS);
 * - solo conductores (nunca comercios ni clientes) y la bandeja «tras el robot»: la revisión
 *   automática va primero y solo le llegan los casos que no pudo aprobar sola;
 * - su firma propia: una cuenta de sistema a su nombre (`asegurarCuentaSistemaGerente`). Cada decisión
 *   queda en `revisado_por`, `auditoria_admin` y `acciones_equipo` con su nombre.
 * - teléfonos y correos enmascarados, como para el resto del equipo sin ese permiso.
 */
export const puenteKycZona = new Hono<{ Bindings: Env; Variables: Variables }>();

/** Lo que el panel de la ciudad puede usar de Verificaciones. Nada de dinero, equipo ni configuración. */
export const RUTAS_KYC_ZONA: readonly string[] = [
  'GET /admin/kyc',
  'GET /admin/kyc/:id',
  'GET /admin/kyc/:id/foto/:pieza',
  'GET /admin/kyc/:id/control/:cid',
  'PATCH /admin/kyc/:id',
  'POST /admin/kyc/:id/miniatura',
  'GET /admin/conductores/:id/kyc',
  'POST /admin/conductores/:id/kyc/enviar',
  'POST /admin/conductores/:id/kyc/pedido',
  // C-PEDIDO-LO-RESUELVE-EL-EQUIPO: el Gerente también resuelve lo pedido de nuevo en su ciudad.
  'POST /admin/conductores/:id/kyc/pedido/aprobar',
  'POST /admin/conductores/:id/kyc/pedido/quitar-pausa',
  'GET /admin/conductores/:id/activacion',
  'GET /admin/conductores/luces',
  'GET /admin/verificacion/:id',
  'GET /admin/verificacion/:id/foto/:foto',
  'POST /admin/verificacion/:id/pedir-foto',
  'GET /admin/papeles-conductor',
  'GET /admin/papeles-conductor/:id/archivo',
  'PUT /admin/papeles-conductor/:id',
  'GET /admin/vehiculos',
  'GET /admin/vehiculos/:id/documentos/:doc/archivo',
  'PUT /admin/vehiculos/:id',
  'PUT /admin/vehiculos/:id/documentos/:doc',
  // C-GERENTE-FICHA-SIN-ERRORES (17 dic 2026): «Quitar lo que aprobó el robot» es la misma decisión de
  // identidad que ya pueden tomar (kyc.decidir, su ciudad): sin esta, el botón de la ficha daba error.
  'POST /admin/kyc/:id/corregir',
  // «Envíales lo que falta por WhatsApp»: UN envío a UNA persona de su ciudad (el mismo tope diario,
  // las 24 horas y la auditoría de siempre). Nunca los ajustes del canal ni el envío por zona.
  'POST /admin/camila/whatsapp/:id',
  // C-CORREGIR-NOMBRE (26 dic 2026): corregir el nombre mal escrito de UN conductor de su ciudad. Además
  // de «revisar verificaciones» pide su permiso propio (`RUTAS_CON_PERMISO_PROPIO`): nace cerrado.
  'GET /admin/kyc/:id/nombre',
  'POST /admin/kyc/:id/nombre',
];

/** Rutas del puente que, además de `kyc.revisar`, piden otro permiso del Gerente encendido. */
export const RUTAS_CON_PERMISO_PROPIO: Readonly<Record<string, string>> = {
  'GET /admin/kyc/:id/nombre': PERMISO_CORREGIR_NOMBRE,
  'POST /admin/kyc/:id/nombre': PERMISO_CORREGIR_NOMBRE,
};

/** Los permisos del equipo que usan esas rutas (la lista de arriba es la que manda). Una sola lista con el panel. */
const PERMISOS_PUENTE: PermisoInterno[] = [...PERMISOS_FICHA_GERENTE];

/** Rutas cuyo `:id` es una persona: tiene que ser un conductor (nunca un comercio ni un cliente). */
const ID_ES_CONDUCTOR = /^\/admin\/(kyc|conductores|verificacion|camila\/whatsapp)\/:id(\/|$)/;

type AppPuente = {
  fetch: (req: Request, env: Env, ctx?: ExecutionContext) => Promise<Response> | Response;
};
let appPuente: AppPuente | null = null;
/** `app.ts` se presenta aquí al arrancar (así el puente no importa la app entera). */
export function ponerAppPuente(app: AppPuente) {
  appPuente = app;
}

puenteKycZona.all('/agent/admin/*', async (c) => {
  const a = await exigirAgente(c);
  const db = base(c);

  const ruta = c.req.path.replace(/^\/datos\/agent\/admin\//, '/datos/admin/');
  const metodo = c.req.method === 'HEAD' ? 'GET' : c.req.method;
  const declarada = permisoDeRuta(metodo, ruta);
  const foto =
    metodo === 'GET' &&
    declarada &&
    [
      '/admin/kyc/:id/foto/:pieza',
      '/admin/verificacion/:id/foto/:foto',
      '/admin/papeles-conductor/:id/archivo',
      '/admin/vehiculos/:id/documentos/:doc/archivo',
    ].includes(declarada.patron);
  if (foto) {
    if (!(await tienePermisoGerente(db, a, PERMISO_KYC_REVISAR)).activo) {
      await exigirPermisoGerente(db, a, 'ficha.originales');
      if (a.operador || !(await gerenteActivo(db, a)))
        throw new ErrorDatos('Sin permiso.', undefined, 403);
    }
    const pieza = decodeURIComponent(ruta.split('/')[4] ?? '');
    const origen = declarada.patron.startsWith('/admin/vehiculos/')
      ? 'vehiculos'
      : declarada.patron.startsWith('/admin/papeles-conductor/')
        ? 'conductor_documentos'
        : null;
    const titular = origen
      ? await db
          .prepare(
            origen === 'vehiculos'
              ? 'SELECT conductor_id FROM vehiculos WHERE id=?'
              : 'SELECT conductor_id FROM conductor_documentos WHERE id=?',
          )
          .bind(pieza)
          .first<{ conductor_id: string }>()
      : { conductor_id: pieza };
    if (!titular) throw new ErrorDatos('Documento no disponible.', undefined, 404);
    await personaZona(db, a.zona_id, titular.conductor_id);
    await anotarAccion(db, a.id, 'consulta_original', a.operador?.id ?? a.id, ruta);
  } else await exigirPermisoGerente(db, a, PERMISO_KYC_REVISAR);
  if (!declarada || !RUTAS_KYC_ZONA.includes(`${metodo} ${declarada.patron}`))
    throw new ErrorDatos(
      'Esto no es parte de las verificaciones de tu ciudad.',
      undefined,
      403,
      'fuera_de_kyc_zona',
    );
  // C-CORREGIR-NOMBRE: lo que pide permiso propio no pasa solo con «revisar verificaciones».
  const propio = RUTAS_CON_PERMISO_PROPIO[`${metodo} ${declarada.patron}`];
  if (propio) await exigirPermisoGerente(db, a, propio);
  // La cuenta del panel firma como usuario de sistema. Comparar antes con el titular real.
  if (a.usuario_id && metodo !== 'GET' && !declarada.patron.startsWith('/admin/camila/')) {
    const pieza = decodeURIComponent(ruta.split('/')[4] ?? '');
    const consulta = declarada.patron.startsWith('/admin/vehiculos/')
      ? 'SELECT conductor_id FROM vehiculos WHERE id=?'
      : declarada.patron.startsWith('/admin/papeles-conductor/')
        ? 'SELECT conductor_id FROM conductor_documentos WHERE id=?'
        : null;
    const titular = consulta
      ? (await db.prepare(consulta).bind(pieza).first<{ conductor_id: string }>())?.conductor_id
      : pieza;
    if (titular === a.usuario_id)
      throw new ErrorDatos(
        'Otro verificador debe revisar tu cuenta.',
        undefined,
        403,
        'revision_propia',
      );
  }
  if (ID_ES_CONDUCTOR.test(declarada.patron)) {
    // El lugar del `:id` sale del patrón (`/admin/kyc/:id` y `/admin/camila/whatsapp/:id` no lo tienen igual).
    const lugar = declarada.patron.split('/').indexOf(':id') + 1; // +1: la ruta real lleva «/datos»
    const id = decodeURIComponent(ruta.split('/').at(lugar) ?? '');
    const f = await db
      .prepare('SELECT rol FROM usuarios WHERE id = ?')
      .bind(id)
      .first<{ rol: string }>();
    // Lo que no es un conductor: como si no existiera (lo mismo que una ficha de otra ciudad).
    if (!f || f.rol !== 'repartidor')
      throw new ErrorDatos('No encontramos esa verificación en tu ciudad.', undefined, 404);
  }
  if (!appPuente) throw new ErrorDatos('El servidor todavía está arrancando.', undefined, 503);
  const actor = await asegurarCuentaSistemaGerente(db, a);
  const usuario: UsuarioSesion = {
    id: actor,
    nombre: nombreCuentaSistema(a),
    correo: `${actor}@gerencia.divoox.invalid`,
    rol: 'admin',
    idioma: a.idioma === 'en' ? 'en' : 'es',
    interno: {
      estado: 'activo',
      dueno: false,
      origen: a.operador ? 'gerencia:operaciones' : 'gerencia:gerente',
      permisos: PERMISOS_PUENTE,
      fuentes: Object.fromEntries(PERMISOS_PUENTE.map((p) => [p, ['kyc-zona']])),
      alcance: { paises: null, zonas: [a.zona_id], servicios: null },
      topes: null,
      revisarEn: null,
      huella: HUELLA_PERMISOS,
    },
  };
  const url = new URL(c.req.url);
  url.pathname = ruta;
  if (metodo === 'GET' && declarada.patron === '/admin/kyc') {
    // Solo conductores, solo su ciudad, y lo que el robot ya miró (nunca lo que puede aprobar solo).
    url.searchParams.set('tipo', 'conductores');
    url.searchParams.set('zona', a.zona_id);
    url.searchParams.set('trasRobot', '1');
    // Los permisos y las fotos de un camión los decide el equipo de Divoox (C-CAMIONES-ROTC).
    url.searchParams.set('sinCamiones', '1');
  }
  const cabeceras = new Headers(c.req.raw.headers);
  const cuerpo = metodo === 'GET' || metodo === 'HEAD' ? undefined : await c.req.raw.arrayBuffer();
  const pedido = new Request(url.toString(), {
    method: c.req.method,
    headers: cabeceras,
    body: cuerpo,
  });
  ponerSesionPuente(pedido, usuario);
  let ctx: Parameters<AppPuente['fetch']>[2];
  try {
    ctx = c.executionCtx as Parameters<AppPuente['fetch']>[2];
  } catch {
    ctx = undefined; // en las pruebas no hay contexto de ejecución
  }
  const r = await appPuente.fetch(pedido, c.env, ctx);
  // Lo que responde el puente nunca se guarda en ningún caché (fotos de documentos incluidas).
  const h = new Headers(r.headers);
  h.set('Cache-Control', 'private, no-store');
  return new Response(r.body, { status: r.status, headers: h });
});
