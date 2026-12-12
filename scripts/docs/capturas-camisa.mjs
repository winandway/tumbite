// C-CAMISA-OFICIAL (12 dic 2026): las capturas reales de la sección «Camisa oficial Divoox» del centro
// de marca, para su guía de Docs y para la revisión: de frente, de espalda (pasándole el mouse) y en el
// celular (tocándola), en español y en inglés. De paso comprueba que la camisa voltea con el mouse, con
// el dedo y con el botón, y que con «reducir movimiento» cambia de lado sin girar.
// Antes: el panel corriendo (npm run dev -w @tumbite/panel) y los archivos de la camisa a mano en
// /media/marca/ (en vivo salen del almacén; en esta computadora, una copia de .marca-kit/ en
// apps/panel/public/media/marca/, que no se guarda en git).
// Uso: node scripts/docs/capturas-camisa.mjs [http://localhost:5173]
import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const raiz = join(import.meta.dirname, '..', '..');
const base = process.argv[2] ?? 'http://localhost:5173';
const originales = join(raiz, 'docs', 'capturas', 'camisa');
const publicas = join(raiz, 'apps', 'panel', 'public', 'docs');
mkdirSync(originales, { recursive: true });

const navegador = await chromium.launch();
const afirmar = (ok, que) => {
  if (!ok) throw new Error(`No se cumple: ${que}`);
  console.log(`  bien: ${que}`);
};

async function abrir(idioma, opciones) {
  const contexto = await navegador.newContext({ deviceScaleFactor: 2, ...opciones });
  const pagina = await contexto.newPage();
  await pagina.goto(`${base}${idioma === 'es' ? '/es/brand' : '/brand'}`);
  await pagina.waitForSelector('[data-testid="marca-camisa"]');
  await pagina.waitForFunction(() =>
    [...globalThis.document.querySelectorAll('.camisa-cara')].every((i) => i.naturalWidth > 0),
  );
  return { contexto, pagina };
}

const lado = (pagina) => pagina.getAttribute('[data-testid="camisa-escena"]', 'data-lado');

async function foto(pagina, nombre, ancho) {
  const caja = await pagina.locator('[data-testid="marca-camisa"]').boundingBox();
  const y = await pagina.evaluate(() => globalThis.scrollY);
  const png = join(originales, `${nombre}.png`);
  await pagina.screenshot({
    path: png,
    fullPage: true,
    clip: { x: 0, y: caja.y + y - 16, width: caja.x * 2 + caja.width, height: caja.height + 32 },
  });
  // Sin ancho, la captura queda solo como original (para la revisión): no entra a Docs.
  if (ancho)
    execFileSync('cwebp', [
      '-quiet',
      // Calidad 55 con el método lento: el paquete del sitio tiene tope (C-PAQUETE-DIETA)
      // y a la vista no se distingue de la 82.
      '-q',
      '55',
      '-m',
      '6',
      '-resize',
      String(ancho),
      '0',
      png,
      '-o',
      join(publicas, `${nombre}.webp`),
    ]);
  console.log(`  captura: ${nombre}`);
}

for (const idioma of ['es', 'en']) {
  console.log(`${idioma} · computadora`);
  const pc = await abrir(idioma, { viewport: { width: 1280, height: 900 } });
  afirmar((await lado(pc.pagina)) === 'frente', 'la camisa arranca de frente');
  await foto(pc.pagina, `camisa-oficial-frente-${idioma}`, 1000);
  await pc.pagina.hover('[data-testid="camisa-escena"]');
  await pc.pagina.waitForTimeout(900);
  afirmar((await lado(pc.pagina)) === 'espalda', 'al pasar el mouse se ve la espalda');
  await foto(pc.pagina, `camisa-oficial-espalda-${idioma}`, 1000);
  await pc.pagina.mouse.move(5, 5);
  await pc.pagina.waitForTimeout(900);
  afirmar((await lado(pc.pagina)) === 'frente', 'al quitar el mouse vuelve al frente');
  // Con el teclado: se llega al botón con Tab y se voltea con Enter.
  await pc.pagina.focus('[data-testid="camisa-voltear"]');
  await pc.pagina.keyboard.press('Enter');
  afirmar((await lado(pc.pagina)) === 'espalda', 'el botón «Ver espalda» voltea con el teclado');
  await pc.contexto.close();

  console.log(`${idioma} · celular (375 px)`);
  const cel = await abrir(idioma, {
    viewport: { width: 375, height: 812 },
    hasTouch: true,
    isMobile: true,
  });
  afirmar(
    await cel.pagina.evaluate(
      () => globalThis.document.documentElement.scrollWidth <= globalThis.innerWidth,
    ),
    'a 375 px nada se sale de la pantalla',
  );
  await foto(cel.pagina, `camisa-oficial-celular-frente-${idioma}`);
  await cel.pagina.tap('[data-testid="camisa-escena"]');
  await cel.pagina.waitForTimeout(900);
  afirmar((await lado(cel.pagina)) === 'espalda', 'al tocar la camisa se ve la espalda');
  await foto(cel.pagina, `camisa-oficial-celular-espalda-${idioma}`, 440);
  await cel.pagina.tap('[data-testid="camisa-escena"]');
  afirmar((await lado(cel.pagina)) === 'frente', 'al tocarla otra vez vuelve al frente');
  await cel.contexto.close();

  const quieta = await abrir(idioma, {
    viewport: { width: 1280, height: 900 },
    reducedMotion: 'reduce',
  });
  await quieta.pagina.click('[data-testid="camisa-voltear"]');
  const estado = await quieta.pagina.evaluate(() => {
    const d = globalThis.document;
    const estilo = (s) => globalThis.getComputedStyle(d.querySelector(s));
    return {
      giro: estilo('.camisa-giro').transform,
      frente: estilo('.camisa-cara:not(.camisa-cara-espalda)').visibility,
      espalda: estilo('.camisa-cara-espalda').visibility,
    };
  });
  afirmar(
    estado.giro === 'none' && estado.frente === 'hidden' && estado.espalda === 'visible',
    'con «reducir movimiento» cambia de lado sin girar',
  );
  await quieta.contexto.close();
}
await navegador.close();
