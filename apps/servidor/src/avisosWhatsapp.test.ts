import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CIUDAD_PRUEBAS_VENEZUELA as CCS } from '@tumbite/compartido';
import { mundo } from './pruebas/ayuda';
import { abrirCaracas, conductorListoVe, pedirMotoVe } from './pruebas/motoVe';
import {
  AJUSTES_AVISOS_DE_FABRICA,
  avisarPorWhatsapp,
  guardarAjustesAvisos,
  tableroAvisos,
} from './avisosWhatsapp';
import { guardarEstadoPlantilla } from './whatsappFalta';
import { recordarPlazos } from './plazoPapeles';
import { AVISO, plantillaAviso } from './whatsappPlantillasAvisos';

/**
 * C-WHATSAPP-PEDIDOS (30 nov 2026, encargo 0.6 de Richard) — todos los países. Meta va SIMULADO.
 * Comprobado en ROJO: sin el índice único se manda dos veces; sin la plantilla aprobada sale igual;
 * sin el permiso por WhatsApp sale igual; con el servicio apagado en la ciudad sale igual.
 */
const META = {
  META_WHATSAPP_TOKEN: 'token-meta-de-prueba',
  META_WHATSAPP_PHONE_ID: '1000000000000001',
};

type Enviado = { para: string; plantilla: string; idioma: string; cuerpo: unknown };
function simularMeta() {
  const enviados: Enviado[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const u = String(url);
    if (u.includes('graph.facebook.com') && init?.method === 'POST') {
      const b = JSON.parse(String(init.body)) as {
        to: string;
        template: { name: string; language: { code: string } };
      };
      enviados.push({
        para: b.to,
        plantilla: b.template.name,
        idioma: b.template.language.code,
        cuerpo: b,
      });
      return new Response(JSON.stringify({ messages: [{ id: `wamid.aviso${enviados.length}` }] }), {
        status: 200,
      });
    }
    return new Response(JSON.stringify({ id: 'x', status: 'succeeded' }), { status: 200 });
  });
  return enviados;
}
afterEach(() => vi.unstubAllGlobals());

