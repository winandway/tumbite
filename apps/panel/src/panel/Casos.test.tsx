import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { SuperCasos } from './Casos';
import { CasosDeCuenta } from './CasosFicha';
import { useCasosPendientes } from './casosPendientes';

/**
 * C-CASOS-SOPORTE (25 dic 2026) — todos los países. La pantalla «Casos» del superadmin: la ciudad, la
 * alarma y los botones con nombre en cada tarjeta; las dos capas separadas en el detalle; y los errores
 * del servidor tal cual, sin perder lo escrito.
 */
type Llamada = { url: string; metodo: string; cuerpo: unknown };
let llamadas: Llamada[] = [];
let respuestas: (url: string, metodo: string) => { estado?: number; cuerpo: unknown } | null;

const caso = (numero: number, mas: Record<string, unknown> = {}) => ({
  id: `caso-${numero}`,
  numero,
  codigo: 'EJE-2',
  persona_id: 'p1',
  zona_id: 'z1',
  ciudad: 'Ciudad Ejemplo',
  pais: 'VE',
  afectado_tipo: 'conductor',
  afectado_id: 'u9',
  afectado_nombre: 'Conductor Uno',
  tipo: 'recarga',
  urgencia: 'normal',
  estado: 'en_proceso',
  resumen: 'Su recarga no aparece',
  hilo: 'h',
  creado_en: '2026-12-24 10:00:00',
  movido_en: '2026-12-24 12:00:00',
  cerrado_en: null,
  lleva: 'Ana',
  horas_quieto: 3,
  alarma: false,
  problema: '',
  causa: '',
  solucion: '',
  persona_nombre: 'Gerente Prueba',
  ...mas,
});
const nota = (id: string, mas: Record<string, unknown>) => ({
  id,
  autor: 'equipo',
  estado: '',
  entendimos: '',
  hicimos: '',
  falta: '',
  te_toca: '',
  texto: '',
  correo: '',
  creado_en: '2026-12-24 12:00:00',
  ...mas,
});
const PERSONAS = [
  {
    codigo: 'EJE-2',
    cargo: 'gerente_operaciones',
    ciudad: 'Ciudad Ejemplo',
    zonaId: 'z1',
    nombre: 'Gerente Prueba',
    tieneCorreo: false,
    idioma: 'es',
    abiertos: 1,
  },
];
const DETALLE = {
  caso: caso(214),
  publico: [
    nota('n1', { autor: 'gerente', texto: 'No le llegó la recarga' }),
    nota('n2', { hicimos: 'Buscamos el pago', te_toca: 'Mandar la captura', correo: 'aplazado' }),
  ],
  interno: [
    {
      id: 'i1',
      quien: 'sesion:prueba',
      texto: 'Tabla de pagos revisada',
      creado_en: '2026-12-24 12:00:00',
    },
  ],
};

beforeEach(() => {
  llamadas = [];
  localStorage.clear();
  window.scrollTo = vi.fn() as never;
  respuestas = () => null;
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const metodo = init?.method ?? 'GET';
    llamadas.push({ url, metodo, cuerpo: init?.body ? JSON.parse(String(init.body)) : null });
    const propia = respuestas(url, metodo);
    const cuerpo =
      propia?.cuerpo ??
      (url.endsWith('/personas')
        ? { personas: PERSONAS }
        : url.includes('?estado=')
          ? {
              // A propósito más que la lista: el contador sale del resumen, no de contar.
              resumen: { abiertos: 612, alarma: 7 },
              casos: [
                caso(214, { alarma: true, horas_quieto: 30, urgencia: 'alta' }),
                caso(215, { estado: 'esperando_gerente', ciudad: 'Otra Ciudad' }),
              ],
            }
          : url.endsWith('/C-214')
            ? DETALLE
            : {});
    return new Response(JSON.stringify(cuerpo), { status: propia?.estado ?? 200 });
  });
});
afterEach(() => vi.unstubAllGlobals());

