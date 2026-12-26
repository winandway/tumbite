import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { TEXTOS_MOTO as TEXTOS_VIAJE } from './textos';

/**
 * C-CANCELACION-JUSTA (2 dic 2026, Richard) — todos los países. La app del cliente dice el cargo ANTES
 * de cancelar (cuánto y por qué: lo que el conductor ya recorrió) y pide confirmarlo; después dice si
 * se pagó con su saldo o quedó pendiente; y si un pedido se frena por una cancelación sin pagar,
 * ofrece pagarla en ese viaje.
 */
const leer = (f: string) => readFileSync(join(__dirname, f), 'utf8');

describe('C-CANCELACION-JUSTA · app del cliente', () => {
  it('el cargo dice cuánto y cuántos km recorrió el conductor, en los dos idiomas', () => {
    expect(TEXTOS_VIAJE.es.cancelarCargoKm('$1,00', '1,5 km')).toBe(
      'Si cancelas ahora pagas $1,00, porque tu conductor ya recorrió 1,5 km para buscarte.',
    );
    expect(TEXTOS_VIAJE.en.cancelarCargoKm('$1.00', '1.5 km')).toBe(
      'If you cancel now you pay $1.00, because your driver already drove 1.5 km to pick you up.',
    );
  });

  it('con cargo, primero se confirma; después se dice si se pagó con saldo o quedó pendiente', () => {
    const s = leer('ViajeEnCurso.tsx');
    expect(s).toContain('if ((viaje.cancelacion?.cargo ?? 0) > 0 && !confirmarCancelar)');
    expect(s).toContain('testID="viaje-confirmar-cancelar"');
    expect(s).toContain('t.cargoConSaldo(monto(cargoCobrado))');
    expect(s).toContain('t.cargoPendiente(monto(cargoCobrado))');
  });

  it('nunca bloquea: al llegar a los strikes, un pedido amable de pagar, en los dos idiomas', () => {
    expect(TEXTOS_VIAJE.es.avisoStrikes(3)).toMatch(
      /^Ya van 3 cancelaciones con cargo\. Te pedimos pagar/,
    );
    expect(TEXTOS_VIAJE.en.avisoStrikes(3)).toMatch(/^That’s 3 cancellations with a fee\./);
    expect(leer('ViajeEnCurso.tsx')).toContain('testID="viaje-aviso-strikes"');
    expect(leer('PedirMoto.tsx')).not.toContain('aceptaDeuda');
  });
});
