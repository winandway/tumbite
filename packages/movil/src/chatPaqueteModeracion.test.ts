import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * C-FLEX-MODERACION (22 dic 2026) — todos los países, Driver y la app Divoox. La política de contenido
 * de usuarios de Google Play pide bloquear y reportar en todo chat entre dos personas. El chat del
 * paquete de Flex usa la misma pieza que el del viaje (C-MODERACION): «Reportar» en cada mensaje del
 * otro y los tres puntos con «Bloquear a…», que llama a la ruta del propio paquete. Comprobado en ROJO
 * con el chat como estaba (los dos escondidos con `!esPaquete`). La prueba del servidor está en
 * apps/servidor/src/flexComprador/comprador.test.ts.
 */
const leer = (r: string) => readFileSync(join(import.meta.dirname, r), 'utf8');
const chat = leer('ChatPedido.tsx');
const moderacion = leer('Moderacion.tsx');

describe('C-FLEX-MODERACION · el chat del paquete deja bloquear y reportar', () => {
  it('nada de la moderación se esconde en el chat del paquete', () => {
    expect(chat).not.toMatch(/!esPaquete/);
  });

  it('cada mensaje del otro se reporta como mensaje del paquete', () => {
    expect(chat).toMatch(/esPaquete\s*\?\s*'mensaje_flex'/);
    expect(chat).toContain('<BotonReportar tipo={tipoMensaje} id={item.id} />');
    expect(moderacion).toMatch(/'mensaje_flex'/);
  });

  it('«Bloquear a…» del paquete va a la ruta del paquete y dice lo que hace allí', () => {
    expect(chat).toMatch(/rutaBloqueo=\{esPaquete \? raiz : undefined\}/);
    expect(moderacion).toContain('`${rutaBloqueo}/bloquear`');
    expect(moderacion).toContain('bloquearAyudaPaquete');
  });
});
