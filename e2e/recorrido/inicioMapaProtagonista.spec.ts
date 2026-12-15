import { mkdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { PNG } from 'pngjs';
import { type Browser, type Page, expect, test } from './fixtures';
import { esperarOferta } from './esperarOferta';
import { sqlLocal } from './sqlLocal';

/**
 * C-INICIO-MAPA-PROTAGONISTA, C-DESCONECTADO-TODO-GRIS, C-GERENTE-FUERA-DE-INICIO y C-ACEPTAR-CENTRO-
 * VERDE (14 dic 2026, diseño elegido por Richard: «Ese me gusta más, de hecho, está más llamativo»;
 * todos los países). A 320×568, 360×640 y 375×812, y con letra grande a 320×568 y 375×812, en español
 * y en inglés, el mismo conductor:
 *  - DESCONECTADO: ni un verde en el Inicio (píldora, racha, «Grupo», punto, meta, deslizador, mapa
 *    con su velo); el nombre del Gerente no sale; la hoja es corta y deja el mapa a la vista;
 *  - CONECTADO: el deslizador verde vivo con letras negras en negrita; el estado, la meta y el
 *    deslizador caben en la hoja plegada; la rayita la sube y la vuelve a plegar;
 *  - LLEGA UN VIAJE: «Aceptar» verde vivo con borde azul, justo debajo de «Ganas» y en la mitad de
 *    arriba de la tarjeta; se hunde al presionarlo.
 * Y en Cuenta, «Tu Gerente de Zona» abre su hoja. Fotos en Documentos › Entregas › Divoox ›
 * inicio-final › <FASE>.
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
const FASE = process.env.FASE ?? 'despues';
const ENTREGA = join(homedir(), 'Documents', 'Entregas', 'Divoox', 'inicio-final', FASE);
const TAMANOS = [
  { nombre: '320', width: 320, height: 568, zoom: 1 },
  { nombre: '360', width: 360, height: 640, zoom: 1 },
  { nombre: '375', width: 375, height: 812, zoom: 1 },
  { nombre: '320-letra-grande', width: 320, height: 568, zoom: 1.3 },
  { nombre: '375-letra-grande', width: 375, height: 812, zoom: 1.3 },
] as const;
type Tamano = (typeof TAMANOS)[number];
const ORIGEN = { lat: 25.7617, lng: -80.1918, direccion: 'Plaza Central' };
const DESTINO = { lat: 25.79, lng: -80.13, direccion: 'Avenida Principal 120' };
const sql = sqlLocal;
const REQUISITOS_CARRO = `INSERT OR IGNORE INTO servicio_requisitos (servicio_id, requisito, obligatorio) VALUES
  ('carro', 'identidad', 1), ('carro', 'antecedentes_pasajeros', 1), ('carro', 'historial_manejo', 1),
  ('carro', 'licencia', 1), ('carro', 'edad_minima_21', 1), ('carro', 'seguro_pasajeros', 1),
  ('carro', 'inspeccion_vehiculo', 1)`;
const GRUPO = 'https://chat.whatsapp.com/EJEMPLO00000000000000';
const nombreGerente = (en: boolean) => (en ? 'Megan Ross' : 'Mariana Rojas');

const miGerente = (en: boolean) => ({
  tipo: 'gerente',
  nuevo: true,
  gerente: {
    nombre: nombreGerente(en),
    iniciales: 'MR',
    esUsted: false,
    conductores: 48,
    pais: en ? 'US' : 'VE',
    telefono: '0000',
    telefonoUrl: 'tel:+10000000000',
    whatsappUrl: 'https://wa.me/10000000000',
    grupoUrl: GRUPO,
    venta: null,
    pagoMovil: null,
    formasPago: [],
  },
});

async function abrir(browser: Browser, t: Tamano, en: boolean, token: string, id: string) {
  const ctx = await browser.newContext({
    viewport: { width: t.width, height: t.height },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    locale: en ? 'en-US' : 'es-US',
    baseURL: DATOS!.url,
    geolocation: { latitude: ORIGEN.lat, longitude: ORIGEN.lng },
    permissions: ['geolocation'],
  });
  await ctx.addInitScript(
    ([i, pase, cuenta]) => {
      localStorage.setItem('tumbite.idioma', i as string);
      localStorage.setItem('tumbite.sesion', pase as string);
      localStorage.setItem(`divoox.permisos.${cuenta as string}`, '1');
      // La meta del día de ejemplo (la pone el conductor; se guarda en su celular).
      localStorage.setItem(
        `divoox.meta-dia.${cuenta as string}`,
        JSON.stringify({ monto: 6000, moneda: 'USD' }),
      );
    },
    [en ? 'en' : 'es', token, id] as const,
  );
  const p = await ctx.newPage();
  await p.route('**/datos/repartidor/mi-gerente', (r) => r.fulfill({ json: miGerente(en) }));
  await p.route('**/datos/cuentas/grupo-zona', (r) =>
    r.request().method() === 'GET'
      ? r.fulfill({
          json: {
            publico: 'conductores',
            zona: { id: 'XX-EJEMPLO', ciudad: en ? 'Sample City' : 'Ciudad Ejemplo' },
            grupoUrl: GRUPO,
            grupoNombre: null,
            grupoNombreEn: null,
            bienvenida: false,
          },
        })
      : r.continue(),
  );
  return { ctx, p };
}

