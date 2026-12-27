import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { CIUDAD_PRUEBAS_VENEZUELA as CCS } from '@tumbite/compartido';
import type { Env } from './env';
import { bienvenidaAgente } from './agentesEntrada';
import { smsEquipo } from './avisosEquipo';
import { b64url, saludAvisosWeb, usarTransporteAvisosWeb } from './avisosWeb';
import { avisarPorWhatsapp } from './avisosWhatsapp';
import { escribirCandidato } from './candidatoMensajes';
import {
  CLAVE_AUTORIZADOS_PRUEBAS,
  OMITIDO_EN_PRUEBAS,
  type TipoDestino,
  autorizarTodoEnPruebasAutomaticas,
  cambiarAutorizado,
  estadoFiltroPruebas,
} from './destinosDePruebas';
import { marcarSitioDePruebas } from './entorno';
import {
  despertarTelefonos,
  enviarALosTelefonos,
  notificar,
  ultimoErrorAviso,
  usarTransporteAvisos,
} from './notificaciones';
import { bienvenidaOperador } from './operacionesBienvenida';
import { avisarAlertasZona } from './panicoAlertasZona';
import { correrConMarca } from './panicoSalida';
import { mundo } from './pruebas/ayuda';
import { abrirCaracas } from './pruebas/motoVe';
import { mandarReciboPorMeta } from './recibo/reciboWhatsapp';
import {
  enviarSms,
  llamarConNumeroOculto,
  llamarConVoz,
  paseDePuente,
  ultimoErrorSms,
  usarTiempoTwilio,
} from './sms';
import { mandarEnlaceVerificar } from './verificarCelularEnlace';
import { enviarCodigoWhatsapp, enviarTextoWhatsapp, ultimoErrorWhatsapp } from './whatsapp';
import {
  PLANTILLAS_SEGUIDAS,
  avisarActivadoPorWhatsapp,
  enviarFaltaFijaAuto,
  guardarEstadoPlantilla,
} from './whatsappFalta';
import { AVISO, PLANTILLAS_AVISOS, plantillaAviso } from './whatsappPlantillasAvisos';

/**
 * C-PRUEBAS-SOLO-AUTORIZADOS (27 dic 2026, Gerencia) — todos los países. El sitio de pruebas mandó 72
 * avisos de llamadas de prueba a una cuenta demo con teléfonos reales. Desde aquí, en pruebas y en las
 * vistas previas solo sale algo a un destino autorizado; en producción, en un dominio desconocido y sin
 * la marca, todo sale igual que antes y la lista ni se lee. Todos los proveedores van SIMULADOS.
 * Comprobado en ROJO canal por canal, quitando su consulta a la pieza.
 */
const US = '+13055550142';
const OTRO = '+13055550143';
const VE = '+584140001234';
const EXPO = 'ExponentPushToken[telefono-de-ejemplo]';
const WEB = 'https://fcm.googleapis.com/fcm/send/navegador-de-ejemplo';
const TWILIO = {
  TWILIO_ACCOUNT_SID: 'ACprueba0000000000000000000000000',
  TWILIO_AUTH_TOKEN: 'token-de-prueba-largo-123',
  TWILIO_FROM: '+13055550000',
};
const META = {
  WHATSAPP_ENCENDIDO: 'si',
  META_WHATSAPP_TOKEN: 'token-meta-de-prueba',
  META_WHATSAPP_PHONE_ID: '1000000000000001',
};
const PRUEBAS = 'staging.tumbite.com';
const VISTA_PREVIA = 'divoox-preview-fase-ejemplo.windoce1.workers.dev';

/** Lo que de verdad le habría llegado a un proveedor. */
let salieron: string[] = [];
beforeEach(() => {
  salieron = [];
  autorizarTodoEnPruebasAutomaticas(false);
  const anotar = (url: string) => {
    salieron.push(new URL(url).hostname);
  };
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (init?.method === 'POST') anotar(url);
    const u = String(url);
    if (u.includes('graph.facebook.com'))
      return Response.json({ messages: [{ id: `wamid.${crypto.randomUUID()}` }] });
    if (u.includes('labsmobile')) return Response.json({ code: 0, subid: 'lab-1' });
    return Response.json({ sid: 'SM1', requestId: 'req-1', status: 'ENVIADO', success: true });
  });
  usarTransporteAvisos(async (url, init) => {
    anotar(url);
    const lote = JSON.parse(String(init.body)) as { to: string }[];
    return Response.json({ data: lote.map((_m, i) => ({ status: 'ok', id: `t${i}` })) });
  });
  usarTransporteAvisosWeb(async (url) => {
    anotar(url);
    return new Response(null, { status: 201 });
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  usarTransporteAvisos(null);
  usarTransporteAvisosWeb(null);
  usarTiempoTwilio(null);
});

