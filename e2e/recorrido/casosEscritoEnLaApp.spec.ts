import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { APIRequestContext, Browser, Page } from '@playwright/test';
import { sinDesbordes } from './desbordes';
import { expect, test } from './fixtures';
import { rutaSuperadmin } from './rutaSuperadmin';
import { sqlLocal as sql } from './sqlLocal';

/**
 * C-CAMILA-SOPORTE-SIN-PERMISO (26 dic 2026, todos los países): la marca «Escrito en la app» de un caso,
 * en las pantallas de verdad. El Gerente abre un caso en «Mis casos»; el equipo lo encuentra en «Casos»
 * con el filtro de los que no llevan marca, lo marca, ve la marca en la ficha y el filtro vacío, y la
 * quita. En escritorio (1280) y en celular (375), en español y en inglés, con los textos exactos.
 * Cada paso deja su captura en la carpeta de la corrida (test-results/), nunca en el repositorio.
 */
const STAGING = Boolean(process.env.RECORRIDO_URL);
test.skip(STAGING, 'solo en esta computadora');
const DATOS = STAGING
  ? null
  : (JSON.parse(readFileSync(join(__dirname, '..', '..', '.recorrido', 'datos.json'), 'utf8')) as {
      clave: string;
    });

const CASOS = {
  es: {
    zona: { id: 'VE-EJEMPLO-CASOS', nombre: 'Ciudad Ejemplo', pais: 'VE', tz: 'America/Caracas' },
    gerente: 'Ana Ejemplo',
    prefijo: '+58424555',
    misCasos: '/es/gerente?vista=casos',
    pide: 'Un conductor no ve su recarga en la app',
    abrir: 'Abrir un caso nuevo',
    estado: 'Estado',
    filtro: 'De «Mis casos», sin marca de la app',
    ver: 'Ver y anotar el caso de Ana Ejemplo',
    marcar:
      'Marcar el caso de Ana Ejemplo como escrito en la app: no sale por las puertas automáticas',
    confirmarMarcar: (c: string) =>
      `¿Marcar el caso ${c} de Ana Ejemplo como escrito en la app? Las sesiones de trabajo dejan de verlo`,
    marcado: (c: string) =>
      `Caso ${c} marcado como escrito en la app. Ya no sale por las puertas automáticas.`,
    pastilla: 'Escrito en la app',
    vacio: 'No queda ningún caso de «Mis casos» sin marca. No hay nada que marcar.',
    quitar: 'Quitar la marca «escrito en la app» del caso de Ana Ejemplo',
    quitada: (c: string) =>
      `Quitamos la marca del caso ${c}. Vuelve a salir por las puertas automáticas.`,
  },
  en: {
    zona: { id: 'US-SAMPLE-CASOS', nombre: 'Sample City', pais: 'US', tz: 'America/Detroit' },
    gerente: 'Alex Sample',
    prefijo: '+1248557',
    misCasos: '/manager?vista=casos',
    pide: 'A driver can’t see their top-up in the app',
    abrir: 'Open a new case',
    estado: 'Status',
    filtro: 'From “My cases,” no app mark',
    ver: 'View and update Alex Sample’s case',
    marcar:
      'Mark Alex Sample’s case as written in the app: it won’t go out through the automated doors',
    confirmarMarcar: (c: string) =>
      `Mark Alex Sample’s case ${c} as written in the app? Work sessions will stop seeing it`,
    marcado: (c: string) =>
      `Case ${c} marked as written in the app. It no longer goes out through the automated doors.`,
    pastilla: 'Written in the app',
    vacio: 'No “My cases” case is left without a mark. There is nothing to mark.',
    quitar: 'Remove the “written in the app” mark from Alex Sample’s case',
    quitada: (c: string) =>
      `We removed the mark from case ${c}. It goes out through the automated doors again.`,
  },
} as const;
type Idioma = keyof typeof CASOS;

