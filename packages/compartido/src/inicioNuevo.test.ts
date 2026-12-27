import { describe, expect, it } from 'vitest';
import { rutaDocsSegura } from './tutoriales';
import {
  CABECERAS_MARCA,
  TOPES_BANNER,
  cabeceraAbierta,
  cabeceraDeMarca,
  SERVICIOS_INICIO,
  destinoDeBanner,
  leerBanner,
  ordenarPorUso,
  rutaBanners,
  accionDeServicio,
  bannerDeCamiones,
  camionesEnInicio,
  rutaDeServicio,
  serviciosAbiertos,
  serviciosDelInicio,
} from './inicioNuevo';
import type { ServicioCatalogo } from './servicios';

/**
 * C-INICIO-NUEVO (17 nov 2026, borrador aprobado por Richard): la lógica sin pantalla del inicio del
 * cliente. Ocho servicios en cuatro columnas, sin pantallas intermedias, portada y promociones del
 * administrador de banners, con respaldo local.
 */
const s = (id: string, accion = 'abrir', orden = 0) => ({
  id,
  nombre: id,
  descripcion: '',
  icono: '',
  orden,
  estado: 'disponible' as const,
  accion: accion as 'abrir',
});

describe('servicios del inicio (C-INICIO-NUEVO)', () => {
  it('el orden del borrador: Comida, Mercado, Farmacia, Licores, Viajes, Moto, Envíos y Más', () => {
    expect(SERVICIOS_INICIO).toEqual([
      'comida',
      'mercado',
      'farmacia',
      'licores',
      'carro',
      'moto',
      'envios',
      'mas',
    ]);
  });

  // C-OCHO-ICONOS-SIEMPRE (18 nov 2026, orden de Richard): los ocho se pintan SIEMPRE, en cualquier
  // ciudad y país, con o sin cuenta. Lo cerrado no se esconde: al tocarlo abre la hoja «aún no hay».
  const OCHO = ['comida', 'mercado', 'farmacia', 'licores', 'carro', 'moto', 'envios', 'mas'];
  it('con un solo servicio abierto, el inicio entrega los ocho en el orden del borrador', () => {
    expect(serviciosDelInicio([s('comida'), s('mas')]).map((x) => x.id)).toEqual(OCHO);
    const lista = [
      s('moto'),
      s('comida'),
      s('farmacia', 'muy_pronto'),
      s('envios', 'no_disponible_zona'),
      s('carro'),
      s('mas'),
    ];
    expect(serviciosDelInicio(lista).map((x) => x.id)).toEqual(OCHO);
  });

  it('sin catálogo todavía (cargando o sin red) también salen los ocho, nunca una pantalla vacía', () => {
    expect(serviciosDelInicio(null).map((x) => x.id)).toEqual(OCHO);
  });

  it('abiertos: solo lo que el catálogo de la ciudad deja abrir', () => {
    const abiertos = serviciosAbiertos([s('comida'), s('moto', 'muy_pronto'), s('envios')]);
    expect([...abiertos].sort()).toEqual(['comida', 'envios']);
    expect(serviciosAbiertos(null).size).toBe(0);
  });

  it('tocar uno abierto navega como antes; uno cerrado abre la hoja «aún no hay» y no navega', () => {
    const cat = [s('comida'), s('moto', 'no_disponible_zona'), s('mas')];
    expect(accionDeServicio('comida', cat)).toEqual({
      tipo: 'navegar',
      ruta: { pathname: '/restaurants' },
    });
    expect(accionDeServicio('moto', cat)).toEqual({ tipo: 'aun_no_hay', servicio: 'moto' });
    expect(accionDeServicio('mercado', cat)).toEqual({ tipo: 'aun_no_hay', servicio: 'mercado' });
    expect(accionDeServicio('mas', cat)).toEqual({ tipo: 'mas' });
    // Comida cerrada en la zona también avisa (nunca una lista vacía sin explicación).
    expect(accionDeServicio('comida', [s('comida', 'no_disponible_zona')])).toEqual({
      tipo: 'aun_no_hay',
      servicio: 'comida',
    });
    // Sin catálogo (sin red) no se afirma que no hay: se navega y la pantalla vuelve a preguntar.
    expect(accionDeServicio('moto', null)).toEqual({
      tipo: 'navegar',
      ruta: { pathname: '/ride', params: { servicio: 'moto' } },
    });
  });

  it('cada servicio abre su pantalla directa: ni «Abrir» ni pantallas intermedias', () => {
    expect(rutaDeServicio('comida')).toEqual({ pathname: '/restaurants' });
    expect(rutaDeServicio('moto')).toEqual({ pathname: '/ride', params: { servicio: 'moto' } });
    expect(rutaDeServicio('carro')).toEqual({ pathname: '/ride', params: { servicio: 'carro' } });
    expect(rutaDeServicio('envios')).toEqual({ pathname: '/ride', params: { servicio: 'envios' } });
    expect(rutaDeServicio('mercado')).toEqual({
      pathname: '/stores',
      params: { servicio: 'mercado' },
    });
    expect(rutaDeServicio('mas')).toBeNull();
    for (const id of SERVICIOS_INICIO)
      expect(JSON.stringify(rutaDeServicio(id) ?? '')).not.toContain('/service/');
  });

  it('«Ordenado por lo que más usas»: con tres usos o más, lo más usado primero; Más sigue al final', () => {
    const lista = serviciosDelInicio([s('comida'), s('moto'), s('carro'), s('envios'), s('mas')]);
    expect(ordenarPorUso(lista, { moto: 1 }).ordenado).toBe(false);
    const r = ordenarPorUso(lista, { moto: 5, envios: 2 });
    expect(r.ordenado).toBe(true);
    expect(r.lista.map((x) => x.id)).toEqual([
      'moto',
      'envios',
      'comida',
      'mercado',
      'farmacia',
      'licores',
      'carro',
      'mas',
    ]);
  });
});

