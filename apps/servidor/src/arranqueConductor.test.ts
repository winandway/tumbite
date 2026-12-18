import {
  CIUDAD_PRUEBAS_VENEZUELA as CCS,
  ESCALONAR_CORTO,
  ESCALONAR_LARGO,
  RUTAS_ARRANQUE_DESPUES,
  RUTAS_ARRANQUE_PRONTO,
  rutasArranqueDriver,
} from '@tumbite/compartido';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RUTAS_ARRANQUE, TOPE_RUTAS, escalonarPara } from './arranqueConductor';
import { CONDUCTORES_POR_VUELTA } from './avisosGenerales';
import { TOPE_DESPERTAR_POR_MINUTO } from './despertarConTope';
import { asegurarEsquema } from './esquema';
import { crearBasePruebas } from './pruebas/d1';
import { esCargaDeVistaPrevia } from './vistaPrevia';
import { mundo } from './pruebas/ayuda';
import { sembrarVolumen } from './pruebas/lecturas';
import { contadorDeLlamadas } from './pruebas/llamadas';
import { ORIGEN_CCS, abrirCaracas, conductorListoEn } from './pruebas/motoVe';

/**
 * C-BASE-CARGA (18 dic 2026, orden de Richard: «tres días con las bases de datos cayéndose cada rato»)
 * — todos los países · servidor.
 *
 * Abrir Driver eran unas 39 peticiones y unas 180 llamadas a la base, una detrás de otra. Con veinte
 * teléfonos que abren a la vez (la prueba de timbre del 18 dic) la base rechazaba durante 40 segundos.
 * La llamada de arranque contesta EXACTAMENTE lo mismo que cada ruta por separado, en una petición y
 * con las lecturas juntas en lotes.
 */
afterEach(() => vi.unstubAllGlobals());

/** Lo que Driver pide al abrir (Inicio.tsx y lo que se monta con él), con sus parámetros. */
export const ARRANQUE_DRIVER = [
  '/datos/repartidor/saldo-prepago',
  '/datos/cuentas/yo/regalo',
  '/datos/billetera',
  '/datos/repartidor/avisos',
  '/datos/conductor/que-te-falta',
  '/datos/conductor/panel-servicios',
  '/datos/repartidor/flota',
  '/datos/repartidor/estado',
  '/datos/conductor/fundador',
  '/datos/repartidor/mi-gerente',
  '/datos/repartidor/clientes',
  '/datos/conductor/verificacion?opcionales=1&aviso=1',
  '/datos/repartidor/llamados',
  '/datos/repartidor/accesibilidad',
  '/datos/conductor/mediciones',
  '/datos/repartidor/ganancias?desde=2026-12-01',
  '/datos/v1/flex/conductor/invitaciones',
  '/datos/v1/flex/conductor/rutas',
  '/datos/cuentas/perfil',
  '/datos/cuentas/lugar',
  '/datos/cuentas/grupo-zona',
  '/datos/repartidor/destino',
  '/datos/repartidor/regreso',
  '/datos/conductor/operaciones/actual',
  '/datos/cuentas/telefono',
  '/datos/anuncios-internos',
];
const consulta = (rutas: string[]) =>
  `/datos/conductor/arranque?${rutas.map((r) => `r=${encodeURIComponent(r)}`).join('&')}`;

async function escenario() {
  vi.stubGlobal('fetch', async () => new Response('{}', { status: 200 }));
  let contador!: ReturnType<typeof contadorDeLlamadas>;
  const m = mundo(
    {},
    { host: 'staging.tumbite.com', envolver: (db) => (contador = contadorDeLlamadas(db)).db },
  );
  await sembrarVolumen(m.DB);
  await m.llamar('GET', '/datos/version');
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  await m.hacerDueno(admin.id);
  const cliente = await m.cuenta('cliente', 'Pasajero Caracas');
  const e = { m, admin, cliente } as never;
  await abrirCaracas(e);
  const { rep } = await conductorListoEn(e, {
    zonaId: CCS.id,
    origen: ORIGEN_CCS,
    saldo: 2000,
    nombre: 'Conductor Arranque',
  });
  return { m, rep, cliente, contador };
}

