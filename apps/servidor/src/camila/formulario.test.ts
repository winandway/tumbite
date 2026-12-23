import { afterEach, describe, expect, it } from 'vitest';
import { usarTransporteCorreo } from '../correo';
import { mundo } from '../pruebas/ayuda';
import { instrucciones } from './cerebro';
import { turnoDeFormulario } from './formulario';
import { miEquipo } from './herramientas';

/**
 * C-CAMILA-FORMULARIO (1 dic 2026, Richard por Gerencia) — todos los países. Camila pide los datos por
 * conversación, UNO por mensaje, los valida con las reglas de la web y del registro y los guarda: la
 * postulación a Gerente de Zona (en la misma tabla del formulario web, con aviso al equipo) y la ficha
 * de la cuenta (nombre, ciudad sin listarlas, vehículo con las reglas de Driver). Comprobado en ROJO:
 * sin el turno del formulario en el cerebro, nada se guardaba.
 */
const ZONA = 'VE-ZZ-FORMULARIO';
afterEach(() => usarTransporteCorreo(null));

async function escenario() {
  const correos: string[] = [];
  usarTransporteCorreo(async (_e, init) => {
    correos.push(String(JSON.parse(String(init.body)).subject));
    return new Response('{"success":true,"message_id":"m-ejemplo"}', { status: 200 });
  });
  const m = mundo({
    YAD_TOKEN: 'tok_prueba',
    ADMIN_CORREOS: 'equipo@windoce.com',
    DEEPSEEK_API_KEY: undefined,
  });
  await m.DB.prepare(
    "INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa) VALUES (?, 'Ciudad Ejemplo', 'VE', 'USD', 'America/Caracas', 8.6, -71.6, 15, 1)",
  )
    .bind(ZONA)
    .run();
  const decir = async (token: string, texto: string, idioma: 'es' | 'en' = 'es') =>
    String(
      (
        await m.llamar('POST', '/datos/camila/mensaje', { texto, canal: 'app' }, token, {
          'x-idioma': idioma,
        })
      ).datos.respuesta ?? '',
    );
  /** Quien ya había empezado su postulación con Camila antes del 23 dic 2026. */
  const aMedias = async (usuarioId: string, datos: Record<string, string>) => {
    await m.DB.prepare(
      "INSERT INTO camila_formularios (persona_id, tipo, campo, datos_json) SELECT id, 'postulacion', 'documento', ? FROM camila_personas WHERE usuario_id = ?",
    )
      .bind(JSON.stringify({ ...datos, _idioma: 'es' }), usuarioId)
      .run();
  };
  const postulaciones = async () =>
    (
      await m.DB.prepare(
        'SELECT (SELECT COUNT(*) FROM postulaciones_gerente) + (SELECT COUNT(*) FROM camila_formularios) AS n',
      ).first<{ n: number }>()
    )?.n;
  return { m, correos, decir, aMedias, postulaciones };
}

const preguntas = (t: string) => (t.match(/\?/g) ?? []).length;

const PAGINA = 'https://divoox.com/zone-managers';

