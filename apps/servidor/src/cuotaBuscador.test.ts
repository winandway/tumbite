import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PIEZAS_DE_OPERACION } from './aprobadosNoElegibles';
import { usarTransporteCorreo } from './correo';
import {
  MUESTRA,
  TOPE_SUGERENCIAS_DIA,
  azarSugerencias,
  claveAvisoSugerencias,
  claveContadorSugerencias,
  diaDeCuota,
  topeSugerenciasDia,
} from './cuotaBuscador';
import { type Env, revisarEnv } from './env';
import { mundo } from './pruebas/ayuda';

/**
 * C-BUSCADOR-CUOTA (27 dic 2026, Gerencia) — todos los países. Ese día se agotó el tope diario de
 * sugerencias de Google: el buscador dio 503 siete minutos y la salud siguió diciendo «ok».
 */
const LLAVE = 'llave-de-prueba-de-google-places-123';
const azarReal = azarSugerencias.siguiente;
const BUSCAR = '/datos/lugares/sugerencias?q=Chacao&pais=VE';
const PUNTO = '/datos/lugares/punto/ChIJ_prueba_123';

type Respuesta = () => Response | Promise<Response>;
const bien: Respuesta = () =>
  Response.json({
    suggestions: [
      { placePrediction: { placeId: 'ChIJ_prueba_123', text: { text: 'Chacao, Caracas' } } },
    ],
  });
const puntoBien: Respuesta = () =>
  Response.json({
    location: { latitude: 10.49, longitude: -66.85 },
    formattedAddress: 'Chacao, Caracas, Venezuela',
  });
const error =
  (estado: number, details: { reason: string }[] = []): Respuesta =>
  () =>
    Response.json({ error: { code: estado, details } }, { status: estado });

function escenario(
  extra: Record<string, unknown> = {},
  opciones: Parameters<typeof mundo>[1] = {},
) {
  const google = { sugerencias: bien, punto: puntoBien, llamadas: 0 };
  const original = globalThis.fetch;
  vi.stubGlobal('fetch', async (url: RequestInfo | URL, init?: RequestInit) => {
    const u = String(url);
    if (!u.includes('googleapis.com')) return original(url, init);
    google.llamadas++;
    return u.includes(':autocomplete') ? google.sugerencias() : google.punto();
  });
  const correos: { para: string; asunto: string; texto: string }[] = [];
  /** `antes` corre en cada envío del aviso: puede demorarlo o hacerlo fallar (devuelve true). */
  const correo: { falla: boolean; antes?: (para: string) => Promise<boolean> } = { falla: false };
  usarTransporteCorreo(async (_e, init) => {
    const c = JSON.parse(String(init.body)) as {
      to: { address: string }[];
      subject: string;
      text: string;
    };
    const para = c.to[0]?.address ?? '';
    correos.push({ para, asunto: c.subject, texto: c.text });
    const falla = correo.falla || (await correo.antes?.(para));
    return falla
      ? new Response('{"success":false}', { status: 500 })
      : new Response('{"success":true}', { status: 200 });
  });
  const m = mundo(
    {
      GOOGLE_PLACES_KEY: LLAVE,
      YAD_TOKEN: 'x'.repeat(40),
      ADMIN_CORREOS: 'equipo@ejemplo.com',
      ...extra,
    },
    opciones,
  );
  const n = async (clave: string) =>
    (
      await m.DB.prepare('SELECT n FROM contadores WHERE clave = ?')
        .bind(clave)
        .first<{ n: number }>()
    )?.n ?? 0;
  /** Deja el contador del día en `van`, como si ya se hubiera buscado eso. */
  const ponerVan = async (van: number) => {
    await m.llamar('GET', '/datos/lugares/estado'); // la base nace con la primera petición
    await m.DB.prepare('INSERT OR REPLACE INTO contadores (clave, n) VALUES (?, ?)')
      .bind(claveContadorSugerencias(), van)
      .run();
  };
  const avisos = () => correos.filter((c) => c.asunto.includes('tope diario'));
  const salud = async () => (await m.llamar('GET', '/datos/salud')).datos;
  return { m, google, correos, correo, avisos, n, ponerVan, salud };
}

