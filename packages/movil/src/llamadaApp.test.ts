import { describe, expect, it } from 'vitest';
import {
  accionAlTocarLlamar,
  FINES_CON_NUMERO,
  type FaseLlamada,
  enlaceWhatsApp,
  opcionesDeLlamada,
  duracionLlamada,
  faseAlCambiarEntrante,
  esFalloDeMicrofono,
  finSegunServidor,
  lineaDeEstado,
  telefonoVisible,
  textosLlamada,
} from './llamadaApp';

/** C-LLAMADA-APP: la lógica de la pantalla de llamada (las dos apps la comparten). */
describe('C-LLAMADA-APP en las apps', () => {
  const viaje = { disponible: true, entrante: { id: 'll1', de: 'conductor' as const } };

  it('la llamada entrante suena una vez y nunca encima de otra llamada abierta', () => {
    const nada: FaseLlamada = { tipo: 'nada' };
    const e = viaje.entrante;
    expect(faseAlCambiarEntrante(null, e, nada)).toEqual({ tipo: 'entrante', id: 'll1' });
    // La misma llamada que ya sonó (contestada o rechazada) no vuelve a sonar.
    expect(faseAlCambiarEntrante('ll1', e, nada)).toBeNull();
    expect(faseAlCambiarEntrante(null, e, { tipo: 'saliente', id: 'll2' })).toBeNull();
    expect(faseAlCambiarEntrante(null, e, { tipo: 'en_curso', id: 'll2', desde: 0 })).toBeNull();
    expect(faseAlCambiarEntrante(null, e, { tipo: 'fin', motivo: 'terminada' })).toEqual({
      tipo: 'entrante',
      id: 'll1',
    });
    // Colgaron antes de contestar o venció el timbre: deja de sonar.
    expect(faseAlCambiarEntrante('ll1', null, { tipo: 'entrante', id: 'll1' })).toEqual(nada);
    expect(faseAlCambiarEntrante(null, undefined, nada)).toBeNull();
  });

  it('C-LLAMADA-WEB: si colgó y volvió a llamar mientras sonaba, la pantalla pasa a la llamada nueva', () => {
    const nueva = { id: 'll2', de: 'cliente' as const };
    expect(faseAlCambiarEntrante('ll1', nueva, { tipo: 'entrante', id: 'll1' })).toEqual({
      tipo: 'entrante',
      id: 'll2',
    });
    // Con una llamada abierta no se cambia: esa manda.
    expect(faseAlCambiarEntrante('ll1', nueva, { tipo: 'saliente', id: 'll3' })).toBeNull();
    const enCurso: FaseLlamada = { tipo: 'en_curso', id: 'll1', desde: 0 };
    expect(faseAlCambiarEntrante('ll1', nueva, enCurso)).toBeNull();
  });

  it('la línea de estado en los dos idiomas, con el tiempo de la llamada', () => {
    const es = textosLlamada('es');
    const en = textosLlamada('en');
    expect(lineaDeEstado({ tipo: 'saliente', id: null }, es, 0)).toBe('Llamando…');
    expect(lineaDeEstado({ tipo: 'en_curso', id: 'x', desde: 0 }, es, 187_400)).toBe(
      'En llamada · 03:07',
    );
    expect(lineaDeEstado({ tipo: 'fin', motivo: 'sin_respuesta' }, en, 0)).toMatch(/No answer/);
    expect(lineaDeEstado({ tipo: 'fin', motivo: 'rechazada' }, es, 0)).toMatch(/chat/);
    expect(duracionLlamada(10_000, 5_000)).toBe('00:00');
    // Ningún texto de la llamada habla de números de teléfono que se vean.
    for (const t of [es, en]) expect(JSON.stringify(t)).not.toMatch(/\+\d/);
  });

  it('el servidor dice cuándo terminó la llamada de quien llama', () => {
    expect(finSegunServidor('llamando')).toBeNull();
    expect(finSegunServidor('en_curso')).toBeNull();
    for (const f of ['rechazada', 'colgada', 'sin_respuesta', 'terminada'])
      expect(finSegunServidor(f)).toBe(f);
  });

  it('reconoce cuando el celular no dio permiso de micrófono', () => {
    const e = new Error('Permission denied');
    e.name = 'NotAllowedError';
    expect(esFalloDeMicrofono(e)).toBe(true);
    expect(esFalloDeMicrofono(new Error('could not establish pc connection'))).toBe(false);
  });
});