describe('C-GERENTE-SOLO-EN-LA-PAGINA · Camila no toma postulaciones a Gerente de Zona', () => {
  it.each([
    ['es', 'Hola, quiero ser gerente de zona'],
    ['es', '¿Cómo me postulo a Gerente de Zona?'],
    ['es', 'cómo me hago gerente'],
    ['es', 'Quisiera ser el nuevo gerente de mi ciudad'],
    ['es', 'quiero hacerme gerente'],
    ['es', '¿Qué requisitos hay para ser Gerente de Zona?'],
    ['en', 'I want to be a Zone Manager'],
    ['en', 'I want to become a Zone Manager'],
  ] as const)('en %s, a «%s» contesta con la página y no guarda nada', async (idioma, texto) => {
    const { m, correos, decir, postulaciones } = await escenario();
    const c = await m.cuenta('repartidor', 'Marta Ejemplo');
    const r = await decir(c.token, texto, idioma);
    expect(r).toContain(PAGINA);
    expect(preguntas(r)).toBe(0);
    expect(await postulaciones()).toBe(0);
    expect(correos.some((s) => /Postulaci|application/i.test(s))).toBe(false);
  });

  it('por WhatsApp y sin cuenta, lo mismo', async () => {
    const { m, postulaciones } = await escenario();
    await m.cuenta('cliente');
    await m.DB.prepare(
      "INSERT INTO camila_personas (id, telefono) VALUES ('p-visita', '+584120000009')",
    ).run();
    const persona = { id: 'p-visita', telefono: '+584120000009', usuario_id: null } as never;
    const turno = await turnoDeFormulario(
      { env: {}, db: m.DB, persona, idioma: 'es', sinCuenta: true, canal: 'whatsapp' } as never,
      'quiero ser gerente',
    );
    expect(turno?.respuesta).toContain(PAGINA);
    expect(await postulaciones()).toBe(0);
  });

  it('nunca lo ofrece por su cuenta: ni al hablar del equipo ni si solo nombran al Gerente', async () => {
    const { m, decir } = await escenario();
    const c = await m.cuenta('repartidor', 'Luis Ejemplo');
    const persona = { id: 'p-1', usuario_id: c.id } as never;
    for (const idioma of ['es', 'en'] as const) {
      const r = await miEquipo({ db: m.DB, env: {}, persona, idioma } as never);
      expect(r.texto).not.toMatch(/ser Gerente|be a Zone Manager|zone-managers/i);
    }
    for (const frase of [
      'puede ser que el gerente no me contesta',
      '¿Cómo puede ser que el gerente no me atienda?',
      'quién va a ser el gerente de mi zona',
      'debe ser el gerente quien me aprueba',
      'quiero ser atendido por el gerente',
    ])
      expect(await decir(c.token, frase), frase).not.toContain(PAGINA);
    const reglas = instrucciones('es');
    expect(reglas).toContain(PAGINA);
    expect(reglas).toMatch(/Nunca ofrezcas ser Gerente de Zona/);
  });
});

