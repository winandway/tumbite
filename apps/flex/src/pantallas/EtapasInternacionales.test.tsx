import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TEXTOS_FLEX } from './textos';
import { EtapasPorCsv, MarcarEtapa, filasEtapasCsv } from './EtapasInternacionales';
import type { Contexto } from './PanelEmpresa';

/**
 * C-FLEX-ETAPAS-INTERNACIONALES en el panel (21 dic 2026) — todos los países. La empresa marca una
 * etapa a todo el manifiesto y sube un CSV con etapas y fotos del producto.
 */
const E = '11111111-2222-3333-4444-555555555555';
const ctx: Contexto = {
  empresa: {
    id: E,
    nombre: 'Importadora',
    razonSocial: '',
    pais: 'VE',
    moneda: 'USD',
    estado: 'activa',
  },
  rol: 'dueno',
  permisos: ['empresa.ver', 'envios.ver', 'envios.crear', 'paquetes.eventos', 'lotes.gestionar'],
  idioma: 'es',
  t: TEXTOS_FLEX.es,
  raiz: `/panel/business/${E}`,
  recargar: () => undefined,
};

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

function servidor() {
  const ll: { url: string; cuerpo: Record<string, unknown> }[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const cuerpo = typeof init?.body === 'string' ? JSON.parse(init.body) : {};
    ll.push({ url, cuerpo });
    const r = (d: unknown) => new Response(JSON.stringify(d), { status: 200 });
    if (url.endsWith('/etapas'))
      return r({
        marcados: (cuerpo.codigos as unknown[] | undefined)?.length ?? 1200,
        yaEstaban: 0,
        noEncontrados: [],
      });
    if (url.endsWith('/fotos-producto/enlaces'))
      return r({ resultados: (cuerpo.filas as unknown[]).map(() => ({ ok: true })) });
    return r({});
  });
  return ll;
}

describe('C-FLEX-ETAPAS-INTERNACIONALES · panel', () => {
  it('marca «En aduana» a todo el manifiesto con su ciudad', async () => {
    const ll = servidor();
    render(<MarcarEtapa ctx={ctx} fuente={{ manifiestoId: 'm1' }} />);
    await userEvent.selectOptions(screen.getByLabelText('Etapa'), 'aduana_entrada');
    await userEvent.type(screen.getByLabelText('Ciudad (opcional)'), 'La Guaira');
    await userEvent.click(
      screen.getByRole('button', { name: 'Marcar la etapa a todos los paquetes' }),
    );
    expect(await screen.findByText(/1\.?200 paquetes marcados/)).toBeInTheDocument();
    expect(ll.find((x) => x.url.endsWith('/etapas'))?.cuerpo).toEqual({
      manifiestoId: 'm1',
      etapa: 'aduana_entrada',
      ciudad: 'La Guaira',
    });
  });

  it('el CSV agrupa por etapa y manda las fotos aparte', async () => {
    const ll = servidor();
    render(<EtapasPorCsv ctx={ctx} />);
    const csv = [
      'codigo,etapa,fecha,ciudad,foto_url',
      'DX-1,origen_recibido,2026-12-18,Yiwu,https://fotos.ejemplo.com/1.jpg',
      'DX-2,origen_recibido,2026-12-18,Yiwu,',
      'SC-3,aduana_entrada,,,',
    ].join('\n');
    await userEvent.upload(
      screen.getByLabelText('Elegir el CSV'),
      new File([csv], 'etapas.csv', { type: 'text/csv' }),
    );
    expect(await screen.findByText(/3 etapas marcadas y 1 foto guardada/)).toBeInTheDocument();
    const etapas = ll.filter((x) => x.url.endsWith('/etapas')).map((x) => x.cuerpo);
    expect(etapas).toEqual([
      { etapa: 'origen_recibido', codigos: ['DX-1', 'DX-2'], fecha: '2026-12-18', ciudad: 'Yiwu' },
      { etapa: 'aduana_entrada', codigos: ['SC-3'] },
    ]);
    expect(ll.find((x) => x.url.endsWith('/enlaces'))?.cuerpo).toEqual({
      filas: [{ codigo: 'DX-1', url: 'https://fotos.ejemplo.com/1.jpg' }],
    });
  });

  it('lee los nombres de columna en español o en inglés y deja fuera las etapas desconocidas', () => {
    expect(filasEtapasCsv('tracking,stage\nDX-9,LLEGADA_PAIS\nDX-8,en_la_luna')).toEqual([
      { codigo: 'DX-9', etapa: 'llegada_pais', fecha: '', ciudad: '', foto: '' },
    ]);
  });
});
