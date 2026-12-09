import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { type Page, expect, test } from './fixtures';
import { sinDesbordes } from './desbordes';
import { sqlLocal } from './sqlLocal';
import { LUGAR_MIAMI } from './registroPorPasos';
import { SQL_TASA_EJEMPLO } from './tasaEjemplo';

/**
 * C-CARGA (8 dic 2026, orden de Richard: «que quede funcional»). Todos los países (en esta computadora
 * corre en El Vigía en español y en la zona de pruebas de Estados Unidos en inglés). Con Carga encendida en la ciudad, la persona pide un camión
 * desde la app: elige el vehículo con su precio, suma ayudantes, dice qué lleva y quién lo recibe, y
 * pide. El pedido llega al servidor con el vehículo y los ayudantes, y el precio sube con cada ayudante.
 * Con CAPTURAS=1 guarda las fotos de la guía de Docs (sin ciudades ni datos reales).
 */
const RAIZ = join(__dirname, '..', '..');
const STAGING = Boolean(process.env.RECORRIDO_URL);
test.skip(STAGING, 'solo en esta computadora');
const DATOS = STAGING
  ? null
  : (JSON.parse(readFileSync(join(RAIZ, '.recorrido', 'datos.json'), 'utf8')) as {
      url: string;
      clave: string;
    });
const CAPTURAS = process.env.CAPTURAS === '1' && !process.env.TIENDA;

async function foto(p: Page, nombre: string) {
  if (!CAPTURAS) return;
  const dir = join(RAIZ, 'docs', 'capturas', 'recorrido');
  mkdirSync(dir, { recursive: true });
  await p.waitForTimeout(500);
  await p.screenshot({ path: join(dir, `${nombre}.png`) });
}

// C-CAPTURAS-POR-IDIOMA: en español, El Vigía; en inglés, Estados Unidos (la zona de pruebas).
const LUGAR = {
  es: {
    zona: 'VE-MER-ELVIGIA',
    origen: { lat: 8.6219, lng: -71.6506 },
    destino: { lat: 8.6405, lng: -71.6301 },
  },
  en: {
    zona: 'US-FL-MIAMI',
    origen: { lat: 25.7617, lng: -80.1918 },
    destino: { lat: 25.79, lng: -80.13 },
  },
} as const;
const sql = sqlLocal;

test.afterAll(() => {
  if (STAGING) return;
  sql(`UPDATE servicios_zona SET estado = 'proximamente' WHERE servicio_id = 'carga'`);
  sql(`UPDATE servicios SET estado = 'proximamente' WHERE id = 'carga'`);
  sql(`DELETE FROM servicios_implementados WHERE servicio_id = 'carga'`);
});

