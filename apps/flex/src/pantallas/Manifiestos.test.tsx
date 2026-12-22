import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PanelApp } from '../../../panel/src/panel/PanelApp';

/**
 * C-FLEX-MANIFIESTO en el panel (21 dic 2026, importadora de China) — todos los países. El manifiesto abierto
 * suma los paquetes de una importación entera; el que va en camino se recibe escaneando y dice al
 * instante si el paquete llegó, ya estaba o sobra.
 */
const E = '11111111-2222-3333-4444-555555555555';
const M = '99999999-8888-7777-6666-555555555555';
const ficha = {
  empresa: {
    id: E,
    nombre: 'Importadora',
    razonSocial: '',
    pais: 'VE',
    moneda: 'USD',
    estado: 'activa',
  },
  rol: 'dueno',
  permisos: ['empresa.ver', 'envios.ver', 'envios.crear', 'lotes.gestionar'],
  resumen: {},
};
const manifiesto = (estado: string, recibidos = 0) => ({
  manifiesto: {
    id: M,
    tipo: 'origen',
    nombre: 'Contenedor 12',
    centroOrigenId: null,
    centroDestinoId: 'c1',
    centroOrigen: null,
    centroDestino: 'Centro Valencia',
    referenciaCarga: 'MSKU1234567',
    transportista: '',
    bultos: 0,
    estado,
    enviadoEn: null,
    recibidoEn: null,
    creadoEn: '2026-12-21 10:00:00',
    total: 2,
    recibidos,
    faltan: 2 - recibidos,
    sobrantes: 0,
  },
  faltan: [1, 2].slice(recibidos).map((n) => ({
    codigoSeguimiento: `DX-${n}`,
    codigoEtiqueta: `DVX000000000${n}`,
    bulto: 'S-1',
    destinatario: `Cliente ${n}`,
    referenciaExterna: null,
  })),
  sobrantes: [],
});

type Ll = { url: string; metodo: string; cuerpo: unknown };
function servidor(estado: string) {
  const ll: Ll[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const metodo = init?.method ?? 'GET';
    const cuerpo = typeof init?.body === 'string' ? JSON.parse(init.body) : init?.body;
    ll.push({ url, metodo, cuerpo });
    const r = (d: unknown, s = 200) => new Response(JSON.stringify(d), { status: s });
    const ruta = url.split('?')[0]!;
    if (ruta.endsWith('/datos/cuentas/yo'))
      return r({
        usuario: {
          id: 'u1',
          nombre: 'Dora',
          correo: 'd@ejemplo.com',
          rol: 'cliente',
          idioma: 'es',
        },
      });
    if (ruta.endsWith('/datos/cuentas/telefono')) return r({ puerta: null });
    if (ruta.endsWith('/datos/mi-franquicia')) return r({ ruta: null });
    if (ruta.endsWith(`/empresas/${E}`)) return r(ficha);
    if (ruta.endsWith('/importaciones'))
      return r({
        importaciones: [
          { id: 'imp1', nombreArchivo: 'china.csv', procesadas: 2, estado: 'terminada' },
        ],
      });
    if (ruta.endsWith(`/manifiestos/${M}/paquetes`) && metodo === 'POST')
      return r({ agregados: 2, total: 2, recibidos: 0, faltan: 2, sobrantes: 0 });
    if (ruta.endsWith('/ubicacion-lote')) {
      const despues = (cuerpo as { despues: number }).despues;
      const enlace = (n: number) => ({
        codigoSeguimiento: `DX-${n}`,
        destinatario: `Cliente ${n}`,
        url: `https://divoox.com/deliver/codigo${n}`,
        mensaje: `Hola Cliente ${n}`,
        whatsapp: null,
      });
      return despues === 0
        ? r({ procesados: 1, avisados: 1, enlaces: [enlace(1)], siguiente: 7 })
        : r({ procesados: 1, avisados: 0, enlaces: [enlace(2)], siguiente: null });
    }
    if (ruta.endsWith(`/manifiestos/${M}/recibir`))
      return r({
        resultado: 'recibido',
        codigo: 'DVX0000000001',
        paquete: { codigoSeguimiento: 'DX-1', destinatario: 'Cliente 1', bulto: 'S-1' },
        total: 2,
        recibidos: 1,
        faltan: 1,
        sobrantes: 0,
      });
    if (ruta.endsWith(`/manifiestos/${M}`)) return r(manifiesto(estado));
    return r({}, 404);
  });
  return ll;
}

