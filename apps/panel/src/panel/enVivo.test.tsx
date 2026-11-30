import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { EnVivo, duracion } from './EnVivo';

/** C-EN-VIVO-ZONA (0.5b-1) y C-PILOTO-TABLERO (P4): la pantalla «En vivo» del superadmin. */
const ZONA = {
  id: 'ZZ-UNO',
  nombre: 'Ciudad Ejemplo',
  pais: 'VE',
  piloto: true,
  conductores: { aprobados: 12, conectados: 5, libres: 0, ocupados: 4, pausados: 1 },
  clientesAppAbierta: 7,
  pedidosPorMinuto: 0.4,
  pedidosUltimaHora: 6,
  esperando: 2,
  esperaMasLargaS: 420,
  esperaPromedioS: 95,
  sinConductorHora: 1,
  semaforo: { color: 'rojo', motivo: 'sin_libres_con_espera' },
};
let posts: { url: string; cuerpo: unknown }[] = [];
beforeEach(() => {
  posts = [];
  localStorage.clear();
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const u = String(url);
    if (init?.method === 'POST') {
      posts.push({ url: u, cuerpo: JSON.parse(String(init.body)) });
      return new Response(
        JSON.stringify({ id: 'c9', nombre: 'Soporte Ana Pérez', regalo: { estado: 'cargado' } }),
        { status: 201 },
      );
    }
    const datos = u.includes('/admin/en-vivo')
      ? { zonas: [ZONA] }
      : u.includes('/piloto/tablero')
        ? {
            carreras: {
              pedidas: 3,
              hechas: 1,
              enCurso: 0,
              canceladas: 1,
              sinConductor: 1,
              noShow: 0,
            },
            tiempos: { asignarS: 60, llegarS: 240, viajeS: 600 },
            ultimas: [
              {
                id: 'o1',
                estado: 'terminado',
                creadoEn: '2026-11-30 12:00:00',
                cliente: 'Soporte Cliente Uno',
                conductor: 'Soporte Conductor Uno',
                asignarS: 60,
              },
            ],
          }
        : u.includes('/piloto/clientes')
          ? {
              clientes: [
                {
                  id: 'c1',
                  nombre: 'Soporte Cliente Uno',
                  telefono: '+58 412 0000101',
                  saldo: 500,
                  regalo: 500,
                },
              ],
            }
          : u.includes('/equipo/yo')
            ? { permisos: null }
            : {};
    return new Response(JSON.stringify(datos), { status: 200 });
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('C-EN-VIVO-ZONA · pantalla En vivo', () => {
  it('muestra cada zona con su semáforo y sus números, y al elegirla su prueba piloto', async () => {
    render(<EnVivo idioma="es" />);
    expect(await screen.findByText('Ciudad Ejemplo')).toBeInTheDocument();
    expect(screen.getByText('Rojo')).toBeInTheDocument();
    expect(screen.getByText('Hay gente esperando y ningún conductor libre')).toBeInTheDocument();
    expect(screen.getByText('Modo piloto')).toBeInTheDocument();
    expect(screen.getByText('1 min 35 s')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Ver la prueba de esta zona' }));
    expect(await screen.findByText('Prueba en Ciudad Ejemplo')).toBeInTheDocument();
    expect(await screen.findAllByText('Soporte Cliente Uno')).not.toHaveLength(0);
    expect(screen.getByText('10 min')).toBeInTheDocument();
  });

  it('el alta de un cliente piloto manda el consentimiento y el regalo en centavos', async () => {
    render(<EnVivo idioma="es" />);
    await userEvent.click(
      await screen.findByRole('button', { name: 'Ver la prueba de esta zona' }),
    );
    await userEvent.type(await screen.findByLabelText('Nombre y apellido'), 'Soporte Ana Pérez');
    await userEvent.type(screen.getByLabelText('Celular'), '+58 412 0000102');
    await userEvent.type(screen.getByLabelText('Saldo de regalo (dólares, opcional)'), '5');
    await userEvent.click(screen.getByLabelText(/aceptó participar/));
    await userEvent.click(screen.getByRole('button', { name: 'Crear cliente piloto' }));
    await waitFor(() => expect(posts).toHaveLength(1));
    expect(posts[0]!.cuerpo).toMatchObject({
      zonaId: 'ZZ-UNO',
      consentimiento: true,
      regalo: 500,
    });
    expect(await screen.findByText(/ya es cliente piloto/)).toBeInTheDocument();
  });

  it('las duraciones se dicen en palabras cortas', () => {
    expect(duracion(45, 'es')).toBe('45 s');
    expect(duracion(95, 'es')).toBe('1 min 35 s');
    expect(duracion(null, 'es')).toBeNull();
  });
});
