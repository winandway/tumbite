import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PanelApp } from '../../../panel/src/panel/PanelApp';

/** C-FLEX-CLASIFICAR: la pantalla «Clasificar» del almacén. */
const usuario = {
  id: 'u1',
  nombre: 'Dora Dueña',
  correo: 'dora@ejemplo.com',
  rol: 'cliente',
  idioma: 'es',
};
const E = '11111111-2222-3333-4444-555555555555';
const TODOS = [
  'empresa.ver',
  'empresa.editar',
  'miembros.gestionar',
  'claves.gestionar',
  'centros.gestionar',
  'conductores.gestionar',
  'envios.crear',
  'envios.ver',
  'paquetes.eventos',
  'importar',
  'lotes.gestionar',
  'finanzas.ver',
  'devoluciones.recibir',
];
const ficha = {
  empresa: {
    id: E,
    nombre: 'Paquetes Sur',
    razonSocial: '',
    pais: 'US',
    moneda: 'USD',
    estado: 'activa',
  },
  rol: 'dueno',
  permisos: TODOS,
  resumen: {},
};
type Llamada = { url: string; metodo: string; headers: Record<string, string>; cuerpo: unknown };
function servidor(respuestas: Record<string, (ll: Llamada) => Response>) {
  const llamadas: Llamada[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const ll: Llamada = {
      url,
      metodo: init?.method ?? 'GET',
      headers: Object.fromEntries(
        Object.entries((init?.headers ?? {}) as Record<string, string>).map(([k, v]) => [
          k.toLowerCase(),
          v,
        ]),
      ),
      cuerpo: init?.body ? JSON.parse(String(init.body)) : undefined,
    };
    llamadas.push(ll);
    const r = Object.entries(respuestas).find(([clave]) => {
      const [m, ruta] = clave.includes(' ') ? clave.split(' ') : ['GET', clave];
      return ll.metodo === m && url.split('?')[0]!.endsWith(ruta!);
    });
    return r ? r[1](ll) : new Response('{}', { status: 404 });
  });
  return llamadas;
}
const json =
  (d: unknown, status = 200) =>
  () =>
    new Response(JSON.stringify(d), { status });

const L = '33333333-2222-3333-4444-555555555555';
const paquete = (n: number, recibido = false) => ({
  paqueteId: `p${n}`,
  envioId: `e${n}`,
  codigoEtiqueta: `ETQ${n}`,
  codigoSeguimiento: `SEG${n}`,
  destinatario: `Cliente ${n}`,
  direccion: `${n} Main St`,
  posicion: n,
  recibido,
  codigoGrande: `G1-A·0${n}`,
});
const clasificacion = (recibidos: number, cerrado = false) => ({
  lote: { id: L, nombre: 'Lote 01' },
  clasificado: true,
  config: { radioKm: 32, porSubgrupo: 20, maxPorGrupo: 100 },
  grupos: [
    {
      id: 'g1',
      numero: 1,
      codigo: 'G1',
      nombre: '',
      color: '#1565C0',
      subgrupos: [
        {
          id: 's1',
          letra: 'A',
          codigo: 'G1-A',
          estado: cerrado ? 'cerrado' : 'abierto',
          rutaId: cerrado ? 'r1' : null,
          total: 2,
          recibidos,
          paquetes: [paquete(1, recibidos > 0), paquete(2, recibidos > 1)],
        },
      ],
    },
  ],
  fueraDeZona: [{ ...paquete(9), posicion: null }],
  sinUbicacion: [],
  retiro: [],
  aparte: [],
});