/** El anuncio del día puede salir unos segundos después: se cierra para ver lo de debajo. */
async function sinAnuncio(p: Page, en: boolean) {
  if (
    await p
      .getByTestId('anuncio-interno-fondo')
      .isVisible({ timeout: 7000 })
      .catch(() => false)
  ) {
    await p
      .getByText(en ? 'Close' : 'Cerrar', { exact: true })
      .last()
      .click();
    await expect(p.getByTestId('anuncio-interno-fondo')).toBeHidden();
  }
}

/** Letra grande del sistema: todo más grande, cabe menos. */
async function letra(p: Page, t: Tamano) {
  if (t.zoom !== 1)
    await p.evaluate((z) => {
      document.documentElement.style.zoom = String(z);
    }, t.zoom);
}

/** Cuánto color queda en una franja del mapa (0 = todo gris), medido en la foto de la pantalla. */
async function saturacion(p: Page, t: Tamano) {
  const png = PNG.sync.read(
    await p.screenshot({
      clip: { x: 0, y: t.height * 0.2, width: t.width, height: t.height * 0.15 },
    }),
  );
  let suma = 0;
  let n = 0;
  for (let i = 0; i < png.data.length; i += 16) {
    const r = png.data[i]!;
    const g = png.data[i + 1]!;
    const b = png.data[i + 2]!;
    const max = Math.max(r, g, b);
    suma += max === 0 ? 0 : (max - Math.min(r, g, b)) / max;
    n++;
  }
  return suma / n;
}

/** Los colores verdes que se ven dentro de un elemento (texto, fondo y borde). */
async function verdes(p: Page, testIDs: string[]) {
  return p.evaluate((ids) => {
    const malos: string[] = [];
    const verde = (c: string) => {
      const n = (c.match(/[\d.]+/g) ?? []).map(Number);
      if (n.length < 3) return false;
      const [r = 0, g = 0, b = 0, a = 1] = n;
      return a > 0.2 && g > 110 && g - r > 50 && g - b > 30;
    };
    for (const id of ids)
      for (const raiz of document.querySelectorAll(`[data-testid="${id}"]`))
        for (const el of [raiz, ...raiz.querySelectorAll('*')]) {
          const r = (el as HTMLElement).getBoundingClientRect();
          if (!r.width || !r.height) continue;
          const cs = getComputedStyle(el);
          for (const prop of ['color', 'backgroundColor', 'borderTopColor'] as const)
            if (verde(cs[prop]) && (prop !== 'color' || (el.textContent ?? '').trim()))
              malos.push(
                `${id} › ${(el.textContent ?? '').trim().slice(0, 30)} (${prop} ${cs[prop]})`,
              );
        }
    return malos;
  }, testIDs);
}

