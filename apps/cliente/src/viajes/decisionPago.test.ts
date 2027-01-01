import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { CotizacionViaje } from '@tumbite/compartido';
import {
  decisionDePago,
  estadoSaldo,
  lineaOrigenSaldo,
  lineaRegaloPorVencer,
  metodoDisponible,
  planDividir,
  razonNoDisponible,
} from './decisionPago';

/**
 * C-METODO-PAGO-PANTALLA y C-SALDO-CLIENTE (25 nov 2026, Venezuela): la pantalla «Método de pago»
 * existe entre el precio y la solicitud, con el «Monto a pagar», la tarjeta del Saldo Divoox y las
 * formas de pago del país en los dos idiomas; y su cuenta es la misma del servidor.
 */
const leer = (archivo: string) => readFileSync(join(__dirname, archivo), 'utf8');

const cot = (extra: Partial<CotizacionViaje> = {}) =>
  ({
    id: 'cot-1',
    total: 300,
    moneda: 'USD',
    metodosPago: ['efectivo', 'pago_movil'],
    saldoDivoox: { disponible: 100, moneda: 'USD' },
    disponibles: { efectivo: true, pago_movil: true },
    ...extra,
  }) as CotizacionViaje;

describe('C-SALDO-CLIENTE: la cuenta de la pantalla de pago', () => {
  it('saldo que no alcanza: usa lo que hay y el resto se elige (efectivo o pago móvil)', () => {
    const d = decisionDePago(cot(), { metodo: 'efectivo', usarSaldo: true, reserva: false });
    expect(d).toMatchObject({
      conSaldo: true,
      saldoUsado: 100,
      resto: 200,
      cubreTodo: false,
      falta: false,
    });
    expect(d.cuerpo).toEqual({ metodoPago: 'efectivo', usarSaldo: true });
  });

  it('saldo que cubre todo: va como «saldo» y no hace falta elegir', () => {
    const d = decisionDePago(cot({ saldoDivoox: { disponible: 500, moneda: 'USD' } }), {
      metodo: 'pago_movil',
      usarSaldo: true,
      reserva: false,
    });
    expect(d).toMatchObject({ saldoUsado: 300, resto: 0, cubreTodo: true, saldoQueQueda: 200 });
    expect(d.cuerpo).toEqual({ metodoPago: 'saldo', usarSaldo: true });
  });

  it('primero el regalo de código, después el saldo', () => {
    const d = decisionDePago(
      cot({
        regalo: {
          codigo: 'X',
          nombreEs: '',
          nombreEn: '',
          tipo: 'monto',
          monto: 250,
          moneda: 'USD',
          bienvenida: false,
        },
      }),
      { metodo: 'efectivo', usarSaldo: true, reserva: false },
    );
    expect(d).toMatchObject({ despuesDelRegalo: 50, saldoUsado: 50, resto: 0, cubreTodo: true });
  });

  it('saldo cero, apagado por la persona o viaje reservado: no se usa', () => {
    for (const [c, usar, reserva] of [
      [cot({ saldoDivoox: { disponible: 0, moneda: 'USD' } }), true, false],
      [cot(), false, false],
      [cot(), true, true],
    ] as const) {
      const d = decisionDePago(c, { metodo: 'efectivo', usarSaldo: usar, reserva });
      expect(d.conSaldo).toBe(false);
      expect(d.cuerpo).toEqual({ metodoPago: 'efectivo' });
    }
  });

  it('Pago Móvil apagado: no vale como forma de pago y el botón dice por qué', () => {
    const c = cot({ disponibles: { efectivo: true, pago_movil: false } });
    expect(metodoDisponible(c, 'pago_movil')).toBe(false);
    expect(metodoDisponible(c, 'efectivo')).toBe(true);
    expect(decisionDePago(c, { metodo: 'pago_movil', usarSaldo: true, reserva: false }).falta).toBe(
      true,
    );
    // Sin dato del servidor (países de siempre), todo disponible como hoy.
    expect(metodoDisponible(cot({ disponibles: undefined }), 'tarjeta')).toBe(true);
  });
});

