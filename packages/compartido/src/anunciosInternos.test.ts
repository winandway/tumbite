import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  ANUNCIOS_INTERNOS,
  PALABRAS_PROHIBIDAS_ANUNCIO,
  PERSONA_ANUNCIO_VALIDA,
  TOPE_POR_PERSONA_ANUNCIO,
  anuncioParaMostrar,
  anuncioVigente,
  anuncioVivo,
  anunciosVivosDe,
  conteoTrasCerrarlo,
  conteoTrasVerlo,
  diaDelAnuncio,
  guardarConteoAnuncio,
  leerConteoAnuncio,
  llaveAnuncioVisto,
  nuevaPersonaAnuncio,
  servicioAbierto,
  textosAnuncio,
} from './anunciosInternos';
import { pantallaDeEnlaceDriver, appDeRuta } from './enlacesApp';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const leer = (...p: string[]) => readFileSync(join(__dirname, '..', '..', '..', ...p), 'utf8');

// C-ANUNCIO-INTERNO: una sola pieza decide qué anuncio interno sale, a quién, dónde y cada cuánto.
const flota = ANUNCIOS_INTERNOS.find((a) => a.id === 'flota-pesada-2027')!;
const resto = ANUNCIOS_INTERNOS.find((a) => a.id === 'restaurantes-divoox-2027')!;
const nada = () => null;
/** El anuncio con sus fechas originales, solo para probar las reglas de la pieza. */
const L = [{ ...flota, hasta: '2027-01-15' }];
const TODOS = new Set(ANUNCIOS_INTERNOS.map((a) => a.id));
const VIVOS = new Set(['flota-pesada-2027']);

