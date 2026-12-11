import { describe, expect, it } from 'vitest';
import {
  CORREO_ESPACIOS_PAGADOS,
  FOTOS_ESPACIOS,
  SECCIONES_ESPACIOS,
  enlaceCorreoEspacio,
  espacioDeComercio,
  BANNERS_GRANDES,
  BANNERS_LIBRES,
  bannersDelInicio,
  fotoDeComercio,
  fotosDeCuadritos,
  textosBannerLibre,
  etiquetaLibre,
  filasDelInicio,
  textosHojaEspacio,
} from './espaciosInicio';
import { TIPOS_COMERCIO } from './tiendas';

/** C-INICIO-ESPACIOS-GRATIS (Richard, 9 dic 2026): el inicio nunca se ve vacío. */
const seccion = (id: string) => SECCIONES_ESPACIOS.find((s) => s.id === id)!;
const espacio = (s: string, id: string) => seccion(s).espacios.find((x) => x.id === id)!;

describe('C-INICIO-ESPACIOS-GRATIS · catálogo de espacios del inicio', () => {
  it('sin ningún comercio, cada fila sale llena de espacios libres (al menos 24 restaurantes)', () => {
    const filas = filasDelInicio([]);
    expect(filas.map((f) => f.seccion.id)).toEqual([
      'restaurantes',
      'supermercados',
      'bebidas',
      'farmacias',
      'ferreterias',
      'tiendas',
      'servicios',
    ]);
    for (const f of filas) {
      expect(f.cuadritos.length).toBeGreaterThan(1);
      expect(f.cuadritos.every((c) => c.tipo === 'libre')).toBe(true);
    }
    expect(filas[0]!.cuadritos.length).toBeGreaterThanOrEqual(24);
  });

  it('trae las categorías que pidió Richard', () => {
    const ids = SECCIONES_ESPACIOS.flatMap((s) => s.espacios.map((x) => x.id));
    for (const id of [
      'pizza',
      'hamburguesa',
      'gourmet',
      'broaster',
      'pollo',
      'arepas',
      'empanadas',
      'criolla',
      'menu',
      'parrilla',
      'cachapas',
      'china',
      'sushi',
      'pastas',
      'mexicana',
      'shawarma',
      'peruana',
      'perros',
      'sandwich',
      'alitas',
      'saludable',
      'vegetariana',
      'jugos',
      'desayunos',
      'cafeteria',
      'panaderia',
      'heladeria',
      'tortas',
      'mariscos',
      'supermercado',
      'abasto',
      'bodega',
      'fruteria',
      'carniceria',
      'charcuteria',
      'botellon',
      'licoreria',
      'farmacia',
      'naturista',
      'perfumeria',
      'bebes',
      'ferreteria',
      'pinturas',
      'repuestos',
      'electro',
      'celulares',
      'mascotas',
      'floristeria',
      'globos',
      'papeleria',
      'ropa',
      'lavanderia',
      'viajes',
      'autobus',
      'entradas',
      'hotel',
      'clinica',
      'peluqueria',
      'gimnasio',
      'taller',
      'tecnicos',
    ])
      expect(ids).toContain(id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(espacio('restaurantes', 'pastas').es.muestra).toBe('La casa del espagueti');
  });

  it('un comercio real va primero, con su lugar, y quita el espacio libre de su categoría', () => {
    const filas = filasDelInicio([
      { id: 'r1', nombre: 'Pizza Roma', imagen: null, tipo: 'restaurante', categoria: 'Pizzería' },
      { id: 't1', nombre: 'Farmacia San José', imagen: null, tipo: 'farmacia' },
    ]);
    const rest = filas[0]!;
    expect(rest.reales).toBe(1);
    expect(rest.cuadritos[0]).toMatchObject({ tipo: 'real', comercio: { id: 'r1' } });
    expect(rest.cuadritos.some((c) => c.tipo === 'libre' && c.espacio.id === 'pizza')).toBe(false);
    expect(rest.cuadritos.some((c) => c.tipo === 'libre' && c.espacio.id === 'sushi')).toBe(true);
    const farm = filas.find((f) => f.seccion.id === 'farmacias')!;
    expect(farm.cuadritos[0]).toMatchObject({ tipo: 'real', comercio: { id: 't1' } });
    expect(farm.cuadritos.some((c) => c.tipo === 'libre' && c.espacio.id === 'farmacia')).toBe(
      false,
    );
    // Un restaurante nunca cae en la fila de farmacias ni al revés.
    expect(farm.cuadritos.some((c) => c.tipo === 'real' && c.comercio.id === 'r1')).toBe(false);
  });

  it('un real sin categoría conocida igual va primero y no borra ningún libre', () => {
    const f = filasDelInicio([
      { id: 'x', nombre: 'El Rincón', imagen: null, tipo: 'restaurante' },
    ])[0]!;
    expect(f.cuadritos[0]!.tipo).toBe('real');
    expect(f.cuadritos.length).toBe(seccion('restaurantes').espacios.length + 1);
    expect(espacioDeComercio(seccion('restaurantes'), { nombre: 'Taquería Lupita' })?.id).toBe(
      'mexicana',
    );
  });

  it('cada tipo de comercio que existe tiene su fila (ninguno se queda sin lugar)', () => {
    const conFila = new Set(SECCIONES_ESPACIOS.flatMap((s) => s.tipos));
    for (const t of TIPOS_COMERCIO) expect(conFila.has(t)).toBe(true);
  });

  it('la hoja dice el artículo y el género correctos, en español y en inglés', () => {
    const r = seccion('restaurantes');
    const pizza = textosHojaEspacio(espacio('restaurantes', 'pizza'), r, 'es');
    expect(pizza.titulo).toBe('Este espacio está disponible para una pizzería, totalmente gratis');
    expect(pizza.sub).toMatch(/^¿Tienes una pizzería\? Súbela aquí/);
    expect(pizza.boton).toBe('Subir mi pizzería gratis');
    const sushi = textosHojaEspacio(espacio('restaurantes', 'sushi'), r, 'es');
    expect(sushi.titulo).toContain('para un restaurante de sushi');
    expect(sushi.sub).toContain('Súbelo aquí');
    const en = textosHojaEspacio(espacio('restaurantes', 'pastas'), r, 'en');
    expect(en.titulo).toBe('This spot is available for an Italian restaurant, totally free');
    expect(en.boton).toBe('Add my Italian restaurant for free');
    expect(etiquetaLibre(r, 'es')).toBe('Disponible · Gratis');
  });

  it('la sección sin delivery cobra 360 al año, regala un mes y escribe al correo', () => {
    const s = seccion('servicios');
    expect(s.gratis).toBe(false);
    const h = textosHojaEspacio(espacio('servicios', 'viajes'), s, 'es');
    expect(h.sub).toBe(
      'Aparece aquí por 360 dólares al año. Contrato de un año y te regalamos un mes.',
    );
    expect(h.titulo).not.toContain('gratis');
    expect(
      enlaceCorreoEspacio(espacio('servicios', 'viajes'), 'es').startsWith(
        `mailto:${CORREO_ESPACIOS_PAGADOS}?subject=`,
      ),
    ).toBe(true);
  });

  it('los textos en inglés son de Estados Unidos (nada de bolívares ni ciudades de Venezuela)', () => {
    const todo = JSON.stringify(SECCIONES_ESPACIOS.flatMap((s) => s.espacios.map((x) => x.en)));
    expect(todo).not.toMatch(/Vigía|Caracas|Bs\.|bolívar|pago móvil/i);
    expect(JSON.stringify(SECCIONES_ESPACIOS)).not.toMatch(
      /\b(Pronto|Coming soon|startup|beta)\b/i,
    );
  });

  it('cada foto del catálogo tiene nombre de archivo simple', () => {
    for (const f of FOTOS_ESPACIOS) expect(f).toMatch(/^[a-z0-9]+$/);
  });
});

describe('C-INICIO-ESPACIOS-GRATIS · «Nuevos negocios» y banners grandes', () => {
  const ahora = Date.parse('2026-12-09T12:00:00Z');
  const c = (id: string, tipo: string, creadoEn: string | null, imagen: string | null = null) => ({
    id,
    nombre: id,
    imagen,
    tipo,
    creadoEn,
  });

  it('lo nuevo sale primero en «Nuevos negocios», el más nuevo adelante, y luego en su categoría', () => {
    const filas = filasDelInicio(
      [
        c('viejo', 'restaurante', '2026-01-01 10:00:00'),
        c('ferreteria-nueva', 'ferreteria', '2026-12-01 10:00:00'),
        c('resto-nuevo', 'restaurante', '2026-12-08 10:00:00'),
      ],
      ahora,
    );
    expect(filas[0]!.seccion.id).toBe('nuevos');
    expect(filas[0]!.cuadritos.map((x) => x.tipo === 'real' && x.comercio.id)).toEqual([
      'resto-nuevo',
      'ferreteria-nueva',
    ]);
    const ferre = filas.find((f) => f.seccion.id === 'ferreterias')!;
    expect(ferre.cuadritos[0]).toMatchObject({ comercio: { id: 'ferreteria-nueva' } });
    const rest = filas.find((f) => f.seccion.id === 'restaurantes')!;
    expect(rest.reales).toBe(2);
  });

  it('sin comercios nuevos la fila no sale (nunca una fila vacía)', () => {
    const filas = filasDelInicio([c('viejo', 'restaurante', '2026-01-01 10:00:00')], ahora);
    expect(filas[0]!.seccion.id).toBe('restaurantes');
    expect(filas.every((f) => f.cuadritos.length > 0)).toBe(true);
  });

  it('cinco banners grandes: el comercio real va primero y el relleno invita', () => {
    const solo = bannersDelInicio([]);
    expect(solo).toHaveLength(BANNERS_GRANDES);
    expect(solo.every((b) => b.tipo === 'libre')).toBe(true);
    const con = bannersDelInicio([c('r1', 'restaurante', null, '/foto.jpg')]);
    expect(con).toHaveLength(BANNERS_GRANDES);
    expect(con[0]).toMatchObject({ tipo: 'real', comercio: { id: 'r1' } });
    expect(textosBannerLibre(libreDe('pizza'), 'es').titulo).toBe('Tu pizzería puede estar aquí');
    expect(textosBannerLibre(libreDe('pizza'), 'en').titulo).toBe('Your pizzeria can be here');
  });

  it('un comercio sin foto usa la de su rubro', () => {
    expect(fotoDeComercio({ tipo: 'ferreteria', nombre: 'El Perno' })).toBe('ferreteria');
    expect(fotoDeComercio({ tipo: 'restaurante', nombre: 'Taquería Lupita' })).toBe('mexicana');
  });
});

describe('C-INICIO-ESPACIOS-GRATIS · ninguna foto se repite en el inicio', () => {
  const ahora = Date.parse('2026-12-09T12:00:00Z');
  const pizzeria = (id: string) => ({
    id,
    nombre: `Pizzería ${id}`,
    imagen: null,
    tipo: 'restaurante',
    creadoEn: '2026-12-08 10:00:00',
  });

  function todas(comercios: ReturnType<typeof pizzeria>[]) {
    const filas = filasDelInicio(comercios, ahora);
    const cuadritos = [...fotosDeCuadritos(filas).values()].filter(Boolean) as string[];
    const banners = bannersDelInicio(comercios).flatMap((b) =>
      b.tipo === 'libre' ? [b.foto] : [],
    );
    return [...cuadritos, ...banners];
  }

  it('sin comercios y con dos pizzerías sin foto, cada foto sale una sola vez', () => {
    for (const comercios of [[], [pizzeria('a'), pizzeria('b')]]) {
      const fotos = todas(comercios);
      expect(fotos.filter((f, i) => fotos.indexOf(f) !== i)).toEqual([]);
      expect(fotos.filter((f) => /pizza/.test(f))).toEqual(['pizza']);
    }
  });

  it('ningún banner de relleno es de pizza', () => {
    expect(BANNERS_LIBRES.map((b) => (b.tipo === 'libre' ? b.foto : ''))).not.toContain(
      'banner-pizza',
    );
  });
});

function libreDe(id: string) {
  return espacio('restaurantes', id);
}

describe('C-INICIO-ESPACIOS-GRATIS · los nombres de muestra no se confunden con una casilla', () => {
  // El inicio sigue montado debajo de otras pantallas: «Celulares Conecta» chocaba con «Celular».
  it('ningún nombre de muestra contiene la etiqueta de una casilla de formulario', () => {
    const nombres = SECCIONES_ESPACIOS.flatMap((s) =>
      s.espacios.flatMap((x) => [x.es.muestra, x.en.muestra]),
    );
    const casillas =
      /celular|correo|contraseña|dirección|nombre|mobile phone|email|password|address/i;
    expect(nombres.filter((n) => casillas.test(n))).toEqual([]);
  });
});

describe('C-AGUA-RECARGA: la recargadora ocupa el cuadrito del botellón', () => {
  it('un comercio de tipo «agua» sale en «Agua y bebidas», en el botellón y con su foto', () => {
    const c = { id: 'a1', nombre: 'Recargadora La Fuente', tipo: 'agua', categoria: 'Agua' };
    const fila = filasDelInicio([c as never]).find((f) => f.seccion.id === 'bebidas')!;
    expect(fila.reales).toBe(1);
    expect(fila.cuadritos.some((q) => q.clave === 'libre-botellon')).toBe(false);
    expect(fotoDeComercio(c)).toBe('botellon');
  });
});
