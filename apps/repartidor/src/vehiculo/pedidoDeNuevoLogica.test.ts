import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { avisoDeFalta, primeraFalta } from '../piezas/queTeFaltaLogica';
import { leFaltaDelRegistro } from '../piezas/ayudaRecargaLogica';
import { nombreDeLoPedido, pedidoAbierto, piezaDelToque } from './pedidoDeNuevoLogica';

/**
 * C-PEDIDO-SE-SUBE (26 dic 2026) — todos los países. En Driver, el aviso y la tarjeta de lo que se pidió
 * otra vez abren directo esa foto, en cualquier vehículo.
 */
const CLAVES = [
  'seguro',
  'registro',
  'vehiculo',
  'foto_frente',
  'foto_placa',
  'foto_interior',
  'foto_equipo_frio',
  'permiso_sanitario',
];
const falta = (claves: string[], extra = {}) => ({
  clave: 'vehiculo_rechazado',
  quien: 'opcional' as const,
  vehiculoId: 'v1',
  vehiculoTipo: 'motocarro',
  motivo: 'Mándanos otra vez la foto de la placa: borrosa.',
  noFrena: true,
  pedido: { clave: claves[0] ?? '', claves },
  ...extra,
});

describe('C-PEDIDO-SE-SUBE en Driver', () => {
  it('el aviso de cada pieza abre esa pieza de primera', () => {
    for (const c of CLAVES) {
      expect(piezaDelToque({ tipo: 'papeles_vehiculo', documento: c })).toBe(c);
      const p = pedidoAbierto([{ clave: 'cara', quien: 'conductor' }, falta(CLAVES)], c);
      expect(p?.vehiculoId).toBe('v1');
      expect(p?.claves[0]).toBe(c);
      expect(p?.claves).toHaveLength(CLAVES.length);
    }
    expect(piezaDelToque({ tipo: 'papeles', documento: 'cedula' })).toBeNull();
    expect(pedidoAbierto([{ clave: 'cara', quien: 'conductor' }], 'seguro')).toBeNull();
    expect(pedidoAbierto(null)).toBeNull();
  });

  it('la tarjeta dice el motivo, lleva a mandarlo y no habla de corregir el vehículo', () => {
    for (const i of ['es', 'en'] as const) {
      const a = avisoDeFalta(falta(['foto_placa']), i);
      expect(a?.accion).toBe('pedido');
      expect(a?.detalle).toContain('borrosa');
      expect(a?.titulo).not.toMatch(/corregir|fix/i);
    }
    expect(primeraFalta([falta(['seguro'])], 'es')?.aviso.accion).toBe('pedido');
  });

  it('a quien ya trabaja no le dice que termine su registro', () => {
    expect(leFaltaDelRegistro([falta(['seguro'])])).toBe(false);
    // En pausa sí: ahí no puede conectarse hasta mandarlo.
    expect(
      leFaltaDelRegistro([falta(['seguro'], { quien: 'conductor', noFrena: undefined })]),
    ).toBe(true);
    expect(leFaltaDelRegistro([{ clave: 'cara', quien: 'conductor' }])).toBe(true);
  });

  it('ninguna fila sale con la clave cruda', () => {
    for (const c of CLAVES)
      for (const i of ['es', 'en'] as const)
        for (const v of [
          { tipo: 'carro', carroceria: 'camion_mudanza' },
          { tipo: 'moto', carroceria: 'motocarro' },
          { tipo: 'scooter' },
        ])
          expect(nombreDeLoPedido(c, v, 'VE', {}, i)).not.toMatch(/_|^[a-z]/);
    expect(
      nombreDeLoPedido(
        'foto_interior',
        { tipo: 'carro', carroceria: 'camion_350' },
        'US',
        {},
        'es',
      ),
    ).toBe('Foto del cajón de carga');
  });

  it('el inicio usa la pantalla de lo pedido desde el aviso y desde la tarjeta', () => {
    const inicio = readFileSync(join(__dirname, '..', 'Inicio.tsx'), 'utf8');
    const toque = inicio.slice(
      inicio.indexOf('const alTocarAviso = useCallback('),
      inicio.indexOf('useToqueAviso(alTocarAviso);'),
    );
    expect(toque).toMatch(/pedidoAbierto\(f, pieza\)[\s\S]{0,120}setVista\('pedidoDeNuevo'\)/);
    expect(inicio).toMatch(/case 'pedido': \{[\s\S]{0,160}setVista\('pedidoDeNuevo'\)/);
    expect(inicio).toMatch(/vista === 'pedidoDeNuevo' && pedidoDe/);
  });
});
