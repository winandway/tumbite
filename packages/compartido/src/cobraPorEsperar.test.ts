import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  NOMBRE_ESPERA_PUNTOS,
  REGLA_ESPERA_PUNTOS,
  TEXTOS_ESPERA_PUNTOS,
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
  it('el nombre y la línea son los que eligió Richard', () => {
    expect(NOMBRE_ESPERA_PUNTOS).toEqual({ es: 'Cobra por esperar', en: 'Get paid to wait' });
    expect(lemaEsperaPuntos(REGLA_ESPERA_PUNTOS, 'es')).toBe(
      'Desde el minuto tres, cada minuto suma. Diez minutos, un dólar',
    );
    expect(lemaEsperaPuntos(REGLA_ESPERA_PUNTOS, 'en')).toBe(
      'From minute three, every minute counts. Ten minutes, one dollar',
    );
    expect(TEXTOS_ESPERA_PUNTOS.es.nombre).toBe('Cobra por esperar');
    expect(TEXTOS_ESPERA_PUNTOS.en.lema(REGLA_ESPERA_PUNTOS)).toContain('From minute three');
  });

  it('la línea dice lo que calcula el código: el primer punto al cumplir el minuto tres, diez puntos un dólar', () => {
    const r = REGLA_ESPERA_PUNTOS;
    expect(puntosPorEspera(3 * 60 - 1, r)).toBe(0);
    expect(puntosPorEspera(3 * 60, r)).toBe(1);
    // «Diez minutos» que suman: del minuto 3 al 12.
    expect(puntosPorEspera(12 * 60, r)).toBe(10);
    expect(valorPuntosEspera(10, r)).toBe(100);
    // Y la tarjeta antes del primer punto dice el mismo minuto.
    expect(TEXTOS_ESPERA_PUNTOS.es.antesDe(r)).toContain('minuto 3');
    expect(TEXTOS_ESPERA_PUNTOS.en.antesDe(r)).toContain('minute 3');
  });

  it('con otra regla de ciudad, la línea sale de esa regla y no de un texto fijo', () => {
    const otra = {
      ...REGLA_ESPERA_PUNTOS,
      minutosSinPuntos: 4,
      puntosUnidad: 20,
      centavosUnidad: 200,
    };
    expect(lemaEsperaPuntos(otra, 'es')).toBe(
      'Desde el minuto cinco, cada minuto suma. Veinte minutos, dos dólares',
    );
    expect(puntosPorEspera(5 * 60, otra)).toBe(1);
  });

  it('la tarjeta verde, Docs, los términos y Camila llevan el nombre', () => {
    const tarjeta = leer('apps/cliente/src/viajes/EsperaConPuntos.tsx');
    expect(tarjeta).toContain('{t.nombre}');
    expect(tarjeta).toContain('{t.lema(regla)}');
    const guia = leer('apps/panel/src/sitio/docs/esperaPuntos.ts');
    expect(guia).toContain("titulo: 'Cobra por esperar:");
    expect(guia).toContain("titulo: 'Get paid to wait:");
    expect(guia).toContain('Desde el minuto tres, cada minuto suma. Diez minutos, un dólar');
    expect(guia).toContain('From minute three, every minute counts. Ten minutes, one dollar');
    expect(guia).toContain('¿Qué es Cobra por esperar?');
    expect(guia).toContain('What is Get paid to wait?');
    const terminos = leer('apps/panel/src/sitio/legales.ts');
    expect(terminos).toContain('12. Cobra por esperar (puntos por esperar)');
    expect(terminos).toContain('12. Get paid to wait (wait points)');
    const camila = leer('apps/servidor/src/camila/docsPublicos.ts');
    expect(camila).toContain('Cobra por esperar');
    expect(camila).toContain('Get paid to wait');
    // Ya no queda el nombre viejo en lo que ve el pasajero.
    for (const texto of [guia, camila]) expect(texto).not.toContain('¡Estás ganando por esperar!');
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
    expect(puntosPorEspera(segundosEsperaQueCuentan(1800, 195))).toBe(4);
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
    expect(es.saldo).toContain('12 puntos');
    expect(textosDolarPorEsperar(2, 1, 10, 'es').titulo).toBe('¡Ya ganaste 2 dólares por esperar!');
    expect(textosDolarPorEsperar(2, 1, 10, 'es').saldo).toContain('1 punto (');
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