const lista = () => render(<SuperCasos base="/panel/x" idioma="es" id={null} />);
const detalle = () => render(<SuperCasos base="/panel/x" idioma="es" id="C-214" />);

describe('C-CASOS-SOPORTE: la lista', () => {
  it('cada tarjeta dice ciudad, quién lo pidió, cuánto lleva quieto y botones con su nombre', async () => {
    lista();
    const t = await screen.findByTestId('caso-C-214');
    await waitFor(() => expect(t).toHaveTextContent('Gerente Prueba · EJE-2'));
    expect(t).toHaveTextContent('Ciudad Ejemplo');
    expect(t).toHaveTextContent('Conductor: Conductor Uno');
    expect(t).toHaveTextContent('Lleva 30 h sin moverse');
    expect(t).toHaveTextContent('Lo lleva: Ana');
    expect(t).toHaveTextContent('Urgente');
    expect(within(t).getByTestId('caso-alarma')).toHaveTextContent('Nos toca y pasó el plazo');
    expect(
      within(t).getByRole('button', { name: 'Ver y anotar el caso de Gerente Prueba' }),
    ).toBeVisible();
    expect(
      within(t).getByRole('button', { name: 'Cerrar el caso de Gerente Prueba' }),
    ).toBeVisible();
    expect(within(screen.getByTestId('caso-C-215')).queryByTestId('caso-alarma')).toBeNull();
    expect(llamadas.some((l) => l.url.includes('?estado=abiertos'))).toBe(true);
  });

  it('los casos van por grupo, y el que espera al Gerente nunca sale en rojo (C-CASOS-SOPORTE-GRUPOS)', async () => {
    respuestas = (url) =>
      url.includes('?estado=')
        ? {
            cuerpo: {
              resumen: { abiertos: 3, alarma: 1 },
              casos: [
                caso(1, { grupo: 'nuestro' }),
                caso(2, { grupo: 'sin_responder', alarma: true }),
                caso(3, {
                  estado: 'esperando_gerente',
                  grupo: 'esperando',
                  alarma: undefined,
                  horas_quieto: 90,
                }),
              ],
            },
          }
        : null;
    lista();
    const grupo = async (g: string) => within(await screen.findByTestId(`casos-grupo-${g}`));
    expect((await grupo('sin_responder')).getByTestId('caso-C-2')).toBeVisible();
    expect((await grupo('nuestro')).getByTestId('caso-C-1')).toBeVisible();
    const espera = await grupo('esperando');
    expect(espera.getByTestId('caso-C-3')).toBeVisible();
    expect(espera.queryByTestId('caso-alarma')).toBeNull();
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'Sin responder (1)',
      'Lo tenemos nosotros (1)',
      'Esperando al Gerente (1)',
    ]);
  });

  it('el filtro de estado vuelve a leer la lista', async () => {
    lista();
    await screen.findByTestId('caso-C-214');
    fireEvent.change(screen.getByLabelText('Estado'), { target: { value: 'resuelto' } });
    await waitFor(() => expect(llamadas.at(-1)?.url).toContain('?estado=resuelto'));
  });

  it('el buscador sin casos muestra las soluciones parecidas', async () => {
    respuestas = (url) =>
      url.includes('/buscar?')
        ? {
            cuerpo: {
              puerta: 'parecido',
              casos: [],
              soluciones: [
                {
                  id: 's1',
                  tema: 'recarga distinta',
                  pais: 'VE',
                  problema: 'Monto distinto',
                  causa: '',
                  solucion: 'Se corrige el monto',
                  frases: '',
                  veces: 2,
                  estado: 'aprobada',
                },
              ],
            },
          }
        : null;
    lista();
    await screen.findByTestId('caso-C-214');
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'monto' } });
    expect(await screen.findByTestId('casos-parecidas')).toHaveTextContent('Se corrige el monto');
    expect(llamadas.at(-1)?.url).toContain('q=monto&pais=VE');
  });

  it('abrir un caso avisa «sin correo» y manda la persona, el resumen y el afectado', async () => {
    respuestas = (url, metodo) =>
      metodo === 'POST' && url.endsWith('/casos-soporte')
        ? {
            estado: 201,
            cuerpo: { ok: true, caso: caso(216), correo: 'sin_correo', cuentaEncontrada: true },
          }
        : null;
    lista();
    await screen.findByTestId('caso-C-214');
    fireEvent.click(screen.getByRole('button', { name: 'Abrir caso' }));
    await screen.findByRole('option', { name: /^EJE-2/ });
    fireEvent.change(screen.getByLabelText('Quién lo pide'), { target: { value: 'EJE-2' } });
    expect(screen.getByTestId('caso-sin-correo')).toHaveTextContent('sin correo para sus casos');
    fireEvent.change(screen.getByLabelText('Resumen en una línea'), {
      target: { value: 'No puede entrar' },
    });
    fireEvent.change(screen.getByLabelText('A quién le pasa'), { target: { value: 'conductor' } });
    fireEvent.change(screen.getByLabelText(/últimos números de la cédula/), {
      target: { value: 'Conductor Uno' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Abrir el caso de Gerente Prueba' }));
    await waitFor(() => expect(window.location.pathname).toBe('/panel/x/cases/C-216'));
    expect(llamadas.find((l) => l.metodo === 'POST')?.cuerpo).toEqual({
      persona: 'EJE-2',
      resumen: 'No puede entrar',
      tipo: 'otro',
      urgencia: 'normal',
      afectado: { tipo: 'conductor', buscar: 'Conductor Uno' },
    });
  });
});

describe('C-CASOS-SOPORTE-BORRADOR: la respuesta preparada', () => {
  const PREPARADA = {
    id: 'b1',
    entendimos: 'No ve su recarga.',
    hicimos: 'Revisamos el pago.',
    falta: '',
    te_toca: 'Mandar la captura.',
    analisis: 'Falta el comprobante.',
    avisos: 'numeros:77\ncambio',
    creado_en: '2026-12-30 12:00:00',
  };
  const con = () => {
    respuestas = (url, metodo) =>
      metodo === 'POST'
        ? { cuerpo: { ok: true, caso: caso(214), correo: 'enviado' } }
        : url.endsWith('/C-214')
          ? { cuerpo: { ...DETALLE, borrador: PREPARADA } }
          : null;
    detalle();
  };

  it('dice que no se ha enviado, separa lo del equipo y la manda con el botón', async () => {
    con();
    const p = await screen.findByTestId('caso-preparada');
    expect(p).toHaveTextContent('Todavía no se ha enviado');
    expect(p).toHaveTextContent(
      'Revisa esto antes de enviar: trae números que no están en los datos: 77. dice que se hizo',
    );
    fireEvent.click(
      within(p).getByRole('button', { name: 'Enviar esta respuesta a Gerente Prueba' }),
    );
    expect(await screen.findByRole('status')).toHaveTextContent('Respuesta enviada.');
    expect(llamadas.find((l) => l.metodo === 'POST')).toMatchObject({
      url: '/datos/admin/casos-soporte/C-214/borrador',
      cuerpo: { id: 'b1', accion: 'enviar' },
    });
  });

  it('dice por qué no salió sola, sin confundirlo con lo que hay que comprobar', async () => {
    respuestas = (url) =>
      url.endsWith('/C-214')
        ? {
            cuerpo: {
              ...DETALLE,
              borrador: { ...PREPARADA, avisos: 'retenida:dinero,falta,algo_nuevo' },
            },
          }
        : null;
    detalle();
    const p = await screen.findByTestId('caso-preparada');
    expect(p).toHaveTextContent(
      'No salió sola porque: habla de dinero, queda algo de nuestro lado, el tema lo decide el equipo.',
    );
    expect(p).not.toHaveTextContent('Revisa esto antes de enviar');
  });

  it('la que salió sola se corrige y viaja como corrección', async () => {
    respuestas = (url, metodo) =>
      metodo === 'POST'
        ? { cuerpo: { ok: true, caso: caso(214), correo: 'enviado' } }
        : url.endsWith('/C-214')
          ? { cuerpo: { ...DETALLE, salioSola: true } }
          : null;
    detalle();
    await screen.findByTestId('caso-salio-sola');
    fireEvent.click(
      screen.getByRole('button', { name: 'Corregir la respuesta que le llegó a Gerente Prueba' }),
    );
    const f = within(screen.getByTestId('caso-anotar'));
    fireEvent.change(f.getByLabelText('Lo que hicimos'), { target: { value: 'Lo correcto' } });
    fireEvent.click(f.getByRole('button', { name: /^Guardar el paso/ }));
    await waitFor(() =>
      expect(llamadas.find((l) => l.metodo === 'POST')?.cuerpo).toEqual({
        hicimos: 'Lo correcto',
        corrige: true,
      }),
    );
  });

  it('corregirla la pasa al formulario, sin lo del equipo, y no manda nada todavía', async () => {
    con();
    const p = await screen.findByTestId('caso-preparada');
    fireEvent.click(
      within(p).getByRole('button', { name: 'Corregirla antes de enviarla a Gerente Prueba' }),
    );
    const f = within(screen.getByTestId('caso-anotar'));
    await waitFor(() =>
      expect(f.getByLabelText('Lo que hicimos')).toHaveValue('Revisamos el pago.'),
    );
    expect(f.getByLabelText('Estado del caso')).toHaveValue('esperando_gerente');
    expect(f.getByLabelText('Nota interna')).toHaveValue('');
    // Corregida, ir a «Cerrar» y volver no trae otra vez el texto de la IA.
    fireEvent.change(f.getByLabelText('Lo que hicimos'), { target: { value: 'Corregido a mano' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar el caso de Gerente Prueba' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Cancelar' }));
    await waitFor(() =>
      expect(
        within(screen.getByTestId('caso-anotar')).getByLabelText('Lo que hicimos'),
      ).toHaveValue('Corregido a mano'),
    );
    expect(llamadas.some((l) => l.metodo === 'POST')).toBe(false);
  });

  it('no pisa lo que el equipo ya escribió sin preguntar', async () => {
    con();
    const p = await screen.findByTestId('caso-preparada');
    const f = within(screen.getByTestId('caso-anotar'));
    fireEvent.change(f.getByLabelText('Lo que hicimos'), { target: { value: 'Lo mío' } });
    const pregunta = vi.spyOn(window, 'confirm').mockReturnValue(false);
    fireEvent.click(within(p).getByRole('button', { name: /^Corregirla antes/ }));
    await waitFor(() => expect(pregunta).toHaveBeenCalledTimes(1));
    expect(f.getByLabelText('Lo que hicimos')).toHaveValue('Lo mío');
    pregunta.mockRestore();
  });

  it('el equipo fija la ciudad de un caso que nació sin ella', async () => {
    respuestas = (url, metodo) =>
      metodo === 'GET' && url.endsWith('/C-214')
        ? {
            cuerpo: {
              ...DETALLE,
              ciudades: [
                { codigo: 'EJE-3', ciudad: 'Otra Ciudad', zonaId: 'VE-MER-OTRA' },
                { codigo: 'EJE-4', ciudad: 'Una Más', zonaId: 'VE-MER-UNA' },
              ],
            },
          }
        : null;
    detalle();
    const caja = within(await screen.findByTestId('caso-ciudad'));
    // Hasta elegir una, no hay nada que tocar por error.
    expect(caja.queryByRole('button', { name: /^Pasar el caso/ })).toBeNull();
    fireEvent.click(caja.getByTestId('selector-ciudad-ciudad'));
    fireEvent.click(caja.getByRole('option', { name: 'Otra Ciudad' }));
    fireEvent.click(
      await screen.findByRole('button', { name: 'Pasar el caso de Gerente Prueba a Otra Ciudad' }),
    );
    expect(await screen.findByRole('status')).toHaveTextContent('El caso quedó en Otra Ciudad.');
    expect(llamadas.find((l) => l.metodo === 'POST')?.cuerpo).toEqual({ ciudadDe: 'EJE-3' });
  });
});

describe('C-CASOS-SOPORTE-DOS-CAPAS: el detalle', () => {
  it('lo escrito desde otra dirección se avisa arriba de su nota, y solo en esa', async () => {
    respuestas = (url) =>
      url.endsWith('/C-214')
        ? {
            cuerpo: {
              ...DETALLE,
              publico: [
                nota('n1', { autor: 'gerente', texto: 'La mía', desde_otra: '' }),
                nota('n2', { autor: 'gerente', texto: 'La otra', desde_otra: 'otra@ejemplo.test' }),
              ],
            },
          }
        : null;
    detalle();
    const marca = await screen.findByTestId('caso-desde-otra');
    expect(marca).toHaveTextContent('Escribió desde otra dirección: otra@ejemplo.test');
    expect(marca).toHaveTextContent('No movió el caso. Revisa si es la misma persona.');
    const suya = marca.closest('li');
    expect(suya).toHaveTextContent('La otra');
    expect(suya?.firstElementChild).toBe(marca);
    expect(suya).not.toHaveTextContent('Quien lo pidió');
  });

  it('la captura va bajo su nota, se pide con la sesión y nunca en el bloque interno', async () => {
    URL.createObjectURL = vi.fn(() => 'blob:captura');
    URL.revokeObjectURL = vi.fn();
    respuestas = (url) =>
      url.endsWith('/C-214')
        ? {
            cuerpo: {
              ...DETALLE,
              adjuntos: [
                { id: 'a1', nota_id: 'n1', tipo: 'image/png', nombre: 'pago.png', creado_en: '' },
              ],
            },
          }
        : null;
    detalle();
    const foto = await screen.findByAltText('Captura del caso: pago.png');
    expect(foto.closest('[data-testid="caso-nota"]')).toHaveTextContent('No le llegó la recarga');
    expect(within(screen.getByTestId('caso-interno')).queryByRole('img')).toBeNull();
    expect(llamadas.at(-1)?.url).toBe('/datos/admin/casos-soporte/C-214/capturas/a1');
  });

  it('lo público y lo interno van en bloques distintos y no se mezclan', async () => {
    detalle();
    const publico = await screen.findByTestId('caso-publico');
    const interno = screen.getByTestId('caso-interno');
    expect(publico).toHaveTextContent('Lo que ve quien lo pidió');
    expect(publico).toHaveTextContent('Buscamos el pago');
    expect(publico).toHaveTextContent('Correo en espera');
    expect(publico).not.toHaveTextContent('Tabla de pagos');
    expect(interno).toHaveTextContent('Nota interna (nunca sale)');
    expect(interno).toHaveTextContent('Tabla de pagos revisada');
    expect(interno).not.toHaveTextContent('Buscamos el pago');
  });

  it('anotar: el error del servidor se ve tal cual y lo escrito no se pierde', async () => {
    respuestas = (url) =>
      url.endsWith('/paso') ? { estado: 400, cuerpo: { error: 'Dile qué le toca hacer.' } } : null;
    detalle();
    const f = within(await screen.findByTestId('caso-anotar'));
    fireEvent.change(f.getByLabelText('Estado del caso'), {
      target: { value: 'esperando_gerente' },
    });
    fireEvent.change(f.getByLabelText('Lo que hicimos'), { target: { value: 'Revisamos' } });
    fireEvent.change(f.getByLabelText('Nota interna'), { target: { value: 'solo equipo' } });
    expect(screen.getAllByTestId('caso-bloque-interno')[0]).toHaveTextContent('no se envía');
    fireEvent.click(
      f.getByRole('button', { name: 'Guardar el paso en el caso de Gerente Prueba' }),
    );
    expect(await f.findByRole('alert')).toHaveTextContent('Dile qué le toca hacer.');
    expect(f.getByLabelText('Lo que hicimos')).toHaveValue('Revisamos');
    expect(llamadas.at(-1)?.cuerpo).toEqual({
      estado: 'esperando_gerente',
      hicimos: 'Revisamos',
      interna: 'solo equipo',
    });
  });

  it('cerrar no sale sin lo aprendido, y con todo manda cada campo', async () => {
    respuestas = (url) =>
      url.endsWith('/cerrar')
        ? {
            cuerpo: {
              ok: true,
              caso: caso(214),
              correo: 'enviado',
              afectado: 'avisado',
              solucionId: 's',
              veces: 3,
              subioALaFila: true,
            },
          }
        : null;
    detalle();
    fireEvent.click(
      await screen.findByRole('button', { name: 'Cerrar el caso de Gerente Prueba' }),
    );
    const f = within(screen.getByTestId('caso-cerrar'));
    const enviar = f.getByRole('button', { name: 'Cerrar el caso y avisarle a Gerente Prueba' });
    fireEvent.click(enviar);
    expect(f.getByRole('alert')).toHaveTextContent('Para cerrar hacen falta');
    expect(llamadas.some((l) => l.metodo === 'POST')).toBe(false);
    for (const [etiqueta, value] of [
      ['Lo que hicimos', 'Acreditamos la recarga'],
      ['Cuál era el problema', 'Monto distinto'],
      ['Cuál fue la causa', 'Error al escribir'],
      ['Cómo se resolvió', 'Se corrigió el monto'],
      ['Tema, en pocas palabras', 'recarga distinta'],
      ['Aviso para el afectado (opcional)', 'Tu saldo ya está'],
    ] as const)
      fireEvent.change(f.getByLabelText(etiqueta), { target: { value } });
    fireEvent.click(enviar);
    expect(await screen.findByRole('status')).toHaveTextContent('Subió a la fila');
    expect(llamadas.find((l) => l.metodo === 'POST')?.cuerpo).toEqual({
      hicimos: 'Acreditamos la recarga',
      problema: 'Monto distinto',
      causa: 'Error al escribir',
      solucion: 'Se corrigió el monto',
      tema: 'recarga distinta',
      avisoAlAfectado: 'Tu saldo ya está',
    });
  });
});

describe('C-CAMILA-SOPORTE-SIN-PERMISO: «Escrito en la app», a mano', () => {
  const conCaso = (mas: () => Record<string, unknown>) => {
    respuestas = (url) =>
      url.endsWith('/escrito-en-la-app')
        ? { cuerpo: { ok: true } }
        : url.endsWith('/C-214')
          ? { cuerpo: { ...DETALLE, caso: caso(214, mas()) } }
          : null;
  };
  const confirmar = (si: boolean) => {
    const f = vi.fn<(texto?: string) => boolean>(() => si);
    vi.stubGlobal('confirm', f);
    return f;
  };
  const enviadas = () => llamadas.filter((l) => l.metodo === 'POST');

  it('el filtro lista los de «Mis casos» sin marca, y vacío dice que no hay nada que marcar', async () => {
    respuestas = (url) =>
      url.includes('?estado=sin_origen')
        ? { cuerpo: { resumen: { abiertos: 0, alarma: 0 }, casos: [] } }
        : null;
    lista();
    await screen.findByTestId('caso-C-214');
    fireEvent.change(screen.getByLabelText('Estado'), { target: { value: 'sin_origen' } });
    expect(
      screen.getByRole('option', { name: 'De «Mis casos», sin marca de la app' }),
    ).toBeVisible();
    expect(await screen.findByText(/No hay nada que marcar/)).toBeVisible();
  });

  it('marcar nombra a la persona, confirma, y al terminar lo dice y se ve en la ficha', async () => {
    let marca = '';
    conCaso(() => ({ de_la_app: marca }));
    detalle();
    const boton = await screen.findByRole('button', {
      name: 'Marcar el caso de Gerente Prueba como escrito en la app: no sale por las puertas automáticas',
    });
    expect(screen.queryByTestId('caso-de-la-app')).toBeNull();
    // Sin confirmar no manda nada.
    const no = confirmar(false);
    fireEvent.click(boton);
    expect(no.mock.calls[0]?.[0]).toMatch(/C-214 de Gerente Prueba/);
    expect(enviadas()).toEqual([]);
    confirmar(true);
    marca = 'equipo';
    fireEvent.click(boton);
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Caso C-214 marcado como escrito en la app. Ya no sale por las puertas automáticas.',
    );
    expect(enviadas()).toMatchObject([
      { url: '/datos/admin/casos-soporte/C-214/escrito-en-la-app', cuerpo: { marcar: true } },
    ]);
    expect(await screen.findByTestId('caso-de-la-app')).toHaveTextContent('Escrito en la app');
    // La que puso una persona se quita, también con su confirmación.
    marca = '';
    fireEvent.click(
      await screen.findByRole('button', {
        name: 'Quitar la marca «escrito en la app» del caso de Gerente Prueba',
      }),
    );
    await waitFor(() => expect(enviadas().at(-1)?.cuerpo).toEqual({ marcar: false }));
    await waitFor(() => expect(screen.queryByTestId('caso-de-la-app')).toBeNull());
  });

  it('la que puso el sistema se ve y no se puede quitar', async () => {
    conCaso(() => ({ de_la_app: 'sistema' }));
    detalle();
    const marca = await screen.findByTestId('caso-marca-app');
    expect(marca).toHaveTextContent('esta marca no se quita');
    expect(within(marca).queryByRole('button')).toBeNull();
  });

  it('el botón de quitarla no va pegado al texto: el mismo aire que el resto del recuadro', async () => {
    conCaso(() => ({ de_la_app: 'equipo' }));
    detalle();
    expect(await screen.findByTestId('caso-marca-app')).toHaveClass('casos-marca-app');
    const estilos = (archivo: string) => readFileSync(join(import.meta.dirname, archivo), 'utf8');
    const boton = /\.casos-marca-app \{[^}]*display: grid;[^}]*gap: (\d+)px/.exec(
      estilos('casos.css'),
    );
    const recuadro = /\.pd-caso-cuerpo \{[^}]*display: grid;[^}]*gap: (\d+)px/.exec(
      estilos('armazon/tarjetaCaso.css'),
    );
    expect(boton?.[1]).toBeDefined();
    expect(boton?.[1]).toBe(recuadro?.[1]);
  });

  it('en inglés lo mismo', async () => {
    conCaso(() => ({ de_la_app: '' }));
    render(<SuperCasos base="/panel/x" idioma="en" id="C-214" />);
    expect(
      await screen.findByRole('button', {
        name: 'Mark Gerente Prueba’s case as written in the app: it won’t go out through the automated doors',
      }),
    ).toBeVisible();
  });
});

