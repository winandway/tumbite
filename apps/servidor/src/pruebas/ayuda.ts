import { VERSION_PERMISO_IA_CHAT } from '@tumbite/compartido';
import { VERSION_AVISO_IA } from '../avisoIaVersion';
import { app } from '../app';
import { crearEntrada } from '../celdas';
import type { Env } from '../env';
import { olvidarVistasEquipo } from '../equipoLider';
import { crearBasePruebas } from './d1';
import { crearAlmacenPruebas } from './r2';

/** Un WebP mínimo que cuadra (largo RIFF 16 = «WEBP» + un bloque VP8 de 4 bytes): sirve como
 * «foto» en las pruebas. SIG-6z: una foto cuya estructura no cuadra se rechaza con el 415. */
export const FOTO_PRUEBA = new Uint8Array([
  0x52, 0x49, 0x46, 0x46, 0x10, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20, 4, 0, 0, 0,
  1, 2, 3, 4,
]);

/** Ayudas para las pruebas del servidor: una base nueva y llamadas con IP distinta cada vez. */
/**
 * `host` hace que las peticiones lleguen como si vinieran de ese dominio (por ejemplo, el sitio de
 * pruebas «staging.tumbite.com», donde Moto existe: C-MOTO-SOLO-PRUEBAS). Sin él, «localhost».
 */
