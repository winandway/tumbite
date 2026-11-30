import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

/**
 * Candado C-FRANJA-NO-TAPA (30 nov 2026). La franja «Abrir en la app» (C-ENLACES-ABREN-APP) queda fija
 * arriba en el navegador de Android. Las ventanas de la app web (el selector «¿Dónde vives?», hojas,
 * avisos) también se dibujan fijas arriba: la franja les tapaba el botón de volver o cerrar y nadie
 * podía salir (el recorrido completo de un pedido se trababa ahí 15 minutos). Mientras haya una ventana
 * abierta, la franja se esconde; al cerrarla, vuelve.
 */
const guion = readFileSync(join(__dirname, '..', 'public', 'abrir-app.js'), 'utf8');
const UA = navigator.userAgent;

afterEach(() => {
  Object.defineProperty(navigator, 'userAgent', { configurable: true, value: UA });
  document.body.innerHTML = '';
  document.body.style.paddingTop = '';
});

function cargar() {
  Object.defineProperty(navigator, 'userAgent', {
    configurable: true,
    value: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/130 Mobile Safari/537.36',
  });
  sessionStorage.clear();
  const s = document.createElement('script');
  s.setAttribute('data-paquete', 'com.windoce.tumbite.driver');
  s.setAttribute('data-app', 'repartidor');
  document.head.appendChild(s);
  Object.defineProperty(document, 'currentScript', { configurable: true, value: s });
  new Function(guion)();
  Object.defineProperty(document, 'currentScript', { configurable: true, value: null });
  return document.getElementById('divoox-abrir-app')!;
}
const tick = () => new Promise((r) => setTimeout(r, 0));

describe('C-FRANJA-NO-TAPA', () => {
  it('se esconde mientras hay una ventana abierta y vuelve al cerrarla', async () => {
    const barra = cargar();
    expect(barra).toBeTruthy();
    expect(barra.style.display).toBe('flex');
    const ventana = document.createElement('div');
    ventana.setAttribute('aria-modal', 'true');
    document.body.appendChild(ventana);
    await tick();
    expect(barra.style.display).toBe('none');
    expect(document.body.style.paddingTop).toBe('');
    ventana.remove();
    await tick();
    expect(barra.style.display).toBe('flex');
  });
});
