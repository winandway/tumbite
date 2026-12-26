import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { configure, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SuperMoto } from './SuperMoto';

// La tarifa de la ciudad llega de una lectura: cada prueba espera lo que ve la persona, con margen para
// una máquina cargada. No es una espera fija: sigue apenas aparece.
configure({ asyncUtilTimeout: 5000 });
vi.setConfig({ testTimeout: 20_000 });

type Llamada = { url: string; metodo: string; cuerpo?: unknown };

const responder = (cuerpo: unknown, estado = 200) =>
  new Response(JSON.stringify(cuerpo), { status: estado });

/** El servidor simulado: lo que devuelven las rutas de Moto del superadmin. */
function servidor(
  llamadas: Llamada[],
  op: {
    abierto?: boolean;
    servicioPais?: string;
    habilitar409?: boolean;
    papeles?: unknown[];
    vehiculos?: unknown[];
    servicios?: unknown[];
    esPrueba?: boolean;
    zonas?: unknown[];
    ciudad?: { moneda: string } | null;
    tarifas?: unknown[];
    /** La lectura de la tarifa falla mientras sea verdadero. */
    fallaTarifa?: boolean;
    /** La lectura de la tarifa no contesta hasta que esto termine. */
    tarifaEnCamino?: Promise<unknown>;
  } = {},
) {
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const metodo = init?.method ?? 'GET';
    const u = String(url);
    llamadas.push({
      url: u,
      metodo,
      cuerpo: init?.body ? JSON.parse(String(init.body)) : undefined,
    });
    if (metodo === 'GET' && u.endsWith('/datos/admin/zonas') && op.zonas)
      return responder({ zonas: op.zonas });
    if (metodo === 'GET' && u.includes('/datos/admin/viajes/tarifas?')) await op.tarifaEnCamino;
    if (metodo === 'GET' && u.includes('/datos/admin/viajes/tarifas?') && op.fallaTarifa)
      return responder({ error: 'No disponible' }, 500);
    if (metodo === 'GET' && u.includes('/datos/admin/viajes/tarifas?'))
      return responder({ tarifas: op.tarifas ?? [], ciudad: op.ciudad ?? null });
    if (u.includes('/ciudades-destino'))
      return responder({
        actual: { zonaId: 'VE-MER-ELVIGIA', pais: 'VE' },
        ciudades: [{ id: 'VE-MCB-CENTRO', nombre: 'Maracaibo', pais: 'VE' }],
      });
    if (metodo === 'POST' && u.endsWith('/datos/admin/comida/ciudades'))
      return responder(
        { zona: { id: 'VE-MER-ELVIGIA', pais: 'VE', moneda: 'USD' }, estado: 'disponible' },
        201,
      );
    if (metodo === 'POST' && u.endsWith('/datos/admin/viajes/ciudades'))
      return responder(
        {
          zona: { id: 'VE-CCS-PRUEBAS', pais: 'VE', moneda: 'USD' },
          tarifa: {},
          estado: 'disponible',
        },
        201,
      );
    if (u.endsWith('/datos/admin/pasajeros-pais'))
      return responder({
        paises: [
          {
            servicio: op.servicioPais ?? 'moto',
            pais: 'VE',
            abierto: op.abierto ?? false,
            solicitudMarca: op.abierto ? 'SOL-1234' : null,
            abiertoEn: op.abierto ? '2026-11-13 10:00:00' : null,
          },
        ],
      });
    if (u.includes('/datos/admin/papeles-conductor?'))
      return responder({
        documentos: op.papeles ?? [
          {
            id: 'doc1',
            conductorId: 'c1',
            conductor: 'Conductor Uno',
            tipo: 'licencia_moto',
            estado: 'pendiente',
            motivo: '',
            venceEn: null,
            creadoEn: '2026-11-12 09:00:00',
            pais: 'VE',
          },
        ],
      });
    if (u.endsWith('/datos/admin/conductores/c1/pasajeros'))
      return responder({
        nombre: 'Conductor Uno',
        esPrueba: op.esPrueba === true,
        fechaNacimiento: '1990-01-01',
        ciudad: { id: 'VE-CCS-PRUEBAS', nombre: 'Caracas (pruebas)', pais: 'VE' },
        perfil: {},
        identidad: 'pendiente',
        documentos: [],
        vehiculoActivo: { id: 'v1', tipo: 'moto', estado: 'aprobado' },
        servicios: op.servicios ?? [
          {
            servicioId: 'moto',
            habilitacion: null,
            requisitosFaltantes: ['identidad', 'casco_pasajero'],
            puedeActivar: false,
            motivo: '',
          },
        ],
      });
    if (u.includes('/datos/admin/vehiculos?')) return responder({ vehiculos: op.vehiculos ?? [] });
    if (metodo === 'GET' && u.endsWith('/datos/admin/tasas-referencia'))
      return responder({
        horasVigencia: 48,
        tasas: [
          {
            pais: 'VE',
            moneda: 'VES',
            tasa: 36.5,
            fecha: '2026-11-11',
            puestaEn: '2026-11-11 10:00:00',
            puestaPor: 'Soporte Divoox',
            vigente: false,
            enUso: { tasa: 911.6243, fecha: '2026-11-13', fuente: 'bcv' },
            oficial: { tasa: 911.6243, fecha: '2026-11-13', fuente: 'bcv' },
            modo: {
              modo: 'oficial',
              ajustePct: null,
              tasaFija: null,
              cambiadoEn: null,
              cambiadoPor: null,
            },
          },
        ],
        ajusteMaximoPct: 30,
      });
    if (metodo === 'PUT' && u.endsWith('/datos/admin/tasas-referencia/VE/modo'))
      return responder({ pais: 'VE', modo: 'flotante', enUso: null });
    if (metodo === 'PUT' && u.endsWith('/habilitaciones/c1/moto') && op.habilitar409)
      return responder(
        { error: 'Le faltan requisitos.', requisitosFaltantes: ['licencia_moto'] },
        409,
      );
    if (metodo === 'PUT') return responder({ ok: true });
    return responder({});
  });
}

