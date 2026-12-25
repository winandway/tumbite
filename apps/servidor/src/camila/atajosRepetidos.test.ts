import { VERSION_PERMISO_IA_CHAT } from '@tumbite/compartido';
import { createHmac } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mundo } from '../pruebas/ayuda';
import {
  atajoRepetido,
  buscaAppDeConductor,
  codigoRechazado,
  guiaDePedir,
  quiereCancelarBusqueda,
  respuestaCancelarBusqueda,
  respuestaCodigoRechazado,
} from './atajosRepetidos';
import { noLeLlegaElCodigo } from './codigoNoLlega';
import { esCasoDeDinero } from './dinero';
import { respuestaFrecuente } from './frecuentes';

/**
 * C-CAMILA-ATAJOS-REPETIDOS (25 dic 2026) — todos los países. Los problemas que la bandeja de
 * problemas repetidos encontró en las conversaciones reales y que Camila no reconocía. Todos los
 * textos de aquí son inventados.
 */
describe('C-CAMILA-ATAJOS-REPETIDOS', () => {
  it('reconoce que la app no acepta el código, y no lo confunde con que no llega', () => {
    for (const t of [
      'La app no me acepta el código de verificación',
      'me dice que el codigo no coincide',
      'pongo el código y me sale incorrecto',
      'el código que me llegó dice que ya venció',
      'The app says the code is wrong',
      'my verification code is not working',
    ]) {
      expect(codigoRechazado(t), t).toBe(true);
      expect(noLeLlegaElCodigo(t), t).toBe(false);
    }
    for (const t of [
      'no me llega el código',
      'el conductor no acepta mi código de descuento',
      'mi cupón no funciona',
      'hola, buenas tardes',
    ])
      expect(codigoRechazado(t), t).toBe(false);
  });

  it('explica que solo sirve el último código, con los botones reales y la guía', () => {
    const es = respuestaCodigoRechazado('es');
    expect(es).toContain('último código');
    expect(es).toContain('«Mandar otro código»');
    expect(es).toContain('«Verificar por WhatsApp»');
    expect(es).toContain('/docs/');
    const en = respuestaCodigoRechazado('en');
    expect(en).toContain('“Send another code');
    expect(en).toContain('/docs/');
    expect(`${es} ${en}`).not.toMatch(
      /asistente virtual|inteligencia artificial|\bbot\b|virtual assistant/i,
    );
  });

  it('quien busca la app para recibir pedidos o carreras va a Driver', () => {
    for (const t of [
      'No encuentro la app para recibir pedidos',
      'cuál es la aplicación para recibir carreras',
      'cuál es la app de los conductores',
      'which is the app to receive trips',
    ])
      expect(buscaAppDeConductor(t), t).toBe(true);
    for (const t of [
      'no me llegó mi pedido de comida',
      'quiero pedir una moto',
      'dónde descargo la app',
    ])
      expect(buscaAppDeConductor(t), t).toBe(false);
    expect(respuestaFrecuente('trabajar', 'es')).toContain('Divoox Driver');
  });

  it('cancelar una búsqueda se contesta con su guía, salvo que hable de dinero', () => {
    for (const t of [
      'Quiero cancelar la búsqueda del servicio',
      'cómo cancelo el viaje que pedí',
      'como se cancela una carrera',
      'how do I cancel my ride',
    ])
      expect(quiereCancelarBusqueda(t), t).toBe(true);
    for (const t of [
      'el conductor me canceló y me cobraron',
      'quiero cancelar mi cuenta',
      'cancelar mi suscripción',
      'me cancelaron el viaje',
    ])
      expect(quiereCancelarBusqueda(t), t).toBe(false);
    expect(esCasoDeDinero('Quiero cancelar la búsqueda del servicio')).toBe(false);
    expect(quiereCancelarBusqueda('Quiero cancelar el viaje y que me devuelvan lo que pagué')).toBe(
      false,
    );
    const es = respuestaCancelarBusqueda('es');
    expect(es).toContain('/docs/');
    expect(es).toContain('cancel-a-ride');
    expect(es).toContain('cancelar es gratis');
    expect(es).toContain('«Sí, cancelar el viaje»');
    expect(es).toContain('«Emergencia»');
    const enCancelar = respuestaCancelarBusqueda('en');
    expect(enCancelar).toContain('“Cancel ride”');
    expect(enCancelar).toContain('“Emergency.”');
    expect(respuestaCancelarBusqueda('en')).toContain('cancel-a-ride');
  });

  it('quien pregunta por taxi o carro recibe la guía de carro, no la de moto', () => {
    expect(guiaDePedir('no sé cómo pedir un taxi en la app')).toBe('ordering/ride-car');
    expect(guiaDePedir('como pido un carro')).toBe('ordering/ride-car');
    expect(guiaDePedir('cómo pido una moto')).toBe('ordering/ride-moto');
    expect(guiaDePedir('no sé cómo pedir')).toBe('ordering/ride-moto');
    expect(respuestaFrecuente('pedir_viaje', 'es', null, 'cómo pido un taxi')).toContain(
      'ride-car',
    );
    expect(respuestaFrecuente('pedir_viaje', 'es')).toContain('ride-moto');
  });
});

