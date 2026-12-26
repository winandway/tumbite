import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Agente, vistaDeEnlace } from './Agente';
import { MisCasos } from './MisCasos';

/**
 * C-CASOS-SOPORTE (25 dic 2026) — todos los países. «Mis casos» del Gerente y del Fleet Partner: su
 * código a la vista, lo que le toca destacado, y NUNCA nada interno, aunque el servidor lo mandara.
 */
let llamadas: { url: string; metodo: string; cuerpo: unknown }[] = [];
let correo: string | null = null;
let casoDelMensaje = 7;
let deLaCiudad: unknown[] = [];
let adjuntos: unknown[] = [];
let desdeOtra = '';
let resueltoHace: number | null = null;
let correoSinConfirmar = false;
const haceHoras = (h: number) =>
  new Date(Date.now() - h * 3_600_000).toISOString().slice(0, 19).replace('T', ' ');
const CASO = {
  id: 'c7',
  numero: 7,
  codigo: 'EJE-1',
  ciudad: 'Ciudad Ejemplo',
  afectado_nombre: 'Conductor Uno',
  tipo: 'viaje',
  estado: 'esperando_gerente',
  resumen: 'No recibe viajes',
  creado_en: '2026-12-24 10:00:00',
  movido_en: '2026-12-24 12:00:00',
  cerrado_en: null,
  // De más a propósito: nada de esto puede pintarse.
  interno: 'SECRETO-LISTA',
  causa: 'SECRETO-CAUSA',
};
const NOTAS = [
  {
    id: 'n1',
    autor: 'equipo',
    estado: 'esperando_gerente',
    entendimos: 'No le suenan los viajes',
    hicimos: 'Revisamos su cuenta',
    falta: 'Una foto',
    te_toca: 'Mandar la foto del carro',
    texto: '',
    correo: 'fallido',
    creado_en: '2026-12-24 12:00:00',
    interna: 'SECRETO-NOTA',
  },
];
beforeEach(() => {
  llamadas = [];
  correo = null;
  casoDelMensaje = 7;
  deLaCiudad = [];
  resueltoHace = null;
  correoSinConfirmar = false;
  adjuntos = [];
  desdeOtra = '';
  localStorage.clear();
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const metodo = init?.method ?? 'GET';
    llamadas.push({ url, metodo, cuerpo: init?.body ? JSON.parse(String(init.body)) : null });
    const cuerpo = url.endsWith('/ask')
      ? { respuesta: 'Tu caso va así', via: 'caso', caso: 7 }
      : url.endsWith('/message')
        ? { respuesta: 'Lo sumamos', caso: casoDelMensaje }
        : url.endsWith('/email') || url.endsWith('/confirm-email')
          ? { ok: true }
          : /\/\d+$/.test(url)
            ? {
                caso: url.endsWith('/8')
                  ? deLaCiudad[0]
                  : resueltoHace === null
                    ? CASO
                    : { ...CASO, estado: 'resuelto', cerrado_en: haceHoras(resueltoHace) },
                notas: desdeOtra
                  ? [{ ...NOTAS[0], autor: 'gerente', desde_otra: desdeOtra }]
                  : NOTAS,
                adjuntos,
                interno: [{ texto: 'SECRETO-DETALLE' }],
              }
            : {
                codigo: 'EJE-1',
                ciudad: 'Ciudad Ejemplo',
                correo,
                correoSinConfirmar,
                casos: [CASO],
                deLaCiudad,
                interno: 'SECRETO-RAIZ',
              };
    return new Response(JSON.stringify(cuerpo), { status: 200 });
  });
});
afterEach(() => vi.unstubAllGlobals());

const pintar = (ruta: '/datos/agent/cases' | '/datos/socio-flota/casos' = '/datos/agent/cases') =>
  render(<MisCasos idioma="es" ruta={ruta} />);

