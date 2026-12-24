import { mkdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import type { Locator } from '@playwright/test';
import { expect, test } from './fixtures';
import { rutaSuperadmin } from './rutaSuperadmin';
import { sqlLocal } from './sqlLocal';

/**
 * C-CAMILA-PROBLEMAS (24 dic 2026) en el navegador y solo en esta computadora: la pestaña «Problemas
 * repetidos» del buzón de Camila en el superadmin. Tres problemas de ejemplo (inventados): uno muy
 * repetido que toca dinero (marcado, sin botones), uno con la solución por aprobar y uno que Camila
 * ya usa. El equipo corrige y aprueba, apaga una solución y apaga todo el aprendizaje.
 * En español con Venezuela y en inglés con Estados Unidos (C-CAPTURAS-POR-IDIOMA).
 * Con CAPTURAS=1 guarda las capturas de la ayuda interna en la carpeta privada (nunca en el repo):
 * camila-problemas, camila-problemas-aprobar y camila-problemas-rojo, en -es y -en.
 */
const RAIZ = join(__dirname, '..', '..');
const STAGING = Boolean(process.env.RECORRIDO_URL);
const DATOS = STAGING
  ? null
  : (JSON.parse(readFileSync(join(RAIZ, '.recorrido', 'datos.json'), 'utf8')) as {
      url: string;
      clave: string;
    });
test.skip(STAGING, 'solo en esta computadora');
const CAPTURAS = process.env.CAPTURAS === '1';
const PRIVADA = join(homedir(), 'Divoox-privado', 'ayuda-interna');
const ORIGINALES = join(PRIVADA, 'originales', 'camila');
const WEBP = join(PRIVADA, 'capturas');
if (CAPTURAS) {
  mkdirSync(ORIGINALES, { recursive: true });
  mkdirSync(WEBP, { recursive: true });
}
async function capturar(donde: Locator, nombre: string) {
  if (!CAPTURAS) return;
  const png = await donde.screenshot({ path: join(ORIGINALES, `${nombre}.png`) });
  await sharp(png)
    .webp({ quality: 86 })
    .toFile(join(WEBP, `${nombre}.webp`));
}

const TEXTOS = {
  es: {
    pais: 'VE',
    paisNombre: 'Venezuela',
    equipo: 'Soporte Divoox',
    pestana: 'Problemas repetidos',
    conductores: 'Conductores',
    clientes: 'Clientes',
    rojo: 'es un fallo del producto',
    porAprobar: 'Solución por aprobar',
    usando: 'Camila la está usando',
    apagada: 'Apagada',
    casilla: 'Lo que contesta Camila, en español',
    aprobar: (t: string) => `Aprobar la solución de «${t}»`,
    apagarUna: (t: string) => `Apagar la solución de «${t}»`,
    aprobada: 'Solución aprobada. Camila ya la usa.',
    apagarTodo: 'Apagar el aprendizaje de soluciones',
    encenderTodo: 'Encender el aprendizaje de soluciones',
    apagado: 'Aprendizaje de soluciones: apagado',
    corregida:
      'Abre Ajustes en tu celular, entra a Notificaciones, elige Divoox Driver y activa el sonido. Después toca «Probar timbre» en la app.',
  },
  en: {
    pais: 'US',
    paisNombre: 'United States',
    equipo: 'Divoox Support',
    pestana: 'Repeated problems',
    conductores: 'Drivers',
    clientes: 'Customers',
    rojo: 'this is a product problem',
    porAprobar: 'Solution to approve',
    usando: 'Camila is using it',
    apagada: 'Off',
    casilla: 'What Camila answers, in English',
    aprobar: (t: string) => `Approve the solution for “${t}”`,
    apagarUna: (t: string) => `Turn off the solution for “${t}”`,
    aprobada: 'Solution approved. Camila is using it now.',
    apagarTodo: 'Turn solution learning off',
    encenderTodo: 'Turn solution learning on',
    apagado: 'Solution learning: off',
    corregida:
      'Open Settings on your phone, go to Notifications, choose Divoox Driver and turn the sound on. Then tap “Test ring” in the app.',
  },
} as const;

const PROBLEMAS = [
  {
    clave: 'recarga',
    papel: 'conductor',
    es: 'La recarga no aparece en el saldo',
    en: 'The top-up does not show in the balance',
    frases: 'recarga no aparece,no aparece el saldo',
    sensible: 1,
    veces: 14,
    cuentas: 9,
    confirmados: 2,
    presuntos: 6,
    estado: 'sin',
    respuestaEs: '',
    respuestaEn: '',
    fuente: '',
    usos: 0,
  },
  {
    clave: 'sonido',
    papel: 'conductor',
    es: 'La oferta de viaje no suena',
    en: 'The ride offer does not ring',
    frases: 'no suena la oferta,no escucho la oferta,offer does not ring,no sound on offers',
    sensible: 0,
    veces: 8,
    cuentas: 6,
    confirmados: 4,
    presuntos: 2,
    estado: 'propuesta',
    respuestaEs:
      'Abre Ajustes en tu celular, entra a Notificaciones y activa el sonido de Divoox Driver.',
    respuestaEn:
      'Open Settings on your phone, go to Notifications and turn on Divoox Driver sound.',
    fuente: 'whatsapp',
    usos: 0,
  },
  {
    clave: 'mapa',
    papel: 'cliente',
    es: 'El mapa se queda en blanco',
    en: 'The map stays blank',
    frases: 'mapa en blanco,no carga el mapa,map is blank,map not loading',
    sensible: 0,
    veces: 5,
    cuentas: 4,
    confirmados: 3,
    presuntos: 1,
    estado: 'aprobada',
    respuestaEs: 'Cierra la app por completo y vuelve a abrirla con la ubicación encendida.',
    respuestaEn: 'Close the app completely and open it again with location turned on.',
    fuente: 'correo',
    usos: 7,
  },
] as const;

for (const idioma of ['es', 'en'] as const) {
  test(`Camila · problemas repetidos en el superadmin (${idioma})`, async ({
    browser,
    request,
  }) => {
    test.setTimeout(180_000);
    const T = TEXTOS[idioma];
    const id = `${Date.now().toString(36)}${idioma}`;
    const r = await request.post('/datos/cuentas/registro', {
      headers: { 'cf-connecting-ip': `10.97.${Math.floor(Math.random() * 250)}.7` },
      data: {
        nombre: T.equipo,
        correo: `camila.problemas.${id}@recorrido.test`,
        clave: DATOS!.clave,
        rol: 'cliente',
        idioma,
      },
    });
    expect(r.ok(), await r.text()).toBe(true);
    const admin = (await r.json()) as { token: string; usuario: { id: string } };
    sqlLocal(`UPDATE usuarios SET rol = 'admin' WHERE id = '${admin.usuario.id}'`);
    // Tres problemas inventados del país de este idioma; los del otro idioma se quitan de la vista.
    sqlLocal('DELETE FROM camila_problema_casos');
    sqlLocal('DELETE FROM camila_problemas');
    sqlLocal(
      `INSERT OR REPLACE INTO config (clave, valor) VALUES ('camila_problemas', '${JSON.stringify({
        apagado: false,
        analizados: 312,
        problemas: 141,
        ultima: new Date().toISOString(),
        esperando: '',
      })}')`,
    );
    for (const p of PROBLEMAS) {
      const pid = `rec-${p.clave}-${idioma}`;
      const fuente = p.fuente ? `${p.fuente} · ' || date('now', '-6 days') || '` : '';
      sqlLocal(
        `INSERT INTO camila_problemas (id, tema, pais, papel, titulo_es, titulo_en, frases, sensible, veces, cuentas,
            confirmados, presuntos, primera_vez, ultima_vez, estado, respuesta_es, respuesta_en, fuente, usos)
         VALUES ('${pid}', '${p.clave}', '${T.pais}', '${p.papel}', '${p.es}', '${p.en}', '${p.frases}', ${p.sensible},
            ${p.veces}, ${p.cuentas}, ${p.confirmados}, ${p.presuntos}, date('now', '-40 days'), date('now', '-1 days'),
            '${p.estado}', '${p.respuestaEs}', '${p.respuestaEn}', '${fuente}', ${p.usos})`,
      );
      // Cinco de la última semana y dos de la anterior: sigue creciendo.
      for (let i = 0; i < 7; i++)
        sqlLocal(
          `INSERT INTO camila_problema_casos (fuente, origen_id, problema_id, cuenta, resuelto, dia)
           VALUES ('caso', '${pid}-${i}', '${pid}', ${i + 1}, 'confirmado', date('now', '-${i < 5 ? i + 1 : i + 6} days'))`,
        );
    }

    const ruta = await rutaSuperadmin(request, {
      authorization: `Bearer ${admin.token}`,
      'x-idioma': idioma,
    });
    const panel = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    await panel.addCookies([
      { name: 'tumbite_sesion', value: admin.token, domain: 'localhost', path: '/' },
    ]);
    await panel.addInitScript((idi) => localStorage.setItem('tumbite.idioma', idi), idioma);
    const sp = await panel.newPage();
    await sp.goto(`${DATOS!.url}/panel/${ruta ? `${ruta}/` : ''}camila?view=problemas`);
    const lista = sp.getByTestId('camila-problemas-lista');
    await expect(lista).toBeVisible({ timeout: 30_000 });
    await expect(sp.getByRole('tab', { name: T.pestana })).toHaveAttribute('aria-selected', 'true');

    // Lo muy repetido y sin solución va primero, marcado, y no se puede aprobar (toca dinero).
    const tarjetas = lista.locator('[data-caso]');
    await expect(tarjetas).toHaveCount(3);
    const rojo = sp.getByTestId(`camila-problema-rec-recarga-${idioma}`);
    await expect(tarjetas.first()).toHaveAttribute(
      'data-testid',
      `camila-problema-rec-recarga-${idioma}`,
    );
    await expect(rojo).toContainText(T.rojo);
    await expect(rojo).toContainText(`${T.paisNombre} · ${T.conductores}`);
    await expect(rojo.getByRole('button')).toHaveCount(0);
    await expect(rojo.getByRole('textbox')).toHaveCount(0);
    const sobra = await sp.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(sobra).toBeLessThanOrEqual(0);
    // La pantalla tal como se ve al abrir la pestaña (la barra de arriba es fija).
    if (CAPTURAS) {
      await sp.getByTestId('super-camila').scrollIntoViewIfNeeded();
      await sp.evaluate(() => window.scrollTo(0, 0));
      const png = await sp.screenshot({ path: join(ORIGINALES, `camila-problemas-${idioma}.png`) });
      await sharp(png)
        .webp({ quality: 86 })
        .toFile(join(WEBP, `camila-problemas-${idioma}.webp`));
    }
    await capturar(rojo, `camila-problemas-rojo-${idioma}`);

    // Corregir y aprobar: el botón dice de qué problema es.
    const titulo = PROBLEMAS[1][idioma];
    const sonido = sp.getByTestId(`camila-problema-rec-sonido-${idioma}`);
    await expect(sonido).toContainText(T.porAprobar);
    await sonido.getByLabel(T.casilla).fill(T.corregida);
    await capturar(sonido, `camila-problemas-aprobar-${idioma}`);
    await sonido.getByRole('button', { name: T.aprobar(titulo) }).click();
    await expect(sp.getByRole('status')).toContainText(T.aprobada, { timeout: 30_000 });
    await expect(sonido).toContainText(T.usando);

    // Apagar una solución y, después, todo el aprendizaje.
    const mapa = sp.getByTestId(`camila-problema-rec-mapa-${idioma}`);
    await expect(mapa).toContainText(`${T.paisNombre} · ${T.clientes}`);
    await mapa.getByRole('button', { name: T.apagarUna(PROBLEMAS[2][idioma]) }).click();
    await expect(mapa).toContainText(T.apagada, { timeout: 30_000 });
    await sp.getByRole('button', { name: T.apagarTodo }).click();
    await expect(sp.getByTestId('camila-problemas-resumen')).toContainText(T.apagado, {
      timeout: 30_000,
    });
    await sp.getByRole('button', { name: T.encenderTodo }).click();
    await expect(sp.getByRole('button', { name: T.apagarTodo })).toBeVisible({ timeout: 30_000 });
    await panel.close();
  });
}