describe('banners del inicio (C-INICIO-BANNERS)', () => {
  it('la ruta pública del administrador de banners, con ciudad, idioma y el último visto', () => {
    expect(rutaBanners('cabecera', { ciudad: 'VE-MER-ELVIGIA', idioma: 'es', excluir: 'b1' })).toBe(
      '/datos/banners?lugar=cabecera&idioma=es&destinos=video%2Cpantalla%2Cguia&ciudad=VE-MER-ELVIGIA&excluir=b1',
    );
    expect(rutaBanners('promociones', { ciudad: null, idioma: 'en' })).toBe(
      '/datos/banners?lugar=promociones&idioma=en&destinos=video%2Cpantalla%2Cguia',
    );
    // C-TUTORIALES-VIDEO: Driver pide los suyos.
    expect(rutaBanners('promociones', { idioma: 'es', app: 'conductor' })).toBe(
      '/datos/banners?lugar=promociones&idioma=es&destinos=video%2Cpantalla%2Cguia&app=conductor',
    );
  });

  it('C-TUTORIALES-VIDEO: el video y la guía se abren dentro de la app; nunca otro sitio', () => {
    const b = (tipo: string, valor: string) =>
      destinoDeBanner({
        id: 'x',
        titulo: 'T',
        texto: '',
        imagen: '',
        codigo: null,
        destino: { tipo, valor },
      });
    expect(b('video', 'request-a-moto')).toEqual({
      pathname: '/tutorial',
      params: { id: 'request-a-moto' },
    });
    expect(b('guia', 'ordering/first-order')).toEqual({
      pathname: '/guia',
      params: { guia: 'ordering/first-order' },
    });
    expect(b('guia', 'https://otro.com/x')).toBeNull();
    expect(b('video', '../../etc')).toBeNull();
    expect(rutaDocsSegura('/es/docs/starter/request-a-moto')).toBe(
      '/es/docs/starter/request-a-moto',
    );
    expect(rutaDocsSegura('https://otro.com/docs/x')).toBeNull();
    expect(rutaDocsSegura('/docs/a/b/c')).toBeNull();
  });

  it('lee el banner que manda el servidor y descarta lo que viene roto', () => {
    expect(
      leerBanner({
        id: 'b1',
        titulo: 'Tu carrera',
        texto: '',
        imagen: 'https://x/media/fotos/banners/a.webp',
        destino: { tipo: 'servicio', valor: 'moto' },
        codigo: 'MOTO50',
      }),
    ).toMatchObject({ id: 'b1', titulo: 'Tu carrera', codigo: 'MOTO50' });
    expect(leerBanner({ id: 'b2' })).toBeNull();
    expect(leerBanner(null)).toBeNull();
  });

  it('el destino de un banner: servicio, restaurante, tienda o cupón', () => {
    const b = (tipo: string, valor: string) =>
      leerBanner({ id: 'x', titulo: 't', destino: { tipo, valor } })!;
    expect(destinoDeBanner(b('servicio', 'moto'))).toEqual({
      pathname: '/ride',
      params: { servicio: 'moto' },
    });
    expect(destinoDeBanner(b('restaurante', 'r1'))).toEqual({ pathname: '/restaurant/r1' });
    expect(destinoDeBanner(b('tienda', 't1'))).toEqual({ pathname: '/store/t1' });
    expect(destinoDeBanner(b('cupon', 'MOTO50'))).toEqual({
      pathname: '/notifications',
      params: { tab: 'regalos' },
    });
  });

  it('las cabeceras de marca no prometen descuentos que no existen (solo la portada, sin código)', () => {
    for (const idioma of ['es', 'en'] as const) {
      const l = CABECERAS_MARCA[idioma];
      expect(l.length).toBe(10);
      for (const x of l) {
        expect(x.codigo).toBeNull();
        expect(x.titulo).not.toMatch(/\$|%|gratis|free|descuento|off|pronto|soon|beta/i);
        // C-BANNER-SIN-CORTES: cabe en un teléfono de 360.
        expect(x.titulo.length).toBeLessThanOrEqual(TOPES_BANNER.titulo);
      }
    }
  });
});