describe('C-FLEX-MANIFIESTO · panel de la empresa', () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('tumbite.idioma', 'es');
  });
  afterEach(() => vi.unstubAllGlobals());

  it('abierto: suma los paquetes de una importación entera', async () => {
    const ll = servidor('abierto');
    const u = userEvent.setup();
    render(<PanelApp ruta={`/panel/business/${E}/manifests/${M}`} />);
    await u.selectOptions(await screen.findByLabelText('De una importación'), 'imp1');
    await u.type(screen.getByLabelText('Bulto o saco (opcional)'), 'S-1');
    await u.click(screen.getByRole('button', { name: 'Agregar los paquetes de esa importación' }));
    expect(await screen.findByText('Se agregaron 2 paquetes.')).toBeInTheDocument();
    const post = ll.find((x) => x.metodo === 'POST' && x.url.endsWith('/paquetes'))!;
    expect(post.cuerpo).toEqual({ importacionId: 'imp1', bulto: 'S-1' });
    expect(
      screen.getByRole('button', { name: 'Marcar Contenedor 12 como enviado' }),
    ).toBeInTheDocument();
  });

  it('en camino: escanear dice «Recibido» y actualiza la cuenta', async () => {
    const ll = servidor('en_camino');
    const u = userEvent.setup();
    render(<PanelApp ruta={`/panel/business/${E}/manifests/${M}`} />);
    const casilla = await screen.findByLabelText('Código de la etiqueta');
    await u.type(casilla, 'dvx:DVX0000000001{Enter}');
    expect(await screen.findByTestId('ultimo-escaneo')).toHaveTextContent('Recibido');
    expect(screen.getByTestId('conteo-manifiesto')).toHaveTextContent('1 recibido · 1 falta');
    expect(ll.find((x) => x.url.endsWith('/recibir'))?.cuerpo).toEqual({
      codigo: 'dvx:DVX0000000001',
    });
    expect(casilla).toHaveValue('');
  });

  it('al escanear, el paquete sale de «Faltan» sin recargar la página', async () => {
    servidor('en_camino');
    const u = userEvent.setup();
    render(<PanelApp ruta={`/panel/business/${E}/manifests/${M}`} />);
    const lista = await screen.findByTestId('faltan');
    expect(lista).toHaveTextContent('DX-1');
    await u.type(screen.getByLabelText('Código de la etiqueta'), 'DVX0000000001{Enter}');
    expect(await screen.findByTestId('ultimo-escaneo')).toHaveTextContent('Recibido');
    expect(screen.getByTestId('faltan')).not.toHaveTextContent('DX-1');
    expect(screen.getByTestId('faltan')).toHaveTextContent('DX-2');
  });

  it('pide la ubicación a todo el manifiesto por tandas y deja bajar los enlaces', async () => {
    const ll = servidor('en_camino');
    const u = userEvent.setup();
    render(<PanelApp ruta={`/panel/business/${E}/manifests/${M}`} />);
    await u.click(
      await screen.findByRole('button', { name: 'Pedir la ubicación a quienes reciben' }),
    );
    expect(await screen.findByText(/Listo: 2 enlaces, 1 aviso enviado\./)).toBeInTheDocument();
    const tandas = ll.filter((x) => x.url.endsWith('/ubicacion-lote'));
    expect(tandas.map((x) => x.cuerpo)).toEqual([
      { manifiestoId: M, despues: 0 },
      { manifiestoId: M, despues: 7 },
    ]);
    expect(
      screen.getByRole('button', { name: 'Bajar los enlaces para WhatsApp (CSV)' }),
    ).toBeInTheDocument();
  });
});
