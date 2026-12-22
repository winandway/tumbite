import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CIUDAD_PRUEBAS_VENEZUELA as CCS,
  DOCUMENTOS_VEHICULO_PASAJEROS,
  NOMBRE_SEGURO,
  casillaSeguro,
  listaPapelesDeFabrica,
  nombreDePapel,
  normalizarLista,
  perfilPasajeros,
  textosDePaso,
} from '@tumbite/compartido';
import { abrirCaracas, conductorListoVe, escenarioVe, subirA } from './pruebas/motoVe';
import { SQL_UNIR_SEGUROS, unirSeguros } from './seguroUnico';

/**
 * C-SEGURO-UNICO (12 dic 2026, decisión de negocio de Richard) — todos los países.
 * Al conductor se le pide UN solo papel, «Seguro». No hay «seguro del pasajero» aparte ni se explica
 * qué cubre. Quien ya había subido cualquiera de los dos queda cumplido.
 */
describe('C-SEGURO-UNICO: un solo papel, «Seguro»', () => {
  it('lo que se le pide al conductor no trae el seguro de pasajeros, y el papel se llama «Seguro»', () => {
    for (const lista of Object.values(DOCUMENTOS_VEHICULO_PASAJEROS)) {
      expect(lista).toContain('seguro');
      expect(lista).not.toContain('seguro_pasajeros');
    }
    for (const pais of ['VE', 'PE', 'US', 'CO']) {
      const perfil = perfilPasajeros(pais);
      const l = normalizarLista(listaPapelesDeFabrica(perfil), perfil, []);
      const seguros = l.papeles.filter((p) => p.tipo.startsWith('seguro'));
      expect(seguros.length, pais).toBeGreaterThan(0);
      for (const p of seguros) {
        expect(p.tipo, pais).toBe('seguro');
        expect({ es: p.es, en: p.en }, pais).toEqual(NOMBRE_SEGURO);
        expect(p.tambien, pais).toBeUndefined();
        expect(p.vence, pais).toBe(true);
      }
      for (const ingles of [false, true]) {
        // C-SEGURO-NO-CERTIFICADO (18 dic 2026): el paso de la cámara dice qué papel va (la póliza
        // del vehículo, con el nombre de su país) y nunca habla de pasajeros ni de coberturas.
        const t = textosDePaso('seguro', pais, ingles);
        expect(t.nombre, pais).toBe(casillaSeguro(pais, ingles).nombre);
        expect(t.nombre, pais).not.toMatch(/pasajer|passenger|cubre|cover/i);
      }
    }
    expect(nombreDePapel('seguro', 'es')).toBe('Seguro');
    expect(nombreDePapel('seguro', 'en')).toBe('Insurance');
  });

  it('una lista guardada antes, con el seguro de pasajeros y su «también», lo pierde al leerse', () => {
    const ve = perfilPasajeros('VE');
    const vieja = listaPapelesDeFabrica(ve);
    vieja.papeles = vieja.papeles.map((p) =>
      p.tipo === 'seguro'
        ? {
            ...p,
            es: 'Póliza RCV',
            en: 'RCV liability insurance policy',
            tambien: ['seguro_pasajeros'],
          }
        : p,
    );
    vieja.papeles.push({
      tipo: 'seguro_pasajeros',
      donde: 'vehiculo',
      servicios: ['moto'],
      es: 'Seguro que cubre a los pasajeros',
      en: 'Rider coverage insurance',
      vence: true,
      foto: true,
      frena: true,
    });
    const l = normalizarLista(vieja, ve, []);
    expect(l.papeles.some((p) => p.tipo === 'seguro_pasajeros')).toBe(false);
    const seguro = l.papeles.find((p) => p.tipo === 'seguro');
    expect(seguro?.es).toBe('Seguro');
    expect(seguro?.en).toBe('Insurance');
    expect(seguro?.tambien).toBeUndefined();
  });

  it('con UN solo seguro aprobado el conductor de Moto recibe viajes y su lista de papeles dice «Seguro» una vez', async () => {
    const e = await escenarioVe();
    expect((await abrirCaracas(e)).estado).toBe(201);
    const { rep } = await conductorListoVe(e, 2000);
    const docs = await e.m.DB.prepare(
      `SELECT d.tipo FROM vehiculo_documentos d JOIN vehiculos v ON v.id = d.vehiculo_id
        WHERE v.conductor_id = ? AND d.estado = 'aprobado' AND d.tipo LIKE 'seguro%'`,
    )
      .bind(rep.id)
      .all<{ tipo: string }>();
    expect(docs.results.map((d) => d.tipo)).toEqual(['seguro']);
    // El mismo papel dejó cumplidos los dos requisitos del catálogo.
    const cumple = await e.m.DB.prepare(
      `SELECT requisito FROM cumplimientos WHERE conductor_id = ? AND estado = 'aprobado'
        AND requisito IN ('seguro_vehiculo', 'seguro_pasajeros') ORDER BY requisito`,
    )
      .bind(rep.id)
      .all<{ requisito: string }>();
    expect(cumple.results.map((c) => c.requisito)).toEqual(['seguro_pasajeros', 'seguro_vehiculo']);
    // Y el reparto lo ve (la vista que usa para ofrecer viajes), ya fuera de su plazo de papeles.
    await e.m.DB.prepare('DELETE FROM plazo_papeles WHERE conductor_id = ?').bind(rep.id).run();
    const elegible = await e.m.DB.prepare(
      "SELECT 1 AS si FROM conductores_elegibles WHERE conductor_id = ? AND servicio_id = 'moto'",
    )
      .bind(rep.id)
      .first<{ si: number }>();
    expect(elegible?.si).toBe(1);
    for (const idioma of ['es', 'en']) {
      const r = await e.m.crudo('/datos/conductor/servicios/moto/requisitos', {
        headers: { authorization: `Bearer ${rep.token}`, 'x-idioma': idioma },
      });
      const d = (await r.json()) as {
        verificados: { requisito: string; nombre: string }[];
        faltan: { requisito: string; nombre: string }[];
      };
      // Con su seguro aprobado, no le falta ningún seguro: ni el suyo ni «el de pasajeros».
      expect(d.faltan.some((x) => x.requisito.startsWith('seguro'))).toBe(false);
    }
  });

  it('una app vieja que todavía sube «seguro de pasajeros» sube, en realidad, el seguro', async () => {
    const e = await escenarioVe();
    expect((await abrirCaracas(e)).estado).toBe(201);
    const rep = await e.m.cuenta('repartidor', 'Conductor de ejemplo');
    const yo = (metodo: string, ruta: string, cuerpo?: unknown) =>
      e.m.llamar(metodo, ruta, cuerpo, rep.token);
    expect((await yo('PUT', '/datos/conductor/ciudad', { zonaId: CCS.id })).estado).toBe(200);
    const v = await yo('POST', '/datos/conductor/vehiculos', {
      tipo: 'moto',
      marca: 'Motos Divoox',
      modelo: 'M150',
      anio: 2023,
      color: 'Negro',
      placa: 'AB123456',
      placaEstado: 'VE',
    });
    const vehiculo = (v.datos as { id: string }).id;
    expect(
      (
        await subirA(
          e,
          `/datos/conductor/vehiculos/${vehiculo}/documentos?tipo=seguro_pasajeros`,
          rep.token,
        )
      ).estado,
    ).toBe(201);
    const { results } = await e.m.DB.prepare(
      "SELECT tipo FROM vehiculo_documentos WHERE vehiculo_id = ? AND estado != 'reemplazado'",
    )
      .bind(vehiculo)
      .all<{ tipo: string }>();
    expect(results.map((r) => r.tipo)).toEqual(['seguro']);
    const papeles = (await yo('GET', '/datos/conductor/papeles')).datos as {
      perfil: { documentosVehiculo: Record<string, string[]> };
    };
    expect(papeles.perfil.documentosVehiculo.moto).not.toContain('seguro_pasajeros');
    expect(papeles.perfil.documentosVehiculo.carro).not.toContain('seguro_pasajeros');
    // En lo que le falta para Moto, el seguro sale UNA vez, se llama «Seguro» y ya está en revisión.
    for (const idioma of ['es', 'en']) {
      const r = await e.m.crudo('/datos/conductor/servicios/moto/requisitos', {
        headers: { authorization: `Bearer ${rep.token}`, 'x-idioma': idioma },
      });
      const d = (await r.json()) as {
        faltan: { requisito: string; nombre: string; estado: string }[];
      };
      const seguros = d.faltan.filter((x) => x.requisito.startsWith('seguro'));
      expect(seguros.map((x) => [x.nombre, x.estado])).toEqual([
        [idioma === 'en' ? 'Insurance' : 'Seguro', 'pendiente'],
      ]);
    }
  });
});

