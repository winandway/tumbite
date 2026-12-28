import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Env } from '../env';
import { conPermisoIaDelChat, mundo } from '../pruebas/ayuda';
import { conductorDeMoto } from '../pruebas/conductorMoto';
import {
  GUIA_CONECTARSE,
  MARCA_SIN_BARRA,
  comprobarBarra,
  sinBarraDeConectarse,
} from './barraDeConectarse';
import { recibirMensaje } from './cerebro';
import { comprobarCiudades } from './ciudadComprobada';
import { personaDeUsuario } from './memoria';
import { usarModeloCamila } from './modelo';

/**
 * C-CAMILA-CIUDAD-COMPROBADA (27 dic 2026) — todos los países. Con la moto aprobada y trabajando en una ciudad
 * donde solo hay Ambulancia y Camiones, escribió «No me sale para conectarme» y Camila le contestó «desliza
 * para conectarte». Cada caso compara lo que ella dice con las tarjetas que Driver le dibuja.
 */
const MARIARA = { id: 'VE-MARIARA', nombre: 'Mariara', lat: 10.2956, lng: -67.7178 };

async function escenario() {
  const m = mundo(
    { YAD_TOKEN: 'tok', DEEPSEEK_API_KEY: 'llave-de-prueba-de-modelo-1234' },
    { host: 'staging.tumbite.com' },
  );
  await conPermisoIaDelChat(m.DB);
  await m.cuenta('cliente', 'Cuenta que arranca la base');
  const q = (sql: string, ...v: unknown[]) =>
    m.DB.prepare(sql)
      .bind(...v)
      .run();
  await q(
    `INSERT INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
     VALUES (?, ?, 'VE', 'USD', 'America/Caracas', ?, ?, 8, 1) ON CONFLICT(id) DO UPDATE SET activa = 1`,
    MARIARA.id,
    MARIARA.nombre,
    MARIARA.lat,
    MARIARA.lng,
  );
  await q("UPDATE servicios_zona SET estado = 'proximamente' WHERE zona_id = ?", MARIARA.id);
  const abrir = async (servicio: string) => {
    if (servicio === 'moto')
      for (const r of [
        'identidad',
        'antecedentes_pasajeros',
        'historial_manejo',
        'seguro_pasajeros',
      ])
        await q(
          "INSERT OR IGNORE INTO servicio_requisitos (servicio_id, requisito, obligatorio) VALUES ('moto', ?, 1)",
          r,
        );
    await q("UPDATE servicios SET estado = 'disponible' WHERE id = ?", servicio);
    await q(
      `INSERT INTO servicios_zona (zona_id, servicio_id, estado) VALUES (?, ?, 'disponible')
       ON CONFLICT(servicio_id, zona_id) DO UPDATE SET estado = 'disponible'`,
      MARIARA.id,
      servicio,
    );
    await q("DELETE FROM servicio_requisitos WHERE servicio_id = 'moto'");
  };
  // Comida está encendida, pero ningún comercio vende todavía.
  for (const s of ['comida', 'ambulancia', 'camiones']) await abrir(s);
  const cond = await conductorDeMoto(m, MARIARA, MARIARA.id);
  await q('UPDATE usuarios SET zona_id = ? WHERE id = ?', MARIARA.id, cond.id);
  await q('UPDATE repartidores SET conectado = 0 WHERE usuario_id = ?', cond.id);
  const tarjetas = async () =>
    (
      (await m.llamar('GET', '/datos/conductor/panel-servicios', undefined, cond.token)).datos as {
        servicios: unknown[];
      }
    ).servicios.length;
  /** El motor de guías encendido, con la de conectarse aprobada. */
  const conGuia = () =>
    q(
      "INSERT INTO config (clave, valor) VALUES ('camila2', ?)",
      JSON.stringify({
        modo: 'activo',
        manual: true,
        fecha: new Date().toISOString(),
        ...Object.fromEntries(
          ['datos', 'publicado'].map((k) => [
            k,
            {
              mensajes: 0,
              preguntas: 0,
              humanas: 0,
              borradores: [],
              usos: 0,
              confirmadas: 0,
              fallidas: 0,
              canales: [],
              incidentes: [],
              temas: [
                {
                  tema: 'conectar',
                  ruta: GUIA_CONECTARSE,
                  exitos: 5,
                  fallos: 0,
                  personas: [1, 2, 3],
                  canales: ['app', 'web', 'whatsapp'],
                },
              ],
            },
          ]),
        ),
      }),
    );
  const decir = async (texto: string) => {
    const r = await m.llamar('POST', '/datos/camila/mensaje', { texto, canal: 'web' }, cond.token, {
      'x-idioma': 'es',
      'cf-ipcountry': 'VE',
    });
    return r.datos.respuesta as string;
  };
  /** Como escribió él: por WhatsApp, con su cuenta ya reconocida. */
  const porWhatsApp = async (texto: string) => {
    const env = { DB: m.DB, ...m.extra } as unknown as Env;
    const persona = await personaDeUsuario(m.DB, cond.id);
    return (await recibirMensaje(env, m.DB, persona, 'whatsapp', texto, {})).respuesta;
  };
  const marca = async () =>
    m.DB.prepare(
      "SELECT herramienta FROM camila_mensajes WHERE autor = 'camila' ORDER BY rowid DESC LIMIT 1",
    ).first<string>('herramienta');
  return { m, cond, abrir, tarjetas, conGuia, decir, porWhatsApp, marca };
}
const VERDAD = /Tu zona de trabajo ahora es Mariara, y ahí todavía no hay viajes ni pedidos/;

