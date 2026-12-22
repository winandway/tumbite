import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { PanelApp } from '../../../panel/src/panel/PanelApp';

/**
 * C-FLEX-ETIQUETA-TERMICA en el panel (21 dic 2026, importadora de China) — todos los países. Las etiquetas
 * de una importación entera se traen por páginas y salen en un solo PDF 4 × 6, sin elegir paquete
 * por paquete.
 */
const E = '11111111-2222-3333-4444-555555555555';
const ficha = {
  empresa: {
    id: E,
    nombre: 'Importadora',
    razonSocial: '',
    pais: 'VE',
    moneda: 'USD',
    estado: 'activa',
  },
  rol: 'dueno',
  permisos: ['empresa.ver', 'envios.ver', 'envios.crear', 'lotes.gestionar'],
  resumen: {},
};
const etiqueta = (i: number) => ({
  paqueteId: `p${i}`,
  codigoEtiqueta: `DVX00000000${i}`,
  codigoSeguimiento: `DX-${i}`,
  qr: `dvx:DVX00000000${i}`,
  referenciaExterna: `SC-${i}`,
  destinatarioNombre: `Cliente ${i}`,
  direccion: 'Av. Bolívar, Valencia',
  instrucciones: '',
  centro: 'Centro Valencia',
  ciudadCentro: 'Valencia',
  empresa: 'Importadora',
  pieza: 1,
  total: 1,
  descripcion: 'Fundas',
});

describe('C-FLEX-ETIQUETA-TERMICA · etiquetas de una importación entera', () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('tumbite.idioma', 'es');
    window.history.pushState({}, '', `/panel/business/${E}/labels?importacion=imp1`);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    window.history.pushState({}, '', '/');
  });

  it('trae todas las páginas y ofrece un solo PDF 4×6 con el total', async () => {
    const pedidas: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => {
      const r = (d: unknown, s = 200) => new Response(JSON.stringify(d), { status: s });
      const ruta = url.split('?')[0]!;
      if (ruta.endsWith('/datos/cuentas/yo'))
        return r({
          usuario: {
            id: 'u1',
            nombre: 'Dora',
            correo: 'd@ejemplo.com',
            rol: 'cliente',
            idioma: 'es',
          },
        });
      if (ruta.endsWith('/datos/cuentas/telefono')) return r({ puerta: null });
      if (ruta.endsWith('/datos/mi-franquicia')) return r({ ruta: null });
      if (ruta.endsWith(`/empresas/${E}`)) return r(ficha);
      if (ruta.endsWith('/etiquetas-lote')) {
        pedidas.push(url);
        return url.includes('despues=0')
          ? r({ etiquetas: [etiqueta(1), etiqueta(2)], siguiente: 7 })
          : r({ etiquetas: [etiqueta(3)], siguiente: null });
      }
      return r({}, 404);
    });
    render(<PanelApp ruta={`/panel/business/${E}/labels`} />);
    expect(
      await screen.findByRole('button', { name: 'PDF térmico 4×6 · 3 etiquetas' }),
    ).toBeInTheDocument();
    expect(pedidas).toHaveLength(2);
    expect(pedidas[0]).toContain('importacion=imp1');
    expect(pedidas[1]).toContain('despues=7');
    // Muestra cómo se ven las primeras, sin dibujar miles en la pantalla.
    expect(screen.getByText('Cliente 1')).toBeInTheDocument();
  });
});
