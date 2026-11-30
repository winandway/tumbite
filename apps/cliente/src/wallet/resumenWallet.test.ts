import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { resumenWallet } from './resumenWallet';

const raiz = join(__dirname, '..', '..', '..', '..');
const leer = (r: string) => readFileSync(join(raiz, r), 'utf8');

describe('C-WALLET-SALDO: el cliente ve sus 5 $ de bienvenida en Wallet', () => {
  const bienvenida = {
    habilitado: true,
    disponible: 500,
    regalo: 500,
    prepago: 0,
    proximoVence: { monto: 500, venceEn: '2026-12-30 15:00:00' },
    moneda: 'USD',
    movimientos: [{ id: 'm1', monto: 500, concepto: 'regalo', creadoEn: '2026-11-30 15:00:00' }],
  };

  it('muestra el total, que es regalo, cuándo vence y el movimiento', () => {
    const r = resumenWallet(bienvenida, 'es');
    expect(r?.mostrar).toBe(true);
    expect(r?.total).toMatch(/5[.,]00/);
    expect(r?.detalle).toMatch(/de regalo/);
    expect(r?.vence).toMatch(/vence el 30 dic/);
    expect(r?.movimientos[0]).toMatchObject({ texto: 'Regalo de Divoox', entra: true });
    expect(r?.movimientos[0]?.monto?.startsWith('+')).toBe(true);
  });

  it('la fecha es la del teléfono, no la del servidor (como el aviso del regalo)', () => {
    const r = resumenWallet(
      { ...bienvenida, proximoVence: { monto: 500, venceEn: '2026-12-30 02:45:42' } },
      'es',
    );
    const local = new Date('2026-12-30T02:45:42Z').getDate();
    expect(r?.vence).toContain(`vence el ${local} dic`);
  });

  it('en inglés también', () => {
    const r = resumenWallet(bienvenida, 'en');
    expect(r?.vence).toMatch(/expires on Dec 30/);
    expect(r?.movimientos[0]?.texto).toBe('Gift from Divoox');
  });

  it('un pago de viaje sale con signo menos y sin verde', () => {
    const r = resumenWallet(
      {
        ...bienvenida,
        disponible: 200,
        movimientos: [
          { id: 'm2', monto: -300, concepto: 'uso_viaje', creadoEn: '2026-12-01 10:00:00' },
        ],
      },
      'es',
    );
    expect(r?.movimientos[0]).toMatchObject({ texto: 'Pago de un viaje', entra: false });
    expect(r?.movimientos[0]?.monto?.startsWith('−')).toBe(true);
  });

  it('país sin saldo y sin nada: no se muestra la tarjeta', () => {
    const r = resumenWallet(
      {
        ...bienvenida,
        habilitado: false,
        disponible: 0,
        regalo: 0,
        proximoVence: null,
        movimientos: [],
      },
      'es',
    );
    expect(r?.mostrar).toBe(false);
  });

  it('la pestaña Wallet lleva a la pantalla del saldo, no a las tarjetas de regalo', () => {
    for (const f of [
      'apps/cliente/src/Inicio.tsx',
      'apps/cliente/src/app/restaurants.tsx',
      'apps/cliente/src/app/account.tsx',
      'apps/cliente/src/app/rides.tsx',
      'apps/cliente/src/app/orders.tsx',
      'apps/cliente/src/app/favorites.tsx',
    ])
      expect(leer(f), f).toContain("if (p === 'wallet') return router.push('/wallet');");
    expect(leer('apps/cliente/src/app/wallet.tsx')).toContain("'/datos/cliente/saldo-divoox'");
  });

  it('Tarjetas de regalo nunca dice «muy pronto»', () => {
    expect(leer('apps/cliente/src/app/gift-cards.tsx')).not.toMatch(/muy pronto|very soon/i);
  });
});
