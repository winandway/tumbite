import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mundo } from '../pruebas/ayuda';
import type { Env } from '../env';
import { usarTransporteCorreo } from '../correo';
import { olvidarErrorSmsMasivo } from '../smsMasivo';
import { olvidarNumeroOficial } from '../whatsapp';
import {
  CANAL_RECORDATORIO,
  esHoraDeRecordar,
  MAX_RECORDATORIOS,
  recordarContactosComercios,
} from '../comercioContactos';

/**
 * C-COMERCIO-CONTACTOS (21 dic 2026, Richard; un comercio de El Vigía entró a su panel sin confirmar ni
 * su correo ni su celular) — todos los países.
 * 1. El comercio que se registra (web o app) confirma su celular antes de entrar.
 * 2. El comercio de antes, sin celular confirmado, también.
 * 3. Para el comercio, el celular confirmado NO reemplaza al correo (al cliente sí, C-CORREO-NO-FRENA).
 * 4. El recordatorio amable: WhatsApp con el botón a su panel y correo con el enlace; uno al día, tres
 *    en total, nunca en su primera hora ni a cuentas de prueba.
 * Meta, Twilio y el correo van SIMULADOS.
 */
const ENV = {
  TWILIO_ACCOUNT_SID: 'ACprueba0000000000000000000000000',
  TWILIO_AUTH_TOKEN: 'token-de-prueba-largo-123',
  TWILIO_FROM: '+13055550000',
  META_WHATSAPP_TOKEN: 'token-meta-de-prueba',
  META_WHATSAPP_PHONE_ID: '1000000000000001',
  YAD_TOKEN: 'token-de-prueba-'.padEnd(40, 'x'),
  DEEPSEEK_API_KEY: undefined,
};
const PRODUCCION = { host: 'divoox.com' };
type Mundo = ReturnType<typeof mundo>;
/** El mismo entorno que ve el servidor (para llamar al reloj directo). */
const envDe = (m: Mundo) => ({ ...m.extra, DB: m.DB }) as unknown as Env;

type Plantilla = { para: string; plantilla: string; boton: string | null };
function simular() {
  const plantillas: Plantilla[] = [];
  const sms: { para: string; texto: string }[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const u = String(url);
    if (u.includes('graph.facebook.com') && init?.method === 'POST') {
      const b = JSON.parse(String(init.body)) as {
        to: string;
        template?: {
          name: string;
          components: { type: string; parameters: { text?: string }[] }[];
        };
      };
      if (b.template)
        plantillas.push({
          para: b.to,
          plantilla: b.template.name,
          boton:
            b.template.components.find((x) => x.type === 'button')?.parameters[0]?.text ?? null,
        });
      return new Response(JSON.stringify({ messages: [{ id: `wamid.${plantillas.length}` }] }));
    }
    if (u.includes('api.twilio.com')) {
      const b = new URLSearchParams(String(init?.body));
      sms.push({ para: b.get('To') ?? '', texto: b.get('Body') ?? '' });
      return new Response(JSON.stringify({ sid: `SM${sms.length}` }));
    }
    return new Response('{}');
  });
  const correos: { para: string; cuerpo: string }[] = [];
  usarTransporteCorreo(async (_url, init) => {
    const cuerpo = String(init.body);
    const para = (JSON.parse(cuerpo) as { to: { address: string }[] }).to[0]?.address ?? '';
    correos.push({ para, cuerpo });
    return new Response(
      JSON.stringify({
        success: true,
        message_id: `m${correos.length}`,
        rebotados: [],
        enviados_hoy: 1,
        incluidos_por_dia: 1000,
      }),
    );
  });
  return { plantillas, sms, correos };
}
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  usarTransporteCorreo(null);
  olvidarNumeroOficial();
  olvidarErrorSmsMasivo();
});

let n = 0;
/** Un comercio que se registra como en la web: SIN la marca `verificaTelefono`. */
async function registrarComercio(m: Mundo, telefono: string, rol = 'restaurante') {
  n += 1;
  const correo = `negocio.${n}.${Math.random().toString(36).slice(2, 7)}@correo-real.com`;
  const r = await m.llamar('POST', '/datos/cuentas/registro', {
    nombre: 'Negocio Ejemplo',
    correo,
    clave: 'clave-segura-1',
    rol,
    idioma: 'es',
    telefono,
    canal: 'web',
  });
  expect(r.estado, JSON.stringify(r.datos)).toBe(201);
  return { token: r.datos.token as string, id: r.datos.usuario.id as string, correo };
}
const codigoDe = (texto: string | undefined) => /(\d{6})/.exec(texto ?? '')?.[1] ?? '';
async function confirmarCelular(m: Mundo, sms: { texto: string }[], token: string) {
  const antes = sms.length;
  const envio = await m.llamar('POST', '/datos/cuentas/telefono/codigo', {}, token);
  expect(envio.estado, JSON.stringify(envio.datos)).toBe(200);
  const codigo = codigoDe(sms[antes]?.texto);
  const r = await m.llamar('POST', '/datos/cuentas/telefono/verificar', { codigo }, token);
  expect(r.estado, JSON.stringify(r.datos)).toBe(200);
}
const perfil = async (m: Mundo, token: string) =>
  (await m.llamar('GET', '/datos/cuentas/perfil', undefined, token)).datos.perfil as {
    debeConfirmarCorreo: boolean;
  };