// Ninguna prueba sale a internet: si nadie pone otro modelo, este no contesta nada.
beforeEach(() => usarModeloCamila(async () => ({ partes: [], entrada: 0, salida: 0 })));
afterEach(() => usarModeloCamila(null));

describe('C-CAMILA-CIUDAD-COMPROBADA: la barra de conectarse', () => {
  it('donde Driver no le dibuja nada, no lo manda a deslizar una barra que no tiene', async () => {
    const e = await escenario();
    await e.conGuia();
    expect(await e.tarjetas()).toBe(0);
    const r = await e.porWhatsApp('No me sale para conectarme');
    expect(r).toMatch(VERDAD);
    expect(r).not.toMatch(/desliza/i);
    expect(await e.marca()).toBe(MARCA_SIN_BARRA);
  });

  it('apenas la base abre Moto donde trabaja, tiene barra y Camila le da la guía', async () => {
    const e = await escenario();
    await e.conGuia();
    await e.abrir('moto');
    expect(await e.tarjetas()).toBeGreaterThan(0);
    expect(await sinBarraDeConectarse(e.m.DB, e.cond.id, 'es')).toBeNull();
    const r = await e.porWhatsApp('No me sale para conectarme');
    expect(r).toMatch(/Desliza para conectarte/);
    expect(await e.marca()).toBe('aprendida:' + GUIA_CONECTARSE);
  });

  it('C-CAMILA-NADIE-SIN-RESPUESTA: aunque antes no haya entendido, busca en las guías', async () => {
    const e = await escenario();
    await e.conGuia();
    await e.abrir('moto');
    const persona = await personaDeUsuario(e.m.DB, e.cond.id);
    await e.m.DB.prepare(
      "INSERT INTO camila_mensajes (id, persona_id, canal, autor, texto, herramienta) VALUES ('no-1', ?, 'whatsapp', 'camila', 'No te entendí.', 'no_supo')",
    )
      .bind(persona.id)
      .run();
    expect(await e.porWhatsApp('No me sale para conectarme')).toMatch(/Desliza para conectarte/);
    expect(await e.marca()).toBe('aprendida:' + GUIA_CONECTARSE);
  });

  it('si lo escribe el modelo, se cambia ese renglón y lo demás sale igual', async () => {
    const e = await escenario();
    usarModeloCamila(async () => ({
      partes: [{ text: 'Tu moto está aprobada.\nDesliza para conectarte y listo.' }],
      entrada: 1,
      salida: 1,
    }));
    const r = await e.decir('necesito saber qué hago ahora con mi moto');
    expect(r).toMatch(/^Tu moto está aprobada\./);
    expect(r).toMatch(VERDAD);
    expect(r).not.toMatch(/desliza/i);
  });

  it('contarle lo que él hizo no es mandarlo a deslizar: sale idéntico', async () => {
    const e = await escenario();
    const t = 'Esto es lo que entendí: no puedes conectarte aunque deslizas para conectarte.';
    expect(await comprobarBarra(e.m.DB, e.cond.id, t, 'es')).toBe(t);
  });

  it.each([
    'Toca Documentos y sube tu cédula antes de conectarte.',
    'Toca «Saldo» para recargar; sin saldo no te deja conectar.',
    'Toca Cambiar mi ciudad y elige Valencia para conectarte allá.',
    'Toca Vehículo para agregar tu carro y así poder conectarte en Valencia.',
    'Toca la campana para ver por qué no te pudiste conectar.',
    'Elige Valencia y desliza para conectarte allá.',
    'Conéctate a internet y vuelve a abrir la app.',
    'Conéctate con tu Gerente si tienes dudas.',
    'Cuando tu ciudad abra, desliza para conectarte.',
    'Desliza para completar la entrega.',
    'La barra no desliza para conectarte: lo estamos mirando.',
    'Toca «Conectar mi cuenta bancaria» y llena tus datos.',
    'Toca «Conectar cuenta bancaria» para cobrar tus ganancias.',
    'Toca Conectar Stripe para recibir tus pagos.',
    'Tap Connect your bank to receive payouts.',
    'Si tienes mala señal, conéctate por wifi.',
    '¿En qué pantalla te quedas: al tocar «Desliza para conectarte» o antes?',
    '¿Te sale algún mensaje cuando tocas el botón de conectarte?',
    'Si la barra «Desliza para conectarte» no aparece, mándame la captura.',
    'Tap your profile to see why you could not go online.',
  ])('no toca lo que no lo manda a la barra: «%s»', async (t) => {
    const e = await escenario();
    expect(await comprobarBarra(e.m.DB, e.cond.id, t, 'es')).toBe(t);
  });

  it.each([
    'Desliza para ponerte en línea.',
    'Para conectarte, desliza la barra.',
    'Haz clic en Conectarme.',
    'Vas a deslizar para conectarte.',
    'Conéctate y te llegan carreras.',
    'Solo deslizas «Desliza para conectarte» hasta el final.',
    'Dale a «Conectarme» y listo.',
    'Conéctate y quédate disponible; los pedidos te llegan cuando haya clientes cerca.',
    'Entra a Driver y conéctate.',
    'Toca el botón de conectarte.',
    'Ya puedes deslizar para conectarte en Mariara.',
    'Swipe the bar to connect.',
    'Press Go online.',
    'Slide to go online.',
  ])('cambia lo que lo manda a la barra: «%s»', async (t) => {
    const e = await escenario();
    const r = await comprobarBarra(e.m.DB, e.cond.id, t, 'es');
    expect(r).toMatch(VERDAD);
    expect(r).not.toContain(t);
  });

  it.each([
    [
      'Tu cédula está vencida: súbela en Documentos. Cuando la aprueben, desliza para conectarte. Recuerda recargar tu saldo.',
      /^Tu cédula está vencida: súbela en Documentos\. Tu zona .* conectarte\. Recuerda recargar tu saldo\.$/,
    ],
    [
      'Tap Documents to upload your ID, then go online.',
      /^Tap Documents to upload your ID\. Tu zona .* conectarte\.$/,
    ],
    [
      'Abre Divoox Driver, permite la ubicación y las notificaciones, y toca «Conectarse».',
      /^Abre Divoox Driver, permite la ubicación y las notificaciones\. Tu zona .* conectarte\.$/,
    ],
    ['Paga tu comisión y desliza para conectarte.', /^Paga tu comisión\. Tu zona /],
    [
      'Debes 3 dólares de comisión, págalos y desliza para conectarte.',
      /^Debes 3 dólares de comisión, págalos\. Tu zona /,
    ],
    ['Enciende la ubicación y desliza para conectarte.', /^Enciende la ubicación\. Tu zona /],
    [
      'Tu cuenta está en pausa; cuando la reactiven, desliza para conectarte.',
      /^Tu cuenta está en pausa\. Tu zona /,
    ],
    [
      'Tienes una deuda de comisión. Desliza para conectarte cuando la pagues.',
      /^Tienes una deuda de comisión\. Tu zona /,
    ],
    ['You owe 3 dollars, pay it and then go online.', /^You owe 3 dollars, pay it\. Tu zona /],
    [
      'Desliza para conectarte, quédate cerca del centro y recuerda pagar tu comisión.',
      /^Recuerda pagar tu comisión\. Tu zona /,
    ],
    ['Abre Driver, desliza para conectarte y te llegan carreras.', /^Tu zona .* conectarte\.$/],
    [
      '2. Recarga tu saldo y desliza para conectarte.',
      /^2\. Recarga tu saldo\. Tu zona .* conectarte\.$/,
    ],
  ])(
    'quita solo el trozo de la barra y no asegura que su cuenta esté bien: «%s»',
    async (t, sale) => {
      const e = await escenario();
      const r = await comprobarBarra(e.m.DB, e.cond.id, t, 'es');
      expect(r).toMatch(sale);
      expect(r).not.toMatch(/no es una falla/);
    },
  );

  it('lo que dice de su zona pasa entero por la comprobación de ciudades, en los dos idiomas', async () => {
    const e = await escenario();
    for (const i of ['es', 'en'] as const) {
      const t = (await sinBarraDeConectarse(e.m.DB, e.cond.id, i))!;
      expect(t).toMatch(/Mariara/);
      expect(
        await comprobarCiudades(
          e.m.DB,
          { SITIO_URL: 'https://staging.tumbite.com' },
          t,
          i,
          MARIARA.id,
        ),
      ).toBe(t);
    }
  });
});
