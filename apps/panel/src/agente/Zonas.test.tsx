import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

/**
 * C-GERENTE-DOS-ZONAS en el panel: el selector solo aparece con dos zonas o más; «Todas mis zonas»
 * lee cada zona con SU cabecera, suma lo que se suma y muestra la caja una sola vez (es de la persona).
 */
const llamadas: { ruta: string; zona: string | null | undefined }[] = [];
let fondoBs: { disponible: number; cargado: number } | undefined;
vi.mock('./zonaPanel', () => ({
  pedir: vi.fn(async (_m: string, ruta: string, _c: unknown, extra?: { zona?: string | null }) => {
    llamadas.push({ ruta, zona: extra?.zona });
    const uno = extra?.zona === 'Z1';
    if (ruta.endsWith('/team'))
      return {
        equipo: {
          codigo: uno ? 'EJEMPLO01' : 'EJEMPLO02',
          contadores: { registrados: uno ? 5 : 3, conectados: uno ? 2 : 1, trabajando: 1 },
        },
      };
    return {
      retiros: uno ? [{ estado: 'pendiente' }, { estado: 'pagado' }] : [{ estado: 'pendiente' }],
      caja: { enMano: 2500, ...(fondoBs ? { fondoBs } : {}) },
    };
  }),
}));

const { SelectorZona, TodasLasZonas } = await import('./Zonas');
const ZONAS = [
  { id: 'Z1', nombre: 'Ciudad Uno' },
  { id: 'Z2', nombre: 'Ciudad Dos' },
];

afterEach(() => {
  cleanup();
  llamadas.length = 0;
  fondoBs = undefined;
});

describe('C-GERENTE-DOS-ZONAS · panel', () => {
  it('con una sola zona no hay selector; con dos, ofrece cada zona y «Todas mis zonas»', async () => {
    const { rerender } = render(
      <SelectorZona idioma="es" zonas={[ZONAS[0]!]} valor="Z1" alCambiar={() => undefined} />,
    );
    expect(screen.queryByTestId('agente-selector-zona')).toBeNull();
    const cambiar = vi.fn();
    rerender(<SelectorZona idioma="es" zonas={ZONAS} valor="Z1" alCambiar={cambiar} />);
    const lista = screen.getByRole('combobox', { name: 'Zona' });
    expect(
      within(lista)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['Ciudad Uno', 'Ciudad Dos', 'Todas mis zonas']);
    await userEvent.selectOptions(lista, 'todas');
    expect(cambiar).toHaveBeenCalledWith('todas');
  });

  it('«Todas mis zonas» lee cada zona con la suya, suma y muestra la caja una vez', async () => {
    const abrir = vi.fn();
    render(<TodasLasZonas idioma="es" zonas={ZONAS} alAbrir={abrir} />);
    const total = await screen.findByTestId('agente-zonas-total');
    expect(
      within(total)
        .getAllByRole('cell')
        .map((c) => c.textContent),
    ).toEqual(['Total', '8', '3', '2', '2', '']);
    expect(new Set(llamadas.map((l) => l.zona))).toEqual(new Set(['Z1', 'Z2']));
    expect(screen.getAllByText('Dinero de Divoox en tu mano')).toHaveLength(1);
    await userEvent.click(
      within(screen.getByTestId('agente-zona-Z2')).getByRole('button', { name: 'Abrir' }),
    );
    expect(abrir).toHaveBeenCalledWith('Z2');
  });

  it('C-CAJA-EN-MANO-UNA-CAJA: con fondo en bolívares, la caja dice ese fondo; sin él, los dólares', async () => {
    const { container, unmount } = render(
      <TodasLasZonas idioma="es" zonas={ZONAS} alAbrir={() => undefined} />,
    );
    await screen.findByTestId('agente-zonas-total');
    expect(container.querySelector('.agente-en-mano strong')?.textContent).toMatch(/25[.,]00/);
    unmount();
    fondoBs = { disponible: 300_000, cargado: 1_000_000 };
    const otro = render(<TodasLasZonas idioma="es" zonas={ZONAS} alAbrir={() => undefined} />);
    await screen.findByTestId('agente-zonas-total');
    const texto = otro.container.querySelector('.agente-en-mano strong')?.textContent ?? '';
    expect(texto).toMatch(/Bs/);
    expect(texto).toMatch(/3[.,]?000/);
  });
});