/** Una base con una persona de Caracas que aceptó todo y todas las plantillas aprobadas. */
async function preparar() {
  autorizarTodoEnPruebasAutomaticas(true);
  const m = mundo({}, { host: PRUEBAS });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const u = await m.cuenta('repartidor', 'Persona Ejemplo');
  expect((await abrirCaracas({ m, admin } as never)).estado).toBeLessThan(300);
  await m.DB.prepare(
    "UPDATE usuarios SET idioma = 'es', zona_id = ?, telefono = ?, telefono_verificado_en = datetime('now', '-1 hour'), sms_consentido_en = datetime('now') WHERE id = ?",
  )
    .bind(CCS.id, VE, u.id)
    .run();
  await m.DB.prepare('UPDATE repartidores SET zona_id = ? WHERE usuario_id = ?')
    .bind(CCS.id, u.id)
    .run();
  await m.DB.prepare(
    `INSERT INTO codigos_telefono (usuario_id, telefono, codigo_hash, intentos, enviados_hoy, canal, referencia)
     VALUES (?1, ?2, '-', 5, 1, 'whatsapp', 'wamid.codigo')
     ON CONFLICT(usuario_id) DO UPDATE SET telefono = excluded.telefono, canal = excluded.canal`,
  )
    .bind(u.id, VE)
    .run();
  for (const p of [...PLANTILLAS_SEGUIDAS, ...PLANTILLAS_AVISOS])
    await guardarEstadoPlantilla(m.DB, p.nombre, p.idioma, {
      estado: 'APPROVED',
      categoria: 'UTILITY',
      motivo: null,
      fuente: 'meta',
    });
  await m.DB.prepare(
    "INSERT INTO dispositivos (token, usuario_id, plataforma, activo) VALUES (?, ?, 'android', 1)",
  )
    .bind(EXPO, u.id)
    .run();
  const nav = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, [
    'deriveBits',
  ])) as CryptoKeyPair;
  await m.DB.prepare(
    "INSERT INTO suscripciones_web (endpoint, usuario_id, app, p256dh, auth) VALUES (?, ?, 'repartidor', ?, ?)",
  )
    .bind(
      WEB,
      u.id,
      b64url(new Uint8Array((await crypto.subtle.exportKey('raw', nav.publicKey)) as ArrayBuffer)),
      b64url(crypto.getRandomValues(new Uint8Array(16))),
    )
    .run();
  await m.DB.prepare(
    "INSERT INTO postulaciones_gerente (id, nombre, documento, celular, correo, pais, zona) VALUES ('cand-1', 'Persona Ejemplo', 'X', ?, '', 'VE', 'Caracas')",
  )
    .bind(VE)
    .run();
  autorizarTodoEnPruebasAutomaticas(false);
  salieron = [];
  return { m, u };
}
type Escena = Awaited<ReturnType<typeof preparar>>;

/** El entorno de una petición servida por ese dominio, con una base que cuenta las lecturas de la lista. */
function entorno(e: Escena, host: string | null, mas: Record<string, unknown> = {}) {
  let lecturas = 0;
  const DB = new Proxy(e.m.DB, {
    get(t, k) {
      const v = Reflect.get(t, k) as unknown;
      if (k !== 'prepare' || typeof v !== 'function')
        return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(t) : v;
      return (sql: string) => {
        const s = t.prepare(sql);
        return new Proxy(s, {
          get(st, kk) {
            const f = Reflect.get(st, kk) as unknown;
            if (kk === 'bind')
              return (...a: unknown[]) => {
                if (a.includes(CLAVE_AUTORIZADOS_PRUEBAS)) lecturas++;
                return st.bind(...a);
              };
            return typeof f === 'function' ? (f as (...a: unknown[]) => unknown).bind(st) : f;
          },
        });
      };
    },
  });
  const env = { DB, ...TWILIO, ...META, ...mas } as unknown as Env;
  if (host) marcarSitioDePruebas(host, env);
  return { env, lecturas: () => lecturas };
}