describe('C-BASE-CARGA · el arranque de Driver en una sola petición', () => {
  it('la lista de la prueba es la del servidor (ninguna ruta del arranque se queda sin probar)', () => {
    expect(new Set(ARRANQUE_DRIVER.map((r) => r.split('?')[0]))).toEqual(RUTAS_ARRANQUE);
    // Y la que pide la app de verdad (paquete compartido) es la misma: ninguna se cae al pedirla.
    expect(new Set(rutasArranqueDriver({ avisoIa: 1 }).map((r) => r.split('?')[0]))).toEqual(
      RUTAS_ARRANQUE,
    );
  });

  it('contesta lo mismo que cada ruta por separado, con muchas menos llamadas a la base', async () => {
    const { m, rep, contador } = await escenario();
    // Una vuelta antes, para que lo que se escribe una sola vez (el vencimiento del regalo, las vistas
    // guardadas) no cuente en ninguna de las dos.
    for (const r of ARRANQUE_DRIVER) await m.llamar('GET', r, undefined, rep.token);
    let sueltas = 0;
    const solas = new Map<string, { estado: number; datos: unknown }>();
    const porRuta = new Map<string, number>();
    for (const r of ARRANQUE_DRIVER) {
      const x = await contador.medir(() => m.llamar('GET', r, undefined, rep.token));
      sueltas += x.llamadas.length;
      porRuta.set(r, x.llamadas.length);
      solas.set(r, { estado: x.r.estado, datos: x.r.datos });
    }
    const junta = await contador.medir(() =>
      m.llamar('GET', consulta(ARRANQUE_DRIVER), undefined, rep.token),
    );
    expect(junta.r.estado).toBe(200);
    const rutas = junta.r.datos.rutas as Record<string, { estado: number; datos: unknown }>;
    for (const r of ARRANQUE_DRIVER) {
      expect(rutas[r]?.estado, r).toBe(solas.get(r)?.estado);
      expect(rutas[r]?.estado, r).toBeLessThan(400);
      expect(rutas[r]?.datos, r).toEqual(solas.get(r)?.datos);
    }
    // Hoy: unas 140 llamadas por separado; juntas, tantas como pasos tiene la ruta más larga.
    expect(sueltas).toBeGreaterThan(100);
    expect(junta.llamadas.length, `${junta.llamadas.length} llamadas`).toBeLessThanOrEqual(22);
    // Las dos más pesadas, también para las apps viejas que las piden sueltas: el saldo eran 20
    // llamadas una detrás de otra, la campana 11 y la verificación 11.
    const pesadas = Object.fromEntries(porRuta);
    expect(
      porRuta.get('/datos/repartidor/saldo-prepago'),
      JSON.stringify(pesadas),
    ).toBeLessThanOrEqual(8);
    expect(porRuta.get('/datos/repartidor/avisos'), JSON.stringify(pesadas)).toBeLessThanOrEqual(4);
    expect(
      porRuta.get('/datos/conductor/verificacion?opcionales=1&aviso=1'),
      JSON.stringify(pesadas),
    ).toBeLessThanOrEqual(5);
  });

  it('C-OLA-EN-FRIO · dice cuándo pedir lo de después, y las Driver de antes siguen recibiendo todo', async () => {
    const { m, rep } = await escenario();
    // Una Driver de antes (0.1.115 a 0.1.125) pide sus dos arranques como siempre: lo esencial con la
    // campana y los cobros en mano, y las tarjetas aparte. Todo le llega, igual que ayer.
    const camino = (r: string) => r.split('?')[0] ?? r;
    const viejaPrimero = ARRANQUE_DRIVER.filter((r) => !RUTAS_ARRANQUE_DESPUES.has(camino(r)));
    const viejaDespues = ARRANQUE_DRIVER.filter((r) => RUTAS_ARRANQUE_DESPUES.has(camino(r)));
    expect(viejaPrimero.some((r) => RUTAS_ARRANQUE_PRONTO.has(camino(r)))).toBe(true);
    for (const lista of [viejaPrimero, viejaDespues, ARRANQUE_DRIVER]) {
      const r = await m.llamar('GET', consulta(lista), undefined, rep.token);
      expect(r.estado).toBe(200);
      const rutas = r.datos.rutas as Record<string, { estado: number }>;
      expect(Object.keys(rutas).sort()).toEqual([...lista].sort());
      for (const x of lista) expect(rutas[x]?.estado, x).toBeLessThan(400);
      // El sitio de pruebas contesta el escalón corto (las pruebas de pantallas no esperan 90 s).
      expect(r.datos.escalonar).toEqual(ESCALONAR_CORTO);
    }
    // Y cada ruta suelta también, para la Driver más vieja que no conoce el arranque.
    for (const x of ARRANQUE_DRIVER)
      expect((await m.llamar('GET', x, undefined, rep.token)).estado, x).toBeLessThan(400);
  });

  it('C-OLA-EN-FRIO · solo producción reparte lo de después entre 20 y 90 s', () => {
    for (const host of ['divoox.com', 'www.divoox.com', 'tumbite.com', 'www.tumbite.com'])
      expect(escalonarPara(`https://${host}/datos/conductor/arranque`), host).toEqual(
        ESCALONAR_LARGO,
      );
    for (const host of [
      'staging.tumbite.com',
      'divoox-preview-fase-x.windoce1.workers.dev',
      'localhost',
      'divoox.com.evil.test',
    ])
      expect(escalonarPara(`https://${host}/datos/conductor/arranque`), host).toEqual(
        ESCALONAR_CORTO,
      );
  });

  it('solo rutas de lectura de la lista, de a lo más treinta, y solo para el conductor', async () => {
    const { m, rep, cliente } = await escenario();
    const pedir = (q: string, token = rep.token) => m.llamar('GET', q, undefined, token);
    expect((await pedir('/datos/conductor/arranque')).estado).toBe(400);
    expect((await pedir(consulta(['/datos/admin/conductores']))).estado).toBe(400);
    expect((await pedir(consulta(['/datos/repartidor/ofertas']))).estado).toBe(400);
    expect((await pedir(consulta(['https://otro.com/datos/billetera']))).estado).toBe(400);
    const muchas = Array.from({ length: TOPE_RUTAS + 1 }, (_, i) => `/datos/billetera?i=${i}`);
    expect((await pedir(consulta(muchas))).estado).toBe(400);
    expect((await pedir(consulta(['/datos/billetera']), cliente.token)).estado).toBe(403);
    expect((await m.llamar('GET', consulta(['/datos/billetera']))).estado).toBe(401);
  });

  it('las rutas de adentro no gastan el freno por IP de la persona (la de afuera sí)', async () => {
    const { m, rep } = await escenario();
    const ip = { 'cf-connecting-ip': '10.250.250.250' };
    // 6 × 24 rutas de adentro = 144 en un minuto desde la misma IP: más que el freno general (120).
    for (let i = 0; i < 6; i++) {
      const r = await m.llamar('GET', consulta(ARRANQUE_DRIVER), undefined, rep.token, ip);
      expect(r.estado).toBe(200);
      const estados = Object.values(r.datos.rutas as Record<string, { estado: number }>).map(
        (x) => x.estado,
      );
      expect(estados.filter((x) => x === 429)).toEqual([]);
    }
  });
});

