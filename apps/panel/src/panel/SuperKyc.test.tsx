import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SuperKyc, leerEstado } from './SuperKyc';
import { ConfiguracionVerificaciones } from './ConfiguracionVerificaciones';
import { compararDatos, nombresCoinciden } from './kycComparar';
import { isValidElement, type ReactElement } from 'react';
import { seccionAdmin } from './PanelApp';

/**
 * C-VERIFICACIONES-BANDEJA (22 nov 2026, Gerencia) — todos los países. La pantalla de
 * Verificaciones: la lista arriba, las pestañas, el buscador, la miniatura que se abre en grande, la
 * comprobación de cada foto, la Configuración aparte y el rechazo con motivo obligatorio. Cada prueba
 * se vio en rojo contra la pantalla vieja o rompiendo su pieza (anotado en CANDADOS.md).
 */
const BASE = '/panel/control-x';
const ID = '407f2f1c-1234-4abc-9def-000000000001';

type Llamada = { url: string; metodo: string; cuerpo: unknown };

function servidor(manejar: (url: string, init?: RequestInit) => unknown) {
  const llamadas: Llamada[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    let cuerpo: unknown;
    try {
      cuerpo = init?.body && typeof init.body === 'string' ? JSON.parse(init.body) : undefined;
    } catch {
      cuerpo = undefined;
    }
    llamadas.push({ url, metodo: init?.method ?? 'GET', cuerpo });
    const r = manejar(url, init) ?? {};
    return new Response(JSON.stringify(r), { status: 200 });
  });
  return llamadas;
}

const haceHoras = (h: number) =>
  new Date(Date.now() - h * 3_600_000).toISOString().slice(0, 19).replace('T', ' ');

const fila = (x: Record<string, unknown> = {}) => ({
  id: ID,
  estado: 'pendiente',
  nombre: 'Persona Uno',
  correo: 'persona.uno@ejemplo.com',
  telefono: '',
  rol: 'repartidor',
  codigo: 'US-ZZN-000012',
  restaurante: null,
  enviado: haceHoras(3),
  revisado: null,
  motivo: '',
  lejos: false,
  zonaId: 'US-ZZ-NORTE',
  zona: 'Ciudad Norte',
  esPrueba: false,
  miniatura: 'selfie',
  comprobaciones: [
    { pieza: 'doc_frente', tono: 'hecho', motivo: 'cuadra' },
    { pieza: 'doc_reverso', tono: 'pendiente', motivo: 'ilegible' },
    { pieza: 'selfie', tono: 'apagado', motivo: 'a_mano' },
  ],
  cara: { resultado: 'dudoso', tono: 'pendiente' },
  ...x,
});

function bandeja(filas: unknown[] = [fila()], totales: Record<string, number> = { pendiente: 1 }) {
  return servidor((url) => {
    if (url.startsWith('/datos/admin/kyc?'))
      return { solicitudes: filas, siguiente: null, totales };
    if (url.includes('/horario/ciudades'))
      return { ciudades: [{ id: 'US-ZZ-NORTE', nombre: 'Ciudad Norte', pais: 'US' }] };
    if (url.includes('/preferencias/')) return { valor: {}, guardada: false };
    return {};
  });
}

beforeEach(() => localStorage.clear());
afterEach(() => vi.unstubAllGlobals());

async function elegirCiudad(nombre: string) {
  await userEvent.click(screen.getByTestId('selector-ciudad-ciudad'));
  await userEvent.click(await screen.findByRole('option', { name: nombre }));
}

