import { Hono } from 'hono';
import { describe, expect, it } from 'vitest';
import { RESTAURANTE_BASE, mundo } from './pruebas/ayuda';
import { verificarPinEntrega } from './pin';
import { limiteIntentos, redDeIp } from './seguridad';
import { comprobarCodigo } from './telefonoVuelta';
import { crearRespuestaUnica } from '../../../packages/movil/src/respuestaUnica';

/**
 * Auditoría de seguridad del 24 dic 2026 (optimización integral). Cada prueba se comprobó en ROJO
 * con el código anterior. Candados C-TOPE-POR-RED, C-INTENTO-RESERVADO y C-BOTON-RESPONDE.
 */
describe('C-TOPE-POR-RED · una red IPv6 cuenta como una sola', () => {
  it('agrupa IPv6 por sus primeros cuatro grupos y deja IPv4 igual', () => {
    expect(redDeIp('203.0.113.7')).toBe('203.0.113.7');
    expect(redDeIp('2001:db8:aa:bb:1:2:3:4')).toBe('2001:db8:aa:bb::/64');
    expect(redDeIp('2001:0db8:00aa:00bb::9')).toBe('2001:db8:aa:bb::/64');
    expect(redDeIp('2001:db8:aa:bb:ffff:ffff:ffff:ffff')).toBe(redDeIp('2001:db8:aa:bb::1'));
    expect(redDeIp('2001:db8:aa:cc::1')).not.toBe(redDeIp('2001:db8:aa:bb::1'));
    expect(redDeIp('::ffff:203.0.113.7')).toBe('203.0.113.7');
    expect(redDeIp('::1')).toBe('0:0:0:0::/64');
    expect(redDeIp(undefined)).toBe('desconocida');
    expect(redDeIp('no-es-ip:zz')).toBe('no-es-ip:zz');
  });

  it('cambiar de dirección dentro del mismo bloque no salta el tope', async () => {
    const app = new Hono();
    app.use('/entrar', limiteIntentos(3, 60_000));
    app.post('/entrar', (c) => c.json({ ok: true }));
    const estados: number[] = [];
    for (let i = 1; i <= 8; i++) {
      const r = await app.request('/entrar', {
        method: 'POST',
        headers: { 'cf-connecting-ip': `2001:db8:1:2::${i.toString(16)}` },
      });
      estados.push(r.status);
    }
    expect(estados.filter((e) => e === 200)).toHaveLength(3);
    expect(estados.filter((e) => e === 429)).toHaveLength(5);
    // Otra red sigue pasando.
    const otra = await app.request('/entrar', {
      method: 'POST',
      headers: { 'cf-connecting-ip': '2001:db8:1:3::1' },
    });
    expect(otra.status).toBe(200);
  });
});

