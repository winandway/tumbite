import { afterEach, describe, expect, it, vi } from 'vitest';
import { mundo } from '../pruebas/ayuda';
import { hacerElCambio } from '../cambiarCelular';
import { olvidarErrorSmsMasivo } from '../smsMasivo';

/**
 * C-CAMBIAR-CELULAR (24 dic 2026, Richard: «una persona que quiera cambiar de número… que dé la opción
 * de cambiarlo»). Todos los países. Antes, con el celular ya confirmado, la cuenta respondía «escribe a
 * soporte»; y guardar el perfil cambiaba el número SIN código y lo dejaba como confirmado. Ahora la
 * persona lo cambia sola con su contraseña, y el número nuevo se confirma con su código.
 */
const TWILIO = {
  TWILIO_ACCOUNT_SID: 'ACprueba0000000000000000000000000',
  TWILIO_AUTH_TOKEN: 'token-de-prueba-largo-123',
  TWILIO_FROM: '+13055550000',
};
const CLAVE = 'clave-segura-1';

function espiarSms() {
  const sms: { para: string; texto: string }[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (String(url).includes('api.twilio.com')) {
      const b = new URLSearchParams(String(init?.body));
      sms.push({ para: b.get('To') ?? '', texto: b.get('Body') ?? '' });
      return new Response(JSON.stringify({ sid: `SM${sms.length}` }), { status: 200 });
    }
    return new Response('{}', { status: 200 });
  });
  return sms;
}

type Mundo = ReturnType<typeof mundo>;
const codigoDe = (texto: string | undefined) => /(\d{6})/.exec(texto ?? '')?.[1] ?? '';

/** Una cuenta nueva con su celular ya confirmado con el código. */
async function cuentaConfirmada(
  m: Mundo,
  sms: { para: string; texto: string }[],
  telefono: string,
  rol: 'cliente' | 'repartidor' | 'restaurante' = 'cliente',
) {
  const r = await m.llamar('POST', '/datos/cuentas/registro', {
    nombre: 'Persona Nueva',
    correo: `nueva-${Math.random().toString(36).slice(2)}@ejemplo.com`,
    clave: CLAVE,
    rol,
    idioma: 'es',
    telefono,
    verificaTelefono: true,
  });
  expect(r.estado).toBe(201);
  const token = r.datos.token as string;
  const id = r.datos.usuario.id as string;
  expect((await m.llamar('POST', '/datos/cuentas/telefono/codigo', {}, token)).estado).toBe(200);
  const v = await m.llamar(
    'POST',
    '/datos/cuentas/telefono/verificar',
    { codigo: codigoDe(sms.at(-1)?.texto) },
    token,
  );
  expect(v.estado).toBe(200);
  return { token, id };
}

const fila = (m: Mundo, id: string) =>
  m.DB.prepare(
    'SELECT telefono, telefono_canonico, telefono_verificado_en, sms_consentido_en FROM usuarios WHERE id = ?',
  )
    .bind(id)
    .first<{
      telefono: string | null;
      telefono_canonico: string | null;
      telefono_verificado_en: string | null;
      sms_consentido_en: string | null;
    }>();

