import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ConductorFundador } from './ConductorFundador';

/**
 * C-PROMO-CONDUCTOR-FUNDADOR (12 dic 2026, Richard: «Si todos aceptan, pues lanzamos la promoción. Y si
 * vemos que muchos no lo aceptan, pues la paramos») — Venezuela (sirve a cualquier zona). El equipo
 * invita a los conductores de la ciudad y ve el contador en vivo (avisados, lo vieron, aceptaron,
 * «Ahora no», sin responder) antes de que el dueño la encienda para los clientes; saca a un conductor
 * con motivo y la fila dice quién y cuándo.
 */
const zona = {
  zonaId: 'VE-BOL-GUAYANA',
  zonaNombre: 'Ciudad Guayana',
  activa: false,
  encendidaEn: null,
  venceEn: null,
  terminadaEn: null,
  topeConductores: 100,
  participantes: 2,
  convocadaEn: '2026-12-12 14:00:00',
  pueden: 38,
  avisados: 38,
  vieron: 20,
  ahoraNo: 3,
  sinResponder: 33,
  premiados: 0,
  premiosCompletos: false,
  sacados: 0,
  bronce: 0,
  carrerasMax: 20,
  montoMax: 200,
  topeDiario: 6,
  radioKm: 9,
  usadas: 0,
  enCurso: 0,
  invitado: 0,
  vivas: 0,
  dormidas: 0,
};
const conductor = (id: string, nombre: string, extra: Record<string, unknown> = {}) => ({
  conductorId: id,
  nombre,
  telefono: null,
  zonaId: 'VE-BOL-GUAYANA',
  apuntadoEn: null,
  puntos: 0,
  carreras: 0,
  hechas: 0,
  nivel: 'ninguno',
  sinCobroHasta: null,
  nombrado: false,
  participa: true,
  sacadoEn: null,
  sacadoMotivo: null,
  sacadoPor: null,
  respuesta: 'acepta',
  respondidoEn: '2026-12-12 15:00:00',
  vistoEn: '2026-12-12 14:30:00',
  avisadoEn: '2026-12-12 14:00:00',
  ...extra,
});

function servidor() {
  const posts: { url: string; cuerpo: unknown }[] = [];
  const antes = {
    zonas: [zona],
    conductores: [conductor('c1', 'Conductor Uno'), conductor('c2', 'Conductor Dos')],
  };
  const despues = {
    zonas: [{ ...zona, participantes: 1, sacados: 1 }],
    conductores: [
      conductor('c1', 'Conductor Uno', {
        participa: false,
        sacadoEn: '2026-12-13 15:00:00',
        sacadoPor: 'Soporte Divoox',
        sacadoMotivo: 'Lo pidió por su Gerente de Zona',
      }),
      conductor('c2', 'Conductor Dos'),
    ],
  };
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (init?.method === 'POST') {
      const cuerpo = JSON.parse(String(init.body)) as { motivo: string };
      posts.push({ url: String(url), cuerpo });
      if (cuerpo.motivo.length < 5)
        return new Response(JSON.stringify({ error: 'Escribe el motivo.' }), { status: 422 });
      if (String(url).endsWith('/convocar'))
        return new Response(JSON.stringify({ ...antes, avisos: { avisados: 2, quedan: 0 } }), {
          status: 200,
        });
      return new Response(JSON.stringify(despues), { status: 200 });
    }
    if (String(url).includes('/admin/zonas')) return new Response(JSON.stringify({ zonas: [] }));
    return new Response(JSON.stringify({ ...antes, dueno: false }), { status: 200 });
  });
  return posts;
}

afterEach(() => vi.unstubAllGlobals());

describe('C-PROMO-CONDUCTOR-FUNDADOR en el panel: la invitación a los conductores y su contador', () => {
  it('muestra el contador en vivo, los premios Bronce de 100 y que sigue apagada para clientes', async () => {
    servidor();
    render(<ConductorFundador idioma="es" />);
    expect((await screen.findByTestId('fundador-contador')).textContent).toBe(
      '38 pueden aceptar · 38 avisados al celular · 20 lo vieron · 2 aceptaron · 3 dijeron «Ahora no» · 33 sin responder',
    );
    expect(screen.getByTestId('fundador-cupo').textContent).toBe(
      '0 de 100 premios Bronce entregados · 0 en Bronce en total · 0 sacados',
    );
    const zona = screen.getByTestId('fundador-zona-VE-BOL-GUAYANA').textContent ?? '';
    expect(zona).toMatch(/Apagada para clientes/);
    expect(zona).toMatch(/Invitación a los conductores abierta desde/);
    expect(screen.getByTestId('fundador-participa-c2').textContent).toMatch(/Aceptó el/);
    expect(screen.getByTestId('conductor-fundador').textContent).not.toMatch(/cupos|Apuntado/);
  });

  it('el equipo (aunque no sea el dueño) invita a los conductores de la ciudad, con motivo', async () => {
    const posts = servidor();
    render(<ConductorFundador idioma="es" />);
    const boton = await screen.findByTestId('fundador-convocar');
    // La ciudad ya está invitada: el botón avisa a los que faltan.
    expect(boton).toHaveTextContent('Avisar a los que faltan');
    await userEvent.type(screen.getByTestId('fundador-motivo-convocar'), 'Antes del comercial');
    await userEvent.click(boton);
    expect(await screen.findByRole('status')).toHaveTextContent('Avisamos a 2 conductores.');
    expect(posts.at(-1)).toEqual({
      url: '/datos/admin/fundador/zonas/VE-BOL-GUAYANA/convocar',
      cuerpo: { motivo: 'Antes del comercial' },
    });
  });

  it('el equipo (aunque no sea el dueño) saca a un conductor con motivo y la fila dice quién y cuándo', async () => {
    const posts = servidor();
    render(<ConductorFundador idioma="es" />);
    await userEvent.click(await screen.findByTestId('fundador-sacar-c1'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Escribe el motivo.');
    await userEvent.type(
      screen.getByTestId('fundador-motivo-salida'),
      'Lo pidió por su Gerente de Zona',
    );
    await userEvent.click(screen.getByTestId('fundador-sacar-c1'));
    expect(await screen.findByRole('status')).toHaveTextContent('Conductor Uno ya no participa');
    expect(posts.at(-1)).toEqual({
      url: '/datos/admin/fundador/conductores/c1/sacar',
      cuerpo: { motivo: 'Lo pidió por su Gerente de Zona' },
    });
    expect(screen.getByTestId('fundador-participa-c1').textContent).toBe(
      'NoSacado el 2026-12-13 15:00:00 (UTC) por Soporte Divoox: Lo pidió por su Gerente de Zona',
    );
    expect(screen.getByTestId('fundador-incluir-c1')).toHaveTextContent('Volver a incluir');
  });
});
