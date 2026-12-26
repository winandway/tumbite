import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { casosSoporteAyuda } from './casosSoporte';
import { CAPTURAS_AYUDA } from './guias';
import { soporteTickets } from './soporteTickets';
import { capturasSinGuion, guionSacaCaptura } from './guionCapturas';

const RAIZ = join(import.meta.dirname, '..', '..', '..', '..');

function textos(dir: string, acc: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) textos(p, acc);
    else if (/\.(mjs|js|ts)$/.test(n)) acc.push(readFileSync(p, 'utf8'));
  }
  return acc;
}

/**
 * Capturas que ya estaban en la ayuda el 6 dic 2026 sin un guion que se pueda encontrar. Esta lista
 * SOLO se achica: cuando una de ellas gana su guion, se borra de aquí (la prueba lo exige). Ninguna
 * captura nueva entra aquí: va con su guion en el mismo cambio.
 */
const SIN_GUION_ANTERIORES: readonly string[] = [
  'agentes-agente-caja-en.webp',
  'agentes-agente-caja-es.webp',
  'agentes-agente-entrar-en.webp',
  'agentes-agente-entrar-es.webp',
  'agentes-super-bienvenida-en.webp',
  'agentes-super-bienvenida-es.webp',
  'agentes-super-caja-en.webp',
  'agentes-super-caja-es.webp',
  'agentes-super-ciudad-en.webp',
  'agentes-super-ciudad-es.webp',
  'agentes-super-conciliacion-en.webp',
  'agentes-super-conciliacion-es.webp',
  'agentes-super-fondo-en.webp',
  'agentes-super-fondo-es.webp',
  'agentes-super-nombrar-en.webp',
  'agentes-super-nombrar-es.webp',
  'banners-editor-en.webp',
  'banners-editor-es.webp',
  'banners-lista-en.webp',
  'banners-lista-es.webp',
  'camila-fallo-caso-en.webp',
  'camila-fallo-caso-es.webp',
  'camila-fallo-en.webp',
  'camila-fallo-es.webp',
  'camila-fallos-en.webp',
  'camila-fallos-es.webp',
  'ciudad-confirmar-en.webp',
  'ciudad-confirmar-es.webp',
  'ciudad-formulario-en.webp',
  'ciudad-formulario-es.webp',
  'ciudad-listo-en.webp',
  'ciudad-listo-es.webp',
  'correo-estado-en.webp',
  'correo-estado-es.webp',
  'correo-formulario-en.webp',
  'correo-formulario-es.webp',
  'correo-listo-en.webp',
  'correo-listo-es.webp',
  'espera-ciudad-lista-en.webp',
  'espera-ciudad-lista-es.webp',
  'espera-ciudad-personas-en.webp',
  'espera-ciudad-personas-es.webp',
  'espera-ciudad-poner-en.webp',
  'espera-ciudad-poner-es.webp',
  'monitoreo-buscador-en.webp',
  'monitoreo-buscador-es.webp',
  'monitoreo-buscador-letra-en.webp',
  'monitoreo-buscador-letra-es.webp',
  'monitoreo-buscador-sugerencia-en.webp',
  'monitoreo-buscador-sugerencia-es.webp',
  'monitoreo-emergencia-detalle-en.webp',
  'monitoreo-emergencia-linea-en.webp',
  'monitoreo-envio-paquete-en.webp',
  'monitoreo-equipo-aceptar-en.webp',
  'monitoreo-equipo-aceptar-es.webp',
  'monitoreo-equipo-agregar-alcance-es.webp',
  'monitoreo-equipo-agregar-plantillas-en.webp',
  'monitoreo-equipo-agregar-plantillas-es.webp',
  'monitoreo-equipo-agregar-vence-en.webp',
  'monitoreo-equipo-ficha-acceso-en.webp',
  'monitoreo-equipo-ficha-acceso-es.webp',
  'monitoreo-equipo-ficha-vio-en.webp',
  'monitoreo-equipo-ficha-vio-es.webp',
  'monitoreo-equipo-foto-en.webp',
  'monitoreo-equipo-foto-es.webp',
  'monitoreo-equipo-lista-en.webp',
  'monitoreo-equipo-lista-es.webp',
  'monitoreo-equipo-plantillas-en.webp',
  'monitoreo-equipo-plantillas-es.webp',
  'monitoreo-equipo-registro-en.webp',
  'monitoreo-equipo-registro-es.webp',
  'monitoreo-horario-ciudades-en.webp',
  'monitoreo-horario-ciudades-es.webp',
  'monitoreo-horario-formato-en.webp',
  'monitoreo-horario-formato-es.webp',
  'monitoreo-pedido-cierre-en.webp',
  'monitoreo-pedido-cierre-es.webp',
  'monitoreo-pedido-fotos-en.webp',
  'monitoreo-pedido-fotos-es.webp',
  'monitoreo-pedido-linea-en.webp',
  'monitoreo-pedido-linea-es.webp',
  'monitoreo-pedido-tiempos-en.webp',
  'monitoreo-pedido-tiempos-es.webp',
  'monitoreo-pedidos-por-codigo-en.webp',
  'monitoreo-pedidos-por-codigo-es.webp',
  'monitoreo-pestanas-en.webp',
  'monitoreo-pestanas-es.webp',
  'monitoreo-pestanas-moto-en.webp',
  'monitoreo-pestanas-moto-es.webp',
  'monitoreo-tickets-en.webp',
  'monitoreo-tickets-es.webp',
  'monitoreo-viaje-detalle-en.webp',
  'monitoreo-viaje-detalle-es.webp',
  'monitoreo-viaje-tiempos-en.webp',
  'monitoreo-viaje-tiempos-es.webp',
  'recorrido-moderacion-computadora-bandeja-en.webp',
  'recorrido-moderacion-computadora-bandeja-es.webp',
  'referidos-super-crear-equipo-en.webp',
  'referidos-super-crear-equipo-es.webp',
  'referidos-super-ficha-equipo-en.webp',
  'referidos-super-ficha-equipo-es.webp',
  'referidos-super-programa-en.webp',
  'referidos-super-programa-es.webp',
  'regalos-divoox-super-conductores-en.webp',
  'regalos-divoox-super-conductores-es.webp',
  'regalos-divoox-super-crear-en.webp',
  'regalos-divoox-super-crear-es.webp',
  'regalos-divoox-super-cupon-en.webp',
  'regalos-divoox-super-cupon-es.webp',
  'regalos-divoox-super-revision-en.webp',
  'regalos-divoox-super-revision-es.webp',
  'tasa-bolivar-super-pantalla-en.webp',
  'tasa-bolivar-super-pantalla-es.webp',
];