describe('C-CASOS-SOPORTE: lo aprendido, la ficha y el menú', () => {
  it('lo aprendido: corregir manda solo lo que cambió y apagar nombra el tema', async () => {
    respuestas = (url, metodo) =>
      url.endsWith('/soluciones') && metodo === 'GET'
        ? {
            cuerpo: {
              soluciones: [
                {
                  id: 's1',
                  tema: 'recarga distinta',
                  pais: 'VE',
                  tipo: 'recarga',
                  problema: 'P',
                  causa: 'Causa vieja',
                  solucion: 'Solución vieja',
                  frases: 'monto malo',
                  veces: 3,
                  estado: 'aprobada',
                  usos: 0,
                  subio_en: '2026-12-24 12:00:00',
                  arreglado_en: null,
                  ultima_vez: null,
                },
              ],
            },
          }
        : null;
    lista();
    fireEvent.click(screen.getByRole('tab', { name: 'Lo aprendido' }));
    const t = within(await screen.findByTestId('solucion-s1'));
    expect(screen.getByTestId('solucion-s1')).toHaveTextContent('Subió a la fila');
    expect(screen.getByTestId('solucion-s1')).toHaveTextContent('Pasó 3 veces');
    expect(
      t.getByRole('button', { name: 'Marcar arreglado de raíz «Recarga distinta»' }),
    ).toBeVisible();
    fireEvent.click(t.getByRole('button', { name: 'Corregir «Recarga distinta»' }));
    fireEvent.change(t.getByLabelText('Causa'), { target: { value: 'Causa nueva' } });
    fireEvent.click(t.getByRole('button', { name: 'Guardar «Recarga distinta»' }));
    await waitFor(() =>
      expect(llamadas.find((l) => l.metodo === 'POST')?.cuerpo).toEqual({
        accion: 'corregir',
        causa: 'Causa nueva',
      }),
    );
    fireEvent.click(await t.findByRole('button', { name: 'Apagar «Recarga distinta»' }));
    await waitFor(() =>
      expect(llamadas.filter((l) => l.metodo === 'POST').at(-1)?.cuerpo).toEqual({
        accion: 'apagar',
      }),
    );
  });

  it('la ficha enlaza cada caso, y sin casos lo dice sobrio', async () => {
    respuestas = (url) => (url.includes('/de/u9') ? { cuerpo: { casos: [caso(214)] } } : null);
    const { unmount } = render(<CasosDeCuenta base="/panel/x" usuarioId="u9" idioma="es" />);
    expect(await screen.findByRole('link', { name: 'C-214' })).toHaveAttribute(
      'href',
      '/panel/x/cases/C-214',
    );
    unmount();
    const vacia = render(<CasosDeCuenta base="/panel/x" usuarioId="u8" idioma="es" />);
    expect(await screen.findByText('Sin casos de soporte.')).toBeVisible();
    expect(screen.queryByTestId('codigo-de-soporte')).toBeNull();
    vacia.unmount();
    // La cuenta de una gerencia: su código de soporte, con su cargo y su ciudad, y los casos que pidió.
    respuestas = (url) =>
      url.includes('/de/u7')
        ? {
            cuerpo: {
              casos: [],
              codigos: [
                { codigo: 'EJE-2', cargo: 'gerente_operaciones', ciudad: 'Ciudad Ejemplo' },
              ],
              pedidos: [caso(215)],
            },
          }
        : null;
    render(<CasosDeCuenta base="/panel/x" usuarioId="u7" idioma="es" />);
    expect(await screen.findByTestId('codigo-de-soporte')).toHaveTextContent(
      'Código de soporte: EJE-2 · Gerente de Operaciones · Ciudad Ejemplo',
    );
    expect(screen.getByRole('heading', { name: 'Casos que pidió' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'C-215' })).toBeVisible();
    expect(screen.queryByText('Sin casos de soporte.')).toBeNull();
  });

  it('el menú cuenta los abiertos y se pone urgente con la alarma; sin permiso no pregunta', async () => {
    let ultimo: unknown;
    const Sonda = ({ activo }: { activo: boolean }) => {
      ultimo = useCasosPendientes(activo);
      return null;
    };
    const { rerender } = render(<Sonda activo={false} />);
    await act(async () => {});
    expect(llamadas).toHaveLength(0);
    rerender(<Sonda activo />);
    await waitFor(() =>
      expect(ultimo).toEqual([{ clave: 'cases', cantidad: 612, tono: 'urgente', urgentes: 7 }]),
    );
  });
});
