import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { VERSION_AVISO_IA_FOTOS } from '../../packages/compartido/src/avisoIaVersion';
import { type Browser, conArranqueDeVerdad, expect, test } from './fixtures';
import { menuDriverCargado } from './deslizar';

/**
 * C-BASE-CARGA (18 dic 2026): Driver de verdad con el arranque de verdad. El arnés de las demás pruebas
 * contesta el arranque como un servidor sin esa ruta (cada prueba manda en sus rutas sueltas); aquí no:
 * Driver abre con UN arranque y el aviso de IA sale de ahí.
 *  - Quien ya aceptó el aviso entra directo al inicio (el mapa y su hoja), sin la pantalla del aviso.
 *  - Quien no lo aceptó ve el aviso (y no se queda esperando en otra pantalla).
 * Todos los países.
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
const MIAMI = { latitude: 25.7617, longitude: -80.1918 };

type Arranque = {
  rutas: Record<string, { estado: number; datos: Record<string, unknown> | null }>;
};

async function abrirDriver(browser: Browser, sesion: { token: string; id: string }) {
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    locale: 'es-US',
    baseURL: DATOS!.url,
    geolocation: MIAMI,
    permissions: ['geolocation'],
  });
  conArranqueDeVerdad(ctx);
  await ctx.addInitScript(
    ([pase, id]) => {
      localStorage.setItem('tumbite.idioma', 'es');
      localStorage.setItem('tumbite.sesion', pase as string);
      localStorage.setItem(`divoox.permisos.${id as string}`, '1');
    },
    [sesion.token, sesion.id] as const,
  );
  const p = await ctx.newPage();
  const arranques: Arranque[] = [];
  p.on('response', (r) => {
    if (/\/datos\/(conductor|driver)\/arranque\?/.test(r.url()) && r.ok())
      void r
        .json()
        .then((j: Arranque) => arranques.push(j))
        .catch(() => undefined);
  });
  return { ctx, p, arranques };
}

const verificacionDe = (a: Arranque[]) =>
  a
    .flatMap((x) => Object.entries(x.rutas))
    .find(([ruta]) => ruta.startsWith('/datos/conductor/verificacion'))?.[1];

for (const acepto of [true, false])
  test(`Driver con el arranque de verdad: ${acepto ? 'ya aceptó el aviso de IA, entra al inicio' : 'sin aceptar el aviso, lo ve'}`, async ({
    browser,
    request,
  }) => {
    test.setTimeout(120_000);
    const id = `${Date.now().toString(36)}${acepto ? 'si' : 'no'}`;
    const r = await request.post('/datos/cuentas/registro', {
      headers: { 'cf-connecting-ip': `10.95.${Math.floor(Math.random() * 250)}.${acepto ? 1 : 2}` },
      data: {
        nombre: 'Carlos Rivera',
        correo: `arranque.${id}@recorrido.test`,
        clave: DATOS!.clave,
        rol: 'repartidor',
      },
    });
    expect(r.ok(), await r.text()).toBe(true);
    const c = (await r.json()) as { token: string; usuario: { id: string } };
    if (acepto) {
      const a = await request.post('/datos/conductor/aviso-ia', {
        headers: { authorization: `Bearer ${c.token}` },
        data: { acepto: true, plataforma: 'web', desde: 'aviso', aviso: VERSION_AVISO_IA_FOTOS },
      });
      expect(a.ok(), await a.text()).toBe(true);
    }
    const { ctx, p, arranques } = await abrirDriver(browser, { token: c.token, id: c.usuario.id });
    await p.goto('/driver');
    if (acepto) {
      await expect(p.getByTestId('hoja-inicio')).toBeVisible({ timeout: 45_000 });
      await menuDriverCargado(p);
      await expect(p.getByTestId('aviso-ia')).toHaveCount(0);
    } else {
      await expect(p.getByTestId('aviso-ia')).toBeVisible({ timeout: 45_000 });
    }
    // El aviso salió del arranque de verdad, con lo que dice el servidor de esta cuenta.
    await expect.poll(() => verificacionDe(arranques)?.estado, { timeout: 15_000 }).toBe(200);
    expect(verificacionDe(arranques)?.datos?.avisoIaPendiente).toBe(!acepto);
    await ctx.close();
  });
