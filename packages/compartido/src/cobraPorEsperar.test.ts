import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  NOMBRE_ESPERA_PUNTOS,
  PRESUPUESTO_ESPERA,
  REGLA_ESPERA_PUNTOS,
  TEXTOS_ESPERA_PUNTOS,
  centavosPorMinuto,
  contadorEspera,
  dolaresGanadosPorEsperar,
  lemaEsperaPuntos,
  segundosEsperaQueCuentan,
  topeEsperaLlegada,
  puntosPorEspera,
  textosDolarPorEsperar,
  valorPuntosEspera,
} from './esperaPuntos';

/**
 * Candado C-COBRA-POR-ESPERAR (14 dic 2026, nombre elegido por Richard, por Gerencia) — donde está la
 * promoción de los puntos por esperar. El nombre comercial y su línea, iguales en la app, la web, Docs,
 * los términos y Camila, y siempre de acuerdo con lo que el código calcula. Las reglas no cambian.
 */
const raiz = join(import.meta.dirname, '..', '..', '..');
const leer = (r: string) => readFileSync(join(raiz, r), 'utf8');

describe('C-COBRA-POR-ESPERAR', () => {
  it('el nombre y el mensaje son los que eligió Richard', () => {
    expect(NOMBRE_ESPERA_PUNTOS).toEqual({ es: 'Cobra por esperar', en: 'Get paid to wait' });
    expect(lemaEsperaPuntos(REGLA_ESPERA_PUNTOS, 'es')).toBe(
      'Si tu conductor tarda más de diez minutos, cobras por esperar',
    );
    expect(lemaEsperaPuntos(REGLA_ESPERA_PUNTOS, 'en')).toBe(
      'If your driver takes more than ten minutes, you get paid to wait',
    );
    expect(TEXTOS_ESPERA_PUNTOS.es.nombre).toBe('Cobra por esperar');
  });

  // DECISIÓN FINAL DE RICHARD (14 dic 2026): los textos de la tarjeta verde, del contador y de
  // confirmar, tal como los dictó. Si un número o una palabra cambia, esto se pone rojo.
  it('la tarjeta verde, el contador y confirmar dicen lo que dictó Richard', () => {
    const t = TEXTOS_ESPERA_PUNTOS.es;
    const r = REGLA_ESPERA_PUNTOS;
    expect(`${t.lleva(12)} ${t.cobrasDesde(r)}`).toBe(
      'Tu conductor lleva 12 minutos. Desde el minuto 11 cobras 2 centavos por minuto.',
    );
    expect(t.acumulado(37, '$0.74')).toBe('Llevas 37 minutos = $0.74');
    const c = contadorEspera(37, 74, r);
    expect(t.faltanPara(c.faltanMinutos, c.siguienteDolar)).toBe(
      'Te faltan 13 minutos para tu primer dólar.',
    );
    expect(c.hitos).toEqual([1, 2, 3]);
    expect(t.yaCasiTitulo).toBe('¡Ya casi! No te vayas');
    expect(t.puntosPagan).toBe('Tu espera paga el servicio');
    expect(t.agotada).toContain('ya se agotó este mes');
    expect(t.poco).toContain('Queda poco');
    // A la persona se le habla en minutos y dinero, nunca en «puntos».
    for (const idioma of ['es', 'en'] as const) {
      const x = TEXTOS_ESPERA_PUNTOS[idioma];
      const todo = [
        x.lleva(3),
        x.cobrasDesde(r),
        x.ganando(2, '$0.04'),
        x.tope(10),
        x.proximoEn('0:30'),
        x.primeroEn('1:00'),
        x.acumulado(5, '$0.10'),
        x.faltanPara(45, 1),
        x.yaCasiLlevas(2, '$0.04'),
        x.yaCasiAntes(r),
        x.tienes(5, '$0.10'),
        x.teQuedan(5, '$0.10'),
        x.ganaste(5, '$0.10'),
      ].join(' ');
      expect(todo).not.toMatch(/\bpuntos?\b|\bpoints?\b/i);
    }
  });

  it('el código calcula lo que dice: 10 minutos gratis, 2 centavos el minuto, tope 10 minutos (20 centavos)', () => {
    const r = REGLA_ESPERA_PUNTOS;
    expect(puntosPorEspera(11 * 60 - 1, r)).toBe(0);
    expect(puntosPorEspera(11 * 60, r)).toBe(1);
    expect(puntosPorEspera(20 * 60, r)).toBe(10);
    expect(puntosPorEspera(60 * 60, r)).toBe(10);
    expect(valorPuntosEspera(1, r)).toBe(2);
    expect(valorPuntosEspera(10, r)).toBe(20);
    expect(centavosPorMinuto(r)).toBe(2);
    // El ejemplo de Richard: 12 minutos suman 2 (4 centavos), 13 suman 3: van 5 minutos, 10 centavos.
    const a = puntosPorEspera(12 * 60, r);
    const b = puntosPorEspera(13 * 60, r);
    expect([a, valorPuntosEspera(a, r)]).toEqual([2, 4]);
    expect([b, valorPuntosEspera(b, r)]).toEqual([3, 6]);
    expect(valorPuntosEspera(a, r) + valorPuntosEspera(b, r)).toBe(10);
    // El presupuesto: 50 % del servicio del mes anterior; aviso con menos del 20 %; primer mes, 30 días.
    expect(PRESUPUESTO_ESPERA).toEqual({
      porcentajePb: 5_000,
      avisoPocoPb: 2_000,
      diasPrimerMes: 30,
    });
  });

  it('con otra regla de ciudad, el mensaje sale de esa regla y no de un texto fijo', () => {
    const otra = { ...REGLA_ESPERA_PUNTOS, minutosSinPuntos: 5 };
    expect(lemaEsperaPuntos(otra, 'es')).toBe(
      'Si tu conductor tarda más de cinco minutos, cobras por esperar',
    );
    expect(TEXTOS_ESPERA_PUNTOS.es.cobrasDesde(otra)).toContain('minuto 6');
  });

  it('la tarjeta verde, Docs, los términos y Camila llevan el nombre', () => {
    const tarjeta = leer('apps/cliente/src/viajes/EsperaConPuntos.tsx');
    expect(tarjeta).toContain('{t.nombre}');
    expect(tarjeta).toContain('{t.lleva(lleva)} {t.cobrasDesde(regla)}');
    expect(tarjeta).toContain('<ContadorEspera');
    expect(tarjeta).toContain("presupuesto === 'agotada'");
    const guia = leer('apps/panel/src/sitio/docs/esperaPuntos.ts');
    expect(guia).toContain("titulo: 'Cobra por esperar:");
    expect(guia).toContain("titulo: 'Get paid to wait:");
    expect(guia).toContain('¿Qué es Cobra por esperar?');
    expect(guia).toContain('What is Get paid to wait?');
    expect(guia).toContain('2 centavos');
    expect(guia).toContain('2 cents');
    const terminos = leer('apps/panel/src/sitio/legales.ts');
    expect(terminos).toContain('12. Cobra por esperar');
    expect(terminos).toContain('12. Get paid to wait');
    const camila = leer('apps/servidor/src/camila/docsPublicos.ts');
    expect(camila).toContain('Cobra por esperar');
    expect(camila).toContain('Get paid to wait');
    expect(camila).toContain('2 centavos');
  });

  it('solo paga si el conductor llegó por GPS y sin pasar del presupuesto de la ciudad', () => {
    const servidor = leer('apps/servidor/src/esperaPuntos.ts');
    expect(servidor).toContain('l.lejos = 0');
    expect(servidor).toContain('AND ${SQL_LLEGO_CON_GPS}');
    expect(servidor).toContain('Math.min(Number(p.puntos), alcanza)');
  });

  it('la espera que cuenta tiene tope: la llegada estimada × 1,5 y al menos 3 minutos más', () => {
    expect(topeEsperaLlegada(195)).toBe(375);
    expect(topeEsperaLlegada(600)).toBe(900);
    expect(topeEsperaLlegada(1200)).toBe(1800);
    // Sin estimación, 10 minutos.
    expect(topeEsperaLlegada(null)).toBe(900);
    expect(topeEsperaLlegada(0)).toBe(900);
    expect(segundosEsperaQueCuentan(1800, 195)).toBe(375);
    expect(segundosEsperaQueCuentan(200, 195)).toBe(200);
    expect(puntosPorEspera(segundosEsperaQueCuentan(1800, 585))).toBe(4);
  });
});

