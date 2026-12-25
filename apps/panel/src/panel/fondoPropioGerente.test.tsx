import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { almacenNavegador, llaveBorrador } from '@tumbite/compartido';
import { RetirosPorPagar } from '../agente/Retiros';
import { CajaGerente, textoAlertaCaja } from './CajaGerente';
import { SuperAgentes } from './SuperAgentes';

/**
 * C-FONDO-PROPIO-GERENTE (23 dic 2026, orden de Richard) — Venezuela, hoy solo Valencia. En «Cargar
 * saldo», caja «Para pagar conductores», el equipo elige quién pone el dinero. Por omisión, Divoox (con
 * captura); si lo pone el Gerente, monto, nota y constancia opcional. Solo en ciudades autorizadas.
 * Comprobado en ROJO: el formulario de antes no daba la elección y siempre pedía la captura.
 */
const AG = {
  id: 'ag-1',
  nombre: 'Gerente de Ejemplo',
  correo: '',
  telefono: '+584140000000',
  idioma: 'es',
  zonaId: 'VE-EJ-UNO',
  ciudad: 'Zona Uno',
  direccion: '',
  horario: '',
  estado: 'activo',
  conClave: true,
  pagosBloqueados: false,
  topePago: 10000,
  topeDia: 50000,
  topeVenta: 10000,
  topeDeuda: 50000,
  avisoFondo: 0,
  fondo: 0,
  fondoBajo: false,
  deuda: 0,
  fondoRecibido: 0,
  pagado: 0,
  pagos: 0,
  vendido: 0,
  ventas: 0,
};
type Llamada = { metodo: string; ruta: string; cuerpo: Record<string, unknown> };
function servidor(
  fondoPropio: { tope: number } | null,
  libro: () => Response = () => Response.json({ agente: AG, caja: 'pagar' }),
  foto: () => Response = () => Response.json({ captura: 'CONST-archivo-1234' }, { status: 201 }),
): Llamada[] {
  const llamadas: Llamada[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const metodo = init?.method ?? 'GET';
    const ruta = metodo === 'POST' ? String(url) : (String(url).split('?')[0] ?? '');
    const cuerpo = typeof init?.body === 'string' ? JSON.parse(init.body) : {};
    llamadas.push({ metodo, ruta, cuerpo });
    if (metodo === 'GET' && ruta.endsWith('/datos/admin/agentes'))
      return Response.json({ agentes: [AG], ciudades: [], topes: { anotacionMaxima: 500000 } });
    if (metodo === 'GET' && ruta.endsWith('/datos/admin/agentes/ag-1'))
      return Response.json({
        agente: AG,
        historial: [],
        acciones: [],
        caja: null,
        liquidaciones: [],
        cierres: [],
        alertas: [],
        tasa: { tasa: 948.9664, fecha: '2026-12-23' },
        fondoPropio,
      });
    if (metodo === 'POST' && ruta.startsWith('/datos/admin/agentes/ag-1/captura')) return foto();
    if (metodo === 'POST' && ruta.endsWith('/libro')) return libro();
    return new Response(JSON.stringify({ error: 'sin simular' }), { status: 404 });
  });
  return llamadas;
}
const abrir = async () => {
  await userEvent.click(await screen.findByTestId('cargar-saldo-ag-1'));
  return screen.findByTestId('agente-libro');
};
const libros = (l: Llamada[]) => l.filter((x) => x.metodo === 'POST' && x.ruta.endsWith('/libro'));
const imagen = () => new File(['imagen'], 'constancia.jpg', { type: 'image/jpeg' });
const adjuntar = (form: HTMLElement) =>
  userEvent.upload(within(form).getByLabelText(/Constancia interna del fondo propio/), imagen());
async function escribirCarga(form: HTMLElement) {
  await userEvent.click(within(form).getByRole('radio', { name: /Lo pone el Gerente/ }));
  await userEvent.type(within(form).getByTestId('agente-libro-bolivares'), '100000');
  await userEvent.type(within(form).getByLabelText(/Nota \(obligatoria\)/), 'Por contrato');
}
async function confirmarCarga(form: HTMLElement) {
  await userEvent.click(within(form).getByRole('button', { name: 'Revisar' }));
  await userEvent.click(await within(form).findByRole('button', { name: 'Confirmar' }));
}