describe('C-VERIFICACIONES-BANDEJA · la bandeja', () => {
  it('lo primero es la lista de personas; las reglas ya no están en la pantalla principal', async () => {
    const llamadas = bandeja();
    render(<SuperKyc base={BASE} idioma="es" id={null} />);
    const lista = await screen.findByTestId('kyc-lista');
    expect(within(lista).getByText('Persona Uno')).toBeInTheDocument();
    expect(within(lista).getByText('US-ZZN-000012')).toBeInTheDocument();
    expect(within(lista).getByText('Ciudad Norte')).toBeInTheDocument();
    // Las reglas, el reparto y el gasto de la comprobación viven en Configuración.
    expect(screen.queryByText('Reglas para repartidores')).toBeNull();
    expect(screen.queryByText('Reparto de Comida por habilitaciones')).toBeNull();
    expect(screen.queryByTestId('tablero-ia')).toBeNull();
    expect(
      llamadas.some((l) =>
        /interruptores-repartidor|despacho-catalogo|verificacion-ia\/tablero/.test(l.url),
      ),
    ).toBe(false);
    // C-VERIFICACIONES-FLOTA: Configuración vive dentro de la tuerca (no a la vista).
    expect(screen.queryByRole('link', { name: /Configuración/ })).toBeNull();
    await userEvent.click(screen.getByTestId('ajustes-verificaciones'));
    expect(screen.getByRole('link', { name: /Configuración/ })).toHaveAttribute(
      'href',
      `${BASE}/verifications/settings`,
    );
    // Que puede aprobar sola, y que se puede quitar, se dice en una línea discreta.
    expect(screen.getByText(/puede aprobar sola una identidad/)).toBeInTheDocument();
    // La fila lleva a la revisión y a la ficha completa del conductor.
    expect(within(lista).getByRole('link', { name: 'Revisar' })).toHaveAttribute(
      'href',
      `${BASE}/verifications/${ID}`,
    );
    expect(within(lista).getByRole('link', { name: 'Ficha completa' })).toHaveAttribute(
      'href',
      `${BASE}/drivers/${ID}`,
    );
  });

  it('cada foto dice lo que vio la comprobación: verde si cuadra, ámbar con el motivo, gris a mano', async () => {
    bandeja();
    render(<SuperKyc base={BASE} idioma="es" id={null} />);
    const frente = await screen.findByTestId('comprobacion-doc_frente');
    expect(frente).toHaveTextContent('Documento (frente): todo cuadra');
    expect(frente).toHaveAttribute('data-tono', 'hecho');
    const reverso = screen.getByTestId('comprobacion-doc_reverso');
    expect(reverso).toHaveTextContent('no se lee bien');
    expect(reverso).toHaveAttribute('data-tono', 'pendiente');
    expect(screen.getByTestId('comprobacion-selfie')).toHaveAttribute('data-tono', 'apagado');
    expect(screen.getByTestId('comprobacion-cara')).toHaveTextContent('Cara y documento: dudoso');
  });

  it('la espera va en ámbar y pasa a rojo después de 24 horas', async () => {
    bandeja([fila(), fila({ id: 'otra', nombre: 'Persona Dos', enviado: haceHoras(30) })]);
    render(<SuperKyc base={BASE} idioma="es" id={null} />);
    await screen.findByText('Persona Dos');
    const esperas = screen.getAllByTestId('kyc-espera');
    expect(esperas[0]).toHaveAttribute('data-tono', 'pendiente');
    expect(esperas[1]).toHaveAttribute('data-tono', 'problema');
  });

  it('la miniatura abre la foto en grande y se cierra con Escape o tocando fuera', async () => {
    bandeja();
    render(<SuperKyc base={BASE} idioma="es" id={null} />);
    await userEvent.click(
      await screen.findByRole('button', { name: 'Ver la foto de Persona Uno en grande' }),
    );
    const capa = screen.getByTestId('foto-grande');
    expect(within(capa).getByRole('img')).toHaveAttribute(
      'src',
      `/datos/admin/kyc/${ID}/foto/selfie`,
    );
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('foto-grande')).toBeNull();
    await userEvent.click(
      screen.getByRole('button', { name: 'Ver la foto de Persona Uno en grande' }),
    );
    await userEvent.click(screen.getByTestId('foto-grande'));
    expect(screen.queryByTestId('foto-grande')).toBeNull();
  });

  it('las pestañas piden su estado y muestran cuántas hay', async () => {
    const llamadas = bandeja([fila()], {
      cuentas_nuevas: 3,
      por_revisar: 1,
      pueden_trabajar: 4,
      rechazado: 2,
    });
    render(<SuperKyc base={BASE} idioma="es" id={null} />);
    expect(await screen.findByRole('tab', { name: 'Pueden trabajar (4)' })).toBeInTheDocument();
    // C-DOS-BANDEJAS: se abre en «Cuentas nuevas»; «Documentos por revisar» es la segunda, aparte.
    expect(screen.getByRole('tab', { name: 'Cuentas nuevas (3)' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.getByRole('tab', { name: 'Documentos por revisar (1)' })).toHaveAttribute(
      'aria-selected',
      'false',
    );
    await userEvent.click(screen.getByRole('tab', { name: 'Rechazadas (2)' }));
    await waitFor(() =>
      expect(llamadas.some((l) => l.url.includes('/datos/admin/kyc?estado=rechazado'))).toBe(true),
    );
    expect(screen.getByRole('tab', { name: 'Rechazadas (2)' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });

  it('C-POR-REVISAR-UNA-COLA: «Documentos por revisar» es la única cola (sin pestaña «Vehículos»), verde en cero y con la etiqueta de la foto', async () => {
    bandeja(
      [
        fila({
          porDecidir: ['vehiculo'],
          subido: { que: 'doc_vehiculo:foto_placa', en: haceHoras(48), nuevo: false },
        }),
      ],
      {
        por_revisar: 1,
        pueden_trabajar: 4,
      },
    );
    const { unmount } = render(<SuperKyc base={BASE} idioma="es" id={null} />);
    const cola = await screen.findByRole('tab', { name: 'Documentos por revisar (1)' });
    expect(cola).not.toHaveClass('al-dia');
    expect(screen.queryByTestId('pestana-vehiculos')).toBeNull();
    expect(screen.queryByRole('tab', { name: /Vehículos/ })).toBeNull();
    // Dice qué subió y lo que espera, con las palabras de la foto del vehículo.
    expect(screen.getByTestId('kyc-subido')).toHaveTextContent('Subió la foto de la placa');
    expect(screen.getByText('Por decidir: Vehículo y sus fotos')).toBeInTheDocument();
    unmount();
    // En cero, la pestaña se pone verde: nada espera al equipo.
    bandeja([], { por_revisar: 0, pueden_trabajar: 4 });
    render(<SuperKyc base={BASE} idioma="es" id={null} />);
    expect(await screen.findByRole('tab', { name: 'Documentos por revisar (0)' })).toHaveClass(
      'al-dia',
    );
  });

  it('C-ESPERANDO-AL-CONDUCTOR: la tarjeta de «Esperando al conductor» dice en gris qué espera, sin «Nuevo», sin «Por decidir» y sin aprobar en bloque', async () => {
    bandeja(
      [
        fila({
          porDecidir: [],
          esperaConductor: ['doc_vehiculo:seguro'],
          subido: { que: 'doc_vehiculo:seguro', en: haceHoras(23), nuevo: false },
        }),
      ],
      { esperando_conductor: 1 },
    );
    render(<SuperKyc base={BASE} idioma="es" id={null} />);
    await userEvent.click(await screen.findByRole('tab', { name: /Esperando al conductor/ }));
    expect(await screen.findByTestId('kyc-esperando-conductor')).toHaveTextContent(
      'Esperando al conductor: el seguro del vehículo',
    );
    expect(screen.queryByTestId('kyc-nuevo')).toBeNull();
    expect(screen.queryByTestId('kyc-subido')).toBeNull();
    expect(screen.queryByText(/Por decidir/)).toBeNull();
    expect(screen.queryByTestId('aprobar-verdes')).toBeNull();
  });

  it('una preferencia guardada con la pestaña vieja «vehiculos» abre la cola', () => {
    expect(leerEstado('vehiculos')).toBe('por_revisar');
  });

  it('C-DOS-BANDEJAS: «Cuentas nuevas» va primero y «Documentos por revisar» segunda; luego «Pueden trabajar» y «No pueden trabajar todavía», cada una con su explicación', async () => {
    const llamadas = bandeja([fila()], {
      cuentas_nuevas: 12,
      por_revisar: 1250,
      esperando_conductor: 3,
      pueden_trabajar: 4,
      no_pueden: 2,
    });
    render(<SuperKyc base={BASE} idioma="es" id={null} />);
    await screen.findByRole('tab', { name: 'No pueden trabajar todavía (2)' });
    const pestanas = screen
      .getAllByRole('tab')
      .map((t) => t.textContent)
      .filter((x) => !x?.startsWith('Divoox'));
    // Cada bandeja con su contador EXACTO (1.250, nunca «99+»).
    expect(pestanas.slice(0, 7)).toEqual([
      'Cuentas nuevas (12)',
      'Documentos por revisar (1.250)',
      // C-ESPERANDO-AL-CONDUCTOR: lo ya pedido de nuevo va aparte, después de las dos de trabajo.
      'Esperando al conductor (3)',
      'Pueden trabajar (4)',
      'No pueden trabajar todavía (2)',
      'Rechazadas',
      'Sin enviar',
    ]);
    // Ya no existen «Pendientes», «Le falta algo» ni «Aprobadas».
    expect(screen.queryByRole('tab', { name: /Le falta algo|Aprobadas|Pendientes/ })).toBeNull();
    // C-DOS-BANDEJAS: lo más nuevo arriba, y el orden arranca así (el de «más tiempo esperando» se elige).
    expect(screen.getByText(/Arriba va quien se registró más recientemente/)).toBeInTheDocument();
    const orden = screen.getByTestId('orden-bandeja') as HTMLSelectElement;
    expect(orden.value).toBe('nuevo');
    expect(orden.options[0]?.textContent).toBe('Orden: Registrados más recientes primero');
    expect(orden.options[1]?.textContent).toBe('Orden: Más tiempo esperando');
    // La pregunta al servidor es la de «Cuentas nuevas» y no lleva orden: el servidor ya ordena así.
    expect(
      llamadas.some(
        (l) =>
          l.url.includes('/datos/admin/kyc?estado=cuentas_nuevas') && !l.url.includes('orden='),
      ),
    ).toBe(true);
    // Las dos bandejas se piden por su nombre.
    await userEvent.click(screen.getByRole('tab', { name: 'Documentos por revisar (1.250)' }));
    await waitFor(() =>
      expect(llamadas.some((l) => l.url.includes('/datos/admin/kyc?estado=por_revisar'))).toBe(
        true,
      ),
    );
    // C-BANDEJAS-ORDEN-REGISTRO: en «Documentos por revisar» «lo más nuevo» es el último documento subido.
    expect((screen.getByTestId('orden-bandeja') as HTMLSelectElement).options[0]?.textContent).toBe(
      'Orden: Último documento subido primero',
    );
    await userEvent.selectOptions(screen.getByTestId('orden-bandeja'), 'espera');
    await waitFor(() =>
      expect(
        llamadas.some(
          (l) => l.url.includes('estado=por_revisar') && l.url.includes('orden=espera'),
        ),
      ).toBe(true),
    );
    await userEvent.click(screen.getByRole('tab', { name: 'No pueden trabajar todavía (2)' }));
    await waitFor(() =>
      expect(llamadas.some((l) => l.url.includes('/datos/admin/kyc?estado=no_pueden'))).toBe(true),
    );
    expect(screen.getByText(/algo suyo los frena/)).toBeInTheDocument();
  });

  it('C-KYC-UN-SOLO-LUGAR: en «Por revisar» cada fila dice «Nuevo» y qué subió exactamente', async () => {
    const hace2 = new Date(Date.now() - 2 * 60_000).toISOString().slice(0, 19).replace('T', ' ');
    bandeja(
      [
        fila({
          estado: 'aprobado',
          porDecidir: ['papeles'],
          subido: { que: 'licencia_conducir', en: hace2, nuevo: true },
        }),
      ],
      { por_revisar: 1 },
    );
    render(<SuperKyc base={BASE} idioma="es" id={null} />);
    const subido = await screen.findByTestId('kyc-subido');
    expect(within(subido).getByTestId('kyc-nuevo')).toHaveTextContent('Nuevo');
    expect(subido).toHaveTextContent('Subió licencia de conducir · hace 2 min');
    // La espera cuenta desde lo que subió, no desde su identidad aprobada hace días.
    expect(screen.getByTestId('kyc-espera')).not.toHaveClass('insignia-problema');
  });

  it('C-BANDEJAS-ORDEN-REGISTRO: cada tarjeta dice cuándo se registró la persona', async () => {
    const hace3h = haceHoras(3);
    bandeja(
      [
        fila({
          registrado: hace3h,
          subido: { que: 'licencia_conducir', en: haceHoras(1), nuevo: true },
        }),
      ],
      { cuentas_nuevas: 1 },
    );
    render(<SuperKyc base={BASE} idioma="es" id={null} />);
    const registro = await screen.findByTestId('kyc-registrado');
    expect(registro.textContent).toMatch(/^Se registró hace 3 h · /);
  });

  it('C-BANDEJAS-ORDEN-REGISTRO: «Documentos por revisar» se acota a quien subió algo en los últimos 10 días, y se puede quitar', async () => {
    const llamadas = bandeja([fila()], { por_revisar: 1 });
    render(<SuperKyc base={BASE} idioma="es" id={null} />);
    await userEvent.click(await screen.findByRole('tab', { name: /^Documentos por revisar/ }));
    // En «Cuentas nuevas» el filtro no existe; aquí sí.
    const filtro = (await screen.findByTestId('filtro-subio')) as HTMLSelectElement;
    expect(filtro.options[0]?.textContent).toBe('Subió algo: en cualquier fecha');
    await userEvent.selectOptions(filtro, '10');
    await waitFor(() =>
      expect(
        llamadas.some(
          (l) => l.url.includes('estado=por_revisar') && l.url.includes('subioDias=10'),
        ),
      ).toBe(true),
    );
    expect(screen.getByTestId('subio-filtro')).toHaveTextContent(
      'Viendo solo a quien subió un documento en los últimos 10 días.',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Ver todos' }));
    expect(screen.queryByTestId('subio-filtro')).toBeNull();
    // Al volver a «Cuentas nuevas» no queda ningún filtro escondido.
    await userEvent.click(screen.getByRole('tab', { name: /^Cuentas nuevas/ }));
    expect(screen.queryByTestId('filtro-subio')).toBeNull();
  });

  it('C-KYC-UN-SOLO-LUGAR: una preferencia guardada con el nombre viejo abre su pestaña nueva', async () => {
    const llamadas = servidor((url) => {
      if (url.startsWith('/datos/admin/kyc?'))
        return { solicitudes: [fila()], siguiente: null, totales: { pueden_trabajar: 1 } };
      if (url.includes('/preferencias/'))
        return { valor: { estado: 'aprobado', tipo: 'conductores' }, guardada: true };
      return {};
    });
    render(<SuperKyc base={BASE} idioma="es" id={null} />);
    await screen.findByText('Persona Uno');
    await waitFor(() =>
      expect(llamadas.some((l) => l.url.includes('/datos/admin/kyc?estado=pueden_trabajar'))).toBe(
        true,
      ),
    );
    expect(llamadas.some((l) => /estado=(aprobado|pendiente|le_falta_algo)&/.test(l.url))).toBe(
      false,
    );
  });

  it('el buscador sugiere desde la primera letra y dice si lo buscado está en otra pestaña', async () => {
    const llamadas = servidor((url) => {
      if (url.startsWith('/datos/admin/kyc?'))
        return url.includes('q=')
          ? { solicitudes: [], siguiente: null, totales: { pueden_trabajar: 1 } }
          : { solicitudes: [fila()], siguiente: null, totales: { por_revisar: 1 } };
      return {};
    });
    render(<SuperKyc base={BASE} idioma="es" id={null} />);
    await screen.findByText('Persona Uno');
    await userEvent.type(screen.getByRole('searchbox'), 'm');
    await waitFor(() =>
      expect(llamadas.some((l) => /\/datos\/admin\/kyc\?.*q=m(&|$)/.test(l.url))).toBe(true),
    );
    expect(await screen.findByText('Hay 1 en Pueden trabajar.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Ver Pueden trabajar' }));
    await waitFor(() =>
      expect(llamadas.some((l) => /estado=pueden_trabajar.*q=m/.test(l.url))).toBe(true),
    );
  });

  // C-FILTROS-AL-ENTRAR (29 nov 2026): «cuentas» se recuerda; la ciudad arranca siempre en «Todas».
  it('los filtros de zona y cuentas se piden al servidor; cuentas se recuerda y la zona no', async () => {
    const llamadas = bandeja();
    const { unmount } = render(<SuperKyc base={BASE} idioma="es" id={null} />);
    await screen.findByText('Persona Uno');
    await elegirCiudad('Ciudad Norte');
    await userEvent.selectOptions(screen.getByTestId('filtro-cuentas'), 'prueba');
    await waitFor(() =>
      expect(
        llamadas.some(
          (l) => l.url.includes('cuentas=prueba') && l.url.includes('zona=US-ZZ-NORTE'),
        ),
      ).toBe(true),
    );
    unmount();
    // Lo guardado al salir (en el servidor y en el navegador) lleva «cuentas» pero nunca la ciudad.
    const guardado = llamadas.filter((l) => l.metodo === 'PUT' && l.url.includes('/preferencias/'));
    expect(guardado.length).toBeGreaterThan(0);
    for (const g of guardado) {
      expect(JSON.stringify(g.cuerpo)).toMatch(/prueba/);
      expect(JSON.stringify(g.cuerpo)).not.toMatch(/US-ZZ-NORTE/);
    }
    // («Mis ciudades» del selector es un atajo aparte, no el recuerdo del filtro: no cuenta.)
    const recuerdos = Object.entries({ ...localStorage }).filter(
      ([llave]) => !llave.startsWith('divoox.misCiudades.'),
    );
    expect(JSON.stringify(recuerdos)).not.toMatch(/US-ZZ-NORTE/);
    llamadas.length = 0;
    render(<SuperKyc base={BASE} idioma="es" id={null} />);
    await screen.findByText('Persona Uno');
    const primera = llamadas.find((l) => l.url.startsWith('/datos/admin/kyc?'))?.url ?? '';
    expect(primera).toMatch(/cuentas=prueba/);
    expect(primera).not.toMatch(/zona=/);
    expect(screen.getByTestId('selector-ciudad-ciudad')).toHaveTextContent('Todas las ciudades');
  });
});

/**
 * C-VERIFICACIONES-SIN-ENVIAR (22 nov 2026) — todos los países. Quien se registró y todavía no mandó
 * sus fotos tiene su pestaña con contador; su fila dice hace cuánto se registró y qué le falta, y
 * lleva a su ficha completa (no hay fotos que revisar).
 */
describe('C-REVISION-AUTOMATICA-A-LA-VISTA · el filtro', () => {
  it('pide lo que aprobó sola o lo que marcó, y explica qué se está viendo', async () => {
    const llamadas = bandeja();
    render(<SuperKyc base={BASE} idioma="es" id={null} />);
    const filtro = await screen.findByRole('combobox', { name: 'Revisión automática' });
    await userEvent.selectOptions(filtro, 'aprobo');
    await waitFor(() => expect(llamadas.some((l) => l.url.includes('revision=aprobo'))).toBe(true));
    expect(screen.getByText(/cada foto salió en verde y la cara coincide/)).toBeInTheDocument();
    await userEvent.selectOptions(filtro, 'dudas');
    await waitFor(() => expect(llamadas.some((l) => l.url.includes('revision=dudas'))).toBe(true));
  });
});

describe('C-VERIFICACION-UNICA · un pendiente por conductor', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.unstubAllGlobals());

  it('dice qué espera de cada uno; solo lo que está en verde se elige y se aprueba junto, con confirmación', async () => {
    const llamadas = bandeja(
      [
        fila({ id: 'a', nombre: 'Ana Verde', porDecidir: ['identidad'], enVerde: true }),
        fila({
          id: 'b',
          nombre: 'Beto Moto',
          estado: 'aprobado',
          porDecidir: ['vehiculo'],
          enVerde: false,
        }),
      ],
      { pendiente: 2 },
    );
    vi.stubGlobal('confirm', () => true);
    render(<SuperKyc base={BASE} idioma="es" id={null} />);
    const filas = await screen.findAllByTestId('kyc-fila');
    expect(within(filas[1]!).getByText('Por decidir: Vehículo y sus fotos')).toBeInTheDocument();
    // En «Pendientes», quien solo espera su moto dice cuánto lleva esperando, no «aprobada».
    expect(within(filas[1]!).getByTestId('kyc-espera')).toBeInTheDocument();
    // C-REGALO-ARRANQUE-LOTE: todo conductor se puede marcar (para el regalo), pero marcar a quien no
    // está en verde no cuenta para «Aprobar en verde».
    const boton = screen.getByTestId('aprobar-verdes');
    await userEvent.click(within(filas[1]!).getByRole('checkbox', { name: /Beto Moto/ }));
    expect(boton).toBeDisabled();
    await userEvent.click(within(filas[1]!).getByRole('checkbox', { name: /Beto Moto/ }));
    await userEvent.click(within(filas[0]!).getByRole('checkbox', { name: /Ana Verde/ }));
    expect(boton).toHaveTextContent('Aprobar 1 identidad en verde');
    await userEvent.click(boton);
    await waitFor(() =>
      expect(llamadas.filter((l) => l.metodo === 'PATCH').map((l) => [l.url, l.cuerpo])).toEqual([
        ['/datos/admin/kyc/a', { estado: 'aprobado', motivo: '' }],
      ]),
    );
    expect(await screen.findByText('Aprobaste 1 identidad.')).toBeInTheDocument();
  });

  it('C-REGALO-ARRANQUE-LOTE: marcar conductores y darles el regalo de arranque de una vez', async () => {
    const llamadas = servidor((url, init) => {
      if (url.startsWith('/datos/admin/kyc?'))
        return {
          solicitudes: [
            fila({ id: 'a', nombre: 'Ana Moto', enVerde: false }),
            fila({ id: 'b', nombre: 'Beto Moto', enVerde: false }),
            fila({ id: 'c', nombre: 'Carla Carro', enVerde: false }),
          ],
          siguiente: null,
          totales: { pendiente: 3 },
        };
      if (url === '/datos/admin/regalo-arranque/lote' && init?.method === 'POST')
        return {
          resultados: [
            { id: 'a', motivo: 'dado', monto: 500 },
            { id: 'b', motivo: 'ya_lo_tenia', monto: 0 },
          ],
          dados: 1,
        };
      if (url.includes('/preferencias/')) return { valor: {}, guardada: false };
      return {};
    });
    vi.stubGlobal('confirm', () => true);
    render(<SuperKyc base={BASE} idioma="es" id={null} />);
    const filas = await screen.findAllByTestId('kyc-fila');
    const boton = screen.getByTestId('regalo-lote');
    expect(boton).toBeDisabled();
    await userEvent.click(within(filas[0]!).getByRole('checkbox', { name: /Ana Moto/ }));
    await userEvent.click(within(filas[1]!).getByRole('checkbox', { name: /Beto Moto/ }));
    expect(boton).toHaveTextContent('Dar regalo de arranque a 2');
    await userEvent.click(boton);
    await waitFor(() =>
      expect(
        llamadas.filter((l) => l.url === '/datos/admin/regalo-arranque/lote').map((l) => l.cuerpo),
      ).toEqual([{ ids: ['a', 'b'] }]),
    );
    expect(
      await screen.findByText('Regalo dado a 1 conductor. 1 ya lo tenía.'),
    ).toBeInTheDocument();
  });

  it('«Más cerca de activarse» pide ese orden al servidor y se recuerda', async () => {
    const llamadas = bandeja();
    render(<SuperKyc base={BASE} idioma="es" id={null} />);
    await screen.findAllByTestId('kyc-fila');
    await userEvent.selectOptions(screen.getByTestId('orden-bandeja'), 'cerca');
    await waitFor(() =>
      expect(
        llamadas.some(
          (l) => l.url.startsWith('/datos/admin/kyc?') && l.url.includes('orden=cerca'),
        ),
      ).toBe(true),
    );
  });
});

describe('C-VERIFICACIONES-SIN-ENVIAR · la pestaña', () => {
  const sinEnviar = (x: Record<string, unknown> = {}) =>
    fila({
      estado: 'sin_enviar',
      enviado: '',
      miniatura: null,
      comprobaciones: [],
      cara: null,
      creado: haceHoras(30),
      correoConfirmado: false,
      fotosSubidas: 0,
      ...x,
    });

  it('la pestaña «Sin enviar» sale con su contador EXACTO (1.250, no «99+») y pide su estado', async () => {
    // C-CONTADOR-EXACTO (17 dic 2026, orden de Richard): antes con 100 decía «99+».
    const llamadas = bandeja([fila()], { pendiente: 1, sin_enviar: 1250 });
    render(<SuperKyc base={BASE} idioma="es" id={null} />);
    const pestana = await screen.findByRole('tab', { name: 'Sin enviar (1.250)' });
    await userEvent.click(pestana);
    await waitFor(() =>
      expect(llamadas.some((l) => l.url.includes('estado=sin_enviar'))).toBe(true),
    );
  });

  it('la fila dice hace cuánto se registró y qué le falta, y lleva a su ficha', async () => {
    servidor((url) => {
      if (url.startsWith('/datos/admin/kyc?'))
        return {
          solicitudes: [
            sinEnviar(),
            sinEnviar({
              id: 'otra-cuenta',
              nombre: 'Persona Dos',
              creado: haceHoras(2),
              correoConfirmado: true,
              fotosSubidas: 2,
            }),
          ],
          siguiente: null,
          totales: { sin_enviar: 2 },
        };
      if (url.includes('/preferencias/'))
        return { valor: { estado: 'sin_enviar' }, guardada: true };
      return {};
    });
    render(<SuperKyc base={BASE} idioma="es" id={null} />);
    const filas = await screen.findAllByTestId('kyc-fila');
    expect(filas).toHaveLength(2);
    const una = within(filas[0]!);
    expect(una.getByTestId('kyc-registro')).toHaveTextContent('Se registró hace 1 día');
    expect(una.getByText('No ha enviado sus fotos')).toBeInTheDocument();
    // C-CELULAR-VERIFICADO: la marca única junto al correo.
    expect(una.getByRole('img', { name: 'Correo sin verificar' })).toBeInTheDocument();
    expect(una.getByRole('link', { name: 'Persona Uno' })).toHaveAttribute(
      'href',
      `${BASE}/drivers/${ID}`,
    );
    expect(una.getByRole('link', { name: 'Ficha completa' })).toHaveAttribute(
      'href',
      `${BASE}/drivers/${ID}`,
    );
    // No hay fotos que revisar: no ofrece «Revisar».
    expect(una.queryByRole('link', { name: 'Revisar' })).toBeNull();
    const dos = within(filas[1]!);
    expect(dos.getByTestId('kyc-registro')).toHaveTextContent('Se registró hace 2 h');
    expect(dos.getByText('Subió 2 fotos y no las ha enviado')).toBeInTheDocument();
    expect(dos.queryByRole('img', { name: 'Correo sin verificar' })).toBeNull();
    expect(dos.getByRole('img', { name: 'Correo verificado' })).toBeInTheDocument();
  });

  it('C-LLEGA-SOLO-A-REVISION y C-MINIATURA-SIEMPRE: dice qué le falta, la cara subida se ve y sin foto salen las iniciales', async () => {
    servidor((url) => {
      if (url.startsWith('/datos/admin/kyc?'))
        return {
          solicitudes: [
            sinEnviar({ miniatura: 'selfie', falta: ['consentimiento'] }),
            sinEnviar({
              id: 'otra-cuenta',
              nombre: 'María José Pérez',
              miniatura: null,
              falta: ['doc_frente', 'cara'],
            }),
          ],
          siguiente: null,
          totales: { sin_enviar: 2 },
        };
      if (url.includes('/preferencias/'))
        return { valor: { estado: 'sin_enviar' }, guardada: true };
      return {};
    });
    render(<SuperKyc base={BASE} idioma="es" id={null} />);
    const filas = await screen.findAllByTestId('kyc-fila');
    const una = within(filas[0]!);
    expect(una.getByText('Falta aceptar el consentimiento')).toBeInTheDocument();
    expect(filas[0]!.querySelector('img')).toHaveAttribute(
      'src',
      `/datos/admin/kyc/${ID}/foto/selfie`,
    );
    const dos = within(filas[1]!);
    expect(dos.getByText('Falta el documento por delante')).toBeInTheDocument();
    expect(dos.getByText('Falta la foto de la cara')).toBeInTheDocument();
    expect(dos.getByTestId('kyc-iniciales')).toHaveTextContent('MP');
  });

  it('en inglés', async () => {
    bandeja([fila()], { pendiente: 1, sin_enviar: 3 });
    render(<SuperKyc base={BASE} idioma="en" id={null} />);
    expect(await screen.findByRole('tab', { name: 'Not submitted (3)' })).toBeInTheDocument();
  });
});

describe('C-VERIFICACIONES-BANDEJA · Configuración de verificaciones', () => {
  it('tiene su propia dirección, que no se confunde con la ficha de una persona', () => {
    const admin = { id: 'a1', nombre: 'Equipo', correo: 'e@ejemplo.com', rol: 'admin' } as never;
    const e = seccionAdmin('/verifications/settings', BASE, admin, 'es');
    expect(isValidElement(e)).toBe(true);
    expect((e as ReactElement).type).toBe(ConfiguracionVerificaciones);
  });

  it('las reglas, el reparto y el gasto de la comprobación están aquí, con su vuelta', async () => {
    servidor((url) => {
      if (url.includes('interruptores-repartidor'))
        return { edadPorEstado: true, papelesVehiculo: false };
      if (url.includes('despacho-catalogo'))
        return { zonas: [{ id: 'US-ZZ-NORTE', nombre: 'Ciudad Norte', activo: true }] };
      if (url.includes('verificacion-ia/tablero'))
        return {
          acierto: [],
          hoy: { microdolares: 120000, llamadas: 3, fallos: 0, topeMicrodolares: 5000000 },
        };
      return {};
    });
    render(<ConfiguracionVerificaciones base={BASE} idioma="es" />);
    expect(await screen.findByText('Reglas para repartidores')).toBeInTheDocument();
    expect(await screen.findByText('Reparto de Comida por habilitaciones')).toBeInTheDocument();
    expect(await screen.findByTestId('tablero-ia')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '← Verificaciones' })).toHaveAttribute(
      'href',
      `${BASE}/verifications`,
    );
  });
});