async function foto(p: Page, nombre: string) {
  await p.evaluate(() => document.fonts.ready.then(() => true));
  await p.waitForTimeout(500);
  mkdirSync(ENTREGA, { recursive: true });
  await p.screenshot({ path: join(ENTREGA, `${nombre}.png`) });
}

async function registrar(
  request: import('@playwright/test').APIRequestContext,
  en: boolean,
  etiqueta: string,
) {
  const r = await request.post('/datos/cuentas/registro', {
    headers: { 'cf-connecting-ip': `10.97.${Math.floor(Math.random() * 250)}.${etiqueta.length}` },
    data: {
      nombre: en ? 'Jordan Lee' : 'Ana López',
      correo: `inicio.mapa.${etiqueta}.${Date.now().toString(36)}@recorrido.test`,
      clave: DATOS!.clave,
      rol: 'repartidor',
    },
  });
  expect(r.ok(), await r.text()).toBe(true);
  return (await r.json()) as { token: string; usuario: { id: string } };
}

/**
 * Los viajes que pide esta prueba. Al terminar cada caso el pasajero los cancela (como en la app):
 * si quedaran buscando conductor, la prueba siguiente recibiría primero esa oferta vieja y la suya
 * chocaría (así falló la nube el 15 dic: «oferta-viaje» no llegaba y Carro respondía 409).
 */
const viajesDeEstaPrueba: { op: string; token: string }[] = [];

/** Los conductores que crea esta prueba (se desconectan al final). */
const conductoresDeEstaPrueba: string[] = [];

const ZONAS_INICIO = ['inicio-arriba', 'inicio-sobre-mapa', 'inicio-hoja-corta'];

