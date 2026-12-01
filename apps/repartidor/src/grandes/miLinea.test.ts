import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * C-LINEAS-TAXI (19 nov 2026): «Mi línea» de Divoox Driver. Sacar a un conductor va dentro de los tres
 * puntos (regla de Richard), la línea se elige de la lista de la ciudad (nunca texto libre) o con su código,
 * el código escrito no se pierde (borrador) y la emergencia se explica en español e inglés.
 */
describe('Mi línea (Driver)', () => {
  const s = readFileSync(join(import.meta.dirname, 'MiLinea.tsx'), 'utf8');
  it('sacar a un conductor está dentro del menú de tres puntos, con confirmación aparte', () => {
    expect(s).toMatch(/<MenuTresPuntos/);
    expect(s).toMatch(/texto: t\.sacar,[\s\S]*?peligro: true/);
    // El botón de sacar nunca está suelto: solo se confirma después del menú.
    expect(s).toMatch(/confirmar\?\.id === m\.id/);
    expect(s).not.toMatch(/<Boton[^>]*texto=\{t\.sacar\}/);
  });
  it('la línea se elige de la lista de la ciudad o con su código, y el código no se pierde', () => {
    expect(s).toMatch(/\/datos\/repartidor\/lineas\?q=/);
    expect(s).toMatch(/\/datos\/repartidor\/linea\/pedir/);
    expect(s).toMatch(/useBorrador\(\{[\s\S]*?almacen: almacenTelefono/);
  });
  it('nadie acepta ni rechaza (C-EQUIPO-SIN-ACEPTAR) y el líder tiene su QR para compartir', () => {
    expect(s).not.toMatch(/\/datos\/repartidor\/linea\/solicitudes\//);
    expect(s).not.toMatch(/testID="linea-solicitudes"/);
    expect(s).toMatch(/<CodigoQR/);
    expect(s).toMatch(/titulo: 'Equipo de taxi o mototaxi'/);
    expect(s).toMatch(/titulo: 'Taxi or mototaxi team'/);
  });
});

/**
 * C-MODELO-GERENTE-ZONA (30 nov 2026): «Equipo de taxi o mototaxi» era del modelo viejo de líneas con jefe.
 * Con la bandera apagada no aparece en el perfil ni se abre, y «Mi equipo e invitaciones» sigue a la vista.
 */
describe('C-MODELO-GERENTE-ZONA · Driver sin la entrada vieja de la línea', () => {
  const inicio = readFileSync(join(import.meta.dirname, '..', 'Inicio.tsx'), 'utf8');
  it('la fila «Equipo de taxi o mototaxi» y su pantalla dependen de la bandera', () => {
    expect(inicio).toMatch(
      /LINEAS_CON_JEFE_ACTIVAS\s*\?\s*fila\(\s*idioma === 'en' \? 'Taxi or mototaxi team'/,
    );
    expect(inicio).toMatch(/vista === 'miLinea' && LINEAS_CON_JEFE_ACTIVAS/);
  });
  it('«Mi equipo e invitaciones» del Gerente de Zona sigue sin condición', () => {
    expect(inicio).toMatch(
      /\{fila\(\s*idioma === 'en' \? 'My team and invitations' : 'Mi equipo e invitaciones',\s*\(\) => setVista\('miEquipo'\)/,
    );
  });
});
