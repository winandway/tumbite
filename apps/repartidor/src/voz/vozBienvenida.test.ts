import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { claveNombre } from './claveNombre';
import frases from './frases.json';
import { NOMBRES_CON_VOZ } from './nombresConVoz';
import {
  idiomaDeVoz,
  momentoDelPaso,
  piezasDeVoz,
  textoDePiezas,
  varianteDe,
  viajeConPasajero,
} from './vozLogica';

// C-VOZ-BIENVENIDA (22 dic 2026, orden de Richard): al iniciar el viaje el celular del conductor
// saluda al pasajero por su nombre y al terminar lo despide e invita a calificar. Audios
// pregrabados una vez; interruptor en Cuenta y bocina en la pantalla del viaje.
const aqui = __dirname;
const pantalla = readFileSync(join(aqui, '..', 'viajes', 'ViajeActivo.tsx'), 'utf8');
const inicio = readFileSync(join(aqui, '..', 'Inicio.tsx'), 'utf8');
const assets = join(aqui, '..', '..', 'assets', 'voz');

describe('C-VOZ-BIENVENIDA · qué suena', () => {
  it('habla al iniciar y al terminar; nunca en «no se presentó» ni en paradas', () => {
    expect(momentoDelPaso('iniciar')).toBe('inicio');
    expect(momentoDelPaso('terminar', 'terminado')).toBe('fin');
    expect(momentoDelPaso('no-se-presento', 'no_show')).toBeNull();
    expect(momentoDelPaso('llegue')).toBeNull();
    expect(momentoDelPaso('paradas/1/seguir')).toBeNull();
  });

  it('solo en viajes con pasajero (Moto, Carro, Motocarro)', () => {
    for (const s of ['moto', 'carro', 'motocarro', null, undefined])
      expect(viajeConPasajero(s)).toBe(true);
    for (const s of ['envios', 'carga', 'motocarga', 'comida', 'flex'])
      expect(viajeConPasajero(s)).toBe(false);
  });

  it('el idioma es el del pasajero; si no se sabe, el de Driver', () => {
    expect(idiomaDeVoz('en', 'es')).toBe('en');
    expect(idiomaDeVoz('es', 'en')).toBe('es');
    expect(idiomaDeVoz(null, 'en')).toBe('en');
    expect(idiomaDeVoz(undefined, 'pt')).toBe('es');
  });

  it('con un nombre que tiene audio: «¡Hola, Gloria!» y después la bienvenida', () => {
    const p = piezasDeVoz({
      momento: 'inicio',
      idioma: 'es',
      nombre: 'Gloria Pérez',
      viajeId: 'v1',
    });
    expect(p[0]).toEqual({ tipo: 'nombre', idioma: 'es', ruta: '/datos/voz/es/gloria-saludo.mp3' });
    expect(p[1]).toMatchObject({ tipo: 'frase', idioma: 'es' });
    expect(textoDePiezas(p, 'Gloria Pérez')).toMatch(/^¡Hola, Gloria! /);
  });

  it('al terminar: la llegada y después «¡Hasta pronto, Gloria!»', () => {
    const p = piezasDeVoz({ momento: 'fin', idioma: 'es', nombre: 'gloria', viajeId: 'v1' });
    expect(p[1]).toEqual({
      tipo: 'nombre',
      idioma: 'es',
      ruta: '/datos/voz/es/gloria-despedida.mp3',
    });
    expect(textoDePiezas(p, 'gloria')).toMatch(/calific|Hasta pronto/);
    expect(textoDePiezas(p, 'Gloria')).toMatch(/¡Hasta pronto, Gloria!$/);
  });

  it('un nombre sin audio no se inventa: la frase va sin nombre', () => {
    const p = piezasDeVoz({ momento: 'inicio', idioma: 'es', nombre: 'Xqzwyv', viajeId: 'v1' });
    expect(p.every((x) => x.tipo === 'frase')).toBe(true);
    expect(textoDePiezas(p, 'Xqzwyv')).not.toContain('Xqzwyv');
    const sinNombre = piezasDeVoz({ momento: 'fin', idioma: 'en', nombre: null, viajeId: 'v1' });
    expect(textoDePiezas(sinNombre, null)).toMatch(/See you soon!$/);
  });

  it('la misma frase para el mismo viaje y varía entre viajes', () => {
    expect(varianteDe('abc', 'inicio', 5)).toBe(varianteDe('abc', 'inicio', 5));
    const vistas = new Set(
      Array.from({ length: 40 }, (_, i) => varianteDe(`viaje-${i}`, 'fin', 5)),
    );
    expect(vistas.size).toBeGreaterThanOrEqual(4);
    for (const v of vistas) expect(v >= 1 && v <= 5).toBe(true);
  });
});

