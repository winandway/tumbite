import { afterEach, describe, expect, it, vi } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { conductorDeMoto } from './pruebas/conductorMoto';
import { TOPE_RESPALDO_PERSONA_DIA } from './smsRespaldoViaje';

/**
 * C-SMS-RESPALDO-VIAJE (16 dic 2026): el conductor escribe o marca «Llegué» y el aviso no suena en
 * ningún teléfono del pasajero → un SMS con el enlace del viaje. Uno por viaje y motivo, freno diario
 * por persona, respeta la casilla de SMS y tiene interruptor en Configuración.
 */
const ORIGEN = { lat: 25.7617, lng: -80.1918, direccion: 'Punto de recogida' };
const DESTINO = { lat: 25.79, lng: -80.13, direccion: 'Destino del viaje' };
const TWILIO = {
  TWILIO_ACCOUNT_SID: 'ACprueba0000000000000000000000000',
  TWILIO_AUTH_TOKEN: 'token-de-prueba-largo-123',
  TWILIO_FROM: '+13055550000',
};

type Salida = { para: string; texto: string };
/** Twilio y Expo simulados: lo que sale por SMS y si el aviso al celular se entrega. */
function simular() {
  const sms: Salida[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const u = String(url);
    if (u.includes('api.twilio.com')) {
      const b = new URLSearchParams(String(init?.body));
      sms.push({ para: b.get('To') ?? '', texto: b.get('Body') ?? '' });
      return new Response(JSON.stringify({ sid: `SM${sms.length}` }));
    }
    if (u.includes('exp.host'))
      return new Response(JSON.stringify({ data: [{ status: 'ok', id: 'ticket-1' }] }));
    return new Response('{}');
  });
  return sms;
}
afterEach(() => vi.unstubAllGlobals());

