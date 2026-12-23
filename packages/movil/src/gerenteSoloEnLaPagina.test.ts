import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { textosSelectorLugar } from '@tumbite/compartido';
import { describe, expect, it } from 'vitest';
import { TarjetaInvitacionGerente } from './InvitacionGerente';

/**
 * C-GERENTE-SOLO-EN-LA-PAGINA (23 dic 2026, orden de Richard por Gerencia) — todos los países · las tres
 * apps. «En la app no debe de estar ese botón». Vista en ROJO con la tarjeta y el formulario de antes.
 */
const raiz = join(import.meta.dirname, '..', '..', '..');
const CARPETAS = [
  'packages/movil/src',
  'apps/cliente/src',
  'apps/repartidor/src',
  'apps/restaurante/src',
];

describe('C-GERENTE-SOLO-EN-LA-PAGINA: las apps', () => {
  it('la tarjeta del inicio no pinta nada', () => {
    expect(TarjetaInvitacionGerente({})).toBeNull();
  });

  it('ninguna pantalla invita, abre el formulario ni enlaza a la página de Gerentes', () => {
    const malos = CARPETAS.flatMap((c) =>
      (readdirSync(join(raiz, c), { recursive: true }) as string[])
        .filter((f) => /\.tsx?$/.test(f) && !/\.test\./.test(f))
        .filter((f) =>
          /mensajeInvitacionGerente|invitarGerente|candidatoGerente\(|candidato-gerente|zone-managers|zoneManagers|(ser|sé) el Gerente de Zona|be the Zone Manager/i.test(
            // Lo que ve la persona: los comentarios del código no cuentan.
            readFileSync(join(raiz, c, f), 'utf8')
              .replace(/\/\*[\s\S]*?\*\//g, '')
              .replace(/^\s*\/\/.*$/gm, ''),
          ),
        )
        .map((f) => `${c}/${f}`),
    );
    expect(malos).toEqual([]);
  });

  it('quien espera su ciudad sí tiene su mensaje amable, con su ciudad y sin «no hay servicio»', () => {
    const aviso = readFileSync(join(import.meta.dirname, 'LugarCuenta.tsx'), 'utf8');
    expect(aviso.match(/t\.primeros\(/g)).toHaveLength(2);
    for (const idioma of ['es', 'en', 'zh'] as const) {
      const t = textosSelectorLugar(idioma);
      expect(t.primeros('Cabimas')).toContain('Cabimas');
      expect(`${t.primeros('X')} ${t.enEsperaCliente}`).not.toMatch(
        /no hay|no service|no trips|gerente|manager|暂未/i,
      );
    }
  });
});