export function mundo(
  extraDado: Record<string, unknown> = {},
  opciones: {
    host?: string;
    envolver?: (db: D1Database) => D1Database;
    /**
     * C-MODO-VISITANTE: las llamadas entran por la ENTRADA del Worker (la que elige la base de cada
     * estado), como en producción. Las bases de los estados van en `extraDado` (DB_VE_CARABOBO…).
     */
    entrada?: boolean;
  } = {},
) {
  const origen = opciones.host ? `https://${opciones.host}` : '';
  const porLaEntrada = opciones.entrada ? crearEntrada(app) : null;
  const pedir = (
    url: string,
    init: RequestInit,
    env: Record<string, unknown>,
    ctx?: ExecutionContext,
  ) =>
    porLaEntrada
      ? porLaEntrada.fetch(
          new Request(url.startsWith('http') ? url : `http://localhost${url}`, init),
          env as unknown as Env,
          ctx as ExecutionContext,
        )
      : app.request(url, init, env, ctx);
  const DB = crearBasePruebas();
  // C-LECTURAS-POR-PETICION: el servidor puede recibir la base envuelta (para medir lo que lee);
  // `DB` sigue siendo la cruda, para preparar la prueba sin contar.
  const DBapp = opciones.envolver ? opciones.envolver(DB) : DB;
  // Almacén de fotos de mentira por defecto (las entregas llevan foto).
  // La selfie de control al azar se apaga en las pruebas (cada prueba la enciende si la necesita).
  // C-ENTREGA-CON-REPARTIDOR: igual la exigencia de repartidor al pedir (la prueban sus pruebas).
  // C-CIUDAD-NACE-CON-REGALOS: las ciudades de las pruebas nacen SIN regalos (cada prueba los enciende).
  const extra = {
    BUCKET: crearAlmacenPruebas().bucket,
    SELFIE_CONTROL_SIEMPRE: '0',
    EXIGIR_REPARTIDOR_AL_PEDIR: '0',
    REGALOS_CIUDAD_NUEVA: '0',
    // C-CAMILA-RAFAGA: en las pruebas Camila no espera (la prueban sus pruebas).
    CAMILA_RAFAGA_MS: '0',
    ...extraDado,
  };
  let ip = 0;
  // C-COBRO-SEGUNDO-PLANO: un contexto de ejecución de mentira (su waitUntil), para simular que el
  // cliente se va a mitad de la petición. Sin él, las peticiones corren sin contexto (como siempre).
  let contexto: ExecutionContext | undefined;
  const usarContexto = (c: ExecutionContext | undefined) => {
    contexto = c;
  };
  // Cada mundo con su propia red de mentira: el límite de intentos vive en memoria y, si no,
  // las pruebas de un mismo archivo chocaban entre sí.
  const red = Math.floor(Math.random() * 200) + 20;
  async function llamar(
    metodo: string,
    ruta: string,
    cuerpo?: unknown,
    token?: string,
    cabeceras: Record<string, string> = {},
  ) {
    ip++;
    const headers: Record<string, string> = {
      'content-type': 'application/json',
      'cf-connecting-ip': `10.${red}.${Math.floor(ip / 250)}.${ip % 250}`,
      ...cabeceras,
    };
    if (token) headers.authorization = `Bearer ${token}`;
    // C-EQUIPO-SIN-N-MAS-1: en las pruebas cada llamada ve el equipo al día (la vista guardada un minuto
    // se prueba aparte, en equipoSinNMas1.test.ts).
    olvidarVistasEquipo(DBapp);
    const res = await pedir(
      `${origen}${ruta}`,
      { method: metodo, headers, body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo) },
      { DB: DBapp, ...extra },
      contexto,
    );
    const datos = (await res.json().catch(() => ({}))) as any;
    return { res, datos, estado: res.status };
  }
  async function cuenta(
    rol: 'cliente' | 'repartidor' | 'restaurante' | 'admin',
    nombre = `Persona ${rol}`,
  ) {
    const correo = `${rol}-${Math.random().toString(36).slice(2)}@ejemplo.com`;
    const r = await llamar('POST', '/datos/cuentas/registro', {
      nombre,
      correo,
      clave: 'clave-segura-1',
      rol: rol === 'admin' ? 'cliente' : rol,
    });
    if (rol === 'admin')
      await DB.prepare("UPDATE usuarios SET rol = 'admin' WHERE id = ?")
        .bind(r.datos.usuario.id)
        .run();
    return { token: r.datos.token as string, id: r.datos.usuario.id as string };
  }
  /**
   * C-PERMISOS-FINOS: como al entrar al panel, la sesión del equipo queda con sus permisos ya
   * calculados (una escritura por sesión). Las pruebas de «mirar no escribe» la llaman antes de medir.
   */
  async function sesionLista(token: string) {
    await llamar('GET', '/datos/admin/equipo/yo', undefined, token);
  }
  /**
   * C-REGALOS-TOPE-ZONA: vuelve dueño de Divoox a una cuenta del equipo (su correo entra en
   * `ADMIN_CORREOS`), como el superadmin que firma encender o subir un regalo.
   */
  async function hacerDueno(id: string) {
    const correo = `dueno-${id.slice(0, 8)}@ejemplo.com`.toLowerCase();
    await DB.prepare('UPDATE usuarios SET correo = ? WHERE id = ?').bind(correo, id).run();
    const ya = String((extra as Record<string, unknown>).ADMIN_CORREOS ?? '');
    (extra as Record<string, unknown>).ADMIN_CORREOS = ya ? `${ya},${correo}` : correo;
    return correo;
  }
  /** Marca el correo de la cuenta como confirmado (como si hubiera tocado el enlace del correo). */
  async function confirmarCorreo(id: string) {
    await DB.prepare("UPDATE usuarios SET correo_confirmado_en = datetime('now') WHERE id = ?")
      .bind(id)
      .run();
  }
  /** Petición cruda (con cabeceras propias, p. ej. la firma de un aviso de Stripe). */
  const crudo = (ruta: string, init: RequestInit) => (
    olvidarVistasEquipo(DBapp),
    pedir(`${origen}${ruta}`, init, { DB: DBapp, ...extra }, contexto)
  );
  /** Sube una foto (bytes crudos) con la ubicación en la dirección, como lo hace la app. */
  async function foto(
    ruta: string,
    token: string,
    donde?: { lat: number; lng: number },
    cabeceras: Record<string, string> = {},
  ) {
    ip++;
    const q = donde ? `${ruta.includes('?') ? '&' : '?'}lat=${donde.lat}&lng=${donde.lng}` : '';
    const res = await app.request(
      `${ruta}${q}`,
      {
        method: 'POST',
        headers: {
          authorization: `Bearer ${token}`,
          'content-type': 'image/webp',
          'cf-connecting-ip': `10.${red}.${Math.floor(ip / 250)}.${ip % 250}`,
          ...cabeceras,
        },
        body: FOTO_PRUEBA as BodyInit,
      },
      { DB: DBapp, ...extra },
      contexto,
    );
    return { res, datos: (await res.json().catch(() => ({}))) as any, estado: res.status };
  }
  const lugar = async (sql: string, id: string) => {
    const f = await DB.prepare(sql).bind(id).first<{ lat: number | null; lng: number | null }>();
    return f?.lat != null && f.lng != null ? { lat: f.lat, lng: f.lng } : { lat: 0, lng: 0 };
  };
  /** Recoger como manda el flujo: foto en el restaurante y el restaurante la confirma. */
  async function recoger(id: string, tokenRepartidor: string, tokenDueno: string) {
    const enRest = await lugar(
      'SELECT r.lat, r.lng FROM pedidos p JOIN restaurantes r ON r.id = p.restaurante_id WHERE p.id = ?',
      id,
    );
    const f = await foto(`/datos/repartidor/pedidos/${id}/foto-recogida`, tokenRepartidor, enRest);
    if (f.estado !== 200) return f;
    return llamar('POST', `/datos/restaurante/pedidos/${id}/confirmar-recogida`, {}, tokenDueno);
  }
  /** El celular manda su ubicación con la precisión del GPS (metros). */
  function ubicar(token: string, donde: { lat: number; lng: number }, precision = 10) {
    return llamar('POST', '/datos/repartidor/ubicacion', { ...donde, precision }, token);
  }
  /**
   * Como si pasara un minuto: las lecturas guardadas del repartidor envejecen, así la próxima no
   * parece un salto imposible (en las pruebas todo ocurre en el mismo segundo).
   */
  async function envejecerGps(id: string, segundos = 60) {
    await DB.prepare(
      `UPDATE ubicaciones_recientes SET creado_en = datetime(creado_en, '-${segundos} seconds') WHERE usuario_id = (SELECT repartidor_id FROM pedidos WHERE id = ?)`,
    )
      .bind(id)
      .run();
  }
  /**
   * Entregar parado en la puerta, con la foto de la entrega. Como un celular de verdad, antes
   * manda dos lecturas precisas del GPS en ese lugar (la regla de llegada confiable las exige).
   */
  async function entregar(
    id: string,
    tokenRepartidor: string,
    donde?: { lat: number; lng: number },
  ) {
    const enCasa = donde ?? (await lugar('SELECT lat, lng FROM pedidos WHERE id = ?', id));
    await envejecerGps(id);
    await ubicar(tokenRepartidor, enCasa);
    await ubicar(tokenRepartidor, enCasa);
    return foto(`/datos/repartidor/pedidos/${id}/entregado`, tokenRepartidor, enCasa);
  }
  /** El dueño abre con la lista de activación completa: horario toda la semana + lo que ya tenga. */
  async function abrir(tokenDueno: string) {
    await llamar(
      'PUT',
      '/datos/mi-restaurante/horarios',
      { turnos: [0, 1, 2, 3, 4, 5, 6].map((dia) => ({ dia, abre: '00:00', cierra: '23:59' })) },
      tokenDueno,
    );
    return llamar('PATCH', '/datos/mi-restaurante/abierto', { abierto: true }, tokenDueno);
  }
  return {
    DB,
    llamar,
    cuenta,
    sesionLista,
    confirmarCorreo,
    hacerDueno,
    crudo,
    foto,
    recoger,
    entregar,
    extra,
    ubicar,
    envejecerGps,
    abrir,
    usarContexto,
  };
}