test.describe('el Inicio final', () => {
  test.afterEach(async ({ request }) => {
    for (const v of viajesDeEstaPrueba.splice(0)) {
      // La misma clave que manda la app; si la cancelación falla, la prueba lo dice (nada en silencio).
      const r = await request.post(`${STAGING ? DATOS!.url : ''}/datos/viajes/${v.op}/cancelar`, {
        headers: { authorization: `Bearer ${v.token}`, 'idempotency-key': `limpieza-${v.op}` },
      });
      expect(r.ok(), await r.text()).toBe(true);
    }
  });
  test.afterAll(() => {
    if (STAGING) return;
    // Sus conductores no se quedan conectados en Miami: si no, se llevarían las ofertas de las pruebas
    // que corren después (así falló la nube el 15 dic: «oferta-viaje» no llegaba y Carro daba 409).
    if (conductoresDeEstaPrueba.length)
      sql(
        `UPDATE repartidores SET conectado = 0 WHERE conectado = 1 AND usuario_id IN (${conductoresDeEstaPrueba.map((id) => `'${id}'`).join(',')})`,
      );
    sql(REQUISITOS_CARRO);
    sql(`UPDATE servicios_zona SET estado = 'proximamente' WHERE servicio_id = 'carro'`);
    sql(`UPDATE servicios SET estado = 'proximamente' WHERE id = 'carro'`);
    sql(`DELETE FROM servicios_implementados WHERE servicio_id = 'carro'`);
  });
  for (const idioma of ['es', 'en'] as const)
    for (const t of TAMANOS)
      test(`desconectado en gris, conectado en verde y la oferta con «Aceptar» verde (${t.nombre}, ${idioma})`, async ({
        browser,
        request,
      }) => {
        test.setTimeout(240_000);
        const en = idioma === 'en';
        const id = `${Date.now().toString(36)}${t.nombre.replace(/\W/g, '')}${idioma}`;
        const admin = await registrar(request, en, `admin${id}`);
        sql(`UPDATE usuarios SET rol = 'admin' WHERE id = '${admin.usuario.id}'`);
        const cond = await registrar(request, en, `con${id}`);
        const c = cond.usuario.id;
        conductoresDeEstaPrueba.push(c);
        const v = `veh-inicio-final-${c}`;
        sql(REQUISITOS_CARRO);
        sql(
          `INSERT OR IGNORE INTO servicios_implementados (servicio_id, contrato) VALUES ('carro', 1)`,
        );
        sql(`UPDATE servicios SET estado = 'disponible' WHERE id = 'carro'`);
        sql(
          `UPDATE servicios_zona SET estado = 'disponible' WHERE servicio_id = 'carro' AND zona_id = 'US-FL-MIAMI'`,
        );
        const tarifa = await request.post('/datos/admin/viajes/tarifas', {
          headers: { authorization: `Bearer ${admin.token}` },
          data: {
            servicio: 'carro',
            zona: 'US-FL-MIAMI',
            tarifa: { base: 300, porKm: 120, porMinuto: 25, minimo: 800 },
            dePrueba: true,
            motivo: 'Tarifa de prueba',
          },
        });
        expect(tarifa.ok(), await tarifa.text()).toBe(true);
        sql(
          `UPDATE repartidores SET conectado = 0 WHERE conectado = 1 AND zona_id = 'US-FL-MIAMI'`,
        );
        sql(`DELETE FROM servicio_requisitos WHERE servicio_id = 'carro'`);
        sql(`INSERT INTO repartidores (usuario_id, conectado, lat, lng, ubicacion_en, zona_id) VALUES ('${c}', 0, ${ORIGEN.lat}, ${ORIGEN.lng}, datetime('now'), 'US-FL-MIAMI')
         ON CONFLICT(usuario_id) DO UPDATE SET conectado = 0, lat = excluded.lat, lng = excluded.lng, ubicacion_en = excluded.ubicacion_en, zona_id = excluded.zona_id`);
        sql(`INSERT INTO vehiculos (id, conductor_id, tipo, marca, modelo, color, placa, placa_estado, anio, plazas, estado)
         VALUES ('${v}', '${c}', 'carro', 'Toyota', 'Corolla', 'Gris', 'R${Math.random().toString(36).slice(2, 8).toUpperCase()}', 'FL', 2022, 4, 'aprobado')`);
        for (const d of ['registro', 'seguro'])
          sql(
            `INSERT INTO vehiculo_documentos (id, vehiculo_id, tipo, clave, estado, vence_en) VALUES ('doc-${d}-${c}', '${v}', '${d}', 'doc', 'aprobado', datetime('now', '+1 year'))`,
          );
        sql(`UPDATE repartidores SET vehiculo_activo_id = '${v}' WHERE usuario_id = '${c}'`);
        sql(
          `INSERT INTO habilitaciones (conductor_id, servicio_id, estado, aprobado_por, aprobado_en) VALUES ('${c}', 'carro', 'aprobada', '${admin.usuario.id}', datetime('now'))`,
        );
        sql(
          `INSERT INTO preferencias_servicio (conductor_id, servicio_id, activa) VALUES ('${c}', 'carro', 1)`,
        );
        const { ctx, p } = await abrir(browser, t, en, cond.token, c);

        // ── 1 · DESCONECTADO: todo en gris ──
        await p.goto('/driver');
        await expect(p.getByTestId('conectarme')).toBeVisible({ timeout: 30_000 });
        await sinAnuncio(p, en);
        await letra(p, t);
        await p.waitForTimeout(1500);
        await foto(p, `1-desconectado-${t.nombre}-${idioma}`);
        await expect(p.getByText(nombreGerente(en))).toHaveCount(0);
        await expect(p.getByTestId('inicio-mapa-velo')).toBeVisible();
        // El mapa se ve gris de verdad: en una franja del mapa casi no queda color (las capas del mapa
        // de la web no quedan encima del velo).
        expect(await saturacion(p, t), 'el mapa apagado se ve gris').toBeLessThan(0.07);
        expect(await verdes(p, ZONAS_INICIO), 'desconectado no lleva ni un verde').toEqual([]);
        // La hoja corta deja el mapa a la vista, y el deslizador cabe en ella.
        const hojaOff = (await p.getByTestId('hoja-inicio').boundingBox())!;
        expect(hojaOff.height, 'la hoja corta').toBeLessThanOrEqual(
          t.height * (t.zoom > 1 ? 0.62 : 0.5),
        );
        const deslOff = (await p.getByTestId('conectarme').boundingBox())!;
        expect(deslOff.y + deslOff.height, 'el deslizador cabe en la hoja').toBeLessThanOrEqual(
          hojaOff.y + hojaOff.height + 1,
        );

        // ── 2 · CONECTADO: el deslizador verde vivo ──
        // Ningún viaje de otra prueba queda buscando conductor (la foto de «conectado» va sin oferta).
        sql(
          `UPDATE viajes SET estado = 'cancelado', ultimo_actor = 'cliente', ultima_clave = 'limpieza-' || operacion_id WHERE estado = 'buscando'`,
        );
        sql(
          `UPDATE repartidores SET conectado = 1, ubicacion_en = datetime('now') WHERE usuario_id = '${c}'`,
        );
        await p.reload();
        await expect(p.getByTestId('desconectarme')).toBeVisible({ timeout: 30_000 });
        await sinAnuncio(p, en);
        await letra(p, t);
        await p.waitForTimeout(1500);
        await foto(p, `2-conectado-${t.nombre}-${idioma}`);
        await expect(p.getByText(nombreGerente(en))).toHaveCount(0);
        const fondo = await p
          .getByTestId('desconectarme')
          .evaluate((el) => getComputedStyle(el).backgroundColor);
        expect(fondo, 'el deslizador conectado es verde vivo').toBe('rgb(34, 197, 94)');
        const letraDesl = await p
          .getByTestId('desconectarme')
          .getByText(en ? 'Slide to go offline' : 'Desliza para desconectarte')
          .evaluate((el) => {
            const cs = getComputedStyle(el);
            return `${cs.color} ${cs.fontWeight}`;
          });
        expect(letraDesl, 'letras negras en negrita').toBe('rgb(0, 0, 0) 700');
        const hoja = (await p.getByTestId('hoja-inicio').boundingBox())!;
        for (const pieza of ['driver-estado-conectado', 'meta-del-dia', 'desconectarme']) {
          const caja = (await p.getByTestId(pieza).first().boundingBox())!;
          expect(caja.y + caja.height, `${pieza} cabe en la hoja plegada`).toBeLessThanOrEqual(
            hoja.y + hoja.height + 1,
          );
        }
        await p.getByTestId('hoja-inicio-asa').click();
        await expect
          .poll(async () => (await p.getByTestId('hoja-inicio').boundingBox())!.height)
          .toBeGreaterThan(hoja.height + 40);
        await foto(p, `2b-hoja-subida-${t.nombre}-${idioma}`);
        await p.getByTestId('hoja-inicio-asa').click();
        await expect
          .poll(async () => (await p.getByTestId('hoja-inicio').boundingBox())!.height)
          .toBeLessThanOrEqual(hoja.height + 1);

        // ── 3 · LLEGA UN VIAJE: «Aceptar» verde, justo debajo de «Ganas» ──
        const cli = await registrar(request, en, `cli${id}`);
        sql(`UPDATE usuarios SET rol = 'cliente' WHERE id = '${cli.usuario.id}'`);
        const cot = await request.post('/datos/viajes/cotizar', {
          headers: { authorization: `Bearer ${cli.token}` },
          data: { servicio: 'carro', origen: ORIGEN, destino: DESTINO },
        });
        expect(cot.ok(), await cot.text()).toBe(true);
        const cotizacion = ((await cot.json()) as { cotizacion: { id: string } }).cotizacion;
        const pedido = await request.post('/datos/viajes', {
          headers: { authorization: `Bearer ${cli.token}` },
          data: { cotizacionId: cotizacion.id, metodoPago: 'efectivo' },
        });
        expect(pedido.ok(), await pedido.text()).toBe(true);
        const viajeId = ((await pedido.json()) as { viaje: { id: string } }).viaje.id;
        viajesDeEstaPrueba.push({ op: viajeId, token: cli.token });
        await esperarOferta(p, viajeId, c);
        await p.waitForTimeout(1000);
        await foto(p, `3-oferta-${t.nombre}-${idioma}`);
        const boton = p.getByTestId('oferta-aceptar');
        const estilo = await boton.evaluate((el) => {
          const caja = el.firstElementChild as HTMLElement;
          const cs = getComputedStyle(caja);
          // Con letra grande (zoom) el navegador da el borde dividido entre el zoom: se mide en pantalla.
          const zoom = Number(document.documentElement.style.zoom || 1);
          return `${cs.backgroundColor} ${cs.borderTopColor} ${Math.round(parseFloat(cs.borderTopWidth) * zoom)}px`;
        });
        expect(estilo, '«Aceptar» verde vivo con borde azul de 2 px').toBe(
          'rgb(34, 197, 94) rgb(29, 60, 90) 2px',
        );
        const b = (await boton.boundingBox())!;
        const g = (await p.getByTestId('oferta-viaje-ganancia').boundingBox())!;
        const tarjeta = (await p.getByTestId('oferta-viaje').boundingBox())!;
        expect(b.y, '«Aceptar» debajo de «Ganas»').toBeGreaterThanOrEqual(g.y + g.height - 1);
        expect(b.y - (g.y + g.height), '«Aceptar» JUSTO debajo de «Ganas»').toBeLessThanOrEqual(40);
        expect(
          b.y + b.height / 2,
          '«Aceptar» en el 60 % de arriba de la tarjeta',
        ).toBeLessThanOrEqual(tarjeta.y + tarjeta.height * 0.6 + 1);
        expect(b.y + b.height, '«Aceptar» entero en pantalla').toBeLessThanOrEqual(t.height);
        // Se hunde al presionarlo (sin soltarlo: no acepta el viaje).
        await boton.hover();
        await p.mouse.down();
        await p.waitForTimeout(250);
        const hundido = (await boton.boundingBox())!;
        const canto = await p
          .getByTestId('oferta-aceptar-canto')
          .evaluate((el) => getComputedStyle(el).opacity);
        await foto(p, `3b-aceptar-presionado-${t.nombre}-${idioma}`);
        expect(canto, 'el canto desaparece al presionar').toBe('0');
        expect(hundido.y, 'el botón baja al presionarlo').toBeGreaterThanOrEqual(b.y);
        await p.mouse.move(0, 0);
        await p.mouse.up();
        await ctx.close();
      });
});