const aprobada = async (m: Mundo) => {
  const { guardarEstadoPlantilla } = await import('../whatsappFalta');
  for (const idioma of ['es', 'en_US'])
    await guardarEstadoPlantilla(m.DB, 'divoox_verificar_celular', idioma, {
      estado: 'APPROVED',
      categoria: 'UTILITY',
      motivo: null,
      fuente: 'equipo',
    });
};
/** Lo pasa a «hace dos horas», para que ya le toque el recordatorio. */
const envejecer = (m: Mundo, id: string, horas = 2) =>
  m.DB.prepare(`UPDATE usuarios SET creado_en = datetime('now', '-${horas} hours') WHERE id = ?`)
    .bind(id)
    .run();

describe('C-COMERCIO-CONTACTOS · el comercio confirma su celular y su correo', () => {
  it('el comercio que se registra en la web no entra sin confirmar su celular', async () => {
    simular();
    const m = mundo(ENV, PRODUCCION);
    const c = await registrarComercio(m, '+13055557001');
    const r = await m.llamar('GET', '/datos/cuentas/telefono', undefined, c.token);
    expect(r.datos.puerta).toMatchObject({
      motivo: 'registro',
      obligatorio: true,
      ultimos: '7001',
    });
    const fila = await m.DB.prepare('SELECT telefono_exigido_en FROM usuarios WHERE id = ?')
      .bind(c.id)
      .first<{ telefono_exigido_en: string | null }>();
    expect(fila?.telefono_exigido_en).not.toBeNull();
  });

  it('el comercio de antes, sin celular confirmado, también lo confirma (no solo una franja)', async () => {
    simular();
    const m = mundo(ENV, PRODUCCION);
    const c = await registrarComercio(m, '+13055557002');
    // Como las cuentas de antes de esta regla: sin la marca de «exigido».
    await m.DB.prepare('UPDATE usuarios SET telefono_exigido_en = NULL WHERE id = ?')
      .bind(c.id)
      .run();
    const r = await m.llamar('GET', '/datos/cuentas/telefono', undefined, c.token);
    expect(r.datos.puerta).toMatchObject({ motivo: 'registro', obligatorio: true });
  });

  it('con el celular confirmado, el comercio sigue debiendo su correo (el cliente no)', async () => {
    const { sms } = simular();
    const m = mundo(ENV, PRODUCCION);
    const c = await registrarComercio(m, '+13055557003');
    expect((await perfil(m, c.token)).debeConfirmarCorreo).toBe(true);
    await confirmarCelular(m, sms, c.token);
    expect((await perfil(m, c.token)).debeConfirmarCorreo).toBe(true);
    // El cliente, con el celular confirmado, ya no (C-CORREO-NO-FRENA sigue igual).
    const cli = await m.llamar('POST', '/datos/cuentas/registro', {
      nombre: 'Persona Ejemplo',
      correo: `persona.${Math.random().toString(36).slice(2, 7)}@correo-real.com`,
      clave: 'clave-segura-1',
      rol: 'cliente',
      idioma: 'es',
      telefono: '+13055557103',
      verificaTelefono: true,
    });
    await confirmarCelular(m, sms, cli.datos.token as string);
    expect((await perfil(m, cli.datos.token as string)).debeConfirmarCorreo).toBe(false);
  });
});