type Canal = {
  tipo: TipoDestino;
  destino: string;
  mas?: Record<string, unknown>;
  enviar: (env: Env, e: Escena) => Promise<unknown>;
};
const SMS = (telefono: string, tipo = 'flex_invitacion') => ({
  pedidoId: null,
  tipo,
  telefono,
  texto: 'Divoox: aviso de ejemplo',
});
const aviso = { titulo: 'Hola', cuerpo: 'Aviso de ejemplo', datos: {} };
const VAPID = await (async () => {
  const par = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, [
    'sign',
    'verify',
  ])) as CryptoKeyPair;
  const jwk = (await crypto.subtle.exportKey('jwk', par.privateKey)) as JsonWebKey;
  return {
    VAPID_PUBLIC_KEY: b64url(
      new Uint8Array((await crypto.subtle.exportKey('raw', par.publicKey)) as ArrayBuffer),
    ),
    VAPID_PRIVATE_KEY: String(jwk.d),
  };
})();
const numero = (destino: string, enviar: Canal['enviar'], mas = {}): Canal => ({
  tipo: 'numero',
  destino,
  enviar,
  mas,
});

const CANALES: Record<string, Canal> = {
  'Expo · notificar': {
    tipo: 'expo',
    destino: EXPO,
    enviar: (env, e) => notificar(env, e.m.DB, e.u.id, () => aviso),
  },
  'Expo · marketing y avisos generales': {
    tipo: 'expo',
    destino: EXPO,
    enviar: (env) => enviarALosTelefonos(env, [{ to: EXPO, title: 'Hola', body: 'Ejemplo' }]),
  },
  'Expo · despertar': {
    tipo: 'expo',
    destino: EXPO,
    enviar: (env) => despertarTelefonos(env, [EXPO], { tipo: 'despertar' }, 60),
  },
  'Navegador (Web Push)': {
    tipo: 'web',
    destino: WEB,
    mas: { ...VAPID },
    enviar: async (env, e) => {
      await e.m.DB.prepare('UPDATE dispositivos SET activo = 0').run();
      return notificar(env, e.m.DB, e.u.id, () => aviso);
    },
  },
  'SMS · Twilio': numero(US, (env, e) => enviarSms(env, e.m.DB, { usuarioId: e.u.id, ...SMS(US) })),
  'SMS · LabsMobile': numero(
    US,
    (env, e) => enviarSms(env, e.m.DB, { usuarioId: e.u.id, ...SMS(US) }),
    {
      LABSMOBILE_USUARIO: 'u',
      LABSMOBILE_TOKEN: 't',
      SMS_PROVEEDORES_POR_PAIS: 'US:labsmobile',
    },
  ),
  'SMS · Venezuela': numero(
    VE,
    (env, e) => enviarSms(env, e.m.DB, { usuarioId: e.u.id, ...SMS(VE) }),
    {
      SMSMASIVO_API_KEY: 'x'.repeat(26),
      SMSMASIVO_ENCENDIDO: 'si',
    },
  ),
  'Voz · Twilio': numero(US, (env) => llamarConVoz(env, US, 'Tu paquete ya llega', 'es')),
  'WhatsApp · código por Meta': numero(US, (env, e) =>
    enviarCodigoWhatsapp(env, e.m.DB, {
      usuarioId: e.u.id,
      para: US,
      codigo: '000000',
      idioma: 'es',
    }),
  ),
  'WhatsApp · código por Twilio («whatsapp:»)': numero(
    US,
    (env, e) =>
      enviarCodigoWhatsapp(env, e.m.DB, {
        usuarioId: e.u.id,
        para: US,
        codigo: '000000',
        idioma: 'es',
      }),
    {
      WHATSAPP_PROVEEDOR: 'twilio',
      TWILIO_WHATSAPP_FROM: '+13055550000',
      TWILIO_WHATSAPP_PLANTILLA_ES: 'HX1',
      TWILIO_WHATSAPP_PLANTILLA_EN: 'HX2',
    },
  ),
  'WhatsApp · mensaje de sesión': numero(US, (env) => enviarTextoWhatsapp(env, US, 'Hola')),
  'WhatsApp · «te falta»': numero(VE, (env, e) =>
    enviarFaltaFijaAuto(
      env,
      e.m.DB,
      { id: e.u.id, nombre: 'Persona Ejemplo', idioma: 'es', pais: 'VE', rol: 'repartidor' },
      { clave: 'fotos', texto: 'la foto de tu moto' } as never,
    ),
  ),
  'WhatsApp · cuenta activada': numero(VE, (env, e) =>
    avisarActivadoPorWhatsapp(env, e.m.DB, e.u.id, ['moto']),
  ),
  'WhatsApp · avisos': numero(VE, (env, e) =>
    avisarPorWhatsapp(env, e.m.DB, {
      usuarioId: e.u.id,
      aviso: AVISO.pedidoAceptado,
      evento: 'pedido:ejemplo',
      zonaId: CCS.id,
      valores: () => ['Ana', 'Pizzería Ejemplo', '20'],
    }),
  ),
  'WhatsApp · recibo del viaje': numero(VE, (env, e) =>
    mandarReciboPorMeta(env, e.m.DB, {
      canal: {
        para: VE,
        nombre: 'Persona Ejemplo',
        idioma: 'es',
        plantilla: plantillaAviso(AVISO.reciboViaje, 'es'),
        tope: 10,
      },
      usuarioId: e.u.id,
      operacionId: 'op-ejemplo',
      valores: ['Persona', '27 dic', '2,00 $'],
      pdf: { enlace: 'https://divoox.com/recibo.pdf', nombre: 'recibo.pdf' },
      codigo: 'codigo-de-ejemplo',
    }),
  ),
  'WhatsApp · confirma tu celular': numero(VE, async (env, e) => {
    await e.m.DB.prepare('UPDATE usuarios SET telefono_verificado_en = NULL WHERE id = ?')
      .bind(e.u.id)
      .run();
    return mandarEnlaceVerificar(env, e.m.DB, e.u.id, { origen: 'manual' });
  }),
  'WhatsApp · candidato a Gerente': numero(VE, (env, e) =>
    escribirCandidato(env, e.m.DB, 'cand-1', 'whatsapp', 'Hola', { id: e.u.id, nombre: 'Equipo' }),
  ),
  'WhatsApp · bienvenida del Gerente de Zona': numero(VE, (env, e) =>
    bienvenidaAgente(env, e.m.DB, {
      nombre: 'Persona Ejemplo',
      telefono: VE,
      idioma: 'es',
      ciudad: 'Caracas',
      usuarioId: e.u.id,
    }),
  ),
  'WhatsApp · bienvenida del Gerente de Operaciones': numero(VE, (env, e) =>
    bienvenidaOperador(env, e.m.DB, {
      operadorId: 'o1',
      nombre: 'Persona Ejemplo',
      telefono: VE,
      idioma: 'es',
      gerente: 'Gerente Ejemplo',
      ciudad: 'Caracas',
      anotarA: e.u.id,
    }),
  ),
};

