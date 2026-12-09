import type { FilaPenetracion } from '@tumbite/compartido';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CiudadesMunicipios } from './CiudadesMunicipios';
import {
  FiltroLugarVerificaciones,
  lugarDeLaDireccion,
  parametrosLugar,
} from './FiltroLugarVerificaciones';
import { gruposAdmin } from './armazon/menus';
import { TEXTOS_PANEL } from './textos';
import { CiudadesGerente } from '../agente/CiudadesGerente';
import { TablaPenetracion } from './TablaPenetracion';

/**
 * C-CIUDADES-MUNICIPIOS (8 dic 2026, orden de Richard) — Venezuela. «Ciudades y municipios» en el
 * superadmin (justo debajo del Embudo de registro), la importación del JSON sin tocar código, el filtro
 * «Dónde vive» de Verificaciones y la misma tabla en el panel del Gerente de Zona.
 */
const FILA = {
  id: 'VE-D-girardot-maracay',
  pais: 'VE',
  estadoCodigo: 'D',
  estado: 'Aragua',
  ciudad: 'Maracay',
  municipio: 'Girardot',
  habitantes: 475000,
  prioridad: 1,
  eje: 'Gran Maracay',
  zonaId: 'VE-ARA-MARACAY',
  clientes: 40,
  conductores: 8,
  comercios: 2,
  registrados: 50,
  verificados: 6,
  pendientes: 4,
  penetracion: (50 / 475000) * 100,
};
const RESPUESTA = {
  ciudades: [FILA],
  zonas: [{ id: 'VE-ARA-MARACAY', nombre: 'Maracay', pais: 'VE' }],
  estados: [{ pais: 'VE', codigo: 'D', nombre: 'Aragua', ciudades: 18 }],
};

type Llamada = { metodo: string; url: string; cuerpo: unknown };
function simularServidor(responder: (l: Llamada) => unknown) {
  const llamadas: Llamada[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const l = {
      metodo: init?.method ?? 'GET',
      url: String(url),
      cuerpo: init?.body ? JSON.parse(String(init.body)) : undefined,
    };
    llamadas.push(l);
    return new Response(JSON.stringify(responder(l) ?? {}), { status: 200 });
  });
  return llamadas;
}

