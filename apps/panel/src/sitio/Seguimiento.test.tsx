import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Seguimiento, teselasOsm } from './Seguimiento';

/** C-FLEX-SEGUIMIENTO-PLUS: la página pública de rastreo, sin datos privados. */
function servidor(seguimiento: Record<string, unknown>) {
  vi.stubGlobal(
    'fetch',
    async () => new Response(JSON.stringify({ seguimiento }), { status: 200 }),
  );
}

describe('C-FLEX-SEGUIMIENTO-PLUS · página pública', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.unstubAllGlobals());

  it('en camino: próxima parada, hora estimada y el mapa del conductor con su atribución', async () => {
    servidor({
      codigo: 'DVXABCDEFGHJK',
      estado: 'en_transito',
      final: false,
      eventos: [{ tipo: 'en_transito', creadoEn: '2026-11-13 14:00:00' }],
      llegadaEstimada: '2026-11-13T15:10:00.000Z',
      paradasAntes: 0,
      cerca: { lat: 42.48, lng: -83.476, actualizadoEn: '2026-11-13 15:00:00' },
      entrega: null,
    });
    render(<Seguimiento codigo="DVXABCDEFGHJK" idioma="es" />);
    expect(await screen.findByText('Eres la próxima parada.')).toBeInTheDocument();
    expect(screen.getByText('Llegada estimada:')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Dónde va el conductor/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'OpenStreetMap' })).toBeInTheDocument();
    expect(screen.getByText(/¿No vas a estar\?/)).toBeInTheDocument();
  });

  it('entregado: dónde quedó; la foto se ve en el enlace, no aquí', async () => {
    servidor({
      codigo: 'DVXABCDEFGHJK',
      estado: 'entregado',
      final: true,
      eventos: [{ tipo: 'entregado', creadoEn: '2026-11-13 15:12:00' }],
      llegadaEstimada: null,
      paradasAntes: null,
      cerca: null,
      entrega: { lugar: 'puerta', fotoEnEnlace: true, entregadoEn: '2026-11-13 15:12:00' },
    });
    render(<Seguimiento codigo="DVXABCDEFGHJK" idioma="en" />);
    expect(await screen.findByText('At the door')).toBeInTheDocument();
    // La foto no se muestra con solo el número de guía: se dice dónde verla.
    expect(
      screen.getByText('You can see the delivery photo in the link we sent you.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: /photo/i })).toBeNull();
    expect(screen.queryByText(/Won’t be home/)).toBeNull();
  });

  it('C-FLEX-ETAPAS-INTERNACIONALES: las etapas internacionales salen con su nombre; la foto del producto no', async () => {
    servidor({
      codigo: 'DVXABCDEFGHJK',
      estado: 'creado',
      final: false,
      eventos: [
        { tipo: 'creado', creadoEn: '2026-12-01 10:00:00' },
        { tipo: 'origen_recibido', creadoEn: '2026-12-02 10:00:00' },
        { tipo: 'foto_producto', creadoEn: '2026-12-02 11:00:00' },
        { tipo: 'aduana_entrada', creadoEn: '2026-12-20 10:00:00' },
      ],
      entrega: null,
    });
    render(<Seguimiento codigo="DVXABCDEFGHJK" idioma="en" />);
    expect(await screen.findByText('Received in the country of origin')).toBeInTheDocument();
    expect(screen.getByText('In customs')).toBeInTheDocument();
    expect(screen.queryByText(/foto_producto|Product photo/)).toBeNull();
  });

  it('las teselas rodean el punto: el del centro contiene la posición', () => {
    const { teselas, punto } = teselasOsm(42.48, -83.476, 15);
    expect(teselas).toHaveLength(9);
    expect(punto.x).toBeGreaterThanOrEqual(256);
    expect(punto.x).toBeLessThan(512);
    expect(punto.y).toBeGreaterThanOrEqual(256);
    expect(punto.y).toBeLessThan(512);
    expect(teselas[4]!.url).toMatch(/^https:\/\/tile\.openstreetmap\.org\/15\/\d+\/\d+\.png$/);
  });
});

/** C-FLEX-COMPRADOR (21 dic 2026): la página invita a seguir el paquete en la app Divoox. */
describe('C-FLEX-COMPRADOR · invitación a la app en el seguimiento', () => {
  const enCamino = {
    codigo: 'DVXABCDEFGHJK',
    estado: 'en_transito',
    final: false,
    eventos: [{ tipo: 'en_transito', creadoEn: '2026-11-13 14:00:00' }],
    llegadaEstimada: null,
    paradasAntes: 0,
    cerca: null,
    entrega: null,
  };
  const agente = (ua: string, toques = 0) => {
    vi.stubGlobal('navigator', { ...navigator, userAgent: ua, maxTouchPoints: toques });
  };
  beforeEach(() => localStorage.clear());
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('sin entregar y en Android: la tarjeta con el botón de Google Play', async () => {
    agente(
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/131 Mobile Safari/537.36',
      5,
    );
    servidor(enCamino);
    render(<Seguimiento codigo="DVXABCDEFGHJK" idioma="es" />);
    const tarjeta = await screen.findByTestId('seguimiento-app');
    expect(tarjeta).toHaveTextContent('Sigue tu paquete con la app Divoox');
    const boton = screen.getByRole('link', { name: /Descarga Divoox en Google Play/ });
    expect(boton.getAttribute('href')).toMatch(/play\.google\.com/);
  });

  it('con el paquete entregado no se invita a la app', async () => {
    agente(
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/131 Mobile Safari/537.36',
      5,
    );
    servidor({
      ...enCamino,
      estado: 'entregado',
      final: true,
      paradasAntes: null,
      entrega: { lugar: 'puerta', fotoEnEnlace: true, entregadoEn: '2026-11-13 15:12:00' },
    });
    render(<Seguimiento codigo="DVXABCDEFGHJK" idioma="en" />);
    expect(await screen.findByText('At the door')).toBeInTheDocument();
    expect(screen.queryByTestId('seguimiento-app')).toBeNull();
  });

  it('en iPhone no se invita (C-IPHONE-SOLO-VIAJES: la app del iPhone es solo de viajes)', async () => {
    agente(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Version/18.1 Mobile/15E148 Safari/604.1',
      5,
    );
    servidor(enCamino);
    render(<Seguimiento codigo="DVXABCDEFGHJK" idioma="es" />);
    expect(await screen.findByText('Eres la próxima parada.')).toBeInTheDocument();
    expect(screen.queryByTestId('seguimiento-app')).toBeNull();
  });
});