describe('C-COMERCIO-CONTACTOS · el recordatorio amable a los comercios sin confirmar', () => {
  // En horario de oficina (las 15 UTC son las 11 de la mañana en Venezuela). Solo se finge `Date`: los
  // tiempos de la base siguen con su reloj.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-21T15:00:00Z'));
  });

  it('solo en horario de oficina: de madrugada no lee ni manda nada', async () => {
    const { plantillas } = simular();
    const m = mundo(ENV, PRODUCCION);
    await aprobada(m);
    const c = await registrarComercio(m, '+13055557040');
    await envejecer(m, c.id);
    for (const hora of ['03:00', '12:30', '21:30']) {
      vi.setSystemTime(new Date(`2026-12-21T${hora}:00Z`));
      expect(esHoraDeRecordar(), hora).toBe(false);
      expect(await recordarContactosComercios(envDe(m), m.DB)).toEqual([]);
    }
    expect(plantillas).toEqual([]);
    vi.setSystemTime(new Date('2026-12-21T13:00:00Z'));
    expect(await recordarContactosComercios(envDe(m), m.DB)).toHaveLength(1);
  });

  it('sale WhatsApp con el botón a su panel y correo con el enlace; uno al día y tres en total', async () => {
    const { plantillas, correos } = simular();
    const m = mundo(ENV, PRODUCCION);
    await aprobada(m);
    const c = await registrarComercio(m, '+13055557010');
    const correosDelRegistro = correos.length;
    // En su primera hora, nada: tiene tiempo de hacerlo solo.
    expect(await recordarContactosComercios(envDe(m), m.DB)).toEqual([]);
    await envejecer(m, c.id);
    const r = await recordarContactosComercios(envDe(m), m.DB);
    expect(r).toEqual([{ usuarioId: c.id, whatsapp: 'enviado', correo: 'enviado' }]);
    expect(plantillas).toEqual([
      { para: '13055557010', plantilla: 'divoox_verificar_celular', boton: 'panel' },
    ]);
    const nuevo = correos.slice(correosDelRegistro);
    expect(nuevo).toHaveLength(1);
    expect(nuevo[0]!.para).toBe(c.correo);
    expect(nuevo[0]!.cuerpo).toMatch(/confirm-email|confirmar-correo/);
    expect(nuevo[0]!.cuerpo).toMatch(/WhatsApp/);
    // La misma hora otra vez: no se repite.
    expect(await recordarContactosComercios(envDe(m), m.DB)).toEqual([]);
    // Pasan los días: como mucho tres en total.
    for (let i = 0; i < MAX_RECORDATORIOS + 2; i++) {
      await m.DB.prepare(
        `UPDATE rezagados_mensajes SET creado_en = datetime(creado_en, '-25 hours') WHERE usuario_id = ?`,
      )
        .bind(c.id)
        .run();
      await recordarContactosComercios(envDe(m), m.DB);
    }
    const filas = await m.DB.prepare(
      'SELECT COUNT(*) AS n, MAX(numero) AS ultimo FROM rezagados_mensajes WHERE usuario_id = ? AND canal = ?',
    )
      .bind(c.id, CANAL_RECORDATORIO)
      .first<{ n: number; ultimo: number }>();
    expect(filas).toEqual({ n: MAX_RECORDATORIOS, ultimo: MAX_RECORDATORIOS });
  });

  it('con los dos confirmados, a un cliente o a una cuenta de prueba no le escribe', async () => {
    const { plantillas, sms } = simular();
    const m = mundo(ENV, PRODUCCION);
    await aprobada(m);
    const listo = await registrarComercio(m, '+13055557020');
    await confirmarCelular(m, sms, listo.token);
    await m.DB.prepare("UPDATE usuarios SET correo_confirmado_en = datetime('now') WHERE id = ?")
      .bind(listo.id)
      .run();
    const prueba = await registrarComercio(m, '+13055557021');
    await m.DB.prepare('UPDATE usuarios SET es_prueba = 1 WHERE id = ?').bind(prueba.id).run();
    const cliente = await registrarComercio(m, '+13055557022', 'cliente');
    for (const id of [listo.id, prueba.id, cliente.id]) await envejecer(m, id);
    const antes = plantillas.length;
    expect(await recordarContactosComercios(envDe(m), m.DB)).toEqual([]);
    expect(plantillas.length).toBe(antes);
  });

  it('si solo falta el celular y WhatsApp no sale, le llega por correo cómo confirmarlo', async () => {
    const { correos } = simular();
    const m = mundo({ ...ENV, META_WHATSAPP_TOKEN: undefined }, PRODUCCION);
    const c = await registrarComercio(m, '+13055557030');
    await m.DB.prepare("UPDATE usuarios SET correo_confirmado_en = datetime('now') WHERE id = ?")
      .bind(c.id)
      .run();
    await envejecer(m, c.id);
    const antes = correos.length;
    const r = await recordarContactosComercios(envDe(m), m.DB);
    expect(r).toEqual([{ usuarioId: c.id, whatsapp: 'sin_meta', correo: 'enviado' }]);
    expect(correos.slice(antes)[0]!.cuerpo).toMatch(/divoox\.com\/panel/);
  });
});
