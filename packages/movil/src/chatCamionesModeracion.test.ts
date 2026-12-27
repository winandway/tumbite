import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * C-CAMIONES-CLASIFICADOS · Moderación (26 dic 2026) — Venezuela, visible desde cualquier país. Google y
 * Apple piden reportar y bloquear en todo chat entre dos personas (el mismo olvido de
 * C-FLEX-MODERACION). Los dos chats de Camiones usan las piezas de siempre: «Reportar» en cada mensaje
 * del otro y los tres puntos con «Bloquear a…», por la ruta del propio hilo. La prueba del servidor
 * está en apps/servidor/src/camiones/camiones.test.ts.
 */
const raiz = join(import.meta.dirname, '..', '..', '..');
const leer = (r: string) => readFileSync(join(raiz, r), 'utf8');
const moderacion = leer('packages/movil/src/Moderacion.tsx');

/** Cada uso del componente, del `<Nombre` a su `/>`. */
const usos = (codigo: string, nombre: string) =>
  codigo
    .split(`<${nombre}`)
    .slice(1)
    .map((x) => x.split('/>')[0] ?? '');

describe('C-CAMIONES-CLASIFICADOS · la pieza de moderación conoce Camiones', () => {
  it('tiene los tipos, sus títulos en los dos idiomas y el texto propio del bloqueo', () => {
    for (const tipo of ['mensaje_camion', 'ficha_camion'])
      expect(moderacion.split(` ${tipo}: '`), tipo).toHaveLength(3);
    expect(moderacion.match(/bloquearAyudaCamiones:/g)).toHaveLength(2);
    expect(moderacion).toContain("ayudaBloqueo === 'camiones'");
  });
});

describe.each([
  ['del cliente', 'apps/cliente/src/camiones/PantallaChat.tsx'],
  ['de Driver', 'apps/repartidor/src/camiones/ChatCarga.tsx'],
])('C-CAMIONES-CLASIFICADOS · el chat %s deja reportar y bloquear', (_, archivo) => {
  const chat = leer(archivo);

  it('cada mensaje del otro se reporta como mensaje de Camiones', () => {
    const [boton] = usos(chat, 'BotonReportar');
    expect(boton).toMatch(/tipo="mensaje_camion"/);
    expect(boton).toMatch(/id=\{m\.id\}/);
    // Solo en los del otro: nadie reporta lo suyo.
    expect(chat).toMatch(/(!mio (&&|\?)|mio \? null :)\s*\(?\s*<BotonReportar/);
  });

  it('«Bloquear a…» va por la ruta del hilo, con el texto de Camiones y el estado del servidor', () => {
    const menus = usos(chat, 'MenuBloquear');
    expect(menus.length).toBeGreaterThan(0);
    expect(menus.some((x) => /rutaBloqueo=\{ruta\}/.test(x))).toBe(true);
    expect(menus.some((x) => /ayudaBloqueo="camiones"/.test(x))).toBe(true);
    expect(chat).toMatch(/\.bloqueaste/);
  });
});
