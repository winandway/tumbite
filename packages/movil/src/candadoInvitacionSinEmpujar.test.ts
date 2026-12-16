import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * C-INVITACION-SIN-EMPUJAR (16 dic 2026, al poner al día la rama del registro fuera de zona) — todos los
 * países · Driver y la app de clientes. La invitación a ser Gerente de Zona llega un momento después de
 * abrir el inicio (lee la ciudad de la cuenta). Arriba de todo empujaba hacia abajo el deslizador de
 * conectarse de Driver y el buscador, los servicios y los restaurantes del cliente justo cuando la persona
 * los tocaba: el recorrido de la nube falló en sus cuatro tandas (deslizar no desconectaba, la oferta no
 * se veía). Por eso va DEBAJO de lo que se usa para trabajar o comprar. Rojo comprobado con la tarjeta
 * de vuelta en su lugar viejo.
 */
const raiz = join(import.meta.dirname, '..', '..', '..');
const leer = (r: string) => readFileSync(join(raiz, r), 'utf8');
const TARJETA = '<TarjetaInvitacionGerente';

describe('C-INVITACION-SIN-EMPUJAR', () => {
  it('Driver: la invitación va con los mensajes de abajo, después del saldo, nunca arriba', () => {
    const texto = leer('apps/repartidor/src/Inicio.tsx');
    const arriba = texto.slice(
      texto.indexOf('const arribaSinFranja'),
      texto.indexOf('const mensajesInicio'),
    );
    expect(arriba).not.toContain(TARJETA);
    const abajo = texto.slice(texto.indexOf('const mensajesInicio'));
    expect(abajo.indexOf(TARJETA)).toBeGreaterThan(abajo.indexOf('<SaldoInicio'));
    expect(texto.split(TARJETA)).toHaveLength(2);
  });

  it('clientes: la invitación va al pie de la lista, después de servicios y restaurantes', () => {
    const texto = leer('apps/cliente/src/Inicio.tsx');
    const cabecera = texto.slice(
      texto.indexOf('ListHeaderComponent='),
      texto.indexOf('ListFooterComponent='),
    );
    expect(cabecera).not.toContain(TARJETA);
    expect(texto.slice(texto.indexOf('ListFooterComponent='))).toContain(TARJETA);
    expect(texto.split(TARJETA)).toHaveLength(2);
  });
});