describe('C-CAMILA-FORMULARIO · quien tenía su postulación a medias la termina', () => {
  it('sigue donde quedó, una por una, valida, la guarda y avisa al equipo', async () => {
    const { m, correos, decir, aMedias } = await escenario();
    const c = await m.cuenta('cliente', 'Marta Ejemplo');
    await m.DB.prepare(
      "UPDATE usuarios SET telefono = '+584120000001', telefono_canonico = '584120000001' WHERE id = ?",
    )
      .bind(c.id)
      .run();
    await decir(c.token, 'Hola');
    await aMedias(c.id, { nombre: 'Marta Ejemplo', celular: '+584120000001' });
    let r = await decir(c.token, 'V12345678');
    const respuestas: [RegExp, string][] = [
      [/correo/, 'marta@gmial.com'],
      [/Quisiste decir marta@gmail\.com/, 'sí'],
      [/país/, 'Venezuela'],
      [/ciudad o zona/, 'Ciudad Ejemplo'],
      [/local u oficina/, 'no'],
      [/dedicas/, 'Tengo una tienda de repuestos'],
      [/experiencia/, 'Dirijo un equipo de cinco personas desde hace tres años.'],
      [/horas al día/, '4'],
      [/conseguirías/, 'Con los mototaxistas de la plaza y con mis clientes.'],
      [/líneas de taxi/, 'no'],
      [/redes sociales/, 'no'],
      [/Por qué/, 'Quiero que mi ciudad tenga un servicio serio y crecer con Divoox.'],
    ];
    for (const [espera, contesta] of respuestas) {
      expect(r).toMatch(espera);
      expect(preguntas(r)).toBeLessThanOrEqual(1);
      r = await decir(c.token, contesta);
    }
    expect(r).toMatch(/aceptas los Términos/);
    r = await decir(c.token, 'sí');
    expect(r).toMatch(/Recibí tu postulación como Gerente de Zona/);
    expect(r).toMatch(/Quedó guardado/);
    const p = await m.DB.prepare(
      'SELECT nombre, correo, celular, zona, horas, tiene_local FROM postulaciones_gerente',
    ).first<Record<string, unknown>>();
    expect(p).toMatchObject({
      nombre: 'Marta Ejemplo',
      correo: 'marta@gmail.com',
      celular: '+584120000001',
      zona: 'Ciudad Ejemplo',
      horas: 'completo',
      tiene_local: 0,
    });
    expect(correos.some((s) => s.includes('Postulación de Gerente de Zona'))).toBe(true);
    // Repetirlo no crea otra.
    expect(await decir(c.token, 'quiero ser gerente')).toMatch(/Ya recibimos tu postulación/);
  });

  it('un dato que no pasa la regla se vuelve a pedir, y «cancelar» lo detiene', async () => {
    const { m, decir, aMedias } = await escenario();
    const c = await m.cuenta('cliente', 'Luisa Ejemplo');
    await decir(c.token, 'Hola');
    await aMedias(c.id, { nombre: 'Luisa Ejemplo' });
    let r = await decir(c.token, 'V1234567');
    expect(r).toMatch(/correo/);
    r = await decir(c.token, 'luisa-sin-arroba');
    expect(r).toMatch(/no se ve completo/);
    expect(r).toMatch(/correo/);
    r = await decir(c.token, 'cancelar');
    expect(r).toMatch(/lo dejamos aquí/);
    const n = await m.DB.prepare('SELECT COUNT(*) AS n FROM camila_formularios').first<{
      n: number;
    }>();
    expect(n?.n).toBe(0);
  });
});