describe('C-CASOS-SOPORTE: «Mis casos»', () => {
  it('muestra el código y la lista, y nunca pinta lo interno', async () => {
    const { container } = pintar();
    expect(await screen.findByTestId('mis-casos-codigo')).toHaveTextContent(
      'Tu código de soporte: EJE-1',
    );
    expect(screen.getByTestId('mi-caso-7')).toHaveTextContent('Esperando tu respuesta');
    expect(container).not.toHaveTextContent('SECRETO');
    fireEvent.click(screen.getByTestId('mi-caso-7'));
    expect(await screen.findByTestId('mi-caso-te-toca')).toHaveTextContent(
      'Mandar la foto del carro',
    );
    for (const rotulo of ['Lo que entendimos', 'Lo que hicimos', 'Lo que falta', 'Lo que te toca'])
      expect(screen.getByText(rotulo)).toBeVisible();
    expect(container).not.toHaveTextContent('SECRETO');
    expect(container).not.toHaveTextContent(/interna|El correo no salió/i);
  });

  it('con el correo de la cuenta confirmado no hay aviso de confirmarlo', async () => {
    correo = 'gerente@ejemplo.test';
    pintar();
    await screen.findByTestId('mis-casos-codigo');
    expect(screen.queryByTestId('mis-casos-confirmar-correo')).toBeNull();
  });

  it('el aviso de confirmar el correo sale solo cuando falta, con su botón', async () => {
    correo = 'gerente@ejemplo.test';
    correoSinConfirmar = true;
    pintar();
    const aviso = await screen.findByTestId('mis-casos-confirmar-correo');
    expect(aviso).toHaveTextContent('Falta confirmar el correo de tu cuenta');
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar mi correo' }));
    expect(await screen.findByTestId('mis-casos-enlace-enviado')).toHaveTextContent(
      'Te mandamos un enlace a tu correo',
    );
    expect(
      llamadas.some(
        (l) => l.metodo === 'POST' && l.url.endsWith('/datos/agent/cases/confirm-email'),
      ),
    ).toBe(true);
    // El enlace «?vista=casos» sigue abriendo «Mis casos» (una unión con main no lo puede quitar).
    expect(vistaDeEnlace('?vista=casos')).toBe('casos');
  });

  it('sin correo lo pide y lo guarda; con correo no molesta', async () => {
    const { unmount } = pintar();
    fireEvent.change(await screen.findByLabelText('Tu correo para los casos'), {
      target: { value: 'gerente@ejemplo.test' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar mi correo' }));
    expect(await screen.findByText(/Tus casos te llegarán/)).toBeVisible();
    expect(llamadas.find((l) => l.metodo === 'PUT')).toMatchObject({
      url: '/datos/agent/cases/email',
      cuerpo: { correo: 'gerente@ejemplo.test' },
    });
    unmount();
    correo = 'gerente@ejemplo.test';
    pintar();
    await screen.findByTestId('mis-casos-codigo');
    expect(screen.queryByTestId('mis-casos-sin-correo')).toBeNull();
  });

  it('pregunta a Camila, y «Abrir un caso nuevo» lo pide con abrir', async () => {
    pintar();
    fireEvent.change(await screen.findByLabelText(/Por ejemplo/), {
      target: { value: '¿cómo va?' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Preguntar' }));
    expect(await screen.findByTestId('camila-respuesta')).toHaveTextContent('Tu caso va así');
    fireEvent.click(screen.getByRole('button', { name: 'Abrir un caso nuevo' }));
    await waitFor(() =>
      expect(llamadas.filter((l) => l.metodo === 'POST').map((l) => l.cuerpo)).toEqual([
        { texto: '¿cómo va?' },
        { texto: '¿cómo va?', abrir: true },
      ]),
    );
    expect(await screen.findByRole('button', { name: 'Ver el caso C-7' })).toBeVisible();
  });

  it('el Fleet Partner usa sus rutas, y si el mensaje abrió otro caso lo enlaza', async () => {
    casoDelMensaje = 9;
    pintar('/datos/socio-flota/casos');
    fireEvent.click(await screen.findByTestId('mi-caso-7'));
    fireEvent.change(await screen.findByLabelText('Escribe sobre este caso'), {
      target: { value: 'Sigue igual' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar' }));
    expect(await screen.findByRole('button', { name: 'Ver el caso C-9' })).toBeVisible();
    expect(screen.getByTestId('camila-respuesta')).toHaveTextContent('Lo sumamos');
    expect(llamadas.every((l) => l.url.startsWith('/datos/socio-flota/casos'))).toBe(true);
  });

  it('«Casos de tu ciudad» solo si trae alguno, con el código de quien lo pidió y sin decirle «tú»', async () => {
    const { unmount } = pintar();
    await screen.findByTestId('mi-caso-7');
    expect(screen.queryByTestId('casos-de-la-ciudad')).toBeNull();
    unmount();
    deLaCiudad = [{ ...CASO, id: 'c8', numero: 8, codigo: 'EJE-2' }];
    const { container } = pintar();
    const bloque = await screen.findByTestId('casos-de-la-ciudad');
    expect(bloque).toHaveTextContent('Casos de tu ciudad');
    expect(bloque).toHaveTextContent('Lo pidió EJE-2');
    fireEvent.click(screen.getByTestId('mi-caso-8'));
    expect(await screen.findByTestId('mi-caso-te-toca')).toHaveTextContent('Le toca a EJE-2');
    // En el caso de otra persona se mira, no se escribe: sin casilla y sin botón de enviar.
    expect(screen.getByTestId('mi-caso-solo-lee')).toHaveTextContent(
      'solo escribe quien lo pidió (EJE-2)',
    );
    expect(screen.queryByLabelText('Escribe sobre este caso')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Enviar' })).toBeNull();
    expect(container).not.toHaveTextContent(/te toca|tu respuesta|SECRETO/i);
  });

  it('un caso resuelto dice hasta cuándo sigue abierto, y pasadas las 72 horas que ya se cerró', async () => {
    resueltoHace = 10;
    const { unmount } = pintar();
    fireEvent.click(await screen.findByTestId('mi-caso-7'));
    expect(await screen.findByTestId('mi-caso-cierre')).toHaveTextContent(
      /Sigue abierto hasta el .+ si no, se cierra solo/,
    );
    unmount();
    resueltoHace = 80;
    pintar();
    fireEvent.click(await screen.findByTestId('mi-caso-7'));
    expect(await screen.findByTestId('mi-caso-cierre')).toHaveTextContent('Este caso ya se cerró');
  });

  it('en un caso resuelto de otra persona no invita a escribir: ahí no hay casilla', async () => {
    deLaCiudad = [
      {
        ...CASO,
        id: 'c8',
        numero: 8,
        codigo: 'EJE-2',
        estado: 'resuelto',
        cerrado_en: haceHoras(5),
      },
    ];
    pintar();
    fireEvent.click(await screen.findByTestId('mi-caso-8'));
    const cierre = await screen.findByTestId('mi-caso-cierre');
    expect(cierre).toHaveTextContent('Si quien lo pidió no escribe antes, se cierra solo.');
    expect(cierre).not.toHaveTextContent(/escríbela aquí|responde el correo/);
  });

  it('dice si algo llegó desde otra dirección, sin la indicación del equipo ni firmarlo como «Tú»', async () => {
    desdeOtra = 'otra@ejemplo.test';
    pintar();
    fireEvent.click(await screen.findByTestId('mi-caso-7'));
    const marca = await screen.findByTestId('caso-desde-otra');
    expect(marca).toHaveTextContent('Escribió desde otra dirección: otra@ejemplo.test');
    expect(marca).not.toHaveTextContent('No movió el caso');
    expect(marca.closest('li')).toHaveTextContent('Por correo');
    expect(screen.queryByText('Tú')).toBeNull();
  });

  it('las capturas salen bajo su nota, por la ruta de su propio panel', async () => {
    URL.createObjectURL = vi.fn(() => 'blob:captura');
    URL.revokeObjectURL = vi.fn();
    adjuntos = [{ id: 'a1', nota_id: 'n1', tipo: 'image/png', nombre: '', creado_en: '' }];
    pintar('/datos/socio-flota/casos');
    fireEvent.click(await screen.findByTestId('mi-caso-7'));
    expect((await screen.findByAltText('Captura del caso')).closest('li')).toHaveTextContent(
      'Revisamos su cuenta',
    );
    expect(llamadas.at(-1)?.url).toBe('/datos/socio-flota/casos/7/attachments/a1');
  });

  it('la pestaña está para todos los que entran al panel, aun con todos los permisos apagados', async () => {
    const casos = globalThis.fetch;
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) =>
      url === '/datos/agent/me'
        ? new Response(
            JSON.stringify({
              agente: {
                nombre: 'Operador De Ejemplo',
                ciudad: 'Ciudad Ejemplo',
                servicioActivo: true,
                moneda: 'USD',
                pagaEn: 'USD',
                tasa: null,
                fondo: 0,
                fondoBajo: false,
                deuda: 0,
                pagadoHoy: 0,
                vendidoHoy: 0,
                topePago: 1,
                topeDia: 1,
                topeVenta: 1,
                ventaMinima: 1,
                topeDeuda: 1,
                pagosBloqueados: false,
                tienePin: true,
                pais: 'VE',
                permisos: { 'soporte.ver': false, 'registros.ver': false },
              },
            }),
          )
        : url.startsWith('/datos/agent/cases')
          ? casos(url, init)
          : new Response(JSON.stringify({ error: 'Sin datos' }), { status: 503 }),
    );
    render(<Agente ruta="/agent" idioma="es" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Mis casos' }));
    expect(await screen.findByTestId('mis-casos-codigo')).toHaveTextContent('EJE-1');
  });
});