describe('C-FLEX-CLASIFICAR · panel', () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('tumbite.idioma', 'es');
  });
  afterEach(() => vi.unstubAllGlobals());

  it('el escaneo de la pistola muestra en grande el grupo, la bolsa y la posición, y lo dice en voz alta', async () => {
    const dicho: string[] = [];
    vi.stubGlobal('speechSynthesis', {
      cancel: () => {},
      speak: (u: { text: string }) => dicho.push(u.text),
    });
    vi.stubGlobal(
      'SpeechSynthesisUtterance',
      class {
        lang = '';
        rate = 1;
        constructor(public text: string) {}
      },
    );
    let recibidos = 0;
    const llamadas = servidor({
      '/datos/cuentas/yo': json({ usuario }),
      '/datos/mi-franquicia': json({ ruta: null }),
      [`/datos/v1/flex/empresas/${E}`]: json(ficha),
      [`/datos/v1/flex/empresas/${E}/lotes/${L}/clasificacion`]: () =>
        new Response(JSON.stringify(clasificacion(recibidos))),
      [`POST /datos/v1/flex/empresas/${E}/lotes/${L}/recibir`]: () => {
        recibidos = 1;
        return new Response(
          JSON.stringify({
            paqueteId: 'p2',
            codigoEtiqueta: 'ETQ2',
            destinatario: 'Cliente 2',
            direccion: '2 Main St',
            yaRecibido: false,
            situacion: 'grupo',
            destino: {
              grupo: 1,
              grupoNombre: '',
              color: '#1565C0',
              letra: 'A',
              posicion: 2,
              codigoGrande: 'G1-A·02',
              bolsaCerrada: false,
              faltanEnLaBolsa: 1,
            },
            frase: {
              es: 'Grupo 1, azul. Bolsa A. Número 2.',
              en: 'Group 1, blue. Bag A. Number 2.',
            },
          }),
        );
      },
    });
    render(<PanelApp ruta={`/panel/business/${E}/sort/${L}`} />);
    const campo = await screen.findByTestId('clasificar-codigo');
    await userEvent.type(campo, 'ETQ2{Enter}');
    const destino = await screen.findByTestId('clasificar-destino');
    expect(destino.textContent).toContain('G1-A·02');
    expect(destino.textContent).toContain('Faltan 1 en esta bolsa.');
    expect(dicho).toEqual(['Grupo 1, azul. Bolsa A. Número 2.']);
    const r = llamadas.find((l) => l.url.endsWith('/recibir'))!;
    expect(r.cuerpo).toEqual({ codigo: 'ETQ2' });
    expect(r.headers['idempotency-key']).toBeTruthy();
    // La bolsa no se cierra hasta tener todo; lo que no va en ninguna bolsa se lista aparte.
    expect(screen.getByRole('button', { name: 'Cerrar bolsa' })).toHaveProperty('disabled', true);
    expect(screen.getByText(/Fuera de zona \(1\)/)).toBeTruthy();
  });

  it('un código ajeno se dice en rojo y en voz alta', async () => {
    vi.stubGlobal('speechSynthesis', { cancel: () => {}, speak: () => {} });
    vi.stubGlobal(
      'SpeechSynthesisUtterance',
      class {
        constructor(public text: string) {}
      },
    );
    servidor({
      '/datos/cuentas/yo': json({ usuario }),
      '/datos/mi-franquicia': json({ ruta: null }),
      [`/datos/v1/flex/empresas/${E}`]: json(ficha),
      [`/datos/v1/flex/empresas/${E}/lotes/${L}/clasificacion`]: json(clasificacion(0)),
      [`POST /datos/v1/flex/empresas/${E}/lotes/${L}/recibir`]: json(
        { error: 'Ese paquete no es de este lote. Apártalo y revisa a qué lote pertenece.' },
        409,
      ),
    });
    render(<PanelApp ruta={`/panel/business/${E}/sort/${L}`} />);
    await userEvent.type(await screen.findByTestId('clasificar-codigo'), 'OTRO1{Enter}');
    expect((await screen.findByTestId('clasificar-error')).textContent).toContain(
      'no es de este lote',
    );
  });

  it('con la bolsa completa se cierra y muestra la ruta en orden con su enlace para asignar', async () => {
    let cerrado = false;
    servidor({
      '/datos/cuentas/yo': json({ usuario }),
      '/datos/mi-franquicia': json({ ruta: null }),
      [`/datos/v1/flex/empresas/${E}`]: json(ficha),
      [`/datos/v1/flex/empresas/${E}/lotes/${L}/clasificacion`]: () =>
        new Response(JSON.stringify(clasificacion(2, cerrado))),
      [`POST /datos/v1/flex/empresas/${E}/subgrupos/s1/cerrar`]: () => {
        cerrado = true;
        return new Response(
          JSON.stringify({
            rutaId: 'r1',
            nombre: 'Lote 01 · G1-A',
            paradas: [
              { orden: 1, envioId: 'e1', destinatario: 'Cliente 1', direccion: '1 Main St' },
              { orden: 2, envioId: 'e2', destinatario: 'Cliente 2', direccion: '2 Main St' },
            ],
            apartados: [],
          }),
          { status: 201 },
        );
      },
    });
    render(<PanelApp ruta={`/panel/business/${E}/sort/${L}`} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Cerrar bolsa' }));
    const ruta = await screen.findByTestId('clasificar-ruta');
    expect(ruta.textContent).toContain('Ruta creada con 2 paradas');
    expect([...ruta.querySelectorAll('li')].map((li) => li.textContent?.split(' · ')[0])).toEqual([
      'Cliente 1',
      'Cliente 2',
    ]);
    await waitFor(() => expect(screen.getByText('Cerrada')).toBeTruthy());
  });

  it('lo que quedó fuera de zona se mueve a una bolsa abierta desde la lista de apartados', async () => {
    const llamadas = servidor({
      '/datos/cuentas/yo': json({ usuario }),
      '/datos/mi-franquicia': json({ ruta: null }),
      [`/datos/v1/flex/empresas/${E}`]: json(ficha),
      [`/datos/v1/flex/empresas/${E}/lotes/${L}/clasificacion`]: json(clasificacion(0)),
      [`POST /datos/v1/flex/empresas/${E}/lotes/${L}/paquetes/p9/mover`]: json({
        ...clasificacion(0),
        fueraDeZona: [],
      }),
    });
    render(<PanelApp ruta={`/panel/business/${E}/sort/${L}`} />);
    const selector = await screen.findByRole('combobox', { name: 'Mover a bolsa… ETQ9' });
    await userEvent.selectOptions(selector, 's1');
    await waitFor(() => expect(screen.queryByText(/Fuera de zona/)).toBeNull());
    expect(llamadas.find((l) => l.url.endsWith('/mover'))!.cuerpo).toEqual({ subgrupoId: 's1' });
  });
});
