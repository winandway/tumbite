import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../App';

async function cambiarIdioma(i: 'es' | 'en') {
  await userEvent.click(screen.getByRole('button', { name: /Cambiar idioma|Change language/ }));
  await userEvent.click(
    screen.getByRole('radio', { name: i === 'es' ? /español - ES/ : /English - EN/ }),
  );
}

describe('sitio público', () => {
  it('muestra la landing en los dos idiomas con enlaces legales', async () => {
    window.history.pushState(null, '', '/');
    localStorage.clear();
    render(<App />);
    await cambiarIdioma('es');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'Tu ciudad, en una sola app',
    );
    // En español la página vive bajo /es y sus enlaces se quedan en español (C-INGLES-PRINCIPAL).
    expect(window.location.pathname).toBe('/es');
    expect(screen.getByRole('link', { name: 'Privacidad' })).toHaveAttribute('href', '/es/privacy');
    await cambiarIdioma('en');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Your city, in one app');
  });

  it('cada camino de la portada explica primero y lleva a crear la cuenta (27 oct 2026)', async () => {
    window.history.pushState(null, '', '/');
    localStorage.setItem('tumbite.idioma', 'es');
    render(<App />);
    expect(await screen.findByRole('link', { name: /Quiero viajar o pedir$/ })).toHaveAttribute(
      'href',
      '#customers',
    );
    expect(screen.getByRole('link', { name: /Tengo un negocio$/ })).toHaveAttribute(
      'href',
      '#restaurants',
    );
    expect(screen.getByRole('link', { name: /Quiero conducir$/ })).toHaveAttribute(
      'href',
      '#drivers',
    );
    expect(screen.getByRole('link', { name: 'Pedir ahora' })).toHaveAttribute('href', '/app/');
    expect(screen.getByRole('link', { name: 'Crear mi cuenta de comercio' })).toHaveAttribute(
      'href',
      '/panel',
    );
    expect(screen.getByRole('link', { name: 'Crear mi cuenta de conductor' })).toHaveAttribute(
      'href',
      '/driver/',
    );
    // Ya no hay lista de espera para restaurantes ni repartidores: la cuenta se crea de una.
    expect(screen.queryByText('Quiero repartir con Divoox')).toBeNull();
    expect(screen.queryByText('Quiero mi restaurante en Divoox')).toBeNull();
    localStorage.clear();
  });

  it('C-ENTRADAS-CON-FOTO: las tres entradas llevan foto real y ningún ícono rojo (8 nov 2026)', () => {
    window.history.pushState(null, '', '/');
    localStorage.setItem('tumbite.idioma', 'es');
    const { container } = render(<App />);
    const tarjetas = container.querySelectorAll('.ld-entrada-tarjeta');
    expect(tarjetas).toHaveLength(3);
    const fotos = [...tarjetas].map((t) =>
      t.querySelector('.ld-entrada-foto img')?.getAttribute('src'),
    );
    expect(fotos).toEqual([
      '/marca/entradas/comida.webp',
      '/marca/entradas/restaurante.webp',
      '/marca/entradas/repartir.webp',
    ]);
    for (const t of tarjetas) expect(t.querySelector('.ld-icono')).toBeNull();
    expect([...tarjetas].map((t) => t.querySelector('.ld-entrada-foto span')?.textContent)).toEqual(
      ['Clientes', 'Negocios', 'Conductores'],
    );
    localStorage.clear();
  });

  it('navega a la política de privacidad sin recargar', async () => {
    window.history.pushState(null, '', '/');
    render(<App />);
    await userEvent.click(screen.getByRole('link', { name: /Privacy|Privacidad/ }));
    expect(window.location.pathname).toBe('/privacy');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      /Privacy Policy|Política de privacidad/,
    );
  });

  it('las páginas de términos y soporte existen', () => {
    for (const ruta of ['/terms', '/support']) {
      window.history.pushState(null, '', ruta);
      const { unmount } = render(<App />);
      expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();
      unmount();
    }
  });
});

describe('soporte por WhatsApp', () => {
  it('el botón aparece solo cuando el servidor da el número', async () => {
    const { waitFor } = await import('@testing-library/react');
    const { vi } = await import('vitest');
    const { Landing } = await import('./Landing');
    vi.stubGlobal('fetch', async (url: string) =>
      String(url).includes('/datos/publico')
        ? new Response(JSON.stringify({ whatsapp: '13055550100' }), { status: 200 })
        : new Response('{}', { status: 404 }),
    );
    render(<Landing idioma="es" ahora={new Date('2026-12-06T12:00:00Z')} />);
    await waitFor(() =>
      expect(screen.getByRole('link', { name: 'Escríbenos por WhatsApp' })).toHaveAttribute(
        'href',
        'https://wa.me/13055550100',
      ),
    );
    vi.unstubAllGlobals();
  });
});
