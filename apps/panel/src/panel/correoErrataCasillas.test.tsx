import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Campo } from './CampoClave';

/**
 * C-CORREO-ERRATA (30 nov 2026, todos los países): una cuenta real quedó con «gmsil.com» y nunca le
 * llegó un correo. Toda casilla de correo de la web, el panel y las apps avisa «¿Quisiste decir
 * …@gmail.com?» con un toque que lo corrige. La casilla común (`Campo`) lo trae por dentro; una
 * casilla suelta de correo lleva su `SugerenciaCorreo` al lado.
 */
function Casilla() {
  const [v, setV] = useState('');
  return <Campo etiqueta="Correo" tipo="email" casilla="correo" valor={v} cambiar={setV} />;
}

describe('C-CORREO-ERRATA en las casillas', () => {
  it('la casilla común avisa y un toque corrige el correo', async () => {
    render(<Casilla />);
    await userEvent.type(screen.getByLabelText('Correo'), 'pedro@gmsil.com');
    const aviso = await screen.findByTestId('sugerencia-correo');
    expect(aviso.textContent).toMatch(/gmail\.com/);
    await userEvent.click(aviso.querySelector('button') as HTMLButtonElement);
    expect((screen.getByLabelText('Correo') as HTMLInputElement).value).toBe('pedro@gmail.com');
    expect(screen.queryByTestId('sugerencia-correo')).toBeNull();
  });

  it('al ENTRAR (sugerencia apagada) un correo viejo con errata no se marca: se entra tal como quedó', async () => {
    function Entrar() {
      const [v, setV] = useState('');
      return (
        <>
          <Campo
            etiqueta="Correo"
            tipo="email"
            casilla="correo"
            valor={v}
            cambiar={setV}
            sugerencia={false}
          />
          <button type="button">Entrar</button>
        </>
      );
    }
    render(<Entrar />);
    await userEvent.type(screen.getByLabelText('Correo'), 'pedro@gmsil.com');
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(screen.queryByTestId('sugerencia-correo')).toBeNull();
    expect(screen.queryByText(/tiene un error/)).toBeNull();
  });

  it('ninguna casilla suelta de correo se queda sin el aviso', () => {
    const raiz = join(__dirname, '..', '..', '..', '..');
    const carpetas = ['apps/panel/src', 'apps/flex/src', 'packages/movil/src', 'apps/cliente/src'];
    carpetas.push('apps/repartidor/src', 'apps/restaurante/src');
    const archivos: string[] = [];
    const recorrer = (d: string) => {
      for (const n of readdirSync(d)) {
        const p = join(d, n);
        if (statSync(p).isDirectory()) recorrer(p);
        else if (/\.tsx$/.test(n) && !/\.test\./.test(n)) archivos.push(p);
      }
    };
    for (const c of carpetas) recorrer(join(raiz, c));
    const faltan: string[] = [];
    for (const a of archivos) {
      const lineas = readFileSync(a, 'utf8').split('\n');
      lineas.forEach((l, i) => {
        // Una <input type="email"> o un <TextInput keyboardType="email-address"> suelto, fuera de Campo.
        if (
          !/<input\b/.test(lineas.slice(Math.max(0, i - 3), i + 1).join(' ')) &&
          !/<TextInput\b/.test(lineas.slice(Math.max(0, i - 6), i + 1).join(' '))
        )
          return;
        if (!/type="email"|keyboardType="email-address"/.test(l)) return;
        const cerca = lineas.slice(i, i + 14).join('\n');
        // Un campo sin estado propio (defaultValue + onBlur) no puede corregirse con un toque:
        // ahí ataja el servidor (C-CORREO-ERRATA en dominioCorreo.ts) con su mensaje en la casilla.
        if (/defaultValue=/.test(cerca)) return;
        if (!/<SugerenciaCorreo\b/.test(cerca)) faltan.push(`${a.slice(raiz.length + 1)}:${i + 1}`);
      });
    }
    expect(faltan).toEqual([]);
  });
});