/** Toca «Abrir … en esta ciudad» como una persona: cuando el botón está encendido. */
async function abrirServicio(servicio: string) {
  const boton = screen.getByRole('button', { name: `Abrir ${servicio} en esta ciudad` });
  await waitFor(() => expect(boton).toBeEnabled());
  await userEvent.click(boton);
}
const lecturas = (llamadas: Llamada[]) =>
  llamadas.filter((l) => l.metodo === 'GET' && l.url.includes('/datos/admin/viajes/tarifas?'));

describe('C-MOTO-PANEL: la sección Moto del superadmin', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.unstubAllGlobals());

  it('«Usar Caracas de pruebas» rellena el formulario y manda el POST correcto', async () => {
    const llamadas: Llamada[] = [];
    servidor(llamadas);
    render(<SuperMoto base="/panel/control-x" idioma="es" />);
    await userEvent.click(screen.getByRole('button', { name: 'Usar Caracas de pruebas' }));
    expect(screen.getByLabelText<HTMLInputElement>('Código de la ciudad').value).toBe(
      'VE-CCS-PRUEBAS',
    );
    // La tarifa de mercado de Venezuela, de solo lectura y en dólares.
    expect(await screen.findByText('$0.50')).toBeTruthy();
    expect(screen.getByText('$1.00')).toBeTruthy();
    await userEvent.type(screen.getByLabelText('Motivo (queda en el registro)'), 'Pruebas Moto');
    await abrirServicio('Moto');
    await waitFor(() =>
      expect(llamadas.find((l) => l.metodo === 'POST')?.cuerpo).toEqual({
        servicio: 'moto',
        zona: {
          id: 'VE-CCS-PRUEBAS',
          nombre: 'Caracas (pruebas)',
          lat: 10.4806,
          lng: -66.9036,
          radioKm: 25,
          zonaHoraria: 'America/Caracas',
          moneda: 'USD',
        },
        motivo: 'Pruebas Moto',
      }),
    );
    expect(await screen.findByText(/Se abrió Moto en VE-CCS-PRUEBAS/)).toBeTruthy();
  });

  it('C-COMIDA-CIUDAD: Comida se abre en El Vigía con el mismo paso y sus tarifas de mercado', async () => {
    const llamadas: Llamada[] = [];
    servidor(llamadas);
    render(<SuperMoto base="/panel/control-x" idioma="es" />);
    await userEvent.selectOptions(screen.getByLabelText('Servicio'), 'comida');
    await userEvent.click(screen.getByRole('button', { name: 'Usar El Vigía de pruebas' }));
    expect(
      screen.getByText('Tarifas de comida que se van a cobrar (mercado de Venezuela)'),
    ).toBeTruthy();
    expect(await screen.findByText('$1.50')).toBeTruthy();
    // C-COMIDA-VE-QUIEN-PAGA: ni líneas en cero ni «0 %»; el modelo dicho en una frase.
    expect(screen.queryByText('Cargo de servicio')).toBeNull();
    expect(screen.queryByText(/Pedido pequeño/)).toBeNull();
    expect(screen.queryByText(/\b0 %/)).toBeNull();
    expect(screen.getByTestId('comida-modelo').textContent).toContain(
      'El cliente paga solo la comida',
    );
    await userEvent.type(screen.getByLabelText('Motivo (queda en el registro)'), 'Comida El Vigía');
    await abrirServicio('Comida');
    await waitFor(() =>
      expect(llamadas.find((l) => l.metodo === 'POST')).toEqual({
        url: expect.stringMatching(/\/datos\/admin\/comida\/ciudades$/),
        metodo: 'POST',
        cuerpo: {
          zona: {
            id: 'VE-MER-ELVIGIA',
            nombre: 'El Vigía',
            lat: 8.6219,
            lng: -71.6506,
            radioKm: 15,
            zonaHoraria: 'America/Caracas',
            moneda: 'USD',
          },
          motivo: 'Comida El Vigía',
        },
      }),
    );
    expect(await screen.findByText(/Se abrió Comida en VE-MER-ELVIGIA/)).toBeTruthy();
  });

  it('C-CARRO-TARIFA-VE: «Usar El Vigía» con Carro muestra la tarifa de mercado y no la manda escrita', async () => {
    const llamadas: Llamada[] = [];
    servidor(llamadas);
    render(<SuperMoto base="/panel/control-x" idioma="es" />);
    await userEvent.selectOptions(screen.getByLabelText('Servicio'), 'carro');
    await userEvent.click(screen.getByRole('button', { name: 'Usar El Vigía' }));
    expect(screen.getByLabelText<HTMLInputElement>('Código de la ciudad').value).toBe(
      'VE-MER-ELVIGIA',
    );
    expect(await screen.findByText('$1.50')).toBeTruthy();
    expect(screen.getByText('$3.50')).toBeTruthy();
    await userEvent.type(screen.getByLabelText('Motivo (queda en el registro)'), 'Pruebas Carro');
    await abrirServicio('Carro');
    await waitFor(() => {
      const cuerpo = llamadas.find((l) => l.metodo === 'POST')?.cuerpo as Record<string, unknown>;
      expect(cuerpo.servicio).toBe('carro');
      expect(cuerpo.tarifa).toBeUndefined();
    });
  });

  it('C-CARGA: abre Carga y mudanzas en El Vigía con la tarifa de mercado, sus vehículos y ayudantes', async () => {
    const llamadas: Llamada[] = [];
    servidor(llamadas);
    render(<SuperMoto base="/panel/control-x" idioma="es" />);
    await userEvent.selectOptions(screen.getByLabelText('Servicio'), 'carga');
    await userEvent.click(screen.getByRole('button', { name: 'Usar El Vigía' }));
    // La tarifa de partida de Venezuela: la pick-up es la base y los demás van por su factor.
    expect(await screen.findByText('Van × 1,25')).toBeTruthy();
    expect(screen.getByText('Mudanza × 3,1')).toBeTruthy();
    expect(screen.getByText('Por ayudante $5.00')).toBeTruthy();
    await userEvent.type(screen.getByLabelText('Motivo (queda en el registro)'), 'Pruebas Carga');
    await abrirServicio('Carga y mudanzas');
    await waitFor(() => {
      const cuerpo = llamadas.find((l) => l.metodo === 'POST')?.cuerpo as Record<string, unknown>;
      expect(cuerpo.servicio).toBe('carga');
      expect(cuerpo.tarifa).toBeUndefined();
    });
  });

  it('C-ABRIR-CIUDAD: abre Carro en una ciudad de un país sin tarifa de mercado con su tarifa escrita', async () => {
    const llamadas: Llamada[] = [];
    servidor(llamadas);
    render(<SuperMoto base="/panel/control-x" idioma="es" />);
    await userEvent.selectOptions(screen.getByLabelText('Servicio'), 'carro');
    await userEvent.type(screen.getByLabelText('Código de la ciudad'), 'CA-ON-EJEMPLO');
    await userEvent.type(screen.getByLabelText('Nombre de la ciudad'), 'Ciudad de ejemplo');
    await userEvent.type(screen.getByLabelText('Latitud del centro'), '43.65');
    await userEvent.type(screen.getByLabelText('Longitud del centro'), '-79.38');
    await userEvent.clear(screen.getByLabelText('Zona horaria'));
    await userEvent.type(screen.getByLabelText('Zona horaria'), 'America/Toronto');
    await userEvent.type(screen.getByLabelText('Motivo (queda en el registro)'), 'Pruebas Carro');
    const boton = screen.getByRole('button', { name: 'Abrir Carro en esta ciudad' });
    // Sin tarifa no se puede abrir: ese país no tiene tarifa de mercado.
    expect((boton as HTMLButtonElement).disabled).toBe(true);
    await userEvent.type(await screen.findByLabelText('Banderazo'), '2.50');
    await userEvent.type(screen.getByLabelText('Por kilómetro'), '1.10');
    await userEvent.type(screen.getByLabelText('Por minuto'), '0.30');
    await userEvent.type(screen.getByLabelText('Precio mínimo'), '7');
    await userEvent.click(boton);
    await waitFor(() =>
      expect(llamadas.find((l) => l.metodo === 'POST')?.cuerpo).toMatchObject({
        servicio: 'carro',
        zona: { id: 'CA-ON-EJEMPLO', nombre: 'Ciudad de ejemplo', zonaHoraria: 'America/Toronto' },
        tarifa: { base: 250, porKm: 110, porMinuto: 30, minimo: 700 },
        motivo: 'Pruebas Carro',
      }),
    );
  });

  it('C-CARRO-EEUU: Carro en una zona de Estados Unidos que ya existe trae sus datos y su tarifa de mercado', async () => {
    const llamadas: Llamada[] = [];
    servidor(llamadas, {
      zonas: [
        {
          id: 'US-EJ-EJEMPLO',
          nombre: 'Ciudad de ejemplo',
          lat: 42.4,
          lng: -83.4,
          radioKm: 12,
          zonaHoraria: 'America/New_York',
          moneda: 'USD',
        },
      ],
    });
    render(<SuperMoto base="/panel/control-x" idioma="es" />);
    await userEvent.selectOptions(screen.getByLabelText('Servicio'), 'carro');
    const traer = screen.getByRole('button', { name: 'Usar los datos de esta zona' });
    expect((traer as HTMLButtonElement).disabled).toBe(true);
    await userEvent.type(screen.getByLabelText('Código de la ciudad'), 'US-EJ-EJEMPLO');
    await userEvent.click(traer);
    await waitFor(() =>
      expect(screen.getByLabelText('Nombre de la ciudad')).toHaveValue('Ciudad de ejemplo'),
    );
    expect(screen.getByLabelText('Zona horaria')).toHaveValue('America/New_York');
    // La tarifa es la de Estados Unidos, no la de Venezuela, y no se escribe a mano.
    const tarifa = await screen.findByLabelText(
      'Tarifa que se va a cobrar (tarifa de mercado del país)',
    );
    expect(tarifa).toHaveTextContent('$3.00');
    expect(tarifa).toHaveTextContent('$0.84');
    expect(tarifa).toHaveTextContent('$9.00');
    expect(screen.queryByLabelText('Banderazo')).toBeNull();
    await userEvent.type(screen.getByLabelText('Motivo (queda en el registro)'), 'Abrir Carro');
    await abrirServicio('Carro');
    await waitFor(() => expect(llamadas.find((l) => l.metodo === 'POST')).toBeTruthy());
    const cuerpo = llamadas.find((l) => l.metodo === 'POST')?.cuerpo as Record<string, unknown>;
    expect(cuerpo).toMatchObject({
      servicio: 'carro',
      zona: { id: 'US-EJ-EJEMPLO', lat: 42.4, lng: -83.4, radioKm: 12, moneda: 'USD' },
    });
    expect(cuerpo.tarifa).toBeUndefined();
  });

  it('C-CARRO-EEUU: una ciudad que se abrió sola (US-EJEMPLO, código de dos partes) también se puede abrir', async () => {
    const llamadas: Llamada[] = [];
    servidor(llamadas, {
      zonas: [
        {
          id: 'US-EJEMPLO',
          nombre: 'Ciudad que se abrió sola',
          lat: 42.4,
          lng: -83.4,
          radioKm: 12,
          zonaHoraria: 'America/New_York',
          moneda: 'USD',
        },
      ],
    });
    render(<SuperMoto base="/panel/control-x" idioma="es" />);
    await userEvent.selectOptions(screen.getByLabelText('Servicio'), 'carro');
    await userEvent.type(screen.getByLabelText('Código de la ciudad'), 'US-EJEMPLO');
    await userEvent.click(screen.getByRole('button', { name: 'Usar los datos de esta zona' }));
    await waitFor(() =>
      expect(screen.getByLabelText('Nombre de la ciudad')).toHaveValue('Ciudad que se abrió sola'),
    );
    expect(
      await screen.findByLabelText('Tarifa que se va a cobrar (tarifa de mercado del país)'),
    ).toHaveTextContent('$0.84');
    await userEvent.type(screen.getByLabelText('Motivo (queda en el registro)'), 'Abrir Carro');
    await abrirServicio('Carro');
    await waitFor(() => expect(llamadas.find((l) => l.metodo === 'POST')).toBeTruthy());
    expect(llamadas.find((l) => l.metodo === 'POST')?.cuerpo).toMatchObject({
      servicio: 'carro',
      zona: { id: 'US-EJEMPLO', moneda: 'USD' },
    });
  });

  it('C-CARRO-EEUU: una zona que no existe lo dice y no rellena nada', async () => {
    servidor([], { zonas: [] });
    render(<SuperMoto base="/panel/control-x" idioma="es" />);
    await userEvent.type(screen.getByLabelText('Código de la ciudad'), 'US-EJ-NOEXISTE');
    await userEvent.click(screen.getByRole('button', { name: 'Usar los datos de esta zona' }));
    expect(
      await screen.findByText('Esa zona no existe todavía. Escribe sus datos para crearla.'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Nombre de la ciudad')).toHaveValue('');
  });

  it('C-ZONA-GUARDAR-SIN-PISAR: con solo el código y el motivo manda solo eso: ni radio ni hora de fábrica', async () => {
    const llamadas: Llamada[] = [];
    servidor(llamadas);
    render(<SuperMoto base="/panel/control-x" idioma="es" />);
    await userEvent.selectOptions(screen.getByLabelText('Servicio'), 'carro');
    await userEvent.type(screen.getByLabelText('Código de la ciudad'), 'US-EJ-EJEMPLO');
    await userEvent.type(screen.getByLabelText('Motivo (queda en el registro)'), 'Abrir Carro');
    await abrirServicio('Carro');
    await waitFor(() => expect(llamadas.find((l) => l.metodo === 'POST')).toBeTruthy());
    expect(llamadas.find((l) => l.metodo === 'POST')?.cuerpo).toEqual({
      servicio: 'carro',
      zona: { id: 'US-EJ-EJEMPLO' },
      motivo: 'Abrir Carro',
    });
  });

  it('C-ZONA-GUARDAR-SIN-PISAR: «Usar El Vigía» trae los datos que la ciudad ya tiene, no los de fábrica', async () => {
    const llamadas: Llamada[] = [];
    servidor(llamadas, {
      zonas: [
        {
          id: 'VE-MER-ELVIGIA',
          nombre: 'El Vigía',
          lat: 8.62,
          lng: -71.65,
          radioKm: 22,
          zonaHoraria: 'America/Caracas',
          moneda: 'USD',
        },
      ],
    });
    render(<SuperMoto base="/panel/control-x" idioma="es" />);
    await userEvent.click(screen.getByRole('button', { name: 'Usar El Vigía' }));
    await waitFor(() => expect(screen.getByLabelText('Radio de cobertura (km)')).toHaveValue(22));
  });

  it('C-ZONA-GUARDAR-SIN-PISAR: una tarifa escrita viaja con la moneda en que se escribió', async () => {
    const llamadas: Llamada[] = [];
    servidor(llamadas);
    render(<SuperMoto base="/panel/control-x" idioma="es" />);
    await userEvent.type(screen.getByLabelText('Código de la ciudad'), 'CO-EJ-EJEMPLO');
    for (const [casilla, valor] of [
      ['Banderazo', '3000'],
      ['Por kilómetro', '1100'],
      ['Por minuto', '300'],
      ['Precio mínimo', '7000'],
      ['Motivo (queda en el registro)', 'Abrir Moto'],
    ] as const)
      await userEvent.type(await screen.findByLabelText(casilla), valor);
    await abrirServicio('Moto');
    await waitFor(() => expect(llamadas.find((l) => l.metodo === 'POST')).toBeTruthy());
    expect(llamadas.find((l) => l.metodo === 'POST')?.cuerpo).toMatchObject({
      zona: { id: 'CO-EJ-EJEMPLO', moneda: 'COP' },
      tarifa: { base: 3000, porKm: 1100, porMinuto: 300, minimo: 7000 },
    });
  });

  const ENVIOS = {
    ciudad: { moneda: 'USD' },
    tarifas: [
      { id: 't-vieja', activa: false, moneda: 'USD', base: 1, porKm: 1, porMinuto: 1, minimo: 1 },
      { id: 't1', activa: true, moneda: 'USD', base: 175, porKm: 46, porMinuto: 8, minimo: 325 },
    ],
  };
  const abrirEnvios = async (llamadas: Llamada[]) => {
    servidor(llamadas, ENVIOS);
    render(<SuperMoto base="/panel/control-x" idioma="es" />);
    await userEvent.selectOptions(screen.getByLabelText('Servicio'), 'envios');
    await userEvent.type(screen.getByLabelText('Código de la ciudad'), 'VE-EJ-EJEMPLO');
    await userEvent.type(screen.getByLabelText('Motivo (queda en el registro)'), 'Reabrir');
  };

  it('C-ZONA-GUARDAR-SIN-PISAR: con tarifa propia, reabrir la enseña, no la pide y no la manda', async () => {
    const llamadas: Llamada[] = [];
    await abrirEnvios(llamadas);
    const actual = await screen.findByLabelText('Tarifa que ya tiene esta ciudad');
    expect(actual).toHaveTextContent('$1.75');
    expect(actual).toHaveTextContent('$3.25');
    expect(screen.queryByLabelText('Banderazo')).toBeNull();
    await abrirServicio('Envíos');
    await waitFor(() =>
      expect(llamadas.find((l) => l.metodo === 'POST')?.cuerpo).toEqual({
        servicio: 'envios',
        zona: { id: 'VE-EJ-EJEMPLO' },
        motivo: 'Reabrir',
      }),
    );
  });

  it('C-ZONA-GUARDAR-SIN-PISAR: cambiarla es a propósito, dice que reemplaza la actual y se puede volver atrás', async () => {
    const llamadas: Llamada[] = [];
    await abrirEnvios(llamadas);
    await userEvent.click(await screen.findByRole('button', { name: 'Escribir otra tarifa' }));
    expect(screen.getByText(/Reemplaza la tarifa que ya tiene esta ciudad/)).toHaveTextContent(
      '$1.75',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Dejar la que tiene' }));
    expect(screen.queryByLabelText('Banderazo')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Escribir otra tarifa' }));
    const boton = screen.getByRole('button', { name: 'Abrir Envíos en esta ciudad' });
    expect(boton).toBeDisabled();
    for (const casilla of ['Banderazo', 'Por kilómetro', 'Por minuto', 'Precio mínimo'])
      await userEvent.type(screen.getByLabelText(casilla), '2');
    await userEvent.click(boton);
    await waitFor(() =>
      expect(llamadas.find((l) => l.metodo === 'POST')?.cuerpo).toMatchObject({
        zona: { id: 'VE-EJ-EJEMPLO', moneda: 'USD' },
        tarifa: { base: 200, porKm: 200, porMinuto: 200, minimo: 200 },
      }),
    );
  });

  it('C-ZONA-GUARDAR-SIN-PISAR: si cambia el código, no queda pedido reemplazar la tarifa de otra ciudad', async () => {
    await abrirEnvios([]);
    await userEvent.click(await screen.findByRole('button', { name: 'Escribir otra tarifa' }));
    await userEvent.type(screen.getByLabelText('Código de la ciudad'), 'X');
    expect(await screen.findByLabelText('Tarifa que ya tiene esta ciudad')).toBeInTheDocument();
  });

  it('C-CARGA: con tarifa propia no se ofrece reemplazarla aquí (cuatro casillas borrarían sus camiones)', async () => {
    servidor([], ENVIOS);
    render(<SuperMoto base="/panel/control-x" idioma="es" />);
    await userEvent.selectOptions(screen.getByLabelText('Servicio'), 'carga');
    await userEvent.type(screen.getByLabelText('Código de la ciudad'), 'VE-EJ-EJEMPLO');
    await screen.findByLabelText('Tarifa que ya tiene esta ciudad');
    expect(screen.queryByRole('button', { name: 'Escribir otra tarifa' })).toBeNull();
  });

  it('C-ZONA-GUARDAR-SIN-PISAR: si no se puede leer la tarifa que tiene, no abre a ciegas y deja reintentar', async () => {
    const op = { ...ENVIOS, fallaTarifa: true };
    servidor([], op);
    render(<SuperMoto base="/panel/control-x" idioma="es" />);
    // Moto en Venezuela tiene tarifa de mercado: sin este freno, el botón quedaría encendido.
    await userEvent.type(screen.getByLabelText('Motivo (queda en el registro)'), 'Reabrir');
    await userEvent.type(screen.getByLabelText('Código de la ciudad'), 'VE-EJ-EJEMPLO');
    expect(await screen.findByText(/No pudimos ver si la ciudad ya tiene tarifa/)).toBeVisible();
    expect(screen.getByRole('button', { name: 'Abrir Moto en esta ciudad' })).toBeDisabled();
    op.fallaTarifa = false;
    await userEvent.click(screen.getByRole('button', { name: 'Volver a intentar' }));
    expect(await screen.findByLabelText('Tarifa que ya tiene esta ciudad')).toBeInTheDocument();
  });

  it('C-ZONA-GUARDAR-SIN-PISAR: mientras mira la tarifa no se puede abrir, y dice por qué', async () => {
    const llamadas: Llamada[] = [];
    let llega = () => {};
    const tarifaEnCamino = new Promise<void>((r) => (llega = r));
    servidor(llamadas, { ...ENVIOS, tarifaEnCamino });
    render(<SuperMoto base="/panel/control-x" idioma="es" />);
    await userEvent.type(screen.getByLabelText('Motivo (queda en el registro)'), 'Reabrir');
    // Moto en Venezuela tiene tarifa de mercado: sin el freno se abriría sin saber cuál tiene.
    await userEvent.type(screen.getByLabelText('Código de la ciudad'), 'VE-EJ-EJEMPLO');
    const boton = screen.getByRole('button', { name: 'Abrir Moto en esta ciudad' });
    expect(boton).toBeDisabled();
    expect(boton).toHaveAccessibleDescription(/Mirando si la ciudad ya tiene tarifa/);
    expect(screen.queryByLabelText(/Tarifa que se va a cobrar/)).toBeNull();
    // Ni forzando el envío del formulario sale nada.
    const formulario = boton.closest('form');
    if (!formulario) throw new Error('sin formulario');
    fireEvent.submit(formulario);
    await waitFor(() => expect(lecturas(llamadas)).toHaveLength(1));
    fireEvent.submit(formulario);
    expect(boton).toBeDisabled();
    llega();
    await screen.findByLabelText('Tarifa que ya tiene esta ciudad');
    expect(llamadas.filter((l) => l.metodo === 'POST')).toEqual([]);
    expect(boton).toBeEnabled();
    expect(boton).not.toHaveAccessibleDescription();
  });

  it('C-ZONA-GUARDAR-SIN-PISAR: escribir el código lee la tarifa una vez, no por cada tecla', async () => {
    const llamadas: Llamada[] = [];
    await abrirEnvios(llamadas);
    await screen.findByLabelText('Tarifa que ya tiene esta ciudad');
    expect(
      lecturas(llamadas).map((l) => new URL(l.url, 'http://x').searchParams.get('zona')),
    ).toEqual(['VE-EJ-EJEMPLO']);
  });

  it('C-ZONA-GUARDAR-SIN-PISAR: la respuesta de un código anterior no se usa para el nuevo', async () => {
    let llega = () => {};
    const op: Parameters<typeof servidor>[1] = {
      ...ENVIOS,
      tarifaEnCamino: new Promise<void>((r) => (llega = r)),
    };
    const llamadas: Llamada[] = [];
    servidor(llamadas, op);
    render(<SuperMoto base="/panel/control-x" idioma="es" />);
    await userEvent.type(screen.getByLabelText('Código de la ciudad'), 'VE-EJ-UNA');
    await waitFor(() => expect(lecturas(llamadas)).toHaveLength(1));
    // La segunda ciudad no contesta todavía; la primera sí, y tarde.
    op.tarifaEnCamino = new Promise(() => {});
    await userEvent.type(screen.getByLabelText('Código de la ciudad'), 'DOS');
    await waitFor(() => expect(lecturas(llamadas)).toHaveLength(2));
    llega();
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.queryByLabelText('Tarifa que ya tiene esta ciudad')).toBeNull();
    expect(screen.getByText(/Mirando si la ciudad ya tiene tarifa/)).toBeVisible();
  });

  it('C-ZONA-GUARDAR-SIN-PISAR: «Escribir otra tarifa» nace vacía, sin lo escrito para otra ciudad', async () => {
    const op: Parameters<typeof servidor>[1] = {};
    servidor([], op);
    render(<SuperMoto base="/panel/control-x" idioma="es" />);
    const codigo = screen.getByLabelText('Código de la ciudad');
    await userEvent.type(codigo, 'CO-EJ-EJEMPLO');
    await userEvent.type(await screen.findByLabelText('Banderazo'), '3000');
    expect(screen.getByLabelText('Banderazo')).toHaveValue('3000');
    // Otra ciudad y otra moneda: 3000 pesos no son 3000 dólares.
    Object.assign(op, ENVIOS);
    await userEvent.clear(codigo);
    await userEvent.type(codigo, 'VE-EJ-EJEMPLO');
    await userEvent.click(await screen.findByRole('button', { name: 'Escribir otra tarifa' }));
    expect(screen.getByLabelText('Banderazo')).toHaveValue('');
    // Y volver atrás tampoco deja nada escrito para la próxima vez.
    await userEvent.type(screen.getByLabelText('Banderazo'), '5');
    await userEvent.click(screen.getByRole('button', { name: 'Dejar la que tiene' }));
    await userEvent.click(screen.getByRole('button', { name: 'Escribir otra tarifa' }));
    expect(screen.getByLabelText('Banderazo')).toHaveValue('');
  });

  it('C-ZONA-GUARDAR-SIN-PISAR: en otra ciudad sin tarifa las casillas también nacen vacías', async () => {
    servidor([]);
    render(<SuperMoto base="/panel/control-x" idioma="es" />);
    const codigo = screen.getByLabelText('Código de la ciudad');
    await userEvent.type(codigo, 'CO-EJ-EJEMPLO');
    await userEvent.type(await screen.findByLabelText('Banderazo'), '3000');
    await userEvent.clear(codigo);
    await userEvent.type(codigo, 'CA-ON-EJEMPLO');
    expect(await screen.findByLabelText('Banderazo')).toHaveValue('');
  });

  it('C-ZONA-GUARDAR-SIN-PISAR: Venezuela en bolívares pide la tarifa, igual que el servidor', async () => {
    servidor([]);
    render(<SuperMoto base="/panel/control-x" idioma="es" />);
    await userEvent.type(screen.getByLabelText('Código de la ciudad'), 'VE-EJ-EJEMPLO');
    await screen.findByLabelText('Tarifa que se va a cobrar (tarifa de mercado del país)');
    expect(screen.queryByLabelText('Banderazo')).toBeNull();
    await userEvent.type(screen.getByLabelText('Moneda de los viajes (opcional)'), 'VES');
    expect(await screen.findByLabelText('Banderazo')).toBeInTheDocument();
  });

  it('C-ZONA-GUARDAR-SIN-PISAR: Moto en Perú trae su tarifa de mercado en soles, la misma del servidor', async () => {
    servidor([]);
    render(<SuperMoto base="/panel/control-x" idioma="es" />);
    await userEvent.type(screen.getByLabelText('Código de la ciudad'), 'PE-EJ-EJEMPLO');
    expect(
      await screen.findByLabelText('Tarifa que se va a cobrar (tarifa de mercado del país)'),
    ).toHaveTextContent('S/');
    expect(screen.queryByLabelText('Banderazo')).toBeNull();
  });

  it('lo escrito al abrir una ciudad se recupera al volver a la pantalla', async () => {
    servidor([]);
    const { unmount } = render(<SuperMoto base="/panel/control-x" idioma="es" />);
    await userEvent.type(screen.getByLabelText('Nombre de la ciudad'), 'Valencia');
    await userEvent.type(screen.getByLabelText('Motivo (queda en el registro)'), 'Abrir pronto');
    await new Promise((r) => setTimeout(r, 700));
    unmount();
    render(<SuperMoto base="/panel/control-x" idioma="es" />);
    await waitFor(() =>
      expect(screen.getByLabelText<HTMLInputElement>('Nombre de la ciudad').value).toBe('Valencia'),
    );
    expect(screen.getByLabelText<HTMLInputElement>('Motivo (queda en el registro)').value).toBe(
      'Abrir pronto',
    );
    expect(screen.getAllByText('Recuperamos lo que estabas escribiendo.').length).toBeGreaterThan(
      0,
    );
  });

  it('abrir el país es un botón y una sola confirmación en línea: sin número de marca ni contraseña', async () => {
    const llamadas: Llamada[] = [];
    servidor(llamadas);
    render(<SuperMoto base="/panel/control-x" idioma="es" />);
    const fila = await screen.findByTestId('pais-VE');
    expect(within(fila).getByText('Cerrado')).toBeTruthy();
    // Nada que escribir: ni el número de la marca ni la contraseña.
    expect(within(fila).queryByLabelText(/contraseña/i)).toBeNull();
    expect(within(fila).queryByLabelText(/solicitud de registro/i)).toBeNull();
    expect(within(fila).queryAllByRole('textbox')).toHaveLength(0);
    await userEvent.click(within(fila).getByRole('button', { name: 'Abrir en producción' }));
    // Todavía no se mandó nada: primero la confirmación, en la misma tarjeta (sin ventana).
    expect(llamadas.some((l) => l.metodo === 'PUT')).toBe(false);
    expect(within(fila).getByText(/¿Abrir Moto en VE en producción\?/)).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    await userEvent.click(within(fila).getByRole('button', { name: 'Sí, abrir' }));
    await waitFor(() => {
      const put = llamadas.find((l) => l.metodo === 'PUT');
      expect(put?.url).toMatch(/\/datos\/admin\/pasajeros-pais\/VE\/moto$/);
      expect(put?.cuerpo).toEqual({ abierto: true, confirmo: true, nota: '' });
    });
  });

  // C-PAIS-ABIERTO-NOMBRA-SERVICIO (10 dic 2026): al abrir Carga el aviso decía «para Moto».
  it('el aviso de país abierto nombra el servicio que se abrió, no siempre Moto', async () => {
    servidor([], { servicioPais: 'carga' });
    render(<SuperMoto base="/panel/control-x" idioma="es" />);
    const fila = await screen.findByTestId('pais-VE-carga');
    await userEvent.click(within(fila).getByRole('button', { name: 'Abrir en producción' }));
    await userEvent.click(within(fila).getByRole('button', { name: 'Sí, abrir' }));
    expect(await within(fila).findByText(/El país quedó abierto para Carga/)).toBeTruthy();
    expect(within(fila).queryByText(/abierto para Moto/)).toBeNull();
  });

  it('cancelar la confirmación no manda nada y vuelve el botón', async () => {
    const llamadas: Llamada[] = [];
    servidor(llamadas);
    render(<SuperMoto base="/panel/control-x" idioma="es" />);
    const fila = await screen.findByTestId('pais-VE');
    await userEvent.click(within(fila).getByRole('button', { name: 'Abrir en producción' }));
    await userEvent.click(within(fila).getByRole('button', { name: 'Cancelar' }));
    expect(llamadas.some((l) => l.metodo === 'PUT')).toBe(false);
    expect(within(fila).getByRole('button', { name: 'Abrir en producción' })).toBeTruthy();
  });

  it('cerrar el país vive en los tres puntos y pide una sola confirmación, sin contraseña', async () => {
    const llamadas: Llamada[] = [];
    servidor(llamadas, { abierto: true });
    render(<SuperMoto base="/panel/control-x" idioma="es" />);
    const fila = await screen.findByTestId('pais-VE');
    expect(within(fila).getByText('Abierto').className).toContain('insignia-hecho');
    expect(within(fila).queryByRole('button', { name: 'Cerrar en producción' })).toBeNull();
    await userEvent.click(within(fila).getByRole('button', { name: 'Más opciones del país' }));
    await userEvent.click(within(fila).getByRole('menuitem', { name: 'Cerrar en producción' }));
    expect(within(fila).queryByLabelText(/contraseña/i)).toBeNull();
    expect(llamadas.some((l) => l.metodo === 'PUT')).toBe(false);
    await userEvent.click(within(fila).getByRole('button', { name: 'Confirmar el cierre' }));
    await waitFor(() =>
      expect(llamadas.find((l) => l.metodo === 'PUT')?.cuerpo).toEqual({
        abierto: false,
        confirmo: false,
        nota: '',
      }),
    );
  });

  it('C-VERIFICACION-UNICA: Moto ya no revisa papeles ni vehículos; deja el enlace a Verificaciones', async () => {
    const llamadas: Llamada[] = [];
    servidor(llamadas, {
      vehiculos: [
        {
          id: 'm1',
          conductor: 'Conductor Uno',
          conductor_id: 'c1',
          tipo: 'moto',
          marca: 'Motos Divoox',
          modelo: 'M150',
          anio: 2023,
          color: 'Negro',
          placa: 'AB123CD',
          placa_estado: 'VE',
          estado: 'en_revision',
          documentos: [{ id: 'd1', tipo: 'registro', estado: 'pendiente', venceEn: null }],
        },
      ],
    });
    render(<SuperMoto base="/panel/control-x" idioma="es" />);
    const caja = await screen.findByTestId('revision-se-mudo');
    expect(
      within(caja).getByRole('link', { name: 'Ir a Verificaciones' }).getAttribute('href'),
    ).toBe('/panel/control-x/verifications');
    await screen.findByText('Abrir un servicio de viajes en una ciudad');
    expect(screen.queryByTestId('moto-m1')).toBeNull();
    expect(screen.queryByTestId('papel-doc1')).toBeNull();
    expect(screen.queryByRole('button', { name: /^Aprobar/ })).toBeNull();
    expect(llamadas.some((l) => l.url.includes('/admin/vehiculos?'))).toBe(false);
    expect(llamadas.some((l) => l.url.includes('/admin/papeles-conductor?'))).toBe(false);
  });

  it('C-TASA-MODOS: muestra la tasa en uso y su fuente aunque nadie la haya escrito, y guarda el modo', async () => {
    const llamadas: Llamada[] = [];
    servidor(llamadas);
    render(<SuperMoto base="/panel/control-x" idioma="es" />);
    const caja = await screen.findByTestId('tasa-referencia');
    expect(await within(caja).findByText(/911,6243/)).toBeTruthy();
    expect(within(caja).getByText(/Oficial BCV, automática/)).toBeTruthy();
    expect(
      (within(caja).getByLabelText(/Oficial BCV automática/) as HTMLInputElement).checked,
    ).toBe(true);
    // Flotante: la vista previa calcula el resultado sobre la oficial.
    await userEvent.click(within(caja).getByLabelText(/Flotante/));
    await userEvent.type(within(caja).getByLabelText('Ajuste sobre la oficial (%)'), '5');
    expect(within(caja).getByText(/957,2055/)).toBeTruthy();
    await userEvent.click(within(caja).getByRole('button', { name: 'Guardar' }));
    await waitFor(() =>
      expect(llamadas.find((l) => l.url.endsWith('/tasas-referencia/VE/modo'))?.cuerpo).toEqual({
        modo: 'flotante',
        ajustePct: 5,
      }),
    );
    expect(await within(caja).findByText('Guardado.')).toBeTruthy();
  });

  it('C-TASA-MODOS: la fija exige su tasa y un ajuste fuera del tope no se manda', async () => {
    const llamadas: Llamada[] = [];
    servidor(llamadas);
    render(<SuperMoto base="/panel/control-x" idioma="es" />);
    const caja = await screen.findByTestId('tasa-referencia');
    await within(caja).findByText(/911,6243/);
    await userEvent.click(within(caja).getByLabelText(/Flotante/));
    await userEvent.type(within(caja).getByLabelText('Ajuste sobre la oficial (%)'), '45');
    await userEvent.click(within(caja).getByRole('button', { name: 'Guardar' }));
    expect(await within(caja).findByText(/entre -30 % y 30 %/)).toBeTruthy();
    await userEvent.click(within(caja).getByLabelText(/^Fija/));
    await userEvent.type(within(caja).getByLabelText('Tasa fija (bolívares por dólar)'), '950,5');
    await userEvent.click(within(caja).getByRole('button', { name: 'Guardar' }));
    await waitFor(() =>
      expect(
        llamadas.filter((l) => l.url.endsWith('/tasas-referencia/VE/modo')).at(-1)?.cuerpo,
      ).toEqual({
        modo: 'fija',
        tasaFija: 950.5,
      }),
    );
  });

  // C-CUENTA-PRUEBA: el botón de aprobar antecedentes sale solo en una cuenta de prueba.
});