describe('C-BASE-CARGA · lo que cuidaba la base aparte de la llamada de arranque', () => {
  it('el saldo pregunta las alertas de regalo del conductor por su índice (antes leía las del mes)', async () => {
    const db = crearBasePruebas();
    await asegurarEsquema(db, 'produccion');
    const { results } = await db
      .prepare(
        "EXPLAIN QUERY PLAN SELECT 1 FROM alertas_regalo a WHERE a.conductor_id = ? AND a.creado_en > datetime('now', '-30 days')",
      )
      .all<{ detail: string }>();
    expect(results.map((r) => r.detail).join(' | ')).toMatch(
      /USING (COVERING )?INDEX alertas_regalo_conductor/,
    );
  });

  it('ningún aviso masivo despierta más de treinta conductores por minuto', () => {
    expect(TOPE_DESPERTAR_POR_MINUTO).toBeLessThanOrEqual(30);
    expect(CONDUCTORES_POR_VUELTA).toBeLessThanOrEqual(TOPE_DESPERTAR_POR_MINUTO);
  });

  it('la prueba de carga salta el freno por IP solo en una vista previa y con su secreto', () => {
    const secreto = 's'.repeat(32);
    const previa = 'https://divoox-preview-fase-x.windoce1.workers.dev/datos/billetera';
    expect(esCargaDeVistaPrevia(previa, secreto, secreto)).toBe(true);
    expect(esCargaDeVistaPrevia(previa, 't'.repeat(32), secreto)).toBe(false);
    expect(esCargaDeVistaPrevia(previa, undefined, secreto)).toBe(false);
    expect(esCargaDeVistaPrevia(previa, secreto, undefined)).toBe(false);
    expect(esCargaDeVistaPrevia('https://divoox.com/datos/billetera', secreto, secreto)).toBe(
      false,
    );
    expect(
      esCargaDeVistaPrevia('https://staging.tumbite.com/datos/billetera', secreto, secreto),
    ).toBe(false);
  });
});