// Lo que crea esta prueba no queda para las que siguen en la misma tanda: ni sus ciudades, ni sus Gerentes, ni
// sus casos en el filtro, ni su gente del equipo.
test.afterAll(() => {
  const ids = Object.values(CASOS)
    .map((c) => `'${c.zona.id}'`)
    .join(', ');
  sql(`UPDATE gerentes_zona SET fin_en = datetime('now'), motivo_fin = 'recorrido'
        WHERE zona_id IN (${ids}) AND fin_en IS NULL`);
  sql(`INSERT OR IGNORE INTO casos_soporte_interno (id, caso_id, quien, texto)
       SELECT 'app-mano-' || id, id, 'recorrido', 'De otra corrida' FROM casos_soporte`);
  sql(`UPDATE zonas SET activa = 0 WHERE id IN (${ids})`);
  sql(
    "UPDATE usuarios SET rol = 'cliente' WHERE rol = 'admin' AND correo LIKE 'casos.%@recorrido.test'",
  );
});

/** La ciudad de ejemplo, alguien del equipo y el Gerente de esa ciudad, sin casos de otra corrida. */
async function preparar(request: APIRequestContext, idioma: Idioma) {
  const C = CASOS[idioma];
  const z = C.zona;
  const id = `${Date.now().toString(36)}${idioma}`;
  const sufijo = String(Date.now()).slice(-4);
  let ip = 0;
  const registrar = async (nombre: string, telefono?: string) => {
    const r = await request.post('/datos/cuentas/registro', {
      headers: { 'cf-connecting-ip': `10.96.${Math.floor(Math.random() * 250)}.${++ip}` },
      data: {
        nombre,
        correo: `casos.${ip}.${id}@recorrido.test`,
        clave: DATOS!.clave,
        rol: 'cliente',
        idioma,
        ...(telefono ? { telefono } : {}),
      },
    });
    expect(r.ok(), await r.text()).toBe(true);
    return (await r.json()) as { token: string; usuario: { id: string } };
  };
  sql(`INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa, idioma)
       VALUES ('${z.id}', '${z.nombre}', '${z.pais}', 'USD', '${z.tz}', 12, -72, 15, 1, '${idioma}')`);
  sql(`UPDATE zonas SET activa = 1 WHERE id = '${z.id}'`);
  sql(
    `UPDATE gerentes_zona SET fin_en = datetime('now'), motivo_fin = 'recorrido' WHERE zona_id = '${z.id}' AND fin_en IS NULL`,
  );
  // El filtro mira todas las ciudades: lo que dejó otra corrida en «Mis casos» se da por marcado.
  sql(`INSERT OR IGNORE INTO casos_soporte_interno (id, caso_id, quien, texto)
       SELECT 'app-mano-' || id, id, 'recorrido', 'De otra corrida' FROM casos_soporte`);
  const admin = await registrar('Soporte Divoox');
  sql(`UPDATE usuarios SET rol = 'admin' WHERE id = '${admin.usuario.id}'`);
  const h = { authorization: `Bearer ${admin.token}` };
  const celular = `${C.prefijo}${sufijo}`;
  const gerente = await registrar(C.gerente, celular);
  const nombrado = await request.post('/datos/admin/gerentes-zona', {
    headers: h,
    data: { usuarioId: gerente.usuario.id, zonaId: z.id },
  });
  expect(nombrado.ok(), await nombrado.text()).toBe(true);
  const ruta = await rutaSuperadmin(request, h);
  return { celular, admin: admin.token, casos: `/panel${ruta ? `/${ruta}` : ''}/cases` };
}

/** El Gerente entra con su celular (código de prueba y PIN nuevo) y abre un caso en «Mis casos». */
async function abrirCaso(browser: Browser, idioma: Idioma, celular: string, foto: Foto) {
  const C = CASOS[idioma];
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 } });
  // La sesión queda en las galletas de este contexto: la página ya abre dentro.
  const pedir = async (camino: string, data: Record<string, string>) => {
    const r = await ctx.request.post(camino, { data });
    expect(r.ok(), await r.text()).toBe(true);
    return (await r.json()) as { codigoPrueba?: string };
  };
  const { codigoPrueba } = await pedir('/datos/agent/login/phone', { telefono: celular });
  expect(codigoPrueba, 'el servidor local da el código de prueba').toBeTruthy();
  await pedir('/datos/agent/verify', { codigo: codigoPrueba! });
  await pedir('/datos/agent/pin', { pin: '4826' });
  const p = await ctx.newPage();
  await p.goto(C.misCasos);
  const caja = p.getByTestId('mis-casos-preguntar');
  await caja.locator('textarea').fill(C.pide);
  await caja.getByRole('button', { name: C.abrir }).click();
  const respuesta = p.getByTestId('camila-respuesta');
  await expect(respuesta).toContainText(/C-\d+/, { timeout: 30_000 });
  const caso = /C-\d+/.exec(await respuesta.innerText())![0];
  await foto(p, 'mis-casos');
  await ctx.close();
  return caso;
}