describe('C-CAMILA-ATAJOS-REPETIDOS: lo que el dueño devolvió (ningún atajo tapa otra cosa)', () => {
  it('cancelar no contesta seguridad, dinero, Plus, comida ni solicitudes', () => {
    for (const t of [
      'quiero cancelar el viaje porque el conductor va por otro lado y tengo miedo',
      'quiero cancelar el viaje, el motorizado me está acosando',
      'quiero cancelar el viaje, me robaron el celular',
      'quiero cancelar el servicio de Divoox Plus',
      'necesito cancelar el servicio de anuncios',
      'como cancelo el servicio de comida que pedi',
      'quiero cancelar mi solicitud de gerente',
      'donde veo por que cancelaron mi viaje',
      'necesito cancelar el viaje y que me regresen mi plata',
      'como cancelo la carrera, el hombre tiene una pistola',
      'quiero cancelar el viaje, el tipo me está siguiendo',
      'quiero cancelar el viaje, me quiere secuestrar',
      'i want to cancel my ride, he is drunk',
      'quiero cancelar el viaje ya estoy montado y no para',
      'como cancelo el viaje programado de mañana',
      'como cancelo la reserva del viaje',
      'quiero cancelar mi viaje fijo',
    ])
      expect(quiereCancelarBusqueda(t), t).toBe(false);
  });
  it('el código de entrega, de recarga, QR, de Gerente, de regalo, de la contraseña o del correo no es este', () => {
    for (const t of [
      'el codigo de entrega no coincide, el repartidor no me quiere dar la comida',
      'el pin code at the door doesn t work',
      'the delivery code is wrong',
      'mi codigo de recarga no sirve',
      'el codigo QR de pago movil no funciona',
      'El código de Gerente no funciona',
      'the gift code is not working',
      'el código para recuperar mi contraseña no funciona',
      'el código que me llegó al correo está vencido',
      'el código para iniciar está incorrecto',
      'the code to start is wrong',
      'el código que el señor me pide no coincide',
      'el código de recogida no coincide',
      'el codigo del cajero vencio',
      'el código del restaurante es incorrecto',
      'my zip code is invalid',
      'el codigo de instagram no me funciona',
      'no acepta el codigo para borrar mi cuenta',
      'Me llegó un código y yo no lo pedí, creo que alguien quiere entrar, no me deja tranquila',
    ])
      expect(codigoRechazado(t), t).toBe(false);
  });
  it('un fallo, una comisión o la app de un comercio no son «la app de conductor»', () => {
    for (const t of [
      'la app no me deja aceptar pedidos',
      'the app crashes when I accept rides',
      'cual es el numero de los conductores',
      'cual es la comisión para los repartidores',
      'which is the fee for drivers',
      'mi app de comercio no me deja aceptar pedidos',
      'tengo un restaurante, cual es la app para recibir pedidos',
      'cual es la app para recibir pedidos de mi farmacia',
    ])
      expect(buscaAppDeConductor(t), t).toBe(false);
  });
  it('sin carro para pedir comida no es la guía de carro', () => {
    expect(guiaDePedir('como pido comida, no tengo carro')).toBe('ordering/ride-moto');
  });
  it('al conductor no se le explica cómo cancelar como pasajero', () => {
    expect(atajoRepetido('quiero cancelar el viaje', true)).toBeNull();
    expect(atajoRepetido('quiero cancelar el viaje', false)).toBe('cancelar');
  });
});