describe('C-GUIA-CAPTURA-CON-GUION · toda captura de la ayuda interna sale de un guion', () => {
  const guiones = [...textos(join(RAIZ, 'scripts')), ...textos(join(RAIZ, 'e2e'))];
  const sin = capturasSinGuion(CAPTURAS_AYUDA, guiones);

  it('ninguna captura nueva de una guía queda sin su guion', () => {
    expect(sin.filter((a) => !SIN_GUION_ANTERIORES.includes(a))).toEqual([]);
  });

  it('la lista de las viejas solo se achica: la que ganó su guion o salió de la ayuda se borra', () => {
    expect(SIN_GUION_ANTERIORES.filter((a) => !sin.includes(a))).toEqual([]);
  });

  it('«Casos» enseña la marca «Escrito en la app» con sus tres capturas, y no fija el día del cambio', () => {
    for (const idioma of ['es', 'en'] as const) {
      const guia = casosSoporteAyuda[idioma];
      const archivos = guia.capturas?.map((c) => c.archivo);
      for (const n of ['filtro-app', 'marcar-app', 'marcado-app'])
        expect(archivos).toContain(`casos-soporte-${n}-${idioma}.webp`);
      const texto = (guia.explicacion ?? []).join(' ');
      expect(texto).toContain(
        idioma === 'es'
          ? 'antes de que este cambio entrara en producción'
          : 'before this change went live in production',
      );
      expect(texto).not.toMatch(/diciembre|December/);
    }
  });

  it('soporte-ticket-cuenta tiene su guion, en los dos idiomas', () => {
    const guion = readFileSync(join(RAIZ, 'scripts/recorrido/capturas-soporte-ticket.mjs'), 'utf8');
    expect(guionSacaCaptura('soporte-ticket-cuenta-es.webp', guion)).toBe(true);
    expect(guionSacaCaptura('soporte-ticket-cuenta-en.webp', guion)).toBe(true);
  });

  it('reconoce el nombre entero y el armado en un bucle, y no se engaña con otro', () => {
    expect(guionSacaCaptura('perfil-resumen-es.webp', 'guardar(png, `perfil-resumen-${i}`)')).toBe(
      true,
    );
    expect(guionSacaCaptura('perfil-resumen-en.webp', "const p = `perfil-${n}`; ['resumen']")).toBe(
      true,
    );
    expect(guionSacaCaptura('perfil-resumen-es.webp', "`perfil-${n}`; ['pedidos']")).toBe(false);
    expect(guionSacaCaptura('perfil-resumen-es.webp', "'resumen'")).toBe(false);
    // Otra captura que empieza igual no es esta (8 dic: «agentes-super-caja-gerente» no saca «agentes-super-caja»).
    expect(
      guionSacaCaptura('agentes-super-caja-es.webp', 'agentes-super-caja-gerente-es.webp'),
    ).toBe(false);
    expect(guionSacaCaptura('agentes-super-caja-es.webp', '`agentes-super-caja-${idioma}`')).toBe(
      true,
    );
    expect(guionSacaCaptura('agentes-super-caja-es.webp', "'agentes-super-caja-en.webp'")).toBe(
      true,
    );
    // Un identificador de pantalla con el mismo texto no es el guion (pasó con 'ticket-cuenta').
    expect(
      guionSacaCaptura(
        'soporte-ticket-cuenta-es.webp',
        "'super-soporte-x.png'; getByTestId('ticket-cuenta')",
      ),
    ).toBe(false);
  });

  it('C-DOCS-SIN-DATOS-REALES: la guía y el guion del ticket no nombran ningún lugar real', () => {
    const guion = readFileSync(join(RAIZ, 'scripts/recorrido/capturas-soporte-ticket.mjs'), 'utf8');
    const lugares =
      /\b(Miami|Novi|Detroit|Michigan|Vigía|Caracas|Nueva Bolivia|Caja Seca|Guayana)\b/;
    expect(JSON.stringify(soporteTickets)).not.toMatch(lugares);
    // El guion solo nombra esos lugares dentro de su lista de lugares prohibidos.
    const sinLista = guion.replace(/const LUGARES_REALES = \[[^\]]*\];/, '');
    expect(sinLista).not.toMatch(lugares);
    expect(guion).toContain('lugarReal(texto, zonas)');
  });
});
