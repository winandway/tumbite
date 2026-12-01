import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

/**
 * C-ENLACES-ABREN-APP · idioma (1 dic 2026): la franja «Abrir en la app» decidía el idioma por la
 * etiqueta de la página, y Divoox Driver en inglés se sirve con lang="es": a quien usa la app en
 * inglés le salía «Ábrelo en la app» y «Abrir». Ahora manda la elección guardada de la persona.
 * Comprobado en ROJO: con la regla vieja, la franja salía en español con la app en inglés.
 */
const JS = readFileSync(join(__dirname, '..', 'public', 'abrir-app.js'), 'utf8');
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 Chrome/120 Mobile';

function franja(lang: string, idiomaGuardado: string | null, ruta = '/driver') {
  document.getElementById('divoox-abrir-app')?.remove();
  document.documentElement.lang = lang;
  window.history.replaceState(null, '', ruta);
  localStorage.clear();
  sessionStorage.clear();
  if (idiomaGuardado) localStorage.setItem('tumbite.idioma', idiomaGuardado);
  Object.defineProperty(navigator, 'userAgent', { value: ANDROID, configurable: true });
  const guion = document.createElement('script');
  guion.setAttribute('data-paquete', 'com.divoox.driver');
  guion.setAttribute('data-app', 'repartidor');
  Object.defineProperty(document, 'currentScript', { value: guion, configurable: true });
  new Function(JS)();
  return document.getElementById('divoox-abrir-app')?.textContent ?? '';
}

afterEach(() => {
  document.getElementById('divoox-abrir-app')?.remove();
  localStorage.clear();
});

describe('C-ENLACES-ABREN-APP · la franja habla el idioma de la persona', () => {
  it('con la app en inglés sale en inglés aunque la página diga lang="es"', () => {
    const t = franja('es', 'en');
    expect(t).toContain('Open it in the app');
    expect(t).not.toContain('Ábrelo');
  });
  it('con la app en español sale en español', () => {
    expect(franja('en', 'es')).toContain('Ábrelo en la app');
  });
  it('sin elección guardada: /es/… en español; lo demás, por la página', () => {
    expect(franja('en', null, '/es/driver')).toContain('Ábrelo en la app');
    expect(franja('en', null)).toContain('Open it in the app');
  });
});