describe('C-CAMBIAR-CELULAR · la persona cambia su número sola, y el nuevo se confirma con código', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    olvidarErrorSmsMasivo();
  });

  it('con la contraseña: guarda el número nuevo, lo deja por confirmar y el código sale al NUEVO', async () => {
    const sms = espiarSms();
    const m = mundo(TWILIO);
    const c = await cuentaConfirmada(m, sms, '+13055559876');
    await m.llamar('PUT', '/datos/cuentas/sms', { acepta: true, canal: 'web' }, c.token);
    const r = await m.llamar(
      'POST',
      '/datos/cuentas/telefono/cambiar',
      { telefono: '+13055551234', clave: CLAVE },
      c.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(r.datos).toMatchObject({ cambiado: true, telefono: '+13055551234' });
    expect(r.datos.puerta).toMatchObject({
      motivo: 'registro',
      ultimos: '1234',
      obligatorio: true,
    });
    const f = await fila(m, c.id);
    expect(f?.telefono).toBe('+13055551234');
    expect(f?.telefono_verificado_en).toBeNull();
    // C-SMS-CONSENTIMIENTO: el permiso de SMS era del número viejo; no pasa al nuevo.
    expect(f?.sms_consentido_en).toBeNull();
    // El código viejo ya no sirve y el nuevo sale al número nuevo.
    await m.DB.prepare(
      "UPDATE envios_codigo_telefono SET creado_en = datetime(creado_en,'-20 minutes') WHERE usuario_id = ?",
    )
      .bind(c.id)
      .run();
    await m.DB.prepare(
      "UPDATE codigos_telefono SET creado_en = datetime('now','-20 minutes') WHERE usuario_id = ?",
    )
      .bind(c.id)
      .run();
    const envio = await m.llamar('POST', '/datos/cuentas/telefono/codigo', {}, c.token);
    expect(envio.estado, JSON.stringify(envio.datos)).toBe(200);
    expect(sms.at(-1)?.para).toBe('+13055551234');
    const v = await m.llamar(
      'POST',
      '/datos/cuentas/telefono/verificar',
      { codigo: codigoDe(sms.at(-1)?.texto) },
      c.token,
    );
    expect(v.estado).toBe(200);
    expect((await fila(m, c.id))?.telefono_verificado_en).not.toBeNull();
    expect(
      (await m.llamar('GET', '/datos/cuentas/telefono', undefined, c.token)).datos.puerta,
    ).toBeNull();
    // Queda anotado para soporte: de qué número a cuál.
    const h = await m.DB.prepare(
      'SELECT anterior, nuevo FROM cambios_telefono WHERE usuario_id = ?',
    )
      .bind(c.id)
      .all<{ anterior: string; nuevo: string }>();
    expect(h.results).toEqual([{ anterior: '+13055559876', nuevo: '+13055551234' }]);
  });

  it('sin la contraseña correcta no cambia nada', async () => {
    const sms = espiarSms();
    const m = mundo(TWILIO);
    const c = await cuentaConfirmada(m, sms, '+13055559876');
    const r = await m.llamar(
      'POST',
      '/datos/cuentas/telefono/cambiar',
      { telefono: '+13055551234', clave: 'otra-clave-mala' },
      c.token,
    );
    expect(r.estado).toBe(403);
    expect(r.datos.campo).toBe('clave');
    const f = await fila(m, c.id);
    expect(f?.telefono).toBe('+13055559876');
    expect(f?.telefono_verificado_en).not.toBeNull();
  });

  it('el mismo número no pierde la confirmación ni gasta un código', async () => {
    const sms = espiarSms();
    const m = mundo(TWILIO);
    const c = await cuentaConfirmada(m, sms, '+13055559876');
    const r = await m.llamar(
      'POST',
      '/datos/cuentas/telefono/cambiar',
      { telefono: '(305) 555-9876', paisTelefono: 'US', clave: CLAVE },
      c.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(r.datos.cambiado).toBe(false);
    expect((await fila(m, c.id))?.telefono_verificado_en).not.toBeNull();
  });

  it('un número que ya es de otra cuenta del mismo tipo no se acepta', async () => {
    const sms = espiarSms();
    const m = mundo(TWILIO);
    const a = await cuentaConfirmada(m, sms, '+13055559876');
    await cuentaConfirmada(m, sms, '+13055554321');
    const r = await m.llamar(
      'POST',
      '/datos/cuentas/telefono/cambiar',
      { telefono: '+13055554321', clave: CLAVE },
      a.token,
    );
    expect(r.estado).toBe(409);
    expect(r.datos.campo).toBe('telefono');
    expect((await fila(m, a.id))?.telefono).toBe('+13055559876');
  });

  it('un número mal escrito dice qué falla, sin tocar la cuenta', async () => {
    const sms = espiarSms();
    const m = mundo(TWILIO);
    const c = await cuentaConfirmada(m, sms, '+13055559876');
    const r = await m.llamar(
      'POST',
      '/datos/cuentas/telefono/cambiar',
      { telefono: '30555512', paisTelefono: 'US', clave: CLAVE },
      c.token,
    );
    expect(r.estado).toBe(422);
    expect((await fila(m, c.id))?.telefono).toBe('+13055559876');
  });

  it('no más de tres cambios al día por cuenta', async () => {
    const sms = espiarSms();
    const m = mundo(TWILIO);
    const c = await cuentaConfirmada(m, sms, '+13055559876');
    for (const n of ['1001', '1002', '1003']) {
      const r = await m.llamar(
        'POST',
        '/datos/cuentas/telefono/cambiar',
        { telefono: `+1305555${n}`, clave: CLAVE },
        c.token,
      );
      expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    }
    const r = await m.llamar(
      'POST',
      '/datos/cuentas/telefono/cambiar',
      { telefono: '+13055551004', clave: CLAVE },
      c.token,
    );
    expect(r.estado).toBe(429);
    expect((await fila(m, c.id))?.telefono).toBe('+13055551003');
  });
});

