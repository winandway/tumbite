// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

/**
 * C-CAMIONES-CLASIFICADOS (26 dic 2026) — Venezuela. La pantalla de verdad de «Cargas publicadas», con
 * las piezas de React Native cambiadas por las del navegador: lo que gana sale mientras escribe, el
 * precio viaja en centavos y los textos son los de la demostración aprobada.
 */
type P = Record<string, unknown> & { children?: ReactNode };
const { pedir } = vi.hoisted(() => ({ pedir: vi.fn() }));
vi.mock('react-native', () => {
  const caja = (p: P) => createElement('div', { 'data-testid': p.testID }, p.children);
  return {
    View: caja,
    ScrollView: caja,
    Pressable: (p: P) =>
      createElement('button', { 'data-testid': p.testID, onClick: p.onPress }, p.children),
    Keyboard: { addListener: () => ({ remove: () => undefined }) },
    Platform: { OS: 'android' },
  };
});
vi.mock('@tumbite/movil', () => {
  const caja = (p: P) => createElement('div', { 'data-testid': p.testID }, p.children);
  const texto = (p: P) =>
    createElement('span', { 'data-testid': p.testID, role: p.accessibilityRole }, p.children);
  const usuario = { id: 'u1' };
  const api = { pedir };
  return {
    FotosDeCarga: (p: P) =>
      createElement('i', {
        'data-testid': 'fotos',
        'data-ids': (p.fotos as string[] | undefined)?.join(),
      }),
    COLOR: {},
    LETRA: {},
    RADIO: {},
    AnchoDriver: caja,
    BloqueDriver: caja,
    Text: texto,
    Icono: () => null,
    AvisoBorrador: () => null,
    RutaDriver: () => null,
    CifraDriver: (p: P) =>
      createElement('b', { 'data-testid': p.testID, 'data-verde': p.verde }, p.texto as string),
    FilaMonto: (p: P) =>
      createElement('p', null, [
        createElement('span', { key: 'e' }, p.etiqueta as string),
        createElement('span', { key: 'm', 'data-testid': p.testIDMonto }, p.monto as string),
      ]),
    EstadoVacio: (p: P) => createElement('div', null, p.titulo as string, p.accion as ReactNode),
    BotonDriver: (p: P) =>
      createElement('button', { 'data-testid': p.testID, onClick: p.alTocar }, p.texto as string),
    Boton: (p: P) =>
      createElement('button', { 'data-testid': p.testID, onClick: p.alTocar }, p.texto as string),
    BarraQueLate: () => null,
    Campo: (p: P) =>
      createElement('label', null, [
        createElement('input', {
          key: 'i',
          'data-testid': p.testID,
          value: p.value,
          onChange: (x: { target: { value: string } }) =>
            (p.onChangeText as (v: string) => void)(x.target.value),
        }),
        p.error ? createElement('i', { key: 'e', role: 'alert' }, p.error as string) : null,
      ]),
    alSalirTelefono: () => () => undefined,
    almacenTelefono: { leer: async () => null, guardar: async () => {}, borrar: async () => {} },
    useSesion: () => ({ api, idioma: 'es', usuario }),
  };
});
import { CargasPublicadas } from './CargasPublicadas';
import type { CargaParaMi, RespuestaCargas } from './logica';

