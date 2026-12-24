import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { Buscador } from './Buscador';

it('abre la inscripción antes de desplazar la página fuera de cobertura', async () => {
  const geo = Object.getOwnPropertyDescriptor(navigator, 'geolocation');
  Object.defineProperty(navigator, 'geolocation', {
    configurable: true,
    value: {
      getCurrentPosition: (ok: PositionCallback) =>
        ok({ coords: { latitude: 0, longitude: 0 } } as GeolocationPosition),
    },
  });
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ json: async () => ({ fueraDeZona: true }) }));
  try {
    render(
      <>
        <Buscador idioma="es" />
        <details>
          <summary>Más</summary>
          <section id="customers">Inscripción</section>
        </details>
      </>,
    );
    const destino = screen.getByText('Inscripción');
    const mostrar = vi.fn();
    destino.scrollIntoView = () => mostrar(destino.closest('details')?.open);
    fireEvent.click(screen.getByText('Usar mi ubicación'));
    await waitFor(() => expect(mostrar).toHaveBeenCalledWith(true));
  } finally {
    vi.unstubAllGlobals();
    if (geo) Object.defineProperty(navigator, 'geolocation', geo);
    else Reflect.deleteProperty(navigator, 'geolocation');
  }
});