describe('C-VERIFICACIONES-BANDEJA · la ficha de una persona', () => {
  const detalle = (estado = 'pendiente') => ({
    persona: {
      nombre: 'Persona Uno',
      correo: 'persona.uno@ejemplo.com',
      telefono: '',
      fecha_nacimiento: '1990-01-01',
      rol: 'repartidor',
      idioma: 'es',
      restaurante: null,
      direccion: null,
      es_prueba: 0,
      codigo: 'US-ZZN-000012',
      zona_id: 'US-ZZ-NORTE',
      zona: 'Ciudad Norte',
    },
    kyc: {
      estado,
      docTipo: 'identificacion',
      tiene: { doc_frente: true, doc_reverso: true, selfie: true, local: false },
      localDistanciaM: null,
      lejos: false,
      enviado: haceHoras(2),
    },
    comprobaciones: [
      { pieza: 'doc_frente', tono: 'hecho', motivo: 'cuadra' },
      { pieza: 'doc_reverso', tono: 'pendiente', motivo: 'ilegible' },
    ],
    lecturas: [
      { paso: 'doc_frente', lectura: { nombre: 'OTRA PERSONA', numero: 'X-0000', pais: 'US' } },
    ],
    declarado: null,
  });

  function ficha() {
    return servidor((url, init) => {
      if (init?.method === 'PATCH') return { ok: true };
      if (url === `/datos/admin/kyc/${ID}`) return detalle();
      // C-VERIFICACION-UNICA: la barra de activación que va en la misma ficha.
      if (url.endsWith('/activacion'))
        return {
          pasos: [],
          listo: false,
          recibiendo: false,
          servicios: [],
          siguiente: null,
          hechos: 0,
          total: 0,
        };
      // C-KYC-SIMPLE: la ficha única (la luz y la lista de documentos) arriba.
      if (url.endsWith(`/conductores/${ID}/kyc`))
        return {
          pais: 'US',
          luz: {
            puede: false,
            recibiendo: false,
            servicios: [],
            faltan: [{ clave: 'identidad', quien: 'equipo' }],
            enEspera: false,
          },
          plazo: { estado: 'sin_plazo', venceEn: null },
          documentos: [],
        };
      return {};
    });
  }

  it('C-MERCHANT-PALABRAS: la ficha de un mercado dice «Mercado» arriba, nunca «Restaurante»', async () => {
    servidor((url) => {
      if (url === `/datos/admin/kyc/${ID}`) {
        const d = detalle();
        return {
          ...d,
          persona: { ...d.persona, rol: 'restaurante', tipo_comercio: 'mercado', codigo: null },
        };
      }
      return {};
    });
    render(<SuperKyc base={BASE} idioma="es" id={ID} />);
    const titulo = await screen.findByRole('heading', { level: 1, name: 'Persona Uno' });
    const cabecera = titulo.closest('header') ?? titulo.parentElement!.parentElement!;
    expect(cabecera.textContent).toMatch(/Ciudad Norte · Mercado/);
    expect(cabecera.textContent).not.toMatch(/Restaurante/);
  });

  it('C-FICHA-CABECERA: arriba, fija, la foto redonda, el código, el correo y el teléfono completos con copiar y la luz', async () => {
    servidor((url) => {
      if (url === `/datos/admin/kyc/${ID}`) {
        const d = detalle();
        return {
          ...d,
          persona: { ...d.persona, telefono: '+13055550111' },
          cara: { resultado: 'misma', tono: 'hecho' },
        };
      }
      if (url.endsWith(`/conductores/${ID}/kyc`))
        return {
          pais: 'US',
          luz: {
            puede: true,
            recibiendo: false,
            servicios: ['envios'],
            faltan: [],
            enEspera: false,
          },
          plazo: { estado: 'sin_plazo', venceEn: null },
          documentos: [
            {
              clave: 'cara',
              estado: 'aprobado',
              frena: false,
              quien: null,
              fotos: [{ url: `/datos/admin/kyc/${ID}/foto/selfie` }],
              accion: null,
            },
          ],
        };
      if (url.endsWith('/activacion'))
        return {
          pasos: [],
          listo: true,
          recibiendo: false,
          servicios: [],
          siguiente: null,
          hechos: 0,
          total: 0,
        };
      return {};
    });
    const escribir = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: escribir },
      configurable: true,
    });
    render(<SuperKyc base={BASE} idioma="es" id={ID} />);
    const cab = await screen.findByTestId('cabecera-ficha');
    // Sin abrir «Más detalles»: el correo y el teléfono, completos, en la cabecera.
    expect(within(cab).getByTestId('cabecera-correo')).toHaveTextContent('persona.uno@ejemplo.com');
    expect(within(cab).getByTestId('cabecera-telefono')).toHaveTextContent('+13055550111');
    expect(cab.textContent).toMatch(/US-ZZN-000012 · Ciudad Norte/);
    expect(
      within(cab).getByRole('img', { name: /Foto de la cara de Persona Uno/ }),
    ).toHaveAttribute('src', `/datos/admin/kyc/${ID}/foto/selfie?mini=1`);
    expect(await within(cab).findByTestId('cabecera-luz')).toHaveTextContent('Puede trabajar');
    await userEvent.click(within(cab).getByRole('button', { name: 'Copiar el correo' }));
    expect(escribir).toHaveBeenCalledWith('persona.uno@ejemplo.com');
    // Lo que hizo la comprobación con la cara, en su cuadro.
    expect(await screen.findByTestId('doc-cara-comparacion')).toHaveTextContent('misma persona');
    // «Hacer Gerente de Zona» ya no va antes de los documentos.
    const gestion = screen.getByTestId('kyc-gestion');
    expect(
      screen.getByTestId('kyc-simple').compareDocumentPosition(gestion) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('fotos grandes lado a lado, cada una con su comprobación, y se abren en grande', async () => {
    ficha();
    render(<SuperKyc base={BASE} idioma="es" id={ID} />);
    const fotos = await screen.findByTestId('kyc-fotos');
    // C-FOTO-RAPIDA: la foto se pide una vez y se reusa; llega en un momento.
    expect((await within(fotos).findAllByRole('img')).map((i) => i.getAttribute('alt'))).toEqual([
      'Documento (frente)',
      'Documento (reverso)',
      'Cara',
    ]);
    expect(screen.getByTestId('ficha-comprobacion-doc_reverso')).toHaveTextContent(
      'no se lee bien',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Ver Cara en grande' }));
    expect(screen.getByTestId('foto-grande')).toBeInTheDocument();
  });

  it('la tabla marca en ámbar lo que no coincide entre lo leído y lo escrito', async () => {
    ficha();
    render(<SuperKyc base={BASE} idioma="es" id={ID} />);
    const tabla = await screen.findByTestId('kyc-comparar');
    const nombre = within(tabla).getByRole('row', { name: /Nombre/ });
    expect(nombre).toHaveAttribute('data-estado', 'no_coincide');
    expect(nombre).toHaveClass('kyc-no-coincide');
    expect(within(nombre).getByText('OTRA PERSONA')).toBeInTheDocument();
    expect(within(tabla).getByRole('row', { name: /País del documento/ })).toHaveAttribute(
      'data-estado',
      'coincide',
    );
  });

  // C-FICHA-SE-REFRESCA-AL-DECIDIR (ensayo general, 24 nov 2026): se aprobó la identidad y la misma
  // ficha seguía diciendo «7 de 12 · falta identidad aprobada» y «Documento de identidad: En revisión»
  // hasta recargar. Al decidir, la barra y los papeles se vuelven a leer.
  it('al aprobar la identidad, la ficha única (luz y documentos) y los papeles se vuelven a leer', async () => {
    const llamadas = ficha();
    render(<SuperKyc base={BASE} idioma="es" id={ID} />);
    const boton = await screen.findByRole('button', { name: 'Aprobar' });
    // C-KYC-SIMPLE: la barra vieja ya no se dibuja aparte; la luz sale de la ficha única.
    await waitFor(() =>
      expect(llamadas.filter((l) => l.url.endsWith('/kyc')).length).toBeGreaterThan(0),
    );
    const barraAntes = llamadas.filter((l) => l.url.endsWith('/kyc')).length;
    const papelesAntes = llamadas.filter((l) => l.url.includes('/admin/verificacion/')).length;
    await userEvent.click(boton);
    await waitFor(() => expect(llamadas.some((l) => l.metodo === 'PATCH')).toBe(true));
    await waitFor(() =>
      expect(llamadas.filter((l) => l.url.endsWith('/kyc')).length).toBeGreaterThan(barraAntes),
    );
    await waitFor(() =>
      expect(llamadas.filter((l) => l.url.includes('/admin/verificacion/')).length).toBeGreaterThan(
        papelesAntes,
      ),
    );
  });

  it('rechazar exige motivo: sin motivo no sale nada; con un motivo frecuente sí', async () => {
    const llamadas = ficha();
    render(<SuperKyc base={BASE} idioma="es" id={ID} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Rechazar' }));
    await userEvent.click(screen.getByRole('button', { name: 'Rechazar con este motivo' }));
    expect(screen.getByRole('alert')).toHaveTextContent(/Escribe o elige el motivo/);
    expect(llamadas.some((l) => l.metodo === 'PATCH')).toBe(false);
    await userEvent.click(
      screen.getByRole('button', { name: 'El documento está vencido. Envía uno vigente.' }),
    );
    expect(screen.getByRole('textbox', { name: /Motivo del rechazo/ })).toHaveValue(
      'El documento está vencido. Envía uno vigente.',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Rechazar con este motivo' }));
    await waitFor(() =>
      expect(llamadas.find((l) => l.metodo === 'PATCH')?.cuerpo).toEqual({
        estado: 'rechazado',
        motivo: 'El documento está vencido. Envía uno vigente.',
      }),
    );
  });

  it('un solo botón principal: Aprobar; aprobar no manda motivo', async () => {
    const llamadas = ficha();
    render(<SuperKyc base={BASE} idioma="es" id={ID} />);
    const decision = await screen.findByTestId('kyc-decision');
    const principales = within(decision)
      .getAllByRole('button')
      .filter((b) => b.className.split(/\s+/).join(' ') === 'boton');
    expect(principales.map((b) => b.textContent)).toEqual(['Aprobar']);
    await userEvent.click(within(decision).getByRole('button', { name: 'Aprobar' }));
    await waitFor(() =>
      expect(llamadas.find((l) => l.metodo === 'PATCH')?.cuerpo).toEqual({
        estado: 'aprobado',
        motivo: '',
      }),
    );
  });

  it('C-CORREGIR-AL-ROBOT: lo que aprobó sola la revisión automática se puede quitar, con motivo', async () => {
    const llamadas = servidor((url, init) => {
      if (init?.method === 'POST') return { ok: true };
      if (url === `/datos/admin/kyc/${ID}`) {
        const d = detalle('aprobado');
        return { ...d, kyc: { ...d.kyc, porRobot: true } };
      }
      return {};
    });
    render(<SuperKyc base={BASE} idioma="es" id={ID} />);
    const caja = await screen.findByTestId('kyc-decision');
    expect(caja).toHaveTextContent(/La aprobó la revisión automática/);
    expect(within(caja).queryByRole('button', { name: 'Aprobar' })).toBeNull();
    await userEvent.click(within(caja).getByRole('button', { name: 'Quitar la aprobación' }));
    await userEvent.click(screen.getByRole('button', { name: 'Quitar con este motivo' }));
    expect(llamadas.some((l) => l.metodo === 'POST' && l.url.endsWith('/corregir'))).toBe(false);
    await userEvent.type(
      screen.getByRole('textbox', { name: /Motivo del rechazo/ }),
      'La cara no es la del documento.',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Quitar con este motivo' }));
    await waitFor(() =>
      expect(llamadas.find((l) => l.url === `/datos/admin/kyc/${ID}/corregir`)?.cuerpo).toEqual({
        motivo: 'La cara no es la del documento.',
      }),
    );
    expect(llamadas.some((l) => l.metodo === 'PATCH' && l.url.endsWith(`/kyc/${ID}`))).toBe(false);
  });

  it('el motivo a medio escribir no se pierde al volver', async () => {
    ficha();
    const { unmount } = render(<SuperKyc base={BASE} idioma="es" id={ID} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Rechazar' }));
    await userEvent.type(screen.getByRole('textbox', { name: /Motivo del rechazo/ }), 'Falta algo');
    await new Promise((r) => setTimeout(r, 700));
    unmount();
    render(<SuperKyc base={BASE} idioma="es" id={ID} />);
    expect(await screen.findByRole('textbox', { name: /Motivo del rechazo/ })).toHaveValue(
      'Falta algo',
    );
  });
});

describe('C-VERIFICACIONES-BANDEJA · lo leído frente a lo escrito (puro)', () => {
  it('el nombre coincide sin acentos, mayúsculas ni orden', () => {
    expect(nombresCoinciden('PEREZ, JOSE', 'José Pérez')).toBe(true);
    expect(nombresCoinciden('JOSE PEREZ GOMEZ', 'José Pérez')).toBe(true);
    expect(nombresCoinciden('ANA RUIZ', 'José Pérez')).toBe(false);
    expect(nombresCoinciden('', 'José')).toBe(false);
  });

  it('marca lo que no coincide, lo vencido y lo que no tiene con qué compararse', () => {
    const filas = compararDatos({
      lecturas: [
        { paso: 'doc_frente', lectura: { nombre: 'JOSE PEREZ', vence: '2020-01-01', pais: 've' } },
        { paso: 'licencia_frente', lectura: { numero: 'L-111', vence: '2031-05-05' } },
      ],
      nombre: 'José Pérez',
      pais: 'US',
      declarado: { licenciaNumero: 'l111', licenciaVence: '2030-01-01' },
      hoy: '2026-11-22',
    });
    const estado = new Map(filas.map((f) => [f.clave, f.estado]));
    expect(estado.get('nombre')).toBe('coincide');
    expect(estado.get('venceDocumento')).toBe('vencido');
    expect(estado.get('paisDocumento')).toBe('no_coincide');
    expect(estado.get('licenciaNumero')).toBe('coincide');
    expect(estado.get('licenciaVence')).toBe('no_coincide');
    expect(estado.has('seguroPoliza')).toBe(false);
  });
});