for (const idioma of ['es', 'en'] as const)
  test(`pedir un camión con ayudantes (${idioma})`, async ({ browser, request }) => {
    test.setTimeout(180_000);
    const en = idioma === 'en';
    const { zona, origen: ORIGEN, destino: DESTINO } = LUGAR[idioma];
    const id = `${Date.now().toString(36)}${idioma}`;
    const cuenta = async (nombre: string) => {
      const r = await request.post('/datos/cuentas/registro', {
        headers: { 'cf-connecting-ip': `10.96.${Math.floor(Math.random() * 250)}.${id.length}` },
        data: {
          nombre,
          correo: `carga.${nombre.split(' ')[0]?.toLowerCase()}.${id}@recorrido.test`,
          clave: DATOS!.clave,
          rol: 'cliente',
          ...(en ? { lugar: LUGAR_MIAMI } : {}),
        },
      });
      expect(r.ok(), await r.text()).toBe(true);
      return (await r.json()) as { token: string; usuario: { id: string } };
    };
    const h = (t: string) => ({ authorization: `Bearer ${t}` });
    const AYUDANTE = en ? 2500 : 500;
    // El equipo enciende Carga con su tarifa: la de la pick-up y el factor de cada vehículo.
    const admin = await cuenta('Soporte Carga');
    sql(`UPDATE usuarios SET rol = 'admin' WHERE id = '${admin.usuario.id}'`);
    if (!sql(`SELECT id FROM zonas WHERE id = '${zona}' AND activa = 1`).length) {
      const abrir = await request.post('/datos/admin/comida/ciudades', {
        headers: h(admin.token),
        data: {
          zona: {
            id: 'VE-MER-ELVIGIA',
            nombre: 'El Vigía',
            lat: 8.6219,
            lng: -71.6506,
            radioKm: 15,
            zonaHoraria: 'America/Caracas',
          },
          motivo: 'Ciudad de pruebas en El Vigía',
        },
      });
      expect(abrir.ok(), await abrir.text()).toBe(true);
    }
    if (!en) sql(SQL_TASA_EJEMPLO);
    sql(
      `INSERT OR IGNORE INTO servicios_implementados (servicio_id, contrato) VALUES ('carga', 1)`,
    );
    sql(`UPDATE servicios SET estado = 'disponible' WHERE id = 'carga'`);
    sql(`INSERT INTO servicios_zona (servicio_id, zona_id, estado) VALUES ('carga', '${zona}', 'disponible')
         ON CONFLICT DO UPDATE SET estado = 'disponible'`);
    const tarifa = await request.post('/datos/admin/viajes/tarifas', {
      headers: h(admin.token),
      data: {
        servicio: 'carga',
        zona,
        tarifa: {
          ...(en
            ? { base: 1500, porKm: 150, porMinuto: 30, minimo: 2500 }
            : { base: 400, porKm: 70, porMinuto: 8, minimo: 800 }),
          cargaVanPb: 12500,
          carga350Pb: 19000,
          cargaCerradoPb: 23000,
          cargaMudanzaPb: 31000,
          cargoAyudante: AYUDANTE,
        },
        dePrueba: true,
        motivo: 'Tarifa de prueba',
      },
    });
    expect(tarifa.ok(), await tarifa.text()).toBe(true);

    const cli = await cuenta(en ? 'Jordan Lee' : 'Ana López');
    const lugar = await request.post('/datos/mis-direcciones', {
      headers: h(cli.token),
      data: {
        etiqueta: en ? 'Work' : 'Trabajo',
        direccion: en ? '2500 Oak Avenue' : 'Avenida Bolívar 25',
        lat: DESTINO.lat,
        lng: DESTINO.lng,
        instrucciones: '',
      },
    });
    expect(lugar.ok(), await lugar.text()).toBe(true);

    const ctx = await browser.newContext({
      viewport: { width: 360, height: 760 },
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
      locale: en ? 'en-US' : 'es-US',
      baseURL: DATOS!.url,
      geolocation: { latitude: ORIGEN.lat, longitude: ORIGEN.lng },
      permissions: ['geolocation'],
    });
    await ctx.addInitScript(
      ([i, token]) => {
        localStorage.setItem('tumbite.idioma', i);
        localStorage.setItem('tumbite.sesion', token);
      },
      [idioma, cli.token] as const,
    );
    const p = await ctx.newPage();
    // Desde la fila de camiones de Carro llega con el vehículo ya elegido.
    await p.goto('/app/ride?servicio=carga&vehiculo=camion_350');
    const caja = '[data-testid="pedir-viaje"]';

    // Paso 1: la ruta.
    await expect(p.getByTestId('pasos-paso-ruta')).toBeVisible({ timeout: 30_000 });
    await p.getByTestId('lugar-trabajo').click();
    await expect(p.getByTestId('moto-destino')).toContainText(en ? '2500 Oak Avenue' : 'Avenida');
    await sinDesbordes(p, 'carga paso 1', caja);
    await foto(p, `pasos-carga-1-${idioma}`);
    await p.getByTestId('envio-siguiente').click();

    // Paso 2: el vehículo (con su precio), los ayudantes y qué lleva.
    await expect(p.getByTestId('pasos-paso-paquete')).toBeVisible();
    await expect(p.getByTestId('carga-elegir')).toBeVisible();
    await expect(p.getByTestId('carga-vehiculo-camion_350')).toHaveAttribute(
      'aria-checked',
      'true',
      { timeout: 30_000 },
    );
    // C-CARGA-PRECIO-VIGENTE: el segundo toque llega mientras el precio del primero va en camino
    // (aquí se retiene a propósito). La respuesta vieja no puede quedarse como el precio de 2 ayudantes.
    let retener = true;
    await p.route('**/datos/viajes/cotizar', async (ruta) => {
      if (!retener) return ruta.continue();
      retener = false;
      const r = await ruta.fetch();
      await new Promise((listo) => setTimeout(listo, 1500));
      await ruta.fulfill({ response: r });
    });
    await p.getByTestId('carga-ayudantes-mas').click();
    await p.waitForTimeout(300);
    await p.getByTestId('carga-ayudantes-mas').click();
    await expect(p.getByTestId('carga-ayudantes-mas')).toBeEnabled();
    await p.waitForTimeout(2500);
    await p.getByTestId('envio-que').fill(en ? 'A sofa and six boxes' : 'Un sofá y seis cajas');
    await p.getByTestId('envio-prohibidos').click();
    await sinDesbordes(p, 'carga paso 2', caja);
    await p.getByTestId('carga-elegir').scrollIntoViewIfNeeded();
    await foto(p, `pasos-carga-2-${idioma}`);
    await p.getByTestId('envio-siguiente').click();

    // Paso 3: quién lo recibe.
    await expect(p.getByTestId('pasos-paso-recibe')).toBeVisible();
    await p.getByTestId('envio-recibe-nombre').fill(en ? 'Sam Rivera' : 'Lucía Torres');
    await p.getByTestId('envio-recibe-celular').fill('3055550177');
    await p.getByTestId('envio-siguiente').click();

    // Paso 4: precio y pago.
    await expect(p.getByTestId('pasos-paso-pagar')).toBeVisible();
    await expect(p.getByTestId('moto-precio')).toBeVisible({ timeout: 30_000 });
    await sinDesbordes(p, 'carga paso 4', caja);
    await foto(p, `pasos-carga-3-${idioma}`);

    // La cotización que la app pidió lleva el camión y los dos ayudantes, y el precio los suma.
    const [cot] = sql(
      `SELECT categoria, ayudantes FROM cotizaciones_viaje WHERE cliente_id = '${cli.usuario.id}' ORDER BY rowid DESC LIMIT 1`,
    );
    expect(cot).toEqual({ categoria: 'camion_350', ayudantes: 2 });
    const sin = await request.post('/datos/viajes/cotizar', {
      headers: h(cli.token),
      data: {
        servicio: 'carga',
        origen: { ...ORIGEN, direccion: 'Punto de recogida' },
        destino: { ...DESTINO, direccion: 'Punto de entrega' },
        vehiculo: 'camion_350',
        ayudantes: 0,
      },
    });
    expect(sin.ok(), await sin.text()).toBe(true);
    const con = await request.post('/datos/viajes/cotizar', {
      headers: h(cli.token),
      data: {
        servicio: 'carga',
        origen: { ...ORIGEN, direccion: 'Punto de recogida' },
        destino: { ...DESTINO, direccion: 'Punto de entrega' },
        vehiculo: 'camion_350',
        ayudantes: 2,
      },
    });
    const precio = async (r: typeof sin) =>
      ((await r.json()) as { cotizacion: { total: number } }).cotizacion.total;
    expect((await precio(con)) - (await precio(sin))).toBeGreaterThanOrEqual(2 * AYUDANTE);
    await ctx.close();
  });