const guardarLista = (e: Escena, valor: string) =>
  e.m.DB.prepare('INSERT INTO config (clave, valor) VALUES (?, ?)')
    .bind(CLAVE_AUTORIZADOS_PRUEBAS, valor)
    .run();

/** Deja la persona como recién preparada: sin envíos anotados ni lista de autorizados. */
async function limpiar(e: Escena) {
  await e.m.DB.batch([
    e.m.DB.prepare('DELETE FROM rezagados_mensajes'),
    e.m.DB.prepare('DELETE FROM sms_enviados'),
    e.m.DB.prepare('DELETE FROM config WHERE clave = ?').bind(CLAVE_AUTORIZADOS_PRUEBAS),
    e.m.DB.prepare('UPDATE dispositivos SET activo = 1'),
    e.m.DB.prepare(
      "UPDATE usuarios SET telefono_verificado_en = datetime('now', '-1 hour') WHERE id = ?",
    ).bind(e.u.id),
  ]);
}

describe.each(Object.entries(CANALES))('C-PRUEBAS-SOLO-AUTORIZADOS · %s', (_nombre, canal) => {
  // Una sola base por canal (armarla tarda); antes de cada caso se borra lo que dejó el anterior.
  let e: Escena;
  beforeAll(async () => {
    e = await preparar();
  });
  beforeEach(() => limpiar(e));

  it.each([
    ['producción', 'divoox.com'],
    ['un dominio desconocido', 'otro.example'],
    ['sin la marca', null],
  ])('en %s sale igual que antes y la lista ni se lee', async (_q, host) => {
    // Ni una variable sembrada a mano enciende el filtro donde el dominio dice que no es pruebas.
    const { env, lecturas } = entorno(e, host, {
      ...canal.mas,
      ...(host ? { SITIO_DE_PRUEBAS: 'si' } : {}),
    });
    await canal.enviar(env, e);
    expect(salieron).toHaveLength(1);
    expect(lecturas()).toBe(0);
  });

  it.each([
    ['el sitio de pruebas', PRUEBAS],
    ['una vista previa de rama', VISTA_PREVIA],
  ])('en %s, con la lista vacía, no sale nada', async (_q, host) => {
    await canal.enviar(entorno(e, host, canal.mas).env, e);
    expect(salieron).toEqual([]);
  });

  it('en pruebas, con la lista ilegible, no sale nada', async () => {
    await guardarLista(e, '["*"]');
    await canal.enviar(entorno(e, PRUEBAS, canal.mas).env, e);
    expect(salieron).toEqual([]);
  });

  it('en pruebas sale solo al destino autorizado, no porque haya otro en la lista', async () => {
    const { env } = entorno(e, PRUEBAS, canal.mas);
    const otro = canal.tipo === 'numero' ? OTRO : `${canal.destino}x`;
    await cambiarAutorizado(env, { accion: 'autorizar', tipo: canal.tipo, destino: otro });
    await cambiarAutorizado(env, { accion: 'autorizar', tipo: canal.tipo, destino: canal.destino });
    await canal.enviar(env, e);
    expect(salieron).toHaveLength(1);
  });

  it('en pruebas, con otro destino autorizado, el suyo no sale', async () => {
    const { env } = entorno(e, PRUEBAS, canal.mas);
    const otro = canal.tipo === 'numero' ? OTRO : `${canal.destino}x`;
    await cambiarAutorizado(env, { accion: 'autorizar', tipo: canal.tipo, destino: otro });
    await canal.enviar(env, e);
    expect(salieron).toEqual([]);
  });
});

