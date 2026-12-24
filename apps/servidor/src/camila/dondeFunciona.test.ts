import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { conPermisoIaDelChat, mundo } from '../pruebas/ayuda';
import { instrucciones } from './cerebro';
import { CONOCIMIENTO_DOCS } from './conocimiento';
import { sinDatoModelo, dondeFunciona } from './dondeFunciona';
import { usarModeloCamila } from './modelo';

/**
 * C-CAMILA-CIUDADES-DE-LA-BASE (23 dic 2026) — todos los países. El 23 dic Camila le dijo por
 * WhatsApp a conductores de Valencia «Divoox está arrancando en El Vigía y Tucaní» y «En Valencia
 * todavía no hay servicio», con Valencia abierta. Las ciudades salen de la base (la misma pieza de la
 * web), la ciudad de la cuenta manda, y Camila nunca niega el servicio de una ciudad por su cuenta.
 */
const ciudad = (id: string, nombre: string, lat: number, lng: number) => ({
  servicio: 'moto',
  zona: { id, nombre, lat, lng, radioKm: 15, zonaHoraria: 'America/Caracas' },
  motivo: 'Abrir Moto en la ciudad',
});

const NOMBRES_VIEJOS = /El Vig[ií]a y Tucan[ií]|El Vig[ií]a and Tucan[ií]|arrancando en El/;
const NIEGA = /no hay servicio|no tiene servicio|no service|does not have service/i;

async function escenario(conIa = false) {
  const m = mundo(
    {
      YAD_TOKEN: 'tok',
      ADMIN_CORREOS: 'equipo@windoce.com',
      DEEPSEEK_API_KEY: conIa ? 'llave-de-prueba-de-gemini-1234' : undefined,
    },
    { host: 'staging.tumbite.com' },
  );
  await conPermisoIaDelChat(m.DB);
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  // Venezuela abierta para pasajeros (como en producción) y Valencia abierta con Moto.
  await m.DB.prepare('INSERT INTO config (clave, valor) VALUES (?, ?)')
    .bind(
      'pasajeros_pais:VE',
      JSON.stringify({
        servicios: ['moto'],
        solicitudMarca: '50218051',
        abiertoPor: admin.id,
        abiertoEn: '2026-11-16',
        nota: '',
      }),
    )
    .run();
  expect(
    (
      await m.llamar(
        'POST',
        '/datos/admin/viajes/ciudades',
        ciudad('VE-CAR-VALENCIA', 'Valencia', 10.1621, -68.0077),
        admin.token,
      )
    ).estado,
  ).toBe(201);
  // Una zona ACTIVA sin ningún servicio encendido: no cuenta como abierta.
  await m.DB.prepare(
    `INSERT INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
     VALUES ('VE-ZUL-VACIA', 'Ciudad Vacía', 'VE', 'USD', 'America/Caracas', 10.6, -71.6, 15, 1)`,
  ).run();
  const visitante = (texto: string, idioma: 'es' | 'en' = 'es') =>
    m.llamar('POST', '/datos/camila/mensaje', { texto }, undefined, {
      'x-camila-visita': 'visitante-de-valencia'.padEnd(40, 'v'),
      'x-idioma': idioma,
      'cf-ipcountry': 'VE',
    });
  return { m, admin, visitante };
}

afterEach(() => usarModeloCamila(null));