describe('C-METODO-PAGO-PANTALLA: la pantalla existe y Pedir viaje lleva a ella', () => {
  it('tiene el monto, el Saldo Divoox y las formas de pago, en español y en inglés', () => {
    const s = leer('MetodoPago.tsx');
    for (const texto of [
      "titulo: 'Método de pago'",
      "titulo: 'Payment method'",
      "montoAPagar: 'Monto a pagar'",
      "montoAPagar: 'Amount to pay'",
      "saldo: 'Saldo Divoox'",
      "saldo: 'Divoox Balance'",
      "pago_movil: 'Pago Móvil'",
      "efectivo: 'Efectivo'",
      "efectivo: 'Cash'",
    ])
      expect(s).toContain(texto);
    expect(s).toContain('<MontoEnMano');
    expect(s).toContain('razonNoDisponible(m, nombre, idioma)');
    expect(s).toContain('testID="pago-solicitar"');
    // Sin «pronto» ni ventanas de error.
    expect(s).not.toMatch(/[Pp]ronto|Alert\.alert/);
  });

  it('el botón del precio abre «Método de pago» y la solicitud sale de ahí', () => {
    const s = leer('PedirMoto.tsx');
    expect(s).toContain('<MetodoPago');
    expect(s).toContain('setVerPago(true)');
    expect(s).toContain('alSolicitar={(pago) => void pedir(pago)}');
    // Las píldoras de pago viejas ya no están en la tarjeta del precio.
    expect(s).not.toContain('C-PAGO-MOVIL-VIAJE: solo los métodos del país');
  });
});

describe('C-METODO-PAGO-PANTALLA (revisión): nada se tapa ni cambia en silencio', () => {
  it('I3: los errores de pedir salen dentro de «Método de pago» y una reserva nunca pasa a «ahora»', () => {
    const s = leer('PedirMoto.tsx');
    const pedir = s.slice(
      s.indexOf('async function pedir('),
      s.indexOf('setTrabajando(true);', s.indexOf('async function pedir(')),
    );
    expect(pedir).toContain('setErrorPago(tn.horaCerca)');
    expect(pedir).toContain('setErrorPago(');
    expect(pedir).not.toContain("cambiar('cuando', '')");
    expect(pedir).not.toMatch(/setError\(t\.eligeHora\)/);
  });

  it('«Pedir otra vez la misma ruta» también pasa por «Método de pago»', () => {
    const s = leer('ConfirmarMismaRuta.tsx');
    expect(s).toContain('<MetodoPago');
    expect(s).toContain('setVerPago(true)');
    expect(s).toContain('usarSaldo: true');
  });

  it('el monto en bolívares va centrado bajo la cifra grande', () => {
    expect(leer('MetodoPago.tsx')).toMatch(/soloLocal\s+centrado/);
  });

  it('I4: borrar la cuenta con Saldo Divoox avisa el monto y pide confirmarlo (las tres apps)', () => {
    const s = readFileSync(
      join(__dirname, '..', '..', '..', '..', 'packages', 'movil', 'src', 'OpcionesCuenta.tsx'),
      'utf8',
    );
    expect(s).toContain('/datos/cuentas/yo/saldo-divoox');
    expect(s).toContain('testID="borrar-saldo-aviso"');
    expect(s).toContain('?saldo=acepto');
    expect(s).toMatch(/\(saldo === 0 \|\| aceptaSaldo\)/);
  });
});