async function escenario() {
  const enviados = simularMeta();
  const m = mundo(META, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const cliente = await m.cuenta('cliente', 'Ana Pasajera');
  const e = { m, admin, cliente };
  expect((await abrirCaracas(e)).estado).toBe(201);
  const permiso = async (id: string, telefono: string, canal: 'whatsapp' | 'sms' = 'whatsapp') => {
    await m.DB.prepare(
      "UPDATE usuarios SET idioma = 'es', zona_id = ?, telefono = ?, telefono_verificado_en = datetime('now', '-1 hour') WHERE id = ?",
    )
      .bind(CCS.id, telefono, id)
      .run();
    await m.DB.prepare(
      `INSERT INTO codigos_telefono (usuario_id, telefono, codigo_hash, intentos, enviados_hoy, canal, referencia)
       VALUES (?, ?, '-', 5, 1, ?, ?)
       ON CONFLICT(usuario_id) DO UPDATE SET telefono = excluded.telefono, canal = excluded.canal`,
    )
      .bind(id, telefono, canal, `wamid.codigo-${id}`)
      .run();
  };
  const aprobar = async (nombre: string, estado: 'APPROVED' | 'PENDING' = 'APPROVED') =>
    guardarEstadoPlantilla(m.DB, nombre, 'es', {
      estado,
      categoria: 'UTILITY',
      motivo: null,
      fuente: 'meta',
    });
  return { e, m, enviados, permiso, aprobar, env: { ...META } as never };
}

const pedido = (usuarioId: string, evento = 'pedido:prueba-1') => ({
  usuarioId,
  aviso: AVISO.pedidoAceptado,
  evento,
  zonaId: CCS.id,
  valores: () => ['Ana', 'Pizzería Ejemplo', '20'],
});

// C-PLAZO-AVISA-LO-QUE-FALTA (22 dic 2026, Gerencia): el plazo de papeles avisaba solo por la app y el correo;
// un conductor que no abre la app nunca se enteraba. Ahora, a 5 días, a 1 día y al vencer, también por WhatsApp.
describe('C-PLAZO-AVISA-LO-QUE-FALTA · el plazo de papeles también avisa por WhatsApp', () => {
  it('a 5 días y al vencer sale con su plantilla, una vez por hito; a 15 días no (solo app y correo)', async () => {
    const { e, m, enviados, permiso, aprobar, env } = await escenario();
    const rep = await m.cuenta('repartidor', 'Luis Conductor');
    await permiso(rep.id, '+584121112244');
    await aprobar(AVISO.papelesPlazo);
    await aprobar(AVISO.papelesVencido);
    expect(e.cliente.id).toBeTruthy();
    await m.DB.prepare(
      `INSERT INTO plazo_papeles (conductor_id, pais, empieza_en, vence_en, estado, origen)
       VALUES (?, 'VE', datetime('now', '-25 days'), datetime('now', '+15 days', '-1 hour'), 'en_plazo', 'registro')
       ON CONFLICT(conductor_id) DO UPDATE SET vence_en = excluded.vence_en, estado = 'en_plazo', ultimo_aviso = NULL`,
    )
      .bind(rep.id)
      .run();
    const poner = (cuando: string) =>
      m.DB.prepare('UPDATE plazo_papeles SET vence_en = datetime(?, ?) WHERE conductor_id = ?')
        .bind('now', cuando, rep.id)
        .run();
    const vuelta = () => recordarPlazos(env, m.DB, async () => 'falta');
    expect((await vuelta()).avisados).toBe(1);
    expect(enviados).toHaveLength(0);
    await poner('+4 days');
    expect((await vuelta()).avisados).toBe(1);
    expect(enviados.map((x) => x.plantilla)).toEqual(['divoox_driver_papeles_plazo']);
    expect((await vuelta()).avisados).toBe(0);
    expect(enviados).toHaveLength(1);
    await poner('-1 hour');
    expect((await vuelta()).vencidos).toBe(1);
    expect(enviados.map((x) => x.plantilla)).toEqual([
      'divoox_driver_papeles_plazo',
      'divoox_driver_papeles_vencido',
    ]);
  });
});

describe('C-WHATSAPP-PEDIDOS · la pieza que manda cada aviso', () => {
  it('sale una sola vez por evento, con la plantilla aprobada y el permiso de la persona', async () => {
    const { e, m, enviados, permiso, aprobar, env } = await escenario();
    await permiso(e.cliente.id, '+584121112233');
    await aprobar(AVISO.pedidoAceptado);
    expect(await avisarPorWhatsapp(env, m.DB, pedido(e.cliente.id))).toBe('enviado');
    expect(await avisarPorWhatsapp(env, m.DB, pedido(e.cliente.id))).toBe('repetido');
    expect(enviados).toHaveLength(1);
    expect(enviados[0]).toMatchObject({
      para: '584121112233',
      plantilla: 'divoox_pedido_aceptado',
      idioma: 'es',
    });
    const fila = await m.DB.prepare(
      "SELECT estado, referencia, texto FROM rezagados_mensajes WHERE canal = 'whatsapp_aviso'",
    ).first<{ estado: string; referencia: string; texto: string }>();
    expect(fila).toMatchObject({ estado: 'enviado', referencia: 'wamid.aviso1' });
    expect(fila?.texto).toContain('Pizzería Ejemplo aceptó tu pedido');
  });

  it('no sale sin la plantilla aprobada, sin el permiso por WhatsApp o con el servicio apagado en la ciudad', async () => {
    const { e, m, enviados, permiso, aprobar, env } = await escenario();
    await permiso(e.cliente.id, '+584121112233', 'sms');
    await aprobar(AVISO.pedidoAceptado, 'PENDING');
    expect(await avisarPorWhatsapp(env, m.DB, pedido(e.cliente.id, 'a'))).toBe(
      'plantilla_no_aprobada',
    );
    await aprobar(AVISO.pedidoAceptado);
    expect(await avisarPorWhatsapp(env, m.DB, pedido(e.cliente.id, 'b'))).toBe('sin_permiso');
    await permiso(e.cliente.id, '+584121112233');
    await guardarAjustesAvisos(m.DB, {
      ...AJUSTES_AVISOS_DE_FABRICA,
      apagadosPorZona: { [CCS.id]: ['comida'] },
    });
    expect(await avisarPorWhatsapp(env, m.DB, pedido(e.cliente.id, 'c'))).toBe('apagado');
    await guardarAjustesAvisos(m.DB, { ...AJUSTES_AVISOS_DE_FABRICA, topeDiario: 0 });
    expect(await avisarPorWhatsapp(env, m.DB, pedido(e.cliente.id, 'd'))).toBe('tope');
    expect(enviados).toHaveLength(0);
    expect(await avisarPorWhatsapp({} as never, m.DB, pedido(e.cliente.id, 'e'))).toBe('sin_meta');
  });

  it('el aviso de Meta lo pasa a entregado y leído (nunca hacia atrás) y el tablero lo cuenta', async () => {
    const { e, m, permiso, aprobar, env } = await escenario();
    await permiso(e.cliente.id, '+584121112233');
    await aprobar(AVISO.pedidoAceptado);
    await avisarPorWhatsapp(env, m.DB, pedido(e.cliente.id));
    const aviso = (status: string) => ({
      entry: [
        { changes: [{ field: 'messages', value: { statuses: [{ id: 'wamid.aviso1', status }] } }] },
      ],
    });
    const { anotarAvisoFalta } = await import('./whatsappFalta');
    await anotarAvisoFalta(m.DB, aviso('read'));
    await anotarAvisoFalta(m.DB, aviso('delivered'));
    const t = await tableroAvisos(m.DB);
    expect(t.total).toMatchObject({ enviados: 1, entregados: 1, leidos: 1, fallidos: 0 });
  });

  it('la foto del aviso se sirve por su enlace imposible de adivinar, y nada más', async () => {
    const { e, m, permiso, env } = await escenario();
    await permiso(e.cliente.id, '+584121112233');
    await guardarEstadoPlantilla(m.DB, AVISO.pedidoEnCamino, 'es', {
      estado: 'APPROVED',
      categoria: 'UTILITY',
      motivo: null,
      fuente: 'meta',
    });
    const r = await avisarPorWhatsapp(env, m.DB, {
      usuarioId: e.cliente.id,
      aviso: AVISO.pedidoEnCamino,
      evento: 'pedido:foto',
      zonaId: CCS.id,
      valores: () => ['Ana', 'Pizzería Ejemplo', 'Carlos'],
      imagenClave: 'fotos/no-existe.jpg',
    });
    expect(r).toBe('enviado');
    const ajena = await m.llamar('GET', '/datos/publico/whatsapp/foto/no-es-un-id');
    expect(ajena.estado).toBe(404);
    expect(plantillaAviso(AVISO.pedidoEnCamino, 'es').imagen).toBe(true);
  });
});

describe('C-WHATSAPP-PEDIDOS · de punta a punta: un viaje de moto en Caracas de pruebas', () => {
  it('al aceptar el conductor, al pasajero le llega «tu conductor va en camino», una sola vez', async () => {
    const { e, m, enviados, permiso, aprobar } = await escenario();
    await aprobar(AVISO.viajeAsignado);
    const c = await conductorListoVe(e as never, 100);
    await permiso(e.cliente.id, '+584121112233');
    const v = await pedirMotoVe(e as never, 'efectivo');
    expect((await c.paso(v.id, 'aceptar')).estado).toBe(200);
    const deViaje = enviados.filter((x) => x.plantilla === 'divoox_viaje_asignado');
    expect(deViaje).toHaveLength(1);
    expect(deViaje[0]!.para).toBe('584121112233');
    const n = await m.DB.prepare(
      "SELECT COUNT(*) AS n FROM rezagados_mensajes WHERE canal = 'whatsapp_aviso' AND origen = ?",
    )
      .bind(`viaje:${v.id}`)
      .first<{ n: number }>();
    expect(n?.n).toBe(1);
  });
});

describe('C-WHATSAPP-PEDIDOS · cada paso del pedido de comida dispara su aviso', () => {
  it('aceptado, en camino (con la foto), entregado y cancelado llaman a la pieza de WhatsApp', () => {
    const op = readFileSync(join(import.meta.dirname, 'rutas', 'operacion.ts'), 'utf8');
    expect(op).toMatch(/whatsappPasoComida\(env, db, pedidoId, 'aceptado'\)/);
    expect(op.match(/whatsappPasoComida\(.*'en_camino'\)/g)?.length).toBe(2);
    expect(op.match(/whatsappPasoComida\(.*'entregado'\)/g)?.length).toBe(2);
    const com = readFileSync(join(import.meta.dirname, 'avisosComida.ts'), 'utf8');
    expect(com.match(/whatsappPasoComida\(env, db, pedidoId, 'cancelado'\)/g)?.length).toBe(2);
    const via = readFileSync(join(import.meta.dirname, 'avisosViaje.ts'), 'utf8');
    expect(via).toMatch(/whatsappPasoViaje\(env, db, operacionId, paso\)/);
  });
});

describe('0.46 · saldo cargado por WhatsApp', () => {
  it('cada carga de saldo del conductor sale una vez, con el monto, el motivo y el saldo que queda', async () => {
    const { e, m, enviados, permiso, aprobar } = await escenario();
    await aprobar(AVISO.saldoCargado);
    await permiso(e.cliente.id, '+584121112233');
    const { avisarSaldoRecargado } = await import('./avisoSaldo');
    const env = { ...META } as never;
    await avisarSaldoRecargado(env, m.DB, e.cliente.id, 500, 'USD', true, 'carga-1');
    await avisarSaldoRecargado(env, m.DB, e.cliente.id, 500, 'USD', true, 'carga-1');
    const s = enviados.filter((x) => x.plantilla === 'divoox_saldo_cargado');
    expect(s).toHaveLength(1);
    const texto = await m.DB.prepare(
      "SELECT texto FROM rezagados_mensajes WHERE canal = 'whatsapp_aviso' AND paso = 'divoox_saldo_cargado'",
    ).first<{ texto: string }>();
    expect(texto?.texto).toMatch(
      /Se cargaron .*5[.,]00.* a tu saldo de Divoox por un regalo de Divoox/,
    );
  });
});