describe('C-PRUEBAS-SOLO-AUTORIZADOS · la llamada con número oculto', () => {
  it('en pruebas no se arma si falta cualquiera de las dos puntas', async () => {
    const e = await preparar();
    const { env } = entorno(e, PRUEBAS);
    await expect(llamarConNumeroOculto(env, US, OTRO)).rejects.toThrow(OMITIDO_EN_PRUEBAS);
    await cambiarAutorizado(env, { accion: 'autorizar', tipo: 'numero', destino: US });
    await expect(llamarConNumeroOculto(env, US, OTRO)).rejects.toThrow(OMITIDO_EN_PRUEBAS);
    await expect(llamarConNumeroOculto(env, OTRO, US)).rejects.toThrow(OMITIDO_EN_PRUEBAS);
    expect(salieron).toEqual([]);
    await cambiarAutorizado(env, { accion: 'autorizar', tipo: 'numero', destino: OTRO });
    await llamarConNumeroOculto(env, US, OTRO);
    expect(salieron).toEqual(['api.twilio.com']);
  });

  it('en producción sale sin leer la lista', async () => {
    const e = await preparar();
    const { env, lecturas } = entorno(e, 'divoox.com');
    await llamarConNumeroOculto(env, US, OTRO);
    expect(salieron).toEqual(['api.twilio.com']);
    expect(lecturas()).toBe(0);
  });

  it('el puente no marca la segunda pierna a quien no está autorizado; en producción, sí', async () => {
    for (const [host, estado] of [
      [PRUEBAS, 404],
      ['divoox.com', 200],
    ] as const) {
      const m = mundo(TWILIO, { host });
      const pase = await paseDePuente(TWILIO as unknown as Env, US);
      const r = await m.llamar('GET', `/datos/twilio/puente?t=${pase}`);
      expect(r.estado, host).toBe(estado);
    }
  });
});

