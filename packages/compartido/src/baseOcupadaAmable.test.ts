import { describe, expect, it } from 'vitest';
import { CODIGO_BASE_OCUPADA, CODIGO_ESTADO_EN_CORTE, ErrorApi, esErrorBaseOcupada } from './api';
import { sePuedeReintentar } from './colaEntrega';

// C-BASE-OCUPADA-AMABLE (17 dic 2026): cuando la base está saturada, la persona nunca ve una frase
// técnica ni en rojo. El texto es amable y las pantallas lo pintan en gris (o no lo muestran).
describe('C-BASE-OCUPADA-AMABLE · la base ocupada se reconoce y se dice con amabilidad', () => {
  it('un 503 con el código de base ocupada se reconoce', () => {
    const e = new ErrorApi('x', 503, undefined, { codigo: CODIGO_BASE_OCUPADA });
    expect(esErrorBaseOcupada(e)).toBe(true);
    expect(e.baseOcupada).toBe(true);
  });
  it('otro 503, otro error o un valor suelto no cuentan', () => {
    expect(esErrorBaseOcupada(new ErrorApi('x', 503, undefined, { codigo: 'otra' }))).toBe(false);
    expect(
      esErrorBaseOcupada(new ErrorApi('x', 500, undefined, { codigo: CODIGO_BASE_OCUPADA })),
    ).toBe(false);
    expect(esErrorBaseOcupada(new Error('x'))).toBe(false);
    expect(esErrorBaseOcupada(null)).toBe(false);
  });
});

// C-CORTE-AVISO-AMABLE (25 dic 2026) — Venezuela. Mientras un estado se muda de base, quien intenta
// guardar algo recibe un 503 `estado_en_corte`. Las tres apps y la web lo tratan como pasajero: en gris,
// con las palabras del servidor, y lo que estaba en la fila sin señal se guarda y se repite.
describe('C-CORTE-AVISO-AMABLE · el corte de un estado es un aviso pasajero', () => {
  const corte = new ErrorApi('Estamos actualizando tu zona.', 503, undefined, {
    codigo: CODIGO_ESTADO_EN_CORTE,
  });
  it('se reconoce y se pinta como pasajero, sin confundirse con la base ocupada', () => {
    expect(corte.enCorte).toBe(true);
    expect(corte.baseOcupada).toBe(false);
    expect(esErrorBaseOcupada(corte)).toBe(true);
    expect(corte.message).toBe('Estamos actualizando tu zona.');
  });
  it('lo que esperaba en la fila no se pierde: se repite', () => {
    expect(sePuedeReintentar(corte)).toBe(true);
  });
});
