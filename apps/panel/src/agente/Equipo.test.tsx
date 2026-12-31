import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MiEquipo, TarjetaEnVivo, type PersonaEquipo, type VistaEquipo } from './Equipo';

/**
 * C-PANEL-GERENTE (7 dic 2026, Richard: «cuántas personas están en vivo») en el panel del Gerente:
 * la franja «En vivo» del inicio y «Mi equipo» con su estado, lo que le falta y cómo hablarle.
 */
const persona = (p: Partial<PersonaEquipo>): PersonaEquipo => ({
  id: Math.random().toString(36).slice(2),
  nombre: 'Persona Ejemplo',
  telefono: '+584140000001',
  conectado: false,
  trabajando: false,
  puede: false,
  enEspera: false,
  faltan: [],
  vehiculo: null,
  carreras: 0,
  activo: false,
  ...p,
});
const VISTA: VistaEquipo = {
  esGerente: true,
  zona: {
    id: 'Z',
    nombre: 'Tu ciudad',
    pais: 'VE',
    tituloOpcional: false,
    recibeConductores: true,
  },
  equipo: {
    codigo: 'EJEMPLO01',
    contadores: {
      registrados: 3,
      listos: 2,
      conectados: 1,
      trabajando: 1,
      lesFalta: 1,
      activos: 2,
      carreras: 9,
    },
    personas: [
      persona({
        nombre: 'Ana Conectada',
        conectado: true,
        puede: true,
        vehiculo: { tipo: 'moto', placa: 'AA1B22C', marca: 'Motos', modelo: 'M1' },
      }),
      persona({ nombre: 'Beto Listo', puede: true, telefono: null }),
      persona({ nombre: 'Carla Pendiente', faltan: [{ clave: 'saldo', quien: 'conductor' }] }),
    ],
  },
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('C-PANEL-GERENTE · «En vivo» y «Mi equipo»', () => {
  it('el inicio muestra los conectados ahora y lleva a su equipo y a registrar', async () => {
    const ver = vi.fn();
    const registrar = vi.fn();
    render(<TarjetaEnVivo idioma="es" vista={VISTA} alVer={ver} alRegistrar={registrar} />);
    expect(screen.getByTestId('gerente-conectados').textContent).toBe('1');
    expect(screen.getByText('Conectados ahora')).toBeTruthy();
    await userEvent.click(screen.getByTestId('gerente-ver-equipo'));
    await userEvent.click(screen.getByTestId('gerente-ir-registrar'));
    expect(ver).toHaveBeenCalledOnce();
    expect(registrar).toHaveBeenCalledOnce();
  });

  it('quien no es Gerente no ve la franja, y sin ciudad abierta no hay botón de registrar', () => {
    const { container } = render(
      <TarjetaEnVivo
        idioma="es"
        vista={{ ...VISTA, esGerente: false }}
        alVer={vi.fn()}
        alRegistrar={vi.fn()}
      />,
    );
    expect(container.textContent).toBe('');
    cleanup();
    render(
      <TarjetaEnVivo
        idioma="es"
        vista={{ ...VISTA, zona: { ...VISTA.zona!, recibeConductores: false } }}
        alVer={vi.fn()}
        alRegistrar={vi.fn()}
      />,
    );
    expect(screen.queryByTestId('gerente-ir-registrar')).toBeNull();
  });

  it('C-PALANCA-KYC: sin el permiso de verificar no hay «Registrar conductor», y lo demás sigue', () => {
    render(
      <TarjetaEnVivo
        idioma="es"
        vista={{ ...VISTA, puedeKyc: false }}
        alVer={vi.fn()}
        alRegistrar={vi.fn()}
      />,
    );
    expect(screen.queryByTestId('gerente-ir-registrar')).toBeNull();
    expect(screen.getByTestId('gerente-ver-equipo')).toBeTruthy();
    expect(screen.getByTestId('gerente-conectados')).toBeTruthy();
    cleanup();
    // Con el permiso (o con un servidor de antes, que no manda el dato) el botón está.
    render(
      <TarjetaEnVivo
        idioma="es"
        vista={{ ...VISTA, puedeKyc: true }}
        alVer={vi.fn()}
        alRegistrar={vi.fn()}
      />,
    );
    expect(screen.getByTestId('gerente-ir-registrar')).toBeTruthy();
  });

  it('la lista pone primero a los conectados, filtra y permite llamar sin abrir WhatsApp personal', async () => {
    render(<MiEquipo idioma="es" vista={VISTA} fallo={false} />);
    const filas = screen.getAllByTestId('gerente-persona');
    expect(filas[0]?.textContent).toContain('Ana Conectada');
    expect(within(filas[0]!).getByText('Conectado ahora')).toBeTruthy();
    expect(within(filas[0]!).queryByRole('link', { name: /WhatsApp/ })).toBeNull();
    expect(within(filas[0]!).getByRole('link', { name: /Llamar/ })).toHaveAttribute(
      'href',
      'tel:+584140000001',
    );
    // Sin teléfono, no hay botones vacíos.
    const beto = filas.find((f) => f.textContent?.includes('Beto Listo'))!;
    expect(within(beto).queryByRole('link')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Les falta algo' }));
    const quedan = screen.getAllByTestId('gerente-persona');
    expect(quedan).toHaveLength(1);
    expect(quedan[0]?.textContent).toContain('Carla Pendiente');
    expect(quedan[0]?.textContent).toMatch(/Le falta:/);
    // C-GERENTE-POR-CIUDAD: ya no hay código; el equipo se arma por la ciudad.
    expect(screen.queryByTestId('gerente-codigo')).toBeNull();
    expect(screen.getByTestId('gerente-por-ciudad').textContent).toContain('ciudad');
    expect(screen.getByTestId('gerente-equipo').textContent).not.toContain('EJEMPLO01');
  });

  it('en inglés todo se dice en inglés', () => {
    render(<MiEquipo idioma="en" vista={VISTA} fallo={false} />);
    expect(screen.getAllByText('Online now').length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Missing something' })).toBeTruthy();
  });
});

describe('C-EN-VIVO-NO-SE-ESCONDE: si una lectura falla, «En vivo» se queda con lo último', () => {
  it('con la vista anterior y una lectura fallida: muestra el equipo y avisa que reintenta', () => {
    render(<MiEquipo idioma="es" vista={VISTA} fallo />);
    expect(screen.getByTestId('gerente-equipo')).toBeTruthy();
    expect(screen.getByTestId('gerente-reintentando').textContent).toContain('reintentamos');
    expect(screen.getByText('Ana Conectada')).toBeTruthy();
  });

  it('useEquipo: una lectura buena se guarda y la siguiente que falla no borra la vista', async () => {
    const { renderHook, waitFor, act } = await import('@testing-library/react');
    const { useEquipo, CLAVE_VISTA_EQUIPO } = await import('./Equipo');
    window.sessionStorage.clear();
    let falla = false;
    vi.stubGlobal('fetch', async () =>
      falla
        ? new Response(JSON.stringify({ error: 'La base está ocupada.' }), { status: 503 })
        : new Response(JSON.stringify(VISTA)),
    );
    const h = renderHook(() => useEquipo());
    await waitFor(() => expect(h.result.current.vista?.esGerente).toBe(true));
    expect(window.sessionStorage.getItem(`${CLAVE_VISTA_EQUIPO}:principal`)).toContain('EJEMPLO01');
    falla = true;
    await act(async () => {
      await h.result.current.recargar();
    });
    expect(h.result.current.fallo).toBe(true);
    expect(h.result.current.vista?.esGerente).toBe(true);
    h.unmount();
    // Al volver a entrar con la base caída, arranca con la última vista guardada (la pestaña no se esconde).
    const otra = renderHook(() => useEquipo());
    expect(otra.result.current.vista?.esGerente).toBe(true);
    await waitFor(() => expect(otra.result.current.fallo).toBe(true));
    expect(otra.result.current.vista?.esGerente).toBe(true);
    otra.unmount();
    window.sessionStorage.clear();
  });
});

it('sin WhatsApp personal no se marca contacto y el registro cambia de grupo sin revelar diagnósticos', async () => {
  const { TrabadasGerente } = await import('./Equipo');
  const user = userEvent.setup();
  const guardar = vi.fn();
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    if (init.method === 'POST') {
      guardar();
      return Response.json({ ok: true });
    }
    return Response.json({
      cuentas: [
        {
          conductorId: 'a',
          nombre: 'Conductor de prueba',
          estado: guardar.mock.calls.length ? 'contactado' : 'pendiente',
          incidentes: ['i'],
          avisos: 2,
          motivos: [{ motivo: 'ofertas_sin_respuesta' }],
          caso: { porque: 'interno' },
        },
      ],
    });
  });
  render(<TrabadasGerente idioma="es" personas={[persona({ id: 'a' })]} />);
  const boton = await screen.findByRole('button', { name: 'Ya lo contacté' });
  expect(screen.queryByRole('link', { name: 'WhatsApp' })).toBeNull();
  expect(guardar).not.toHaveBeenCalled();
  expect(screen.queryByText(/interno|no las ve/)).toBeNull();
  await user.click(boton);
  await screen.findByText(/Contacto registrado/);
  expect(guardar).toHaveBeenCalledOnce();
  expect(screen.queryByText('Conductor de prueba')).toBeNull();
  await user.click(screen.getByRole('button', { name: /Contactados/ }));
  expect(screen.getByText('Conductor de prueba')).toBeTruthy();
  expect(screen.queryByText('Ya lo contacté')).toBeNull();
});

it('la tarjeta y la tabla cuentan la zona completa, incluidos los camiones', () => {
  const vista = {
    ...VISTA,
    equipo: { ...VISTA.equipo!, flota: { camion: [205, 4, 1] as [number, number, number] } },
  };
  render(
    <>
      <TarjetaEnVivo vista={vista} idioma="es" alVer={vi.fn()} alRegistrar={vi.fn()} />
      <MiEquipo idioma="es" vista={vista} fallo={false} />
    </>,
  );
  expect(screen.getByTestId('gerente-conectados').textContent).toBe('4');
  expect(screen.getByText('Camiones').parentElement?.textContent).toContain('20541');
});

describe('C-EQUIPO-GRANDE-SE-BUSCA · el buscador mira a todo el equipo', () => {
  const grande: VistaEquipo = { ...VISTA, equipo: { ...VISTA.equipo!, parcial: true } };

  it('encuentra a quien no está en la lista cargada', async () => {
    const pedidos: string[] = [];
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      if (String(url).includes('/agent/team/search')) {
        pedidos.push(String(init.body));
        return Response.json({
          personas: [persona({ nombre: 'Jesús Márquez' })],
          hayMas: false,
        });
      }
      return Response.json({ cuentas: [], conductores: [], ciudades: [] });
    });
    render(<MiEquipo idioma="es" vista={grande} fallo={false} />);
    expect(screen.getByTestId('gerente-equipo-parcial')).toBeTruthy();
    await userEvent.type(screen.getByRole('searchbox'), 'marquez');
    expect(await screen.findByText('Jesús Márquez')).toBeTruthy();
    expect(screen.queryByText('Ana Conectada')).toBeNull();
    // Una sola búsqueda al terminar de escribir, no una por letra.
    expect(pedidos).toEqual([JSON.stringify({ texto: 'marquez' })]);
  });

  it('si la búsqueda falla lo dice y deja reintentar, nunca «nadie coincide»', async () => {
    vi.stubGlobal('fetch', async (url: string) =>
      String(url).includes('/agent/team/search')
        ? new Response(JSON.stringify({ error: 'x' }), { status: 503 })
        : Response.json({ cuentas: [], conductores: [], ciudades: [] }),
    );
    render(<MiEquipo idioma="es" vista={grande} fallo={false} />);
    await userEvent.type(screen.getByRole('searchbox'), 'marquez');
    expect(await screen.findByRole('button', { name: 'Volver a buscar' })).toBeTruthy();
    expect(screen.queryByText('Nadie coincide con ese filtro.')).toBeNull();
  });

  const responder = (r: () => Response) =>
    vi.stubGlobal('fetch', async (url: string) =>
      String(url).includes('/agent/team/search')
        ? r()
        : Response.json({ cuentas: [], conductores: [], ciudades: [] }),
    );

  it('si coinciden más de los que caben, pide algo más preciso y nunca dice «nadie coincide»', async () => {
    responder(() =>
      Response.json({ personas: [persona({ nombre: 'Luis Uno', puede: true })], hayMas: true }),
    );
    render(<MiEquipo idioma="es" vista={grande} fallo={false} />);
    await userEvent.type(screen.getByRole('searchbox'), 'luis');
    expect(await screen.findByText(/Escribe el apellido o la placa/)).toBeTruthy();
    // Con el filtro, el único que vino no aplica: hay más gente, así que no se dice «nadie».
    await userEvent.click(screen.getByRole('button', { name: 'Conectados' }));
    expect(screen.queryByText('Luis Uno')).toBeNull();
    expect(screen.getByText(/Escribe el apellido o la placa/)).toBeTruthy();
    expect(screen.queryByText('Nadie coincide con ese filtro.')).toBeNull();
  });

  it('con una o dos letras pide más letras, y con demasiadas búsquedas no culpa al internet', async () => {
    responder(() => new Response(JSON.stringify({ error: 'x' }), { status: 429 }));
    render(<MiEquipo idioma="es" vista={grande} fallo={false} />);
    await userEvent.type(screen.getByRole('searchbox'), 'zz');
    expect(screen.getByText(/al menos 3 letras/)).toBeTruthy();
    expect(screen.queryByText('Nadie coincide con ese filtro.')).toBeNull();
    await userEvent.type(screen.getByRole('searchbox'), 'z');
    expect(await screen.findByText(/Espera un minuto/)).toBeTruthy();
    expect(screen.queryByText(/internet/)).toBeNull();
  });

  it('los resultados se refrescan con la vista, sin borrarse mientras tanto', async () => {
    let conectado = false;
    responder(() =>
      Response.json({
        personas: [persona({ id: 'j', nombre: 'Jesús Márquez', puede: true, conectado })],
        hayMas: false,
      }),
    );
    const { rerender } = render(<MiEquipo idioma="es" vista={grande} fallo={false} />);
    await userEvent.type(screen.getByRole('searchbox'), 'marquez');
    const fila = await screen.findByTestId('gerente-persona');
    expect(within(fila).queryByText('Conectado ahora')).toBeNull();
    conectado = true;
    rerender(<MiEquipo idioma="es" vista={{ ...grande }} fallo={false} />);
    expect(screen.getByText('Jesús Márquez')).toBeTruthy();
    expect(
      await within(screen.getByTestId('gerente-persona')).findByText('Conectado ahora'),
    ).toBeTruthy();
  });

  it('los números que salen solo de la lista lo dicen; con el equipo completo no hay aviso', () => {
    render(<MiEquipo idioma="es" vista={grande} fallo={false} />);
    expect(screen.getByTestId('gerente-solo-vistos').textContent).toContain('3 personas');
    cleanup();
    render(<TarjetaEnVivo idioma="es" vista={grande} alVer={vi.fn()} alRegistrar={vi.fn()} />);
    expect(screen.getByText('Pueden trabajar, de 3 revisados')).toBeTruthy();
    cleanup();
    render(<MiEquipo idioma="es" vista={VISTA} fallo={false} />);
    expect(screen.queryByTestId('gerente-solo-vistos')).toBeNull();
  });
});
