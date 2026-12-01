import { describe, expect, it } from 'vitest';
import { formatoDeChat } from './formatoChat';

/**
 * C-CAMILA-FORMATO (1 dic 2026, Richard por Gerencia) — todos los países. Toda respuesta de Camila por
 * chat: una idea por renglón, un renglón en blanco entre bloques, las listas intactas y UNA sola
 * pregunta. Comprobado en ROJO: sin `formatoDeChat` en el cerebro, el párrafo llegaba pegado y con
 * varias preguntas.
 */
describe('C-CAMILA-FORMATO', () => {
  it('un párrafo de varias frases sale una por renglón', () => {
    expect(
      formatoDeChat(
        'Hola, Ana: ya vi tu cuenta. Te falta la foto de tu cédula. La subes en Inicio de Divoox Driver.',
      ),
    ).toBe(
      'Hola, Ana: ya vi tu cuenta.\nTe falta la foto de tu cédula.\nLa subes en Inicio de Divoox Driver.',
    );
  });

  it('dos bloques quedan separados por un renglón en blanco', () => {
    expect(formatoDeChat('Listo, quedó guardado.\n\nAhora te falta tu vehículo.')).toBe(
      'Listo, quedó guardado.\n\nAhora te falta tu vehículo.',
    );
  });

  it('las listas no se tocan', () => {
    const lista =
      'Te falta:\n• Tu cédula. La de adelante.\n• Tu licencia.\n1. Abre la app. Toca Inicio.';
    expect(formatoDeChat(lista)).toBe(lista);
  });

  it('con varias preguntas sale solo la primera', () => {
    expect(
      formatoDeChat('Perfecto. ¿En qué ciudad vives? ¿Cuál es tu correo? ¿Tienes moto o carro?'),
    ).toBe('Perfecto. ¿En qué ciudad vives?');
  });

  it('un enlace nunca se parte', () => {
    expect(
      formatoDeChat(
        'Ahí están todos los pasos explicados con calma. Ver la guía con capturas → https://divoox.com/es/docs/abc.def',
      ),
    ).toBe(
      'Ahí están todos los pasos explicados con calma.\nVer la guía con capturas → https://divoox.com/es/docs/abc.def',
    );
  });

  it('un saludo corto queda en su renglón', () => {
    expect(formatoDeChat('¡Hola! ¿En qué te puedo ayudar?')).toBe(
      '¡Hola! ¿En qué te puedo ayudar?',
    );
  });

  it('formatear dos veces da lo mismo', () => {
    const una = formatoDeChat('Hola. Te falta algo. ¿Seguimos? ¿Te ayudo?\n\n- Uno\n- Dos');
    expect(formatoDeChat(una)).toBe(una);
  });
});
