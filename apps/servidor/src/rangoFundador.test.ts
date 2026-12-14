import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CIUDAD_PRUEBAS_VENEZUELA as CCS,
  type PerfilConductorPublico,
  vistaPerfilConductor,
} from '@tumbite/compartido';
import { mundo } from './pruebas/ayuda';
import { abrirCaracas, escenarioVe, subirA } from './pruebas/motoVe';
import { asegurarEsquema } from './esquema';
import {
  CLAVE_RANGO_RETROACTIVO,
  otorgarRangoFundador,
  pasadaRetroactivaFundador,
} from './rangoFundador';

/**
 * C-RANGO-FUNDADOR (14 dic 2026, Richard por Gerencia) — todos los países. Las cinco reglas que dictó
 * Richard, cada una con su prueba:
 * 1. Cada ciudad tiene su tope (Valencia 500, El Vigía 300, las demás 300) y lo cambia el dueño.
 * 2. Son fundadores los primeros aprobados de la ciudad, por orden de aprobación, hasta el tope.
 * 3. El rango no se quita nunca: subir el tope agrega en orden; bajarlo no le quita a nadie.
 * 4. Los ya aprobados lo reciben de forma retroactiva, en el orden en que fueron aprobados.
 * 5. Cada fundador lleva su número dentro de la ciudad («Conductor fundador #27 · Valencia»).
 */

const VALENCIA = 'VE-CAR-VALENCIA';
const VIGIA = 'VE-MER-ELVIGIA';
const GUAYANA = 'VE-BOL-GUAYANA';

type M = ReturnType<typeof mundo>;

/** Una base con el esquema completo y las tres ciudades de Venezuela. */
async function base() {
  const m = mundo();
  await asegurarEsquema(m.DB);
  for (const [id, nombre] of [
    [VALENCIA, 'Valencia'],
    [VIGIA, 'El Vigía, Mérida'],
    [GUAYANA, 'Ciudad Guayana'],
  ])
    await m.DB.prepare(
      `INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
       VALUES (?, ?, 'VE', 'USD', 'America/Caracas', 10, -68, 30, 1)`,
    )
      .bind(id, nombre)
      .run();
  return m;
}

let n = 0;
/**
 * Un conductor que el equipo aprobó en una fecha (`kyc`: identidad aprobada; `activo`: cuenta
 * activada). Sin ninguna de las dos, está registrado pero sin aprobar.
 */
async function conductor(
  m: M,
  p: {
    zona: string;
    kyc?: string | null;
    activo?: string | null;
    nombre?: string;
    correo?: string;
    prueba?: boolean;
  },
) {
  n += 1;
  const id = `cond-${n}-${Math.random().toString(36).slice(2, 8)}`;
  await m.DB.batch([
    m.DB.prepare(
      `INSERT INTO usuarios (id, correo, nombre, rol, clave_hash, es_prueba, creado_en)
       VALUES (?, ?, ?, 'repartidor', 'x', ?, '2026-10-01 00:00:00')`,
    ).bind(id, p.correo ?? `${id}@ejemplo.com`, p.nombre ?? `Conductor ${n}`, p.prueba ? 1 : 0),
    m.DB.prepare(
      'INSERT INTO repartidores (usuario_id, zona_id, activacion_avisada_en) VALUES (?, ?, ?)',
    ).bind(id, p.zona, p.activo ?? null),
    m.DB.prepare(
      "INSERT INTO kyc (usuario_id, estado, revisado_en) VALUES (?, CASE WHEN ? IS NULL THEN 'pendiente' ELSE 'aprobado' END, ?)",
    ).bind(id, p.kyc ?? null, p.kyc ?? null),
  ]);
  return id;
}

const rango = (m: M, id: string) =>
  m.DB.prepare('SELECT numero, zona_id, origen FROM rango_fundador WHERE conductor_id = ?')
    .bind(id)
    .first<{ numero: number; zona_id: string; origen: string }>();