describe('C-ANUNCIOS-CON-TOPE (Richard, 16 dic 2026): ningún anuncio sin tope', () => {
  it('todo anuncio del catálogo trae fecha de fin, tope por persona y meta de alcance', () => {
    for (const a of ANUNCIOS_INTERNOS) {
      expect(a.hasta, a.id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(a.hasta > a.desde, a.id).toBe(true);
      expect(a.topePorPersona, a.id).toBeGreaterThanOrEqual(1);
      expect(a.topePorPersona, a.id).toBeLessThanOrEqual(TOPE_POR_PERSONA_ANUNCIO);
      expect(a.metaAlcance, a.id).toBeGreaterThan(0);
      expect(a.superficies.length, a.id).toBeGreaterThan(0);
    }
  });

  it('tope por persona: dos veces como mucho, nunca dos días seguidos', () => {
    const conteos = new Map<string, string>();
    const llave = llaveAnuncioVisto('flota-pesada-2027');
    const ver = (hoy: string) =>
      anuncioParaMostrar({
        publico: 'conductores',
        superficie: 'driver',
        hoy,
        vivos: VIVOS,
        visto: (k) => conteos.get(k),
        lista: L,
      });
    const mirar = (hoy: string) => {
      const a = ver(hoy);
      if (a) {
        const { conteo } = conteoTrasVerlo(leerConteoAnuncio(conteos.get(llave)), hoy);
        conteos.set(llave, guardarConteoAnuncio(conteo));
      }
      return a?.id ?? null;
    };
    expect(mirar('2026-12-20')).toBe('flota-pesada-2027');
    expect(mirar('2026-12-20')).toBeNull(); // el mismo día, no
    expect(mirar('2026-12-21')).toBeNull(); // al día siguiente, no
    expect(mirar('2026-12-22')).toBe('flota-pesada-2027'); // dos días después, la segunda
    for (const hoy of ['2026-12-24', '2026-12-30', '2027-01-10']) expect(mirar(hoy)).toBeNull();
  });

  it('cerrarlo o tocar su botón: no vuelve más', () => {
    const llave = llaveAnuncioVisto('flota-pesada-2027');
    const cerrado = guardarConteoAnuncio(
      conteoTrasCerrarlo(conteoTrasVerlo(leerConteoAnuncio(null), '2026-12-20').conteo),
    );
    expect(
      anuncioParaMostrar({
        publico: 'conductores',
        superficie: 'driver',
        hoy: '2026-12-25',
        vivos: VIVOS,
        visto: (k) => (k === llave ? cerrado : null),
        lista: L,
      }),
    ).toBeNull();
  });

  it('solo la primera vez cuenta para el alcance; un conteo roto nunca da de más', () => {
    expect(conteoTrasVerlo(leerConteoAnuncio(null), '2026-12-20').primera).toBe(true);
    const una = conteoTrasVerlo(leerConteoAnuncio(null), '2026-12-20').conteo;
    expect(conteoTrasVerlo(una, '2026-12-22').primera).toBe(false);
    // El «visto» viejo (solo la fecha) cuenta como una vez.
    expect(leerConteoAnuncio('2026-12-10')).toEqual({
      veces: 1,
      ultimo: '2026-12-10',
      cerrado: false,
    });
    expect(leerConteoAnuncio('basura{').cerrado).toBe(true);
  });

  it('interruptor del servidor: lo que el servidor no dice vivo no sale (y sin respuesta, nada)', () => {
    const ver = (vivos: ReadonlySet<string> | null) =>
      anuncioParaMostrar({
        publico: 'conductores',
        superficie: 'driver',
        hoy: '2026-12-20',
        vivos,
        visto: nada,
        lista: L,
      });
    expect(ver(VIVOS)?.id).toBe('flota-pesada-2027');
    expect(ver(new Set())).toBeNull();
    expect(ver(null)).toBeNull();
    expect(anunciosVivosDe({ vivos: ['a', 3] })).toEqual(new Set(['a']));
    expect(anunciosVivosDe({ error: 'x' })).toBeNull();
    expect(anuncioVivo(resto, { apagado: 1, alcanzados: 0 }, '2026-12-20')).toBe(false);
    expect(anuncioVivo(resto, { apagado: 0, alcanzados: 0 }, '2026-12-20')).toBe(true);
    expect(anuncioVivo(resto, undefined, '2026-12-20')).toBe(true);
  });

  it('meta de alcance: al llegar, se apaga solo', () => {
    expect(anuncioVivo(resto, { alcanzados: resto.metaAlcance - 1 }, '2026-12-20')).toBe(true);
    expect(anuncioVivo(resto, { alcanzados: resto.metaAlcance }, '2026-12-20')).toBe(false);
  });

  it('fecha de fin: ese día ya no sale, ni en el servidor ni en el celular', () => {
    expect(anuncioVivo(resto, undefined, resto.hasta)).toBe(false);
    const ver = (hoy: string) =>
      anuncioParaMostrar({ superficie: 'web', hoy, vivos: TODOS, visto: nada });
    expect(ver('2027-01-31')?.id).toBe('restaurantes-divoox-2027');
    expect(ver(resto.hasta)).toBeNull();
  });

  it('el anuncio de restaurantes sale solo en la web pública; ningún camión', () => {
    expect(resto.superficies).toEqual(['web']);
    expect(resto.enlace).toBe('/panel');
    for (const s of ['driver', 'cliente'] as const)
      expect(
        anuncioParaMostrar({ superficie: s, hoy: '2026-12-20', vivos: TODOS, visto: nada }),
      ).toBeNull();
    for (const a of ANUNCIOS_INTERNOS)
      if (a.hasta > '2026-12-16')
        expect(JSON.stringify(a.textos).toLowerCase(), a.id).not.toMatch(/cami[oó]n|truck/);
  });

  it('el número de la persona es al azar y lo acepta el servidor', () => {
    expect(nuevaPersonaAnuncio()).toMatch(PERSONA_ANUNCIO_VALIDA);
    expect('juan@correo.com').not.toMatch(PERSONA_ANUNCIO_VALIDA);
  });
});

describe('C-ANUNCIO-INTERNO: la pieza única de anuncios internos', () => {
  it('el anuncio de flota pesada era para conductores y clientes, en Driver y la app Divoox', () => {
    expect(flota).toBeDefined();
    expect([...flota.publico].sort()).toEqual(['clientes', 'conductores']);
    expect([...flota.superficies].sort()).toEqual(['cliente', 'driver']);
  });

  it('C-ANUNCIOS-CON-TOPE (16 dic 2026, Richard): el anuncio del camión está apagado desde el 15 de diciembre', () => {
    for (const hoy of ['2026-12-15', '2026-12-16', '2026-12-20', '2027-01-14'])
      for (const [publico, superficie] of [
        ['clientes', 'cliente'],
        ['conductores', 'driver'],
        ['clientes', 'web'],
      ] as const) {
        expect(
          anuncioParaMostrar({ publico, superficie, hoy, vivos: TODOS, visto: nada }),
          hoy,
        ).toBeNull();
        expect(anuncioVigente(publico, hoy, superficie), hoy).toBeNull();
      }
    expect(anuncioVivo(flota, undefined, '2026-12-16')).toBe(false);
  });

  it('sale desde su día y el día de su fin se apaga solo', () => {
    const ver = (hoy: string) =>
      anuncioParaMostrar({
        publico: 'clientes',
        superficie: 'cliente',
        hoy,
        vivos: VIVOS,
        visto: nada,
        lista: L,
      });
    expect(ver('2026-12-09')?.id).toBe('flota-pesada-2027');
    expect(ver('2027-01-14')?.id).toBe('flota-pesada-2027');
    expect(ver('2027-01-15')).toBeNull();
    expect(ver('2027-03-01')).toBeNull();
    expect(ver('2026-12-08')).toBeNull();
  });

  it('un público que no es el suyo no lo ve (los restaurantes no)', () => {
    expect(
      anuncioParaMostrar({
        publico: 'restaurantes',
        superficie: 'driver',
        hoy: '2026-12-20',
        vivos: VIVOS,
        visto: nada,
        lista: L,
      }),
    ).toBeNull();
  });

  it('un anuncio con países o ciudades solo sale donde toca', () => {
    const local = {
      ...L[0]!,
      id: 'solo-valencia',
      paises: ['VE'] as const,
      ciudades: ['valencia'] as const,
    };
    const ver = (pais?: string, ciudad?: string) =>
      anuncioParaMostrar({
        publico: 'clientes',
        superficie: 'cliente',
        hoy: '2026-12-20',
        vivos: new Set(['solo-valencia']),
        visto: nada,
        pais,
        ciudad,
        lista: [local],
      });
    expect(ver('VE', 'valencia')?.id).toBe('solo-valencia');
    expect(ver('VE', 'maracay')).toBeNull();
    expect(ver('US', 'valencia')).toBeNull();
    expect(ver()).toBeNull();
  });

  it('textos en español e inglés, sin fecha de arranque y sin «pronto», «próximamente» ni «beta»', () => {
    for (const a of ANUNCIOS_INTERNOS)
      for (const idioma of ['es', 'en'] as const) {
        const t = textosAnuncio(a, idioma);
        const todo =
          `${t.titulo} ${t.cuerpo} ${t.boton} ${t.cerrar} ${t.pistaRegistro ?? ''}`.toLowerCase();
        for (const p of PALABRAS_PROHIBIDAS_ANUNCIO) expect(todo).not.toContain(p);
      }
    // Sin fecha de arranque (Richard, 9 dic): los camiones van ya.
    expect(textosAnuncio(flota, 'es').cuerpo).toContain('Ya puedes');
    // «Pide camiones» solo donde Carga está abierta (Gerencia, 9 dic).
    expect(textosAnuncio(flota, 'es').cuerpo).not.toMatch(/pedir camiones/);
    expect(textosAnuncio(flota, 'en').cuerpo).not.toMatch(/request trucks/);
    expect(textosAnuncio(flota, 'es', true).cuerpo).toContain('pedir camiones');
    expect(textosAnuncio(flota, 'en', true).cuerpo).toContain('request trucks');
    const con = (estado: string) => ({ servicios: [{ id: 'carga', estado }] });
    expect(servicioAbierto(con('disponible'), 'carga')).toBe(true);
    expect(servicioAbierto(con('proximamente'), 'carga')).toBe(false);
    expect(servicioAbierto(null, 'carga')).toBe(false);
    for (const idioma of ['es', 'en'] as const) {
      const t = textosAnuncio(flota, idioma);
      expect(`${t.cuerpo} ${t.pistaRegistro}`).not.toMatch(/15 de enero|January 15/);
    }
    expect(textosAnuncio(flota, 'es').boton).toBe('Registrar mi camión');
  });

  it('el botón lleva al registro del Driver con vehículo de carga', () => {
    expect(appDeRuta(flota.enlace)).toBe('repartidor');
    expect(pantallaDeEnlaceDriver(`https://divoox.com${flota.enlace}`)).toBe('agregarCarga');
    expect(pantallaDeEnlaceDriver('https://divoox.com/driver/truck')).toBe('agregarCarga');
    expect(pantallaDeEnlaceDriver('https://divoox.com/driver/equipo')).toBe('miEquipo');
  });

  it('el día se cuenta en la hora del celular, no en la de Londres', () => {
    expect(diaDelAnuncio(new Date(2026, 11, 9, 23, 30))).toBe('2026-12-09');
    expect(diaDelAnuncio(new Date(2027, 0, 1, 0, 5))).toBe('2027-01-01');
  });
});

describe('C-ANUNCIO-FLOTA-PESADA: el anuncio está puesto en Driver, la app del cliente y la web', () => {
  it('Driver lo muestra en el inicio y su botón abre el registro con el camión elegido', () => {
    const inicio = leer('apps', 'repartidor', 'src', 'Inicio.tsx');
    expect(inicio).toContain(
      `<AnuncioInterno publico="conductores" alTocar={() => setVista('agregarCarga')} />`,
    );
    expect(inicio).toContain(
      "if (pantallaDeEnlaceDriver(enlaceEntrante) === 'agregarCarga') setVista('agregarCarga');",
    );
    expect(inicio).toContain('carroceriaInicial="camion_mudanza"');
  });

  it('la app del cliente y la portada de la web lo muestran', () => {
    expect(leer('apps', 'cliente', 'src', 'app', '_layout.tsx')).toContain(
      '<AnuncioInterno publico="clientes" />',
    );
    expect(leer('apps', 'panel', 'src', 'sitio', 'Landing.tsx')).toContain(
      '<AnuncioInternoWeb idioma={idioma} ahora={ahora} />',
    );
  });

  it('C-ANUNCIOS-CON-TOPE: el conteo va en el celular o el navegador; a la base, solo la primera vez', () => {
    for (const f of [
      ['packages', 'movil', 'src', 'AnuncioInterno.tsx'],
      ['apps', 'panel', 'src', 'sitio', 'AnuncioInternoWeb.tsx'],
    ]) {
      const s = leer(...f);
      // Pregunta al servidor qué anuncios siguen vivos (interruptor, meta y fecha de fin).
      expect(s).toContain("'/datos/anuncios-internos'");
      expect(s).toContain('anunciosVivosDe(');
      expect(s).toContain('llaveAnuncioVisto(a.id)');
      expect(s).toContain('conteoTrasCerrarlo(');
      // Lo único que escribe: el alcance, y solo la primera vez de esa persona.
      expect(s.match(/'POST'/g)?.length ?? 0).toBe(1);
      expect(s).not.toMatch(/'(PUT|PATCH|DELETE)'/);
      expect(s.replace(/\s+/g, ' ')).toMatch(/if \(primera\)[^;]*\/alcance/);
    }
  });

  it('el registro del vehículo deja elegir pick-up y camiones, y nace con el camión desde el anuncio', () => {
    const agregar = leer('apps', 'repartidor', 'src', 'vehiculo', 'AgregarVehiculo.tsx');
    expect(agregar.replace(/\s+/g, ' ')).toContain("tipo: carroceriaInicial ? 'carro' :");
    expect(agregar).toContain("carroceria: (carroceriaInicial ?? 'auto') as string");
    expect(agregar).toContain('anuncioVigente(');
    expect(leer('apps', 'repartidor', 'src', 'vehiculo', 'tiposVehiculo.ts')).toContain(
      'return [...CARROCERIAS];',
    );
  });
});

describe('C-ANUNCIO-FLOTA-PESADA: el botón también llega en la web', () => {
  it('Driver web tiene las rutas /driver/camion y /driver/truck', () => {
    for (const n of ['camion', 'truck'])
      expect(
        existsSync(new URL(`../../../apps/repartidor/src/app/${n}.tsx`, import.meta.url)),
      ).toBe(true);
  });
});