/**
 * C-COMIDA-CON-CARTA: deja con UN plato de ejemplo a cada comercio que todavía no tiene carta (un
 * comercio aprobado sin nada que vender no abre Comida ni sale en el listado del cliente).
 */
export const darCarta = (db: D1Database) =>
  db
    .prepare(
      `INSERT INTO platos (id, restaurante_id, nombre_es, precio_centavos)
       SELECT 'plato-ej-' || r.id, r.id, 'Plato de ejemplo', 500 FROM restaurantes r
        WHERE NOT EXISTS (SELECT 1 FROM platos p WHERE p.restaurante_id = r.id)`,
    )
    .run();

export const RESTAURANTE_BASE = {
  nombre: 'Sabor Prueba',
  direccion: '100 Calle de Prueba, Miami, FL',
  lat: 25.77,
  lng: -80.19,
  categoria: 'Cubana',
  telefono: '3055550100',
};

/**
 * Solo para pruebas (C-TRANSICIONES-PEDIDO): lleva un pedido a un estado caminando las
 * transiciones permitidas, paso a paso, como lo haría el sistema. La base rechaza los saltos
 * (pedidos_transicion_valida), así que las pruebas ya no pueden poner un estado «a mano».
 * `extra` se aplica en el último paso (p. ej. fechas: "entregado_en = datetime('now')").
 */