describe('C-SEGURO-UNICO: la reparación que une lo que ya estaba subido', () => {
  /** Un vehículo con los papeles que se le digan: [tipo, estado, días para vencer (null = sin fecha)]. */
  async function conVehiculos(casos: Record<string, [string, string, number | null, string?][]>) {
    const e = await escenarioVe();
    const db = e.m.DB;
    const ids = new Map<string, { conductor: string; vehiculo: string }>();
    let n = 0;
    for (const [nombre, docs] of Object.entries(casos)) {
      const rep = await e.m.cuenta('repartidor', 'Conductor de ejemplo');
      const vehiculo = `veh-${nombre}`;
      await db
        .prepare(
          "INSERT INTO vehiculos (id, conductor_id, tipo, marca, modelo, color, placa, placa_estado, anio, estado) VALUES (?, ?, 'moto', 'Motos Divoox', 'M150', 'Negro', ?, 'VE', 2023, 'en_revision')",
        )
        .bind(vehiculo, rep.id, `AB${String(++n).padStart(6, '0')}`)
        .run();
      for (const [tipo, estado, dias, clave] of docs)
        await db
          .prepare(
            `INSERT INTO vehiculo_documentos (id, vehiculo_id, tipo, clave, estado, vence_en, revisado_por)
             VALUES (?, ?, ?, ?, ?, CASE WHEN ?6 IS NULL THEN NULL ELSE datetime('now', ?6 || ' days') END, ?)`,
          )
          .bind(
            `${vehiculo}-${tipo}`,
            vehiculo,
            tipo,
            clave ?? `${vehiculo}/${tipo}.jpg`,
            estado,
            dias === null ? null : String(dias),
            estado === 'aprobado' ? e.admin.id : null,
          )
          .run();
      ids.set(nombre, { conductor: rep.id, vehiculo });
    }
    // La reparación ya corrió al arrancar la base de pruebas: se le quita la marca para verla correr.
    await db.prepare("DELETE FROM config WHERE clave LIKE 'reparacion:seguro-unico:%'").run();
    const vivos = async (nombre: string) =>
      (
        await db
          .prepare(
            "SELECT id, tipo, estado FROM vehiculo_documentos WHERE vehiculo_id = ? AND estado IN ('pendiente', 'aprobado', 'rechazado') ORDER BY id",
          )
          .bind(ids.get(nombre)?.vehiculo)
          .all<{ id: string; tipo: string; estado: string }>()
      ).results.map((d) => `${d.id.split('-').pop()}→${d.tipo}:${d.estado}`);
    const cumple = async (nombre: string) =>
      (
        await db
          .prepare(
            "SELECT requisito FROM cumplimientos WHERE conductor_id = ? AND vehiculo_id = ? AND estado = 'aprobado' ORDER BY requisito",
          )
          .bind(ids.get(nombre)?.conductor, ids.get(nombre)?.vehiculo)
          .all<{ requisito: string }>()
      ).results.map((c) => c.requisito);
    return { db, vivos, cumple };
  }

  it('nadie pierde lo aprobado, no queda ningún seguro de pasajeros vivo y hay un solo seguro por vehículo', async () => {
    const { db, vivos, cumple } = await conVehiculos({
      // El caso más común en producción: su seguro aprobado y el de pasajeros «en espera».
      aprobadoYespera: [
        ['seguro', 'aprobado', 300],
        ['seguro_pasajeros', 'pendiente', 300],
      ],
      // Solo tenía aprobado el de pasajeros (y el otro a medias): queda cumplido con ese.
      soloPasajeros: [
        ['seguro', 'pendiente', null],
        ['seguro_pasajeros', 'aprobado', 300],
      ],
      // Los dos en revisión con el mismo archivo: se revisa uno.
      gemelos: [
        ['seguro', 'pendiente', null, 'mismo.jpg'],
        ['seguro_pasajeros', 'pendiente', null, 'mismo.jpg'],
      ],
      // Solo subió el de pasajeros: ese es su seguro, en revisión.
      soloSubioPasajeros: [['seguro_pasajeros', 'pendiente', null]],
      // Su seguro venció y había subido el de pasajeros: se revisa lo que subió.
      vencidoYnuevo: [
        ['seguro', 'aprobado', -5],
        ['seguro_pasajeros', 'pendiente', 200],
      ],
      // Nada de pasajeros: no se le toca nada.
      soloSeguro: [['seguro', 'aprobado', 300]],
    });
    const filas = await unirSeguros(db);
    expect(filas).toHaveLength(SQL_UNIR_SEGUROS.length);

    expect(await vivos('aprobadoYespera')).toEqual(['seguro→seguro:aprobado']);
    expect(await cumple('aprobadoYespera')).toEqual(['seguro_pasajeros', 'seguro_vehiculo']);

    expect(await vivos('soloPasajeros')).toEqual(['seguro_pasajeros→seguro:aprobado']);
    expect(await cumple('soloPasajeros')).toEqual(['seguro_pasajeros', 'seguro_vehiculo']);

    expect(await vivos('gemelos')).toEqual(['seguro→seguro:pendiente']);
    expect(await cumple('gemelos')).toEqual([]);

    expect(await vivos('soloSubioPasajeros')).toEqual(['seguro_pasajeros→seguro:pendiente']);
    expect(await vivos('vencidoYnuevo')).toEqual(['seguro_pasajeros→seguro:pendiente']);
    expect(await cumple('vencidoYnuevo')).toEqual([]);

    expect(await vivos('soloSeguro')).toEqual(['seguro→seguro:aprobado']);
    expect(await cumple('soloSeguro')).toEqual(['seguro_pasajeros', 'seguro_vehiculo']);

    const quedan = await db
      .prepare(
        "SELECT COUNT(*) AS n FROM vehiculo_documentos WHERE tipo = 'seguro_pasajeros' AND estado IN ('pendiente', 'aprobado', 'rechazado')",
      )
      .first<{ n: number }>();
    expect(quedan?.n).toBe(0);
    const repetidos = await db
      .prepare(
        "SELECT COUNT(*) AS n FROM (SELECT vehiculo_id FROM vehiculo_documentos WHERE tipo = 'seguro' AND estado IN ('pendiente', 'aprobado', 'rechazado') GROUP BY vehiculo_id HAVING COUNT(*) > 1)",
      )
      .first<{ n: number }>();
    expect(repetidos?.n).toBe(0);
    // Corre una sola vez: la segunda no hace nada.
    expect(await unirSeguros(db)).toBeNull();
  });
});