describe('C-CAMILA-CIUDADES-DE-LA-BASE: Camila dice dónde funciona Divoox desde la base', () => {
  it('sin IA, «¿dónde funcionan?» nombra las ciudades abiertas de la base, sin la lista vieja y sin negar', async () => {
    const e = await escenario();
    for (const [pregunta, idioma] of [
      ['¿dónde funcionan?', 'es'],
      ['¿en qué ciudades están?', 'es'],
      ['where do you operate?', 'en'],
    ] as const) {
      const r = (await e.visitante(pregunta, idioma)).datos.respuesta as string;
      expect(r, pregunta).toMatch(/Valencia/);
      expect(r, pregunta).not.toMatch(/Ciudad Vacía/);
      expect(r, pregunta).not.toMatch(NOMBRES_VIEJOS);
      expect(r, pregunta).not.toMatch(NIEGA);
    }
  });

  it('el modelo recibe las ciudades de la base y la regla de no negar el servicio', async () => {
    const e = await escenario(true);
    const llamadas: { sistema: string }[] = [];
    usarModeloCamila(async (_env, p) => {
      llamadas.push(p);
      return { partes: [{ text: 'Sí, en Valencia ya puedes pedir Moto.' }], entrada: 1, salida: 1 };
    });
    await e.visitante('hola, ¿hay servicio en Valencia?');
    const sistema = llamadas[0]?.sistema ?? '';
    expect(sistema).toMatch(/Dónde funciona hoy \(leído ahora de la base/);
    expect(sistema).toMatch(/Venezuela: [^;]*Valencia/);
    expect(sistema).not.toMatch(/Ciudad Vacía/);
    expect(sistema).not.toMatch(NOMBRES_VIEJOS);
    expect(sistema).toMatch(/NUNCA digas que una ciudad no tiene servicio/);
  });

  it('el modelo recibe los servicios de cada ciudad y el botón con el nombre de la app en su idioma', async () => {
    const e = await escenario(true);
    const es = await dondeFunciona(
      e.m.DB,
      { SITIO_URL: 'https://staging.tumbite.com' },
      null,
      'es',
    );
    expect(es.paraElModelo).toMatch(/Valencia \([^)]*Moto[^)]*\)/);
    expect(es.paraElModelo).toMatch(/nombra SOLO los servicios/);
    expect(es.paraElModelo).toContain('«Avísame cuando llegue»');
    const en = await dondeFunciona(
      e.m.DB,
      { SITIO_URL: 'https://staging.tumbite.com' },
      null,
      'en',
    );
    for (const t of [en.paraElModelo, sinDatoModelo('en')]) {
      expect(t).toContain('«Notify me when it arrives»');
      expect(t).not.toContain('Avísame cuando llegue');
    }
  });

  it('con cuenta en Valencia, Camila usa SU ciudad (con IA y sin IA)', async () => {
    const e = await escenario(true);
    const cliente = await e.m.cuenta('cliente', 'Vale Cliente');
    await e.m.DB.prepare("UPDATE usuarios SET zona_id = 'VE-CAR-VALENCIA' WHERE id = ?")
      .bind(cliente.id)
      .run();
    const llamadas: { sistema: string }[] = [];
    usarModeloCamila(async (_env, p) => {
      llamadas.push(p);
      return { partes: [{ text: 'En Valencia ya puedes pedir Moto.' }], entrada: 1, salida: 1 };
    });
    const decir = (texto: string) =>
      e.m.llamar('POST', '/datos/camila/mensaje', { texto, canal: 'web' }, cliente.token, {
        'x-idioma': 'es',
        'cf-ipcountry': 'VE',
      });
    await decir('¿hay servicio en mi ciudad? necesito un viaje mañana temprano');
    expect(llamadas[0]?.sistema).toMatch(
      /La ciudad de la cuenta de esta persona es Valencia: ahí ya funcionan Moto/,
    );
    // Sin IA, la respuesta fija también nombra su ciudad.
    usarModeloCamila(async () => {
      throw new Error('modelo caído');
    });
    const r = (await decir('¿dónde funcionan?')).datos.respuesta as string;
    expect(r).toMatch(/En tu ciudad, Valencia, ya funcionan Moto/);
    expect(r).not.toMatch(NIEGA);
  });

  it('candado: ningún texto de Camila trae ciudades escritas a mano', () => {
    expect(instrucciones('es')).not.toMatch(NOMBRES_VIEJOS);
    expect(instrucciones('es')).toMatch(/NUNCA digas que una ciudad no tiene servicio/);
    const quees = CONOCIMIENTO_DOCS.find((x) => x.id === 'que-es-divoox')!;
    for (const t of [quees.es, quees.en])
      expect(t).not.toMatch(/Vig[ií]a|Tucan[ií]|Valencia|Guayana|M[ée]rida/);
    for (const archivo of ['cerebro.ts', 'conocimiento.ts', 'frecuentes.ts', 'identidad.ts'])
      expect(readFileSync(join(__dirname, archivo), 'utf8'), archivo).not.toMatch(NOMBRES_VIEJOS);
  });

  it('si la lectura de las ciudades falla, no nombra ciudades, no niega el servicio y lo deja en el registro', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    // La base falla al ejecutar (como D1 real), no al preparar.
    const falla = () => Promise.reject(new Error('base caída'));
    const sentencia = { bind: () => sentencia, all: falla, first: falla, run: falla };
    const rota = { prepare: () => sentencia } as unknown as D1Database;
    for (const idioma of ['es', 'en'] as const) {
      const d = await dondeFunciona(rota, {}, 'VE-CAR-VALENCIA', idioma);
      expect(d.paraElModelo).toBe(sinDatoModelo(idioma));
      expect(d.paraElModelo).toMatch(/NUNCA digas que una ciudad no tiene servicio/);
      expect(d.paraLaPersona).not.toMatch(NIEGA);
      expect(d.paraLaPersona).not.toMatch(/Valencia|Venezuela/);
      expect(d.paraLaPersona).toMatch(/Avísame cuando llegue|Notify me when it arrives/);
    }
    expect(error).toHaveBeenCalledWith(
      'camila/dondeFunciona: no se pudo leer las ciudades abiertas',
      expect.any(Error),
    );
    error.mockRestore();
  });
});
