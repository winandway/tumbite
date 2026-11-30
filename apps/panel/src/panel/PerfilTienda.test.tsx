import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PerfilTienda } from './PerfilTienda';

/**
 * C-PERFIL-TIENDA (29 nov 2026, Richard; caso Villa Recarga) — todos los países. La ficha de un negocio
 * en Verificaciones → «Divoox Merchant» es un perfil de tienda como el de Uber Eats Manager: cabecera,
 * contadores y pestañas; Productos con buscador, categorías, estado, foto, USD y Bs, y existencia.
 * Comprobado en ROJO: sin la pestaña Productos el panel solo mostraba las fotos; sin mandar la
 * categoría al servidor, el filtro no filtraba.
 */
const ID = 'negocio-1';
const PERFIL = {
  cabecera: {
    id: ID,
    nombre: 'Tienda Ejemplo',
    logo: '',
    tipo: 'mercado',
    zona: { id: 'VE-ZZ-SUR', nombre: 'Ciudad Sur' },
    pais: 'VE',
    dueno: { nombre: 'Dueño Ejemplo', telefono: '' },
    direccion: 'Calle Ejemplo',
    telefono: '',
    abierto: false,
    tienda: { id: 't1', estado: 'pendiente' },
    verificacion: 'aprobado',
    desde: '2026-11-29 14:45:00',
  },
  contadores: {
    productos: 2,
    disponibles: 1,
    agotados: 1,
    sinFoto: 1,
    categorias: 2,
    pedidosHoy: 0,
    pedidos30: 0,
    pedidosEnCurso: 0,
    ventas30: 0,
  },
  moneda: 'USD',
  tasa: { bsPorUsd: 100, fecha: '2026-11-29' },
};
const PRODUCTOS = {
  productos: [
    {
      id: 'a',
      nombre: 'Harina',
      categoria: 'Despensa',
      imagen: 'https://ejemplo.invalid/rota.png',
      precio: 250,
      precioAntes: null,
      precioUsd: 250,
      precioBs: 25_000,
      existencias: 12,
      disponible: true,
      sku: 'SKU-A',
      codigoBarras: '',
      marca: 'Marca Ejemplo',
      origen: 'divoox',
    },
  ],
  categorias: [
    { nombre: 'Despensa', n: 1 },
    { nombre: 'Limpieza', n: 1 },
  ],
  hayMas: false,
  pagina: 1,
  total: 2,
  moneda: 'USD',
};

function servidor(productos: unknown = PRODUCTOS) {
  const urls: string[] = [];
  vi.stubGlobal('fetch', async (url: string) => {
    urls.push(url);
    let r: unknown = {};
    if (url.endsWith('/perfil')) r = PERFIL;
    else if (url.includes('/productos')) r = productos;
    else if (url.includes('/pedidos')) r = { pedidos: [], hayMas: false, pagina: 1 };
    else if (url.startsWith(`/datos/admin/kyc/negocio/${ID}`))
      r = {
        negocio: {
          id: ID,
          nombre: 'Tienda Ejemplo',
          zona: { id: 'VE-ZZ-SUR', nombre: 'Ciudad Sur' },
          tipoComercio: 'mercado',
          tienda: null,
          dueno: null,
        },
        verificacion: {
          estado: 'aprobado',
          motivo: '',
          revisado: null,
          revisadoPor: null,
          distanciaLocalM: null,
          localConUbicacion: false,
        },
        piezas: [],
        pasos: [],
      };
    return new Response(JSON.stringify(r), { status: 200 });
  });
  return urls;
}

afterEach(() => vi.unstubAllGlobals());

describe('C-PERFIL-TIENDA: el perfil de la tienda en Divoox Merchant', () => {
  it('muestra la cabecera, los contadores y las cinco pestañas', async () => {
    servidor();
    render(<PerfilTienda id={ID} base="/panel/admin" idioma="es" />);
    expect(await screen.findByTestId('perfil-nombre')).toHaveTextContent('Tienda Ejemplo');
    expect(screen.getByText('Mercado')).toBeInTheDocument();
    expect(screen.getAllByText('Ciudad Sur').length).toBeGreaterThan(0);
    expect(screen.getByText('Tienda por aprobar')).toBeInTheDocument();
    const contadores = screen.getByTestId('perfil-contadores');
    expect(within(contadores).getByText('Agotados')).toBeInTheDocument();
    const tabs = screen.getAllByRole('tab').map((x) => x.textContent?.replace(/\d+$/, ''));
    expect(tabs).toEqual(['Resumen', 'Productos', 'Pedidos', 'Documentos', 'Conexiones']);
  });

  it('Productos: foto, precio en USD y Bs, existencia y estado; la categoría y el estado filtran', async () => {
    const urls = servidor();
    render(<PerfilTienda id={ID} base="/panel/admin" idioma="es" />);
    await userEvent.click(await screen.findByRole('tab', { name: /Productos/ }));
    const fila = await screen.findByTestId('producto-a');
    expect(fila).toHaveTextContent('Harina');
    expect(fila).toHaveTextContent('$2.50');
    expect(fila.textContent).toMatch(/Bs\. 250,00/);
    expect(fila).toHaveTextContent('12');
    expect(fila).toHaveTextContent('Disponible');
    expect(screen.getByText(/Tasa del día: 100 Bs por dólar/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Limpieza/ }));
    await waitFor(() => expect(urls.some((u) => u.includes('categoria=Limpieza'))).toBe(true));
    await userEvent.selectOptions(screen.getByTestId('productos-estado'), 'agotado');
    await waitFor(() => expect(urls.some((u) => u.includes('estado=agotado'))).toBe(true));
  });

  it('una foto que no carga (p. ej. la que manda QRBott) deja las iniciales, nunca un cuadro roto', async () => {
    servidor();
    render(<PerfilTienda id={ID} base="/panel/admin" idioma="es" />);
    await userEvent.click(await screen.findByRole('tab', { name: /Productos/ }));
    const fila = await screen.findByTestId('producto-a');
    const img = within(fila).getByRole('img', { name: 'Harina' });
    fireEvent.error(img);
    await waitFor(() => expect(within(fila).queryByRole('img', { name: 'Harina' })).toBeNull());
    expect(fila.querySelector('.perfil-tienda-foto.vacia')).toHaveTextContent('H');
  });

  it('sin productos, explica cómo se cargan (nunca una tabla vacía)', async () => {
    servidor({ ...PRODUCTOS, productos: [], categorias: [], total: 0 });
    render(<PerfilTienda id={ID} base="/panel/admin" idioma="es" />);
    await userEvent.click(await screen.findByRole('tab', { name: /Productos/ }));
    expect(await screen.findByTestId('productos-vacio')).toHaveTextContent(
      'Esta tienda todavía no tiene productos.',
    );
  });
});