for (const idioma of ['es', 'en'] as const)
  test(`Cuenta › «Tu Gerente de Zona» abre su hoja (${idioma})`, async ({ browser, request }) => {
    test.setTimeout(150_000);
    const en = idioma === 'en';
    const t = TAMANOS[2];
    const cond = await registrar(request, en, `cuenta${idioma}`);
    const { ctx, p } = await abrir(browser, t, en, cond.token, cond.usuario.id);
    await p.goto('/driver');
    await expect(p.getByTestId('hoja-inicio')).toBeVisible({ timeout: 30_000 });
    await sinAnuncio(p, en);
    await expect(p.getByText(nombreGerente(en))).toHaveCount(0);
    await p.getByTestId('pestana-cuenta').click();
    await expect(p.getByTestId('cuenta-tu-gerente')).toBeVisible({ timeout: 20_000 });
    await p.getByTestId('cuenta-tu-gerente').click();
    const hoja = p.getByTestId('hoja-tu-gerente');
    await expect(hoja).toBeVisible();
    await expect(hoja.getByText(nombreGerente(en))).toBeVisible();
    await expect(hoja.getByTestId('gerente-llamar')).toBeVisible();
    await expect(hoja.getByTestId('gerente-whatsapp')).toBeVisible();
    await foto(p, `4-cuenta-tu-gerente-375-${idioma}`);
    await hoja.getByTestId('tu-gerente-ver-todo').click();
    await expect(p.getByTestId('tu-gerente')).toBeVisible({ timeout: 20_000 });
    await ctx.close();
  });
