import { describe, expect, it } from 'vitest';
import { anotarEntorno } from './basesDelPais';
import type { Env } from './env';
import { asignarCiudadesPorEstado, estadoDeZona } from './gerenteDelEstado';
import { mundo } from './pruebas/ayuda';
import { crearBasePruebas } from './pruebas/d1';
import { TAREAS_RELOJ } from './rutas/operacion';

/**
 * C-GERENTE-DEL-ESTADO (13 dic 2026, orden de Richard: «todo el estado Carabobo pertenece a José») —
 * todos los países. Un botón de la ficha del Gerente lo hace Gerente de todo su estado: las ciudades
 * del estado sin Gerente pasan a él y las nuevas nacen con él. Las que tienen su propio Gerente no se
 * tocan, y ningún estado se asigna solo.
 */
async function escenario() {
  const m = mundo({}, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const zona = (id: string, nombre: string, region: string, lat = 10.2, lng = -68) =>
    m.DB.prepare(
      `INSERT INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa, region, idioma)
       VALUES (?, ?, 'VE', 'USD', 'America/Caracas', ?, ?, 20, 1, ?, 'es')`,
    )
      .bind(id, nombre, lat, lng, region)
      .run();
  // Como en producción: la capital con su código viejo y las demás con el oficial.
  await zona('VE-CAR-CAPITAL', 'Capital de Ejemplo', 'CAR');
  await zona('VE-PUEBLOUNO', 'Pueblo Uno', 'G');
  await zona('VE-PUEBLODOS', 'Pueblo Dos', 'G');
  await zona('VE-PUEBLOTRES', 'Pueblo Tres', 'G');
  await zona('VE-OTROESTADO', 'Otro Estado', 'D', 10.25, -67.6);
  const equipo = (metodo: string, ruta: string, cuerpo?: unknown) =>
    m.llamar(metodo, ruta, cuerpo, admin.token);
  const nombrar = async (nombre: string, zonaId: string) => {
    const p = await m.cuenta('repartidor', nombre);
    const r = await equipo('POST', '/datos/admin/gerentes-zona', { usuarioId: p.id, zonaId });
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    return { persona: p, cargo: r.datos.gerente.id as string };
  };
  const gerenteDe = async (zonaId: string) =>
    (
      await m.DB.prepare(
        'SELECT usuario_id AS id FROM gerentes_zona WHERE zona_id = ? AND fin_en IS NULL',
      )
        .bind(zonaId)
        .all<{ id: string }>()
    ).results.map((x) => x.id);
  return { m, equipo, zona, nombrar, gerenteDe };
}

describe('C-GERENTE-DEL-ESTADO', () => {
  it('reconoce el estado aunque la zona tenga el código viejo o ninguno', () => {
    expect(estadoDeZona({ id: 'VE-CAR-VALENCIA', pais: 'VE', region: 'CAR' })).toBe('VE-G');
    expect(estadoDeZona({ id: 'VE-GUACARA', pais: 'VE', region: 'G' })).toBe('VE-G');
    expect(estadoDeZona({ id: 'VE-MER-ELVIGIA', pais: 'VE', region: 'MER' })).toBe('VE-L');
    expect(estadoDeZona({ id: 'VE-BOL-UPATA', pais: 'VE', region: '' })).toBe('VE-F');
    expect(estadoDeZona({ id: 'VE-ZZ-REVIEW', pais: 'VE', region: 'ZZ' })).toBeNull();
    expect(estadoDeZona({ id: 'US-FL-MIAMI', pais: 'US', region: 'FL' })).toBe('US-FL');
    expect(estadoDeZona({ id: 'US-X', pais: 'US', region: '' })).toBeNull();
  });

  it('el botón le da todas las ciudades libres de su estado, respeta a quien ya tiene la suya y no toca otro estado', async () => {
    const e = await escenario();
    const jefe = await e.nombrar('Gerente Del Estado', 'VE-CAR-CAPITAL');
    const propio = await e.nombrar('Gerente Propio', 'VE-PUEBLODOS');
    const r = await e.equipo('POST', `/datos/admin/gerentes-zona/${jefe.cargo}/estado`);
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(r.datos).toEqual({ estado: 'Carabobo', sumadas: ['Pueblo Tres', 'Pueblo Uno'] });
    expect(await e.gerenteDe('VE-PUEBLOUNO')).toEqual([jefe.persona.id]);
    expect(await e.gerenteDe('VE-PUEBLOTRES')).toEqual([jefe.persona.id]);
    expect(await e.gerenteDe('VE-PUEBLODOS')).toEqual([propio.persona.id]);
    expect(await e.gerenteDe('VE-OTROESTADO')).toEqual([]);
    // La ficha lo dice.
    const lista = await e.equipo('GET', '/datos/admin/gerentes-zona');
    expect(lista.datos.estados).toEqual({ [jefe.persona.id]: 'Carabobo' });
    // Cada ciudad queda en la auditoría como «Agregar otra zona».
    const audit = await e.m.DB.prepare(
      "SELECT COUNT(*) AS n FROM auditoria_admin WHERE accion = 'gerente_agregar_zona'",
    ).first<{ n: number }>();
    expect(audit?.n).toBe(2);
  });

  it('la ciudad nueva del estado nace con él en la vuelta del reloj; sin marca, ninguna ciudad se asigna sola', async () => {
    const e = await escenario();
    const jefe = await e.nombrar('Gerente Del Estado', 'VE-CAR-CAPITAL');
    // Sin la marca del equipo, nada.
    expect(await asignarCiudadesPorEstado(e.m.DB)).toEqual({ sumadas: 0 });
    expect(await e.gerenteDe('VE-PUEBLOUNO')).toEqual([]);
    expect((await e.equipo('POST', `/datos/admin/gerentes-zona/${jefe.cargo}/estado`)).estado).toBe(
      200,
    );
    await e.zona('VE-PUEBLONUEVO', 'Pueblo Nuevo', 'G');
    expect(await asignarCiudadesPorEstado(e.m.DB)).toEqual({ sumadas: 1 });
    expect(await e.gerenteDe('VE-PUEBLONUEVO')).toEqual([jefe.persona.id]);
    // La vuelta siguiente no vuelve a escribir.
    expect(await asignarCiudadesPorEstado(e.m.DB)).toEqual({ sumadas: 0 });
    expect(TAREAS_RELOJ.find((t) => t.nombre === 'gerente_del_estado')?.cada).toBe('hora');
  });

  it('un estado tiene un solo Gerente de todo el estado, y una ciudad sin estado anotado lo dice', async () => {
    const e = await escenario();
    const uno = await e.nombrar('Primero Del Estado', 'VE-CAR-CAPITAL');
    const dos = await e.nombrar('Segundo Del Estado', 'VE-PUEBLOUNO');
    expect((await e.equipo('POST', `/datos/admin/gerentes-zona/${uno.cargo}/estado`)).estado).toBe(
      200,
    );
    const r = await e.equipo('POST', `/datos/admin/gerentes-zona/${dos.cargo}/estado`);
    expect(r.estado).toBe(409);
    expect(r.datos.error).toMatch(/Carabobo (ya tiene|already has)/);
    await e.zona('VE-SINESTADO', 'Sin Estado', '');
    const tres = await e.nombrar('Sin Estado Anotado', 'VE-SINESTADO');
    const s = await e.equipo('POST', `/datos/admin/gerentes-zona/${tres.cargo}/estado`);
    expect(s.estado).toBe(409);
    expect(s.datos.error).toMatch(/no tiene el estado anotado|no state on file/);
  });

  // C-RELOJ-CENTRAL-O-ESTADO: con Carabobo en su base, la central puede guardar una copia de su Gerente.
  it('con el estado en su propia base, la central no le suma la ciudad nueva', async () => {
    const e = await escenario();
    const jefe = await e.nombrar('Gerente Del Estado', 'VE-CAR-CAPITAL');
    await e.equipo('POST', `/datos/admin/gerentes-zona/${jefe.cargo}/estado`);
    await e.zona('VE-PUEBLONUEVO', 'Pueblo Nuevo', 'G');
    anotarEntorno(e.m.DB, {
      DB: e.m.DB,
      DB_VE_CARABOBO: crearBasePruebas(),
      CELDAS_ENCENDIDAS: 'VE-CAR',
    } as Env);
    expect((await asignarCiudadesPorEstado(e.m.DB)).sumadas).toBe(0);
    expect(await e.gerenteDe('VE-PUEBLONUEVO')).toEqual([]);
  });
});
