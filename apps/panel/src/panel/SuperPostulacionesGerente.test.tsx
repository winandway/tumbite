import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SuperPostulacionesGerente } from './SuperPostulacionesGerente';

/**
 * C-CANDIDATO-CAPITAL v2 y C-CANDIDATO-ESCRIBIRLE (16 dic 2026) — todos los países. En «Candidatos a
 * Gerente de Zona» cada candidato muestra su marca de prioridad y su estimado; la ficha trae el
 * estimado arriba con la nota para la entrevista y «Cuenta con el monto»; antes de pasar a
 * «Entrevista» o «Descartado» se confirma; y «Escribirle» manda por el WhatsApp oficial o el correo de
 * Divoox, con plantillas editables y el WhatsApp personal escondido en «Más».
 */
const PLAN =
  'Arranco con los grupos de conductores que ya conozco y con diez comercios de mi zona. El primer mes hago publicidad en redes y en la calle, con uniformes para el equipo, y un evento de lanzamiento.';
const BASE = {
  id: 'p1',
  nombre: 'Andrea Rojas',
  documento: 'V-12345678',
  celular: '+584120000000',
  correo: 'an***@negocio.co',
  pais: 'Venezuela',
  zona: 'Maracaibo',
  tieneLocal: true,
  localDireccion: '',
  dedicacion: 'Dueño de negocio con empleados',
  experiencia: 'Dueño de negocio con empleados · 11 a 50 a cargo · Más de 3 años',
  horas: '5-6',
  horarioLlamada: 'tarde',
  comoConsigue: PLAN,
  conoceLineas: true,
  lineasDetalle: '',
  redes: '@repuestos.andrea',
  porque: PLAN,
  idioma: 'es',
  estado: 'nueva',
  esPrueba: false,
  nota: '',
  creadoEn: '2026-12-16 10:00:00',
  origen: 'web',
  estimado: '25000',
  cuentaMonto: '',
  prioridad: 72,
  nivelPrioridad: 'alta',
  perfil: {
    cargo: 'dueno_empleados',
    aCargo: '11_50',
    anios: 'mas_3',
    estimado: '25000',
    publicidad: 'ambas',
    publicidadMes: '300_1000',
    conductores: '20_100',
    comercios: '10_30',
    lineas: 'conozco',
    empresa: 'si',
    local: 'si',
    instagram: '@repuestos.andrea',
    lanzar: 'este_mes',
    plan: PLAN,
    aceptaCapital: true,
  },
  correos: [
    { tipo: 'recibida', para: 'x', resultado: 'enviado', enviadoEn: '2026-12-16 10:00:01' },
  ],
  mensajes: [],
  canales: { whatsapp: true, whatsappOficial: true, ventanaAbierta: false, correo: true },
};

function servidor() {
  const pedidos: { url: string; metodo: string; cuerpo?: unknown }[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const metodo = init?.method ?? 'GET';
    const cuerpo = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
    pedidos.push({ url: String(url), metodo, cuerpo: init?.body ? cuerpo : undefined });
    if (metodo === 'POST' && String(url).endsWith('/mensajes')) {
      const mensaje = {
        id: 'm1',
        canal: cuerpo.canal,
        direccion: 'salida',
        texto: cuerpo.texto,
        autorNombre: 'Richard',
        resultado: 'plantilla',
        motivo: '',
        creadoEn: '2026-12-16 11:00:00',
      };
      return new Response(JSON.stringify({ mensaje, mensajes: [mensaje] }), { status: 201 });
    }
    if (metodo === 'PUT')
      return new Response(
        JSON.stringify({
          postulacion: {
            ...BASE,
            ...(cuerpo.estado ? { estado: cuerpo.estado } : {}),
            ...(cuerpo.cuentaMonto !== undefined
              ? { cuentaMonto: cuerpo.cuentaMonto, prioridad: 82 }
              : {}),
            correos: cuerpo.estado
              ? [
                  ...BASE.correos,
                  {
                    tipo: 'entrevista',
                    para: 'x',
                    resultado: 'enviado',
                    enviadoEn: '2026-12-16 11:00:00',
                  },
                ]
              : BASE.correos,
          },
        }),
        { status: 200 },
      );
    if (String(url).includes('/postulaciones-gerente/p1'))
      return new Response(JSON.stringify({ postulacion: BASE }), { status: 200 });
    return new Response(JSON.stringify({ postulaciones: [BASE] }), { status: 200 });
  });
  return pedidos;
}

