import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { LLAVE_LLEGADA_PORTADA } from '@tumbite/compartido';
import { Buscador, direccionDeLaApp } from './Buscador';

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

// C-DATOS-FUERA-DE-LA-CONSULTA (25 dic 2026): lo que la persona le dice al buscador no viaja en la
// dirección de la página de la app, que se mide.
it('manda a la app sin la ubicación ni la dirección escrita en la consulta', () => {
  sessionStorage.clear();
  const destino = direccionDeLaApp({ lat: 8.62, lng: -71.65, direccion: 'Av. 15, El Vigía' });
  expect(destino).toBe('/app/');
  expect(JSON.parse(sessionStorage.getItem(LLAVE_LLEGADA_PORTADA) ?? '{}')).toEqual({
    lat: 8.62,
    lng: -71.65,
    direccion: 'Av. 15, El Vigía',
  });
  sessionStorage.clear();
  expect(direccionDeLaApp({ direccion: '48375' })).toBe('/app/');
  expect(sessionStorage.getItem(LLAVE_LLEGADA_PORTADA)).toContain('48375');
  sessionStorage.clear();
});

it('si el navegador no deja guardar, la persona llega igual a la app con sus datos', () => {
  const guardar = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('QuotaExceededError');
  });
  try {
    expect(direccionDeLaApp({ lat: 1.5, lng: 2.5, direccion: 'Calle 3' })).toBe(
      '/app/?lat=1.5&lng=2.5&direccion=Calle+3',
    );
  } finally {
    guardar.mockRestore();
  }
});

// C-LUGARES-SANCIONADOS (27 dic 2026, Stripe): un lugar sin servicio no pasa a la app; se dice sin nombrarlo.
it('un lugar sin servicio no viaja a la app y se avisa', () => {
  sessionStorage.clear();
  localStorage.clear();
  expect(direccionDeLaApp({ direccion: 'cuba' })).toBe('/app/');
  expect(direccionDeLaApp({ lat: 23.11, lng: -82.37 })).toBe('/app/');
  expect(sessionStorage.getItem(LLAVE_LLEGADA_PORTADA)).toBeNull();
  const { container } = render(<Buscador idioma="en" />);
  fireEvent.change(container.querySelector('input') as HTMLInputElement, {
    target: { value: 'Havana, Cuba' },
  });
  fireEvent.submit(container.querySelector('form') as HTMLFormElement);
  expect(container.querySelector('.ld-mensaje')?.textContent).toBe(
    'There is no service at that location. Enter another address.',
  );
  localStorage.clear();
});
