import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const leer = (r: string) => readFileSync(join(__dirname, '..', r), 'utf8');

/**
 * C-VEHICULO-DIRECTO (30 nov 2026, prueba real de los 5 $ en Puerto Ordaz): «Registrar mi vehículo» de
 * «Te falta» abre el alta del vehículo y lleva la pantalla hasta ella. Antes solo desplegaba la sección
 * plegada al fondo de «Mis datos» y el botón parecía muerto (C-QUE-TE-FALTA: el botón lleva DIRECTO).
 */
describe('C-VEHICULO-DIRECTO', () => {
  it('el botón pide abrir el alta y el perfil la abre', () => {
    const inicio = leer('Inicio.tsx');
    const caso = inicio.slice(
      inicio.indexOf("case 'vehiculo_nuevo':"),
      inicio.indexOf("case 'vehiculo':"),
    );
    expect(caso).toContain('setPedirAgregar((n) => n + 1)');
    expect(inicio).toMatch(/<PerfilAcordeon\s+abrirAgregar=\{pedirAgregar\}/);
    expect(inicio).toContain(
      'scrollLienzo.current?.scrollTo({ y: Math.max(0, yPerfil.current - 120)',
    );
    const acordeon = leer('servicios/PerfilAcordeon.tsx');
    expect(acordeon).toMatch(/if \(!abrirAgregar\) return;[\s\S]*setAbierto\('agregar'\)/);
  });
});
