import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

/**
 * C-AVISOS-ZONA-LOCALES en el panel del Gerente: la tarea de la zona sale arriba con su casilla de
 * consentimiento; sin marcarla no se manda nada; el Gerente de Zona ve el reporte con quién lo tiene.
 */
const envios: { metodo: string; ruta: string; cuerpo: unknown }[] = [];
let respuesta: Record<string, unknown> = {};
vi.mock('./zonaPanel', () => ({
  pedir: vi.fn(async (metodo: string, ruta: string, cuerpo?: unknown) => {
    envios.push({ metodo, ruta, cuerpo });
    if (metodo === 'POST')
      return {
        ...respuesta,
        tareas: [],
        contactoPanico: { nombre: 'Ana E.', esMio: true },
      };
    return respuesta;
  }),
}));

const { TareasZona, TEXTOS_TAREAS_ZONA } = await import('./TareasZona');
const ZONA = { id: 'VE-EJ', nombre: 'Ciudad Ejemplo' };

afterEach(() => {
  cleanup();
  envios.length = 0;
});

describe('C-AVISOS-ZONA-LOCALES · panel del Gerente', () => {
  it('el Gerente de Operaciones ve la tarea, debe marcar la casilla y queda como contacto', async () => {
    respuesta = {
      zona: ZONA,
      plazoHoras: 24,
      tareas: [{ tipo: 'panico_copiado', horas: 3 }],
      reporte: null,
      contactoPanico: null,
      miNumeroFinal: '0011',
    };
    render(<TareasZona idioma="es" />);
    expect(
      await screen.findByText(/El contacto de pánico de Ciudad Ejemplo es el de otra ciudad/),
    ).toBeTruthy();
    expect(screen.getByText(/termina en 0011/)).toBeTruthy();
    await userEvent.click(screen.getByTestId('tarea-zona-ser-yo'));
    expect(screen.getByRole('alert').textContent).toBe('Marca la casilla para aceptar.');
    expect(envios.filter((e) => e.metodo === 'POST')).toEqual([]);
    await userEvent.click(screen.getByTestId('tarea-zona-acepto'));
    await userEvent.click(screen.getByTestId('tarea-zona-ser-yo'));
    expect(envios.at(-1)).toEqual({
      metodo: 'POST',
      ruta: '/datos/agent/zone-tasks/panic-contact',
      cuerpo: { acepto: true },
    });
    expect(await screen.findByTestId('contacto-zona-mio')).toBeTruthy();
  });

  it('el Gerente de Zona ve el reporte: qué falta y quién lo tiene', async () => {
    respuesta = {
      zona: ZONA,
      plazoHoras: 24,
      tareas: [],
      reporte: [{ tipo: 'panico_copiado', horas: 2, aCargo: ['Ana E.', 'Luis G.'] }],
      contactoPanico: null,
      miNumeroFinal: '0022',
    };
    render(<TareasZona idioma="en" />);
    const r = await screen.findByTestId('reporte-zona');
    expect(r.textContent).toContain('Panic contact is from another city');
    expect(r.textContent).toContain('Assigned to: Ana E., Luis G.');
    expect(r.textContent).not.toContain('..');
  });

  it('C-SIN-AVISO-PANICO-SIN-RESPONSABLE: «falta el contacto de pánico» no se muestra nunca', async () => {
    respuesta = {
      zona: ZONA,
      plazoHoras: 24,
      tareas: [{ tipo: 'panico_sin_responsable', horas: 30 }],
      reporte: [{ tipo: 'panico_sin_responsable', horas: 30, aCargo: ['Ana E.'] }],
      contactoPanico: null,
      miNumeroFinal: '0011',
    };
    const { container } = render(<TareasZona idioma="es" />);
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByTestId('tareas-zona')).toBeNull();
    expect(container.textContent).not.toMatch(/contacto de pánico/i);
    expect(Object.keys(TEXTOS_TAREAS_ZONA.es.que)).not.toContain('panico_sin_responsable');
    expect(Object.keys(TEXTOS_TAREAS_ZONA.en.corto)).not.toContain('panico_sin_responsable');
  });

  it('verificaciones: cada conductor con lo que le falta y su botón «Completar», que abre su verificación', async () => {
    respuesta = {
      zona: ZONA,
      plazoHoras: 24,
      tareas: [
        {
          tipo: 'verificacion_por_completar',
          horas: 5,
          plazoHoras: 48,
          cuantos: 3,
          conductores: [
            { id: 'c1', nombre: 'Luis Pérez', que: 'identidad', horas: 5 },
            { id: 'c2', nombre: 'María Rojas', que: 'foto_pedida', horas: 0 },
          ],
        },
      ],
      reporte: [],
      contactoPanico: null,
      miNumeroFinal: '0011',
    };
    const abiertos: string[] = [];
    render(<TareasZona idioma="es" alVerificar={(id) => abiertos.push(id)} />);
    const filas = await screen.findAllByTestId('tarea-zona-conductor');
    expect(filas.map((f) => f.textContent)).toEqual([
      expect.stringContaining('Falta su documento o su caraEspera desde hace 5 horas'),
      expect.stringContaining(
        'El equipo pidió una foto de nuevoEspera desde hace menos de una hora',
      ),
    ]);
    expect(screen.getByText(/Si en 48 horas nadie la resuelve/)).toBeTruthy();
    expect(screen.getByText('Y 1 más en «En vivo».')).toBeTruthy();
    await userEvent.click(screen.getAllByTestId('tarea-zona-completar')[1]!);
    expect(abiertos).toEqual(['c2']);
  });

  it('grupo de WhatsApp: el Gerente pega el enlace ahí mismo', async () => {
    respuesta = {
      zona: ZONA,
      plazoHoras: 24,
      tareas: [{ tipo: 'grupo_sin_cargar', horas: 1, plazoHoras: 72 }],
      reporte: [],
      contactoPanico: null,
      miNumeroFinal: '',
    };
    render(<TareasZona idioma="en" />);
    const boton = await screen.findByTestId('tarea-zona-guardar-grupo');
    expect((boton as HTMLButtonElement).disabled).toBe(true);
    await userEvent.type(
      screen.getByTestId('tarea-zona-grupo'),
      'https://chat.whatsapp.com/EJEMPLO0000000000000001',
    );
    await userEvent.click(boton);
    expect(envios.at(-1)).toEqual({
      metodo: 'POST',
      ruta: '/datos/agent/zone-tasks/group',
      cuerpo: { url: 'https://chat.whatsapp.com/EJEMPLO0000000000000001', publico: 'conductores' },
    });
  });

  it('C-GRUPOS-POR-PUBLICO: «Carga el grupo de clientes» y «de comercios», cada uno a su público', async () => {
    respuesta = {
      zona: ZONA,
      plazoHoras: 24,
      tareas: [
        { tipo: 'grupo_clientes_sin_cargar', horas: 1, plazoHoras: 72 },
        { tipo: 'grupo_comercios_sin_cargar', horas: 1, plazoHoras: 72 },
      ],
      reporte: [],
      contactoPanico: null,
      miNumeroFinal: '',
    };
    render(<TareasZona idioma="es" />);
    expect(await screen.findByText(/Carga el grupo de clientes de/)).toBeTruthy();
    expect(screen.getByText(/Carga el grupo de comercios de/)).toBeTruthy();
    await userEvent.type(
      screen.getByTestId('tarea-zona-grupo-comercios'),
      'https://chat.whatsapp.com/EJEMPLOCOMERCIOS000000',
    );
    await userEvent.click(screen.getByTestId('tarea-zona-guardar-grupo-comercios'));
    expect(envios.at(-1)).toEqual({
      metodo: 'POST',
      ruta: '/datos/agent/zone-tasks/group',
      cuerpo: { url: 'https://chat.whatsapp.com/EJEMPLOCOMERCIOS000000', publico: 'comercios' },
    });
  });

  it('el reporte de verificaciones dice cuántos y, si nadie de la zona puede, que lo tiene Divoox', async () => {
    respuesta = {
      zona: ZONA,
      plazoHoras: 24,
      tareas: [],
      reporte: [
        { tipo: 'verificacion_por_completar', horas: 3, plazoHoras: 48, aCargo: [], cuantos: 2 },
      ],
      contactoPanico: null,
      miNumeroFinal: '',
    };
    render(<TareasZona idioma="es" />);
    const r = await screen.findByTestId('reporte-zona');
    expect(r.textContent).toContain('2 conductores nuevos sin completar su verificación');
    expect(r.textContent).toContain('Lo tiene: el equipo de Divoox');
  });

  it('C-PENDIENTE-UNA-FUENTE: comercios por aprobar, cada uno con lo que le falta, cuánto espera y «Llamar»', async () => {
    respuesta = {
      zona: ZONA,
      plazoHoras: 24,
      tareas: [
        {
          tipo: 'comercio_por_aprobar',
          horas: 5,
          plazoHoras: 24,
          cuantos: 2,
          comercios: [
            {
              id: 'r1',
              nombre: 'Pizzería Ejemplo',
              telefono: '+584145550123',
              faltan: ['foto', 'horario'],
              horas: 5,
            },
            { id: 'r2', nombre: 'Café Ejemplo', telefono: '', faltan: [], horas: 0 },
          ],
        },
      ],
      reporte: [],
      contactoPanico: null,
      miNumeroFinal: '',
    };
    render(<TareasZona idioma="es" />);
    expect(
      await screen.findByText(/Negocios nuevos de tu zona esperando su aprobación/),
    ).toBeTruthy();
    const filas = screen.getAllByTestId('tarea-zona-comercio');
    expect(filas[0]?.textContent).toContain('Le falta la foto de portada y el horario');
    expect(filas[0]?.textContent).toContain('Espera desde hace 5 horas');
    expect(filas[1]?.textContent).toContain(
      'Tiene todo: espera que el equipo de Divoox lo apruebe',
    );
    // Solo se llama al que tiene teléfono.
    expect(screen.getAllByTestId('tarea-zona-llamar').map((x) => x.getAttribute('href'))).toEqual([
      'tel:+584145550123',
    ]);
  });

  it('en inglés, la tarea de comercios dice lo que falta en inglés', async () => {
    respuesta = {
      zona: { id: 'US-EJ', nombre: 'Sample City' },
      plazoHoras: 24,
      tareas: [
        {
          tipo: 'comercio_por_aprobar',
          horas: 2,
          plazoHoras: 24,
          cuantos: 1,
          comercios: [
            {
              id: 'r1',
              nombre: 'Sample Pizza',
              telefono: '+12485550123',
              faltan: ['foto'],
              horas: 2,
            },
          ],
        },
      ],
      reporte: [],
      contactoPanico: null,
      miNumeroFinal: '',
    };
    render(<TareasZona idioma="en" />);
    expect(
      await screen.findByText(/New businesses in your zone waiting for approval/),
    ).toBeTruthy();
    expect(screen.getByTestId('tarea-zona-comercio').textContent).toContain(
      'Missing the cover photo',
    );
    expect(screen.getByTestId('tarea-zona-llamar').textContent).toBe('Call');
  });

  it('sin nada pendiente no sale nada', async () => {
    respuesta = {
      zona: ZONA,
      plazoHoras: 24,
      tareas: [],
      reporte: [],
      contactoPanico: null,
      miNumeroFinal: '',
    };
    const { container } = render(<TareasZona idioma="es" />);
    await new Promise((r) => setTimeout(r, 0));
    expect(container.textContent).toBe('');
  });
});

