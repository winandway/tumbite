import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { GrupoComercioWeb } from './GrupoComercioWeb';

/** C-GRUPOS-POR-PUBLICO: la tarjeta del grupo de comercios en el panel del comercio. */
describe('GrupoComercioWeb', () => {
  afterEach(() => vi.unstubAllGlobals());
  const responder = (datos: unknown) =>
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify(datos), { status: 200 }));

  it('con el grupo de comercios de su zona, lo muestra con «Entrar al grupo»', async () => {
    responder({
      publico: 'comercios',
      zona: { id: 'XX-EJEMPLO', ciudad: 'Ciudad Ejemplo' },
      grupoUrl: 'https://chat.whatsapp.com/EJEMPLOCOMERCIOS000000',
      bienvenida: false,
    });
    render(<GrupoComercioWeb idioma="es" />);
    const boton = await screen.findByTestId('grupo-comercio-entrar');
    expect(boton.getAttribute('href')).toBe('https://chat.whatsapp.com/EJEMPLOCOMERCIOS000000');
    expect(screen.getByText(/restaurantes y comercios de Divoox en Ciudad Ejemplo/)).toBeTruthy();
  });

  it('sin grupo en su zona, no sale nada', async () => {
    responder({ publico: 'comercios', zona: null, grupoUrl: null, bienvenida: false });
    const { container } = render(<GrupoComercioWeb idioma="en" />);
    await new Promise((r) => setTimeout(r, 20));
    expect(container.innerHTML).toBe('');
  });
});