describe('C-VIGIA-SALDO-CIRCUITO: de noche, «Método de pago» cobra el total con la tarifa nocturna', () => {
  const noche = cot({
    total: 390,
    recargoNoche: { pb: 3000, monto: 90 },
  } as Partial<CotizacionViaje>);

  it('el monto a pagar es el total de la noche y el saldo se descuenta sobre él', () => {
    const d = decisionDePago(noche, { metodo: 'efectivo', usarSaldo: true, reserva: false });
    expect(d).toMatchObject({ despuesDelRegalo: 390, saldoUsado: 100, resto: 290 });
    const todo = decisionDePago(
      { ...noche, saldoDivoox: { disponible: 1000, moneda: 'USD' } },
      { metodo: 'efectivo', usarSaldo: true, reserva: false },
    );
    expect(todo).toMatchObject({ saldoUsado: 390, resto: 0, cubreTodo: true, saldoQueQueda: 610 });
  });

  it('la pantalla dice «Incluye la tarifa nocturna» bajo el monto (es/en) y la cotización sigue con su línea', () => {
    const fuente = leer('MetodoPago.tsx');
    expect(fuente).toContain('testID="pago-tarifa-nocturna"');
    expect(fuente).toMatch(/cotizacion\.recargoNoche \?/);
    expect(fuente).toContain('Incluye la tarifa nocturna (+${pct} %)');
    expect(fuente).toContain('Includes the night fare (+${pct}%)');
    expect(leer('PedirMoto.tsx')).toContain('testID="moto-tarifa-nocturna"');
  });
});

describe('C-SALDO-LOTES: la tarjeta del Saldo Divoox dice lo que vence pronto', () => {
  it('una línea discreta con el regalo que vence y su fecha, en los dos idiomas; sin nada por vencer, nada', () => {
    const conVence = cot({
      saldoDivoox: {
        disponible: 500,
        moneda: 'USD',
        regalo: 300,
        prepago: 200,
        vencePronto: { monto: 300, venceEn: '2026-11-28 15:00:00' },
      },
    }).saldoDivoox;
    expect(lineaRegaloPorVencer(conVence, 'es', 'America/Caracas')).toMatch(
      /^Incluye \S*3[.,]00\S* de regalo que vence el 28 nov( 2026)?$/,
    );
    expect(lineaRegaloPorVencer(conVence, 'en', 'America/Caracas')).toMatch(
      /^Includes \$3\.00 gift that expires on Nov 28(, 2026)?$/,
    );
    expect(lineaOrigenSaldo(conVence, 'es')).toMatch(/^Regalo .*3[.,]00.* · Prepagado .*2[.,]00/);
    expect(lineaOrigenSaldo(conVence, 'en')).toMatch(/^Gift \$3\.00 · Prepaid \$2\.00$/);
    // Todo regalo sin fecha cercana: no se dice nada de más.
    const sinVence = cot({
      saldoDivoox: { disponible: 300, moneda: 'USD', regalo: 300, prepago: 0, vencePronto: null },
    }).saldoDivoox;
    expect(lineaRegaloPorVencer(sinVence, 'es')).toBeNull();
    expect(lineaOrigenSaldo(sinVence, 'es')).toBeNull();
    // La pantalla de pago las usa.
    const pantalla = leer('MetodoPago.tsx');
    expect(pantalla).toContain('pago-saldo-vence');
    expect(pantalla).toContain('pago-saldo-origen');
  });
});

describe('C-PAGO-DIVIDIDO: «Pago Móvil + Efectivo» en la pantalla de pago', () => {
  const cot = (extra: Record<string, unknown> = {}) =>
    ({
      total: 1500,
      moneda: 'USD',
      metodosPago: ['efectivo', 'pago_movil'],
      disponibles: { efectivo: true, pago_movil: true },
      ...extra,
    }) as unknown as Parameters<typeof planDividir>[0];

  it('ofrece dividir el resto, empieza en la mitad y respeta el rango', () => {
    expect(planDividir(cot(), 1000, null)).toEqual({
      rango: { min: 100, max: 900 },
      parte: 500,
      partes: { pagoMovil: 500, efectivo: 500 },
    });
    expect(planDividir(cot(), 1000, 5000)?.parte).toBe(900);
    expect(planDividir(cot(), 1000, 0)?.parte).toBe(100);
  });

  it('no se ofrece si falta un método, si no hay conductor con Pago Móvil o si el resto es chico', () => {
    expect(planDividir(cot({ metodosPago: ['efectivo'] }), 1000, null)).toBeNull();
    expect(
      planDividir(cot({ disponibles: { efectivo: true, pago_movil: false } }), 1000, null),
    ).toBeNull();
    expect(planDividir(cot(), 150, null)).toBeNull();
  });
});