describe('C-CAMILA-FORMULARIO · mi ficha por conversación', () => {
  it('pide la ciudad y el vehículo de a uno, los guarda en SU ficha y dice qué le falta', async () => {
    const { m, decir } = await escenario();
    const c = await m.cuenta('repartidor', 'Pedro Ejemplo');
    await m.DB.prepare('UPDATE usuarios SET zona_id = NULL, lugar_pais = ? WHERE id = ?')
      .bind('VE', c.id)
      .run();
    let r = await decir(c.token, 'quiero completar mis datos');
    expect(r).toMatch(/ciudad/);
    r = await decir(c.token, 'Ciudad Ejemplo');
    for (const [espera, contesta] of [
      [/moto o carro/, 'moto'],
      [/marca/, 'Yamaha'],
      [/modelo/, 'YBR'],
      [/color/, 'Rojo'],
      [/año/, '2020'],
      [/placa/, 'AB123CD'],
    ] as const) {
      expect(r).toMatch(espera);
      expect(preguntas(r)).toBeLessThanOrEqual(1);
      r = await decir(c.token, contesta);
    }
    expect(r).toMatch(/Quedó guardado/);
    expect(r).toMatch(/Ciudad: Ciudad Ejemplo/);
    expect(r).toMatch(/Vehículo: moto/);
    // Le habla a la persona: «tu», nunca «su» (la lista de «Mi equipo» es para el Gerente).
    expect(r).toMatch(/Todavía te falta:\n• /);
    expect(r).not.toMatch(/^• .*\bsus?\b/im);
    const u = await m.DB.prepare('SELECT zona_id FROM usuarios WHERE id = ?')
      .bind(c.id)
      .first<{ zona_id: string }>();
    expect(u?.zona_id).toBe(ZONA);
    const v = await m.DB.prepare('SELECT tipo, placa FROM vehiculos WHERE conductor_id = ?')
      .bind(c.id)
      .first<{ tipo: string; placa: string }>();
    expect(v).toMatchObject({ tipo: 'moto', placa: 'AB123CD' });
    const aud = await m.DB.prepare(
      "SELECT COUNT(*) AS n FROM auditoria_admin WHERE accion LIKE 'camila.ficha_%' AND objeto = ?",
    )
      .bind(`usuario:${c.id}`)
      .first<{ n: number }>();
    expect(Number(aud?.n)).toBeGreaterThanOrEqual(2);
  });

  it('en inglés sigue en inglés hasta el final, aunque la última respuesta sea corta («MI»)', async () => {
    const { m, decir } = await escenario();
    await m.DB.prepare(
      "INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa) VALUES ('US-ZZ-EJEMPLO', 'Example City', 'US', 'USD', 'America/Detroit', 42.3, -83.0, 15, 1)",
    ).run();
    const c = await m.cuenta('repartidor', 'Andrea Example');
    await m.DB.prepare(
      "UPDATE usuarios SET zona_id = 'US-ZZ-EJEMPLO', lugar_pais = 'US', idioma = 'en' WHERE id = ?",
    )
      .bind(c.id)
      .run();
    let r = await decir(c.token, 'I want to complete my details', 'en');
    for (const contesta of ['car', 'Toyota', 'Corolla', 'Gray', '2020', 'ABC1234', 'MI']) {
      expect(r).toMatch(/\?/);
      r = await decir(c.token, contesta, 'en');
    }
    expect(r).toMatch(/Saved:/);
    expect(r).toMatch(/Vehicle: car Toyota Corolla/);
    expect(r).not.toMatch(/Quedó guardado|Todavía te falta|Vehículo/);
  });

  it('una ciudad que no está abierta se dice sin listar ninguna', async () => {
    const { m, decir } = await escenario();
    const c = await m.cuenta('repartidor', 'Rosa Ejemplo');
    await m.DB.prepare('UPDATE usuarios SET zona_id = NULL, lugar_pais = ? WHERE id = ?')
      .bind('VE', c.id)
      .run();
    await decir(c.token, 'quiero completar mis datos');
    const r = await decir(c.token, 'Pueblo Lejano');
    expect(r).not.toMatch(/Ciudad Ejemplo/);
    await decir(c.token, 'cancelar');
    const fin = await decir(c.token, 'quiero completar mis datos');
    expect(fin).not.toMatch(/Ciudad Ejemplo/);
  });

  it('con la ficha completa no le pide nada y lo dice', async () => {
    const { decir, m } = await escenario();
    const c = await m.cuenta('cliente', 'Ana Ejemplo');
    const r = await decir(c.token, 'quiero completar mis datos');
    expect(r).toMatch(/ya tiene esos datos/);
  });
});

/**
 * C-CAMILA-SEGURIDAD (1 dic 2026) — todos los países. Camila nunca cambia el correo ni el celular por
 * conversación: eso se hace en la app con el código de verificación. Comprobado en ROJO: sin la regla,
 * el pedido seguía a la conversación de siempre.
 */
describe('C-CAMILA-SEGURIDAD · cambios sensibles', () => {
  it('cambiar el correo o el celular: no se cambia por aquí y nada se toca', async () => {
    const { m, decir } = await escenario();
    const c = await m.cuenta('cliente', 'Ana Ejemplo');
    const antes = await m.DB.prepare('SELECT correo, telefono FROM usuarios WHERE id = ?')
      .bind(c.id)
      .first<{ correo: string; telefono: string | null }>();
    for (const pide of ['quiero cambiar mi correo', 'necesito cambiar mi número de teléfono'])
      expect(await decir(c.token, pide)).toMatch(/no los cambio por aquí/);
    const despues = await m.DB.prepare('SELECT correo, telefono FROM usuarios WHERE id = ?')
      .bind(c.id)
      .first<{ correo: string; telefono: string | null }>();
    expect(despues).toEqual(antes);
  });
});
