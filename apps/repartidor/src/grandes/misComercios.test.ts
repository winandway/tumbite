import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { type ComercioEquipo, estadoComercio } from './misComerciosTextos';

/**
 * C-MIS-COMERCIOS (1 dic 2026) — todos los países. «Mis comercios» en «Mi equipo» del Gerente de Zona
 * (Driver en el celular y en la web): el estado en una línea, la ficha única de lo que falta, el chulito
 * del teléfono verificado y WhatsApp y Llamar.
 */
const base: ComercioEquipo = {
  usuarioId: 'u1',
  nombre: 'Villa Ejemplo',
  telefono: '+584121112233',
  telefonoVerificado: true,
  tienda: { id: 'r1', nombre: 'Villa Ejemplo', estado: 'pendiente', tipo: 'tienda' },
  productos: 0,
  pedidos: 0,
  saldo: { disponible: 1500, moneda: 'USD', sinSaldo: false },
  faltan: [{ clave: 'sin_productos', quien: 'comercio' }],
};

describe('C-MIS-COMERCIOS en Driver', () => {
  it('el estado dice aprobado o en revisión, productos, saldo y primer pedido', () => {
    expect(estadoComercio(base, 'es')).toEqual([
      'En revisión',
      'Sin productos',
      expect.stringMatching(/^Saldo .*15/),
      'Sin primer pedido',
    ]);
    expect(
      estadoComercio(
        { ...base, tienda: { ...base.tienda!, estado: 'aprobado' }, productos: 1, pedidos: 2 },
        'en',
      ),
    ).toEqual(['Approved', '1 product', expect.stringMatching(/^Balance /), 'Has received orders']);
    expect(estadoComercio({ ...base, tienda: null }, 'es')).toEqual(['Sin comercio creado']);
  });

  it('la pantalla usa la ficha única, el chulito, WhatsApp con el mensaje y Llamar', () => {
    const s = readFileSync(join(import.meta.dirname, 'MisComercios.tsx'), 'utf8');
    expect(s).toContain('fichaComercio(f.clave, idioma)');
    expect(s).toContain('mensajeComercio(');
    expect(s).toContain('testID={`comercio-verificado-${c.usuarioId}`}');
    expect(s).toContain('testID={`comercio-whatsapp-${c.usuarioId}`}');
    expect(s).toContain('testID={`comercio-llamar-${c.usuarioId}`}');
    const equipo = readFileSync(join(import.meta.dirname, 'EquipoDelLider.tsx'), 'utf8');
    expect(equipo).toContain('<MisComercios comercios={equipo.comercios} idioma={idioma} />');
  });
});
