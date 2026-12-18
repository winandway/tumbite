import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AdminRestaurantes } from './AdminRestaurantes';
import { MiRestaurante } from './MiRestaurante';

const base = {
  id: 'r1',
  nombre: 'Sabor',
  descripcionEs: '',
  descripcionEn: '',
  categoria: 'Cubana',
  telefono: '',
  direccion: '100 Calle',
  lat: null,
  lng: null,
  imagen: null,
  plan: 'inicial',
  estado: 'pendiente',
  abierto: false,
  tiempoPrepMin: 20,
  regalosPb: 300,
};
const usuario = {
  id: 'u1',
  nombre: 'Rosa',
  correo: 'rosa@ejemplo.com',
  rol: 'restaurante' as const,
  idioma: 'es' as const,
};

function servidor(manejar: (url: string, init?: RequestInit) => unknown) {
  const llamadas: { url: string; metodo: string; cuerpo: unknown }[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    llamadas.push({
      url,
      metodo: init?.method ?? 'GET',
      cuerpo: init?.body ? JSON.parse(String(init.body)) : undefined,
    });
    const r = manejar(url, init);
    return r instanceof Response ? r : new Response(JSON.stringify(r), { status: 200 });
  });
  return llamadas;
}

describe('administración de restaurantes', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.unstubAllGlobals());

  it('el admin aprueba un restaurante y ve su comisión automática (C-COMISION-10-13)', async () => {
    const comision = { pb: 1000, etapa: 'arranque', cambiaEn: '2027-03-07T00:00:00.000Z' };
    servidor((url, init) => {
      if (init?.method === 'PATCH')
        return { restaurante: { ...base, ...JSON.parse(String(init.body)) } };
      return {
        restaurantes: [{ ...base, duenoCorreo: 'rosa@ejemplo.com', duenoNombre: 'Rosa', comision }],
      };
    });
    render(<AdminRestaurantes idioma="es" />);
    await userEvent.click(await screen.findByRole('button', { name: 'Aprobar a Sabor' }));
    expect(await screen.findByText(/Aprobado/)).toBeInTheDocument();
    // Ya no hay planes que elegir: la comisión la pone el sistema y solo se muestra.
    expect(screen.queryByRole('combobox', { name: 'Plan' })).toBeNull();
    expect(screen.getByText(/10 % hasta el 7 mar 2027, luego 13 %/)).toBeInTheDocument();
  });

  it('C-COMERCIO-PARECE-REPETIDO: avisa «Parece repetido» con el otro negocio y pide confirmar antes de aprobar', async () => {
    const llamadas = servidor((url, init) => {
      if (init?.method === 'PATCH')
        return { restaurante: { ...base, ...JSON.parse(String(init.body)) } };
      return {
        restaurantes: [
          {
            ...base,
            duenoCorreo: 'rosa@ejemplo.com',
            duenoNombre: 'Rosa',
            repetido: [
              { id: 'r9', nombre: 'Sabor Centro', motivo: 'celular' },
              { id: 'r8', nombre: 'SABOR', motivo: 'nombre' },
            ],
          },
        ],
      };
    });
    const confirmar = vi.fn(() => false);
    vi.stubGlobal('confirm', confirmar);
    render(<AdminRestaurantes idioma="es" />);
    const aviso = await screen.findByTestId('comercio-repetido-r1');
    expect(aviso).toHaveTextContent(
      'Parece repetido: Sabor Centro (mismo celular) · SABOR (mismo nombre en la ciudad). Revísalo antes de aprobar.',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Aprobar a Sabor' }));
    expect(confirmar).toHaveBeenCalledWith(
      'Este comercio parece repetido (Sabor Centro: mismo celular; SABOR: mismo nombre en la ciudad). ¿Aprobarlo igual?',
    );
    // Dijo que no: no se aprobó.
    expect(llamadas.some((l) => l.metodo === 'PATCH')).toBe(false);
    confirmar.mockReturnValue(true);
    await userEvent.click(screen.getByRole('button', { name: 'Aprobar a Sabor' }));
    expect(await screen.findByText(/Aprobado/)).toBeInTheDocument();
    expect(llamadas.filter((l) => l.metodo === 'PATCH')).toHaveLength(1);
  });

  it('C-COMERCIO-PARECE-REPETIDO: sin parecidos no hay aviso ni pregunta', async () => {
    servidor((url, init) => {
      if (init?.method === 'PATCH')
        return { restaurante: { ...base, ...JSON.parse(String(init.body)) } };
      return {
        restaurantes: [
          { ...base, duenoCorreo: 'rosa@ejemplo.com', duenoNombre: 'Rosa', repetido: [] },
        ],
      };
    });
    const confirmar = vi.fn(() => false);
    vi.stubGlobal('confirm', confirmar);
    render(<AdminRestaurantes idioma="en" />);
    await userEvent.click(await screen.findByRole('button', { name: 'Approve Sabor' }));
    expect(confirmar).not.toHaveBeenCalled();
    expect(screen.queryByTestId('comercio-repetido-r1')).toBeNull();
  });

  it('C-COMISION-ZONA-FIJA: en una zona de comisión fija dice «15 % fijo de la zona», sin 13 % ni fechas', async () => {
    const comision = { pb: 1500, etapa: 'fija', cambiaEn: null };
    servidor(() => ({
      restaurantes: [{ ...base, duenoCorreo: 'rosa@ejemplo.com', duenoNombre: 'Rosa', comision }],
    }));
    render(<AdminRestaurantes idioma="es" />);
    expect(await screen.findByText(/15 % fijo de la zona/)).toBeInTheDocument();
    expect(screen.queryByText(/13 %|publicidad/)).toBeNull();
  });

  it('C-COMERCIOS-REVISOR: dice qué le pidió el revisor y por qué uno necesita a una persona', async () => {
    servidor(() => ({
      restaurantes: [
        {
          ...base,
          id: 'r1',
          duenoCorreo: 'rosa@ejemplo.com',
          duenoNombre: 'Rosa',
          revision: {
            resultado: 'persona',
            faltan: [],
            dudas: ['telefono_repetido'],
            avisadoEn: null,
            canal: '',
            paraPersona: true,
          },
        },
        {
          ...base,
          id: 'r2',
          nombre: 'Otro',
          duenoCorreo: 'ana@ejemplo.com',
          duenoNombre: 'Ana',
          revision: {
            resultado: 'falta',
            faltan: ['foto', 'horario'],
            dudas: [],
            avisadoEn: '2026-12-02 10:00:00',
            canal: 'whatsapp+correo',
            paraPersona: false,
          },
        },
      ],
    }));
    render(<AdminRestaurantes idioma="es" />);
    expect(await screen.findByTestId('comercio-para-persona')).toHaveTextContent(
      'Necesita que lo revises: el teléfono ya es de otro comercio',
    );
    expect(screen.getByTestId('comercio-pedido')).toHaveTextContent(
      'El revisor le pidió la foto de portada y el horario · por WhatsApp y correo',
    );
    // Solo uno necesita a una persona: el otro espera al comercio.
    expect(screen.getAllByTestId('comercio-para-persona')).toHaveLength(1);
  });

  it('C-PENDIENTE-UNA-FUENTE: abre en «Por aprobar» con cuánto espera cada uno; «Todos» muestra el resto', async () => {
    const hace = (h: number) =>
      new Date(Date.now() - h * 3_600_000).toISOString().slice(0, 19).replace('T', ' ');
    servidor(() => ({
      restaurantes: [
        {
          ...base,
          id: 'r1',
          nombre: 'Moto Ejemplo',
          duenoCorreo: 'a@ejemplo.com',
          duenoNombre: 'Ana',
          creadoEn: hace(6),
        },
        {
          ...base,
          id: 'r2',
          nombre: 'Pizzería Ejemplo',
          duenoCorreo: 'b@ejemplo.com',
          duenoNombre: 'Beto',
          creadoEn: hace(72),
        },
        {
          ...base,
          id: 'r3',
          nombre: 'Aprobado Ejemplo',
          estado: 'aprobado',
          duenoCorreo: 'c@ejemplo.com',
          duenoNombre: 'Caro',
          creadoEn: hace(500),
        },
      ],
    }));
    render(<AdminRestaurantes idioma="es" />);
    expect(await screen.findByTestId('comercios-aprobar')).toHaveTextContent('Por aprobar (2)');
    expect(screen.getByTestId('comercios-aprobar')).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByText('Aprobado Ejemplo')).toBeNull();
    expect(screen.getAllByTestId('comercio-espera').map((x) => x.textContent)).toEqual([
      'Espera desde hace 6 horas',
      'Espera desde hace 3 días',
    ]);
    await userEvent.click(screen.getByTestId('comercios-todos'));
    expect(screen.getByTestId('comercios-todos')).toHaveTextContent('Todos (3)');
    expect(screen.getByText('Aprobado Ejemplo')).toBeInTheDocument();
  });

  it('sin nada por aprobar abre en «Todos»; en inglés, «To approve (0)»', async () => {
    servidor(() => ({
      restaurantes: [
        { ...base, estado: 'aprobado', duenoCorreo: 'c@ejemplo.com', duenoNombre: 'Caro' },
      ],
    }));
    render(<AdminRestaurantes idioma="en" />);
    expect(await screen.findByTestId('comercios-todos')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByTestId('comercios-aprobar')).toHaveTextContent('To approve (0)');
  });

  it('muestra el error del servidor si algo falla', async () => {
    servidor(
      () =>
        new Response(JSON.stringify({ error: 'Tu cuenta no tiene permiso para esto.' }), {
          status: 403,
        }),
    );
    render(<AdminRestaurantes idioma="es" />);
    expect(await screen.findByText('Tu cuenta no tiene permiso para esto.')).toBeInTheDocument();
  });
});

