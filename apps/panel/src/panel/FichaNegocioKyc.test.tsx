import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FichaNegocioKyc } from './FichaNegocioKyc';
import { SuperKyc } from './SuperKyc';

/**
 * C-MERCHANT-PESTANA y C-MERCHANT-POR-FOTO (29 nov 2026, Richard; caso Villa Recarga) — todos los
 * países. Verificaciones tiene su pestaña «Divoox Merchant» (pide `tipo=negocios`, sin «Vehículos») y
 * la ficha de un negocio decide foto por foto, con la zona obligatoria. Comprobado en ROJO: sin el
 * parámetro la pestaña traía conductores; sin los botones la foto quedaba «a mano».
 */
type Llamada = { url: string; metodo: string; cuerpo: unknown };
const ID = 'negocio-1';

function servidor(ficha: Record<string, unknown>) {
  const llamadas: Llamada[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const cuerpo = typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : undefined;
    llamadas.push({ url, metodo: init?.method ?? 'GET', cuerpo });
    let r: unknown = {};
    if (url.startsWith('/datos/admin/kyc?')) r = { solicitudes: [], siguiente: null, totales: {} };
    else if (url.includes('/horario/ciudades'))
      r = { ciudades: [{ id: 'VE-ZZ-SUR', nombre: 'Ciudad Sur', pais: 'VE' }] };
    else if (url.includes('/preferencias/')) r = { valor: {}, guardada: false };
    else if (url.startsWith(`/datos/admin/kyc/negocio/${ID}`)) r = ficha;
    return new Response(JSON.stringify(r), { status: 200 });
  });
  return llamadas;
}

const ficha = (x: Record<string, unknown> = {}) => ({
  negocio: {
    id: ID,
    nombre: 'Negocio Ejemplo',
    zona: null,
    tipoComercio: 'restaurante',
    tienda: null,
    dueno: { id: 'p1', nombre: 'Dueño Ejemplo', telefono: '', verificado: true },
  },
  verificacion: {
    estado: 'pendiente',
    motivo: '',
    revisado: null,
    revisadoPor: null,
    distanciaLocalM: null,
    localConUbicacion: true,
  },
  piezas: [
    { pieza: 'doc_frente', estado: 'revision', motivo: '' },
    { pieza: 'selfie', estado: 'revision', motivo: '' },
    { pieza: 'local', estado: 'revision', motivo: '' },
  ],
  pasos: [
    { clave: 'zona', hecho: false, quien: 'equipo' },
    { clave: 'fotos_enviadas', hecho: true, quien: 'negocio' },
    { clave: 'fotos_aprobadas', hecho: false, quien: 'equipo' },
    { clave: 'tienda', hecho: false, quien: 'negocio' },
    { clave: 'tienda_aprobada', hecho: false, quien: 'equipo' },
  ],
  ...x,
});

beforeEach(() => localStorage.clear());
afterEach(() => vi.unstubAllGlobals());

async function elegirCiudad(nombre: string) {
  await userEvent.click(screen.getByTestId('selector-ciudad-ciudad'));
  await userEvent.click(await screen.findByRole('option', { name: nombre }));
}

describe('C-MERCHANT-PESTANA · Divoox Merchant en Verificaciones', () => {
  it('la pestaña Merchant pide solo negocios y ninguna tiene «Vehículos» (C-POR-REVISAR-UNA-COLA)', async () => {
    const llamadas = servidor(ficha());
    render(<SuperKyc base="/panel/x" idioma="es" id={null} />);
    await waitFor(() =>
      expect(llamadas.some((l) => l.url.includes('tipo=conductores'))).toBe(true),
    );
    expect(screen.queryByTestId('pestana-vehiculos')).toBeNull();
    await userEvent.click(screen.getByTestId('tipo-negocios'));
    await waitFor(() => expect(llamadas.some((l) => l.url.includes('tipo=negocios'))).toBe(true));
    expect(screen.queryByTestId('pestana-vehiculos')).toBeNull();
  });
});

describe('C-MERCHANT-POR-FOTO · la ficha del negocio', () => {
  it('cada foto tiene «Aprobar» y «Pedir de nuevo»; pedir de nuevo exige el motivo', async () => {
    const llamadas = servidor(ficha());
    render(<FichaNegocioKyc id={ID} base="/panel/x" idioma="es" />);
    await screen.findByTestId('negocio-fotos');
    for (const p of ['doc_frente', 'selfie', 'local']) {
      expect(screen.getByTestId(`aprobar-${p}`)).toBeTruthy();
      expect(screen.getByTestId(`pedir-${p}`)).toBeTruthy();
    }
    await userEvent.click(screen.getByTestId('aprobar-doc_frente'));
    await waitFor(() =>
      expect(llamadas.find((l) => l.metodo === 'POST' && l.url.endsWith('/pieza'))?.cuerpo).toEqual(
        { pieza: 'doc_frente', decision: 'aprobado', motivo: '' },
      ),
    );
    await userEvent.click(screen.getByTestId('pedir-local'));
    await userEvent.click(screen.getByRole('button', { name: 'Pedir de nuevo con este motivo' }));
    expect((await screen.findByRole('alert')).textContent).toContain('Escribe el motivo');
    await userEvent.click(screen.getByRole('button', { name: 'No se ve el letrero del local' }));
    await userEvent.click(screen.getByRole('button', { name: 'Pedir de nuevo con este motivo' }));
    await waitFor(() =>
      expect(
        llamadas.filter((l) => l.metodo === 'POST' && l.url.endsWith('/pieza')).at(-1)?.cuerpo,
      ).toEqual({ pieza: 'local', decision: 'repetir', motivo: 'No se ve el letrero del local' }),
    );
  });

  it('sin zona lo dice en rojo y se la pone con la lista de zonas', async () => {
    const llamadas = servidor(ficha());
    render(<FichaNegocioKyc id={ID} base="/panel/x" idioma="es" />);
    expect(await screen.findByText('Sin zona: elige la zona antes de aprobar.')).toBeTruthy();
    await elegirCiudad('Ciudad Sur');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar la zona' }));
    await waitFor(() =>
      expect(llamadas.find((l) => l.metodo === 'PUT' && l.url.endsWith('/zona'))?.cuerpo).toEqual({
        zonaId: 'VE-ZZ-SUR',
        motivo: '',
      }),
    );
  });
});