describe('C-CANDIDATO-CAPITAL · candidatos a Gerente de Zona en el superadmin', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it('la lista muestra la prioridad y el estimado, y ordena por prioridad salvo que se pida lo reciente', async () => {
    const pedidos = servidor();
    render(<SuperPostulacionesGerente base="/panel" idioma="es" id={null} />);
    const etiquetas = await screen.findByTestId('candidato-etiquetas');
    expect(etiquetas).toHaveTextContent('Prioridad alta');
    expect(etiquetas).toHaveTextContent('Estimado: 25.000 USD');
    expect(etiquetas).toHaveTextContent('Este mes');
    expect(screen.getByTestId('orden-candidatos')).toHaveValue('espera');
    expect(screen.getByRole('option', { name: 'Prioridad y más tiempo esperando' })).toBeTruthy();
    expect(pedidos.at(-1)?.url).not.toContain('orden=');
    await userEvent.selectOptions(screen.getByTestId('orden-candidatos'), 'nuevo');
    await waitFor(() => expect(pedidos.at(-1)?.url).toContain('orden=nuevo'));
  });

  it('la ficha pone el estimado arriba con la nota de la entrevista y anota si cuenta con el monto', async () => {
    const pedidos = servidor();
    render(<SuperPostulacionesGerente base="/panel" idioma="es" id="p1" />);
    const caja = await screen.findByTestId('candidato-estimado');
    expect(caja).toHaveTextContent('25.000 USD');
    expect(caja).toHaveTextContent(
      'En la entrevista: pregúntale si cuenta con ese monto para el lanzamiento.',
    );
    expect(caja).toHaveTextContent('Prioridad 72 de 100');
    await userEvent.click(screen.getByTestId('cuenta-monto-si'));
    await waitFor(() => expect(caja).toHaveTextContent('Prioridad 82 de 100'));
    expect(pedidos.find((p) => p.metodo === 'PUT')?.cuerpo).toEqual({ cuentaMonto: 'si' });
    const perfil = screen.getByTestId('ficha-perfil');
    expect(perfil).toHaveTextContent('Dueño de negocio con empleados');
    expect(perfil).toHaveTextContent('Las dos · 300 a 1.000 USD al mes');
    expect(perfil).toHaveTextContent('Conozco a varios');
    expect(screen.getByText(PLAN)).toBeTruthy();
  });

  it('«Entrevista» se confirma antes de escribirle', async () => {
    const pedidos = servidor();
    const confirmar = vi.fn(() => false);
    vi.stubGlobal('confirm', confirmar);
    render(<SuperPostulacionesGerente base="/panel" idioma="es" id="p1" />);
    await screen.findByTestId('ficha-correos');
    await userEvent.click(screen.getByRole('button', { name: 'Entrevista' }));
    expect(confirmar).toHaveBeenCalledWith(expect.stringContaining('le llega un correo'));
    expect(pedidos.some((p) => p.metodo === 'PUT')).toBe(false);
    confirmar.mockReturnValue(true);
    await userEvent.click(screen.getByRole('button', { name: 'Entrevista' }));
    await waitFor(() =>
      expect(screen.getByTestId('ficha-correos')).toHaveTextContent('Invitación a la entrevista'),
    );
  });

  it('«Escribirle»: plantilla editable por el WhatsApp oficial; el personal queda en «Más»', async () => {
    const pedidos = servidor();
    render(<SuperPostulacionesGerente base="/panel" idioma="es" id="p1" />);
    const bloque = await screen.findByTestId('candidato-escribirle');
    expect(bloque).toHaveTextContent('Sale con la plantilla oficial de Divoox');
    // El enlace al WhatsApp personal no está a la vista: vive dentro de «Más».
    const personal = within(bloque).getByText('Abrir su WhatsApp desde tu teléfono');
    expect(personal.closest('details')).not.toHaveAttribute('open');
    await userEvent.click(within(bloque).getByTestId('plantilla-gerente_ciudad'));
    const caja = within(bloque).getByLabelText('Mensaje (lo puedes editar)');
    expect(caja).toHaveValue(
      'Hola, Andrea. En Maracaibo ya hay una persona preparando el lanzamiento. ¿Te interesaría sumarte a su equipo, o prefieres lanzarlo por tu cuenta?',
    );
    await userEvent.type(caja, ' Saludos.');
    await userEvent.click(within(bloque).getByRole('button', { name: 'Enviar por WhatsApp' }));
    await waitFor(() => expect(screen.getByTestId('candidato-hilo')).toHaveTextContent('Saludos.'));
    expect(pedidos.find((p) => p.url.endsWith('/mensajes'))?.cuerpo).toMatchObject({
      canal: 'whatsapp',
      texto: expect.stringContaining('Saludos.'),
    });
    expect(screen.getByTestId('candidato-hilo')).toHaveTextContent(
      'enviado con la plantilla oficial',
    );
  });
});
