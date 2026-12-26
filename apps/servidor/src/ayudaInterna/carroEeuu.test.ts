import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { TARIFA_CARRO_EEUU } from '@tumbite/compartido';
import { PAISES_PASAJEROS_ABRIBLES } from '../pasajerosPais';
import { carroEeuuAyuda } from './carroEeuu';

/**
 * C-CARRO-EEUU y C-ZONA-IDIOMA: lo que las dos guías le dicen al equipo tiene que ser lo que hace el
 * código. Si cambia la tarifa, se suma otro servicio en Estados Unidos o algo más empieza a leer el
 * idioma de la ciudad, esto falla y la guía se corrige en el mismo cambio.
 */
const SERVIDOR = join(import.meta.dirname, '..');

function fuentes(dir: string): { ruta: string; texto: string }[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((f) => {
    const ruta = join(dir, f.name);
    if (f.isDirectory()) return fuentes(ruta);
    if (!f.name.endsWith('.ts') || f.name.endsWith('.test.ts')) return [];
    return [{ ruta: ruta.slice(SERVIDOR.length + 1), texto: readFileSync(ruta, 'utf8') }];
  });
}

describe('las guías de Carro en Estados Unidos y del idioma de la ciudad dicen lo que hace el código', () => {
  it('la guía nombra cada precio de la tarifa de mercado, en los dos idiomas', () => {
    const t = TARIFA_CARRO_EEUU;
    const precios = [
      t.base,
      t.porKm,
      t.porMinuto,
      t.minimo,
      t.porMinutoEspera,
      t.cargoCancelacion,
      t.cargoNoSePresento,
    ].map((c) => (c / 100).toFixed(2));
    const es = (carroEeuuAyuda.es.explicacion ?? []).join(' ');
    const en = (carroEeuuAyuda.en.explicacion ?? []).join(' ');
    for (const p of precios) {
      expect(es, `es: falta ${p}`).toContain(p.replace('.', ','));
      expect(en, `en: falta ${p}`).toContain(`$${p}`);
    }
    // El ejemplo: 10 km y 15 minutos.
    const ejemplo = ((t.base + 10 * t.porKm + 15 * t.porMinuto) / 100).toFixed(2);
    expect(es).toContain(ejemplo.replace('.', ','));
    expect(en).toContain(`$${ejemplo}`);
  });

  it('en Estados Unidos solo se puede abrir Carro', () => {
    const servicios = [...PAISES_PASAJEROS_ABRIBLES].filter(([, p]) => p.has('US')).map(([s]) => s);
    expect(servicios).toEqual(['carro']);
  });

  it('el idioma de la ciudad solo lo lee la invitación a llevar un equipo (lo que dice la guía)', () => {
    const leen = fuentes(SERVIDOR)
      .filter((f) => /\bz\.idioma\b/.test(f.texto))
      .map((f) => f.ruta)
      .sort();
    expect(leen).toEqual(['correoInvitacionLider.ts', 'lineas.ts']);
  });
});