describe('C-CAMBIAR-CELULAR · guardar el perfil ya no cambia un celular confirmado sin código', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    olvidarErrorSmsMasivo();
  });

  it('otro número en el perfil: se frena y dice dónde se cambia; el mismo número se guarda', async () => {
    const sms = espiarSms();
    const m = mundo(TWILIO);
    const c = await cuentaConfirmada(m, sms, '+13055559876');
    const otro = await m.llamar(
      'PATCH',
      '/datos/cuentas/yo',
      { nombre: 'Persona Nueva', telefono: '+13055551234', idioma: 'es' },
      c.token,
      { 'x-idioma': 'es' },
    );
    expect(otro.estado).toBe(409);
    expect(otro.datos.campo).toBe('telefono');
    expect(String(otro.datos.error)).toContain('Cambiar número');
    const f = await fila(m, c.id);
    expect(f?.telefono).toBe('+13055559876');
    expect(f?.telefono_verificado_en).not.toBeNull();
    const igual = await m.llamar(
      'PATCH',
      '/datos/cuentas/yo',
      { nombre: 'Persona Renombrada', telefono: '+13055559876', idioma: 'es' },
      c.token,
    );
    expect(igual.estado, JSON.stringify(igual.datos)).toBe(200);
    expect((await fila(m, c.id))?.telefono_verificado_en).not.toBeNull();
  });

  it('la pantalla del código ya no manda a soporte a quien tiene el celular confirmado', async () => {
    const sms = espiarSms();
    const m = mundo(TWILIO);
    const c = await cuentaConfirmada(m, sms, '+13055559876');
    const r = await m.llamar(
      'PUT',
      '/datos/cuentas/telefono',
      { telefono: '+13055551234' },
      c.token,
      { 'x-idioma': 'es' },
    );
    expect(r.estado).toBe(409);
    expect(String(r.datos.error)).not.toContain('soporte');
    expect(String(r.datos.error)).toContain('Cambiar número');
  });

  it('el perfil dice si el celular está confirmado (la pantalla muestra el botón de cambiar)', async () => {
    const sms = espiarSms();
    const m = mundo(TWILIO);
    const c = await cuentaConfirmada(m, sms, '+13055559876');
    const p = await m.llamar('GET', '/datos/cuentas/perfil', undefined, c.token);
    expect(p.datos.perfil.telefonoConfirmado).toBe(true);
  });
});

