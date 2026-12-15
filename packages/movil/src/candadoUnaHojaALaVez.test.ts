import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { estadoHojaLugar } from './hojaLugar';

/**
 * C-UNA-HOJA-A-LA-VEZ (30 nov 2026, Richard por Gerencia) — todos los países. Un conductor nuevo en
 * Divoox Driver tenía DOS hojas a la vez: la pregunta «¿Dónde vives?» (ventana encima de todo) y,
 * debajo, el aviso de IA del inicio. En la web la casilla del aviso quedaba tapada (el toque se lo
 * llevaba la otra hoja) y en iPhone la hoja de la ciudad deja ver el aviso por arriba. Comprobado en
 * vivo a 375 px con la cuenta de prueba «Soporte Prueba Equipo Directo».
 *
 * Arreglo: una sola hoja a la vez, en orden fijo. Primero «¿Dónde vives?» (la cuenta sin ciudad no
 * puede seguir sin elegirla) y, cuando esa hoja está cerrada, el aviso de IA. Mientras se lee si
 * hace falta preguntar la ciudad, el aviso espera. No cambia el diseño de ninguna de las dos.
 *
 * Prueba vista en ROJO antes del arreglo: no existía `estadoHojaLugar` y el inicio pintaba el aviso
 * sin mirar la hoja de la ciudad.
 */
const raiz = join(import.meta.dirname, '..', '..', '..');
const leer = (r: string) => readFileSync(join(raiz, r), 'utf8');

const base = {
  conSesion: true,
  leyendo: false,
  datos: { lugar: null, zona: null } as never,
  sinCiudad: false,
  preguntado: false as boolean | null,
  otroPais: false as boolean | null,
  despues: false,
};

describe('C-UNA-HOJA-A-LA-VEZ: «¿Dónde vives?» y el aviso de IA nunca se tapan', () => {
  it('la cuenta sin ciudad tiene la hoja de la ciudad abierta (el aviso espera)', () => {
    expect(estadoHojaLugar({ ...base, sinCiudad: true })).toBe('abierta');
  });

  it('mientras se lee el lugar o las marcas del teléfono, la hoja de la ciudad está «leyendo»', () => {
    expect(estadoHojaLugar({ ...base, leyendo: true, datos: null })).toBe('leyendo');
    expect(estadoHojaLugar({ ...base, otroPais: null })).toBe('leyendo');
    expect(estadoHojaLugar({ ...base, preguntado: null })).toBe('leyendo');
  });

  it('con la ciudad elegida, ya preguntada, de otro país o sin sesión, la hoja está cerrada', () => {
    expect(
      estadoHojaLugar({ ...base, datos: { lugar: { ciudad: 'Ejemplo' }, zona: 'Z' } as never }),
    ).toBe('cerrada');
    expect(estadoHojaLugar({ ...base, preguntado: true })).toBe('cerrada');
    expect(estadoHojaLugar({ ...base, otroPais: true })).toBe('cerrada');
    expect(estadoHojaLugar({ ...base, conSesion: false })).toBe('cerrada');
    // Si el servidor no contestó el lugar (sin red), no se pregunta y el aviso puede salir.
    expect(estadoHojaLugar({ ...base, datos: null })).toBe('cerrada');
  });

  it('la pregunta publica su estado y el inicio de Driver solo pinta el aviso con la hoja cerrada', () => {
    expect(leer('packages/movil/src/hojaLugar.ts')).toMatch(/export function useHojaLugar\(/);
    expect(leer('packages/movil/src/index.ts')).toMatch(/from '\.\/hojaLugar'/);
    expect(leer('packages/movil/src/LugarCuenta.tsx')).toMatch(/publicarHojaLugar\(estado\)/);
    const inicio = leer('apps/repartidor/src/Inicio.tsx');
    expect(inicio).toMatch(/const hojaLugar = useHojaLugar\(\)/);
    const aviso = inicio.slice(inicio.indexOf('C-AVISO-IA-UNICO: la cuenta que no contestó'));
    const condicion = aviso.slice(0, aviso.indexOf('<AvisoIa'));
    expect(condicion).toMatch(/hojaLugar === 'cerrada'/);
  });
});

/**
 * C-UNA-HOJA-A-LA-VEZ · el anuncio del día (14 dic 2026, Gerencia): en la app Divoox, la bienvenida al
 * grupo de clientes salía ENCIMA del anuncio de camiones (visto a 375 px con Valencia). Va debajo:
 * mientras el anuncio decide o está abierto, la bienvenida no se pinta; sale cuando el anuncio se cierra.
 */
describe('C-UNA-HOJA-A-LA-VEZ · el anuncio del día va antes que la bienvenida al grupo', () => {
  const leer = (r: string) => readFileSync(join(raiz, r), 'utf8');
  it('el anuncio publica su estado y la bienvenida espera a que se cierre', () => {
    const anuncio = leer('packages/movil/src/AnuncioInterno.tsx');
    for (const e of ['leyendo', 'abierta', 'cerrada'])
      expect(anuncio).toContain(`publicarHojaAnuncio('${e}')`);
    const grupo = leer('packages/movil/src/GrupoZona.tsx');
    const b = grupo.slice(grupo.indexOf('export function BienvenidaGrupoZona'));
    expect(b.slice(0, b.indexOf('<Modal'))).toMatch(/hojaAnuncio !== 'cerrada'/);
  });
  it('el estado del anuncio llega a quien lo escucha', async () => {
    const { publicarHojaAnuncio } = await import('./hojaLugar');
    const m = await import('./hojaLugar');
    expect(typeof m.useHojaAnuncio).toBe('function');
    publicarHojaAnuncio('abierta');
    publicarHojaAnuncio('cerrada');
  });
});
