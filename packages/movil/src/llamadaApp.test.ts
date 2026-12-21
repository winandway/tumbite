import { describe, expect, it } from 'vitest';
import {
  FINES_CON_NUMERO,
  type FaseLlamada,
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

  it('tras una llamada por la app que no se pudo se ofrece el número; tras colgar, no', () => {
    expect(FINES_CON_NUMERO.has('fallo')).toBe(true);
    expect(FINES_CON_NUMERO.has('sin_respuesta')).toBe(true);
    expect(FINES_CON_NUMERO.has('rechazada')).toBe(true);
    expect(FINES_CON_NUMERO.has('terminada')).toBe(false);
    expect(FINES_CON_NUMERO.has('colgada')).toBe(false);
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