describe('C-INTENTO-RESERVADO · una ráfaga no prueba más códigos que el tope', () => {
  it('PIN de entrega: treinta PIN a la vez gastan cinco intentos y el correcto ya no pasa', async () => {
    const m = mundo();
    const dueno = await m.cuenta('restaurante');
    const cliente = await m.cuenta('cliente');
    const r = await m.llamar('PUT', '/datos/mi-restaurante', RESTAURANTE_BASE, dueno.token);
    await m.DB.prepare(
      `INSERT INTO pedidos (id, cliente_id, restaurante_id, estado, lineas_json, subtotal, envio, servicio, cargo_pequeno, propina, total, comision, pago_restaurante, pago_repartidor, complemento, ganancia, plan, direccion)
       VALUES ('rafaga', ?, ?, 'listo', '[]', 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 'inicial', 'x')`,
    )
      .bind(cliente.id, r.datos.restaurante.id)
      .run();
    await m.DB.prepare(
      "INSERT INTO pines_entrega (pedido_id, pin) VALUES ('rafaga', '4321')",
    ).run();
    const intentos = await Promise.allSettled(
      Array.from({ length: 30 }, (_, i) =>
        verificarPinEntrega(m.DB, 'rafaga', String(1000 + i), 'mal'),
      ),
    );
    const mensajes = intentos.map((x) => (x.status === 'rejected' ? String(x.reason.message) : ''));
    // Solo cinco llegaron a compararse; los demás toparon con el bloqueo.
    expect(mensajes.filter((x) => x === 'mal')).toHaveLength(5);
    expect(mensajes.filter((x) => x.includes('Demasiados intentos'))).toHaveLength(25);
    await expect(verificarPinEntrega(m.DB, 'rafaga', '4321', 'mal')).rejects.toMatchObject({
      message: expect.stringContaining('Demasiados intentos'),
    });
    const fila = await m.DB.prepare(
      "SELECT intentos, usado_en FROM pines_entrega WHERE pedido_id = 'rafaga'",
    ).first<{ intentos: number; usado_en: string | null }>();
    expect(fila).toEqual({ intentos: 5, usado_en: null });
  });

  it('PIN de entrega: el acierto no gasta intento', async () => {
    const m = mundo();
    const dueno = await m.cuenta('restaurante');
    const cliente = await m.cuenta('cliente');
    const r = await m.llamar('PUT', '/datos/mi-restaurante', RESTAURANTE_BASE, dueno.token);
    await m.DB.prepare(
      `INSERT INTO pedidos (id, cliente_id, restaurante_id, estado, lineas_json, subtotal, envio, servicio, cargo_pequeno, propina, total, comision, pago_restaurante, pago_repartidor, complemento, ganancia, plan, direccion)
       VALUES ('bien', ?, ?, 'listo', '[]', 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 'inicial', 'x')`,
    )
      .bind(cliente.id, r.datos.restaurante.id)
      .run();
    await m.DB.prepare("INSERT INTO pines_entrega (pedido_id, pin) VALUES ('bien', '4321')").run();
    await expect(verificarPinEntrega(m.DB, 'bien', '0000', 'mal')).rejects.toThrow('mal');
    await verificarPinEntrega(m.DB, 'bien', '4321', 'mal');
    const fila = await m.DB.prepare(
      "SELECT intentos, usado_en IS NOT NULL AS usado FROM pines_entrega WHERE pedido_id = 'bien'",
    ).first<{ intentos: number; usado: number }>();
    expect(fila).toEqual({ intentos: 1, usado: 1 });
  });

  it('código del celular: treinta códigos a la vez gastan el tope y ni el bueno pasa después', async () => {
    const m = mundo();
    const u = await m.cuenta('cliente');
    const huella = async (codigo: string) =>
      Array.from(
        new Uint8Array(
          await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${u.id}:${codigo}`)),
        ),
      )
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    await m.DB.prepare('DELETE FROM codigos_telefono WHERE usuario_id = ?').bind(u.id).run();
    await m.DB.prepare(
      "INSERT INTO codigos_telefono (usuario_id, telefono, codigo_hash, intentos, creado_en) VALUES (?, '+15550100', ?, 0, datetime('now'))",
    )
      .bind(u.id, await huella('654321'))
      .run();
    const r = await Promise.allSettled(
      Array.from({ length: 30 }, (_, i) => comprobarCodigo(m.DB, u.id, String(100000 + i))),
    );
    const mensajes = r.map((x) => (x.status === 'rejected' ? String(x.reason.message) : 'pasó'));
    const comparados = mensajes.filter((x) => x.includes('no coincide')).length;
    expect(comparados).toBeLessThanOrEqual(5);
    expect(mensajes).not.toContain('pasó');
    await expect(comprobarCodigo(m.DB, u.id, '654321')).rejects.toThrow('ya venció');
  });
});

describe('C-BOTON-RESPONDE · un toque, una orden', () => {
  it('avisa «en curso» en el mismo toque, no deja pasar el segundo y se libera al terminar', async () => {
    const avisos: (string | null)[] = [];
    const correr = crearRespuestaUnica<'aceptar' | 'rechazar'>((n) => avisos.push(n));
    let soltar: () => void = () => undefined;
    let ordenes = 0;
    const orden = () =>
      new Promise<void>((ok) => {
        ordenes++;
        soltar = ok;
      });
    const primera = correr('aceptar', orden);
    expect(avisos).toEqual(['aceptar']);
    // Doble toque y el otro botón mientras la primera sigue en camino: no sale nada más.
    expect(await correr('aceptar', orden)).toBe(false);
    expect(await correr('rechazar', orden)).toBe(false);
    expect(ordenes).toBe(1);
    soltar();
    expect(await primera).toBe(true);
    expect(avisos).toEqual(['aceptar', null]);
    // Liberado: el siguiente toque vuelve a salir.
    const segunda = correr('rechazar', orden);
    soltar();
    await segunda;
    expect(ordenes).toBe(2);
  });

  it('si la orden falla, el botón se libera igual', async () => {
    const avisos: (string | null)[] = [];
    const correr = crearRespuestaUnica<'toque'>((n) => avisos.push(n));
    await expect(correr('toque', () => Promise.reject(new Error('sin red')))).rejects.toThrow(
      'sin red',
    );
    expect(avisos).toEqual(['toque', null]);
    expect(await correr('toque', () => undefined)).toBe(true);
  });
});
