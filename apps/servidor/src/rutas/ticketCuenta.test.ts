import { afterEach, describe, expect, it } from 'vitest';
import { usarTransporteCorreo } from '../correo';
import { usarModeloCamila } from '../camila/modelo';
import { mismoCelular } from '../cuentaDelTicket';
import { mundo } from '../pruebas/ayuda';

/**
 * C-TICKET-CUENTA, C-TICKET-ESPERA y C-MEJORAR-REDACCION (2 dic 2026) — todos los países.
 * La bandeja de Soporte dice quién es la persona (o que todavía no tiene cuenta), separa la lista de
 * espera de quien pide ayuda y ofrece mejorar la redacción de la respuesta antes de mandarla.
 */
const ENV = {
  YAD_TOKEN: 'token-de-prueba-'.padEnd(40, 'x'),
  ADMIN_CORREOS: 'jefe@ejemplo.com',
  ADMIN_SEMILLA: 'semilla-de-prueba-larga-123456',
};
const silencio = () =>
  usarTransporteCorreo(
    async () =>
      new Response(JSON.stringify({ success: true, message_id: 'm', rebotados: [] }), {
        status: 200,
      }),
  );

async function anotarse(m: ReturnType<typeof mundo>, correo: string, idioma: 'es' | 'en' = 'es') {
  return m.llamar('POST', '/datos/lista-espera', {
    tipo: 'comensal',
    nombre: 'Ana Pérez',
    correo,
    ciudad: 'Ciudad Ejemplo',
    idioma,
  });
}

describe('la bandeja de Soporte se entiende sola (C-TICKET-CUENTA, C-TICKET-ESPERA)', () => {
  afterEach(() => {
    usarTransporteCorreo(null);
    usarModeloCamila(null);
  });

  it('sin cuenta dice «todavía no tiene»; si se registra después, el ticket lo muestra solo y nunca se cierra solo', async () => {
    silencio();
    const m = mundo(ENV);
    expect((await anotarse(m, 'ana@ejemplo.com')).estado).toBe(201);
    const admin = await m.cuenta('admin');
    const lista = await m.llamar('GET', '/datos/admin/tickets', undefined, admin.token);
    const fila = lista.datos.tickets[0];
    expect(fila.tieneCuenta).toBe(false);
    const antes = await m.llamar('GET', `/datos/admin/tickets/${fila.id}`, undefined, admin.token);
    expect(antes.datos.ticket.cuenta).toBeNull();

    // Se registra con el mismo correo DESPUÉS de anotarse.
    await m.DB.prepare("UPDATE tickets SET creado_en = datetime('now', '-1 hour')").run();
    const r = await m.llamar('POST', '/datos/cuentas/registro', {
      nombre: 'Ana Pérez',
      correo: 'ana@ejemplo.com',
      clave: 'clave-segura-1',
      rol: 'cliente',
    });
    expect(r.estado).toBe(201);
    const despues = await m.llamar(
      'GET',
      `/datos/admin/tickets/${fila.id}`,
      undefined,
      admin.token,
    );
    const cuenta = despues.datos.ticket.cuenta;
    expect(cuenta).toMatchObject({
      id: r.datos.usuario.id,
      tipos: ['cliente'],
      coincide: 'correo',
      creadaDespues: true,
      ficha: `/customers/${r.datos.usuario.id}`,
      saldo: { moneda: 'USD' },
    });
    // C-CAMILA-TICKETS (11 dic 2026): Camila contesta la lista de espera («respondido»); cerrarlo
    // sigue siendo decisión de Soporte.
    expect(despues.datos.ticket.estado).toBe('respondido');
    expect(
      (await m.llamar('GET', '/datos/admin/tickets', undefined, admin.token)).datos.tickets[0]
        .tieneCuenta,
    ).toBe(true);
  });

  it('un conductor se reconoce por su celular y lleva a su ficha de verificación', async () => {
    silencio();
    const m = mundo(ENV);
    const conductor = await m.cuenta('repartidor');
    await m.DB.prepare("UPDATE usuarios SET telefono = '+58 412-865 0807' WHERE id = ?")
      .bind(conductor.id)
      .run();
    const admin = await m.cuenta('admin');
    await m.DB.prepare(
      `INSERT INTO tickets (id, codigo, tipo, nombre, correo, telefono, asunto)
       VALUES ('t-cel', 'codigo-de-prueba-del-celular-123456789012', 'soporte', 'Kris', 'otro@ejemplo.com', '04128650807', 'Ayuda')`,
    ).run();
    const t = await m.llamar('GET', '/datos/admin/tickets/t-cel', undefined, admin.token);
    expect(t.datos.ticket.cuenta).toMatchObject({
      id: conductor.id,
      tipos: ['conductor'],
      coincide: 'celular',
      ficha: `/verifications/${conductor.id}`,
    });
    expect(mismoCelular('+1 (305) 555-0000', '3055550000')).toBe(true);
    expect(mismoCelular('0412 865 0807', '0412 865 0808')).toBe(false);
    expect(mismoCelular('', '123')).toBe(false);
  });

  it('la lista de espera va aparte, con su número, y su mensaje va en español aunque la persona hable inglés', async () => {
    silencio();
    const m = mundo(ENV);
    await anotarse(m, 'ann@ejemplo.com', 'en');
    const admin = await m.cuenta('admin');
    await m.DB.prepare(
      `INSERT INTO tickets (id, codigo, tipo, nombre, correo, asunto)
       VALUES ('t-ayuda', 'codigo-de-prueba-de-ayuda-1234567890123456', 'queja', 'Rafa', 'rafa@ejemplo.com', 'Reporte de un problema')`,
    ).run();
    const espera = await m.llamar(
      'GET',
      '/datos/admin/tickets?grupo=espera',
      undefined,
      admin.token,
    );
    expect(espera.datos.tickets.map((x: { tipo: string }) => x.tipo)).toEqual(['espera_comensal']);
    const ayuda = await m.llamar('GET', '/datos/admin/tickets?grupo=ayuda', undefined, admin.token);
    expect(ayuda.datos.tickets.map((x: { id: string }) => x.id)).toEqual(['t-ayuda']);
    // La anotación ya la contestó Camila (C-CAMILA-TICKETS): queda abierto solo el de ayuda.
    expect(ayuda.datos.abiertosPorGrupo).toEqual({ espera: 0, ayuda: 1 });
    const uno = await m.llamar(
      'GET',
      `/datos/admin/tickets/${espera.datos.tickets[0].id}`,
      undefined,
      admin.token,
    );
    expect(uno.datos.ticket.mensajes[0].texto).toContain(
      'Se anotó para pedir comida en Ciudad Ejemplo.',
    );
  });

  it('la ciudad de la lista de espera es un nombre: ni un correo ni solo números', async () => {
    silencio();
    const m = mundo(ENV);
    for (const ciudad of ['revisor@ejemplo.com', '12345']) {
      const r = await m.llamar('POST', '/datos/lista-espera', {
        tipo: 'comensal',
        nombre: 'Ana Pérez',
        correo: 'ana@ejemplo.com',
        ciudad,
      });
      expect(r.estado).toBe(400);
    }
  });
});