describe('C-CAMBIAR-CELULAR · revisión de calidad (24 dic 2026)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    olvidarErrorSmsMasivo();
  });

  it('el código que salió a un número no confirma OTRO número', async () => {
    const sms = espiarSms();
    const m = mundo(TWILIO);
    const r = await m.llamar('POST', '/datos/cuentas/registro', {
      nombre: 'Persona Nueva',
      correo: `nueva-${Math.random().toString(36).slice(2)}@ejemplo.com`,
      clave: CLAVE,
      rol: 'cliente',
      idioma: 'es',
      telefono: '+13055559876',
      verificaTelefono: true,
    });
    const token = r.datos.token as string;
    const id = r.datos.usuario.id as string;
    expect((await m.llamar('POST', '/datos/cuentas/telefono/codigo', {}, token)).estado).toBe(200);
    const codigo = codigoDe(sms.at(-1)?.texto);
    // Todavía sin confirmar, el perfil deja editar el número: el código de antes ya no vale.
    const p = await m.llamar(
      'PATCH',
      '/datos/cuentas/yo',
      { nombre: 'Persona Nueva', telefono: '+13055551234', idioma: 'es' },
      token,
    );
    expect(p.estado, JSON.stringify(p.datos)).toBe(200);
    const v = await m.llamar('POST', '/datos/cuentas/telefono/verificar', { codigo }, token);
    expect(v.estado).toBe(409);
    expect((await fila(m, id))?.telefono_verificado_en).toBeNull();
  });

  it('el código pedido para un número no sirve si el número de la cuenta ya es otro (aunque nadie lo anule)', async () => {
    const sms = espiarSms();
    const m = mundo(TWILIO);
    const r = await m.llamar('POST', '/datos/cuentas/registro', {
      nombre: 'Persona Nueva',
      correo: `nueva-${Math.random().toString(36).slice(2)}@ejemplo.com`,
      clave: CLAVE,
      rol: 'cliente',
      idioma: 'es',
      telefono: '+13055559876',
      verificaTelefono: true,
    });
    const token = r.datos.token as string;
    const id = r.datos.usuario.id as string;
    await m.llamar('POST', '/datos/cuentas/telefono/codigo', {}, token);
    const codigo = codigoDe(sms.at(-1)?.texto);
    await m.DB.prepare(
      "UPDATE usuarios SET telefono = '+13055551234', telefono_canonico = '13055551234' WHERE id = ?",
    )
      .bind(id)
      .run();
    const v = await m.llamar('POST', '/datos/cuentas/telefono/verificar', { codigo }, token);
    expect(v.estado).toBe(409);
    expect((await fila(m, id))?.telefono_verificado_en).toBeNull();
  });

  it('cuenta de antes con el número guardado sin formato internacional: guarda su perfil y no pierde la confirmación', async () => {
    const sms = espiarSms();
    const m = mundo(TWILIO);
    const c = await cuentaConfirmada(m, sms, '+13055559876');
    await m.DB.prepare(
      "UPDATE usuarios SET telefono = '(305) 555-9876', telefono_canonico = NULL WHERE id = ?",
    )
      .bind(c.id)
      .run();
    const perfil = await m.llamar(
      'PATCH',
      '/datos/cuentas/yo',
      { nombre: 'Persona Renombrada', telefono: '(305) 555-9876', idioma: 'es' },
      c.token,
    );
    expect(perfil.estado, JSON.stringify(perfil.datos)).toBe(200);
    expect((await fila(m, c.id))?.telefono_verificado_en).not.toBeNull();
    // Y «Cambiar número» con su mismo número, escrito de otra forma, no es un cambio.
    const igual = await m.llamar(
      'POST',
      '/datos/cuentas/telefono/cambiar',
      { telefono: '+13055559876', clave: CLAVE },
      c.token,
    );
    expect(igual.estado, JSON.stringify(igual.datos)).toBe(200);
    expect(igual.datos.cambiado).toBe(false);
    expect((await fila(m, c.id))?.telefono_verificado_en).not.toBeNull();
  });

  it('si hoy ya no le puede salir un código, el cambio se rechaza y el número confirmado se queda', async () => {
    const sms = espiarSms();
    const m = mundo(TWILIO);
    const c = await cuentaConfirmada(m, sms, '+13055559876');
    // La cuenta ya gastó sus códigos de hoy.
    await m.DB.prepare(
      "UPDATE codigos_telefono SET enviados_hoy = 5, creado_en = datetime('now') WHERE usuario_id = ?",
    )
      .bind(c.id)
      .run();
    const r = await m.llamar(
      'POST',
      '/datos/cuentas/telefono/cambiar',
      { telefono: '+13055551234', clave: CLAVE },
      c.token,
    );
    expect(r.estado).toBe(429);
    const f = await fila(m, c.id);
    expect(f?.telefono).toBe('+13055559876');
    expect(f?.telefono_verificado_en).not.toBeNull();
    // Y cuando es el número nuevo el que ya recibió sus códigos de hoy, tampoco.
    await m.DB.prepare('UPDATE codigos_telefono SET enviados_hoy = 1 WHERE usuario_id = ?')
      .bind(c.id)
      .run();
    for (let i = 0; i < 5; i++)
      await m.DB.prepare(
        "INSERT INTO envios_codigo_telefono (id, usuario_id, telefono, ip) VALUES (?, 'otra', '+13055551234', NULL)",
      )
        .bind(`lleno-${i}`)
        .run();
    const r2 = await m.llamar(
      'POST',
      '/datos/cuentas/telefono/cambiar',
      { telefono: '+13055551234', clave: CLAVE },
      c.token,
    );
    expect(r2.estado).toBe(429);
    expect((await fila(m, c.id))?.telefono_verificado_en).not.toBeNull();
  });

  it('dos cambios a la vez no pasan el tope del día: la anotación reserva el cupo', async () => {
    const sms = espiarSms();
    const m = mundo(TWILIO);
    const c = await cuentaConfirmada(m, sms, '+13055559876');
    for (let i = 0; i < 3; i++)
      await m.DB.prepare(
        "INSERT INTO cambios_telefono (id, usuario_id, anterior, nuevo) VALUES (?, ?, 'a', 'b')",
      )
        .bind(`previo-${i}`, c.id)
        .run();
    await expect(
      hacerElCambio(m.DB, {
        usuarioId: c.id,
        anterior: '+13055559876',
        telefono: '+13055551234',
        canonico: '13055551234',
        ip: null,
      }),
    ).rejects.toThrow(/varias veces/);
    const f = await fila(m, c.id);
    expect(f?.telefono).toBe('+13055559876');
    expect(f?.telefono_verificado_en).not.toBeNull();
  });

  it('el conductor conectado se desconecta antes de cambiar su número', async () => {
    const sms = espiarSms();
    const m = mundo(TWILIO);
    const c = await cuentaConfirmada(m, sms, '+13055559876', 'repartidor');
    await m.DB.prepare(
      'INSERT INTO repartidores (usuario_id, conectado) VALUES (?, 1) ON CONFLICT(usuario_id) DO UPDATE SET conectado = 1',
    )
      .bind(c.id)
      .run();
    const r = await m.llamar(
      'POST',
      '/datos/cuentas/telefono/cambiar',
      { telefono: '+13055551234', clave: CLAVE },
      c.token,
      { 'x-idioma': 'es' },
    );
    expect(r.estado).toBe(409);
    expect(String(r.datos.error)).toContain('Desconéctate');
    expect((await fila(m, c.id))?.telefono).toBe('+13055559876');
    await m.DB.prepare('UPDATE repartidores SET conectado = 0 WHERE usuario_id = ?')
      .bind(c.id)
      .run();
    const ya = await m.llamar(
      'POST',
      '/datos/cuentas/telefono/cambiar',
      { telefono: '+13055551234', clave: CLAVE },
      c.token,
    );
    expect(ya.estado, JSON.stringify(ya.datos)).toBe(200);
  });

  it('el número nuevo sin confirmar no sirve para recuperar la cuenta (un número mal escrito no la entrega)', async () => {
    const sms = espiarSms();
    const m = mundo(TWILIO);
    const c = await cuentaConfirmada(m, sms, '+13055559876');
    const r = await m.llamar(
      'POST',
      '/datos/cuentas/telefono/cambiar',
      { telefono: '+13055551234', clave: CLAVE },
      c.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    const antes = sms.length;
    await m.llamar('POST', '/datos/cuentas/recuperar/codigo', {
      identificador: '+13055551234',
      canal: 'sms',
    });
    expect(sms.slice(antes).filter((s) => s.para === '+13055551234')).toHaveLength(0);
  });

  // Revisión del dueño del módulo web (25 dic 2026): tras «Cambiar número», la pantalla del código deja
  // corregir el número sin confirmar (PUT /telefono) y esa corrección no se anota. Ese segundo número
  // tampoco puede entregar la cuenta.
  it('el número corregido después del cambio, todavía sin confirmar, tampoco recupera la cuenta', async () => {
    const sms = espiarSms();
    const m = mundo(TWILIO);
    const c = await cuentaConfirmada(m, sms, '+13055559876');
    const r = await m.llamar(
      'POST',
      '/datos/cuentas/telefono/cambiar',
      { telefono: '+13055551234', clave: CLAVE },
      c.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    const corregido = await m.llamar(
      'PUT',
      '/datos/cuentas/telefono',
      { telefono: '+13055554321' },
      c.token,
    );
    expect(corregido.estado, JSON.stringify(corregido.datos)).toBe(200);
    expect((await fila(m, c.id))?.telefono).toBe('+13055554321');
    const antes = sms.length;
    await m.llamar('POST', '/datos/cuentas/recuperar/codigo', {
      identificador: '+13055554321',
      canal: 'sms',
    });
    expect(sms.slice(antes).filter((s) => s.para === '+13055554321')).toHaveLength(0);
  });
});