describe('C-SEGURO-UNICO: ningún texto pide ni explica el «seguro del pasajero»', () => {
  const RAIZ = join(__dirname, '..', '..', '..');

  it('la revisión automática solo mira que sea un seguro legible y vigente, nunca qué cubre', () => {
    const ia = readFileSync(join(__dirname, 'verificacionIa.ts'), 'utf8');
    const clase = ia.split('\n').find((l) => l.includes('seguro = ')) ?? '';
    expect(clase).toContain('sin importar qué cubre ni de qué tipo es');
    expect(clase).not.toMatch(/RCV|SOAT|responsabilidad civil|pasajer/i);
    // La regla que aprueba sola: verde, con su fecha leída y vigente. Nada sobre coberturas.
    const regla = readFileSync(join(__dirname, 'kycAutoRegla.ts'), 'utf8');
    expect(regla).not.toMatch(/cobertura|coverage|cubre|pasajer|RCV|SOAT/i);
    expect(regla).toContain("dudas.push('sin_fecha')");
    expect(regla).toContain("dudas.push('vencido')");
  });
  const CARPETAS = [
    'apps/repartidor/src',
    'apps/cliente/src',
    'apps/panel/src',
    // C-DOMINIO-DIVISIONES: el panel de empresas de Divoox Flex vive aparte.
    'apps/flex/src',
    'apps/servidor/src',
    'packages/compartido/src',
    'packages/movil/src',
  ];
  /** Lo que nombra el seguro del pasajero como papel, o explica qué cubre el seguro. */
  const PROHIBIDO = [
    /segur\w*\s+(del?|de los|para( los)?|que cubre (al?|a los))\s+pasajer/i,
    /p[oó]liza\w*\s+((del?|de los|para( los)?) (pasajer|ocupant)|que cubre)/i,
    /p[oó]liza (de responsabilidad civil|RCV)/i,
    /\bSOAT\b/,
    /(passenger|rider|rideshare)s?\s+(coverage|insurance)/i,
    /cover(s|ing) (the rider|your riders?|riders|the passengers?|your passengers|passengers)/i,
    /liability (insurance|policy)/i,
    /ya cubre a (tus|los) (pasajeros|ocupantes)|ya cubre al pasajero/i,
  ];
  /**
   * Lo único que puede seguir nombrándolo: la regla misma, los textos legales (no se tocan: los decide
   * Richard), la confirmación del equipo al ABRIR un país (habla del seguro de la empresa, no del
   * papel del conductor) y la pregunta que Camila reconoce para contestar que es uno solo.
   */
  const PERMITIDO = [
    /seguroUnico(\.test)?\.ts$/,
    /apps\/panel\/src\/sitio\/legales\.ts$/,
    /apps\/servidor\/src\/camila\/frecuentes(\.test)?\.ts$/,
  ];
  const LINEA_PERMITIDA =
    /lo legal y el seguro de pasajeros de ese país|the legal work and (passenger|rider) insurance for that country/;

  function archivos(dir: string): string[] {
    return readdirSync(dir).flatMap((n) => {
      const ruta = join(dir, n);
      if (n === 'node_modules' || n === 'dist') return [];
      if (statSync(ruta).isDirectory()) return archivos(ruta);
      return /\.(ts|tsx)$/.test(n) && !/\.test\.tsx?$/.test(n) ? [ruta] : [];
    });
  }

  it('ni en Driver, ni en los paneles, ni en los recordatorios, ni en Docs, ni en la ayuda', () => {
    const hallazgos: string[] = [];
    for (const carpeta of CARPETAS)
      for (const ruta of archivos(join(RAIZ, carpeta))) {
        const rel = relative(RAIZ, ruta);
        if (PERMITIDO.some((p) => p.test(rel))) continue;
        readFileSync(ruta, 'utf8')
          .split('\n')
          .forEach((linea, i) => {
            // Los comentarios del código pueden contar la historia; lo que se revisa es el texto.
            if (/^\s*(\/\/|\*|\/\*|--)/.test(linea) || LINEA_PERMITIDA.test(linea)) return;
            if (PROHIBIDO.some((p) => p.test(linea)))
              hallazgos.push(`${rel}:${i + 1}: ${linea.trim().slice(0, 140)}`);
          });
      }
    expect(hallazgos).toEqual([]);
  });
});
