import { globSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { app } from './app';
import { mundo } from './pruebas/ayuda';
import { esEmergencia, esUbicacionEnVivo } from './validar';

/**
 * C-LUGARES-SANCIONADOS (27 dic 2026, tercer correo de Stripe) — todos los países. «Ruta de lugares sin
 * la regla = rojo». La regla única entra por tres puertas: la consulta (`consultaSinLugarBloqueado`), el
 * cuerpo (`leerCuerpo`) y lo que sale (cada ruta que entrega lugares). Una ruta nueva que se salte
 * cualquiera de las tres rompe esta prueba hasta que alguien la mire.
 */
const RAIZ = resolve(import.meta.dirname);
const leer = (f: string) => readFileSync(resolve(RAIZ, f), 'utf8');
const archivos = globSync('**/*.ts', { cwd: RAIZ }).filter(
  (f) => !f.endsWith('.test.ts') && !f.startsWith('pruebas/'),
);

/** Leen el cuerpo sin `leerCuerpo`: ninguno recibe un lugar que alguien elige. Cuántas veces, y por qué. */
const CUERPO_DIRECTO: Record<string, [veces: number, motivo: string]> = {
  'camiones/cliente.ts': [1, 'el motivo, opcional, de una cancelación'],
  'conexionIntentos.ts': [1, 'si se conectó'],
  'gerenteContacto.ts': [1, 'un sí o un no'],
  'medicionMeta.ts': [1, 'un evento de medición'],
  'panicoRespuesta.ts': [1, 'emergencia: una respuesta'],
  'panicoUbicacionNueva.ts': [1, 'emergencia: nunca se rechaza'],
  'rutas/agentes.ts': [2, 'alta con zonaId y un arqueo'],
  'rutas/altaEquipo.ts': [1, 'alta con zonaId'],
  'rutas/bolivarConnectAviso.ts': [1, 'aviso firmado del banco'],
  'rutas/camila.ts': [1, 'un sí o un no'],
  'rutas/cuentas.ts': [2, 'correo e intento de entrada'],
  'rutas/cuentasTrabadas.ts': [2, 'ajustes internos'],
  'rutas/diagnostico.ts': [2, 'sitio de pruebas'],
  'rutas/diagnosticoAgente.ts': [1, 'sitio de pruebas'],
  'rutas/diagnosticoCarro.ts': [2, 'sitio de pruebas'],
  'rutas/diagnosticoGerenteDemo.ts': [1, 'sitio de pruebas'],
  'rutas/diagnosticoMotoVe.ts': [2, 'sitio de pruebas'],
  'rutas/interno.ts': [2, 'aviso firmado y pase del seguimiento'],
  'rutas/kyc.ts': [1, 'aviso firmado de Checkr'],
  'rutas/lugarCuenta.ts': [1, 'pasar de la lista de espera'],
  'rutas/mudanza.ts': [1, 'mudanza de estado'],
  'rutas/paradasViaje.ts': [1, 'GPS del conductor en un paso'],
  'rutas/pedidos.ts': [1, 'aviso firmado de Stripe'],
  'rutas/preferenciasInternas.ts': [1, 'solo mide el largo'],
  'rutas/rastro.ts': [2, 'el paso del registro'],
  'rutas/seguridadViaje.ts': [1, 'emergencia: una respuesta'],
  'rutas/socios.ts': [1, 'estado del socio'],
  'rutas/viajes.ts': [4, 'código y GPS del conductor en un paso'],
  'rutas/whatsappAviso.ts': [1, 'aviso firmado de WhatsApp'],
};

/** Rutas que entregan lugares elegibles (con su dirección o su punto) y cómo pasan por la regla. */
const ENTREGAN_LUGARES: Record<string, string> = {
  '/datos/lugares/sugerencias': 'texto y país de la búsqueda, y cada predicción',
  '/datos/lugares/punto/:id': '451 por país, región, texto o punto',
  '/datos/lugares/recientes': 'se filtran',
  '/datos/lugares/populares': 'se filtran',
  '/datos/mis-direcciones': 'se filtran',
  '/datos/admin/lugares-propios': 'se guardan por leerCuerpo',
  '/datos/buscar': 'comercios, con punto por la consulta',
  '/datos/tiendas-buscar': 'comercios, con punto por la consulta',
  '/datos/lugares/asi-se-ve': 'solo fotos',
  '/datos/lugares/estado': 'solo si hay búsqueda',
  '/datos/lugares/fotos/:id': 'solo fotos',
  '/datos/mis-direcciones/:id/fotos/:orden': 'solo fotos',
  '/datos/admin/buscar': 'personas y pedidos',
  '/datos/admin/casos-soporte/buscar': 'casos',
  '/datos/admin/conductores-ciudad/buscar': 'personas',
  '/datos/casos-soporte/puerta/buscar': 'casos',
  '/datos/admin/socios-flota/:id/buscar': 'personas',
};

describe('C-LUGARES-SANCIONADOS · candado de todas las rutas', () => {
  it('la consulta se mira antes de cualquier ruta', () => {
    const texto = leer('app.ts');
    const puesto = texto.indexOf("app.use('/datos/*', consultaSinLugarBloqueado)");
    expect(puesto).toBeGreaterThan(0);
    expect(puesto).toBeLessThan(texto.indexOf('app.route('));
    expect(puesto).toBeLessThan(texto.search(/app\.(get|post|put|patch)\(\s*'\/datos/));
  });

  it('todo cuerpo pasa por leerCuerpo, o está anotado con su motivo', () => {
    const directos: Record<string, number> = {};
    for (const f of archivos) {
      const n = leer(f).match(/\breq\.(json|parseBody|formData|text)\(/g)?.length ?? 0;
      if (n && f !== 'validar.ts') directos[f] = n;
    }
    expect(directos).toEqual(
      Object.fromEntries(Object.entries(CUERPO_DIRECTO).map(([f, [n]]) => [f, n])),
    );
  });

  it('toda ruta que entrega lugares está anotada', () => {
    const rutas = [
      ...new Set(
        app.routes
          .filter((r) => r.method === 'GET')
          .map((r) => r.path)
          .filter((r) =>
            /\/lugares\b|direccion|sugerenc|recientes|populares|buscar|autocomplet/.test(r),
          ),
      ),
    ].sort();
    expect(rutas).toEqual(Object.keys(ENTREGAN_LUGARES).sort());
  });

  it('a Google solo le preguntan por lugares los archivos conocidos', () => {
    expect(
      archivos.filter((f) => /places\.googleapis\.com|maps\/api\/geocode/.test(leer(f))).sort(),
    ).toEqual(['destinoEnElPais.ts', 'rutas/lugares.ts', 'sectorPunto.ts', 'tabuladorSectores.ts']);
  });

  const HABANA = { lat: 23.11, lng: -82.37 };
  const NOVI = { lat: 42.48, lng: -83.47 };
  const direccion = (d: string, p: object) => ({
    etiqueta: 'Casa',
    direccion: d,
    ...p,
    instrucciones: '',
  });

  it('guardar, editar y listar direcciones; lo que ya estaba guardado no se ofrece', async () => {
    const m = mundo();
    const cli = await m.cuenta('cliente');
    const guardar = (d: string, p: object) =>
      m.llamar('POST', '/datos/mis-direcciones', direccion(d, p), cli.token);
    for (const [d, p] of [
      ['Calle 23, Vedado', HABANA],
      ['Calle 23, La Habana, Cuba', NOVI],
      // Escritas a mano, sin punto, en cualquier alfabeto.
      ['Calle 23, La Habana, Cuba, 10400', {}],
      ['Αβάνα, Κούβα', {}],
      ['말레콘 23, 아바나, 쿠바', {}],
      ['La Habana, Cuba ❤️', {}],
    ] as const) {
      const r = await guardar(d, p);
      expect(r.estado, d).toBe(451);
      expect(r.datos.codigo).toBe('direccion_no_permitida');
      expect(r.datos.error).not.toMatch(/cuba/i);
    }
    const buena = await guardar('100 Main St, Novi, MI', NOVI);
    expect(buena.estado).toBe(201);
    const id = buena.datos.direccion.id as string;
    const editada = await m.llamar(
      'PUT',
      `/datos/mis-direcciones/${id}`,
      direccion('Calle 23', HABANA),
      cli.token,
    );
    expect(editada.estado).toBe(451);
    const lista = async () =>
      (await m.llamar('GET', '/datos/mis-direcciones', undefined, cli.token)).datos.direcciones;
    expect(await lista()).toHaveLength(1);
    await m.DB.prepare('UPDATE direcciones_cliente SET lat = ?, lng = ? WHERE id = ?')
      .bind(HABANA.lat, HABANA.lng, id)
      .run();
    expect(await lista()).toEqual([]);
  });

  it('el punto en la consulta: comida, tiendas, zonas; la emergencia nunca se frena', async () => {
    const m = mundo();
    for (const ruta of ['restaurantes', 'tiendas', 'zonas', 'lugares/populares']) {
      const con = (p: typeof HABANA) => m.llamar('GET', `/datos/${ruta}?lat=${p.lat}&lng=${p.lng}`);
      expect((await con(HABANA)).estado, ruta).toBe(451);
      expect((await con(NOVI)).estado, ruta).not.toBe(451);
    }
    expect((await m.llamar('GET', '/datos/restaurantes?direccion=Varadero,%20Cuba')).estado).toBe(
      451,
    );
    const r = await m.llamar('POST', '/datos/viajes/x/emergencia', HABANA);
    expect(r.estado).not.toBe(451);
  });

  it('bloqueamos lugares, no personas: un chat que nombra La Habana pasa', async () => {
    const m = mundo();
    const cli = await m.cuenta('cliente');
    const r = await m.llamar(
      'POST',
      '/datos/camila/mensaje',
      { texto: 'soy de La Habana, Cuba' },
      cli.token,
    );
    expect(r.estado).toBeLessThan(400);
  });

  it('ninguna ruta de emergencia pasa por la regla, se llame como se llame', () => {
    const rutas = [
      ...new Set(
        app.routes
          .map((r) => r.path)
          .filter((r) => /emergenc|p[aá]nic|incident|\/ayuda|\/alerta$/i.test(r)),
      ),
    ].filter(
      // Ajustes del equipo, no peticiones de ayuda: un video y un número de minutos.
      (r) => !['/datos/admin/videos-ayuda', '/datos/admin/emergencia-en-curso'].includes(r),
    );
    expect(rutas.length).toBeGreaterThan(10);
    expect(rutas.filter((r) => !esEmergencia(r))).toEqual([]);
  });

  it('la ubicación en vivo nunca se traba; un lugar que alguien elige sí se mira', () => {
    for (const r of [
      '/datos/repartidor/ubicacion',
      '/datos/repartidor/ubicaciones',
      '/datos/v1/flex/conductor/rutas/r1/ubicacion',
      '/datos/viajes/v1/mi-ubicacion',
    ])
      expect(esUbicacionEnVivo(r), r).toBe(true);
    for (const r of [
      '/datos/mis-direcciones',
      '/datos/v1/flex/mis-paquetes/e1/ubicacion',
      '/datos/viajes/cotizar',
      '/datos/viajes/v1/recogida',
    ])
      expect(esUbicacionEnVivo(r), r).toBe(false);
  });

  it('una lectura mala del GPS no rechaza el lote del conductor', async () => {
    const m = mundo();
    const con = await m.cuenta('repartidor');
    const r = await m.llamar(
      'POST',
      '/datos/repartidor/ubicaciones',
      { puntos: [HABANA, { lat: 10.16, lng: -68 }] },
      con.token,
    );
    expect(r.estado).not.toBe(451);
  });
});
