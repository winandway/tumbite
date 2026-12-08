import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { VerificacionConductor } from './Verificacion';
import { MiEquipo, type VistaEquipo } from './Equipo';

/**
 * C-GERENTE-COMPLETA-VERIFICACION (7 dic 2026) en el panel del Gerente: en qué va cada paso de un
 * conductor, lo que Divoox pidió de nuevo y solo las fotos que faltan para completarla en persona.
 */
const ZONA = {
  id: 'Z',
  nombre: 'Tu ciudad',
  pais: 'VE',
  tituloOpcional: false,
  recibeConductores: true,
};

function responder(estado: Record<string, unknown>) {
  const fetchMock = vi.fn(() =>
    Promise.resolve(
      new Response(JSON.stringify(estado), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    ),
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('C-GERENTE-COMPLETA-VERIFICACION · la verificación de un conductor en el panel', () => {
  it('muestra cada paso y ofrece solo las fotos que faltan o que Divoox pidió de nuevo', async () => {
    responder({
      conductor: { id: 'c1', nombre: 'Rosa Ejemplo' },
      identidad: 'pedido_de_nuevo',
      motivo: null,
      vehiculo: { estado: 'en_revision', tipo: 'moto', descripcion: 'Moto Ejemplo · AB1C23D' },
      tiene: {
        doc_frente: true,
        doc_reverso: true,
        cara: true,
        moto_frente: true,
        moto_placa: true,
        registro: true,
      },
      pedidos: [{ clave: 'cara', motivo: 'Salió borrosa', venceEn: '2026-12-14 00:00:00' }],
    });
    render(<VerificacionConductor idioma="es" conductorId="c1" zona={ZONA} alVolver={() => {}} />);
    expect(await screen.findByText('Divoox pidió una foto nueva')).toBeTruthy();
    expect(screen.getByText('En revisión de Divoox')).toBeTruthy();
    expect(screen.getByText(/la foto de la cara \(Salió borrosa\)/)).toBeTruthy();
    // Solo la cara: lo demás ya está.
    expect(screen.getByText('Foto de la cara')).toBeTruthy();
    expect(screen.queryByText('Cédula (frente)')).toBeNull();
    expect(screen.queryByText('Moto de frente')).toBeNull();
    // Sin la casilla de consentimiento y sin foto, no se envía.
    const enviar = screen.getByRole('button', { name: 'Enviar a revisión de Divoox' });
    expect((enviar as HTMLButtonElement).disabled).toBe(true);
  });

  it('con todo aprobado no ofrece fotos', async () => {
    responder({
      conductor: { id: 'c2', nombre: 'Ana Ejemplo' },
      identidad: 'aprobado',
      motivo: null,
      vehiculo: { estado: 'aprobado', tipo: 'moto', descripcion: '' },
      tiene: {
        doc_frente: true,
        doc_reverso: false,
        cara: true,
        moto_frente: true,
        moto_placa: true,
        registro: true,
      },
      pedidos: [],
    });
    render(<VerificacionConductor idioma="en" conductorId="c2" zona={ZONA} alVolver={() => {}} />);
    expect((await screen.findAllByText('Approved')).length).toBe(2);
    expect(
      screen.getByText(
        'No photo is missing. The Divoox team takes it from here and lets them know on WhatsApp.',
      ),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Send to Divoox for review' })).toBeNull();
  });

  it('«Mi equipo» abre la verificación de cada persona', async () => {
    const vista: VistaEquipo = {
      esGerente: true,
      zona: ZONA,
      equipo: {
        codigo: 'EJEMPLO01',
        contadores: {
          registrados: 1,
          listos: 0,
          conectados: 0,
          trabajando: 0,
          lesFalta: 1,
          activos: 0,
          carreras: 0,
        },
        personas: [
          {
            id: 'p1',
            nombre: 'Carla Pendiente',
            telefono: '+584140000001',
            conectado: false,
            trabajando: false,
            puede: false,
            enEspera: false,
            faltan: [{ clave: 'identidad', quien: 'conductor' }],
            vehiculo: null,
            carreras: 0,
            activo: false,
          },
        ],
      },
    };
    const alVerificar = vi.fn();
    render(<MiEquipo idioma="es" vista={vista} fallo={false} alVerificar={alVerificar} />);
    await userEvent.click(screen.getByTestId('gerente-ver-verificacion'));
    expect(alVerificar).toHaveBeenCalledWith('p1');
  });
});