const topeGuardado = (m: M, zona: string, tope: number) =>
  m.DB.prepare('INSERT OR REPLACE INTO rango_fundador_topes (zona_id, tope) VALUES (?, ?)')
    .bind(zona, tope)
    .run();

describe('C-RANGO-FUNDADOR · regla 1: cada ciudad tiene su tope y lo cambia el dueño', () => {
  it('Valencia 500, El Vigía 300 y las demás 300; el dueño lo cambia y queda en el registro', async () => {
    const e = await escenarioVe();
    for (const [id, nombre] of [
      [VALENCIA, 'Valencia'],
      [VIGIA, 'El Vigía, Mérida'],
      [GUAYANA, 'Ciudad Guayana'],
    ])
      await e.m.DB.prepare(
        `INSERT OR IGNORE INTO zonas (id, nombre, pais, lat, lng, activa) VALUES (?, ?, 'VE', 10, -68, 1)`,
      )
        .bind(id, nombre)
        .run();
    const ver = async () =>
      (await e.m.llamar('GET', '/datos/admin/rango-fundador', undefined, e.admin.token)).datos;
    const fila = (d: { ciudades: { zonaId: string }[] }, z: string) =>
      d.ciudades.find((c) => c.zonaId === z) as unknown as {
        tope: number;
        fundadores: number;
        quedan: number;
        porDefecto: boolean;
        ciudad: string;
      };
    const antes = await ver();
    expect(fila(antes, VALENCIA)).toMatchObject({ tope: 500, porDefecto: true, quedan: 500 });
    expect(fila(antes, VIGIA)).toMatchObject({ tope: 300, ciudad: 'El Vigía' });
    expect(fila(antes, GUAYANA)).toMatchObject({ tope: 300 });

    const r = await e.m.llamar(
      'PUT',
      `/datos/admin/rango-fundador/zonas/${GUAYANA}`,
      { tope: 450 },
      e.admin.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(fila(r.datos, GUAYANA)).toMatchObject({ tope: 450, porDefecto: false });
    expect(r.datos.cambios[0]).toMatchObject({
      zonaId: GUAYANA,
      antes: 300,
      despues: 450,
      porNombre: 'Soporte Divoox',
    });

    // Otra persona del equipo que no es el dueño no puede cambiarlo.
    // (la cuenta del pasajero del escenario pasa a ser del equipo, sin ser la del dueño).
    await e.m.DB.prepare("UPDATE usuarios SET rol = 'admin' WHERE id = ?").bind(e.cliente.id).run();
    const otro = e.cliente;
    const no = await e.m.llamar(
      'PUT',
      `/datos/admin/rango-fundador/zonas/${GUAYANA}`,
      { tope: 1 },
      otro.token,
    );
    expect(no.estado).toBe(403);
    expect(fila(await ver(), GUAYANA).tope).toBe(450);
    // Un tope que no es un entero de 0 en adelante no se guarda.
    for (const tope of [-1, 2.5, '10'])
      expect(
        (
          await e.m.llamar(
            'PUT',
            `/datos/admin/rango-fundador/zonas/${GUAYANA}`,
            { tope },
            e.admin.token,
          )
        ).estado,
      ).toBe(400);
  });
});

describe('C-RANGO-FUNDADOR · regla 2: los primeros aprobados, en orden, hasta el tope', () => {
  it('con tope 3 y cinco aprobados, solo los tres primeros por fecha de aprobación', async () => {
    const m = await base();
    await topeGuardado(m, VALENCIA, 3);
    // Se registran en otro orden: cuenta la fecha de aprobación, no la del registro.
    const d = await conductor(m, { zona: VALENCIA, kyc: '2026-11-04 10:00:00' });
    const a = await conductor(m, { zona: VALENCIA, kyc: '2026-11-01 10:00:00' });
    const e5 = await conductor(m, { zona: VALENCIA, kyc: '2026-11-05 10:00:00' });
    const c = await conductor(m, { zona: VALENCIA, activo: '2026-11-03 10:00:00' });
    const b = await conductor(m, {
      zona: VALENCIA,
      kyc: '2026-11-09 10:00:00',
      // Su cuenta se activó antes de que se aprobara su identidad: cuenta lo primero.
      activo: '2026-11-02 10:00:00',
    });
    const sinAprobar = await conductor(m, { zona: VALENCIA });
    expect(await otorgarRangoFundador(m.DB, 'al_aprobar')).toBe(3);
    expect((await rango(m, a))?.numero).toBe(1);
    expect((await rango(m, b))?.numero).toBe(2);
    expect((await rango(m, c))?.numero).toBe(3);
    expect(await rango(m, d)).toBeNull();
    expect(await rango(m, e5)).toBeNull();
    expect(await rango(m, sinAprobar)).toBeNull();
  });

  it('las cuentas de prueba y las nuestras no ocupan un número', async () => {
    const m = await base();
    const prueba = await conductor(m, { zona: VIGIA, kyc: '2026-11-01 00:00:00', prueba: true });
    const soporte = await conductor(m, {
      zona: VIGIA,
      kyc: '2026-11-01 00:00:01',
      nombre: 'Soporte Divoox El Vigía',
    });
    const nuestra = await conductor(m, {
      zona: VIGIA,
      kyc: '2026-11-01 00:00:02',
      correo: 'operaciones@divoox.com',
    });
    const robot = await conductor(m, {
      zona: VIGIA,
      kyc: '2026-11-01 00:00:03',
      correo: 'x@prueba.invalid',
    });
    const real = await conductor(m, { zona: VIGIA, kyc: '2026-11-02 00:00:00' });
    await otorgarRangoFundador(m.DB, 'al_aprobar');
    for (const id of [prueba, soporte, nuestra, robot]) expect(await rango(m, id)).toBeNull();
    expect((await rango(m, real))?.numero).toBe(1);
  });
});

describe('C-RANGO-FUNDADOR · regla 3: el rango no se quita nunca', () => {
  it('subir el tope agrega en orden; bajarlo no le quita a nadie y el panel lo explica', async () => {
    const e = await escenarioVe();
    const m = e.m as unknown as M;
    await m.DB.prepare(
      `INSERT OR IGNORE INTO zonas (id, nombre, pais, lat, lng, activa) VALUES (?, 'Valencia', 'VE', 10, -68, 1)`,
    )
      .bind(VALENCIA)
      .run();
    await topeGuardado(m, VALENCIA, 2);
    const ids = [];
    for (let i = 1; i <= 5; i++)
      ids.push(await conductor(m, { zona: VALENCIA, kyc: `2026-11-0${i} 10:00:00` }));
    await otorgarRangoFundador(m.DB, 'al_aprobar');
    expect((await rango(m, ids[1] ?? ''))?.numero).toBe(2);
    expect(await rango(m, ids[2] ?? '')).toBeNull();

    const subir = await e.m.llamar(
      'PUT',
      `/datos/admin/rango-fundador/zonas/${VALENCIA}`,
      { tope: 4 },
      e.admin.token,
    );
    expect(subir.estado, JSON.stringify(subir.datos)).toBe(200);
    expect(subir.datos.cambio).toMatchObject({ antes: 2, despues: 4, otorgados: 2 });
    expect(await rango(m, ids[2] ?? '')).toMatchObject({ numero: 3, origen: 'tope' });
    expect(await rango(m, ids[3] ?? '')).toMatchObject({ numero: 4, origen: 'tope' });
    expect(await rango(m, ids[4] ?? '')).toBeNull();
    expect(subir.datos.cambios[0]).toMatchObject({ otorgados: 2 });

    const bajar = await e.m.llamar(
      'PUT',
      `/datos/admin/rango-fundador/zonas/${VALENCIA}`,
      { tope: 1 },
      e.admin.token,
    );
    expect(bajar.estado).toBe(200);
    const fila = bajar.datos.ciudades.find((c: { zonaId: string }) => c.zonaId === VALENCIA);
    expect(fila).toMatchObject({ tope: 1, fundadores: 4, quedan: 0, porEncima: 3 });
    for (const [i, id] of ids.slice(0, 4).entries())
      expect((await rango(m, id))?.numero).toBe(i + 1);
    // Ni la vuelta de cada hora da nuevos mientras el tope esté por debajo.
    expect(await otorgarRangoFundador(m.DB, 'al_aprobar')).toBe(0);

    // La base tampoco deja quitarlo ni cambiarle el número.
    await expect(
      m.DB.prepare('DELETE FROM rango_fundador WHERE conductor_id = ?')
        .bind(ids[0] ?? '')
        .run(),
    ).rejects.toThrow(/no se quita/);
    await expect(
      m.DB.prepare('UPDATE rango_fundador SET numero = 99 WHERE conductor_id = ?')
        .bind(ids[0] ?? '')
        .run(),
    ).rejects.toThrow(/no se cambia/);
    // Sigue igual aunque el equipo después le quite la aprobación de la identidad.
    await m.DB.prepare("UPDATE kyc SET estado = 'pendiente' WHERE usuario_id = ?")
      .bind(ids[0] ?? '')
      .run();
    await otorgarRangoFundador(m.DB, 'al_aprobar');
    expect((await rango(m, ids[0] ?? ''))?.numero).toBe(1);
  });
});

describe('C-RANGO-FUNDADOR · regla 4: los ya aprobados lo reciben de forma retroactiva', () => {
  it('la pasada de la publicación da los números por orden de aprobación, una sola vez', async () => {
    const m = await base();
    // La base ya migró (como producción antes de esta publicación): se suelta la marca para simular
    // que los conductores ya estaban aprobados cuando llega la pieza nueva.
    await m.DB.prepare('DELETE FROM config WHERE clave = ?').bind(CLAVE_RANGO_RETROACTIVO).run();
    const tercero = await conductor(m, { zona: VALENCIA, kyc: '2026-11-20 08:00:00' });
    const primero = await conductor(m, { zona: VALENCIA, activo: '2026-10-15 08:00:00' });
    const segundo = await conductor(m, { zona: VALENCIA, kyc: '2026-11-02 08:00:00' });
    const vigia = await conductor(m, { zona: VIGIA, kyc: '2026-11-25 08:00:00' });

    expect(await pasadaRetroactivaFundador(m.DB)).toBe(4);
    expect(await rango(m, primero)).toMatchObject({ numero: 1, origen: 'retroactivo' });
    expect((await rango(m, segundo))?.numero).toBe(2);
    expect((await rango(m, tercero))?.numero).toBe(3);
    expect(await rango(m, vigia)).toMatchObject({ numero: 1, zona_id: VIGIA });

    // Una sola vez: la segunda publicación no la vuelve a correr.
    await conductor(m, { zona: VALENCIA, kyc: '2026-12-01 08:00:00' });
    expect(await pasadaRetroactivaFundador(m.DB)).toBeNull();
    const marca = await m.DB.prepare('SELECT valor FROM config WHERE clave = ?')
      .bind(CLAVE_RANGO_RETROACTIVO)
      .first<{ valor: string }>();
    expect(JSON.parse(marca?.valor ?? '{}')).toMatchObject({ hecha: true, otorgados: 4 });
  });

  it('al arrancar el servidor de la publicación, la pasada corre sola', async () => {
    const m = mundo();
    // La pasada vive en el arranque (esquema.ts), después de las columnas.
    await asegurarEsquema(m.DB);
    const marca = await m.DB.prepare('SELECT valor FROM config WHERE clave = ?')
      .bind(CLAVE_RANGO_RETROACTIVO)
      .first<{ valor: string }>();
    expect(JSON.parse(marca?.valor ?? '{}')).toMatchObject({ hecha: true });
  });
});

describe('C-RANGO-FUNDADOR · regla 5: cada fundador lleva su número dentro de la ciudad', () => {
  it('los números van por ciudad y el perfil dice «Conductor fundador #2 · Valencia»', async () => {
    const m = await base();
    const v1 = await conductor(m, { zona: VALENCIA, kyc: '2026-11-01 00:00:00' });
    const g1 = await conductor(m, { zona: VIGIA, kyc: '2026-11-02 00:00:00' });
    const v2 = await conductor(m, { zona: VALENCIA, kyc: '2026-11-03 00:00:00' });
    await otorgarRangoFundador(m.DB, 'al_aprobar');
    expect((await rango(m, v1))?.numero).toBe(1);
    expect((await rango(m, v2))?.numero).toBe(2);
    expect((await rango(m, g1))?.numero).toBe(1);

    const { perfilPublicoConductor } = await import('./rutas/perfilConductor');
    const p = (await perfilPublicoConductor(m.DB, v2)) as PerfilConductorPublico;
    expect(p.rangoFundador).toEqual({ numero: 2, ciudad: 'Valencia' });
    const propio = vistaPerfilConductor(p, { idioma: 'es', propio: true });
    expect(propio.rango?.insignia).toBe('Conductor fundador #2 · Valencia');
    expect(propio.rango?.frase).toBe('Fuiste de los primeros en mover tu ciudad con Divoox.');
    const pasajeroEn = vistaPerfilConductor(p, { idioma: 'en', propio: false });
    expect(pasajeroEn.rango?.insignia).toBe('Founding driver #2 · Valencia');
    expect(pasajeroEn.rango?.frase).toBe('One of the first Divoox drivers in Valencia');
    // «El Vigía, Mérida» → «El Vigía».
    const pv = (await perfilPublicoConductor(m.DB, g1)) as PerfilConductorPublico;
    expect(pv.rangoFundador).toEqual({ numero: 1, ciudad: 'El Vigía' });
  });

  it('al aprobarlo el equipo por el panel, recibe su número en ese momento y Driver lo ve', async () => {
    const e = await escenarioVe();
    expect((await abrirCaracas(e)).estado).toBe(201);
    const rep = await e.m.cuenta('repartidor', 'Conductor Caracas');
    const yo = (metodo: string, ruta: string, cuerpo?: unknown) =>
      e.m.llamar(metodo, ruta, cuerpo, rep.token);
    expect((await yo('PUT', '/datos/conductor/ciudad', { zonaId: CCS.id })).estado).toBe(200);
    expect((await yo('GET', '/datos/repartidor/rango-fundador')).datos.rango).toBeNull();
    for (const p of ['doc_frente', 'doc_reverso', 'selfie'])
      await subirA(e, `/datos/kyc/foto/${p}`, rep.token);
    await yo('POST', '/datos/kyc/enviar', { docTipo: 'identificacion' });
    const ok = await e.m.llamar(
      'PATCH',
      `/datos/admin/kyc/${rep.id}`,
      { estado: 'aprobado' },
      e.admin.token,
    );
    expect(ok.estado, JSON.stringify(ok.datos)).toBe(200);
    const r = await yo('GET', '/datos/repartidor/rango-fundador');
    expect(r.datos.rango).toEqual({ numero: 1, ciudad: 'Caracas (pruebas)' });
    const perfil = await yo('GET', '/datos/repartidor/perfil');
    expect(perfil.datos.perfil.rangoFundador).toEqual({ numero: 1, ciudad: 'Caracas (pruebas)' });
  });
});

describe('C-RANGO-FUNDADOR · todo camino de aprobación da el rango', () => {
  it('el motor de verificación, que no pasa por avisarSiQuedoActivo, también da el rango', () => {
    const kyc = readFileSync(join(__dirname, 'rutas', 'kyc.ts'), 'utf8');
    const motor = kyc.indexOf("revisado_por = 'motor'");
    expect(motor).toBeGreaterThan(0);
    const despues = kyc.slice(motor, motor + 1200);
    expect(despues).toMatch(
      /if \(d\.decision === 'verificado'\) await rangoAlAprobar\(db, u\.id\)/,
    );
  });
});
