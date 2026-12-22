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

/**
 * C-FLEX-NUMERO-VERAZ (22 dic 2026) — todos los países, la app Divoox, la web y Docs. Con la ruta en
 * curso, Driver muestra el teléfono de quien recibe el paquete (para la entrega), así que nada de lo
 * que lee el comprador puede decir que su número no se comparte o que nadie lo ve (Google Play, Datos
 * del usuario: nada engañoso sobre el manejo de datos). Lo vio el auditor de tiendas en la 0.1.105.
 * Comprobado en ROJO con los textos como estaban. El servidor (numerosVisibles del comprador) se
 * prueba en apps/servidor/src/flexComprador/comprador.test.ts.
 */
describe('C-FLEX-NUMERO-VERAZ · al comprador del paquete no se le promete esconder su número', () => {
  const raiz = join(import.meta.dirname, '..', '..', '..');
  const falso =
    /sin compartir tu número|without sharing your (phone )?number|nadie ve tu número|nobody sees your number/i;

  it('la pantalla del paquete en la app Divoox', () => {
    const s = readFileSync(join(raiz, 'apps/cliente/src/app/package/[id].tsx'), 'utf8');
    expect(s).not.toMatch(falso);
    expect(s).toContain('Escríbele o llámalo por la app.');
    expect(s).toContain('Message or call them through the app.');
  });

  it('la página de seguimiento de la web', () => {
    const s = readFileSync(join(raiz, 'apps/panel/src/sitio/Seguimiento.tsx'), 'utf8');
    expect(s).not.toMatch(falso);
  });

  it('la guía de Docs del paquete (en los dos idiomas) y su copia para Camila', () => {
    for (const r of [
      'apps/panel/src/sitio/docs/guias.ts',
      'apps/servidor/src/camila/docsPublicos.ts',
    ]) {
      const s = readFileSync(join(raiz, r), 'utf8');
      for (const frase of [
        'mensajes y llamadas con él, sin compartir tu número',
        'Le escribes o lo llamas por la app, sin compartir tu número.',
        'messages and calls with them without sharing your number',
        'Message or call them through the app without sharing your number.',
        // El dueño del módulo web (22 dic): la misma promesa con otras palabras, en la guía del
        // comprador y en la del conductor de Flex (el conductor sí ve el teléfono de quien recibe).
        'y él a ti, sin que ninguno vea el número del otro',
        'and they can reach you, without either of you seeing the other’s number',
        'le escribes o lo llamas por la app, sin que ninguno vea el número del otro',
        'you message or call them through the app, without either of you seeing the other’s number',
      ])
        expect(s, `${r}: ${frase}`).not.toContain(frase);
      expect(s, r).toContain('Puedes escribirle o llamarlo por la app, y él a ti.');
      expect(s, r).toContain(
        'You can message or call them through the app, and they can reach you.',
      );
    }
    // La guía del conductor de Flex vive solo en Docs (Camila no la copia).
    const guias = readFileSync(join(raiz, 'apps/panel/src/sitio/docs/guias.ts'), 'utf8');
    expect(guias).toContain('le escribes o lo llamas por la app; el cliente no ve tu número.');
    expect(guias).toContain(
      'you message or call them through the app; the customer doesn’t see your number.',
    );
  });
});
