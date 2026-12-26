import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  TEXTOS_AYUDA_RECARGA,
  ayudaRecarga,
  esAvisoDeSaldo,
  leFaltaDelRegistro,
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
    pagoMovil: { banco: '0102' },
    ...o,
  },
});
const APP = ['tocar', 'pagar', 'yaPague', 'enviar', 'llega'];
const SIN_APP = ['opciones', 'verGerente'];

describe('C-AYUDA-PARA-RECARGAR · qué dice la ayuda', () => {
  it('con saldo de sobra no sale nada; tampoco antes de saber quién lo atiende', () => {
    expect(ayudaRecarga(ok, gerente())).toBeNull();
    expect(ayudaRecarga(null, gerente())).toBeNull();
    expect(ayudaRecarga(sin, null)).toBeNull();
  });

  it('sin saldo dice quién es su Gerente, que hay pago móvil y los pasos de la pantalla real', () => {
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
    });
    expect(a?.pasos).toEqual(APP);
  });

  it('con saldo bajo también sale (no espera a que se quede en cero)', () => {
    expect(ayudaRecarga({ ...sin, nivel: 'bajo' }, gerente())?.quien).toBe('gerente');
  });

  it('si hoy no se puede pagar por la app, NUNCA le dice que pague: lo manda a ver las formas de comprar y a preguntar', () => {
    for (const motivo of ['sin_pago_movil', 'servicio_apagado', 'sin_responsable', 'sin_zona']) {
      const a = ayudaRecarga(sin, gerente(), { disponible: false, motivo, receptor: null });
      expect(a?.pagoMovil, motivo).toBe('sin');
      expect(a?.pasos, motivo).toEqual(SIN_APP);
    }
  });

  it('si quien vende no tiene saldo para vender, dice que no pague todavía', () => {
    const a = ayudaRecarga(sin, gerente(), {
      disponible: false,
      motivo: 'sin_saldo',
      receptor: null,
    });
    expect(a?.pagoMovil).toBe('sin_saldo');
    expect(a?.pasos).toEqual(SIN_APP);
    // También en un país sin pago móvil: el motivo no se pierde.
    expect(
      ayudaRecarga(sin, gerente({ pais: 'CO', pagoMovil: null }), {
        disponible: false,
        motivo: 'sin_saldo',
        receptor: null,
      })?.pagoMovil,
    ).toBe('sin_saldo');
  });

  it('ningún paso de «no se puede por la app» habla de pagar, y los de la app nombran los botones reales', () => {
    for (const i of ['es', 'en'] as const) {
      const t = TEXTOS_AYUDA_RECARGA[i];
      for (const p of ['opciones', 'verGerente', 'soporte'] as const)
        expect(t.pasos[p], `${i}:${p}`).not.toMatch(
          /\bpaga\b|\bpay to\b|te carga|add the balance/i,
        );
      expect(t.pasos.yaPague).toContain(i === 'es' ? '«Ya pagué»' : '“I paid”');
      expect(t.pasos.enviar).toContain(
        i === 'es' ? '«Enviar a mi Gerente»' : '“Send to my Manager”',
      );
      expect(t.pasos.tocar).toContain(t.recargar);
      expect(t.pasos.verGerente).toContain(t.verGerente);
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
    expect(a?.pasos).toEqual(SIN_APP);
  });

  it('zona sin Gerente: lo atiende Soporte; sin pago móvil no promete recargar «aquí mismo»', () => {
    const a = ayudaRecarga(
      sin,
      { tipo: 'soporte', gerente: null },
      { disponible: false, motivo: 'sin_responsable', receptor: null },
    );
    expect(a).toMatchObject({ quien: 'soporte', nombre: null, pagoMovil: 'no_aplica' });
    expect(a?.pasos).toEqual(['opciones', 'soporte']);
    // Con un responsable de la ciudad que sí cobra, los pasos de la app y a quién le paga.
    const b = ayudaRecarga(
      sin,
      { tipo: 'soporte', gerente: null },
      { disponible: true, motivo: null, receptor: { nombre: 'Luis Peña' } },
    );
    expect(b).toMatchObject({ quien: 'soporte', pagoMovil: 'activo', receptor: 'Luis Peña' });
    expect(b?.pasos).toEqual(APP);
  });

  it('zona sin Gerente y quien vende sin saldo: dice que no pague todavía', () => {
    const a = ayudaRecarga(
      sin,
      { tipo: 'soporte', gerente: null },
      { disponible: false, motivo: 'sin_saldo', receptor: null },
    );
    expect(a).toMatchObject({ quien: 'soporte', pagoMovil: 'sin_saldo' });
    expect(a?.pasos).toEqual(['opciones', 'soporte']);
  });

  it('el propio Gerente no se ve a sí mismo', () => {
    expect(ayudaRecarga(sin, gerente({ esUsted: true }))).toBeNull();
  });
});

describe('C-AYUDA-PARA-RECARGAR · la tarjeta no rompe candados vecinos', () => {
  const leer = (r: string) => readFileSync(new URL(r, import.meta.url), 'utf8');
  it('no trae WhatsApp ni saca a la persona de la app (C-WHATSAPP-EN-CUENTA, C-PAGINA-EN-APP)', () => {
    const pieza = leer('./AyudaRecarga.tsx') + leer('./ayudaRecargaLogica.ts');
    expect(pieza).not.toMatch(/Linking|wa\.me|whatsappUrl|telefonoUrl/);
  });
  it('«Recargar saldo» abre el saldo con la compra ya abierta', () => {
    const inicio = leer('../Inicio.tsx');
    const alComprar = inicio.slice(inicio.indexOf('alComprar={'), inicio.indexOf('alVerGerente={'));
    expect(alComprar).toContain('verBilletera(true);');
    expect(alComprar).toContain('setComprando(true);');
    // Con los montos ocultos la compra salía vacía: «Recargar saldo» los muestra.
    expect(alComprar).toContain('ocultar(false);');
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