describe('C-CIUDADES-MUNICIPIOS: «Ciudades y municipios»', () => {
  beforeEach(() => window.localStorage.clear());
  afterEach(() => vi.unstubAllGlobals());

  it('va en Personas, justo debajo del Embudo de registro', () => {
    const grupos = gruposAdmin(TEXTOS_PANEL.es, 'es', '/panel/x', '/panel/x', false);
    const claves = grupos.flatMap((g) => g.items.map((i) => i.clave));
    expect(claves.indexOf('cities-catalog')).toBe(claves.indexOf('signups') + 1);
    expect(grupos.flatMap((g) => g.items).find((i) => i.clave === 'cities-catalog')?.texto).toBe(
      'Ciudades y municipios',
    );
  });

  it('muestra cada ciudad con sus habitantes ESTIMADOS, quién vive ahí y la penetración; la ciudad abre Verificaciones', async () => {
    simularServidor(() => RESPUESTA);
    render(<CiudadesMunicipios base="/panel/x" idioma="es" />);
    const fila = await screen.findByTestId('ciudad-VE-D-girardot-maracay');
    expect(fila).toHaveTextContent('Girardot');
    expect(fila).toHaveTextContent('475.000 estimado');
    expect(fila).toHaveTextContent('Prioridad 1');
    expect(fila).toHaveTextContent('0,01 %');
    expect(within(fila).getByRole('link', { name: 'Maracay' })).toHaveAttribute(
      'href',
      '/panel/x/verifications?ciudad=VE-D-girardot-maracay',
    );
    expect(screen.getByRole('columnheader', { name: 'Habitantes (estimado)' })).toBeInTheDocument();
  });

  it('importa el JSON de la lista sin tocar código: dice cuántas lee, cuál fila está mal y manda la zona', async () => {
    const llamadas = simularServidor((l) =>
      l.metodo === 'POST' ? { nuevas: 1, actualizadas: 0, errores: [] } : RESPUESTA,
    );
    render(<CiudadesMunicipios base="/panel/x" idioma="es" />);
    await screen.findByTestId('tabla-penetracion');
    await userEvent.click(screen.getByTestId('ciudades-importar'));
    const lista = [
      {
        estado: 'Carabobo',
        ciudad: 'Valencia',
        municipio: 'Valencia',
        habitantes_estimados: 900000,
        prioridad: 1,
      },
      {
        estado: 'Carabobo',
        ciudad: 'Guacara',
        municipio: 'Guacara',
        habitantes_estimados: 200000,
        prioridad: 9,
      },
    ];
    const archivo = new File([JSON.stringify(lista)], 'carabobo.json', {
      type: 'application/json',
    });
    await userEvent.type(screen.getByTestId('importar-zona'), 'VE-CAR-VALENCIA');
    await userEvent.upload(screen.getByTestId('importar-archivo'), archivo);
    const resumen = await screen.findByTestId('importar-resumen');
    expect(resumen).toHaveTextContent('1 ciudad lista para cargar.');
    expect(resumen).toHaveTextContent('Fila 2: La prioridad va del 1 al 3.');
    await userEvent.click(screen.getByTestId('importar-cargar'));
    await waitFor(() =>
      expect(llamadas.find((l) => l.metodo === 'POST')?.cuerpo).toMatchObject({
        zonaId: 'VE-CAR-VALENCIA',
        ciudades: lista,
      }),
    );
    expect(await screen.findByRole('status')).toHaveTextContent('1 ciudad nueva');
  });

  it('agrega una ciudad a mano con su estado, municipio, habitantes, prioridad y zona', async () => {
    const llamadas = simularServidor((l) =>
      l.metodo === 'POST' ? { ciudad: { ciudad: 'Tocorón' }, nuevas: 1 } : RESPUESTA,
    );
    render(<CiudadesMunicipios base="/panel/x" idioma="es" />);
    await screen.findByTestId('tabla-penetracion');
    await userEvent.click(screen.getByTestId('ciudades-agregar'));
    await userEvent.selectOptions(screen.getByTestId('ciudad-estado'), 'D');
    await userEvent.type(screen.getByTestId('ciudad-nombre'), 'Tocorón');
    await userEvent.type(screen.getByTestId('ciudad-municipio'), 'Zamora');
    await userEvent.type(screen.getByTestId('ciudad-habitantes'), '12.000');
    await userEvent.selectOptions(screen.getByTestId('ciudad-prioridad'), '3');
    await userEvent.type(screen.getByTestId('ciudad-eje'), 'Ruta del Sur');
    await userEvent.type(screen.getByTestId('ciudad-zona'), 'VE-ARA-MARACAY');
    await userEvent.click(screen.getByTestId('ciudad-guardar'));
    await waitFor(() =>
      expect(llamadas.find((l) => l.metodo === 'POST')?.cuerpo).toEqual({
        estado: 'Aragua',
        ciudad: 'Tocorón',
        municipio: 'Zamora',
        habitantes_estimados: 12000,
        prioridad: 3,
        eje: 'Ruta del Sur',
        zona_id: 'VE-ARA-MARACAY',
      }),
    );
  });
});