describe('C-PRUEBAS-SOLO-AUTORIZADOS · lo omitido no deja rastro de fallo', () => {
  it('Expo: el teléfono sigue activo, no cuenta como fallo y el autorizado del mismo lote sí recibe', async () => {
    const e = await preparar();
    await e.m.DB.prepare(
      "INSERT INTO dispositivos (token, usuario_id, plataforma, activo) VALUES ('ExponentPushToken[autorizado]', ?, 'android', 1)",
    )
      .bind(e.u.id)
      .run();
    const { env } = entorno(e, PRUEBAS);
    const antes = ultimoErrorAviso;
    const nadie = await notificar(env, e.m.DB, e.u.id, () => aviso);
    expect(nadie).toMatchObject({ enviados: 0, telefonos: 0, tickets: [] });
    await cambiarAutorizado(env, {
      accion: 'autorizar',
      tipo: 'expo',
      destino: 'ExponentPushToken[autorizado]',
    });
    const r = await notificar(env, e.m.DB, e.u.id, () => aviso);
    // El boleto queda con SU teléfono, aunque el omitido vaya antes en el lote.
    expect(r).toMatchObject({ enviados: 1, telefonos: 1 });
    expect(r.tickets).toMatchObject([{ token: 'ExponentPushToken[autorizado]', id: 't0' }]);
    const lote = await enviarALosTelefonos(env, [{ to: EXPO, title: 'a', body: 'b' }]);
    expect(lote).toMatchObject({ ok: 0, fallos: 0, noRegistrados: [], omitidos: [EXPO] });
    expect(lote.rechazados).toBeUndefined();
    const activos = await e.m.DB.prepare(
      'SELECT COUNT(*) AS n FROM dispositivos WHERE activo = 1',
    ).first<{ n: number }>();
    expect(activos?.n).toBe(2);
    expect(ultimoErrorAviso).toBe(antes);
  });

  it('navegador: la suscripción no se borra y la salud no cambia', async () => {
    const e = await preparar();
    const antes = JSON.stringify(saludAvisosWeb({ ...VAPID } as never));
    const { env } = entorno(e, PRUEBAS, VAPID);
    for (let i = 0; i < 4; i++) await notificar(env, e.m.DB, e.u.id, () => aviso);
    const n = await e.m.DB.prepare('SELECT COUNT(*) AS n FROM suscripciones_web').first<{
      n: number;
    }>();
    expect(n?.n).toBe(1);
    expect(JSON.stringify(saludAvisosWeb({ ...VAPID } as never))).toBe(antes);
  });

  it('SMS y código: fila «omitido en pruebas» sin destino ni proveedor, sin gasto, tope ni error', async () => {
    const e = await preparar();
    const { env } = entorno(e, PRUEBAS);
    const antes = [ultimoErrorSms, ultimoErrorWhatsapp];
    await enviarSms(env, e.m.DB, { usuarioId: e.u.id, ...SMS(US, 'equipo_panico') });
    await enviarCodigoWhatsapp(env, e.m.DB, {
      usuarioId: e.u.id,
      para: US,
      codigo: '000000',
      idioma: 'es',
    });
    const { results } = await e.m.DB.prepare(
      'SELECT tipo, estado, proveedor, prefijo_destino, entrega_error, texto FROM sms_enviados ORDER BY tipo',
    ).all<Record<string, string | null>>();
    expect(results).toMatchObject([
      {
        tipo: 'omitido:codigo_telefono',
        estado: 'omitido',
        proveedor: null,
        prefijo_destino: null,
      },
      { tipo: 'omitido:equipo_panico', estado: 'omitido', proveedor: null, prefijo_destino: null },
    ]);
    for (const f of results) {
      expect(f.entrega_error).toContain(OMITIDO_EN_PRUEBAS);
      expect(JSON.stringify(f)).not.toContain('3055550142');
    }
    expect([ultimoErrorSms, ultimoErrorWhatsapp]).toEqual(antes);
  });

  it('SMS de pánico a Venezuela omitido: no pasa al respaldo de Twilio', async () => {
    const e = await preparar();
    const { env } = entorno(e, PRUEBAS, {
      SMSMASIVO_API_KEY: 'x'.repeat(26),
      SMSMASIVO_ENCENDIDO: 'si',
    });
    expect(await enviarSms(env, e.m.DB, { usuarioId: e.u.id, ...SMS(VE, 'equipo_panico') })).toBe(
      false,
    );
    expect(salieron).toEqual([]);
  });

  it('WhatsApp: queda «omitido», no gasta el tope y no se repite sin fin', async () => {
    const e = await preparar();
    const { env } = entorno(e, PRUEBAS);
    const pedir = () => CANALES['WhatsApp · «te falta»']!.enviar(env, e);
    expect(await pedir()).toMatchObject({
      resultado: { estado: 'omitido', detalle: OMITIDO_EN_PRUEBAS },
    });
    expect(await pedir()).toMatchObject({ evaluacion: { motivo: 'ya_hoy' }, resultado: null });
    expect(await CANALES['WhatsApp · avisos']!.enviar(env, e)).toBe('omitido');
    expect(await CANALES['WhatsApp · avisos']!.enviar(env, e)).toBe('repetido');
    const { results } = await e.m.DB.prepare(
      "SELECT canal, estado, detalle FROM rezagados_mensajes WHERE usuario_id = ? AND canal IN ('whatsapp', 'whatsapp_aviso') ORDER BY canal",
    )
      .bind(e.u.id)
      .all<{ canal: string; estado: string; detalle: string }>();
    expect(results.map((r) => [r.canal, r.estado])).toEqual([
      ['whatsapp', 'omitido'],
      ['whatsapp_aviso', 'sin_destino'],
    ]);
    for (const r of results) expect(r.detalle).toContain(OMITIDO_EN_PRUEBAS);
    const errores = await e.m.DB.prepare('SELECT COUNT(*) AS n FROM errores_servidor').first<{
      n: number;
    }>();
    expect(errores?.n).toBe(0);
  });

  it('emergencia: el SMS al equipo sin autorizar no cuenta como fallo, así el reloj no lo repite', async () => {
    const e = await preparar();
    await e.m.DB.prepare(
      "INSERT INTO usuarios (id, correo, nombre, telefono, rol, clave_hash) VALUES ('eq-1', 'equipo@ejemplo.com', 'Equipo', ?, 'admin', 'x')",
    )
      .bind(US)
      .run();
    const correr = correrConMarca(e.m.DB, { id: 'caso-1', actorId: e.u.id });
    const { env } = entorno(e, PRUEBAS, { ADMIN_CORREOS: 'equipo@ejemplo.com' });
    const n = await correr('equipo_sms', () =>
      smsEquipo(env, 'sistema', 'Divoox EMERGENCIA de ejemplo', 'equipo_panico'),
    );
    expect(n).toBeNull();
    expect(salieron).toEqual([]);
    const marca = await e.m.DB.prepare(
      "SELECT COUNT(*) AS n FROM flex_avisos WHERE tipo = 'panico_salio'",
    ).first<{ n: number }>();
    expect(marca?.n).toBe(1);
    // La misma persona del equipo sí lo recibe en producción, sin leer la lista.
    const real = entorno(e, 'divoox.com', { ADMIN_CORREOS: 'equipo@ejemplo.com' });
    expect(
      await smsEquipo(real.env, 'sistema', 'Divoox EMERGENCIA de ejemplo', 'equipo_panico'),
    ).toBe(1);
    expect(real.lecturas()).toBe(0);
  });
});

