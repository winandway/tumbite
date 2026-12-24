import { afterEach, describe, expect, it } from 'vitest';
import { marcaLineaIa } from '@tumbite/compartido';
import { usarTransporteCorreo } from '../correo';
import { mundo } from '../pruebas/ayuda';
import { camilaTicketsAtrasados } from '../rutas/tickets';
import { PLAY, TODOS_LOS_ENLACES, WEB_APP, lineasInstalar } from './enlacesApps';
import { respuestaFrecuente } from './frecuentes';
import { usarModeloCamila } from './modelo';
import { camilaAtiendeTicket, celularDe, celularDelTexto, decidirPorReglas } from './ticketsCamila';

/**
 * C-CAMILA-TICKETS y C-CAMILA-ENLACES-APPS (11 dic 2026, orden urgente de Richard) — todos los países.
 * Cada ticket pasa por Camila: lo frecuente lo responde con el enlace de SU app y de SU celular, y lo
 * delicado (dinero, reclamo, cuenta trabada) o lo dudoso lo deja al equipo con prioridad.
 * Los textos son inventados (el repositorio es público), parecidos a los que llegan de verdad.
 */
type Enviado = { to: { address: string }[]; subject: string; text: string };
function buzon() {
  const enviados: Enviado[] = [];
  usarTransporteCorreo(async (_url, init) => {
    enviados.push(JSON.parse(String(init.body)) as Enviado);
    return new Response(JSON.stringify({ success: true, message_id: 'm', rebotados: [] }), {
      status: 200,
    });
  });
  return enviados;
}
const ENV = {
  YAD_TOKEN: 'token-de-prueba-'.padEnd(40, 'x'),
  ADMIN_CORREOS: 'jefe@ejemplo.com',
  ADMIN_SEMILLA: 'semilla-de-prueba-larga-123456',
};
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15';
const ANDROID = 'okhttp/4.12.0';

const correoDe = async (m: ReturnType<typeof mundo>, id: string) =>
  (await m.DB.prepare('SELECT correo FROM usuarios WHERE id = ?')
    .bind(id)
    .first<{ correo: string }>())!.correo;

afterEach(() => {
  usarTransporteCorreo(null);
  usarModeloCamila(null);
});

const queja = (texto: string, papel = 'cliente') =>
  decidirPorReglas(texto, { tipo: 'queja', papel });

describe('C-CAMILA-TICKETS: quién es y qué quiere, sin IA', () => {
  it.each([
    'Cómo hago para ser conductor',
    'Hola buenas quisiera ser conductor de la aplicación que debo hacer',
    'Como hago para agregarme como conductor',
    'Cómo hago para agregarme de chofer',
    'Quiero trabajar con mi moto con ustedes',
    'Necesito afiliación para mi moto y trabajar',
    'Quiero ser moto delivery con ustedes como hago?',
    'Buenas tardes para trabajar en la empresa como se hace',
    'Como me registro para moto taxi',
    'Yo quiero ser conductor motorizado',
  ])('«%s» es un conductor que quiere empezar', (texto) => {
    expect(queja(texto)).toMatchObject({
      accion: 'responder',
      tema: 'trabajar',
      quien: 'conductor',
    });
  });

  it('comercio, camión y cliente reciben su propia app', () => {
    expect(queja('Tengo un restaurante y quiero vender en Divoox')).toMatchObject({
      tema: 'comercio',
      quien: 'comercio',
    });
    expect(queja('Cómo afilio mi supermercado')).toMatchObject({ tema: 'comercio' });
    expect(queja('Quiero trabajar con mi camión haciendo mudanzas')).toMatchObject({
      tema: 'camion',
      quien: 'camion',
    });
    expect(queja('Dónde descargo la app para pedir')).toMatchObject({
      tema: 'usar_app',
      quien: 'cliente',
    });
    // Quien pide en una tienda no es un comercio.
    expect(queja('Necesito comprar algo en la farmacia y que me lo traigan')?.accion).not.toBe(
      'responder',
    );
  });

  it('lo delicado nunca lo contesta Camila: va al equipo con prioridad', () => {
    expect(queja('No me llega los 5$ de regalo')).toMatchObject({
      accion: 'equipo',
      motivo: 'dinero',
      prioridad: 'urgente',
    });
    expect(queja('Hola, la primera carrera no es gratis? Soy nuevo', 'repartidor')).toMatchObject({
      motivo: 'dinero',
    });
    expect(queja('Me robaron en la carrera')).toMatchObject({ prioridad: 'urgente' });
    expect(queja('Quiero saber por qué mi cuenta está suspendida')).toMatchObject({
      motivo: 'cuenta',
      prioridad: 'alta',
    });
    expect(queja('Intento registrarme como conductor y me dice que la app caducó')).toMatchObject({
      motivo: 'cuenta',
    });
    expect(queja('No puedo verificar mi número de teléfono')).toMatchObject({ motivo: 'cuenta' });
    expect(queja('Cancelé el viaje porque el conductor nunca llegó')).toMatchObject({
      motivo: 'reclamo',
    });
    // Un ticket atado a un pedido o un viaje es un reclamo aunque diga «conductor».
    expect(
      decidirPorReglas('Quiero ser conductor', {
        tipo: 'queja',
        papel: 'cliente',
        conPedido: true,
      }),
    ).toMatchObject({ accion: 'equipo', motivo: 'reclamo' });
    // Lo que no entiende no lo adivina.
    expect(queja('Yecson sandía')).toBeNull();
  });

  it('la lista de espera se contesta; la franquicia es del equipo', () => {
    expect(decidirPorReglas('Se anotó', { tipo: 'espera_comensal' })).toMatchObject({
      tema: 'espera',
    });
    expect(decidirPorReglas('Quiero una franquicia', { tipo: 'franquicia' })).toBeNull();
  });
});

