import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { sentencias } from './migraciones/sentencias';
import { mundo } from './pruebas/ayuda';

/**
 * C-EQUIPO-GERENTE-DIRECTO (30 nov 2026, orden de Richard por Gerencia, modelo de un solo Gerente de
 * Zona) — todos los países. El equipo de un Gerente de Zona nació como «línea» (invitación de líder):
 * quien entraba con su código quedaba como SOLICITUD y la página /join decía «Su líder te acepta con
 * un toque». Ahora entra DIRECTO de miembro, la página dice «Te unes al equipo de …, Gerente de Zona
 * de Divoox», y la migración del esquema pasa a miembros las solicitudes que hubieran quedado.
 */
const MIAMI = 'US-FL-MIAMI';

async function conEquipoDeGerente() {
  const m = mundo({ ADMIN_CORREOS: 'dueno@ejemplo.com' }, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const lider = await m.cuenta('repartidor', 'Gina Gerente');
  await m.DB.prepare(
    'UPDATE usuarios SET telefono = ?, telefono_canonico = ?, zona_id = ? WHERE id = ?',
  )
    .bind('+13055550131', '13055550131', MIAMI, lider.id)
    .run();
  const r = await m.llamar(
    'POST',
    '/datos/admin/lineas',
    {
      nombre: 'Equipo Ejemplo',
      zonaId: MIAMI,
      tipo: 'ambos',
      lider: '+13055550131',
      contacto2Nombre: 'Contacto Dos',
      contacto2Telefono: '+13055550232',
    },
    admin.token,
  );
  expect(r.estado, JSON.stringify(r.datos)).toBe(201);
  return { m, lider, codigo: r.datos.linea.codigo as string, equipoId: r.datos.linea.id as string };
}

describe('C-EQUIPO-GERENTE-DIRECTO: al equipo del Gerente de Zona se entra directo', () => {
  it('al registrarse con el código queda de miembro, sin solicitud pendiente', async () => {
    const { m, codigo, equipoId } = await conEquipoDeGerente();
    const r = await m.llamar('POST', '/datos/cuentas/registro', {
      nombre: 'Nico Nuevo',
      correo: 'nico.nuevo@ejemplo.com',
      clave: 'clave-segura-1',
      rol: 'repartidor',
      telefono: '+13055550909',
      invitacion: codigo,
    });
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    const id = r.datos.usuario.id as string;
    const miembro = await m.DB.prepare('SELECT equipo_id FROM miembros_equipo WHERE usuario_id = ?')
      .bind(id)
      .first<{ equipo_id: string }>();
    expect(miembro?.equipo_id).toBe(equipoId);
    const pedido = await m.DB.prepare('SELECT estado FROM pedidos_linea WHERE usuario_id = ?')
      .bind(id)
      .first<{ estado: string }>();
    expect(pedido?.estado).toBe('aceptada');
  });

  it('con la cuenta ya hecha, escribir el código en «Mi equipo» lo deja dentro (no «pendiente»)', async () => {
    const { m, codigo, equipoId } = await conEquipoDeGerente();
    const yo = await m.cuenta('repartidor', 'Rita Ruta');
    const r = await m.llamar('POST', '/datos/repartidor/invitacion', { codigo }, yo.token);
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    expect(r.datos.pendiente).toBe(false);
    const miembro = await m.DB.prepare('SELECT equipo_id FROM miembros_equipo WHERE usuario_id = ?')
      .bind(yo.id)
      .first<{ equipo_id: string }>();
    expect(miembro?.equipo_id).toBe(equipoId);
  });

  it('la página pública del código lo presenta como equipo de Gerente de Zona, nunca como «línea»', async () => {
    const { m, codigo } = await conEquipoDeGerente();
    const r = await m.llamar('GET', `/datos/publico/invitacion/${codigo}`);
    expect(r.estado).toBe(200);
    expect(r.datos.invitacion).toMatchObject({ gerente: true, linea: false });
  });

  it('la migración del esquema pasa a miembros las solicitudes que quedaron pendientes, y repetirla no cambia nada', async () => {
    const { m, equipoId } = await conEquipoDeGerente();
    const viejo = await m.cuenta('repartidor', 'Pablo Pendiente');
    await m.DB.prepare(
      "INSERT INTO pedidos_linea (usuario_id, equipo_id, estado) VALUES (?, ?, 'pendiente')",
    )
      .bind(viejo.id, equipoId)
      .run();
    const esquema = readFileSync(join(__dirname, '..', '..', '..', 'schema.sql'), 'utf8');
    const inicio = esquema.indexOf('-- C-EQUIPO-GERENTE-DIRECTO');
    const fin = esquema.indexOf('-- FIN C-EQUIPO-GERENTE-DIRECTO');
    expect(inicio).toBeGreaterThanOrEqual(0);
    expect(fin).toBeGreaterThan(inicio);
    const sql = sentencias(esquema.slice(inicio, fin));
    expect(sql).toHaveLength(2);
    expect(sql[0]).toMatch(/^INSERT OR IGNORE INTO miembros_equipo\b/i);
    expect(sql[1]).toMatch(/^UPDATE pedidos_linea\b/i);
    for (let vuelta = 0; vuelta < 2; vuelta++) for (const s of sql) await m.DB.prepare(s).run();
    const miembro = await m.DB.prepare('SELECT equipo_id FROM miembros_equipo WHERE usuario_id = ?')
      .bind(viejo.id)
      .first<{ equipo_id: string }>();
    expect(miembro?.equipo_id).toBe(equipoId);
    const pedido = await m.DB.prepare('SELECT estado FROM pedidos_linea WHERE usuario_id = ?')
      .bind(viejo.id)
      .first<{ estado: string }>();
    expect(pedido?.estado).toBe('aceptada');
  });
});
