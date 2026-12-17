import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { PermisosContexto } from '../panel/permisosPanel';
import { ModoKycZona } from '../panel/puenteAdmin';
import { VerDato } from '../panel/DatoProtegido';
import { MandarWhatsappFalta } from '../panel/WhatsappFalta';
import { RevisionConductor } from '../panel/RevisionConductor';
import { PERMISOS_DE_LA_FICHA } from './VerificacionesZona';

/**
 * C-GERENTE-FICHA-SIN-ERRORES (17 dic 2026, Gerencia, víspera de la prueba piloto de Valencia). Loriana,
 * Gerente de Zona, abre la ficha de un conductor de su ciudad. Lo que la ficha le ofrece tiene que
 * funcionar: «Envíales lo que falta por WhatsApp» sale (y su ruta está abierta en el puente), y lo que
 * es del superadmin (ver el dato personal completo, los servicios del conductor) no sale, en vez de
 * dar un error «esto no es parte de las verificaciones de tu ciudad».
 */
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const alVolver = { alVolver: () => undefined };
const conPermisosDeGerente = (hijo: React.ReactNode) => (
  <PermisosContexto.Provider value={PERMISOS_DE_LA_FICHA}>
    <ModoKycZona.Provider value={alVolver}>{hijo}</ModoKycZona.Provider>
  </PermisosContexto.Provider>
);

describe('C-GERENTE-FICHA-SIN-ERRORES: la ficha del Gerente de Zona', () => {
  it('ofrece «Envíales lo que falta por WhatsApp»', () => {
    vi.stubGlobal('fetch', async () => new Response('{}', { status: 200 }));
    render(conPermisosDeGerente(<MandarWhatsappFalta id="con-1" idioma="es" />));
    expect(screen.getByTestId('whatsapp-falta-boton')).toBeInTheDocument();
  });

  it('no ofrece el ojito de «ver el dato completo» (esa ruta no es del Gerente)', () => {
    render(
      conPermisosDeGerente(
        <VerDato
          tipo="repartidor"
          id="con-1"
          campo="telefono"
          mascara="+58 ••• 1234"
          idioma="es"
        />,
      ),
    );
    expect(screen.getByText('+58 ••• 1234')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /ver|show|see/i })).not.toBeInTheDocument();
  });

  it('no dibuja el bloque de servicios ni lo pide al servidor', async () => {
    const pedidas: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => {
      pedidas.push(url);
      return new Response('{}', { status: 200 });
    });
    render(
      conPermisosDeGerente(<RevisionConductor id="con-1" base="" idioma="es" soloServicios />),
    );
    await waitFor(() => expect(screen.getByTestId('whatsapp-falta-boton')).toBeInTheDocument());
    expect(screen.queryByTestId('revision-servicios')).not.toBeInTheDocument();
    expect(pedidas.filter((u) => u.includes('/pasajeros'))).toEqual([]);
  });

  it('el superadmin sí ve su bloque de servicios (el cambio es solo del Gerente)', async () => {
    const pedidas: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => {
      pedidas.push(url);
      return new Response('{}', { status: 200 });
    });
    render(<RevisionConductor id="con-1" base="" idioma="es" soloServicios />);
    await waitFor(() => expect(screen.getByTestId('revision-servicios')).toBeInTheDocument());
    expect(pedidas.some((u) => u.includes('/conductores/con-1/pasajeros'))).toBe(true);
  });
});