describe('mi restaurante', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.unstubAllGlobals());

  it('carga los datos, guarda y muestra el estado de revisión', async () => {
    const llamadas = servidor((_url, init) =>
      init?.method === 'PUT'
        ? { restaurante: { ...base, ...JSON.parse(String(init.body)) } }
        : { restaurante: base },
    );
    render(<MiRestaurante usuario={usuario} idioma="es" />);
    const nombre = await screen.findByLabelText('Nombre del restaurante');
    expect(nombre).toHaveValue('Sabor');
    expect(screen.getByText(/En revisión/)).toBeInTheDocument();
    await userEvent.clear(nombre);
    await userEvent.type(nombre, 'Sabor Nuevo');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Guardado');
    expect(llamadas.find((l) => l.metodo === 'PUT')?.cuerpo).toMatchObject({
      nombre: 'Sabor Nuevo',
    });
  });

  it('un restaurante aprobado puede abrir y cerrar', async () => {
    servidor((url, init) =>
      url.endsWith('/abierto')
        ? { abierto: JSON.parse(String(init?.body)).abierto }
        : { restaurante: { ...base, estado: 'aprobado' } },
    );
    render(<MiRestaurante usuario={usuario} idioma="es" />);
    await userEvent.click(await screen.findByRole('button', { name: 'Abrir y recibir pedidos' }));
    expect(await screen.findByRole('button', { name: /Recibiendo pedidos/ })).toBeInTheDocument();
  });

  it('abierto pero fuera de horario NO dice «Recibiendo pedidos» (F13)', async () => {
    servidor((url, init) =>
      url.endsWith('/abierto')
        ? { abierto: JSON.parse(String(init?.body)).abierto, abiertoAhora: false }
        : { restaurante: { ...base, estado: 'aprobado' } },
    );
    render(<MiRestaurante usuario={usuario} idioma="es" />);
    await userEvent.click(await screen.findByRole('button', { name: 'Abrir y recibir pedidos' }));
    expect(await screen.findByRole('button', { name: /fuera de horario/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Recibiendo pedidos/ })).toBeNull();
  });

  it('si el servidor rechaza un campo, se marca ese campo', async () => {
    servidor((_url, init) =>
      init?.method === 'PUT'
        ? new Response(
            JSON.stringify({ error: 'Escribe la dirección del restaurante.', campo: 'direccion' }),
            { status: 400 },
          )
        : { restaurante: null },
    );
    render(<MiRestaurante usuario={usuario} idioma="es" />);
    // C-MERCHANT-TIPO: el alta pide el tipo de negocio primero.
    await userEvent.click(await screen.findByRole('radio', { name: 'Restaurante' }));
    await userEvent.type(await screen.findByLabelText('Nombre del restaurante'), 'Nuevo');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByText('Escribe la dirección del restaurante.')).toBeInTheDocument();
  });
});
