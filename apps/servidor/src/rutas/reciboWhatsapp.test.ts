import { afterEach, describe, expect, it, vi } from 'vitest';
import { reciboParaMostrar } from '@tumbite/compartido';
import { anotarEstadosAvisos } from '../avisosWhatsapp';
import { usarTransporteCorreo } from '../correo';
import { esConfigGlobal } from '../mudanza';
import { palabrasProhibidasEn } from '../plantillaPalabras';
import { mundo } from '../pruebas/ayuda';
import { abrirCaracas, conductorListoVe, pedirMotoVe } from '../pruebas/motoVe';
import {
  CLAVE_RECIBO_WHATSAPP,
  apartarReciboWhatsapp,
  guardarAjustesReciboWhatsapp,
  marcarReciboWhatsapp,
} from '../recibo/reciboWhatsapp';
import { guardarEstadoPlantilla } from '../whatsappFalta';
import { enviarReciboPorWhatsapp } from './reciboViaje';
import {
  AVISO,
  PLANTILLAS_AVISOS,
  creacionAvisoEnMeta,
  plantillaAviso,
} from '../whatsappPlantillasAvisos';

/**
 * C-RECIBO-VIAJE, paso 2 (26 dic 2026) — todos los países. El recibo por WhatsApp: apagado de fábrica,
 * con tope diario por país, solo si el pasajero lo pide y solo a su celular confirmado. Meta va
 * SIMULADO. Datos neutros.
 */
const ENTORNO = {
  YAD_TOKEN: 'x'.repeat(40),
  SITIO_URL: 'https://divoox.com',
  WHATSAPP_ENCENDIDO: 'si',
  META_WHATSAPP_TOKEN: 'token-meta-de-prueba',
  META_WHATSAPP_PHONE_ID: '1000000000000001',
};
const CELULAR = '+584120000001';

type Mensaje = {
  to: string;
  template: {
    name: string;
    language: { code: string };
    components: {
      type: string;
      parameters: {
        type: string;
        text?: string;
        document?: { link: string; filename: string };
      }[];
    }[];
  };
};
type Respuesta = 'ok' | 'rechaza' | 'error_5xx' | 'ilegible' | 'se_cae';

function simularMeta() {
  const meta = { mensajes: [] as Mensaje[], responde: 'ok' as Respuesta };
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (!String(url).includes('graph.facebook.com') || init?.method !== 'POST')
      return new Response('{}', { status: 200 });
    const m = JSON.parse(String(init.body)) as Mensaje;
    if (m.template?.name !== AVISO.reciboViaje)
      return new Response(JSON.stringify({ messages: [{ id: 'wamid.otro' }] }), { status: 200 });
    meta.mensajes.push(m);
    if (meta.responde === 'se_cae') throw new Error('timeout');
    if (meta.responde === 'ilegible') return new Response('<html>', { status: 400 });
    if (meta.responde !== 'ok')
      return new Response(JSON.stringify({ error: { code: 131000, message: 'Algo salió mal' } }), {
        status: meta.responde === 'rechaza' ? 400 : 503,
      });
    return new Response(
      JSON.stringify({ messages: [{ id: `wamid.recibo${meta.mensajes.length}` }] }),
      { status: 200 },
    );
  });
  return meta;
}

afterEach(() => {
  vi.unstubAllGlobals();
  usarTransporteCorreo(null);
});