describe('C-COBRA-DOLAR · la tarjeta «¡Ganaste 1 dólar por esperar!»', () => {
  it('cuenta los dólares enteros de lo ganado y dice el saldo de hoy', () => {
    expect(dolaresGanadosPorEsperar(0)).toBe(0);
    expect(dolaresGanadosPorEsperar(99)).toBe(0);
    expect(dolaresGanadosPorEsperar(100)).toBe(1);
    expect(dolaresGanadosPorEsperar(290)).toBe(2);
    const es = textosDolarPorEsperar(1, 12, 120, 'es');
    expect(es.titulo).toBe('¡Ganaste 1 dólar por esperar!');
    expect(es.etiqueta).toBe('Cobra por esperar');
    expect(es.saldo).toBe('Tu saldo: 12 minutos de espera ($1.20).');
    expect(textosDolarPorEsperar(2, 1, 10, 'es').titulo).toBe('¡Ya ganaste 2 dólares por esperar!');
    expect(textosDolarPorEsperar(2, 1, 10, 'es').saldo).toContain('1 minuto de espera (');
    const en = textosDolarPorEsperar(1, 10, 100, 'en');
    expect(en.titulo).toBe('You earned $1 for waiting!');
    expect(en.etiqueta).toBe('Get paid to wait');
  });

  it('sale en Inicio, en el Inicio de viajes y al terminar el viaje; lo visto queda en el teléfono', () => {
    const tarjeta = leer('apps/cliente/src/viajes/DolarPorEsperar.tsx');
    // Cuenta lo ganado (no el saldo: usar puntos no la repite) y no escribe nada en la nube por mirar.
    expect(tarjeta).toContain('dolaresGanadosPorEsperar(p.ganadosCentavos');
    expect(tarjeta).toContain('almacenTelefono.guardar(llaveDolarVisto(id)');
    expect(tarjeta).not.toMatch(/'(POST|PUT|PATCH)'/);
    expect(leer('apps/servidor/src/esperaPuntos.ts')).toContain('ganadosCentavos:');
    for (const r of [
      'apps/cliente/src/Inicio.tsx',
      'apps/cliente/src/soloViajes/InicioViajes.tsx',
      'apps/cliente/src/viajes/ViajeEnCurso.tsx',
    ])
      expect(leer(r)).toContain('<DolarPorEsperar />');
    // Del mismo estilo de la tarjeta regalo: el degradado y el logo de la marca.
    const estilo = leer('packages/movil/src/TarjetaDolarPorEsperar.tsx');
    expect(estilo).toContain(
      leer('packages/movil/src/TarjetaRegalo.tsx').match(/const DEGRADADO = '[^']+'/)![0],
    );
    expect(estilo).toContain('logo-oscuro.png');
  });
});