describe('C-BUSCADOR-CUOTA · el aviso cerca del tope', () => {
  // Cada búsqueda cae en la muestra: suma MUESTRA.
  beforeEach(() => {
    azarSugerencias.siguiente = () => 0;
  });
  afterEach(() => {
    azarSugerencias.siguiente = azarReal;
    usarTransporteCorreo(null);
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('avisa al equipo una sola vez en la búsqueda que llega al 70 %, y no antes', async () => {
    const e = escenario({ TOPE_SUGERENCIAS_DIA: '1000' });
    await e.ponerVan(680);
    expect((await e.m.llamar('GET', BUSCAR)).estado).toBe(200);
    expect(e.avisos(), '690 de 1.000 todavía no').toHaveLength(0);
    await e.m.llamar('GET', BUSCAR);
    expect(e.avisos(), '700 de 1.000 es el 70 %').toHaveLength(1);
    expect(e.avisos()[0]?.asunto).toContain('70 %');
    expect(e.avisos()[0]?.texto).toContain('producción y pruebas');
    await e.m.llamar('GET', BUSCAR);
    await e.m.llamar('GET', BUSCAR);
    expect(e.avisos(), 'una vez por día').toHaveLength(1);
  });

  it('el tope sale de la configuración: 8.000 si no se dice otro', () => {
    expect(TOPE_SUGERENCIAS_DIA).toBe(8_000);
    expect(topeSugerenciasDia({} as Env)).toBe(8_000);
    expect(topeSugerenciasDia({ TOPE_SUGERENCIAS_DIA: '12000' } as Env)).toBe(12_000);
    expect(topeSugerenciasDia({ TOPE_SUGERENCIAS_DIA: 'mucho' } as Env)).toBe(8_000);
  });

  it('la variable vacía o con espacios usa 8.000 y no pone la salud en rojo; solo un 0 escrito lo apaga', () => {
    for (const vacia of ['', '   ']) {
      expect(topeSugerenciasDia({ TOPE_SUGERENCIAS_DIA: vacia } as Env)).toBe(8_000);
      expect(revisarEnv({ TOPE_SUGERENCIAS_DIA: vacia })).toEqual(revisarEnv({}));
    }
    expect(topeSugerenciasDia({ TOPE_SUGERENCIAS_DIA: '0' } as Env)).toBe(0);
  });

  it('con el tope en 0 sigue contando, pero no avisa', async () => {
    const e = escenario({ TOPE_SUGERENCIAS_DIA: '0' });
    await e.ponerVan(9_000);
    await e.m.llamar('GET', BUSCAR);
    expect(await e.n(claveContadorSugerencias())).toBe(9_010);
    expect(e.avisos()).toHaveLength(0);
  });

  it('la búsqueda responde sin esperar el conteo ni el correo: el trabajo va a ESPERAR_DESPUES', async () => {
    const pendientes: Promise<unknown>[] = [];
    let abrir = () => {};
    const puerta = new Promise<void>((r) => {
      abrir = r;
    });
    // Lo primero que se anota tras buscar se queda esperando: detrás van el conteo y el correo.
    const lenta = (db: D1Database) =>
      new Proxy(db, {
        get(base, k) {
          if (k === 'prepare')
            return (sql: string) => {
              const s = base.prepare(sql);
              if (!sql.startsWith('UPDATE contadores SET n = 0')) return s;
              return {
                bind: (...v: unknown[]) => ({
                  run: async () => {
                    await puerta;
                    return s.bind(...v).run();
                  },
                }),
              };
            };
          const v: unknown = Reflect.get(base, k);
          return typeof v === 'function' ? v.bind(base) : v;
        },
      });
    const e = escenario(
      {
        TOPE_SUGERENCIAS_DIA: '1000',
        ESPERAR_DESPUES: (p: Promise<unknown>) => pendientes.push(p),
      },
      { envolver: lenta },
    );
    await e.ponerVan(900);
    pendientes.length = 0;
    const r = await e.m.llamar('GET', BUSCAR);
    expect(r.estado).toBe(200);
    expect(r.datos.sugerencias).toHaveLength(1);
    expect(await e.n(claveContadorSugerencias()), 'todavía no contó').toBe(900);
    expect(e.avisos(), 'todavía no avisó').toHaveLength(0);
    expect(pendientes).toHaveLength(1);
    abrir();
    await Promise.all(pendientes);
    expect(await e.n(claveContadorSugerencias())).toBe(910);
    expect(e.avisos()).toHaveLength(1);
  });

  it('un destinatario lento que falla no impide el aviso a los demás, ni lo repite', async () => {
    const registro = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const e = escenario({
      TOPE_SUGERENCIAS_DIA: '1000',
      ADMIN_CORREOS: 'uno@ejemplo.com,dos@ejemplo.com',
    });
    await e.ponerVan(900);
    let salioDos = () => {};
    const dos = new Promise<void>((r) => {
      salioDos = r;
    });
    // El primero no contesta hasta que salga el segundo, y entonces falla.
    e.correo.antes = async (para) => {
      if (para === 'dos@ejemplo.com') {
        salioDos();
        return false;
      }
      await dos;
      return true;
    };
    await e.m.llamar('GET', BUSCAR);
    expect(
      e
        .avisos()
        .map((c) => c.para)
        .sort(),
    ).toEqual(['dos@ejemplo.com', 'uno@ejemplo.com']);
    expect(
      registro.mock.calls.filter((c) => c[0] === 'buscador: el aviso de la cuota no salió'),
    ).toHaveLength(1);
    // A uno le llegó: queda marcado y no se repite.
    expect(await e.n(claveAvisoSugerencias())).toBe(1);
    await e.m.llamar('GET', BUSCAR);
    expect(e.avisos()).toHaveLength(2);
  });

  it('el día es el de la cuota: cambia a medianoche del Pacífico, no a medianoche UTC', () => {
    // El agotamiento del 27 dic a las 04:28 UTC era todavía el 26 para la cuota.
    expect(diaDeCuota(new Date('2026-12-27T04:28:00Z'))).toBe('2026-12-26');
    expect(diaDeCuota(new Date('2026-12-27T07:59:00Z'))).toBe('2026-12-26');
    expect(diaDeCuota(new Date('2026-12-27T08:00:00Z'))).toBe('2026-12-27');
    // Con el horario de verano, a las 07:00 UTC.
    expect(diaDeCuota(new Date('2026-07-01T07:00:00Z'))).toBe('2026-07-01');
  });

  it('cuenta por muestra: solo escribe una de cada diez búsquedas, y esa suma diez', async () => {
    const e = escenario();
    azarSugerencias.siguiente = () => 1 / MUESTRA;
    await e.m.llamar('GET', BUSCAR);
    expect(await e.n(claveContadorSugerencias())).toBe(0);
    azarSugerencias.siguiente = () => 0.0999;
    await e.m.llamar('GET', BUSCAR);
    expect(await e.n(claveContadorSugerencias())).toBe(MUESTRA);
    // Elegir la dirección gasta otra cuota: no cuenta aquí.
    await e.m.llamar('GET', PUNTO);
    expect(await e.n(claveContadorSugerencias())).toBe(MUESTRA);
  });

  it('si el correo no sale, no se pierde el aviso: la siguiente búsqueda contada lo reintenta', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const e = escenario({ TOPE_SUGERENCIAS_DIA: '1000' });
    await e.ponerVan(900);
    e.correo.falla = true;
    expect((await e.m.llamar('GET', BUSCAR)).estado).toBe(200);
    expect(await e.n(claveAvisoSugerencias()), 'queda sin marcar').toBe(0);
    e.correo.falla = false;
    const antes = e.avisos().length;
    await e.m.llamar('GET', BUSCAR);
    expect(e.avisos()).toHaveLength(antes + 1);
    expect(await e.n(claveAvisoSugerencias())).toBe(1);
  });

  it('si no se puede contar, el buscador responde igual y queda en el registro', async () => {
    const registro = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const e = escenario();
    await e.ponerVan(0);
    await e.m.DB.prepare(
      `CREATE TRIGGER no_cuenta BEFORE UPDATE ON contadores
        WHEN NEW.clave LIKE 'buscador-%' BEGIN SELECT RAISE(ABORT, 'sin base'); END`,
    ).run();
    const r = await e.m.llamar('GET', BUSCAR);
    expect(r.estado).toBe(200);
    expect(r.datos.sugerencias).toHaveLength(1);
    expect(registro.mock.calls.some((c) => String(c[0]).startsWith('buscador:'))).toBe(true);
  });
});

describe('C-BUSCADOR-CUOTA · la salud lo muestra', () => {
  beforeEach(() => {
    azarSugerencias.siguiente = () => 0.99;
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });
  afterEach(() => {
    azarSugerencias.siguiente = azarReal;
    usarTransporteCorreo(null);
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('cuota agotada: roja, avisa la causa, y vuelve a «ok» solo cuando el buscador responde', async () => {
    const e = escenario();
    await e.m.llamar('GET', BUSCAR);
    expect((await e.salud()).piezas.buscadorDirecciones).toBe('ok');

    e.google.sugerencias = error(429);
    expect((await e.m.llamar('GET', BUSCAR)).estado).toBe(503);
    const llamadas = e.google.llamadas;
    const roja = await e.salud();
    expect(roja.piezas.buscadorDirecciones).toBe('error');
    expect(roja.detalles.buscadorDirecciones).toEqual({ rechazos: { sugerencias: 429 } });
    const aviso = e.correos.filter((c) => c.asunto.includes('buscadorDirecciones'));
    expect(aviso).toHaveLength(1);
    // Un 429 también puede ser el límite por minuto: el correo dice las dos, sin afirmar una.
    expect(aviso[0]?.texto).toContain('fue una ráfaga');
    expect(aviso[0]?.texto).toContain('si sigue, es el tope diario');
    expect(aviso[0]?.texto).toContain('de 8000');

    // Google ya respondería, pero nadie ha buscado: sigue roja, y la salud no le pregunta a Google.
    e.google.sugerencias = bien;
    expect((await e.salud()).piezas.buscadorDirecciones).toBe('error');
    expect(e.google.llamadas).toBe(llamadas);

    await e.m.llamar('GET', BUSCAR);
    const verde = await e.salud();
    expect(verde.piezas.buscadorDirecciones).toBe('ok');
    expect(verde.detalles.buscadorDirecciones).toBeUndefined();
  });

  it('la lista que responde no tapa que elegir la dirección está rechazado', async () => {
    const e = escenario();
    e.google.punto = error(429);
    expect((await e.m.llamar('GET', PUNTO)).estado).toBe(503);
    await e.m.llamar('GET', BUSCAR);
    expect((await e.salud()).piezas.buscadorDirecciones).toBe('error');
    e.google.punto = puntoBien;
    await e.m.llamar('GET', PUNTO);
    expect((await e.salud()).piezas.buscadorDirecciones).toBe('ok');
  });

  it.each([
    ['sin permiso', error(403)],
    ['llave inválida (Google contesta 400)', error(400, [{ reason: 'API_KEY_INVALID' }])],
    ['sin autorización', error(401)],
  ])('otro rechazo también se ve: %s', async (_nombre, respuesta) => {
    const e = escenario();
    e.google.sugerencias = respuesta;
    await e.m.llamar('GET', BUSCAR);
    expect((await e.salud()).piezas.buscadorDirecciones).toBe('error');
  });

  it('una búsqueda mal escrita (400) o un lugar que no existe (404) no la ponen en rojo', async () => {
    const e = escenario();
    e.google.sugerencias = error(400, [{ reason: 'OTRO' }]);
    e.google.punto = error(404);
    await e.m.llamar('GET', BUSCAR);
    await e.m.llamar('GET', PUNTO);
    expect((await e.salud()).piezas.buscadorDirecciones).toBe('ok');
  });

  it.each([500, 503])(
    'un %i suelto de Google no la pone en rojo: queda en el registro',
    async (n) => {
      const registro = vi.spyOn(console, 'error').mockImplementation(() => undefined);
      const e = escenario();
      e.google.sugerencias = error(n);
      e.google.punto = error(n);
      await e.m.llamar('GET', BUSCAR);
      await e.m.llamar('GET', PUNTO);
      expect((await e.salud()).piezas.buscadorDirecciones).toBe('ok');
      const anotados = registro.mock.calls.filter((c) => String(c[0]).startsWith('buscador:'));
      expect(anotados.map((c) => c[1])).toEqual([n, n]);
    },
  );

  it('un 5xx después de un 429 no quita el rojo', async () => {
    const e = escenario();
    e.google.sugerencias = error(429);
    await e.m.llamar('GET', BUSCAR);
    e.google.sugerencias = error(503);
    await e.m.llamar('GET', BUSCAR);
    const s = await e.salud();
    expect(s.piezas.buscadorDirecciones).toBe('error');
    expect(s.detalles.buscadorDirecciones).toEqual({ rechazos: { sugerencias: 429 } });
  });

  it('mientras sigue el rechazo no se escribe otra vez, y lo rechazado no cuenta para el tope', async () => {
    const e = escenario();
    azarSugerencias.siguiente = () => 0;
    e.google.sugerencias = error(429);
    await e.m.llamar('GET', BUSCAR);
    await e.m.DB.prepare(
      `CREATE TRIGGER sin_escribir BEFORE UPDATE ON contadores
        WHEN NEW.clave LIKE 'buscador-%' BEGIN SELECT RAISE(ABORT, 'escribió'); END`,
    ).run();
    const registro = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    registro.mockClear();
    await e.m.llamar('GET', BUSCAR);
    expect(registro.mock.calls.filter((c) => String(c[0]).startsWith('buscador:'))).toEqual([]);
    expect(await e.n(claveContadorSugerencias())).toBe(0);
  });

  it('avisa sin tumbar el sitio; sin la llave queda «pendiente»', async () => {
    expect(PIEZAS_DE_OPERACION.has('buscadorDirecciones')).toBe(true);
    const e = escenario({ GOOGLE_PLACES_KEY: undefined });
    expect((await e.salud()).piezas.buscadorDirecciones).toBe('pendiente');
  });
});