/** C-LLAMADA-NUMERO (21 dic 2026): el celular del otro, como se lee, y cuándo se ofrece. */
describe('C-LLAMADA-NUMERO en las apps', () => {
  it('el número se lee por grupos y el marcador recibe el número entero', () => {
    expect(telefonoVisible('+584121234567')).toBe('+58 412 123 4567');
    expect(telefonoVisible('+13055550100')).toBe('+1 305 555 0100');
    expect(telefonoVisible('+51 987 654 321')).toBe('+51987654321');
  });

  it('tras una llamada por la app que no se pudo se ofrece el número; tras hablar, no', () => {
    expect(FINES_CON_NUMERO.has('fallo')).toBe(true);
    expect(FINES_CON_NUMERO.has('sin_respuesta')).toBe(true);
    expect(FINES_CON_NUMERO.has('rechazada')).toBe(true);
    expect(FINES_CON_NUMERO.has('terminada')).toBe(false);
    // C-LLAMADA-SUENA: «colgada» es solo de quien llamó y colgó sin que le contestaran.
    expect(FINES_CON_NUMERO.has('colgada')).toBe(true);
  });

  it('los textos dicen la verdad: con el número a la vista no se promete que nadie lo ve', () => {
    for (const idioma of ['es', 'en']) {
      const t = textosLlamada(idioma);
      expect(t.porInternet).not.toMatch(/número|number/i);
      expect(t.suNumero('+58 412 123 4567')).toContain('+58 412 123 4567');
    }
    expect(textosLlamada('es').llamarNumero).toBe('Llamar a su número');
    expect(textosLlamada('en').llamarNumero).toBe('Call their number');
  });
});

/** C-LLAMAR-OPCIONES (21 dic 2026): un solo «Llamar» con las formas que hay, como la lista de mapas. */
describe('C-LLAMAR-OPCIONES en las apps', () => {
  it('con número a la vista: app, línea y WhatsApp; sin número: solo la app; sin nada: ninguna', () => {
    const tel = '+584121234567';
    expect(opcionesDeLlamada({ disponible: true, entrante: null, telefonoOtro: tel })).toEqual([
      'app',
      'linea',
      'whatsapp',
    ]);
    expect(opcionesDeLlamada({ disponible: false, entrante: null, telefonoOtro: tel })).toEqual([
      'linea',
      'whatsapp',
    ]);
    expect(opcionesDeLlamada({ disponible: true, entrante: null })).toEqual(['app']);
    expect(opcionesDeLlamada(null)).toEqual([]);
  });

  it('WhatsApp abre el chat oficial con el número sin «+» ni espacios', () => {
    expect(enlaceWhatsApp('+584121234567')).toBe('https://wa.me/584121234567');
    expect(enlaceWhatsApp('+1 305 555 0100')).toBe('https://wa.me/13055550100');
  });

  it('cada opción dice en los dos idiomas qué hace (WhatsApp: abre el chat, no llama solo)', () => {
    for (const idioma of ['es', 'en']) {
      const t = textosLlamada(idioma);
      for (const o of ['app', 'linea', 'whatsapp'] as const) {
        expect(t.opcion[o].titulo.length).toBeGreaterThan(0);
        expect(t.opcion[o].detalle.length).toBeGreaterThan(0);
      }
    }
    expect(textosLlamada('es').opcion.whatsapp.detalle).toMatch(/chat/);
    expect(textosLlamada('en').opcion.whatsapp.detalle).toMatch(/chat/);
  });
});

describe('C-LLAMAR-UN-TOQUE en las apps', () => {
  it('el teléfono redondo del mapa abre la lista directo; con una sola forma (la app), llama', () => {
    expect(accionAlTocarLlamar(['app', 'linea', 'whatsapp'])).toBe('lista');
    expect(accionAlTocarLlamar(['linea', 'whatsapp'])).toBe('lista');
    expect(accionAlTocarLlamar(['app'])).toBe('app');
    expect(accionAlTocarLlamar([])).toBeNull();
  });

  it('el chat no promete que el número queda oculto: en Venezuela cada uno ve el del otro', async () => {
    const { readFileSync } = await import('node:fs');
    const { join } = await import('node:path');
    for (const f of ['TarjetaChatViaje.tsx', 'ChatPedido.tsx']) {
      const s = readFileSync(join(__dirname, f), 'utf8');
      expect(s, f).not.toMatch(/sin compartir tu número|without sharing your (phone )?number/);
    }
  });
});
