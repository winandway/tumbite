import { mkdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { type Page, expect, test } from './fixtures';

/**
 * C-OFERTA-BOTON-FIJO (Richard por Gerencia, 17 dic 2026) — todos los países, Driver. Con la letra
 * del sistema al doble (un teléfono de una persona mayor) el botón «Aceptar viaje» quedaba cortado
 * abajo: el título, «Ganas» y el aviso de efectivo eran fijos y empujaban la hoja fuera de la
 * pantalla. Como DiDi: Aceptar y Rechazar quedan fijos al pie, enteros, en el mismo lugar y con el
 * mismo aspecto; lo de arriba se desplaza dentro de la hoja cuando no cabe, y el título y el aviso de
 * efectivo crecen hasta 1,3 veces como mucho.
 *
 * La web no tiene letra del sistema: la prueba la imita con el tope de cada texto, el mismo que usa
 * el teléfono (`data-tope-letra`, que pone el `Text` de @tumbite/movil). Con la letra normal la
 * pantalla queda idéntica: la cuida la prueba visual (driver-tercero-oferta).
 *
 * En ROJO antes del arreglo: el botón terminaba por debajo del borde de la pantalla.
 */
const RAIZ = join(__dirname, '..', '..');
const STAGING = Boolean(process.env.RECORRIDO_URL);
test.skip(STAGING, 'solo en esta computadora');
const DATOS = STAGING
  ? null
  : (JSON.parse(readFileSync(join(RAIZ, '.recorrido', 'datos.json'), 'utf8')) as {
      clave: string;
    });
/** Con CAPTURAS_LETRA=1, las fotos para Gerencia (no corre en la nube). */
const ENTREGA = process.env.CAPTURAS_LETRA
  ? join(homedir(), 'Documents', 'Entregas', 'Divoox', 'oferta-sector')
  : null;

/**
 * El teléfono de una persona mayor: un Android de 1080 × 2400 con la pantalla del sistema en grande
 * (densidad 525) deja 329 × 609 puntos; es lo que se midió en el emulador el 16 dic.
 */
const PANTALLA = { width: 329, height: 609 };

const OFERTA = {
  operacionId: 'op-letra-grande',
  vehiculoId: 'veh',
  servicioId: 'moto',
  gananciaCentavos: 300,
  comisionDivoox: 0,
  moneda: 'USD',
  origen: 'Av. Bolívar, El Vigía 5145, Mérida',
  destino: 'Av. Don Pepe Rojas, El Vigía 5145, Mérida',
  origenPunto: { lat: 8.6197, lng: -71.6497 },
  destinoPunto: { lat: 8.6342, lng: -71.6611 },
  origenSector: { ciudad: 'El Vigía', sector: 'Centro' },
  destinoSector: { ciudad: 'El Vigía', sector: 'Barrio Bolívar' },
  recogidaM: 900,
  viajeM: 2400,
  viajeS: 480,
  metodoPago: 'efectivo',
  regaloDivoox: 0,
  saldoDivoox: 0,
  enMano: null,
  partes: null,
};

/**
 * La oferta de efectivo de El Vigía completa: lo que cobra en mano en dólares y bolívares, la cuenta
 * de la tarifa y el aviso de viaje largo (más de 20 km). Es la que más alto ocupa.
 */
const CASOS = [
  { nombre: 'corta', extra: {} },
  {
    nombre: 'completa',
    extra: {
      viajeM: 24_000,
      enMano: {
        monto: 300,
        moneda: 'USD',
        local: { moneda: 'VES', monto: 78_000, tasa: 260, fecha: '2026-12-16' },
        sinTasa: false,
      },
    },
  },
] as const;

/**
 * La letra grande del sistema: cada texto crece `escala` veces, sin pasar de su tope. Primero se leen
 * todos los tamaños y después se aplican, para no sumar crecimientos de textos anidados.
 */
async function letraDelSistema(p: Page, escala: number) {
  // Sin la marca del tope, la imitación no haría crecer nada y la prueba pasaría sin medir.
  expect(await p.locator('[data-tope-letra]').count(), 'textos con su tope').toBeGreaterThan(5);
  await p.evaluate((f) => {
    const medidas = [...document.querySelectorAll<HTMLElement>('body *')].map((el) => {
      const marca = el.closest<HTMLElement>('[data-tope-letra]');
      const tope = marca ? Number(marca.dataset.topeLetra) : 1;
      const cs = getComputedStyle(el);
      return { el, crece: Math.min(f, tope), letra: parseFloat(cs.fontSize), linea: cs.lineHeight };
    });
    for (const { el, crece, letra, linea } of medidas) {
      if (crece <= 1) continue;
      el.style.fontSize = `${letra * crece}px`;
      if (linea.endsWith('px')) el.style.lineHeight = `${parseFloat(linea) * crece}px`;
    }
  }, escala);
  await p.waitForTimeout(500);
}

async function entera(p: Page, testID: string) {
  const caja = await p.getByTestId(testID).first().boundingBox();
  expect(caja, `${testID} en pantalla`).not.toBeNull();
  expect(caja!.y, `${testID} empieza dentro de la pantalla`).toBeGreaterThanOrEqual(0);
  expect(caja!.y + caja!.height, `${testID} entero, sin cortarse abajo`).toBeLessThanOrEqual(
    PANTALLA.height + 0.5,
  );
}

for (const caso of CASOS)
  for (const escala of [1, 2])
    test(`C-OFERTA-BOTON-FIJO: Aceptar viaje entero, oferta ${caso.nombre}, letra al ${escala * 100} %`, async ({
      browser,
      request,
    }) => {
      test.setTimeout(120_000);
      const r = await request.post('/datos/cuentas/registro', {
        headers: {
          'cf-connecting-ip': `10.71.${Math.floor(Math.random() * 250)}.${escala * 10 + caso.nombre.length}`,
        },
        data: {
          nombre: 'Carlos Rivera',
          correo: `letra.${caso.nombre}.${escala}.${Date.now().toString(36)}@recorrido.test`,
          clave: DATOS!.clave,
          rol: 'repartidor',
          idioma: 'es',
        },
      });
      expect(r.ok(), await r.text()).toBe(true);
      const d = (await r.json()) as { token: string; usuario: { id: string } };
      const ctx = await browser.newContext({
        viewport: PANTALLA,
        deviceScaleFactor: 3,
        isMobile: true,
        hasTouch: true,
        locale: 'es-US',
      });
      await ctx.addInitScript(
        ([pase, id]) => {
          localStorage.setItem('tumbite.idioma', 'es');
          localStorage.setItem('tumbite.sesion', pase as string);
          localStorage.setItem(`divoox.permisos.${id as string}`, '1');
        },
        [d.token, d.usuario.id] as const,
      );
      const p = await ctx.newPage();
      await p.route('**/datos/repartidor/estado', async (x) => {
        const real = await x.fetch();
        const json = (await real.json()) as Record<string, unknown>;
        return x.fulfill({ json: { ...json, conectado: true, activo: null } });
      });
      await p.route('**/datos/repartidor/ofertas', (x) => x.fulfill({ json: { ofertas: [] } }));
      await p.route('**/datos/conductor/operaciones/actual', (x) =>
        x.fulfill({ json: { operacion: null } }),
      );
      await p.route('**/datos/conductor/operaciones/ofertas', (x) =>
        x.fulfill({
          json: {
            ofertas: [
              {
                ...OFERTA,
                ...caso.extra,
                expiraEn: new Date(Date.now() + 35_000).toISOString(),
                segundosRestantes: 35,
                segundosTotales: 35,
              },
            ],
          },
        }),
      );
      await p.goto('/driver');
      await expect(p.getByTestId('oferta-viaje')).toBeVisible({ timeout: 45_000 });
      await p.evaluate(() => document.fonts.ready.then(() => true));
      await letraDelSistema(p, escala);

      // El botón, entero y donde siempre: al pie de la hoja.
      await entera(p, 'oferta-aceptar');
      await entera(p, 'oferta-rechazar');
      // Lo que gana se ve sin tocar nada.
      await entera(p, 'oferta-viaje-ganancia');
      // La ruta se alcanza desplazando dentro de la hoja, y no tapa el botón.
      const recoger = p.getByText('Recoger: El Vigía · Centro');
      await recoger.scrollIntoViewIfNeeded();
      await expect(recoger).toBeInViewport();
      const ruta = await recoger.boundingBox();
      const boton = await p.getByTestId('oferta-aceptar').boundingBox();
      expect(ruta!.y + ruta!.height, 'la ruta queda encima del botón').toBeLessThanOrEqual(
        boton!.y,
      );
      await entera(p, 'oferta-aceptar');

      if (ENTREGA) {
        mkdirSync(ENTREGA, { recursive: true });
        // La foto, como la ve el conductor al llegar la oferta: la hoja arriba y sin el marco de foco
        // que solo dibuja la web.
        await p.getByTestId('oferta-viaje-medio').evaluate((el) => {
          el.scrollTop = 0;
          (document.activeElement as HTMLElement | null)?.blur();
        });
        await p.waitForTimeout(300);
        await p.screenshot({
          path: join(ENTREGA, `oferta-letra-${escala * 100}-${caso.nombre}-es.png`),
        });
      }
      await ctx.close();
    });