const SECRETO = 'secreto-de-la-app-de-prueba';
const NUMERO = '584125550142';
afterEach(() => vi.unstubAllGlobals());

/** Una persona inventada escribe por WhatsApp (Meta simulado, sin proveedor de IA). */
async function porWhatsapp(rol: 'cliente' | 'repartidor', texto: string) {
  const salidas: string[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (String(url).includes('graph.facebook.com') && init?.method === 'POST') {
      salidas.push(JSON.parse(String(init.body)).text?.body ?? '');
      return new Response(JSON.stringify({ messages: [{ id: `wamid.sale${salidas.length}` }] }));
    }
    return new Response('{}');
  });
  const m = mundo({
    META_WHATSAPP_TOKEN: 'token-meta-de-prueba',
    META_WHATSAPP_PHONE_ID: '1000000000000001',
    META_APP_SECRET: SECRETO,
    DEEPSEEK_API_KEY: undefined,
    WHATSAPP_HUELLA_SECRETO: 'huella-de-prueba-'.repeat(3),
  });
  const u = await m.cuenta(rol, 'Persona Inventada');
  await m.DB.prepare(
    "UPDATE usuarios SET idioma = 'es', telefono = ?, telefono_canonico = ? WHERE id = ?",
  )
    .bind(`+${NUMERO}`, NUMERO, u.id)
    .run();
  await m.DB.prepare(
    "UPDATE camila_personas SET idioma = 'es', pais = 'VE', permiso_ia = 1, permiso_ia_version = ? WHERE usuario_id = ?",
  )
    .bind(`explicito-${VERSION_PERMISO_IA_CHAT}`, u.id)
    .run();
  const cuerpo = JSON.stringify({
    entry: [
      {
        changes: [
          {
            field: 'messages',
            value: {
              messages: [
                {
                  id: 'wamid.1',
                  from: NUMERO,
                  timestamp: '1764100000',
                  type: 'text',
                  text: { body: texto },
                },
              ],
            },
          },
        ],
      },
    ],
  });
  await m.crudo('/datos/whatsapp/aviso', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-hub-signature-256': `sha256=${createHmac('sha256', SECRETO).update(cuerpo).digest('hex')}`,
    },
    body: cuerpo,
  });
  const casos = await m.DB.prepare(
    "SELECT COUNT(*) AS n FROM camila_casos WHERE estado = 'abierto'",
  ).first<{ n: number }>();
  return { salidas, casos: Number(casos?.n) };
}

describe('C-CAMILA-ATAJOS-REPETIDOS por WhatsApp, de punta a punta', () => {
  it('el código que la app no acepta se contesta sin abrir un caso', async () => {
    const r = await porWhatsapp('cliente', 'La app no me acepta el código de verificación');
    expect(r.salidas).toHaveLength(1);
    expect(r.salidas[0]).toContain('último código');
    expect(r.casos).toBe(0);
  });
  it('quien busca la app para recibir pedidos recibe Divoox Driver', async () => {
    const r = await porWhatsapp('cliente', 'No encuentro la app para recibir pedidos');
    expect(r.salidas).toHaveLength(1);
    expect(r.salidas[0]).toContain('Divoox Driver');
  });
  it('cancelar la búsqueda: el cliente recibe su guía', async () => {
    const r = await porWhatsapp('cliente', 'Quiero cancelar la búsqueda del servicio');
    expect(r.salidas).toHaveLength(1);
    expect(r.salidas[0]).toContain('cancel-a-ride');
  });
  it('un fallo con esas palabras abre su reporte, no un atajo', async () => {
    const r = await porWhatsapp('repartidor', 'la app no me deja aceptar pedidos');
    expect(r.salidas.join(' ')).not.toContain('Para trabajar con Divoox');
    const miedo = await porWhatsapp(
      'cliente',
      'quiero cancelar el viaje porque el conductor va por otro lado y tengo miedo',
    );
    expect(miedo.salidas.join(' ')).not.toContain('cancelar es gratis');
  });
});
