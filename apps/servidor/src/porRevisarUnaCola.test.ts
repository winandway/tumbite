import { describe, expect, it } from 'vitest';
import { CIUDAD_PRUEBAS_VENEZUELA as CCS, papelVence } from '@tumbite/compartido';
import { abrirCaracas, subirA } from './pruebas/motoVe';
import { mundo } from './pruebas/ayuda';
import { fichaKyc } from './kycSimple';

/**
 * C-POR-REVISAR-UNA-COLA (17 dic 2026, caso Angel Aguiar VE-VAL-000208) — todos los países.
 *
 * Angel subió la foto de la placa y la del frente de su moto. Su moto ya estaba aprobada, y la cola
 * «Por revisar» solo miraba los vehículos «en revisión» y los papeles de la persona: dos días después
 * seguían en «pendiente» y nadie las vio hasta que él escribió un correo. Richard: «la verificación debe
 * entrar por un solo lado… todo por revisar».
 *
 * Regla: todo documento subido y sin revisar, de la persona o de su vehículo (también si ya está
 * aprobado, o si la persona nunca envió su identidad), entra en «Documentos por revisar», lo cuenta el
 * número del menú y la persona sigue ahí mientras le quede uno.
 */
async function escenario() {
  const m = mundo({}, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const cliente = await m.cuenta('cliente', 'Pasajero de ejemplo');
  const e = { m, admin, cliente };
  expect((await abrirCaracas(e)).estado).toBe(201);
  const equipo = (metodo: string, ruta: string, cuerpo?: unknown) =>
    m.llamar(metodo, ruta, cuerpo, admin.token);
  /** Un conductor con su moto ya APROBADA (como Angel el 15 de dic), sin fila de verificación de identidad. */
  const angel = async (nombre: string) => {
    const rep = await m.cuenta('repartidor', nombre);
    const yo = (metodo: string, ruta: string, cuerpo?: unknown) =>
      m.llamar(metodo, ruta, cuerpo, rep.token);
    expect((await yo('PUT', '/datos/conductor/ciudad', { zonaId: CCS.id })).estado).toBe(200);
    await m.DB.prepare('UPDATE usuarios SET es_prueba = 0 WHERE id = ?').bind(rep.id).run();
    const v = await yo('POST', '/datos/conductor/vehiculos', {
      tipo: 'moto',
      marca: 'Motos Divoox',
      modelo: 'M150',
      anio: 2023,
      color: 'Negro',
      placa: `AP${String(Math.floor(Math.random() * 1e5)).padStart(5, '0')}`,
      placaEstado: 'FL',
    });
    const id = v.datos.id as string;
    for (const t of ['registro', 'seguro'])
      await subirA(e, `/datos/conductor/vehiculos/${id}/documentos?tipo=${t}`, rep.token);
    const lista = await equipo('GET', '/datos/admin/vehiculos?estado=en_revision&cuentas=reales');
    const docs = lista.datos.vehiculos.find((x: { id: string }) => x.id === id).documentos as {
      id: string;
    }[];
    for (const d of docs)
      await equipo('PUT', `/datos/admin/vehiculos/${id}/documentos/${d.id}`, {
        estado: 'aprobado',
        venceEn: '2030-01-01',
      });
    expect(
      (await equipo('PUT', `/datos/admin/vehiculos/${id}`, { estado: 'aprobado' })).estado,
    ).toBe(200);
    return {
      rep,
      id,
      subir: (tipo: string) =>
        subirA(e, `/datos/conductor/vehiculos/${id}/documentos?tipo=${tipo}`, rep.token),
    };
  };
  // C-DOS-BANDEJAS (17 dic 2026): lo que espera al equipo se reparte en dos bandejas, «Cuentas nuevas» y
  // «Documentos por revisar», sin nadie en las dos. Esta prueba trata de LA COLA entera (cualquiera de las dos).
  const cola = async (extra = '') => {
    const pide = async (estado: string) => {
      const r = await equipo('GET', `/datos/admin/kyc?estado=${estado}&cuentas=reales${extra}`);
      expect(r.estado).toBe(200);
      return r.datos as {
        solicitudes: { id: string; porDecidir?: string[]; subido?: { que: string } | null }[];
        totales: Record<string, number> | null;
      };
    };
    const [n, d] = [await pide('cuentas_nuevas'), await pide('por_revisar')];
    return {
      solicitudes: [...n.solicitudes, ...d.solicitudes],
      totales: {
        por_revisar: Number(n.totales?.cuentas_nuevas ?? 0) + Number(n.totales?.por_revisar ?? 0),
      } as Record<string, number> | null,
    };
  };
  const menu = async () => {
    const r = await equipo('GET', '/datos/panel/avisos');
    return (
      (r.datos.menu as { clave: string; cantidad: number }[]).find(
        (x) => x.clave === 'verifications',
      )?.cantidad ?? 0
    );
  };
  return { m, e, equipo, angel, cola, menu };
}

describe('C-POR-REVISAR-UNA-COLA: el caso de Angel Aguiar', () => {
  it('la foto del frente y la de la placa de una moto YA aprobada entran a «Por revisar», cuentan en el menú y la persona sigue mientras le quede una', async () => {
    const s = await escenario();
    const c = await s.angel('Angel Aguiar');
    // Antes de subir las fotos nuevas: la moto está aprobada y no hay nada por revisar de él.
    expect((await s.cola()).solicitudes.some((x) => x.id === c.rep.id)).toBe(false);
    const menuAntes = await s.menu();

    // Sube la foto del frente y la de la placa (la moto sigue aprobada).
    expect((await c.subir('foto_frente')).estado).toBe(201);
    expect((await c.subir('foto_placa')).estado).toBe(201);

    // 1. Sale en «Por revisar», con la etiqueta de lo que espera (su vehículo y sus fotos).
    const q = await s.cola();
    const fila = q.solicitudes.find((x) => x.id === c.rep.id);
    expect(fila, 'Angel debe estar en la cola «Por revisar»').toBeTruthy();
    expect(fila?.porDecidir).toEqual(['vehiculo']);
    expect(fila?.subido?.que).toMatch(/^doc_vehiculo:foto_(frente|placa)$/);
    // 2. La cuenta de la pestaña y el número del menú lo cuentan (una persona, no dos fotos).
    expect(q.totales?.por_revisar).toBeGreaterThanOrEqual(1);
    expect(await s.menu()).toBe(menuAntes + 1);

    // 3. Aprueba UNA foto: la persona sigue en la cola (le queda la otra).
    const { results: docs } = await s.m.DB.prepare(
      'SELECT id, tipo, estado FROM vehiculo_documentos WHERE vehiculo_id = ?',
    )
      .bind(c.id)
      .all<{ id: string; tipo: string; estado: string }>();
    const pendientes = docs.filter((d) => d.estado === 'pendiente');
    expect(pendientes.map((d) => d.tipo).sort()).toEqual(['foto_frente', 'foto_placa']);
    // Una foto no lleva «vence»: se aprueba sin fecha.
    await s.equipo('PUT', `/datos/admin/vehiculos/${c.id}/documentos/${pendientes[0]!.id}`, {
      estado: 'aprobado',
    });
    expect((await s.cola()).solicitudes.some((x) => x.id === c.rep.id)).toBe(true);
    expect(await s.menu()).toBe(menuAntes + 1);

    // 4. Aprueba la otra: sale de la cola y el número vuelve a lo de antes.
    await s.equipo('PUT', `/datos/admin/vehiculos/${c.id}/documentos/${pendientes[1]!.id}`, {
      estado: 'aprobado',
    });
    expect((await s.cola()).solicitudes.some((x) => x.id === c.rep.id)).toBe(false);
    expect(await s.menu()).toBe(menuAntes);
  });

  it('un papel que vuelve a subir tras aprobarse (el seguro) también entra, y un vehículo retirado no', async () => {
    const s = await escenario();
    const c = await s.angel('Conductora Seguro Nuevo');
    expect((await c.subir('seguro')).estado).toBe(201);
    const q = await s.cola();
    expect(q.solicitudes.find((x) => x.id === c.rep.id)?.subido?.que).toBe('doc_vehiculo:seguro');
    // Si retira el vehículo, lo que quedó pendiente ya no espera a nadie.
    await s.m.DB.prepare("UPDATE vehiculos SET estado = 'retirado' WHERE id = ?").bind(c.id).run();
    expect((await s.cola()).solicitudes.some((x) => x.id === c.rep.id)).toBe(false);
  });

  it('«Vence el» solo se pide en los papeles que vencen, nunca en una foto', () => {
    for (const foto of ['foto_frente', 'foto_placa', 'foto_lado', 'foto_interior', 'registro'])
      expect(papelVence(foto), foto).toBe(false);
    for (const papel of [
      'seguro',
      'inspeccion',
      'licencia_moto',
      'licencia_conducir',
      'permiso_sanitario',
    ])
      expect(papelVence(papel), papel).toBe(true);
  });
});

/**
 * C-FICHA-VE-LO-QUE-LA-COLA (17 dic 2026, caso Modesto Farfán VE-PUE-000066): la cola «Documentos por
 * revisar» cuenta TODO documento de vehículo pendiente, pero la ficha solo dibujaba el seguro, el registro
 * y las fotos del vehículo activo. Modesto tenía una INSPECCIÓN pendiente que la ficha no mostraba:
 * Richard aprobó «todo lo que se veía» y él seguía saliendo «esperando hace 10 días». Regla: la cola y la
 * ficha leen exactamente lo mismo; lo que cuenta la cola tiene su tarjeta con sus botones, y al decidirlo
 * la persona sale sola.
 */
describe('C-FICHA-VE-LO-QUE-LA-COLA: la ficha muestra todo lo que la cola cuenta', () => {
  it('cada tipo de documento de vehículo pendiente tiene tarjeta con su acción en la ficha, y al aprobarlos todos la persona sale de la cola', async () => {
    const s = await escenario();
    const c = await s.angel('Modesto Farfán de ejemplo');
    // Todos los tipos que se pueden subir a un vehículo; el seguro y el registro ya se aprobaron antes.
    for (const t of ['inspeccion', 'foto_lado', 'foto_interior', 'foto_frente', 'foto_placa'])
      expect((await c.subir(t)).estado, t).toBe(201);
    // Los tipos que la subida normal no genera hoy pero la tabla acepta (el caso de José Rangel,
    // VE-PUE-000091, y todo lo que la cola puede contar): también deben tener su tarjeta.
    for (const t of ['seguro_pasajeros', 'permiso_sanitario', 'foto_equipo_frio'])
      await s.m.DB.prepare(
        "INSERT INTO vehiculo_documentos (id, vehiculo_id, tipo, clave, estado) VALUES (?, ?, ?, ?, 'pendiente')",
      )
        .bind(`x-${t}-${c.id}`, c.id, t, `vehiculos/${c.id}/${t}`)
        .run();
    const { results: pendientes } = await s.m.DB.prepare(
      "SELECT id, tipo FROM vehiculo_documentos WHERE vehiculo_id = ? AND estado = 'pendiente'",
    )
      .bind(c.id)
      .all<{ id: string; tipo: string }>();
    expect(pendientes.length).toBe(8);

    // La ficha: cada pendiente que cuenta la cola tiene una tarjeta con su acción de aprobar o pedir.
    const ficha = await fichaKyc(s.m.DB, c.rep.id);
    const conAccion = new Set(
      ficha.documentos.flatMap((d) => (d.accion?.tipo === 'vehiculo_doc' ? [d.accion.docId] : [])),
    );
    for (const p of pendientes)
      expect(conAccion.has(p.id), `${p.tipo} pendiente sin tarjeta en la ficha`).toBe(true);
    const inspeccion = ficha.documentos.find((d) => d.papel?.tipo === 'inspeccion');
    expect(inspeccion?.estado).toBe('revision');
    expect(inspeccion?.quien).toBe('equipo');

    // Aprueba exactamente lo que la ficha muestra, nada más: la persona sale de la cola SOLA.
    expect((await s.cola()).solicitudes.some((x) => x.id === c.rep.id)).toBe(true);
    for (const d of ficha.documentos)
      if (d.accion?.tipo === 'vehiculo_doc' && d.estado === 'revision')
        await s.equipo('PUT', `/datos/admin/vehiculos/${c.id}/documentos/${d.accion.docId}`, {
          estado: 'aprobado',
          venceEn: '2030-01-01',
        });
    const { results: quedan } = await s.m.DB.prepare(
      "SELECT tipo FROM vehiculo_documentos WHERE vehiculo_id = ? AND estado = 'pendiente'",
    )
      .bind(c.id)
      .all<{ tipo: string }>();
    expect(quedan, 'lo que la ficha no mostró y la cola sigue contando').toEqual([]);
    expect((await s.cola()).solicitudes.some((x) => x.id === c.rep.id)).toBe(false);
  });

  it('el papel pendiente de su OTRO vehículo también tiene su tarjeta (la ficha solo dibujaba el activo)', async () => {
    const s = await escenario();
    const c = await s.angel('Conductor con dos vehículos');
    const yo = (metodo: string, ruta: string, cuerpo?: unknown) =>
      s.m.llamar(metodo, ruta, cuerpo, c.rep.token);
    const v2 = await yo('POST', '/datos/conductor/vehiculos', {
      tipo: 'carro',
      marca: 'Autos Divoox',
      modelo: 'C200',
      anio: 2022,
      color: 'Gris',
      placa: `CA${String(Math.floor(Math.random() * 1e5)).padStart(5, '0')}`,
      placaEstado: 'FL',
    });
    expect(v2.estado).toBe(201);
    const id2 = v2.datos.id as string;
    const sube = await subirA(
      s.e,
      `/datos/conductor/vehiculos/${id2}/documentos?tipo=inspeccion`,
      c.rep.token,
    );
    expect(sube.estado).toBe(201);
    const { results: pend } = await s.m.DB.prepare(
      "SELECT d.id, d.tipo FROM vehiculo_documentos d JOIN vehiculos v ON v.id = d.vehiculo_id WHERE v.conductor_id = ? AND d.estado = 'pendiente'",
    )
      .bind(c.rep.id)
      .all<{ id: string; tipo: string }>();
    expect(pend.length).toBeGreaterThanOrEqual(1);
    const ficha = await fichaKyc(s.m.DB, c.rep.id);
    const ids = new Set(
      ficha.documentos.flatMap((d) => (d.accion?.tipo === 'vehiculo_doc' ? [d.accion.docId] : [])),
    );
    for (const p of pend) expect(ids.has(p.id), `${p.tipo} pendiente sin tarjeta`).toBe(true);
  });
});

/**
 * C-POR-REVISAR-UNA-COLA, la regla en palabras de Richard (17 dic 2026): «entra a Documentos por revisar
 * todo el que suba un documento, sin importar el estado de su cuenta: rechazada, no puede trabajar
 * todavía, sin enviar o aprobada. Sale sola en cuanto se decide su último documento pendiente.» Su
 * ejemplo: Rene García (VE-ELV-000030) tenía la placa y la foto de su moto por revisar; al aprobarlas
 * debe desaparecer de la lista.
 */
describe('C-POR-REVISAR-UNA-COLA: sin importar el estado de su cuenta', () => {
  for (const cuenta of ['sin_enviar', 'rechazada', 'aprobada'] as const) {
    it(`cuenta «${cuenta}»: sube la placa y la foto de su moto, entra a la cola y al decidir la última sale sola`, async () => {
      const s = await escenario();
      const c = await s.angel(`Rene García de ejemplo ${cuenta.replace('_', ' ')}`);
      if (cuenta !== 'sin_enviar')
        await s.m.DB.prepare(
          "INSERT INTO kyc (usuario_id, estado, doc_frente, selfie, motivo, enviado_en, revisado_en) VALUES (?, ?, 'kyc/doc', 'kyc/cara', ?, datetime('now', '-3 days'), datetime('now', '-2 days'))",
        )
          .bind(
            c.rep.id,
            cuenta === 'rechazada' ? 'rechazado' : 'aprobado',
            cuenta === 'rechazada' ? 'foto borrosa' : '',
          )
          .run();
      expect((await s.cola()).solicitudes.some((x) => x.id === c.rep.id)).toBe(false);
      expect((await c.subir('foto_placa')).estado).toBe(201);
      expect((await c.subir('foto_frente')).estado).toBe(201);

      const q = await s.cola();
      expect(
        q.solicitudes.some((x) => x.id === c.rep.id),
        `cuenta ${cuenta}: debe entrar a «Documentos por revisar»`,
      ).toBe(true);

      // Aprueba lo que muestra su ficha, de uno en uno: sigue en la cola hasta decidir el último.
      const ficha = await fichaKyc(s.m.DB, c.rep.id);
      const porDecidir = ficha.documentos.filter(
        (d) => d.accion?.tipo === 'vehiculo_doc' && d.estado === 'revision',
      );
      expect(porDecidir.length).toBe(2);
      for (const [i, d] of porDecidir.entries()) {
        await s.equipo(
          'PUT',
          `/datos/admin/vehiculos/${c.id}/documentos/${(d.accion as { docId: string }).docId}`,
          { estado: 'aprobado' },
        );
        const sigue = (await s.cola()).solicitudes.some((x) => x.id === c.rep.id);
        expect(sigue, `cuenta ${cuenta}, tras decidir ${i + 1} de 2`).toBe(
          i < porDecidir.length - 1,
        );
      }
    });
  }
});

/**
 * C-FECHA-EN-CADA-DOCUMENTO (17 dic 2026, Richard): cada tarjeta de la ficha dice cuándo se subió su
 * documento (el `creado_en` de su fila) y, si reemplazó a otro, cuándo se subió el anterior; así sabe si
 * una foto es nueva o vieja.
 */
describe('C-FECHA-EN-CADA-DOCUMENTO: la ficha dice cuándo se subió cada documento', () => {
  it('el seguro, la foto del frente y la inspección traen su fecha; la que reemplazó a otra trae también la anterior', async () => {
    const s = await escenario();
    const c = await s.angel('Conductor con fechas');
    expect((await c.subir('foto_frente')).estado).toBe(201);
    // Se vuelve a subir: la primera queda «reemplazada» (con una fecha más vieja).
    await s.m.DB.prepare(
      "UPDATE vehiculo_documentos SET creado_en = '2026-12-01 10:00:00' WHERE vehiculo_id = ? AND tipo = 'foto_frente'",
    )
      .bind(c.id)
      .run();
    expect((await c.subir('foto_frente')).estado).toBe(201);
    expect((await c.subir('inspeccion')).estado).toBe(201);
    const { results } = await s.m.DB.prepare(
      "SELECT id, tipo, estado, creado_en FROM vehiculo_documentos WHERE vehiculo_id = ? AND tipo IN ('foto_frente', 'inspeccion', 'seguro')",
    )
      .bind(c.id)
      .all<{ id: string; tipo: string; estado: string; creado_en: string }>();
    const ficha = await fichaKyc(s.m.DB, c.rep.id);
    const de = (tipo: string) =>
      ficha.documentos.find((d) => d.clave === tipo || d.papel?.tipo === tipo);

    const frente = results.find((r) => r.tipo === 'foto_frente' && r.estado === 'pendiente')!;
    expect(de('foto_frente')?.subido).toEqual({
      en: frente.creado_en,
      anterior: '2026-12-01 10:00:00',
    });
    const insp = results.find((r) => r.tipo === 'inspeccion')!;
    expect(de('inspeccion')?.subido).toEqual({ en: insp.creado_en, anterior: null });
    const seguro = results.find((r) => r.tipo === 'seguro')!;
    expect(de('seguro')?.subido?.en).toBe(seguro.creado_en);
  });
});