it('prepara el mensaje y guarda el seguimiento solo al confirmar', async () => {
  respuesta = {
    zona: ZONA,
    tareas: [
      {
        tipo: 'verificacion_por_completar',
        horas: 60,
        conductores: [
          { id: 'c1', nombre: 'Conductor', que: 'vehiculo', horas: 60, telefono: '+12025550100' },
        ],
      },
    ],
  };
  render(<TareasZona idioma="es" />);
  const item = await screen.findByTestId('tarea-zona-conductor');
  expect(item.closest('details')?.open).toBe(false);
  await userEvent.click(item.closest('details')!.querySelector('summary')!);
  expect(decodeURIComponent(screen.getByText('WhatsApp').closest('a')!.href)).toContain(
    'Agrega tu vehículo',
  );
  expect(screen.getByText('Llamar').closest('a')?.href).toBe('tel:+12025550100');
  await userEvent.selectOptions(screen.getByLabelText('Motivo'), 'contactado');
  await userEvent.selectOptions(screen.getByLabelText('Seguimiento'), '3');
  await userEvent.click(screen.getByText('Guardar gestión'));
  expect(envios.at(-1)).toEqual({
    metodo: 'POST',
    ruta: '/datos/agent/zone-tasks/follow-up',
    cuerpo: { id: 'c1', dias: 3, motivo: 'contactado' },
  });
});