describe('C-VOZ-BIENVENIDA · las frases', () => {
  const todas = (['es', 'en'] as const).flatMap((i) => [
    frases.frases[i].saludo,
    frases.frases[i].despedida,
    ...frases.frases[i].inicio,
    ...frases.frases[i].fin,
    frases.conNombre[i].saludo,
    frases.conNombre[i].despedida,
  ]);

  it('de 3 a 5 variantes por momento y por idioma', () => {
    for (const i of ['es', 'en'] as const)
      for (const m of ['inicio', 'fin'] as const) {
        expect(frases.frases[i][m].length).toBeGreaterThanOrEqual(3);
        expect(frases.frases[i][m].length).toBeLessThanOrEqual(5);
      }
  });

  it('nunca dicen «asistente virtual», «bot» ni «inteligencia artificial» (C-CAMILA-SIN-AVISO)', () => {
    for (const f of todas)
      expect(f).not.toMatch(/asistente|virtual|\bbot\b|inteligencia artificial|\bAI\b|assistant/i);
  });

  it('sin género: nada de «Bienvenido/a» como saludo ni adjetivos de él o ella', () => {
    for (const f of frases.frases.es.inicio.concat(frases.frases.es.fin, frases.frases.es.saludo))
      expect(f).not.toMatch(
        /(^|[¡.] *)bienvenid[oa]s?\b|c[oó]mod[oa]|list[oa]\b|content[oa]|seguro\b|segura\b/i,
      );
  });

  it('cortas, para no distraer: ninguna pasa de 120 letras', () => {
    for (const f of todas) expect(f.length).toBeLessThanOrEqual(120);
  });

  it('cada frase tiene su audio empaquetado en la app', () => {
    for (const i of ['es', 'en'] as const) {
      const n = frases.frases[i];
      const archivos = [
        'saludo',
        'despedida',
        ...n.inicio.map((_, k) => `inicio-${k + 1}`),
        ...n.fin.map((_, k) => `fin-${k + 1}`),
      ];
      for (const a of archivos)
        expect(existsSync(join(assets, i, `${a}.mp3`)), `${i}/${a}.mp3`).toBe(true);
    }
  });

  it('hay nombres frecuentes con audio en los dos idiomas, con su clave limpia', () => {
    expect(NOMBRES_CON_VOZ.es.length).toBeGreaterThan(300);
    expect(NOMBRES_CON_VOZ.en.length).toBeGreaterThan(300);
    for (const k of [...NOMBRES_CON_VOZ.es, ...NOMBRES_CON_VOZ.en]) expect(claveNombre(k)).toBe(k);
    expect(NOMBRES_CON_VOZ.es).toContain('gloria');
    expect(NOMBRES_CON_VOZ.en).toContain('gloria');
  });
});

describe('C-VOZ-BIENVENIDA · la clave del nombre', () => {
  it('solo el primer nombre, sin acentos', () => {
    expect(claveNombre('María José Pérez')).toBe('maria');
    expect(claveNombre('  ÁNGEL  ')).toBe('angel');
    expect(claveNombre("D'Andre")).toBe('dandre');
    expect(claveNombre('')).toBeNull();
    expect(claveNombre('J')).toBeNull();
    expect(claveNombre(null)).toBeNull();
  });
});

describe('C-VOZ-BIENVENIDA · en la app', () => {
  it('la pantalla del viaje avisa a la voz cuando el paso sale bien (con y sin señal)', () => {
    const llamadas = pantalla.match(/avisarVozDelPaso\(nombrePaso, final, viaje, idioma\)/g) ?? [];
    expect(llamadas).toHaveLength(2);
    const i = pantalla.indexOf('else alCambiar();');
    expect(pantalla.slice(i, i + 200)).toContain('avisarVozDelPaso(');
    const j = pantalla.indexOf('sinSenal.alGuardar(fila);');
    expect(pantalla.slice(j, j + 300)).toContain('avisarVozDelPaso(');
  });

  it('la bocina está en la pantalla del viaje y el interruptor en Cuenta', () => {
    expect(pantalla).toContain('<BotonVozViaje viaje={viaje} idioma={idioma} />');
    expect(inicio).toContain('<AjusteVoz />');
  });

  it('la app nunca llama a ElevenLabs ni lleva su llave', () => {
    const carpeta = readdirSync(aqui).filter(
      (f) => /\.(ts|tsx)$/.test(f) && !f.endsWith('.test.ts'),
    );
    for (const f of carpeta) {
      const s = readFileSync(join(aqui, f), 'utf8');
      expect(s, f).not.toMatch(/elevenlabs\.io|xi-api-key|sk_[a-z0-9]{20,}/i);
    }
  });
});