/**
 * C-PAGO-CLARO (6 dic 2026, emergencia de Richard): en «Método de pago» el Saldo Divoox salía en gris
 * («Sin saldo por ahora», interruptor apagado) y Pago Móvil con «Aún no disponible para este viaje»;
 * nadie entendía qué hacer. Ahora el saldo dice cuánto tiene y cuánto le falta, con «Recargar saldo»;
 * el regalo que espera al celular se ofrece ahí; lo apagado dice por qué; y «¿Cómo pagar?» lo explica.
 * En ROJO antes: no existían ni la cuenta ni los textos.
 */
describe('C-PAGO-CLARO', () => {
  it('el saldo dice cuánto falta para este viaje, y nada si alcanza o es reserva', () => {
    const c = cot({ saldoDivoox: { disponible: 0, moneda: 'USD' } });
    expect(estadoSaldo(c, 347, false)).toMatchObject({ disponible: 0, faltan: 347 });
    expect(estadoSaldo(cot(), 300, false).faltan).toBe(200);
    expect(
      estadoSaldo(cot({ saldoDivoox: { disponible: 500, moneda: 'USD' } }), 300, false).faltan,
    ).toBe(0);
    expect(estadoSaldo(c, 347, true).faltan).toBe(0);
  });

  it('el regalo que espera al celular se ofrece (y no en una reserva)', () => {
    const c = cot({ saldoDivoox: { disponible: 0, moneda: 'USD', bienvenidaPorConfirmar: 500 } });
    expect(estadoSaldo(c, 347, false).bienvenida).toBe(500);
    expect(estadoSaldo(c, 347, true).bienvenida).toBeNull();
    expect(estadoSaldo(cot(), 347, false).bienvenida).toBeNull();
  });

  it('lo apagado dice por qué, nunca «Aún no disponible»', () => {
    const es = razonNoDisponible('pago_movil', 'Pago Móvil', 'es');
    expect(es).toMatch(/no hay conductores cerca que reciban Pago Móvil/);
    expect(es).toMatch(/efectivo/);
    expect(razonNoDisponible('pago_movil', 'Pago Móvil', 'en')).toMatch(
      /No nearby drivers take Pago Móvil/,
    );
    for (const t of [es, razonNoDisponible('tarjeta', 'Tarjeta', 'es')])
      expect(t).not.toMatch(/Aún no disponible|[Pp]ronto/);
  });

  it('la pantalla: nunca gris, «Tienes», «Te faltan», «Recargar saldo», el regalo y «¿Cómo pagar?»', () => {
    const s = leer('MetodoPago.tsx');
    expect(s).not.toMatch(/opacity: saldo\.disponible/);
    expect(s).not.toMatch(/Sin saldo por ahora|No balance right now/);
    for (const id of [
      'pago-saldo-faltan',
      'pago-saldo-recargar',
      'pago-saldo-bienvenida',
      'pago-saldo-confirmar-celular',
      'pago-como-pagar-abrir',
      'pago-como-pagar',
    ])
      expect(s).toContain(`testID="${id}"`);
    for (const texto of [
      'Tienes ${m}',
      'You have ${m}',
      "'Recargar saldo'",
      "comoPagar: '¿Cómo pagar?'",
    ])
      expect(s).toContain(texto);
    expect(s).toContain('<ConfirmarCelularAhora');
  });

  it('las dos pantallas que piden vuelven a cotizar al confirmar el celular', () => {
    expect(leer('PedirMoto.tsx')).toMatch(/<MetodoPago[\s\S]{0,900}actualizar=\{/);
    expect(leer('ConfirmarMismaRuta.tsx')).toMatch(/<MetodoPago[\s\S]{0,900}actualizar=\{/);
  });
});