describe('C-PRUEBAS-SOLO-AUTORIZADOS · la alerta a quien atiende los pánicos de la ciudad', () => {
  const SIN_CORREO = '';
  const armar = async () => {
    const e = await preparar();
    await e.m.DB.batch([
      e.m.DB.prepare(
        "INSERT INTO agentes (id, nombre, correo, telefono, zona_id) VALUES ('ag-1', 'Gerente Ejemplo', ?, ?, ?)",
      ).bind(SIN_CORREO, VE, CCS.id),
      e.m.DB.prepare(
        "INSERT INTO panico_alertas_zona (sujeto_tipo, sujeto_id, activo) VALUES ('gerente', 'ag-1', 1)",
      ),
      e.m.DB.prepare(
        "INSERT INTO permisos_gerente (sujeto_tipo, sujeto_id, permiso, activo, cambiado_por) VALUES ('gerente', 'ag-1', 'panico.zona', 1, 'x')",
      ),
    ]);
    return e;
  };
  const alertar = (env: Env, e: Escena) =>
    avisarAlertasZona(env, e.m.DB, {
      emergenciaId: 'caso-2',
      zonaId: CCS.id,
      actorId: e.u.id,
      nombre: 'Persona Ejemplo',
      rol: 'pasajero',
    });

  it('en pruebas no suena, queda «omitido en pruebas» en el caso y no se reintenta', async () => {
    const e = await armar();
    expect(await alertar(entorno(e, PRUEBAS).env, e)).toBeNull();
    expect(salieron).toEqual([]);
    const { results } = await e.m.DB.prepare(
      "SELECT canal, estado, motivo FROM panico_avisos WHERE canal IN ('sms', 'whatsapp') ORDER BY canal",
    ).all();
    expect(results).toEqual([
      { canal: 'sms', estado: 'omitido', motivo: OMITIDO_EN_PRUEBAS },
      { canal: 'whatsapp', estado: 'omitido', motivo: OMITIDO_EN_PRUEBAS },
    ]);
  });

  it('en producción sale por los dos canales sin leer la lista; en pruebas, si está autorizado', async () => {
    const e = await armar();
    const real = entorno(e, 'divoox.com');
    expect(await alertar(real.env, e)).toBe(2);
    expect(real.lecturas()).toBe(0);
    expect([...salieron].sort()).toEqual(['api.twilio.com', 'graph.facebook.com']);
    const { env } = entorno(e, PRUEBAS);
    await cambiarAutorizado(env, { accion: 'autorizar', tipo: 'numero', destino: VE });
    expect(await alertar(env, e)).toBe(2);
    expect(salieron).toHaveLength(4);
  });
});

