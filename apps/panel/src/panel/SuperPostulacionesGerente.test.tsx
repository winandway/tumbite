import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SuperPostulacionesGerente } from './SuperPostulacionesGerente';

/**
 * C-CANDIDATO-CAPITAL (16 dic 2026) — todos los países. En «Candidatos a Gerente de Zona» cada
 * candidato muestra su capital, de dónde saldría y cuándo empieza; por defecto arriba va quien más
 * espera; la ficha trae el perfil de emprendedor y los correos que le llegaron, y antes de pasar a
 * «Entrevista» o «Descartado» se confirma (le llega un correo).
 */
const BASE = {
  id: 'p1',
  nombre: 'Andrea Rojas',
  documento: 'V-12345678',
  celular: '+584120000000',
  correo: 'an***@negocio.co',
  pais: 'Venezuela',
  zona: 'Maracaibo',
  tieneLocal: true,
  localDireccion: 'Avenida principal',
  dedicacion: 'Comercio',
  experiencia: 'Dirijo un equipo.',
  horas: '5-6',
  comoConsigue: 'Reuniones.',
  conoceLineas: false,
  lineasDetalle: '',
  redes: '',
  porque: 'Quiero crecer.',
  idioma: 'es',
  estado: 'nueva',
  esPrueba: false,
  nota: '',
  creadoEn: '2026-12-16 10:00:00',
  origen: 'web',
  capital: '3000_5000',
  origenCapital: 'socio',
  inicio: 'un_mes',
  perfil: {
    residencia: 'mas_5',
    ocupacion: 'negocio_propio',
    equipo: '6_20',
    negocio: 'si',
    negocioCual: 'Tienda de repuestos',
    comercios: '6_20',
    punto: 'si',
    vehiculo: 'no',
  },
  correos: [
    { tipo: 'recibida', para: 'x', resultado: 'enviado', enviadoEn: '2026-12-16 10:00:01' },
  ],
};

function servidor() {
  const pedidos: { url: string; metodo: string; cuerpo?: unknown }[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const metodo = init?.method ?? 'GET';
    pedidos.push({
      url: String(url),
      metodo,
      cuerpo: init?.body ? JSON.parse(String(init.body)) : undefined,
    });
    if (metodo === 'PUT')
      return new Response(
        JSON.stringify({
          postulacion: {
            ...BASE,
            estado: 'entrevista',
            correos: [
              ...BASE.correos,
              {
                tipo: 'entrevista',
                para: 'x',
                resultado: 'enviado',
                enviadoEn: '2026-12-16 11:00:00',
              },
            ],
          },
        }),
        { status: 200 },
      );
    if (String(url).includes('/postulaciones-gerente/p1'))
      return new Response(JSON.stringify({ postulacion: BASE }), { status: 200 });
    return new Response(JSON.stringify({ postulaciones: [BASE] }), { status: 200 });
  });
  return pedidos;
}

describe('C-CANDIDATO-CAPITAL · candidatos a Gerente de Zona en el superadmin', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('la lista muestra capital, origen e inicio, y ordena por espera salvo que se pida lo reciente', async () => {
    const pedidos = servidor();
    render(<SuperPostulacionesGerente base="/panel" idioma="es" id={null} />);
    const etiquetas = await screen.findByTestId('candidato-etiquetas');
    expect(etiquetas).toHaveTextContent('Capital: 3.000 a 5.000 US$');
    expect(etiquetas).toHaveTextContent('Con un socio');
    expect(etiquetas).toHaveTextContent('En un mes');
    expect(screen.getByTestId('orden-candidatos')).toHaveValue('espera');
    expect(pedidos.at(-1)?.url).not.toContain('orden=');
    await userEvent.selectOptions(screen.getByTestId('orden-candidatos'), 'nuevo');
    await waitFor(() => expect(pedidos.at(-1)?.url).toContain('orden=nuevo'));
  });

  it('la ficha trae el perfil y los correos; «Entrevista» se confirma antes de escribirle', async () => {
    const pedidos = servidor();
    const confirmar = vi.fn(() => false);
    vi.stubGlobal('confirm', confirmar);
    render(<SuperPostulacionesGerente base="/panel" idioma="es" id="p1" />);
    const perfil = await screen.findByTestId('ficha-perfil');
    expect(perfil).toHaveTextContent('Sí, desde hace más de 5 años');
    expect(perfil).toHaveTextContent('Tienda de repuestos');
    expect(screen.getByTestId('ficha-correos')).toHaveTextContent(
      'Recibimos tu postulación · enviado',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Entrevista' }));
    expect(confirmar).toHaveBeenCalledWith(expect.stringContaining('le llega un correo'));
    expect(pedidos.some((p) => p.metodo === 'PUT')).toBe(false);
    confirmar.mockReturnValue(true);
    await userEvent.click(screen.getByRole('button', { name: 'Entrevista' }));
    await waitFor(() =>
      expect(screen.getByTestId('ficha-correos')).toHaveTextContent('Invitación a la entrevista'),
    );
    expect(pedidos.find((p) => p.metodo === 'PUT')?.cuerpo).toEqual({ estado: 'entrevista' });
  });
});