describe('C-CIUDADES-MUNICIPIOS: segmentar campañas por habitantes, prioridad y eje', () => {
  const fila = (
    id: string,
    ciudad: string,
    habitantes: number,
    prioridad: 1 | 2 | 3,
    eje: string,
  ): FilaPenetracion => ({
    ...FILA,
    id,
    ciudad,
    municipio: ciudad,
    habitantes,
    prioridad,
    eje,
    clientes: 1,
    conductores: 0,
    comercios: 0,
    registrados: 1,
    verificados: 0,
    pendientes: 0,
    penetracion: (1 / habitantes) * 100,
  });
  const FILAS = [
    fila('a', 'Maracay', 475000, 1, 'Gran Maracay'),
    fila('b', 'Turmero', 250000, 1, 'Gran Maracay'),
    fila('c', 'Villa de Cura', 167500, 2, 'Eje Este / Corredor Industrial'),
    fila('d', 'La Victoria', 170000, 2, 'Eje Este / Corredor Industrial'),
    fila('e', 'Camatagua', 22500, 3, 'Costa, Montaña y Sur'),
  ];
  const ciudades = () =>
    screen
      .getAllByTestId(/^ciudad-[a-e]$/)
      .map((tr) => within(tr).getAllByRole('cell')[0]?.textContent);

  it('suma los habitantes de cada eje y el eje filtra la tabla', async () => {
    render(<TablaPenetracion filas={FILAS} idioma="es" />);
    const grande = screen.getByTestId('eje-Gran Maracay');
    expect(grande).toHaveTextContent('725.000 estimado');
    expect(grande).toHaveTextContent('2 ciudades');
    expect(screen.getByTestId('eje-Eje Este / Corredor Industrial')).toHaveTextContent(
      '337.500 estimado',
    );
    await userEvent.click(grande);
    expect(ciudades()).toEqual(['Maracay', 'Turmero']);
    await userEvent.click(grande);
    await userEvent.selectOptions(screen.getByTestId('filtro-eje'), 'e:Costa, Montaña y Sur');
    expect(ciudades()).toEqual(['Camatagua']);
  });

  it('se ordena por habitantes (mayor primero, otro toque invierte) y se filtra por prioridad', async () => {
    render(<TablaPenetracion filas={FILAS} idioma="es" />);
    await userEvent.click(screen.getByTestId('ordenar-habitantes'));
    expect(ciudades()).toEqual(['Maracay', 'Turmero', 'La Victoria', 'Villa de Cura', 'Camatagua']);
    await userEvent.click(screen.getByTestId('ordenar-habitantes'));
    expect(ciudades()[0]).toBe('Camatagua');
    await userEvent.selectOptions(screen.getByTestId('filtro-prioridad'), '2');
    expect(ciudades()).toEqual(['Villa de Cura', 'La Victoria']);
    expect(screen.getByTestId('tabla-penetracion')).toHaveTextContent('337.500 estimado');
  });

  it('«Descargar CSV» baja lo que se está viendo, con habitantes, registrados por tipo y penetración', async () => {
    const blobs: Blob[] = [];
    vi.stubGlobal('URL', {
      ...URL,
      createObjectURL: (b: Blob) => {
        blobs.push(b);
        return 'blob:x';
      },
      revokeObjectURL: () => undefined,
    });
    const clic = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    render(<TablaPenetracion filas={FILAS} idioma="es" />);
    await userEvent.selectOptions(screen.getByTestId('filtro-prioridad'), '1');
    await userEvent.click(screen.getByTestId('descargar-csv'));
    expect(clic).toHaveBeenCalled();
    const texto = await blobs[0]!.text();
    const lineas = texto
      .replace(/^\uFEFF/, '')
      .trim()
      .split('\r\n');
    expect(lineas[0]).toContain(
      'Habitantes estimados,Clientes,Conductores,Comercios,Registrados,Penetración (%)',
    );
    expect(lineas).toHaveLength(3);
    expect(lineas[1]).toContain('Maracay');
    clic.mockRestore();
    vi.unstubAllGlobals();
  });
});

describe('C-CIUDADES-MUNICIPIOS: el filtro «Dónde vive» de Verificaciones', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('arranca con la ciudad de la dirección y la manda a la bandeja', () => {
    const l = lugarDeLaDireccion('?ciudad=VE-D-urdaneta-barbacoas');
    expect(l).toEqual({ estado: 'D', ciudad: 'VE-D-urdaneta-barbacoas' });
    const p = new URLSearchParams();
    parametrosLugar(l, p);
    expect(p.toString()).toBe('ciudad=VE-D-urdaneta-barbacoas');
    const solo = new URLSearchParams();
    parametrosLugar({ estado: 'G', ciudad: '' }, solo);
    expect(solo.toString()).toBe('lugarPais=VE&lugarEstado=G');
  });

  it('con un estado del catálogo ofrece sus ciudades con su municipio', async () => {
    simularServidor(() => RESPUESTA);
    const alCambiar = vi.fn();
    render(
      <FiltroLugarVerificaciones
        valor={{ estado: 'D', ciudad: '' }}
        alCambiar={alCambiar}
        idioma="es"
      />,
    );
    const ciudad = await screen.findByTestId('kyc-lugar-ciudad');
    expect(within(ciudad).getByRole('option', { name: 'Maracay · Girardot' })).toBeInTheDocument();
    await userEvent.selectOptions(ciudad, 'VE-D-girardot-maracay');
    expect(alCambiar).toHaveBeenCalledWith({ estado: 'D', ciudad: 'VE-D-girardot-maracay' });
  });
});

describe('C-CIUDADES-MUNICIPIOS: el Gerente de Zona ve la misma tabla de sus zonas', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('lee /agent/cities y muestra la tabla sin la columna de zona', async () => {
    const llamadas = simularServidor(() => ({ ciudades: [FILA] }));
    render(<CiudadesGerente idioma="es" />);
    const fila = await screen.findByTestId('ciudad-VE-D-girardot-maracay');
    expect(fila).toHaveTextContent('475.000 estimado');
    expect(screen.queryByRole('columnheader', { name: 'Zona' })).toBeNull();
    expect(llamadas[0]?.url).toContain('/datos/agent/cities');
  });

  it('si no es Gerente (403) la sección no aparece', async () => {
    vi.stubGlobal('fetch', async () => new Response('{"error":"no"}', { status: 403 }));
    const { container } = render(<CiudadesGerente idioma="es" />);
    await waitFor(() => expect(container).toBeEmptyDOMElement());
  });
});