const CAMINO: Record<string, string> = {
  pago_pendiente: 'pagado',
  pagado: 'aceptado',
  aceptado: 'listo',
  listo: 'en_camino',
  en_camino: 'entregado',
};
export async function llevarA(DB: D1Database, id: string, hacia: string, extra = '') {
  const leer = async () =>
    (await DB.prepare('SELECT estado FROM pedidos WHERE id = ?').bind(id).first<{
      estado: string;
    }>())!.estado;
  let actual = await leer();
  if (hacia === 'cancelado') {
    if (actual === 'listo' || actual === 'en_camino' || actual === 'entregado')
      throw new Error(`llevarA: un pedido en «${actual}» no se puede cancelar`);
    await DB.prepare(
      `UPDATE pedidos SET estado = 'cancelado', cancelado_en = datetime('now')${extra ? `, ${extra}` : ''} WHERE id = ?`,
    )
      .bind(id)
      .run();
    return;
  }
  for (let i = 0; actual !== hacia && i < 6; i++) {
    const siguiente = CAMINO[actual];
    if (!siguiente) throw new Error(`llevarA: no hay camino de «${actual}» a «${hacia}»`);
    const ultimo = siguiente === hacia;
    await DB.prepare(
      `UPDATE pedidos SET estado = ?${ultimo && extra ? `, ${extra}` : ''} WHERE id = ?`,
    )
      .bind(siguiente, id)
      .run();
    actual = siguiente;
  }
  if (actual !== hacia) throw new Error(`llevarA: no se llegó a «${hacia}»`);
}

/**
 * C-PERMISO-IA-CHAT: para las pruebas que describen a quien YA dio su permiso (casi todas las de
 * Camila). En ESA base de prueba, toda ficha del chat nace con el «sí». Es armado de prueba: el código
 * del servidor no tiene ninguna puerta para saltarse el permiso (eso lo prueba permisoIaChat.test.ts).
 */
export async function conPermisoIaDelChat(db: D1Database) {
  // La columna llega con el arranque del servidor (COLUMNAS); si todavía no está, se agrega aquí.
  await db
    .prepare('ALTER TABLE camila_personas ADD COLUMN permiso_ia INTEGER')
    .run()
    .catch(() => undefined);
  await db
    .prepare('ALTER TABLE camila_personas ADD COLUMN permiso_ia_version TEXT')
    .run()
    .catch(() => undefined);
  await db
    .prepare(
      `CREATE TRIGGER IF NOT EXISTS prueba_permiso_ia_chat AFTER INSERT ON camila_personas
       BEGIN UPDATE camila_personas SET permiso_ia = 1, permiso_ia_version = 'explicito-${VERSION_PERMISO_IA_CHAT}/app' WHERE id = NEW.id; END`,
    )
    .run();
}

/**
 * C-CANCELACION-JUSTA: el conductor de la operación aceptó a `kmAlAceptar` km de la recogida y su GPS
 * (reciente) lo pone ahora a `kmAhora` km: se acercó lo que cobra una cancelación.
 */
export async function avanzarConductor(
  DB: D1Database,
  operacionId: string,
  p: { kmAlAceptar?: number; kmAhora?: number } = {},
) {
  const o = await DB.prepare(
    'SELECT o.conductor_id, v.origen_lat, v.origen_lng FROM operaciones o JOIN viajes v ON v.operacion_id = o.id WHERE o.id = ?',
  )
    .bind(operacionId)
    .first<{ conductor_id: string; origen_lat: number; origen_lng: number }>();
  if (!o) throw new Error('avanzarConductor: no hay operación');
  await DB.prepare(
    'UPDATE ofertas_operacion SET km = ? WHERE operacion_id = ? AND conductor_id = ?',
  )
    .bind(p.kmAlAceptar ?? 2, operacionId, o.conductor_id)
    .run();
  await DB.prepare(
    "UPDATE repartidores SET lat = ?, lng = ?, ubicacion_en = datetime('now') WHERE usuario_id = ?",
  )
    .bind(o.origen_lat + (p.kmAhora ?? 0.5) / 111.2, o.origen_lng, o.conductor_id)
    .run();
}

/** El conductor contesta el aviso de IA de HOY (la fila, sin la revisión de lo pendiente). */
export async function darPermisoIa(db: D1Database, conductorId: string, acepto = true) {
  await db
    .prepare(
      `INSERT INTO verificacion_permiso_ia (conductor_id, acepto, texto_version) VALUES (?, ?, ?)
       ON CONFLICT(conductor_id) DO UPDATE SET acepto = excluded.acepto, texto_version = excluded.texto_version`,
    )
    .bind(conductorId, acepto ? 1 : 0, `${VERSION_AVISO_IA}/android/aviso`)
    .run();
}

/** C-SIN-FOTO-AL-CONECTAR: enciende la palanca de la foto de control (apagada por defecto) en un mundo de pruebas. */
export async function encenderFotoAlConectar(m: { DB: D1Database }): Promise<void> {
  await m.DB.prepare(
    'INSERT OR REPLACE INTO config (clave, valor) VALUES (\'foto_al_conectar\', \'{"activo":true,"paises":{}}\')',
  ).run();
}
