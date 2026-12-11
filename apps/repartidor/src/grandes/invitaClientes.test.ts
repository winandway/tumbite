import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * C-REFERIDOS-CLIENTES-CONDUCTOR (8 dic 2026, orden de Richard) — todos los países. «Invita a tus
 * clientes» en Driver: el enlace y el QR del conductor para sus pasajeros, «Compartir por WhatsApp»,
 * cuántos clientes trajo y cuánto lleva ganado, con los números del programa de SU ciudad (nunca fijos
 * en la app). La fila de «Cuenta» solo aparece con el programa encendido (C-SOLO-LO-TERMINADO).
 */
const leer = (...p: string[]) => readFileSync(join(import.meta.dirname, ...p), 'utf8');

describe('C-REFERIDOS-CLIENTES-CONDUCTOR en Driver', () => {
  const s = leer('InvitaClientes.tsx');
  /** Solo el código y los textos (sin los comentarios que explican la regla). */
  const codigo = s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  it('lee su programa del servidor y comparte su enlace por WhatsApp y con el QR', () => {
    expect(s).toMatch(/'\/datos\/repartidor\/clientes'/);
    expect(s).toMatch(/<CodigoQR texto=\{datos\.enlace\}/);
    expect(s).toMatch(/https:\/\/wa\.me\/\?text=\$\{encodeURIComponent\(mensaje\)\}/);
    expect(s).toMatch(/whatsapp: 'Compartir por WhatsApp'/);
    expect(s).toMatch(/whatsapp: 'Share on WhatsApp'/);
  });
  it('el porcentaje y el mínimo salen de los datos; sin meses ni tope en la pantalla (solo en los términos)', () => {
    expect(s).toMatch(/t\.explica\(datos\.porcentaje\)/);
    expect(s).toMatch(/t\.saldo\(dinero\(datos\.minimo\)\)/);
    expect(codigo).not.toMatch(
      /\d+ ?%|15 ?USD|meses|months|topeMes|Hasta .* al mes|Up to .* a month/,
    );
    expect(s).toMatch(/\/docs\/drivers\/invite-your-riders/);
  });
  it('cero SMS: se comparte por WhatsApp o el menú del celular, nunca un mensaje de texto de Divoox', () => {
    expect(codigo).not.toMatch(/sms:|\/datos\/[a-z/-]*sms/i);
  });
  it('la fila de «Cuenta» solo aparece con el programa encendido', () => {
    const cuenta = leer('..', 'rediseno', 'CuentaDriver.tsx');
    expect(cuenta).toMatch(/\{invitaClientes \? \(\s*<FilaDriver/);
    expect(cuenta).toMatch(/alIr\('invitaClientes'\)/);
    const inicio = leer('..', 'Inicio.tsx');
    expect(inicio).toMatch(/invitaClientes=\{invitaClientesActivo\}/);
    expect(inicio).toMatch(/vista === 'invitaClientes'/);
    expect(s).toMatch(/setActivo\(Boolean\(d\.activo\)\)/);
  });
});
