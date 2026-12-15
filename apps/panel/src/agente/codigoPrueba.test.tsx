import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Agente } from './Agente';

/**
 * C-CODIGO-EN-PRUEBAS (7 dic 2026): el código de entrada se ve en pantalla SOLO cuando el servidor lo
 * devuelve, y el servidor solo lo devuelve en el sitio de pruebas (por el dominio). En producción la
 * respuesta no lo trae y la pantalla no muestra nada.
 */
function servidor(conCodigo: boolean) {
  vi.stubGlobal('fetch', async (url: string) => {
    const ruta = String(url).replace(/^https?:\/\/[^/]+/, '');
    if (ruta === '/datos/agent/me')
      return new Response(JSON.stringify({ error: 'Tu sesión terminó.' }), { status: 401 });
    if (ruta === '/datos/agent/login/phone')
      return new Response(
        JSON.stringify({
          paso: 'codigo',
          canal: 'whatsapp',
          pidePin: true,
          ...(conCodigo ? { codigoPrueba: '482913' } : {}),
        }),
        { status: 200 },
      );
    return new Response('{}', { status: 200 });
  });
}

async function entrar() {
  render(<Agente ruta="/es/gerente" idioma="es" />);
  await userEvent.type(await screen.findByLabelText('Tu número de celular'), '04145551000');
  await userEvent.click(screen.getByRole('button', { name: 'Recibir mi código' }));
  await screen.findByTestId('agente-codigo');
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe('C-CODIGO-EN-PRUEBAS', () => {
  it('en el sitio de pruebas el código se ve en pantalla', async () => {
    servidor(true);
    await entrar();
    expect(screen.getByTestId('agente-codigo-prueba').textContent).toBe(
      'Sitio de pruebas: tu código es 482913.',
    );
  });

  it('en producción no se ve ningún código', async () => {
    servidor(false);
    await entrar();
    expect(screen.queryByTestId('agente-codigo-prueba')).toBeNull();
  });
});

// C-ENTRADA-NUNCA-MUDA (15 dic 2026): Fernando, gerente de operaciones, escribía un 422 donde su cuenta
// guardaba 412: el servidor responde lo mismo exista o no el número (no regala la lista), y la pantalla
// quedaba muda tres días. Ahora enseña el número escrito y qué revisar.
describe('C-ENTRADA-NUNCA-MUDA', () => {
  it('el segundo paso muestra el número que escribió y qué revisar si no llega', async () => {
    servidor(false);
    await entrar();
    const aviso = screen.getByTestId('agente-codigo-numero').textContent ?? '';
    expect(aviso).toContain('04145551000');
    expect(aviso).toContain('Si no llega en un minuto');
  });
});