/**
 * C-CABECERAS-MARCA, C-CABECERA-SOLO-ABIERTOS y C-CABECERA-ROTA (27 nov 2026, orden de Richard vía
 * Gerencia): diez cabeceras con todo lo que hace Divoox; solo las de servicios abiertos en la
 * ciudad; y dos aperturas seguidas nunca repiten.
 */
describe('cabeceras de marca (C-CABECERAS-MARCA)', () => {
  const TODOS = new Set([
    'comida',
    'mercado',
    'farmacia',
    'licores',
    'carro',
    'moto',
    'envios',
    'mas',
  ]);

  it('son diez, cada una con su imagen propia y el mismo orden en los dos idiomas', () => {
    const es = CABECERAS_MARCA.es;
    const en = CABECERAS_MARCA.en;
    expect(es.map((c) => c.id)).toEqual(en.map((c) => c.id));
    expect(new Set(es.map((c) => c.local)).size).toBe(10);
    expect(es.map((c) => c.id).sort()).toEqual(
      [
        'marca-aliados',
        'marca-billetera',
        'marca-carro',
        'marca-comida',
        'marca-envios',
        'marca-farmacia',
        'marca-ferreteria',
        'marca-licores',
        'marca-mercado',
        'marca-moto',
      ].sort(),
    );
  });

  it('C-CABECERA-SOLO-ABIERTOS: una cabecera de un servicio cerrado nunca sale', () => {
    // El Vigía hoy: Moto, Carro y Envíos abiertos; Comida y las tiendas, no.
    const vigia = new Set(['moto', 'carro', 'envios']);
    const vistas = new Set<string>();
    let ultima: string | null = null;
    for (let i = 0; i < 40; i++) {
      const c = cabeceraDeMarca('es', ultima, vigia);
      expect(cabeceraAbierta(c, vigia)).toBe(true);
      vistas.add(c.id);
      ultima = c.id;
    }
    expect([...vistas].sort()).toEqual(
      ['marca-aliados', 'marca-billetera', 'marca-carro', 'marca-envios', 'marca-moto'].sort(),
    );
    // Sin Carro en la ciudad, la de Carro no sale nunca (ni la de Comida sin restaurantes).
    for (const c of CABECERAS_MARCA.es)
      if (c.id === 'marca-carro' || c.id === 'marca-comida')
        expect(cabeceraAbierta(c, new Set(['moto']))).toBe(false);
  });

  it('C-CABECERA-ROTA: dos aperturas seguidas no repiten, y todas tienen su turno', () => {
    let ultima: string | null = null;
    const vistas: string[] = [];
    for (let i = 0; i < 10; i++) {
      const c = cabeceraDeMarca('en', ultima, TODOS);
      expect(c.id).not.toBe(ultima);
      vistas.push(c.id);
      ultima = c.id;
    }
    expect(new Set(vistas).size).toBe(10);
  });

  it('en una ciudad sin nada abierto sale la que no promete ningún servicio', () => {
    const c = cabeceraDeMarca('es', null, new Set());
    expect(c.id).toBe('marca-aliados');
    expect(c.requiere).toEqual([]);
    expect(cabeceraDeMarca('es', 'marca-aliados', new Set()).id).toBe('marca-aliados');
  });

  it('cada una lleva a su pantalla (las de un servicio, a ese servicio)', () => {
    for (const c of CABECERAS_MARCA.es) {
      if (c.destino?.tipo === 'servicio') expect(c.requiere).toEqual([c.destino.valor]);
    }
    const por = (id: string) => CABECERAS_MARCA.es.find((c) => c.id === id)!;
    expect(destinoDeBanner(por('marca-billetera'))).toEqual({ pathname: '/wallet' });
    expect(destinoDeBanner(por('marca-ferreteria'))).toEqual({
      pathname: '/stores',
      params: { servicio: 'mas' },
    });
    expect(destinoDeBanner(por('marca-carro'))).toEqual({
      pathname: '/ride',
      params: { servicio: 'carro' },
    });
  });
});