describe('C-CAMILA-ENLACES-APPS: el enlace de su app y de su celular', () => {
  it('C-MOTODRIVER: las respuestas de unirse nunca dicen «mototaxista» ni «conductor de moto»', () => {
    const prohibido =
      /mototaxistas?|\btaxistas?\b|\bconductor(es)? de (moto|carro)\b|\bmoto drivers?\b|\btaxi drivers?\b|motorcycle or car driver/i;
    for (const tema of ['trabajar', 'camion', 'comercio', 'usar_app'] as const)
      for (const idioma of ['es', 'en'] as const)
        for (const celular of ['android', 'iphone', null] as const) {
          const texto = respuestaFrecuente(tema, idioma, celular) ?? '';
          expect(texto.length, `${tema} ${idioma}`).toBeGreaterThan(20);
          expect(texto, `${tema} ${idioma} ${celular}`).not.toMatch(prohibido);
        }
    expect(respuestaFrecuente('trabajar', 'es')).toMatch(/Motodriver o Autodriver/);
  });

  it('reconoce el celular por la app o el navegador', () => {
    expect(celularDe(IPHONE)).toBe('iphone');
    expect(celularDe('Divoox/42 CFNetwork/1568 Darwin/24.0.0')).toBe('iphone');
    expect(celularDe(ANDROID)).toBe('android');
    expect(celularDe('Mozilla/5.0 (Linux; Android 14; SM-A146M)')).toBe('android');
    expect(celularDe('Mozilla/5.0 (Windows NT 10.0)')).toBeNull();
  });

  it('Android: Google Play; iPhone: la web (todavía no hay App Store); sin saber, los dos', () => {
    expect(PLAY.driver).toBe(
      'https://play.google.com/store/apps/details?id=com.windoce.tumbite.driver',
    );
    expect(WEB_APP.driver).toBe('https://divoox.com/driver');
    expect(WEB_APP.camion).toBe('https://divoox.com/driver/camion');
    expect(lineasInstalar('driver', 'android', 'es')).toContain(PLAY.driver);
    expect(lineasInstalar('driver', 'android', 'es')).not.toContain('divoox.com');
    expect(lineasInstalar('driver', 'iphone', 'es')).toContain(WEB_APP.driver);
    expect(lineasInstalar('driver', 'iphone', 'es')).not.toContain('play.google');
    const los2 = lineasInstalar('merchant', null, 'en');
    expect(los2).toContain(PLAY.merchant);
    expect(los2).toContain(WEB_APP.merchant);
    expect(los2).toMatch(/Divoox Merchant/);
    expect(lineasInstalar('cliente', null, 'es')).toContain(PLAY.cliente);
    expect(TODOS_LOS_ENLACES.every((u) => u.startsWith('https://'))).toBe(true);
  });
});

