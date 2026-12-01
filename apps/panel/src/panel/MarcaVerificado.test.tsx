import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MarcaVerificado } from './MarcaVerificado';

/**
 * C-CELULAR-VERIFICADO (1 dic 2026, orden de Richard) — todos los países. Junto a cada celular y cada
 * correo de una persona en el panel va UNA sola pieza: chulito verde «Verificado» si la cuenta lo
 * verificó (celular por código, correo por su enlace), marca gris «Sin verificar» si no, y nada si el
 * dato no se conoce (un ticket sin cuenta, un servidor de antes).
 */
describe('MarcaVerificado: la pieza única', () => {
  it('verificado: chulito verde con su nombre para el lector de pantalla', () => {
    render(<MarcaVerificado tipo="celular" verificado idioma="es" />);
    const m = screen.getByRole('img', { name: 'Celular verificado' });
    expect(m.className).toContain('marca-verificado-si');
    expect(m.textContent).toContain('Verificado');
  });

  it('sin verificar: marca gris «Sin verificar»', () => {
    render(<MarcaVerificado tipo="correo" verificado={false} idioma="es" />);
    const m = screen.getByRole('img', { name: 'Correo sin verificar' });
    expect(m.className).toContain('marca-verificado-no');
    expect(m.textContent).toContain('Sin verificar');
  });

  it('en inglés', () => {
    render(<MarcaVerificado tipo="celular" verificado={false} idioma="en" />);
    expect(screen.getByRole('img', { name: 'Phone not verified' }).textContent).toContain(
      'Not verified',
    );
  });

  it('dato desconocido (null o undefined): no pinta nada', () => {
    const a = render(<MarcaVerificado tipo="celular" verificado={null} idioma="es" />);
    expect(a.container.innerHTML).toBe('');
    const b = render(<MarcaVerificado tipo="correo" verificado={undefined} idioma="es" />);
    expect(b.container.innerHTML).toBe('');
  });
});

/**
 * Candado sobre el código: cada pantalla del panel que muestra el celular o el correo de una persona
 * usa la pieza única (directa, o por `VerDato` / `CabeceraFicha` con su marca). Si alguien quita la
 * marca de una de estas pantallas, esta prueba se pone en rojo.
 */
const PANTALLAS: { archivo: string; exige: RegExp[] }[] = [
  // La pieza que enmascara el teléfono y el correo: pinta la marca cuando le pasan el dato.
  { archivo: 'DatoProtegido.tsx', exige: [/<MarcaVerificado[\s\S]*?tipo=\{campo === 'telefono'/] },
  // La cabecera fija de las fichas de verificación (cara, nombre, correo y celular).
  {
    archivo: 'CabeceraFicha.tsx',
    exige: [/verificado=\{correoConfirmado\}/, /verificado=\{telefonoVerificado\}/],
  },
  // Fichas de repartidor, cliente y restaurante, y la lista de clientes.
  {
    archivo: 'SuperFichas.tsx',
    exige: [
      /verificado=\{r\.telefonoVerificado\}/,
      /verificado=\{r\.correoConfirmado\}/,
      /verificado=\{c\.telefonoVerificado\}/,
      /verificado=\{c\.correoConfirmado\}/,
      /verificado=\{r\.cuenta\.telefonoVerificado\}/,
      /verificado=\{r\.cuenta\.correoConfirmado\}/,
    ],
  },
  // La ficha de verificación: la cabecera y la línea de datos.
  {
    archivo: 'SuperKycFicha.tsx',
    exige: [
      /telefonoVerificado=\{p\.telefonoVerificado\}/,
      /correoConfirmado=\{p\.correoConfirmado\}/,
    ],
  },
  // La bandeja de verificaciones.
  { archivo: 'SuperKyc.tsx', exige: [/<MarcaVerificado[\s\S]*?s\.correoConfirmado/] },
  // La ficha de verificación de un negocio (el celular del dueño).
  { archivo: 'FichaNegocioKyc.tsx', exige: [/verificado=\{n\.dueno\.telefonoVerificado\}/] },
  // Gerentes de Zona.
  { archivo: 'SuperGerentesZona.tsx', exige: [/verificado=\{g\.telefonoVerificado\}/] },
  // Tickets de soporte.
  {
    archivo: 'Superadmin.tsx',
    exige: [/verificado=\{x\.telefonoVerificado\}/, /verificado=\{x\.correoConfirmado\}/],
  },
  // Emergencias de viajes (pasajero o conductor).
  { archivo: 'SuperViajes.tsx', exige: [/<MarcaVerificado[\s\S]*?e\.telefonoVerificado/] },
  // Clientes de la prueba piloto (En vivo).
  { archivo: 'EnVivo.tsx', exige: [/verificado=\{c\.telefonoVerificado\}/] },
  // Soporte: la conversación de Camila (celular y correo de la cuenta de la persona).
  {
    archivo: 'SuperCamila.tsx',
    exige: [
      /verificado=\{hilo\.cuenta\.telefonoVerificado\}/,
      /verificado=\{hilo\.cuenta\.correoConfirmado\}/,
    ],
  },
  // Soporte: los fallos que reportó la gente (el contacto que dejó).
  {
    archivo: 'SuperCamilaFallos.tsx',
    exige: [
      /verificado=\{r\.contacto\.correoConfirmado\}/,
      /verificado=\{r\.contacto\.telefonoVerificado\}/,
    ],
  },
];

describe('C-CELULAR-VERIFICADO: las pantallas con el celular de una persona usan la marca', () => {
  for (const p of PANTALLAS) {
    it(p.archivo, () => {
      const codigo = readFileSync(join(__dirname, p.archivo), 'utf8');
      for (const patron of p.exige) expect(codigo).toMatch(patron);
    });
  }
});
