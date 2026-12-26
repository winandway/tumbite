import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * C-RECIBO-VIAJE, paso 2 (26 dic 2026) — todos los países. «Por WhatsApp» sale solo cuando el servidor
 * dice que está disponible; apagado, la pantalla del recibo queda como siempre.
 */
const pantalla = readFileSync(join(__dirname, 'ReciboEntrega.tsx'), 'utf8');
/** Lo que decide si se pinta el botón: el trozo justo antes de su testID. */
const antesDe = (testID: string, largo = 420) => {
  const i = pantalla.indexOf(`testID="${testID}"`);
  expect(i, testID).toBeGreaterThan(0);
  return pantalla.slice(i - largo, i);
};

describe('C-RECIBO-VIAJE: la opción «Por WhatsApp» en la app del pasajero', () => {
  it('los dos botones salen solo con el «disponible» del servidor', () => {
    expect(antesDe('recibo-por-whatsapp')).toContain('{conWhatsapp ? (');
    expect(antesDe('recibo-enviar-whatsapp')).toContain('{conWhatsapp ? (');
    expect(pantalla).toContain('Boolean(e.whatsapp?.disponible) && !sinWhatsapp');
    expect(pantalla).toContain('setConWhatsapp(Boolean(x.whatsapp?.disponible))');
    expect(pantalla).toContain('const [conWhatsapp, setConWhatsapp] = useState(false)');
  });

  it('si falla, se quita el botón y quedan el correo y el PDF', () => {
    const pregunta = pantalla.slice(pantalla.indexOf('async function porWhatsapp()'));
    expect(pregunta.slice(pregunta.indexOf('catch'), pregunta.indexOf('finally'))).toContain(
      'setSinWhatsapp(true)',
    );
  });

  it('la app nunca manda un número: el destino lo pone el servidor', () => {
    expect(pantalla).toContain("{ canal: 'whatsapp', recordar }");
    expect(pantalla).toContain("{ canal: 'whatsapp' }");
    expect(pantalla).not.toMatch(/telefono|celular:/);
  });

  it('los textos existen en español y en inglés', () => {
    for (const k of ['porWhatsapp', 'enviarWhatsapp', 'enviadoWhatsapp', 'yaEnviadoWhatsapp'])
      expect(pantalla.split(`\n    ${k}:`), k).toHaveLength(3);
  });
});
