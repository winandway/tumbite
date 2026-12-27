import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  AVISO_DEL_NO,
  esMarcaConAviso,
  marcaConAviso,
  esMarcaLineaIa,
  marcaLineaIa,
  modoPermisoIa,
  plataformaIa,
  textosLineaIa,
} from './permisoIaPorPlataforma';

/** C-CHAT-WEB-SIN-MURO (23 nov 2026, orden de Richard, decisión de Gerencia) — todos los países. */
describe('C-CHAT-WEB-SIN-MURO: una sola pieza decide por plataforma', () => {
  // C-CAMILA-ANDROID-SIN-PERMISO (26 dic 2026, orden de Richard): Android pasa a la línea; el iPhone no cambia.
  it('la web y Android van con la línea; solo el iPhone sigue con el permiso explícito', () => {
    expect(modoPermisoIa('web')).toBe('linea');
    expect(modoPermisoIa('ios')).toBe('explicito');
    expect(modoPermisoIa('android')).toBe('linea');
    expect(plataformaIa('android')).toBe('android');
    expect(plataformaIa('windows')).toBe('web');
  });

  it('la marca de la línea existe para la web y Android, nunca para el iPhone', () => {
    expect(esMarcaLineaIa(marcaLineaIa('web'))).toBe(true);
    expect(esMarcaLineaIa(marcaLineaIa('android'))).toBe(true);
    expect(esMarcaLineaIa(`${marcaLineaIa('android')} `)).toBe(false);
    expect(esMarcaLineaIa(marcaLineaIa('android').replace('android', 'ios'))).toBe(false);
    expect(esMarcaLineaIa('linea-2026-11-23/ios')).toBe(false);
    expect(esMarcaLineaIa(undefined)).toBe(false);
  });

  it('la marca con el aviso es otra: la de la línea sola no cuenta como avisada', () => {
    expect(marcaConAviso('android')).toBe('linea-2026-12-26b/android/aviso');
    expect(esMarcaLineaIa(marcaConAviso('android'))).toBe(true);
    expect(esMarcaConAviso(marcaConAviso('android'))).toBe(true);
    expect(esMarcaConAviso(marcaLineaIa('android'))).toBe(false);
    for (const t of Object.values(AVISO_DEL_NO))
      expect(t).not.toMatch(
        /inteligencia|intelligence|asistente|assistant|\bbot\b|proveedor|provider|China|permiso|permission/i,
      );
  });

  it('la línea habla de privacidad y del proveedor, nunca de «soy una IA» ni de asistente virtual', () => {
    for (const idioma of ['es', 'en'] as const) {
      const t = textosLineaIa(idioma);
      // La línea y su enlace, nada más: ni un botón de pedir una persona.
      expect(Object.keys(t)).toEqual(['linea', 'privacidad']);
      // C-IA-SIN-PAIS-NI-PROVEEDOR (26 dic 2026): sin la tecnología, el país ni la marca; la política los explica.
      expect(t.linea).not.toMatch(/inteligencia artificial|artificial intelligence|\bbot\b/i);
      expect(t.linea).not.toMatch(/Gemini|Google|DeepSeek|China/i);
      expect(t.linea).not.toMatch(/soy una|I am an|I'm an|asistente virtual|virtual assistant/i);
    }
  });

  it('el texto exacto aprobado (26 dic 2026): una palabra distinta exige subir la versión', () => {
    expect(textosLineaIa('es').linea).toBe(
      'Al enviar, un proveedor externo procesa automáticamente tus mensajes, capturas y datos de tu cuenta, como nombre, ciudad y saldo, para responderte. Puede guardarlos fuera de tu país y usarlos para mejorar su servicio, según sus condiciones.',
    );
    expect(textosLineaIa('en').linea).toBe(
      'When you send, an outside provider automatically processes your messages, screenshots, and account details, like your name, city, and balance, to answer you. It may store them outside your country and use them to improve its service, under its own terms.',
    );
    expect(marcaLineaIa('web')).toBe('linea-2026-12-26b/web');
  });

  it('candado: los papeles de Driver no usan la línea (siguen con su permiso)', () => {
    const raiz = join(__dirname, '..', '..', '..');
    for (const f of [
      'apps/repartidor/src/papeles/AsistentePapeles.tsx',
      'apps/repartidor/src/papeles/AvisoIa.tsx',
      'apps/repartidor/src/Inicio.tsx',
    ])
      expect(readFileSync(join(raiz, f), 'utf8')).not.toMatch(/marcaLineaIa|textosLineaIa/);
  });
});