async function escenario() {
  const m = mundo(TWILIO, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const cliente = await m.cuenta('cliente', 'Paula Pasajera');
  await m.llamar('PUT', '/datos/admin/servicios/carro', { estado: 'disponible' }, admin.token);
  await m.llamar(
    'PUT',
    '/datos/admin/servicios/carro/zonas/US-FL-MIAMI',
    { estado: 'disponible' },
    admin.token,
  );
  await m.llamar(
    'POST',
    '/datos/admin/viajes/tarifas',
    {
      servicio: 'carro',
      zona: 'US-FL-MIAMI',
      tarifa: { base: 300, porKm: 120, porMinuto: 25, minimo: 800 },
      motivo: 'Tarifa de prueba',
    },
    admin.token,
  );
  // El pasajero tiene celular y aceptó los SMS (C-SMS-CONSENTIMIENTO).
  await m.DB.prepare("UPDATE usuarios SET telefono = '+13055551234' WHERE id = ?")
    .bind(cliente.id)
    .run();
  await m.llamar('PUT', '/datos/cuentas/sms', { acepta: true, canal: 'app' }, cliente.token);
  await m.DB.prepare("UPDATE usuarios SET idioma = 'es' WHERE id = ?").bind(cliente.id).run();
  const cond = await conductorDeMoto(m, ORIGEN, 'US-FL-MIAMI', 'carro');
  const nuevoViaje = async () => {
    const cot = (
      await m.llamar(
        'POST',
        '/datos/viajes/cotizar',
        { servicio: 'carro', origen: ORIGEN, destino: DESTINO },
        cliente.token,
      )
    ).datos.cotizacion;
    const id = (
      await m.llamar(
        'POST',
        '/datos/viajes',
        { cotizacionId: cot.id, metodoPago: 'efectivo' },
        cliente.token,
      )
    ).datos.viaje.id as string;
    expect(await cond.paso(id, 'aceptar')).toBe(200);
    return id;
  };
  const escribir = (id: string, token: string, texto: string) =>
    m.llamar('POST', `/datos/viajes/${id}/mensajes`, { texto }, token);
  return { m, admin, cliente, cond, nuevoViaje, escribir };
}

describe('C-SMS-RESPALDO-VIAJE', () => {
  it('pasajero sin avisos: un SMS cuando el conductor escribe y otro al «Llegué», nunca dos por motivo', async () => {
    const sms = simular();
    const { m, cliente, cond, nuevoViaje, escribir } = await escenario();
    const id = await nuevoViaje();
    expect((await escribir(id, cond.token, 'Voy llegando')).estado).toBe(200);
    expect(sms).toHaveLength(1);
    expect(sms[0]!.para).toBe('+13055551234');
    expect(sms[0]!.texto).toMatch(/^Divoox: tu conductor te escribio\./);
    expect(sms[0]!.texto).toContain(`/app/ride?viaje=${id}&chat=1`);
    // Otro mensaje del mismo viaje no manda otro SMS; lo que escribe el pasajero tampoco.
    expect((await escribir(id, cond.token, 'Estoy afuera')).estado).toBe(200);
    expect((await escribir(id, cliente.token, 'Ya salgo')).estado).toBe(200);
    expect(sms).toHaveLength(1);
    // «Llegué»: su propio SMS, uno.
    expect(await cond.paso(id, 'llegue')).toBe(200);
    expect(sms).toHaveLength(2);
    expect(sms[1]!.texto).toMatch(/llego al punto de recogida/);
    expect(sms[1]!.texto).toContain(`/app/ride?viaje=${id}`);
    const filas = (
      await m.DB.prepare(
        'SELECT motivo, enviado FROM sms_respaldo_viaje WHERE operacion_id = ? ORDER BY motivo',
      )
        .bind(id)
        .all<{ motivo: string; enviado: number }>()
    ).results;
    expect(filas).toEqual([
      { motivo: 'llego', enviado: 1 },
      { motivo: 'mensaje', enviado: 1 },
    ]);
    const tipos = (
      await m.DB.prepare(
        "SELECT tipo FROM sms_enviados WHERE estado = 'enviado' ORDER BY tipo",
      ).all<{
        tipo: string;
      }>()
    ).results.map((f) => f.tipo);
    expect(tipos).toEqual(['viaje_respaldo_llego', 'viaje_respaldo_mensaje']);
  });

  it('si el aviso sonó en el teléfono del pasajero, no sale SMS', async () => {
    const sms = simular();
    const { m, cliente, cond, nuevoViaje, escribir } = await escenario();
    await m.DB.prepare(
      "INSERT INTO dispositivos (token, usuario_id, plataforma, app) VALUES ('ExponentPushToken[pasajera]', ?, 'android', 'cliente')",
    )
      .bind(cliente.id)
      .run();
    const id = await nuevoViaje();
    expect((await escribir(id, cond.token, 'Voy llegando')).estado).toBe(200);
    expect(await cond.paso(id, 'llegue')).toBe(200);
    expect(sms).toHaveLength(0);
  });

  it('el interruptor de Configuración lo apaga y lo enciende (queda en la auditoría)', async () => {
    const sms = simular();
    const { m, admin, cond, nuevoViaje, escribir } = await escenario();
    const ver = await m.llamar('GET', '/datos/admin/sms-respaldo-viaje', undefined, admin.token);
    expect(ver.datos).toMatchObject({ encendido: true, topePersonaDia: TOPE_RESPALDO_PERSONA_DIA });
    expect(
      (await m.llamar('PUT', '/datos/admin/sms-respaldo-viaje', { encendido: false }, admin.token))
        .estado,
    ).toBe(200);
    const id = await nuevoViaje();
    expect((await escribir(id, cond.token, 'Voy llegando')).estado).toBe(200);
    expect(sms).toHaveLength(0);
    const aud = await m.DB.prepare(
      "SELECT COUNT(*) AS n FROM auditoria_admin WHERE accion = 'sms_respaldo_viaje.cambiar'",
    ).first<{ n: number }>();
    expect(aud).toMatchObject({ n: 1 });
    // Un pasajero o un conductor no lo cambian.
    expect(
      (await m.llamar('PUT', '/datos/admin/sms-respaldo-viaje', { encendido: true }, cond.token))
        .estado,
    ).toBe(403);
  });

  it('freno diario: como mucho TOPE_RESPALDO_PERSONA_DIA por persona en 24 h', async () => {
    const sms = simular();
    const { m, cliente, cond, nuevoViaje, escribir } = await escenario();
    expect(TOPE_RESPALDO_PERSONA_DIA).toBe(3);
    // Primer viaje: el mensaje y el «Llegué» (dos SMS). El pasajero lo cancela.
    const a = await nuevoViaje();
    expect((await escribir(a, cond.token, 'Voy llegando')).estado).toBe(200);
    expect(await cond.paso(a, 'llegue')).toBe(200);
    expect(sms).toHaveLength(2);
    const cancelar = await m.crudo(`/datos/viajes/${a}/cancelar`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${cliente.token}`,
        'content-type': 'application/json',
        'idempotency-key': 'cancelar-respaldo-a',
      },
      body: '{}',
    });
    expect(cancelar.status).toBe(200);
    // Segundo viaje del mismo día: el mensaje es el tercero; el «Llegué» ya pasa el tope.
    const b = await nuevoViaje();
    expect((await escribir(b, cond.token, 'Voy llegando')).estado).toBe(200);
    expect(sms).toHaveLength(3);
    expect(await cond.paso(b, 'llegue')).toBe(200);
    expect(sms).toHaveLength(3);
  });
});

describe('C-LLEGUE-LEJOS-HONESTO: el SMS de «llegó» no miente con el conductor lejos', () => {
  it('lejos: dice que «dice que llegó» y se ve lejos; en el punto, el de siempre', async () => {
    const { textoRespaldo } = await import('./smsRespaldoViaje');
    const enlace = 'https://divoox.com/app/ride?viaje=x';
    expect(textoRespaldo('llego', 'es', enlace, true)).toContain('dice que llego');
    expect(textoRespaldo('llego', 'es', enlace, true)).not.toContain('llego al punto');
    expect(textoRespaldo('llego', 'en', enlace, true)).toContain('says they arrived');
    expect(textoRespaldo('llego', 'es', enlace)).toContain('llego al punto de recogida');
  });
});
