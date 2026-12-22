import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

/**
 * C-FLEX-DUENO-CUENTA-EXISTENTE (22 dic 2026, Richard por Gerencia): al crear la cuenta de una empresa,
 * el equipo elige como dueño una cuenta que ya existe en Divoox. El panel solo manda su id: su nombre
 * y su correo los pone el servidor. El correo de la empresa va aparte.
 */
const llamadas: { metodo: string; ruta: string; cuerpo?: unknown }[] = [];
vi.mock('./api', () => ({
  pedir: vi.fn(async (metodo: string, ruta: string) => {
    llamadas.push({ metodo, ruta });
    if (ruta.endsWith('/admin/flex/empresas/e-ficha'))
      return {
        empresa: {
          id: 'e-ficha',
          nombre: 'Empresa Uno',
          pais: 'VE',
          estado: 'activa',
          correoEmpresa: '',
        },
        centros: [
          {
            id: 'c1',
            nombre: 'Centro Uno',
            direccion: 'Zona',
            ciudad: 'Ciudad Uno',
            estado: 'activo',
          },
        ],
        miembros: [],
        invitaciones: [
          {
            id: 'i1',
            correo: 'ana@ejemplo.com',
            nombre: 'Ana Ejemplo',
            motivo: 'alta',
            estado: 'pendiente',
            cuentaExiste: true,
            venceEn: '2099-01-01 00:00:00',
            aceptadaEn: null,
            creadoEn: '2026-12-22 19:00:00',
          },
        ],
      };
    if (ruta.includes('/cuentas?q='))
      return {
        cuentas: [
          {
            id: 'u-123456',
            nombre: 'Ana Ejemplo',
            correo: 'a•••@ejemplo.com',
            telefono: '+58 ••• ••• 1234',
            rol: 'repartidor',
          },
        ],
      };
    return { empresas: [] };
  }),
  crear: vi.fn(async (ruta: string, cuerpo: unknown) => {
    llamadas.push({ metodo: 'POST', ruta, cuerpo });
    return { empresa: { id: 'e1' }, correoEnviado: true };
  }),
}));
vi.mock('../ruta', () => ({ ir: vi.fn(), useRuta: () => '/panel' }));
vi.mock('../sitio/CampoDireccion', () => ({
  CampoDireccion: (p: { id: string; valor: string; alElegir: (d: unknown) => void }) => (
    <input
      id={p.id}
      value={p.valor}
      onChange={(e) => p.alElegir({ direccion: e.target.value, punto: { lat: 10.2, lng: -68.0 } })}
    />
  ),
}));

import { FichaEmpresaFlex, SuperEmpresasFlex } from './SuperEmpresasFlex';

afterEach(() => {
  cleanup();
  llamadas.length = 0;
  localStorage.clear();
});

describe('C-FLEX-DUENO-CUENTA-EXISTENTE: elegir una cuenta de Divoox como dueño', () => {
  it('busca la cuenta, la elige y manda solo su id, con el correo de la empresa aparte', async () => {
    render(<SuperEmpresasFlex base="/panel/x" idioma="es" />);
    fireEvent.change(screen.getByLabelText('Nombre comercial'), {
      target: { value: 'Empresa Uno' },
    });
    fireEvent.change(screen.getByLabelText('Nombre del centro'), {
      target: { value: 'Centro Uno' },
    });
    fireEvent.change(screen.getByLabelText('Dirección del centro'), {
      target: { value: 'Zona industrial' },
    });
    fireEvent.change(screen.getByLabelText('Ciudad del centro'), {
      target: { value: 'Ciudad Uno' },
    });
    fireEvent.change(screen.getByLabelText('Correo de la empresa (avisos y soporte)'), {
      target: { value: 'avisos@empresa-uno.example.com' },
    });
    expect(screen.getByLabelText('Ya tiene cuenta en Divoox')).toBeChecked();
    fireEvent.change(screen.getByLabelText('Correo, celular o nombre de su cuenta'), {
      target: { value: 'Ana Ejemplo' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Buscar' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Elegir a Ana Ejemplo' }));
    expect(screen.getByTestId('cuenta-dueno-elegida')).toHaveTextContent('Ana Ejemplo');
    fireEvent.click(screen.getByRole('button', { name: /Crear Empresa Uno/ }));
    await waitFor(() => expect(llamadas.some((l) => l.metodo === 'POST')).toBe(true));
    const post = llamadas.find((l) => l.metodo === 'POST')?.cuerpo as Record<string, unknown>;
    expect(post.dueno).toEqual({ cuentaId: 'u-123456' });
    expect(post.correoEmpresa).toBe('avisos@empresa-uno.example.com');
  });
});

describe('C-FLEX-DUENO-CUENTA-EXISTENTE: la invitación pendiente dice la verdad sobre la cuenta', () => {
  it('con una cuenta que ya existe dice «Empresa nueva · Ya tiene cuenta en Divoox», nunca «Cuenta nueva»', async () => {
    render(<FichaEmpresaFlex base="/panel/x" id="e-ficha" idioma="es" />);
    const tarjeta = await screen.findByTestId('invitacion-pendiente');
    expect(tarjeta).toHaveTextContent('Empresa nueva · Ya tiene cuenta en Divoox · Pendiente');
    expect(document.body).not.toHaveTextContent('Cuenta nueva');
  });
});