/** Venezuela, con todo listo para ofrecer WhatsApp salvo lo que cada prueba quite. */
async function escenario(tope: number | null = 100) {
  const meta = simularMeta();
  const correos: string[] = [];
  usarTransporteCorreo(async (_e, init) => {
    correos.push((JSON.parse(String(init.body)) as { subject: string }).subject);
    return new Response(JSON.stringify({ success: true, message_id: 'm1' }), { status: 200 });
  });
  const m = mundo(ENTORNO, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  await m.hacerDueno(admin.id);
  const cliente = await m.cuenta('cliente', 'Paula Pasajera');
  await m.DB.prepare(
    "UPDATE usuarios SET idioma = 'es', telefono = ?, telefono_verificado_en = datetime('now') WHERE id = ?",
  )
    .bind(CELULAR, cliente.id)
    .run();
  const e = { m, admin, cliente };
  expect((await abrirCaracas(e)).estado).toBeLessThan(300);
  const conductor = await conductorListoVe(e, 2000);
  await aprobar('APPROVED');
  if (tope !== null) await encender(tope);

  async function aprobar(estado: 'APPROVED' | 'PENDING', categoria = 'UTILITY') {
    for (const idioma of ['es', 'en_US'])
      await guardarEstadoPlantilla(m.DB, AVISO.reciboViaje, idioma, {
        estado,
        categoria,
        motivo: null,
        fuente: 'meta',
      });
  }
  function encender(topeDiario: number, encendido = true) {
    return guardarAjustesReciboWhatsapp(m.DB, { paises: { VE: { encendido, topeDiario } } });
  }
  const yo = (metodo: string, ruta: string, cuerpo?: unknown) =>
    m.llamar(metodo, ruta, cuerpo, cliente.token);
  async function terminar() {
    const v = await pedirMotoVe(e, 'efectivo');
    expect((await conductor.paso(v.id, 'aceptar')).estado).toBe(200);
    expect((await conductor.paso(v.id, 'llegue')).estado).toBe(200);
    const pin = (await yo('GET', `/datos/viajes/${v.id}`)).datos.viaje.pin;
    expect((await conductor.paso(v.id, 'iniciar', { pin })).estado).toBe(200);
    const t = await conductor.paso(v.id, 'terminar');
    expect(t.estado, JSON.stringify(t.datos)).toBe(200);
    return { id: v.id as string, terminar: t.datos as unknown };
  }
  const entrega = async (id: string) =>
    (await yo('GET', `/datos/viajes/${id}/recibo/entrega`)).datos;
  const pedir = (id: string, mas: Record<string, unknown> = {}) =>
    yo('POST', `/datos/viajes/${id}/recibo/enviar`, { canal: 'whatsapp', ...mas });
  return {
    m,
    admin,
    cliente,
    conductor,
    meta,
    correos,
    aprobar,
    encender,
    yo,
    terminar,
    entrega,
    pedir,
  };
}

describe('C-RECIBO-VIAJE paso 2: cuándo se ofrece', () => {
  it('nace apagado: sin encender el país no se ofrece ni se manda, y la pregunta sigue igual', async () => {
    const s = await escenario(null);
    const v = await s.terminar();
    expect(await s.entrega(v.id)).toMatchObject({
      preguntar: true,
      tieneCorreo: true,
      whatsapp: { disponible: false, numero: '', enviado: false },
    });
    expect((await s.pedir(v.id)).estado).toBe(409);
    expect((await s.yo('PUT', '/datos/recibos/preferencia', { canal: 'whatsapp' })).estado).toBe(
      409,
    );
    // Unos ajustes ilegibles también son «apagado».
    await s.m.DB.prepare('INSERT INTO config (clave, valor) VALUES (?, ?)')
      .bind(CLAVE_RECIBO_WHATSAPP, '{"paises":{"VE":true}}')
      .run();
    expect((await s.entrega(v.id)).whatsapp.disponible).toBe(false);
    expect(s.meta.mensajes).toHaveLength(0);
  });

  it('encendido, se ofrece con el celular enmascarado; al terminar no sale nada sin pedirlo', async () => {
    const s = await escenario();
    const v = await s.terminar();
    expect(await s.entrega(v.id)).toMatchObject({
      preguntar: true,
      whatsapp: { disponible: true, numero: '•••0001', enviado: false },
    });
    expect(s.meta.mensajes).toHaveLength(0);
    // El conductor nunca recibe el contacto del pasajero.
    const deConductor = await s.conductor.yo(
      'POST',
      `/datos/conductor/viajes/${v.id}/recibo/enlace`,
      {},
    );
    expect(JSON.stringify([v.terminar, deConductor.datos])).not.toContain('4120000001');
  });

  it('solo con el celular confirmado de la cuenta, sin baja y con la plantilla aprobada como utilidad', async () => {
    const s = await escenario();
    const v = await s.terminar();
    const disponible = async () => (await s.entrega(v.id)).whatsapp.disponible as boolean;
    const sql = (q: string, ...x: unknown[]) =>
      s.m.DB.prepare(q)
        .bind(...x)
        .run();
    expect(await disponible()).toBe(true);

    await sql('UPDATE usuarios SET telefono_verificado_en = NULL WHERE id = ?', s.cliente.id);
    expect(await disponible(), 'sin confirmar').toBe(false);
    expect((await s.pedir(v.id)).estado).toBe(409);
    await sql(
      "UPDATE usuarios SET telefono_verificado_en = datetime('now') WHERE id = ?",
      s.cliente.id,
    );

    await sql(
      `INSERT INTO codigos_telefono (usuario_id, telefono, codigo_hash, intentos, enviados_hoy)
       VALUES (?1, '+584120000009', '-', 5, 1)
       ON CONFLICT(usuario_id) DO UPDATE SET telefono = '+584120000009'`,
      s.cliente.id,
    );
    expect(await disponible(), 'el confirmado es otro número').toBe(false);
    await sql(
      'UPDATE codigos_telefono SET telefono = ? WHERE usuario_id = ?',
      CELULAR,
      s.cliente.id,
    );

    await sql(
      "INSERT INTO rezagados_bajas (usuario_id, canal) VALUES (?, 'whatsapp')",
      s.cliente.id,
    );
    expect(await disponible(), 'pidió la baja').toBe(false);
    await sql('DELETE FROM rezagados_bajas WHERE usuario_id = ?', s.cliente.id);

    await s.aprobar('PENDING');
    expect(await disponible(), 'plantilla sin aprobar').toBe(false);
    await s.aprobar('APPROVED', 'MARKETING');
    expect(await disponible(), 'plantilla de marketing').toBe(false);
    await s.aprobar('APPROVED');
    expect(await disponible()).toBe(true);
    expect(s.meta.mensajes).toHaveLength(0);
  });

  it('al llegar al tope del día deja de ofrecerse, y al día siguiente vuelve', async () => {
    const s = await escenario(1);
    const v1 = await s.terminar();
    expect((await s.pedir(v1.id)).estado).toBe(200);
    const v2 = await s.terminar();
    // Queda solo «Por correo», sin error que culpe al pasajero.
    expect(await s.entrega(v2.id)).toMatchObject({
      preguntar: true,
      tieneCorreo: true,
      whatsapp: { disponible: false },
    });
    expect((await s.pedir(v2.id)).estado).toBe(409);
    // Dos a la vez: el apartado también cuenta, en la misma instrucción.
    expect(await apartarReciboWhatsapp(s.m.DB, v2.id, 'VE', 1)).toBe(false);
    expect(s.meta.mensajes).toHaveLength(1);
    await s.m.DB.prepare("UPDATE recibos_envios SET creado_en = datetime('now', '-1 day')").run();
    expect((await s.entrega(v2.id)).whatsapp.disponible).toBe(true);
  });
});

describe('C-RECIBO-VIAJE paso 2: el envío', () => {
  it('manda la plantilla con el PDF al celular de su cuenta, y dos toques mandan uno solo', async () => {
    const s = await escenario();
    const v = await s.terminar();
    // Un número en el pedido no cambia el destino.
    const [a, b] = await Promise.all([
      s.pedir(v.id, { telefono: '+584129999999', para: '+584129999999' }),
      s.pedir(v.id),
    ]);
    expect([a.estado, b.estado]).toContain(200);
    expect((await s.pedir(v.id)).datos).toMatchObject({ enviado: false, yaEnviado: true });
    expect(s.meta.mensajes).toHaveLength(1);
    const msj = s.meta.mensajes[0]!;
    expect(msj.to).toBe('584120000001');
    expect(msj.template.language.code).toBe('es');
    const parte = (tipo: string) => msj.template.components.find((c) => c.type === tipo)!;
    const doc = parte('header').parameters[0]!.document!;
    expect(doc.link).toMatch(
      /^https:\/\/divoox\.com\/datos\/recibos\/[A-Za-z0-9_-]{40,60}\/pdf\?idioma=es$/,
    );
    expect(doc.filename).toMatch(/^recibo-divoox-[A-Z0-9]{8}\.pdf$/);
    // El PDF del enlace existe de verdad, y el botón abre el mismo recibo.
    const pdf = await s.m.crudo(doc.link.replace('https://divoox.com', ''), { method: 'GET' });
    expect(pdf.headers.get('content-type')).toBe('application/pdf');
    expect(doc.link).toContain(`/${parte('button').parameters[0]!.text}/`);
    const rec = reciboParaMostrar(
      (await s.yo('GET', `/datos/viajes/${v.id}/recibo`)).datos.recibo,
      'es',
    );
    expect(parte('body').parameters.map((x) => x.text)).toEqual([
      'Paula',
      rec.fecha,
      rec.lineas.find((l) => l.tipo === 'total')!.valor,
    ]);
    expect(await s.entrega(v.id)).toMatchObject({
      preguntar: false,
      enviado: false,
      whatsapp: { enviado: true, disponible: false },
    });
    // Queda en la bitácora de avisos, y sin «recordar» no se guarda la elección.
    const fila = await s.m.DB.prepare(
      'SELECT estado, referencia FROM rezagados_mensajes WHERE paso = ?',
    )
      .bind(AVISO.reciboViaje)
      .first();
    expect(fila).toEqual({ estado: 'enviado', referencia: 'wamid.recibo1' });
    expect((await s.yo('GET', '/datos/recibos/preferencia')).datos.canal).toBeNull();
    // El correo sigue disponible aparte.
    expect((await s.yo('POST', `/datos/viajes/${v.id}/recibo/enviar`, {})).datos.enviado).toBe(
      true,
    );
  });

  it('dos toques a la vez: solo uno aparta el envío, y quien no lo aparta no llama a Meta', async () => {
    const s = await escenario();
    const v = await s.terminar();
    // Los dos pasaron la mirada previa: decide la fila única de `recibos_envios`.
    const apartados = await Promise.all([
      apartarReciboWhatsapp(s.m.DB, v.id, 'VE', 100),
      apartarReciboWhatsapp(s.m.DB, v.id, 'VE', 100),
    ]);
    expect(apartados.filter(Boolean)).toHaveLength(1);
    expect((await s.pedir(v.id)).estado).toBe(503);
    expect(s.meta.mensajes).toHaveLength(0);
  });

  it('recordado: el próximo viaje sale solo por WhatsApp; si ese día no se puede, vuelve a preguntar', async () => {
    const s = await escenario();
    const v1 = await s.terminar();
    expect((await s.pedir(v1.id, { recordar: true })).estado).toBe(200);
    const v2 = await s.terminar();
    expect(s.meta.mensajes).toHaveLength(2);
    expect(await s.entrega(v2.id)).toMatchObject({
      canal: 'whatsapp',
      preguntar: false,
      whatsapp: { enviado: true },
    });
    await s.encender(2);
    const v3 = await s.terminar();
    expect(s.meta.mensajes).toHaveLength(2);
    expect(await s.entrega(v3.id)).toMatchObject({
      canal: 'whatsapp',
      preguntar: true,
      whatsapp: { disponible: false },
    });
    expect(s.correos.filter((x) => /Recibo de tu viaje/.test(x))).toHaveLength(0);
  });

  it('un rechazo de Meta no rompe nada: responde en palabras, no gasta el tope y se puede reintentar', async () => {
    const s = await escenario(1);
    const v = await s.terminar();
    s.meta.responde = 'rechaza';
    const r = await s.pedir(v.id, { recordar: true });
    expect(r.estado).toBe(503);
    // Sin idioma en la petición, el servidor contesta en inglés (C-INGLES-PRINCIPAL): está traducido.
    expect(r.datos.error).toBe(
      'We couldn’t send your receipt on WhatsApp. Get it by email or download the PDF.',
    );
    // Lo que falló no se recuerda; la pregunta y el correo siguen ahí.
    expect(await s.entrega(v.id)).toMatchObject({
      canal: null,
      preguntar: true,
      tieneCorreo: true,
      whatsapp: { disponible: true, enviado: false },
    });
    s.meta.responde = 'ok';
    expect((await s.pedir(v.id)).datos.enviado).toBe(true);
    expect(s.meta.mensajes).toHaveLength(2);
  });

  it('si Meta no contesta, pudo haber salido: no se repite, cuenta para el tope y queda el correo', async () => {
    const s = await escenario(1);
    s.meta.responde = 'se_cae';
    await s.m.DB.prepare(
      "INSERT INTO recibos_preferencia (usuario_id, canal) VALUES (?, 'whatsapp')",
    )
      .bind(s.cliente.id)
      .run();
    // Recordado: el cierre del viaje termina bien aunque Meta se caiga.
    const v = await s.terminar();
    s.meta.responde = 'ok';
    const r = await s.pedir(v.id);
    expect(r.estado).toBe(503);
    expect(r.datos.error).toMatch(/^We couldn’t confirm the WhatsApp message/);
    expect(s.meta.mensajes).toHaveLength(1);
    expect(await s.entrega(v.id)).toMatchObject({
      preguntar: true,
      tieneCorreo: true,
      whatsapp: { disponible: false, enviado: false },
    });
    const v2 = await s.terminar();
    expect((await s.entrega(v2.id)).whatsapp.disponible).toBe(false);
  });

  it.each(['error_5xx', 'ilegible'] as const)(
    'un %s de Meta no aclara si salió: no se repite, cuenta para el tope y queda el correo',
    async (responde) => {
      const s = await escenario(1);
      const v = await s.terminar();
      s.meta.responde = responde;
      const r = await s.pedir(v.id);
      expect(r.estado).toBe(503);
      expect(r.datos.error).toMatch(/^We couldn’t confirm the WhatsApp message/);
      s.meta.responde = 'ok';
      expect((await s.pedir(v.id)).estado).toBe(503);
      expect(s.meta.mensajes).toHaveLength(1);
      expect(await s.entrega(v.id)).toMatchObject({
        preguntar: true,
        tieneCorreo: true,
        whatsapp: { disponible: false, enviado: false },
      });
      const v2 = await s.terminar();
      expect((await s.entrega(v2.id)).whatsapp.disponible).toBe(false);
    },
  );

  it('tres intentos por recibo: después contesta que use el correo, sin llamar a Meta ni dejar filas', async () => {
    const s = await escenario();
    const v = await s.terminar();
    s.meta.responde = 'rechaza';
    const estados: number[] = [];
    for (let i = 0; i < 10; i++) estados.push((await s.pedir(v.id)).estado);
    expect(estados).toEqual([503, 503, 503, ...Array<number>(7).fill(409)]);
    expect(s.meta.mensajes).toHaveLength(3);
    const filas = await s.m.DB.prepare(
      'SELECT COUNT(*) AS n FROM rezagados_mensajes WHERE paso = ?',
    )
      .bind(AVISO.reciboViaje)
      .first<{ n: number }>();
    expect(filas?.n).toBe(3);
    expect(await s.entrega(v.id)).toMatchObject({
      preguntar: true,
      tieneCorreo: true,
      whatsapp: { disponible: false },
    });
    // El límite también va en la instrucción que aparta: varios a la vez no lo pasan.
    expect(await apartarReciboWhatsapp(s.m.DB, v.id, 'VE', 100)).toBe(false);
    // Es por recibo: el siguiente viaje empieza de cero.
    s.meta.responde = 'ok';
    const v2 = await s.terminar();
    expect((await s.pedir(v2.id)).estado).toBe(200);
  });

  it('un «failed» repetido de un mensaje viejo no toca el intento posterior', async () => {
    const s = await escenario(1);
    const v = await s.terminar();
    const aviso = (id: string, status: string) => anotarEstadosAvisos(s.m.DB, [{ id, status }]);
    const estado = async () =>
      (
        await s.m.DB.prepare(
          "SELECT estado FROM recibos_envios WHERE operacion_id = ? AND canal = 'whatsapp'",
        )
          .bind(v.id)
          .first<{ estado: string }>()
      )?.estado;
    await s.pedir(v.id);
    await aviso('wamid.recibo1', 'failed');
    expect(await estado()).toBe('fallido');
    // En camino: apartado y sin respuesta de Meta todavía.
    expect(await apartarReciboWhatsapp(s.m.DB, v.id, 'VE', 1)).toBe(true);
    await aviso('wamid.recibo1', 'failed');
    expect(await estado()).toBe('enviando');
    // Vuelve a fallar y se pide otra vez: este sí llega.
    await s.m.DB.prepare("UPDATE recibos_envios SET estado = 'fallido' WHERE operacion_id = ?")
      .bind(v.id)
      .run();
    expect((await s.pedir(v.id)).estado).toBe(200);
    await aviso('wamid.recibo1', 'failed');
    expect(await estado(), 'enviado, sin confirmar la entrega').toBe('enviado');
    await aviso('wamid.recibo2', 'delivered');
    await aviso('wamid.recibo1', 'failed');
    await aviso('wamid.recibo1', 'failed');
    expect((await s.entrega(v.id)).whatsapp).toMatchObject({ disponible: false, enviado: true });
    expect((await s.pedir(v.id)).datos).toMatchObject({ enviado: false, yaEnviado: true });
    expect(s.meta.mensajes).toHaveLength(2);
    // Y sigue contando para el tope.
    const v2 = await s.terminar();
    expect((await s.entrega(v2.id)).whatsapp.disponible).toBe(false);
  });

  it('si el aviso de «no entregado» se adelanta a la marca del envío, gana el aviso', async () => {
    const s = await escenario();
    const v = await s.terminar();
    await s.pedir(v.id);
    await s.m.DB.prepare("UPDATE recibos_envios SET estado = 'enviando', referencia = NULL").run();
    await anotarEstadosAvisos(s.m.DB, [{ id: 'wamid.recibo1', status: 'failed' }]);
    await marcarReciboWhatsapp(s.m.DB, v.id, { estado: 'enviado', wamid: 'wamid.recibo1' });
    expect((await s.entrega(v.id)).whatsapp).toMatchObject({ disponible: true, enviado: false });
  });

  it('si Meta avisa después que no lo entregó, se puede volver a pedir', async () => {
    const s = await escenario();
    const v = await s.terminar();
    await s.pedir(v.id);
    await anotarEstadosAvisos(s.m.DB, [{ id: 'wamid.recibo1', status: 'failed' }]);
    expect((await s.entrega(v.id)).whatsapp).toMatchObject({ disponible: true, enviado: false });
    // Un «failed» que llega tarde no pisa lo ya entregado.
    await s.pedir(v.id);
    await anotarEstadosAvisos(s.m.DB, [{ id: 'wamid.recibo2', status: 'delivered' }]);
    await anotarEstadosAvisos(s.m.DB, [{ id: 'wamid.recibo2', status: 'failed' }]);
    expect((await s.entrega(v.id)).whatsapp.enviado).toBe(true);
  });
});

describe('C-RECIBO-VIAJE paso 2: el cobro en revisión', () => {
  it('con el pago en revisión no se ofrece ni se manda: sin Meta, sin tope y sin intento; aprobado, sale', async () => {
    const s = await escenario();
    const v = await s.terminar();
    await s.m.DB.prepare(
      `INSERT INTO cobros_viaje_revision (operacion_id, cliente_id, conductor_id, metodo_pago, monto, moneda)
       VALUES (?, ?, ?, 'tarjeta', 500, 'USD')`,
    )
      .bind(v.id, s.cliente.id, s.conductor.rep.id)
      .run();
    expect(await s.entrega(v.id)).toMatchObject({
      preguntar: false,
      whatsapp: { disponible: false, numero: '', enviado: false },
    });
    const r = await s.pedir(v.id);
    expect(r.estado).toBe(409);
    expect(JSON.stringify(r.datos)).toMatch(/no tiene recibo|has no receipt/);
    // El camino que sale solo al terminar (elección recordada) pasa por la misma puerta.
    const env = { ...ENTORNO, DB: s.m.DB } as never;
    expect(await enviarReciboPorWhatsapp(env, s.m.DB, 'https://divoox.com', v.id)).toBe(
      'en_revision',
    );
    expect(s.meta.mensajes).toHaveLength(0);
    const filas = await s.m.DB.prepare(
      "SELECT COUNT(*) AS n FROM recibos_envios WHERE operacion_id = ? AND canal = 'whatsapp'",
    )
      .bind(v.id)
      .first<{ n: number }>();
    expect(filas?.n).toBe(0);
    // El equipo aprueba el cobro: ahora sí se ofrece y sale, una sola vez.
    await s.m.DB.prepare(
      "UPDATE cobros_viaje_revision SET estado = 'aprobado' WHERE operacion_id = ?",
    )
      .bind(v.id)
      .run();
    expect(await s.entrega(v.id)).toMatchObject({
      preguntar: true,
      whatsapp: { disponible: true },
    });
    expect((await s.pedir(v.id)).estado).toBe(200);
    expect(s.meta.mensajes).toHaveLength(1);
  });
});

describe('C-RECIBO-VIAJE paso 2: el interruptor por país', () => {
  const RUTA = '/datos/admin/camila/whatsapp-recibo';

  it('el equipo enciende Venezuela con su tope; Estados Unidos no se puede encender', async () => {
    const s = await escenario(null);
    const put = (paises: unknown) => s.m.llamar('PUT', RUTA, { paises }, s.admin.token);
    expect((await put({ US: { encendido: true, topeDiario: 10 } })).estado).toBe(409);
    expect((await put({ VE: { encendido: true, topeDiario: 9999 } })).estado).toBe(400);
    expect((await put({ VE: { encendido: true, topeDiario: 5 } })).estado).toBe(200);
    const v = await s.terminar();
    expect((await s.pedir(v.id)).estado).toBe(200);
    const d = (await s.m.llamar('GET', RUTA, undefined, s.admin.token)).datos;
    expect(d.paises).toEqual(
      expect.arrayContaining([
        { pais: 'VE', admite: true, encendido: true, topeDiario: 5, hoy: 1 },
        expect.objectContaining({ pais: 'US', admite: false, encendido: false, hoy: 0 }),
      ]),
    );
    expect((await s.m.llamar('GET', RUTA, undefined, s.cliente.token)).estado).toBe(403);
    // El interruptor vale en todas las bases por estado.
    expect(esConfigGlobal(CLAVE_RECIBO_WHATSAPP)).toBe(true);
  });

  it('el GET dice quién puede cambiarlo, igual que el PUT: con alcance de una zona, solo lectura', async () => {
    const s = await escenario();
    const zona = (await s.m.DB.prepare('SELECT id FROM zonas LIMIT 1').first<{ id: string }>())!;
    const inv = await s.m.llamar(
      'POST',
      '/datos/admin/equipo/invitaciones',
      {
        correo: 'persona.equipo@ejemplo.com',
        nombre: 'Persona Equipo',
        plantillas: ['total'],
        motivo: 'Alta de prueba',
        alcance: { zonas: [zona.id] },
      },
      s.admin.token,
    );
    expect(inv.estado, JSON.stringify(inv.datos)).toBe(201);
    const parcial = (
      await s.m.llamar('POST', '/datos/equipo-interno/invitacion/aceptar', {
        codigo: new URL(inv.datos.enlace).searchParams.get('code'),
        nombre: 'Persona Equipo',
        clave: 'clave-segura-1',
      })
    ).datos as { token: string };
    const ver = (token: string) => s.m.llamar('GET', RUTA, undefined, token);
    const guardar = (token: string) =>
      s.m.llamar('PUT', RUTA, { paises: { VE: { encendido: true, topeDiario: 5 } } }, token);
    expect((await ver(s.admin.token)).datos.puedeCambiar).toBe(true);
    expect((await guardar(s.admin.token)).estado).toBe(200);
    const visto = await ver(parcial.token);
    expect(visto.estado, JSON.stringify(visto.datos)).toBe(200);
    expect(visto.datos.puedeCambiar).toBe(false);
    expect((await guardar(parcial.token)).estado).toBe(403);
  });

  it('un viaje de Estados Unidos no ofrece WhatsApp aunque alguien lo encienda en la base', async () => {
    const s = await escenario();
    const v = await s.terminar();
    await guardarAjustesReciboWhatsapp(s.m.DB, {
      paises: { US: { encendido: true, topeDiario: 50 }, VE: { encendido: true, topeDiario: 50 } },
    });
    expect((await s.entrega(v.id)).whatsapp.disponible).toBe(true);
    await s.m.DB.prepare("UPDATE operaciones SET zona_id = 'US-FL-MIAMI' WHERE id = ?")
      .bind(v.id)
      .run();
    expect(await s.entrega(v.id)).toMatchObject({ siempre: true, whatsapp: { disponible: false } });
    expect((await s.pedir(v.id)).estado).toBe(409);
    expect(s.meta.mensajes).toHaveLength(0);
  });
});

describe('C-RECIBO-VIAJE paso 2: la plantilla', () => {
  it('es de utilidad, con PDF arriba, sin palabras de promoción y sin llamarse factura', () => {
    const suyas = PLANTILLAS_AVISOS.filter((p) => p.nombre === AVISO.reciboViaje);
    expect(suyas.map((p) => p.idioma)).toEqual(['es', 'en_US']);
    for (const p of suyas) {
      expect(p.categoria).toBe('UTILITY');
      const texto = `${p.cuerpo} ${p.boton?.texto}`;
      expect(palabrasProhibidasEn(texto)).toEqual([]);
      expect(texto).not.toMatch(/factura|invoice/i);
      expect(creacionAvisoEnMeta(p, 'muestra').components[0]).toEqual({
        type: 'HEADER',
        format: 'DOCUMENT',
        example: { header_handle: ['muestra'] },
      });
    }
    expect(plantillaAviso(AVISO.reciboViaje, 'es').boton?.url).toBe(
      'https://divoox.com/es/receipt/{{1}}',
    );
  });
});