type Foto = (p: Page, paso: string) => Promise<unknown>;

for (const idioma of ['es', 'en'] as const) {
  test(`«Casos»: la marca «Escrito en la app» de punta a punta (${idioma})`, async ({
    browser,
    request,
  }, info) => {
    test.setTimeout(180_000);
    const C = CASOS[idioma];
    const fotoDe =
      (ancho: number): Foto =>
      (p, paso) =>
        p.screenshot({ path: info.outputPath(`${paso}-${idioma}-${ancho}.png`), fullPage: true });
    const { celular, admin, casos } = await preparar(request, idioma);
    const caso = await abrirCaso(browser, idioma, celular, fotoDe(375));

    for (const ancho of [1280, 375])
      await test.step(`el equipo, a ${ancho} px`, async () => {
        const foto = fotoDe(ancho);
        const ctx = await browser.newContext({
          viewport: { width: ancho, height: ancho === 375 ? 812 : 900 },
        });
        await ctx.addCookies([
          { name: 'tumbite_sesion', value: admin, domain: 'localhost', path: '/' },
        ]);
        await ctx.addInitScript((i) => localStorage.setItem('tumbite.idioma', i), idioma);
        const p = await ctx.newPage();
        const preguntas: string[] = [];
        p.on('dialog', (d) => {
          preguntas.push(d.message());
          void d.accept();
        });
        const aviso = (texto: string) => p.getByRole('status').filter({ hasText: texto });
        // Espera a las letras de la app antes de medir.
        const cabe = (donde: string, raiz = '.casos-panel') =>
          sinDesbordes(p, `${donde}, ${ancho} px`, raiz);
        const LISTA = '[data-testid="casos"]';
        /** «Casos» con el filtro de los de «Mis casos» sin marca, ya leído del servidor. */
        const filtrar = async () => {
          await p.goto(casos);
          await Promise.all([
            p.waitForResponse((r) => r.url().endsWith('/casos-soporte?estado=sin_origen')),
            p.getByLabel(C.estado, { exact: true }).selectOption({ label: C.filtro }),
          ]);
        };

        await filtrar();
        await expect(p.getByTestId(`caso-${caso}`)).toBeVisible();
        await cabe('el filtro', LISTA);
        await foto(p, '1-filtro');

        await p.getByRole('button', { name: C.ver }).click();
        const marcar = p.getByRole('button', { name: C.marcar, exact: true });
        await expect(marcar).toBeVisible();
        await expect(p.getByTestId('caso-de-la-app')).toHaveCount(0);
        await cabe('la ficha sin marca');
        await foto(p, '2-ficha');

        await marcar.click();
        await expect(aviso(C.marcado(caso))).toBeVisible();
        expect(preguntas).toHaveLength(1);
        expect(preguntas[0]).toContain(C.confirmarMarcar(caso));
        await expect(p.getByTestId('caso-de-la-app')).toHaveText(C.pastilla);
        await expect(p.getByRole('button', { name: C.quitar, exact: true })).toBeVisible();
        await cabe('la ficha marcada');
        await foto(p, '3-marcado');

        await filtrar();
        await expect(p.getByText(C.vacio)).toBeVisible();
        await expect(p.getByTestId(`caso-${caso}`)).toHaveCount(0);
        await cabe('el filtro vacío', LISTA);
        await foto(p, '4-filtro-vacio');

        await p.goto(`${casos}/${caso}`);
        await p.getByRole('button', { name: C.quitar, exact: true }).click();
        await expect(aviso(C.quitada(caso))).toBeVisible();
        await expect(p.getByTestId('caso-de-la-app')).toHaveCount(0);
        await expect(marcar).toBeVisible();
        await foto(p, '5-marca-quitada');
        await ctx.close();
      });
  });
}
