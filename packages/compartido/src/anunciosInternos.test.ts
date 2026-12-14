import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  ANUNCIOS_INTERNOS,
  FOTOS_ANUNCIO,
  PALABRAS_PROHIBIDAS_ANUNCIO,
  anuncioParaMostrar,
  anunciosDelServidor,
  diaDelAnuncio,
  llaveAnuncioVisto,
  servicioAbierto,
  textosAnuncio,
} from './anunciosInternos';
import { pantallaDeEnlaceDriver, appDeRuta } from './enlacesApp';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const leer = (...p: string[]) => readFileSync(join(__dirname, '..', '..', '..', ...p), 'utf8');

// C-ANUNCIO-INTERNO: una sola pieza decide qué anuncio interno sale, a quién, dónde y cada cuánto.
const flota = ANUNCIOS_INTERNOS.find((a) => a.id === 'flota-pesada-2027')!;
const nada = () => null;

describe('C-ANUNCIO-INTERNO: la pieza única de anuncios internos', () => {
  it('existe el anuncio de flota pesada, solo para conductores (C-ANUNCIO-RESTAURANTES), en todos los países', () => {
    expect(flota).toBeDefined();
    expect([...flota.publico]).toEqual(['conductores']);
    expect(flota.paises).toBe('todos');
    expect(flota.ciudades).toBe('todas');
    expect(flota.cadaDias).toBe(1);
  });

  it('sale el 9 de diciembre y el 14 de enero; el 15 de enero se apaga solo', () => {
    const ver = (hoy: string) => anuncioParaMostrar({ publico: 'conductores', hoy, visto: nada });
    expect(ver('2026-12-09')?.id).toBe('flota-pesada-2027');
    expect(ver('2027-01-14')?.id).toBe('flota-pesada-2027');
    expect(ver('2027-01-15')).toBeNull();
    expect(ver('2027-03-01')).toBeNull();
    expect(ver('2026-12-08')).toBeNull();
  });

  it('una vez al día por persona: visto hoy no sale; visto ayer sí', () => {
    const llave = llaveAnuncioVisto('flota-pesada-2027');
    const vistoHoy = (k: string) => (k === llave ? '2026-12-20' : null);
    expect(
      anuncioParaMostrar({ publico: 'conductores', hoy: '2026-12-20', visto: vistoHoy }),
    ).toBeNull();
    expect(
      anuncioParaMostrar({ publico: 'conductores', hoy: '2026-12-21', visto: vistoHoy })?.id,
    ).toBe('flota-pesada-2027');
  });

  it('un público que no es el suyo no lo ve (los restaurantes no)', () => {
    expect(
      anuncioParaMostrar({ publico: 'restaurantes', hoy: '2026-12-20', visto: nada }),
    ).toBeNull();
  });

  it('un anuncio con países o ciudades solo sale donde toca', () => {
    const local = {
      ...flota,
      publico: ['clientes'] as const,
      id: 'solo-valencia',
      paises: ['VE'] as const,
      ciudades: ['valencia'] as const,
    };
    const ver = (pais?: string, ciudad?: string) =>
      anuncioParaMostrar({
        publico: 'clientes',
        hoy: '2026-12-20',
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

  it('el «visto» va en el celular o el navegador, nunca en la base', () => {
    for (const f of [
      ['packages', 'movil', 'src', 'AnuncioInterno.tsx'],
      ['apps', 'panel', 'src', 'sitio', 'AnuncioInternoWeb.tsx'],
    ]) {
      const s = leer(...f);
      // Solo LEE qué servicios hay abiertos; nada se escribe por mirar.
      expect(s).not.toMatch(/'(POST|PUT|PATCH|DELETE)'|method:/);
      expect(s).toContain('/datos/servicios');
      expect(s).toContain('llaveAnuncioVisto(a.id)');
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

// C-ANUNCIO-RESTAURANTES (14 dic 2026, orden urgente de Richard por Gerencia: «Un restaurante es más
// importante que un camión»): el cliente ve el aviso de restaurantes; el conductor, el del camión.
const rest = ANUNCIOS_INTERNOS.find((a) => a.id === 'restaurantes-2027')!;

describe('C-ANUNCIO-RESTAURANTES: el cliente ve el de restaurantes y el conductor el del camión', () => {
  it('a un cliente le sale el de restaurantes, nunca el del camión', () => {
    for (const hoy of ['2026-12-14', '2026-12-20', '2027-01-10', '2027-06-01'])
      expect(anuncioParaMostrar({ publico: 'clientes', hoy, visto: nada })?.id).toBe(
        'restaurantes-2027',
      );
    expect(
      ANUNCIOS_INTERNOS.filter((a) => a.publico.includes('clientes')).map((a) => a.id),
    ).toEqual(['restaurantes-2027']);
  });

  it('a un conductor le sale el del camión, nunca el de restaurantes', () => {
    expect(anuncioParaMostrar({ publico: 'conductores', hoy: '2026-12-20', visto: nada })?.id).toBe(
      'flota-pesada-2027',
    );
    expect(rest.publico).not.toContain('conductores');
  });

  it('dice lo que ordenó Richard, en español y en inglés, una vez al día', () => {
    expect(textosAnuncio(rest, 'es')).toMatchObject({
      titulo: '¿Tienes un restaurante o un negocio de comida?',
      cuerpo: 'Súmalo a Divoox y recibe pedidos.',
      boton: 'Registrar mi restaurante',
    });
    expect(textosAnuncio(rest, 'en').titulo).toBe('Do you have a restaurant or a food business?');
    expect(textosAnuncio(rest, 'en').boton).toBe('Register my restaurant');
    expect(rest.cadaDias).toBe(1);
    expect(rest.paises).toBe('todos');
    const llave = llaveAnuncioVisto(rest.id);
    const vistoHoy = (k: string) => (k === llave ? '2026-12-20' : null);
    expect(
      anuncioParaMostrar({ publico: 'clientes', hoy: '2026-12-20', visto: vistoHoy }),
    ).toBeNull();
  });

  it('lleva la foto real del restaurante y abre el registro de comercio del panel', () => {
    expect(rest.foto).toBe('restaurante');
    expect(FOTOS_ANUNCIO.restaurante).toBe('/marca/anuncios/restaurante.webp');
    for (const p of [
      ['apps', 'panel', 'public', 'marca', 'anuncios', 'restaurante.webp'],
      ['packages', 'movil', 'assets', 'anuncios', 'restaurante.webp'],
    ])
      expect(existsSync(join(__dirname, '..', '..', '..', ...p))).toBe(true);
    expect(rest.enlace).toBe('/panel?registro=restaurante');
    // El panel nunca abre una app: siempre la web del registro.
    expect(appDeRuta(rest.enlace)).toBeNull();
    expect(leer('apps', 'panel', 'src', 'panel', 'Acceso.tsx')).toContain(
      "get('registro') === 'restaurante'",
    );
  });

  it('el servidor manda la lista y las apps la usan (se cambia sin compilar)', () => {
    expect(anunciosDelServidor({ anuncios: [...ANUNCIOS_INTERNOS] })).toHaveLength(
      ANUNCIOS_INTERNOS.length,
    );
    expect(anunciosDelServidor(null)).toBeNull();
    expect(anunciosDelServidor({ anuncios: [{ id: 'roto' }] })).toBeNull();
    expect(anunciosDelServidor({ anuncios: [] })).toEqual([]);
    expect(leer('packages', 'movil', 'src', 'AnuncioInterno.tsx')).toContain(
      '/datos/anuncios-internos?publico=${publico}',
    );
    expect(leer('apps', 'panel', 'src', 'sitio', 'AnuncioInternoWeb.tsx')).toContain(
      "'/datos/anuncios-internos?publico=clientes'",
    );
    expect(leer('apps', 'servidor', 'src', 'rutas', 'anuncios.ts')).toContain(
      "anuncios.get('/anuncios-internos'",
    );
  });
});