describe('C-PRUEBAS-SOLO-AUTORIZADOS · la lista', () => {
  const RUTA = '/datos/interno/diagnostico/avisos-autorizados';
  const SECRETO = 'secreto-del-reloj-de-prueba';
  const pedir = (host: string, cuerpo: unknown, secreto = SECRETO) => {
    const m = mundo({ RELOJ_SECRETO: SECRETO, ...META }, { host });
    return {
      m,
      r: () => m.llamar('POST', RUTA, cuerpo, undefined, { 'x-reloj-secreto': secreto }),
    };
  };
  const alta = { accion: 'autorizar', tipo: 'numero', destino: US };

  it('la ruta solo existe en pruebas y con la llave: 404 en producción, en local y sin ella', async () => {
    expect((await pedir('divoox.com', alta).r()).estado).toBe(404);
    expect((await pedir('localhost', alta).r()).estado).toBe(404);
    expect((await pedir('otro.example', alta).r()).estado).toBe(404);
    expect((await pedir(PRUEBAS, alta, 'otra').r()).estado).toBe(404);
  });

  it('guarda huellas, nunca el destino; no acepta comodines ni cuentas; se retira y se vacía', async () => {
    const { m, r } = pedir(PRUEBAS, alta);
    expect((await r()).datos).toEqual({ ok: true, destinos: 1 });
    const f = await m.DB.prepare('SELECT valor FROM config WHERE clave = ?')
      .bind(CLAVE_AUTORIZADOS_PRUEBAS)
      .first<{ valor: string }>();
    expect(JSON.parse(f!.valor)).toEqual([expect.stringMatching(/^[0-9a-f]{64}$/)]);
    const con = (cuerpo: unknown) =>
      m.llamar('POST', RUTA, cuerpo, undefined, { 'x-reloj-secreto': SECRETO });
    for (const malo of [
      { ...alta, destino: '*' },
      { ...alta, destino: '+1' },
      { ...alta, tipo: 'cuenta', destino: 'u1' },
      { ...alta, tipo: 'correo', destino: 'a@ejemplo.com' },
      { ...alta, tipo: 'expo', destino: 'ExponentPushToken[*]' },
      { ...alta, tipo: 'web', destino: 'http://ejemplo.com/x' },
      { accion: 'todos' },
    ])
      expect((await con(malo)).estado, JSON.stringify(malo)).toBe(400);
    expect((await con({ accion: 'autorizar', tipo: 'expo', destino: EXPO })).datos.destinos).toBe(
      2,
    );
    expect((await con({ ...alta, accion: 'retirar' })).datos.destinos).toBe(1);
    // Una lista que no se entiende no se pisa a ciegas: hay que vaciarla.
    await m.DB.prepare("UPDATE config SET valor = 'roto' WHERE clave = ?")
      .bind(CLAVE_AUTORIZADOS_PRUEBAS)
      .run();
    expect((await con(alta)).estado).toBe(409);
    expect((await con({ accion: 'vaciar' })).datos).toEqual({ ok: true, destinos: 0 });
  });

  it('la salud de pruebas dice que filtra, cuántos y que el correo todavía no; producción no dice nada', async () => {
    const { m, r } = pedir(PRUEBAS, alta);
    await r();
    const salud = await m.llamar('GET', '/datos/salud');
    expect(salud.datos.avisosPruebas).toEqual({
      filtra: true,
      destinos: 1,
      lista: 'ok',
      canales: ['aviso al celular', 'aviso del navegador', 'sms', 'whatsapp', 'voz'],
      sinFiltro: ['correo'],
    });
    expect(JSON.stringify(salud.datos)).not.toContain('3055550142');
    const real = await mundo({}, { host: 'divoox.com' }).llamar('GET', '/datos/salud');
    expect(real.datos).not.toHaveProperty('avisosPruebas');
  });

  it('con bases por estado, la lista es la de la central', async () => {
    const central = await preparar();
    const estado = await preparar();
    const { env } = entorno(estado, PRUEBAS, { DB_CENTRAL: central.m.DB });
    await cambiarAutorizado(env, { accion: 'autorizar', tipo: 'numero', destino: US });
    expect((await estadoFiltroPruebas({ ...env, DB: central.m.DB }))?.destinos).toBe(1);
    const enLaDelEstado = await estado.m.DB.prepare(
      'SELECT COUNT(*) AS n FROM config WHERE clave = ?',
    )
      .bind(CLAVE_AUTORIZADOS_PRUEBAS)
      .first<{ n: number }>();
    expect(enLaDelEstado?.n).toBe(0);
    expect(await llamarConVoz(env, US, 'Hola', 'es')).toBe(true);
  });

  it('si la base falla al leer la lista, no sale nada', async () => {
    const env = {
      ...TWILIO,
      SITIO_DE_PRUEBAS: 'si',
      DB: {
        prepare() {
          throw new Error('caída');
        },
      },
    } as unknown as Env;
    expect(await llamarConVoz(env, US, 'Hola', 'es')).toBe(false);
    expect(await llamarConVoz({ ...env, DB: undefined } as unknown as Env, US, 'Hola', 'es')).toBe(
      false,
    );
    expect(salieron).toEqual([]);
  });
});
