import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IDIOMAS_FLEX } from '@tumbite/compartido';
import { SelectorIdioma } from './SelectorIdioma';

describe('selector de idioma estilo Amazon', () => {
  it('botón con bandera y código; ventanita con opciones de círculo', async () => {
    const cambiar = vi.fn();
    render(<SelectorIdioma idioma="es" cambiar={cambiar} />);
    const boton = screen.getByRole('button', { name: 'ES · Cambiar idioma' });
    expect(boton).toHaveTextContent('🇪🇸 ES');
    expect(boton).toHaveTextContent('▾');
    await userEvent.click(boton);
    expect(screen.getByText('Cambiar idioma', { selector: 'p' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /español - ES/ })).toBeChecked();
    await userEvent.click(screen.getByRole('radio', { name: /English - EN/ }));
    expect(cambiar).toHaveBeenCalledWith('en');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('la bandera del español es la de España, nunca la de México', () => {
    render(<SelectorIdioma idioma="es" cambiar={() => {}} />);
    expect(screen.getByRole('button')).not.toHaveTextContent('🇲🇽');
  });

  it('se cierra con Escape', async () => {
    render(<SelectorIdioma idioma="en" cambiar={() => {}} />);
    await userEvent.click(screen.getByRole('button', { name: /Change language/ }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('sin opciones, el resto del sitio sigue con sus dos idiomas', async () => {
    render(<SelectorIdioma idioma="en" cambiar={() => {}} />);
    await userEvent.click(screen.getByRole('button'));
    expect(screen.getAllByRole('radio')).toHaveLength(2);
    expect(screen.queryByRole('radio', { name: /中文/ })).toBeNull();
  });

  // C-FLEX-IDIOMA-CHINO: el panel de empresas de Divoox Flex ofrece un tercer idioma, el chino.
  it('el panel de empresas ofrece inglés, español y chino, una opción por línea', async () => {
    const cambiar = vi.fn();
    render(<SelectorIdioma idioma="zh" cambiar={cambiar} opciones={IDIOMAS_FLEX} />);
    const boton = screen.getByRole('button', { name: 'ZH · 切换语言' });
    expect(boton).toHaveTextContent('🇨🇳 ZH');
    await userEvent.click(boton);
    expect(screen.getByText('切换语言', { selector: 'p' })).toBeInTheDocument();
    const radios = screen.getAllByRole('radio');
    expect(radios.map((r) => r.closest('label')?.textContent?.trim())).toEqual([
      '🇺🇸 English - EN',
      '🇪🇸 español - ES',
      '🇨🇳 中文 (简体) - ZH',
    ]);
    expect(screen.getByRole('radio', { name: /中文 \(简体\) - ZH/ })).toBeChecked();
    await userEvent.click(screen.getByRole('radio', { name: /español - ES/ }));
    expect(cambiar).toHaveBeenCalledWith('es');
  });
});