describe('C-CAMILA-TICKETS: el ticket de punta a punta', () => {
  it('C-CAMILA-SOY: el repartidor sin cuenta que escribe desde la web recibe Driver, en el celular que nombra', async () => {
    // Pasó el 12 dic en producción: «Soy: Repartidor» + «¿cómo descargo la app para trabajar de
    // repartidor en mi iPhone?» recibió la app de clientes con el enlace de Google Play.
    const enviados = buzon();
    const m = mundo(ENV);
    const r = await m.llamar(
      'POST',
      '/datos/contacto',
      {
        nombre: 'Mateo Inventado',
        correo: 'mateo@ejemplo.com',
        soy: 'repartidor',
        mensaje: 'Hola, ¿cómo descargo la app para trabajar de repartidor en mi iPhone?',
        idioma: 'es',
      },
      undefined,
      { 'user-agent': ANDROID },
    );
    expect(r.estado).toBe(201);
    const correo = enviados.find((e) => e.to.some((x) => x.address === 'mateo@ejemplo.com'));
    expect(correo?.text).toContain('https://divoox.com/driver');
    expect(correo?.text).not.toContain('play.google');
    expect(correo?.text).not.toMatch(/Para pedir con Divoox/);
  });

  it('C-CAMILA-SOY: lo que eligió en «Soy…» cuenta aunque no tenga cuenta; el celular que nombra gana', () => {
    const soporte = { tipo: 'soporte' };
    expect(
      decidirPorReglas('¿Cómo descargo la app?', { ...soporte, soy: 'repartidor' }),
    ).toMatchObject({
      accion: 'responder',
      tema: 'trabajar',
      quien: 'conductor',
    });
    expect(
      decidirPorReglas('¿Cómo descargo la app?', { ...soporte, soy: 'cliente' }),
    ).toMatchObject({
      tema: 'usar_app',
      quien: 'cliente',
    });
    // Sin «Soy…», el texto dice para qué la quiere.
    expect(
      decidirPorReglas('cómo descargo la app para trabajar de repartidor', soporte),
    ).toMatchObject({ tema: 'trabajar', quien: 'conductor' });
    expect(celularDelTexto('en mi iPhone')).toBe('iphone');
    expect(celularDelTexto('tengo un Samsung')).toBe('android');
    expect(celularDelTexto('How do I install it on Android?')).toBe('android');
    expect(celularDelTexto('tengo iPhone y Android')).toBeNull();
    expect(celularDelTexto('cómo descargo la app')).toBeNull();
  });

  it('el conductor desde un iPhone recibe la web de Driver, el ticket queda «respondido» por Camila y el equipo la ve', async () => {
    const enviados = buzon();
    const m = mundo(ENV);
    const cliente = await m.cuenta('cliente', 'Rosa Inventada');
    const r = await m.llamar(
      'POST',
      '/datos/quejas',
      { texto: 'Cómo hago para ser conductor' },
      cliente.token,
      { 'user-agent': IPHONE },
    );
    expect(r.estado).toBe(201);
    const admin = await m.cuenta('admin');
    const t = (
      await m.llamar('GET', `/datos/admin/tickets/${r.datos.ticketId}`, undefined, admin.token)
    ).datos.ticket;
    expect(t.estado).toBe('respondido');
    expect(t.datos.camila).toMatchObject({
      accion: 'respondio',
      tema: 'trabajar',
      quien: 'conductor',
    });
    const deCamila = t.mensajes.find((x: { porCamila?: boolean }) => x.porCamila);
    expect(deCamila.autor).toBe('equipo');
    expect(deCamila.texto).toMatch(/^¡Hola, Rosa!/);
    expect(deCamila.texto).toContain('https://divoox.com/driver');
    expect(deCamila.texto).not.toContain('play.google');
    expect(deCamila.texto).toMatch(/documento de identidad, tu licencia/);
    expect(deCamila.texto).toMatch(/Camila Campos, del equipo de soporte de Divoox$/);
    expect(deCamila.texto).not.toMatch(/asistente virtual/i);
    // La persona recibe UN correo con la respuesta (no «te respondemos pronto»).
    const suyo1 = await correoDe(m, cliente.id);
    const suyos = enviados.filter(
      (e) => e.to.some((x) => x.address === suyo1) && /problema|problem/i.test(e.subject),
    );
    expect(suyos).toHaveLength(1);
    expect(suyos[0]!.text).toContain('https://divoox.com/driver');
    expect(suyos[0]!.text).not.toMatch(/te respondemos pronto/);
    // Y el aviso al equipo dice que Camila ya respondió.
    const alJefe = enviados.find((e) => e.to.some((x) => x.address === 'jefe@ejemplo.com'));
    expect(alJefe?.text).toMatch(/Camila ya le respondió \(trabajar\)/);
  });

  it('en inglés, desde Android: Google Play y en inglés', async () => {
    buzon();
    const m = mundo(ENV);
    const cliente = await m.cuenta('cliente', 'Ann Example');
    const r = await m.llamar(
      'POST',
      '/datos/quejas',
      { texto: 'I own a restaurant, how do I sign up to sell on Divoox?' },
      cliente.token,
      { 'user-agent': ANDROID },
    );
    const msj = await m.DB.prepare(
      "SELECT texto FROM ticket_mensajes WHERE ticket_id = ? AND autor = 'equipo'",
    )
      .bind(r.datos.ticketId)
      .first<{ texto: string }>();
    expect(msj?.texto).toMatch(/^Hi Ann!/);
    expect(msj?.texto).toContain(PLAY.merchant);
    expect(msj?.texto).toMatch(/Camila Campos, Divoox Support Team$/);
    const fila = await m.DB.prepare('SELECT prioridad FROM tickets WHERE id = ?')
      .bind(r.datos.ticketId)
      .first<{ prioridad: string }>();
    // El comercio, además, lo llama el equipo: queda abierto y con prioridad alta.
    expect(fila?.prioridad).toBe('alta');
  });

  it('dinero: no responde, queda abierto y urgente, y la persona sabe que le responde una persona', async () => {
    const enviados = buzon();
    const m = mundo(ENV);
    const rep = await m.cuenta('repartidor', 'Luis Inventado');
    const r = await m.llamar(
      'POST',
      '/datos/quejas',
      { texto: 'Recargué saldo por pago móvil y no me aparece' },
      rep.token,
    );
    const fila = await m.DB.prepare(
      'SELECT estado, prioridad, datos_json FROM tickets WHERE id = ?',
    )
      .bind(r.datos.ticketId)
      .first<{ estado: string; prioridad: string; datos_json: string }>();
    expect(fila).toMatchObject({ estado: 'abierto', prioridad: 'urgente' });
    expect(JSON.parse(fila!.datos_json).camila).toMatchObject({
      accion: 'equipo',
      motivo: 'dinero',
    });
    const n = await m.DB.prepare('SELECT COUNT(*) AS n FROM ticket_mensajes WHERE ticket_id = ?')
      .bind(r.datos.ticketId)
      .first<{ n: number }>();
    expect(n?.n).toBe(1);
    const suCorreo = await correoDe(m, rep.id);
    const suyo = enviados.find(
      (e) => e.to.some((x) => x.address === suCorreo) && /problema|problem/i.test(e.subject),
    );
    expect(suyo?.text).toMatch(
      /Una persona de nuestro equipo revisa tu caso|A person on our team is reviewing your case/,
    );
  });

  it('los atrasados: el reloj contesta la lista de espera una sola vez, con su correo, y no toca lo demás', async () => {
    const enviados = buzon();
    const m = mundo(ENV);
    // Una llamada cualquiera deja la base con sus migraciones (como en producción).
    await m.cuenta('admin');
    const ins = (id: string, tipo: string, texto: string, dias = 2) =>
      m.DB.batch([
        m.DB.prepare(
          `INSERT INTO tickets (id, codigo, tipo, nombre, correo, ciudad, idioma, asunto, creado_en)
           VALUES (?, ?, ?, 'María Ejemplo', ?, 'Ciudad Ejemplo', 'es', 'Asunto de prueba', datetime('now', ?))`,
        ).bind(id, `codigo-${id}`.padEnd(44, 'x'), tipo, `${id}@ejemplo.com`, `-${dias} days`),
        m.DB.prepare(
          "INSERT INTO ticket_mensajes (id, ticket_id, autor, texto) VALUES (?, ?, 'persona', ?)",
        ).bind(`m-${id}`, id, texto),
      ]);
    // Veinte conversaciones humanas no deben ocupar todo el lote.
    for (let i = 0; i < 20; i++) {
      await ins('humano' + i, 'soporte', 'Hola', 4);
      await m.DB.prepare(
        "INSERT INTO ticket_mensajes (id, ticket_id, autor, texto) VALUES (?, ?, 'equipo', 'Hola')",
      )
        .bind('resp' + i, 'humano' + i)
        .run();
    }
    await ins('nuevo', 'queja', 'Quiero registrar mi moto');
    await ins('duda', 'queja', 'No entiendo');
    await m.DB.prepare("UPDATE tickets SET datos_json = ? WHERE id IN ('nuevo', 'duda')")
      .bind(JSON.stringify({ camila: { accion: 'equipo', motivo: 'no_segura' } }))
      .run();
    await ins('espera1', 'espera_comensal', 'Se anotó para pedir comida en Ciudad Ejemplo.');
    await ins('franq1', 'franquicia', 'Quiero una franquicia.');
    await ins('viejo1', 'espera_comensal', 'Se anotó para pedir comida.', 60);
    const env = { DB: m.DB, ...ENV } as never;
    const r = await camilaTicketsAtrasados(env, m.DB);
    expect(r).toMatchObject({ respondidos: 2, revisados: 3 });
    expect((await camilaTicketsAtrasados(env, m.DB)).revisados).toBe(0);
    const estados = await m.DB.prepare(
      "SELECT id, estado FROM tickets WHERE id NOT LIKE 'humano%' ORDER BY id",
    ).all<{
      id: string;
      estado: string;
    }>();
    expect(Object.fromEntries(estados.results.map((x) => [x.id, x.estado]))).toEqual({
      nuevo: 'respondido',
      duda: 'abierto',
      espera1: 'respondido',
      franq1: 'abierto',
      viejo1: 'abierto',
    });
    const correo = enviados.find((e) => e.to.some((x) => x.address === 'espera1@ejemplo.com'));
    expect(correo?.subject).toBe('Nueva respuesta · Asunto de prueba');
    expect(correo?.text).toMatch(/Ya estás en nuestra lista para Ciudad Ejemplo/);
    expect(correo?.text).toContain(PLAY.driver);
    expect(correo?.text).toContain(PLAY.merchant);
    // Una segunda vuelta no repite nada.
    expect((await camilaTicketsAtrasados(env, m.DB)).respondidos).toBe(0);
    const n = await m.DB.prepare(
      "SELECT COUNT(*) AS n FROM ticket_mensajes WHERE ticket_id = 'espera1'",
    ).first<{ n: number }>();
    expect(n?.n).toBe(2);
  });

  it('el modelo solo elige la categoría, y solo en un caso de la web con el permiso de la web', async () => {
    buzon();
    const m = mundo({ ...ENV, DEEPSEEK_API_KEY: 'llave-de-prueba' });
    let llamadas = 0;
    usarModeloCamila(async () => {
      llamadas++;
      return { partes: [{ text: 'comercio' }], entrada: 50, salida: 2 };
    });
    const dudoso = 'Buenas, vendo empanadas en el centro, me interesa lo de ustedes';
    const sin = await m.cuenta('cliente', 'Pedro Sinpermiso');
    const r1 = await m.llamar('POST', '/datos/quejas', { texto: dudoso }, sin.token);
    expect(llamadas).toBe(0);
    const f1 = await m.DB.prepare('SELECT estado, datos_json FROM tickets WHERE id = ?')
      .bind(r1.datos.ticketId)
      .first<{ estado: string; datos_json: string }>();
    expect(f1?.estado).toBe('abierto');
    expect(JSON.parse(f1!.datos_json).camila).toMatchObject({ motivo: 'no_segura' });

    const con = await m.cuenta('cliente', 'Carla Conpermiso');
    await m.DB.prepare(
      'UPDATE camila_personas SET permiso_ia = 1, permiso_ia_version = ? WHERE usuario_id = ?',
    )
      .bind(marcaLineaIa('web'), con.id)
      .run();
    const hay = await m.DB.prepare('SELECT 1 AS x FROM camila_personas WHERE usuario_id = ?')
      .bind(con.id)
      .first();
    if (!hay)
      await m.DB.prepare(
        "INSERT INTO camila_personas (id, usuario_id, permiso_ia, permiso_ia_version) VALUES ('p-carla', ?, 1, ?)",
      )
        .bind(con.id, marcaLineaIa('web'))
        .run();
    const r2 = await m.llamar('POST', '/datos/quejas', { texto: dudoso }, con.token);
    expect(llamadas).toBe(1);
    const f2 = await m.DB.prepare('SELECT estado, datos_json FROM tickets WHERE id = ?')
      .bind(r2.datos.ticketId)
      .first<{ estado: string; datos_json: string }>();
    // El comercio queda abierto para que el equipo lo llame, con la respuesta de Camila ya dada.
    expect(f2?.estado).toBe('abierto');
    expect(JSON.parse(f2!.datos_json).camila).toMatchObject({ tema: 'comercio', por: 'modelo' });
    // El texto sale del código, no del modelo.
    const msj = await m.DB.prepare(
      "SELECT texto FROM ticket_mensajes WHERE ticket_id = ? AND autor = 'equipo'",
    )
      .bind(r2.datos.ticketId)
      .first<{ texto: string }>();
    expect(msj?.texto).toContain(PLAY.merchant);
    expect(msj?.texto).not.toMatch(/^comercio$/m);
  });

  // C-CAMILA-IA-SIN-PREGUNTAR — todos los países: el origen web del caso no abre lo escrito después.
  it.each([
    ['solo lo que escribió al abrirlo en la web: va al modelo', false, 1],
    ['siguió en la app sin permiso antes de clasificarse: no va nada al modelo', true, 0],
  ])('un caso abierto en la web con su permiso: %s', async (_caso, sigue, cuantas) => {
    buzon();
    const m = mundo({ ...ENV, DEEPSEEK_API_KEY: 'llave-de-prueba' });
    const enviado: string[] = [];
    usarModeloCamila(async (_env, p) => {
      enviado.push(JSON.stringify(p));
      return { partes: [{ text: 'comercio' }], entrada: 50, salida: 2 };
    });
    const u = await m.cuenta('cliente', 'Carla Conpermiso');
    await m.DB.prepare(
      "INSERT OR IGNORE INTO camila_personas (id, usuario_id) VALUES ('p-carla', ?)",
    )
      .bind(u.id)
      .run();
    await m.DB.prepare(
      'UPDATE camila_personas SET permiso_ia = 1, permiso_ia_version = ? WHERE usuario_id = ?',
    )
      .bind(marcaLineaIa('web'), u.id)
      .run();
    const t = await m.llamar(
      'POST',
      '/datos/quejas',
      { texto: 'Buenas, vendo empanadas en el centro, me interesa lo de ustedes' },
      u.token,
    );
    // Camila no alcanzó a mirarlo al abrirse (falló o se cortó): lo toma la vuelta del reloj.
    const id = String(t.datos.ticketId);
    await m.DB.batch([
      m.DB.prepare("DELETE FROM ticket_mensajes WHERE ticket_id = ? AND autor = 'equipo'").bind(id),
      m.DB.prepare(
        "UPDATE tickets SET estado = 'abierto', datos_json = json_remove(datos_json, '$.camila') WHERE id = ?",
      ).bind(id),
    ]);
    enviado.length = 0;
    if (sigue) {
      const r = await m.crudo(`/datos/tickets/${String(t.datos.enlace).slice(3)}/mensajes`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${u.token}`,
          'x-tumbite-app': 'cliente/0.1.104 ios',
        },
        body: JSON.stringify({ texto: 'ESCRITO-EN-LA-APP el puesto queda en la plaza' }),
      });
      expect(r.status).toBeLessThan(300);
    }
    await camilaAtiendeTicket(
      { ...ENV, DB: m.DB, DEEPSEEK_API_KEY: 'llave-de-prueba' } as never,
      m.DB,
      id,
    );
    expect(enviado).toHaveLength(cuantas);
    expect(enviado.join()).not.toContain('ESCRITO-EN-LA-APP');
  });
});

it('un registro duplicado o un problema impreciso no venden otra app según el papel', () => {
  for (const t of [
    'No logra ingresar, aparece registrado en otra cuenta',
    'This phone is already registered',
    'No quiere ingresar, dice que ya está registrado',
  ]) {
    expect(decidirPorReglas(t, { tipo: 'soporte', papel: 'restaurante' })).toMatchObject({
      accion: 'equipo',
      motivo: 'cuenta',
    });
  }
  expect(
    decidirPorReglas('Tengo un problema con la app', { tipo: 'soporte', papel: 'restaurante' }),
  ).toMatchObject({ accion: 'equipo', motivo: 'no_segura' });
});
