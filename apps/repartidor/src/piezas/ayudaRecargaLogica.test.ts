import { describe, expect, it } from 'vitest';
import {
  TEXTOS_AYUDA_RECARGA,
  ayudaRecarga,
  esAvisoDeSaldo,
  leFaltaDelRegistro,
  whatsappParaRecargar,
} from './ayudaRecargaLogica';
import type { TarjetaSaldo } from './saldoInicioLogica';

/**
 * C-AYUDA-PARA-RECARGAR (26 dic 2026, Richard por Gerencia) — países con saldo prepago · Driver.
 * Quien se quedó sin saldo ve quién es su Gerente, si hoy hay pago móvil y los pasos para comprar.
 */
const sin: TarjetaSaldo = { nivel: 'sin', alcanza: null, soloCarreras: true };
const ok: TarjetaSaldo = { nivel: 'ok', alcanza: null, soloCarreras: true };
const gerente = (o: Partial<Record<string, unknown>> = {}) => ({
  tipo: 'gerente' as const,
  gerente: {
    nombre: 'Marta Rojas',
    esUsted: false,
    pais: 'VE',
    telefonoUrl: 'tel:+580000000000',
    whatsappUrl: 'https://wa.me/580000000000',
    pagoMovil: { banco: '0102' },
    ...o,
  },
});

describe('C-AYUDA-PARA-RECARGAR · qué dice la ayuda', () => {
  it('con saldo de sobra no sale nada; tampoco antes de saber quién lo atiende', () => {
    expect(ayudaRecarga(ok, gerente())).toBeNull();
    expect(ayudaRecarga(null, gerente())).toBeNull();
    expect(ayudaRecarga(sin, null)).toBeNull();
  });

  it('sin saldo dice quién es su Gerente, que hay pago móvil y los pasos dentro de la app', () => {
    const a = ayudaRecarga(sin, gerente(), {
      disponible: true,
      motivo: null,
      receptor: { nombre: 'Marta Rojas' },
    });
    expect(a).toMatchObject({
      quien: 'gerente',
      nombre: 'Marta Rojas',
      pagoMovil: 'activo',
      receptor: null,
      whatsappUrl: 'https://wa.me/580000000000',
    });
    expect(a?.pasos).toEqual(['tocar', 'monto', 'pagar', 'enviar', 'llega']);
  });

  it('con saldo bajo también sale (no espera a que se quede en cero)', () => {
    expect(ayudaRecarga({ ...sin, nivel: 'bajo' }, gerente())?.quien).toBe('gerente');
  });

  it('si hoy no se puede pagar por la app (sin pago móvil, apagado o sin saldo para vender), lo manda a escribirle', () => {
    for (const motivo of ['sin_pago_movil', 'servicio_apagado', 'sin_saldo', 'sin_responsable']) {
      const a = ayudaRecarga(sin, gerente(), { disponible: false, motivo, receptor: null });
      expect(a?.pagoMovil, motivo).toBe('sin');
      expect(a?.pasos, motivo).toEqual(['escribir', 'acordar', 'llega']);
      expect(a?.whatsappUrl, motivo).toBeTruthy();
    }
  });

  it('mientras el servidor no contesta, se guía por lo que el Gerente tiene puesto', () => {
    expect(ayudaRecarga(sin, gerente())?.pagoMovil).toBe('activo');
    expect(ayudaRecarga(sin, gerente({ pagoMovil: null }))?.pagoMovil).toBe('sin');
  });

  it('si en la ciudad cobra otra persona, dice quién cobra', () => {
    const a = ayudaRecarga(sin, gerente(), {
      disponible: true,
      motivo: null,
      receptor: { nombre: 'Luis Peña' },
    });
    expect(a?.receptor).toBe('Luis Peña');
  });

  it('fuera de los países con pago móvil no habla de pago móvil', () => {
    const a = ayudaRecarga(sin, gerente({ pais: 'CO', pagoMovil: null }));
    expect(a?.pagoMovil).toBe('no_aplica');
    expect(a?.pasos).toEqual(['escribir', 'acordar', 'llega']);
  });

  it('zona sin Gerente: lo atiende Soporte y recarga en la app', () => {
    const a = ayudaRecarga(sin, { tipo: 'soporte', gerente: null });
    expect(a).toMatchObject({ quien: 'soporte', nombre: null, pagoMovil: 'no_aplica' });
    expect(a?.pasos).toEqual(['tocar', 'monto', 'llega']);
  });

  it('el propio Gerente no se ve a sí mismo', () => {
    expect(ayudaRecarga(sin, gerente({ esUsted: true }))).toBeNull();
  });

  it('cada paso tiene su texto en español y en inglés', () => {
    for (const i of ['es', 'en'] as const)
      for (const p of [
        'tocar',
        'monto',
        'pagar',
        'enviar',
        'escribir',
        'acordar',
        'llega',
      ] as const)
        expect(TEXTOS_AYUDA_RECARGA[i].pasos[p].length, `${i}:${p}`).toBeGreaterThan(10);
  });

  it('el WhatsApp va con el pedido de saldo ya escrito', () => {
    expect(whatsappParaRecargar('https://wa.me/580000000000', 'es')).toBe(
      `https://wa.me/580000000000?text=${encodeURIComponent(TEXTOS_AYUDA_RECARGA.es.mensaje)}`,
    );
    expect(whatsappParaRecargar('https://wa.me/1?x=1', 'en')).toContain('&text=');
  });
});

describe('C-AYUDA-PARA-RECARGAR · sin saldo no es «te faltan papeles»', () => {
  it('con solo la falta de saldo, el registro NO está incompleto', () => {
    expect(leFaltaDelRegistro([{ quien: 'conductor', clave: 'sin_saldo' }])).toBe(false);
    expect(
      leFaltaDelRegistro([
        { quien: 'conductor', clave: 'sin_saldo' },
        { quien: 'conductor', clave: 'desconectado' },
      ]),
    ).toBe(false);
  });

  it('con un papel pendiente sí, tenga saldo o no', () => {
    expect(
      leFaltaDelRegistro([
        { quien: 'conductor', clave: 'sin_saldo' },
        { quien: 'conductor', clave: 'documento' },
      ]),
    ).toBe(true);
    expect(leFaltaDelRegistro([{ quien: 'equipo', clave: 'revision' }])).toBe(false);
    expect(leFaltaDelRegistro(null)).toBe(false);
  });
});

describe('C-AYUDA-PARA-RECARGAR · el aviso de saldo abre el saldo', () => {
  it('reconoce el aviso de saldo bajo o en cero y ningún otro', () => {
    expect(esAvisoDeSaldo({ tipo: 'saldo_bajo', nivel: 'cero' })).toBe(true);
    expect(esAvisoDeSaldo({ tipo: 'saldo_bajo', nivel: 'bajo' })).toBe(true);
    expect(esAvisoDeSaldo({ tipo: 'viaje' })).toBe(false);
  });
});