describe('«Mejorar redacción» (C-MEJORAR-REDACCION)', () => {
  afterEach(() => {
    usarTransporteCorreo(null);
    usarModeloCamila(null);
  });

  it('devuelve el texto mejorado en el idioma de la persona, sin mandar nada y contando el gasto', async () => {
    silencio();
    const m = mundo({ ...ENV, DEEPSEEK_API_KEY: 'llave-de-prueba' });
    await anotarse(m, 'ann@ejemplo.com', 'en');
    const admin = await m.cuenta('admin');
    const id = (await m.llamar('GET', '/datos/admin/tickets', undefined, admin.token)).datos
      .tickets[0].id as string;
    let pedido = '';
    usarModeloCamila(async (_env, p) => {
      pedido = `${p.nivel}|${p.sistema}|${JSON.stringify(p.turnos)}`;
      return { partes: [{ text: '"Hi Ann, we will let you know."' }], entrada: 100, salida: 20 };
    });
    const r = await m.llamar(
      'POST',
      `/datos/admin/tickets/${id}/mejorar`,
      { texto: 'hola ann te avisamos' },
      admin.token,
    );
    expect(r.estado).toBe(200);
    expect(r.datos.texto).toBe('Hi Ann, we will let you know.');
    expect(pedido).toContain('normal|');
    expect(pedido).toContain('English');
    expect(pedido).toContain('hola ann te avisamos');
    const mensajes = await m.DB.prepare(
      'SELECT COUNT(*) AS n FROM ticket_mensajes WHERE ticket_id = ?',
    )
      .bind(id)
      .first<{ n: number }>();
    // El de la persona y la respuesta de Camila a la lista de espera (C-CAMILA-TICKETS): nada más.
    expect(mensajes?.n).toBe(2);
    const gasto = await m.DB.prepare('SELECT llamadas FROM camila_gasto').first<{
      llamadas: number;
    }>();
    expect(gasto?.llamadas).toBe(1);
  });

  it('sin IA disponible no llama a nada y avisa que el texto quedó igual', async () => {
    silencio();
    const m = mundo(ENV);
    await anotarse(m, 'ana@ejemplo.com');
    const admin = await m.cuenta('admin');
    const id = (await m.llamar('GET', '/datos/admin/tickets', undefined, admin.token)).datos
      .tickets[0].id as string;
    let llamado = false;
    usarModeloCamila(async () => {
      llamado = true;
      return { partes: [], entrada: 0, salida: 0 };
    });
    const r = await m.llamar(
      'POST',
      `/datos/admin/tickets/${id}/mejorar`,
      { texto: 'hola' },
      admin.token,
    );
    expect(r.estado).toBe(503);
    expect(r.datos.error).toMatch(/Tu texto quedó igual|Your text stayed the same/);
    expect(llamado).toBe(false);
    const cliente = await m.cuenta('cliente');
    expect(
      (
        await m.llamar(
          'POST',
          `/datos/admin/tickets/${id}/mejorar`,
          { texto: 'hola' },
          cliente.token,
        )
      ).estado,
    ).toBe(403);
  });
});