// C-CAMIONES-CLASIFICADOS (26 dic 2026, dictado por Richard) — todos los países.
describe('Camiones en la cuadrícula del inicio (C-CAMIONES-CLASIFICADOS)', () => {
  const servicio = (id: string, accion: ServicioCatalogo['accion']): ServicioCatalogo => ({
    id,
    nombre: id,
    descripcion: '',
    icono: '',
    orden: 1,
    estado: accion === 'abrir' ? 'disponible' : 'proximamente',
    accion,
  });

  it('donde hay Camiones toma el cuarto puesto, el de Licores, y siguen siendo ocho', () => {
    const catalogo = [servicio('licores', 'abrir'), servicio('camiones', 'abrir')];
    expect(camionesEnInicio(catalogo)).toBe(true);
    expect(serviciosDelInicio(catalogo).map((x) => x.id)).toEqual([
      'comida',
      'mercado',
      'farmacia',
      'camiones',
      'carro',
      'moto',
      'envios',
      'mas',
    ]);
    expect(accionDeServicio('camiones', catalogo)).toEqual({
      tipo: 'navegar',
      ruta: { pathname: '/trucks' },
    });
  });

  it('con Camiones apagado el inicio queda como siempre, con Licores en su puesto', () => {
    for (const catalogo of [null, [], [servicio('camiones', 'muy_pronto')]]) {
      expect(camionesEnInicio(catalogo)).toBe(false);
      expect(serviciosDelInicio(catalogo).map((x) => x.id)).toEqual([...SERVICIOS_INICIO]);
    }
  });

  it('el banner «Contrata camiones» lleva a Camiones, igual que el cuadro, en los dos idiomas', () => {
    for (const idioma of ['es', 'en'] as const) {
      const b = bannerDeCamiones(idioma);
      expect(destinoDeBanner(b)).toEqual({ pathname: '/trucks' });
      expect(b.titulo.length).toBeLessThanOrEqual(TOPES_BANNER.titulo);
      expect(b.texto.length).toBeLessThanOrEqual(TOPES_BANNER.texto);
      expect(b.codigo).toBeNull();
    }
    expect(bannerDeCamiones('es').titulo).toBe('Contrata camiones');
  });

  it('C-CAMIONES-DICE-VENEZUELA: en Venezuela, el texto aprobado; fuera, los dos idiomas dicen Venezuela', () => {
    expect(bannerDeCamiones('es').texto).toBe('Fletes y mudanzas en tu ciudad');
    expect(bannerDeCamiones('es', true).texto).toBe('Fletes y mudanzas en Venezuela');
    expect(bannerDeCamiones('en', true).texto).toBe('Hauling and moving in Venezuela');
    expect(bannerDeCamiones('es', true).texto.length).toBeLessThanOrEqual(TOPES_BANNER.texto);
  });
});