const CARGA: CargaParaMi = {
  id: 'c1',
  queLleva: 'Nevera y cocina',
  recoger: 'Avenida Uno',
  entregar: 'Avenida Dos',
  dia: '2026-12-28',
  ciudad: 'Caracas',
  cliente: 'Ana',
  paraMi: false,
  moneda: 'USD',
  creadaEn: '2026-12-26 10:00:00',
  sinLeer: 0,
  miRespuesta: null,
};
const recargar = vi.fn(async () => true);
const alEscribir = vi.fn();
const alAviso = vi.fn();
const pantalla = (cargas: CargaParaMi[], camion: unknown = {}, primera?: string) =>
  render(
    createElement(CargasPublicadas, {
      datos: { abierto: true, camion, cargas } as unknown as RespuestaCargas,
      fallo: null,
      primera,
      recargar,
      alEscribir,
      alAviso,
    }),
  );
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('C-CAMIONES-CLASIFICADOS: cargas publicadas', () => {
  it('mientras escribe ve su ganancia en verde y la comisión aparte; el precio sale en centavos', async () => {
    pedir.mockImplementation(async (metodo: string) =>
      metodo === 'GET' ? { moneda: 'USD', precio: 18_000, comision: 2_700, ganancia: 15_300 } : {},
    );
    pantalla([CARGA]);
    // Espera a que la casilla lea su borrador (vacío) antes de escribir.
    await waitFor(() => expect(screen.getByTestId('camiones-precio-c1')).toBeTruthy());
    fireEvent.change(screen.getByTestId('camiones-precio-c1'), { target: { value: '180' } });
    const ganancia = await screen.findByTestId('camiones-ganancia-monto', {}, { timeout: 3_000 });
    expect(ganancia.textContent).toContain('153');
    expect(ganancia.getAttribute('data-verde')).toBe('true');
    expect(screen.getByTestId('camiones-comision').textContent).toMatch(/^−.*27/);
    expect(pedir).toHaveBeenCalledWith(
      'GET',
      '/datos/conductor/camiones/cargas/c1/reparto?precio=18000',
    );
    const enviar = screen.getByTestId('camiones-enviar-precio-c1');
    expect(enviar.textContent).toBe('Enviar mi precio');
    fireEvent.click(enviar);
    await waitFor(() =>
      expect(pedir).toHaveBeenCalledWith('PUT', '/datos/conductor/camiones/cargas/c1/respuesta', {
        precio: 18_000,
      }),
    );
    await waitFor(() => expect(recargar).toHaveBeenCalled());
  });

  it('dice qué lleva, la ruta y el día; el peso solo si el cliente lo dijo', () => {
    pantalla([CARGA]);
    expect(screen.getByText('Carga nueva en Caracas')).toBeTruthy();
    const datos = () => screen.getByTestId('camiones-datos-carga').textContent;
    expect(datos()).toContain('Avenida Uno a Avenida Dos');
    expect(datos()).toContain('Lunes 28 de diciembre');
    expect(datos()).not.toContain('kg');
    cleanup();
    pantalla([{ ...CARGA, pesoKg: 5_000 }]);
    expect(datos()).toContain('Nevera y cocina · Unos 5.000 kg');
  });

  it('C-CAMIONES-ASISTENTE: ve las fotos, los ayudantes, el ascensor y el camión que piden', () => {
    pantalla([
      {
        ...CARGA,
        fotos: ['f1', 'f2'],
        quienCarga: 'conductor',
        ayudantes: 2,
        pisoRecoger: 3,
        ascensorRecoger: false,
        tipoCamion: 'mediano',
      },
    ]);
    expect(screen.getByTestId('fotos').dataset.ids).toBe('f1,f2');
    const datos = screen.getByTestId('camiones-datos-carga').textContent;
    expect(datos).toContain('Camión que pideCamión mediano');
    expect(datos).toMatch(/2 ayudantes/);
    expect(datos).toMatch(/sin ascensor/);
  });

  it('C-CAMIONES-PERMISOS: el tipo de carga y cómo va su guía, antes de poner el precio', () => {
    const datos = () => screen.getByTestId('camiones-datos-carga').textContent;
    pantalla([{ ...CARGA, tipoCarga: 'plantas', guia: 'sacando' }]);
    expect(datos()).toMatch(/^Tipo de cargaPlantas, frutas o verdurasGuíaLa está sacandoQué lleva/);
    expect(screen.getByTestId('camiones-enviar-precio-c1')).toBeTruthy();
    cleanup();
    pantalla([{ ...CARGA, tipoCarga: 'mudanza', guia: 'no_se', pesoKg: 800 }]);
    expect(datos()).toMatch(/^MudanzaNevera y cocina · Unos 800 kg · permiso: no sabe/);
    cleanup();
    pantalla([{ ...CARGA, tipoCarga: 'otra' }]);
    expect(datos()).toMatch(/^Qué lleva/);
  });

  it('C-CAMIONES-SOLO-SECTOR: la ruta dice el sector de cada punta, y debajo la distancia', () => {
    const datos = () => screen.getByTestId('camiones-datos-carga').textContent;
    const c = { ...CARGA, recoger: 'La Blanca, El Vigía', entregar: 'Centro, Valencia' };
    pantalla([{ ...c, ciudadRecoger: 'El Vigía', ciudadEntregar: 'Valencia', km: 312 }]);
    expect(datos()).toContain('La Blanca, El Vigía a Centro, Valencia');
    expect(datos()).toContain('DistanciaUnos 312 km en línea recta');
    cleanup();
    // Sin los dos puntos no se inventa una distancia.
    pantalla([{ ...c, km: null }]);
    expect(datos()).not.toContain('Distancia');
  });

  it('sin precio no manda nada y lo dice en palabras', () => {
    pantalla([CARGA]);
    fireEvent.click(screen.getByTestId('camiones-enviar-precio-c1'));
    expect(screen.getByRole('alert').textContent).toContain('Escribe tu precio');
    expect(pedir).not.toHaveBeenCalled();
  });

  it('«No me interesa» la quita al instante; si el servidor falla, vuelve con el motivo', async () => {
    pedir.mockResolvedValueOnce({});
    pantalla([CARGA]);
    fireEvent.click(screen.getByTestId('camiones-no-interesa-c1'));
    await waitFor(() => expect(screen.queryByTestId('camiones-carga-c1')).toBeNull());
    expect(pedir).toHaveBeenCalledWith('POST', '/datos/conductor/camiones/cargas/c1/no-interesa');
    cleanup();
    pedir.mockRejectedValueOnce(new Error('red'));
    pantalla([CARGA]);
    fireEvent.click(screen.getByTestId('camiones-no-interesa-c1'));
    await waitFor(() => expect(screen.queryByTestId('camiones-carga-c1')).toBeNull());
    expect(await screen.findByTestId('camiones-carga-c1')).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toContain('No hay conexión');
  });

  it('ya contestada: su precio, su ganancia y «Escribirle a Ana»', () => {
    const c = { ...CARGA, miRespuesta: { precio: 18_000, comision: 2_700, ganancia: 15_300 } };
    pantalla([c]);
    expect(screen.queryByTestId('camiones-precio-c1')).toBeNull();
    expect(screen.getByTestId('camiones-ganancia-monto').textContent).toContain('153');
    // C-CAMIONES-LEVES-ANDROID: lo envió, pero el cliente todavía no lo aceptó.
    expect(screen.getByTestId('camiones-precio-enviado').textContent).toBe(
      'Le enviaste tu precio a Ana. Te avisamos cuando conteste.',
    );
    expect(document.body.textContent).toContain('Tu precio');
    expect(document.body.textContent).not.toContain('Precio acordado');
    const escribir = screen.getByTestId('camiones-escribir-c1');
    expect(escribir.textContent).toBe('Escribirle a Ana');
    fireEvent.click(escribir);
    expect(alEscribir).toHaveBeenCalledWith(c);
  });

  it('una carga para él lo dice; la del aviso que ya cerró también; oculto lleva a su aviso', () => {
    pantalla([{ ...CARGA, paraMi: true }], {}, 'otra');
    expect(screen.getByText('Un cliente quiere tu camión')).toBeTruthy();
    expect(screen.getByText('Ana te buscó en Divoox y pidió que te avisáramos.')).toBeTruthy();
    expect(screen.getByTestId('camiones-no-interesa-c1').textContent).toBe('Ahora no');
    expect(screen.getByTestId('camiones-carga-cerrada').textContent).toContain(
      'ya no está abierta',
    );
    cleanup();
    pantalla([], null);
    fireEvent.click(screen.getByTestId('camiones-ir-aviso'));
    expect(alAviso).toHaveBeenCalled();
  });
});