describe('C-FONDO-PROPIO-GERENTE en el panel', () => {
  beforeEach(() => {
    localStorage.clear();
    window.history.replaceState(null, '', '/');
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('por omisión lo transfirió Divoox; «Lo pone el Gerente» permite monto y nota, sin archivo', async () => {
    const llamadas = servidor({ tope: 47_448_320 });
    render(<SuperAgentes idioma="es" />);
    const form = await abrir();
    expect(within(form).getByRole('radio', { name: /Lo transfirió Divoox/ })).toBeChecked();
    expect(within(form).getByTestId('agente-libro-captura')).toBeTruthy();
    expect(within(form).queryByTestId('agente-libro-constancia')).toBeNull();

    await userEvent.click(within(form).getByRole('radio', { name: /Lo pone el Gerente/ }));
    for (const id of ['agente-libro-captura', 'agente-libro-moneda'])
      expect(within(form).queryByTestId(id)).toBeNull();
    expect(within(form).queryByLabelText(/Comprobante|Referencia/)).toBeNull();
    // Nada en el formulario dice que Divoox le transfirió este dinero.
    expect(within(form).queryByText('Le transferí fondo')).toBeNull();

    // Tope por carga y nota obligatoria, antes de llamar al servidor.
    const monto = within(form).getByTestId('agente-libro-bolivares');
    const revisar = within(form).getByRole('button', { name: 'Revisar' });
    await userEvent.type(monto, '474483.21');
    await userEvent.click(revisar);
    expect((await within(form).findByRole('alert')).textContent).toContain('máximo por carga');
    await userEvent.clear(monto);
    await userEvent.type(monto, '100000');
    await userEvent.click(revisar);
    expect((await within(form).findByRole('alert')).textContent).toContain('Escribe la nota');
    await userEvent.type(within(form).getByLabelText(/Nota \(obligatoria\)/), 'Por contrato');
    await userEvent.click(revisar);
    expect((await within(form).findByTestId('agente-libro-confirmar')).textContent).toContain(
      'Fondo propio del Gerente, sin captura · Para pagar conductores',
    );
    await userEvent.click(within(form).getByRole('button', { name: 'Confirmar' }));
    await waitFor(() => expect(libros(llamadas)).toHaveLength(1));
    const { cuerpo } = libros(llamadas)[0] as Llamada;
    expect(cuerpo).toMatchObject({
      concepto: 'fondo',
      caja: 'pagar',
      origen: 'propio',
      bolivares: 10_000_000,
      motivo: 'Por contrato',
    });
    expect(cuerpo.comprobante).toMatch(/^PROPIO-[A-Z0-9]{8,}$/);
    expect(cuerpo).not.toHaveProperty('captura');
    expect(cuerpo).not.toHaveProperty('constancia');
    expect(llamadas.some((l) => l.ruta.includes('/captura'))).toBe(false);
  });

  // 24 dic 2026, carga real de Valencia: una nota de 180 letras llegó al servidor y volvió con un
  // aviso en inglés («Too big: expected string…»). La casilla no deja pasar del tope del servidor.
  it('la nota no deja escribir más de las 120 letras que acepta el servidor', async () => {
    servidor({ tope: 47_448_320 });
    render(<SuperAgentes idioma="es" />);
    const form = await abrir();
    await userEvent.click(within(form).getByRole('radio', { name: /Lo pone el Gerente/ }));
    const nota = within(form).getByLabelText(/Nota \(obligatoria\)/) as HTMLInputElement;
    await userEvent.type(nota, 'a'.repeat(130));
    expect(nota.value).toHaveLength(120);
  });

  it('sube la constancia privada al confirmar y reintenta con el mismo archivo y la misma clave', async () => {
    const llamadas = servidor({ tope: 47_448_320 }, () => {
      throw new TypeError('respuesta perdida');
    });
    render(<SuperAgentes idioma="es" />);
    const form = await abrir();
    await escribirCarga(form);
    await adjuntar(form);
    expect(llamadas.filter((l) => l.metodo === 'POST')).toHaveLength(0);
    for (let i = 0; i < 2; i++) {
      await confirmarCarga(form);
      await within(form).findByRole('alert');
    }
    expect(llamadas.filter((l) => l.metodo === 'POST').map((l) => l.ruta)).toEqual([
      '/datos/admin/agentes/ag-1/captura?constancia=1',
      '/datos/admin/agentes/ag-1/libro',
      '/datos/admin/agentes/ag-1/libro',
    ]);
    const [primero, segundo] = libros(llamadas);
    expect(primero?.cuerpo).toMatchObject({ origen: 'propio', constancia: 'CONST-archivo-1234' });
    expect(primero?.cuerpo).not.toHaveProperty('captura');
    expect(segundo?.cuerpo).toEqual(primero?.cuerpo);
    expect(JSON.stringify(localStorage)).not.toContain('archivo-1234');
    expect(JSON.stringify(localStorage)).not.toContain('constancia.jpg');
  });

  it.each([
    [413, undefined],
    [201, undefined],
    [201, 'captura-bancaria'],
  ])(
    'si la constancia falla o viene sin clave reservada (%i, %s), no anota el fondo',
    async (status, captura) => {
      const llamadas = servidor({ tope: 47_448_320 }, undefined, () =>
        Response.json({ error: 'Imagen rechazada', captura }, { status }),
      );
      render(<SuperAgentes idioma="es" />);
      const form = await abrir();
      await escribirCarga(form);
      await adjuntar(form);
      await confirmarCarga(form);
      await within(form).findByRole('alert');
      expect(libros(llamadas)).toHaveLength(0);
      expect(within(form).getByDisplayValue('Por contrato')).toBeTruthy();
    },
  );

  it('rechaza la clave reservada como referencia bancaria o como captura de una transferencia', async () => {
    const llamadas = servidor({ tope: 47_448_320 });
    render(<SuperAgentes idioma="es" />);
    const form = await abrir();
    await userEvent.type(within(form).getByTestId('agente-libro-bolivares'), '100000');
    const referencia = within(form).getByLabelText(/Referencia/);
    await userEvent.type(referencia, 'CONST-archivo-1234');
    await userEvent.upload(within(form).getByTestId('agente-libro-captura'), imagen());
    await userEvent.click(within(form).getByRole('button', { name: 'Revisar' }));
    expect((await within(form).findByRole('alert')).textContent).toContain('comprobante bancario');
    await userEvent.clear(referencia);
    await userEvent.type(referencia, '0000001');
    await confirmarCarga(form);
    expect((await within(form).findByRole('alert')).textContent).toContain('comprobante bancario');
    expect(llamadas.filter((l) => l.metodo === 'POST').map((l) => l.ruta)).toEqual([
      '/datos/admin/agentes/ag-1/captura',
    ]);
  });

  it('la constancia tampoco acredita un envío bancario pendiente desde el historial', async () => {
    const post: string[] = [];
    vi.stubGlobal('fetch', async (ruta: string, init?: RequestInit) => {
      if (init?.method === 'POST') {
        post.push(ruta);
        return Response.json({ captura: 'CONST-archivo-1234' });
      }
      return Response.json({
        totales: {
          enviado: 100,
          pagadoValido: 0,
          enRevision: 0,
          noCoincide: 0,
          enMano: 100,
          enviosSinCaptura: 1,
        },
        esperando: { retiros: 0, monto: 0 },
        envios: [{ id: 'e-1', concepto: 'fondo', monto: 100, fecha: '2026-12-23 10:00:00' }],
        pagos: [],
      });
    });
    render(<CajaGerente agenteId="ag-1" idioma="es" />);
    await userEvent.upload(await screen.findByTestId('caja-gerente-subir-e-1'), imagen());
    expect(post).toEqual(['/datos/admin/agentes/ag-1/captura']);
    await screen.findByText(/comprobante bancario/);
  });

  it('descarta los archivos al cambiar de origen o caja y nunca intercambia constancia y captura', async () => {
    const llamadas = servidor({ tope: 47_448_320 });
    render(<SuperAgentes idioma="es" />);
    const form = await abrir();
    await userEvent.upload(within(form).getByTestId('agente-libro-captura'), imagen());
    await escribirCarga(form);
    await adjuntar(form);
    await userEvent.click(within(form).getByRole('radio', { name: /Lo transfirió Divoox/ }));
    await userEvent.type(within(form).getByLabelText(/Referencia/), '0000001');
    await userEvent.click(within(form).getByRole('button', { name: 'Revisar' }));
    expect((await within(form).findByRole('alert')).textContent).toContain('Sube la captura');
    await userEvent.click(within(form).getByRole('radio', { name: /Lo pone el Gerente/ }));
    expect(within(form).queryByText(/Constancia adjunta/)).toBeNull();
    await adjuntar(form);
    await userEvent.selectOptions(within(form).getByTestId('agente-libro-caja'), 'vender');
    expect(within(form).queryByTestId('agente-libro-constancia')).toBeNull();
    await userEvent.selectOptions(within(form).getByTestId('agente-libro-caja'), 'pagar');
    await confirmarCarga(form);
    expect(libros(llamadas)).toHaveLength(1);
    expect(libros(llamadas)[0]?.cuerpo).not.toHaveProperty('constancia');
    expect(libros(llamadas)[0]?.cuerpo).not.toHaveProperty('captura');
    expect(llamadas.some((l) => l.ruta.includes('/captura'))).toBe(false);
  });

  it('si se pierde la respuesta y se confirma otra vez, va la misma clave', async () => {
    const llamadas = servidor({ tope: 47_448_320 }, () => {
      throw new TypeError('sin conexión');
    });
    render(<SuperAgentes idioma="es" />);
    const form = await abrir();
    await escribirCarga(form);
    for (let i = 0; i < 2; i++) {
      await confirmarCarga(form);
      await within(form).findByRole('alert');
    }
    const claves = libros(llamadas).map((l) => l.cuerpo.comprobante);
    expect(claves.length).toBeGreaterThanOrEqual(2);
    expect(new Set(claves).size).toBe(1);
  });

  it('si el servidor anotó la carga, conserva la clave al reabrir y tras el aviso de duplicado', async () => {
    const llave = llaveBorrador('agente-libro-ag-1', 'superadmin');
    let primera = true;
    let guardadoAlEnviar = '';
    let guardadoAlSalir = '';
    const llamadas = servidor({ tope: 47_448_320 }, () => {
      if (primera) {
        primera = false;
        guardadoAlEnviar = localStorage.getItem(llave) ?? '';
        window.dispatchEvent(new Event('pagehide'));
        guardadoAlSalir = localStorage.getItem(llave) ?? '';
        throw new TypeError('respuesta perdida');
      }
      return Response.json(
        { error: 'Esa carga ya quedó anotada.', campo: 'comprobante' },
        { status: 409 },
      );
    });
    const vista = render(<SuperAgentes idioma="es" />);
    const form = await abrir();
    await escribirCarga(form);
    await confirmarCarga(form);
    await within(form).findByRole('alert');
    vista.unmount();

    render(<SuperAgentes idioma="es" />);
    const recuperado = await abrir();
    await within(recuperado).findByDisplayValue('Por contrato');
    for (let i = 0; i < 2; i++) {
      await confirmarCarga(recuperado);
      expect((await within(recuperado).findByRole('alert')).textContent).toContain(
        'ya quedó anotada',
      );
    }
    const claves = libros(llamadas).map((l) => l.cuerpo.comprobante);
    expect(claves).toEqual([claves[0], claves[0], claves[0]]);
    expect(guardadoAlEnviar).toContain(claves[0]);
    expect(guardadoAlSalir).toContain(claves[0]);
    expect(guardadoAlEnviar.match(/Por contrato/g)).toHaveLength(1);
    expect(guardadoAlEnviar).not.toContain(AG.nombre);
    expect(guardadoAlEnviar).not.toContain(AG.telefono);
  });

  it('conserva el intento al cambiar de origen y volver, pero distingue un monto o una nota nuevos', async () => {
    const llamadas = servidor({ tope: 47_448_320 }, () => {
      throw new TypeError('respuesta perdida');
    });
    render(<SuperAgentes idioma="es" />);
    const form = await abrir();
    const intentar = async () => {
      await confirmarCarga(form);
      await within(form).findByRole('alert');
    };
    await escribirCarga(form);
    await intentar();
    await userEvent.click(within(form).getByRole('radio', { name: /Lo transfirió Divoox/ }));
    expect(within(form).getByLabelText(/Referencia/)).toHaveValue('');
    expect(within(form).getByTestId('agente-libro-captura')).toBeTruthy();
    await userEvent.click(within(form).getByRole('radio', { name: /Lo pone el Gerente/ }));
    await userEvent.type(within(form).getByLabelText(/Nota \(obligatoria\)/), ' ');
    await intentar();
    await userEvent.type(within(form).getByTestId('agente-libro-bolivares'), '.01');
    await intentar();
    await userEvent.type(within(form).getByLabelText(/Nota \(obligatoria\)/), 'adicional');
    await intentar();
    await userEvent.clear(within(form).getByTestId('agente-libro-bolivares'));
    await userEvent.type(within(form).getByTestId('agente-libro-bolivares'), '100000');
    await userEvent.clear(within(form).getByLabelText(/Nota \(obligatoria\)/));
    await userEvent.type(within(form).getByLabelText(/Nota \(obligatoria\)/), 'Por contrato');
    await intentar();
    const claves = libros(llamadas).map((l) => l.cuerpo.comprobante);
    expect(claves).toHaveLength(5);
    expect(claves[1]).toBe(claves[0]);
    expect(claves[4]).toBe(claves[0]);
    expect(new Set(claves).size).toBe(3);
  });

  it('tras el éxito borra la clave y permite una nueva carga idéntica', async () => {
    const llamadas = servidor({ tope: 47_448_320 });
    render(<SuperAgentes idioma="es" />);
    const form = await abrir();
    for (let i = 0; i < 2; i++) {
      await escribirCarga(form);
      await confirmarCarga(form);
      await within(form).findByRole('radio', { name: /Lo transfirió Divoox/ });
      expect(localStorage.getItem(llaveBorrador('agente-libro-ag-1', 'superadmin'))).toBeNull();
    }
    expect(new Set(libros(llamadas).map((l) => l.cuerpo.comprobante)).size).toBe(2);
  });

  it('si el navegador no conserva la clave, no arriesga la carga', async () => {
    const llamadas = servidor({ tope: 47_448_320 });
    vi.spyOn(almacenNavegador, 'guardar').mockImplementation(() => {});
    render(<SuperAgentes idioma="es" />);
    const form = await abrir();
    await escribirCarga(form);
    await confirmarCarga(form);
    expect((await within(form).findByRole('alert')).textContent).toContain('No se envió la carga');
    expect(libros(llamadas)).toHaveLength(0);
  });

  it('donde la ciudad no lo tiene autorizado, la elección no sale y se pide la captura', async () => {
    servidor(null);
    render(<SuperAgentes idioma="es" />);
    const form = await abrir();
    expect(within(form).queryByTestId('agente-libro-origen')).toBeNull();
    expect(within(form).getByTestId('agente-libro-captura')).toBeTruthy();
  });

  it('la caja separa lo de Divoox de lo propio y dice quién lo cargó y por qué no hay captura', async () => {
    const caja = {
      totales: {
        enviado: 0,
        pagadoValido: 0,
        enRevision: 0,
        noCoincide: 0,
        enMano: 0,
        enviosSinCaptura: 0,
      },
      esperando: { retiros: 2, monto: 3_000 },
      alerta: true,
      fondoBs: {
        cargado: 10_000_000,
        cargadoPropio: 10_000_000,
        deDivoox: 0,
        pagado: 0,
        enRevision: 0,
        disponible: 10_000_000,
        bajo: false,
        movimientos: [
          {
            id: 'f-1',
            fecha: '2026-12-23 10:00:00',
            tipo: 'carga',
            bs: 10_000_000,
            usd: null,
            tasa: null,
            conductor: null,
            referencia: 'PROPIO-ABC12345',
            estado: 'coincide',
            propio: true,
            autor: 'Persona del Equipo',
            motivo: 'Nota de ejemplo',
          },
        ],
      },
      saldoVender: { disponible: 0, moneda: 'USD' },
      envios: [],
      pagos: [],
    };
    vi.stubGlobal('fetch', async () => Response.json(caja));
    render(<CajaGerente agenteId="ag-1" idioma="es" />);
    const historial = await screen.findByTestId('caja-gerente-historial-bs');
    expect(historial.textContent).toContain('Fondo propio del Gerente, sin captura');
    expect(historial.textContent).toContain('Divoox no pagó: lo pone él, por contrato.');
    expect(historial.textContent).toContain('Nota: Nota de ejemplo');
    expect(historial.textContent).toContain('Lo anotó Persona del Equipo');
    expect(within(historial).queryByRole('link', { name: 'Ver constancia' })).toBeNull();
    expect(historial.textContent).not.toContain('Carga de Divoox');
    expect(screen.getByTestId('caja-gerente-reparto-bs').textContent).toMatch(
      /Divoox .*0[.,]00.*Fondo propio del Gerente .*100/,
    );
    expect(screen.getByTestId('caja-gerente-alerta').textContent).toContain('fondo propio cargado');
    const alerta = { agenteId: 'a', gerente: 'G', zona: 'Z', enMano: 1, retiros: 1, monto: 1 };
    expect(textoAlertaCaja('es', { ...alerta, moneda: 'VES', propio: true })).not.toContain(
      'de Divoox en la mano',
    );
    expect(textoAlertaCaja('es', alerta)).toContain('de Divoox en la mano');
    cleanup();
    const constancia = '/datos/admin/agentes/ag-1/captura/CONST-archivo-1234';
    const movimiento = caja.fondoBs.movimientos[0];
    vi.stubGlobal('fetch', async () =>
      Response.json({
        ...caja,
        fondoBs: {
          ...caja.fondoBs,
          movimientos: [
            { ...movimiento, constancia },
            { ...movimiento, id: 'f-2', constancia: constancia.replace('ag-1', 'ag-2') },
            { ...movimiento, id: 'f-3', constancia: 'https://ejemplo.com/archivo' },
            { ...movimiento, id: 'f-4', propio: false, constancia },
          ],
        },
      }),
    );
    render(<CajaGerente agenteId="ag-1" idioma="es" />);
    const conArchivo = await screen.findByTestId('caja-gerente-historial-bs');
    const enlace = within(conArchivo).getByRole('link', { name: 'Ver constancia' });
    expect(enlace).toHaveAttribute('href', constancia);
    expect(enlace.closest('tr')).not.toHaveTextContent('Carga de Divoox');
  });

  it('al Gerente no se le dice «no uses dinero personal» cuando el fondo es suyo', async () => {
    const lista = {
      horas: 72,
      tasa: { tasa: 948.9664, fecha: '2026-12-23' },
      retiros: [
        {
          id: 'r1',
          monto: 200,
          moneda: 'USD',
          pais: 'VE',
          banco: '0102',
          bancoNombre: 'Banco de Ejemplo',
          cedula: 'V-12345678',
          telefono: '0414-0000001',
          estado: 'pendiente',
          conCaptura: false,
          referencia: '',
          pagoMontoLocal: null,
          pagadoEn: null,
          creadoEn: '2026-12-22 10:00:00',
          horas: 3,
          atrasado: false,
          conductor: 'Carlos Ejemplo',
          gerente: null,
          montoLocal: 189_793,
        },
      ],
      caja: {
        enMano: 0,
        enRevision: 0,
        fondoBs: {
          disponible: 10_000_000,
          cargado: 10_000_000,
          enRevision: 0,
          bajo: true,
          propio: true,
          movimientos: [
            {
              id: 'f-1',
              fecha: '2026-12-23 10:00:00',
              tipo: 'carga',
              bs: 10_000_000,
              usd: null,
              tasa: null,
              conductor: null,
              estado: 'coincide',
              propio: true,
            },
          ],
        },
      },
    };
    vi.stubGlobal('fetch', async () => Response.json(lista));
    render(<RetirosPorPagar idioma="es" />);
    const texto = (await screen.findByTestId('agente-retiros')).textContent ?? '';
    expect(texto).toContain('Los bolívares que pones tú de tu cuenta');
    expect(texto).toContain('Fondo propio del Gerente, sin captura');
    expect(texto).toContain('Dile a Divoox cuánto agregas');
    expect(texto).not.toMatch(
      /No uses dinero personal|que Divoox te transfirió|te lo recargue|Carga de Divoox/,
    );
  });
});
