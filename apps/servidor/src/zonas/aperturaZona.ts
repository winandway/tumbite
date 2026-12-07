/**
 * C-ZONA-VALENCIA (6 dic 2026, Richard por Gerencia) — todos los países. El PLAN de apertura de una zona
 * por guion, como se abrieron Ciudad Guayana y El Vigía: una lista de sentencias SQL, todas idempotentes
 * (llaves fijas con INSERT OR IGNORE, o NOT EXISTS), que el guion corre por la consulta de la base y las
 * pruebas corren contra la base de pruebas, dos veces, para comprobar que repetir no duplica nada.
 *
 * Módulo PURO: sin importar valores (solo tipos), para que el guion de Node lo cargue tal cual.
 *
 * Lo que abre: la zona (activa, que exige contacto de pánico para recibir conductores), su área con el
 * polígono, los servicios y las tarifas copiados de la zona modelo (con «no se presentó» y los ajustes de
 * la tarifa), la salida y las rutas del tabulador por bandas de distancia con los precios del modelo, el
 * agente de la ciudad, el regalo de los negocios (apagado) y los cupos de campaña (apagados). La
 * activación con su Gerente es otro paso (`planActivacion`), que el servidor atiende (zonaActivacion.ts).
 */

export type Paso = {
  /** Qué hace, en una línea (para el ensayo y el informe). */
  que: string;
  sql: string;
  params: (string | number | null)[];
  /** Una consulta que devuelve `n` > 0 si el paso ya está hecho (para el ensayo). */
  hecho?: { sql: string; params: (string | number | null)[] };
};

export type Punto = { nombre: string; lat: number; lng: number };

export type Banda = { hastaKm: number | null; grupo: string; moto: number; carro: number };

export type TipoCupoApertura = 'clientes' | 'motos' | 'autos';

export type DatosZona = {
  id: string;
  nombre: string;
  pais: string;
  moneda: string;
  zonaHoraria: string;
  lat: number;
  lng: number;
  radioKm: number;
  region: string;
  idioma: string;
  municipioPcode: string;
  responsableNombre: string;
  area: { id: string; nombre: string; poligono: [number, number][] };
  salida: Punto & { radioKm: number };
  sectores: Punto[];
  radioSectorKm: number;
  bandas: Banda[];
  cupos: { tipo: TipoCupoApertura; monto: number; cupo: number; vigenciaDias: number }[];
  /** Quién firma lo creado (auditoría y columnas «creada_por»). */
  actor: string;
  /** Por qué (va en la auditoría y en el motivo de las tarifas). */
  motivo: string;
};

export type OpcionesApertura = {
  /** La zona de la que se copian servicios, tarifas, agente y regalo de los negocios. */
  modelo: string;
  /** Las columnas de `tarifas_viaje` que se copian (todas menos las de identidad y estado). */
  columnasTarifa: string[];
  /** Las tarifas del modelo, para anotar en cada propuesta cuánto cobraría la tarifa (opcional). */
  tarifas?: Partial<Record<'moto' | 'carro', TarifaCalculo>>;
};

export type TarifaCalculo = {
  base: number;
  por_km: number;
  por_minuto: number;
  minimo: number;
  cargo_fijo: number;
  factor_calle_pb: number;
  velocidad_kmh: number;
};

/** Columnas de `tarifas_viaje` que NUNCA se copian (identidad, estado y firma). */
export const TARIFA_NO_SE_COPIA = [
  'id',
  'zona_id',
  'creada_en',
  'cerrada_en',
  'activa',
  'creada_por',
  'motivo',
];

const SERVICIOS_TABULADOR = ['moto', 'carro'] as const;

/** Distancia en línea recta (km), la misma del servidor. */
export function km(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const r = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * r * Math.asin(Math.sqrt(h));
}

/** La banda de un sector por su distancia a la salida (la última no tiene tope). */
export function bandaDe(bandas: Banda[], distanciaKm: number): Banda {
  const b = bandas.find((x) => x.hastaKm == null || distanciaKm <= x.hastaKm);
  if (!b) throw new Error('las bandas no cubren todas las distancias (la última va sin tope)');
  return b;
}

/** Lo que cobraría la tarifa desde la salida hasta el punto (como cotizarViaje del servidor). */
export function calcular(t: TarifaCalculo, a: Punto, b: Punto): number {
  const kmCalle = (km(a, b) * t.factor_calle_pb) / 10_000;
  const seg = Math.max(60, Math.round((kmCalle / t.velocidad_kmh) * 3600));
  const sub =
    t.base +
    Math.round(t.por_km * kmCalle) +
    Math.round((t.por_minuto * seg) / 60) +
    (t.cargo_fijo ?? 0);
  return Math.max(t.minimo, sub);
}

/** La llave fija de un nombre (sin tildes, minúsculas y guiones). */
export const llave = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

export function cajaDe(p: [number, number][]) {
  const lngs = p.map((x) => x[0]);
  const lats = p.map((x) => x[1]);
  return {
    minLat: Math.min(...lats),
    maxLat: Math.max(...lats),
    minLng: Math.min(...lngs),
    maxLng: Math.max(...lngs),
  };
}

/** Comprueba los datos antes de escribir nada (lanza con el motivo). */
export function validarDatos(d: DatosZona) {
  if (!/^[A-Z]{2}-[A-Z]{3}-[A-Z]+$/.test(d.id)) throw new Error(`id de zona raro: ${d.id}`);
  if (d.area.poligono.length < 3 || d.area.poligono.length > 300)
    throw new Error('el polígono tiene que tener entre 3 y 300 vértices');
  if (d.bandas.at(-1)?.hastaKm != null) throw new Error('la última banda va sin tope');
  for (const b of d.bandas)
    if (!(b.moto > 0 && b.carro > 0 && b.moto < b.carro))
      throw new Error(`banda ${b.grupo}: la moto tiene que quedar más barata que el carro`);
  const nombres = new Set<string>();
  for (const s of d.sectores) {
    const k = llave(s.nombre);
    if (nombres.has(k)) throw new Error(`sector repetido: ${s.nombre}`);
    nombres.add(k);
  }
  for (const c of d.cupos)
    if (!(c.monto > 0 && c.monto <= 2000 && c.cupo > 0)) throw new Error(`cupo raro: ${c.tipo}`);
}

/** La cuenta del robot que firma la auditoría (admin, apagada, sin clave: nadie entra con ella). */
export const pasoRobot = (actor: string): Paso => ({
  que: `cuenta del robot «${actor}» (firma la auditoría; apagada, sin clave)`,
  sql: `INSERT OR IGNORE INTO usuarios (id, correo, nombre, rol, clave_hash, activo, es_prueba)
        VALUES (?, ?, 'Divoox (zonas)', 'admin', '-', 0, 0)`,
  params: [actor, `${actor.replace(/-/g, '.')}@divoox.invalid`],
  hecho: { sql: 'SELECT COUNT(*) AS n FROM usuarios WHERE id = ?', params: [actor] },
});

const auditoria = (actor: string, accion: string, objeto: string, despues: unknown): Paso => ({
  que: `auditoría «${accion}» de ${objeto}`,
  sql: `INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json)
        SELECT ?1, ?2, ?3, NULL, ?4
         WHERE NOT EXISTS (SELECT 1 FROM auditoria_admin WHERE accion = ?2 AND objeto = ?3)`,
  params: [actor, accion, objeto, JSON.stringify(despues)],
  hecho: {
    sql: 'SELECT COUNT(*) AS n FROM auditoria_admin WHERE accion = ? AND objeto = ?',
    params: [accion, objeto],
  },
});

/** El plan completo de apertura, en orden. Cada paso se puede repetir sin duplicar. */
export function planApertura(d: DatosZona, o: OpcionesApertura): Paso[] {
  validarDatos(d);
  const cols = o.columnasTarifa.filter((c) => !TARIFA_NO_SE_COPIA.includes(c));
  if (!cols.includes('servicio_id')) throw new Error('faltan las columnas de la tarifa');
  for (const c of cols)
    if (!/^[a-z_][a-z0-9_]*$/.test(c)) throw new Error(`columna de tarifa rara: ${c}`);
  const pasos: Paso[] = [];
  const z = d.id;

  // 0. La cuenta del robot que firma (como los demás robots: admin, apagada, sin clave).
  pasos.push(pasoRobot(d.actor));

  // 1. Antes que la zona: la marca que exige el contacto de pánico. Así ningún conductor entra en el
  //    instante entre crear la zona y ponerle la marca.
  pasos.push({
    que: 'la zona exige contacto de pánico para recibir conductores',
    sql: "INSERT OR IGNORE INTO config (clave, valor) VALUES (?, '1')",
    params: [`zona_exige_panico:${z}`],
    hecho: {
      sql: 'SELECT COUNT(*) AS n FROM config WHERE clave = ?',
      params: [`zona_exige_panico:${z}`],
    },
  });

  // 2. La zona.
  pasos.push({
    que: `zona ${z} «${d.nombre}» (${d.moneda}, ${d.zonaHoraria}), activa`,
    sql: `INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa,
            region, idioma, municipio_pcode, municipio, responsable_nombre, responsable_telefono,
            foto_puerta_obligatoria)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, '', ?, '', 0)`,
    params: [
      z,
      d.nombre,
      d.pais,
      d.moneda,
      d.zonaHoraria,
      d.lat,
      d.lng,
      d.radioKm,
      d.region,
      d.idioma,
      d.municipioPcode,
      d.responsableNombre,
    ],
    hecho: { sql: 'SELECT COUNT(*) AS n FROM zonas WHERE id = ?', params: [z] },
  });

  // 3. El área comercial con su polígono (gana sobre el radio).
  const k = cajaDe(d.area.poligono);
  pasos.push({
    que: `área «${d.area.nombre}» activa, polígono de ${d.area.poligono.length} vértices`,
    sql: `INSERT OR IGNORE INTO areas (id, zona_id, nombre, estado, poligono, min_lat, max_lat, min_lng, max_lng, prioridad)
          VALUES (?, ?, ?, 'activa', ?, ?, ?, ?, ?, 0)`,
    params: [
      d.area.id,
      z,
      d.area.nombre,
      JSON.stringify(d.area.poligono),
      k.minLat,
      k.maxLat,
      k.minLng,
      k.maxLng,
    ],
    hecho: { sql: 'SELECT COUNT(*) AS n FROM areas WHERE id = ?', params: [d.area.id] },
  });

  // 4. Los servicios, como el modelo (los íconos del cliente salen de aquí: no se agrega ninguno). La
  //    zona nace con todo el catálogo «próximamente» (disparador zonas_catalogo_alta): cada servicio toma
  //    el estado del modelo, una sola vez (queda firmado; lo que una persona decidió después no se pisa).
  pasos.push({
    que: `servicios con el estado de ${o.modelo}`,
    sql: `INSERT INTO servicios_zona (servicio_id, zona_id, estado, motivo, actualizado_por)
          SELECT servicio_id, ?1, estado, motivo, ?3 FROM servicios_zona WHERE zona_id = ?2 AND true
          ON CONFLICT(servicio_id, zona_id) DO UPDATE SET estado = excluded.estado, motivo = excluded.motivo,
            actualizado_por = excluded.actualizado_por, actualizado_en = datetime('now')
           WHERE servicios_zona.actualizado_por IS NULL`,
    params: [z, o.modelo, d.actor],
    hecho: {
      sql: 'SELECT COUNT(*) AS n FROM servicios_zona WHERE zona_id = ? AND actualizado_por = ?',
      params: [z, d.actor],
    },
  });

  // 5. Las tarifas activas de Moto y Carro, copiadas tal cual (con «no se presentó» y los ajustes).
  for (const s of SERVICIOS_TABULADOR)
    pasos.push({
      que: `tarifa de ${s} copiada de ${o.modelo}`,
      sql: `INSERT INTO tarifas_viaje (id, zona_id, ${cols.join(', ')}, activa, creada_por, motivo)
            SELECT ?1, ?2, ${cols.map((c) => `t.${c}`).join(', ')}, 1, ?3, ?4
              FROM tarifas_viaje t
             WHERE t.zona_id = ?5 AND t.servicio_id = ?6 AND t.activa = 1
               AND NOT EXISTS (SELECT 1 FROM tarifas_viaje x WHERE x.zona_id = ?2 AND x.servicio_id = ?6 AND x.activa = 1)
               AND NOT EXISTS (SELECT 1 FROM tarifas_viaje y WHERE y.id = ?1)`,
      params: [`tarifa-${llave(z)}-${s}-apertura`, z, d.actor, d.motivo, o.modelo, s],
      hecho: {
        sql: 'SELECT COUNT(*) AS n FROM tarifas_viaje WHERE zona_id = ? AND servicio_id = ? AND activa = 1',
        params: [z, s],
      },
    });

  // 6. La salida del tabulador y las rutas por bandas (ida desde la salida y vuelta hasta ella).
  pasos.push({
    que: `salida del tabulador «${d.salida.nombre}» (radio ${d.salida.radioKm} km)`,
    sql: 'INSERT OR IGNORE INTO tabulador_salidas (zona_id, nombre, lat, lng, radio_km) VALUES (?, ?, ?, ?, ?)',
    params: [z, d.salida.nombre, d.salida.lat, d.salida.lng, d.salida.radioKm],
    hecho: { sql: 'SELECT COUNT(*) AS n FROM tabulador_salidas WHERE zona_id = ?', params: [z] },
  });
  for (const sector of d.sectores) {
    const dist = km(d.salida, sector);
    const banda = bandaDe(d.bandas, dist);
    for (const s of SERVICIOS_TABULADOR) {
      const precio = s === 'moto' ? banda.moto : banda.carro;
      const base = `${llave(z)}-${s}-${llave(sector.nombre)}`;
      const ida = `ruta-${base}-ida`;
      const vuelta = `ruta-${base}-vuelta`;
      const t = s === 'moto' ? o.tarifas?.moto : o.tarifas?.carro;
      const calculado = t ? calcular(t, d.salida, sector) : null;
      const r = d.radioSectorKm;
      pasos.push({
        que: `${s} ${d.salida.nombre} ⇄ ${sector.nombre} (${dist.toFixed(1)} km, ${banda.grupo}): ${(precio / 100).toFixed(2)} ${d.moneda}`,
        sql: `INSERT OR IGNORE INTO rutas_precio_zona (id, zona_id, servicio_id, moneda, desde_lat, desde_lng, desde_radio_km,
                desde_nombre, hasta_lat, hasta_lng, hasta_radio_km, hasta_nombre, precio, creada_por, actualizada_por, grupo, revisar)
              SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?14, ?15, 0
               WHERE NOT EXISTS (SELECT 1 FROM rutas_precio_zona x WHERE x.zona_id = ?2 AND x.servicio_id = ?3
                                   AND x.activa = 1 AND lower(x.hasta_nombre) = lower(?12) AND x.id <> ?1)`,
        params: [
          ida,
          z,
          s,
          d.moneda,
          d.salida.lat,
          d.salida.lng,
          d.salida.radioKm,
          d.salida.nombre,
          sector.lat,
          sector.lng,
          r,
          sector.nombre,
          precio,
          d.actor,
          banda.grupo,
        ],
        hecho: { sql: 'SELECT COUNT(*) AS n FROM rutas_precio_zona WHERE id = ?', params: [ida] },
      });
      const nombreVuelta = `${d.salida.nombre} · desde ${sector.nombre}`;
      pasos.push({
        que: `${s} vuelta «${nombreVuelta}»`,
        sql: `INSERT OR IGNORE INTO rutas_precio_zona (id, zona_id, servicio_id, moneda, desde_lat, desde_lng, desde_radio_km,
                desde_nombre, hasta_lat, hasta_lng, hasta_radio_km, hasta_nombre, precio, creada_por, actualizada_por, grupo, revisar)
              SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?14, ?15, 0
               WHERE NOT EXISTS (SELECT 1 FROM rutas_precio_zona x WHERE x.zona_id = ?2 AND x.servicio_id = ?3
                                   AND x.activa = 1 AND lower(x.hasta_nombre) = lower(?12) AND x.id <> ?1)`,
        params: [
          vuelta,
          z,
          s,
          d.moneda,
          sector.lat,
          sector.lng,
          r,
          sector.nombre,
          d.salida.lat,
          d.salida.lng,
          d.salida.radioKm,
          nombreVuelta,
          precio,
          d.actor,
          banda.grupo,
        ],
        hecho: {
          sql: 'SELECT COUNT(*) AS n FROM rutas_precio_zona WHERE id = ?',
          params: [vuelta],
        },
      });
      pasos.push({
        que: `propuesta aplicada del tabulador: ${sector.nombre} en ${s}`,
        sql: `INSERT OR IGNORE INTO tabulador_propuestas (id, zona_id, servicio_id, moneda, lugar, grupo, precio, lat, lng,
                radio_km, calculado, estado, ruta_id, ruta_nueva, nota, propuesta_por, decidida_por, decidida_en)
              SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, 'aplicada', ?12, 1, ?13, ?14, ?14, datetime('now')
               WHERE EXISTS (SELECT 1 FROM rutas_precio_zona WHERE id = ?12)
                 AND NOT EXISTS (SELECT 1 FROM tabulador_propuestas x WHERE x.zona_id = ?2 AND x.servicio_id = ?3
                                   AND lower(x.lugar) = lower(?5) AND x.id <> ?1)`,
        params: [
          `prop-${base}`,
          z,
          s,
          d.moneda,
          sector.nombre,
          banda.grupo,
          precio,
          sector.lat,
          sector.lng,
          r,
          calculado,
          ida,
          d.motivo,
          d.actor,
        ],
        hecho: {
          sql: 'SELECT COUNT(*) AS n FROM tabulador_propuestas WHERE id = ?',
          params: [`prop-${base}`],
        },
      });
    }
  }

  // 7. El agente de la ciudad (vender saldo y pagar ganancias en efectivo), como el modelo.
  pasos.push({
    que: `agente de la ciudad copiado de ${o.modelo}`,
    sql: `INSERT OR IGNORE INTO agentes_ciudad (zona_id, activo, paga_en, minimo, tope_conductor_dia, comision_bp,
            doble_firma_desde, actualizado_por)
          SELECT ?1, activo, paga_en, minimo, tope_conductor_dia, comision_bp, doble_firma_desde, ?3
            FROM agentes_ciudad WHERE zona_id = ?2`,
    params: [z, o.modelo, d.actor],
    hecho: { sql: 'SELECT COUNT(*) AS n FROM agentes_ciudad WHERE zona_id = ?', params: [z] },
  });

  // 8. El regalo de bienvenida de los negocios, como el modelo pero APAGADO (lo enciende la activación).
  pasos.push({
    que: `regalo de los negocios copiado de ${o.modelo}, apagado`,
    sql: `INSERT OR IGNORE INTO regalo_comercio_nuevo (zona_id, monto, presupuesto, activo, actualizado_por, tope_diario, vigencia_dias)
          SELECT ?1, monto, presupuesto, 0, ?3, tope_diario, vigencia_dias FROM regalo_comercio_nuevo WHERE zona_id = ?2`,
    params: [z, o.modelo, d.actor],
    hecho: {
      sql: 'SELECT COUNT(*) AS n FROM regalo_comercio_nuevo WHERE zona_id = ?',
      params: [z],
    },
  });

  // 9. Los cupos de campaña, APAGADOS (los enciende la activación, con el Gerente que los paga).
  for (const c of d.cupos)
    pasos.push({
      que: `cupo de campaña «${c.tipo}»: ${c.cupo} personas × ${(c.monto / 100).toFixed(2)} USD, ${c.vigenciaDias} días, apagado`,
      sql: `INSERT OR IGNORE INTO campana_cupos (zona_id, tipo, monto, cupo, vigencia_dias, encendido, actualizado_por)
            VALUES (?, ?, ?, ?, ?, 0, ?)`,
      params: [z, c.tipo, c.monto, c.cupo, c.vigenciaDias, d.actor],
      hecho: {
        sql: 'SELECT COUNT(*) AS n FROM campana_cupos WHERE zona_id = ? AND tipo = ?',
        params: [z, c.tipo],
      },
    });

  // 10. La auditoría de la apertura y el paso de los que esperan su ciudad (los clientes entran ya; los
  //     conductores siguen en espera hasta la activación).
  pasos.push(
    auditoria(d.actor, 'zona.apertura', `zona:${z}`, {
      modelo: o.modelo,
      sectores: d.sectores.length,
      vertices: d.area.poligono.length,
      motivo: d.motivo,
    }),
  );
  pasos.push({
    que: 'pedir al reloj el paso de los que esperan esta ciudad',
    sql: "INSERT OR IGNORE INTO config (clave, valor) VALUES (?, '')",
    params: [`espera_pedida:${z}`],
  });
  return pasos;
}

/**
 * El paso único de activación: deja el pedido que el servidor atiende en su vuelta del minuto
 * (zonaActivacion.ts): contacto de pánico, cuenta del Gerente, su equipo, Gerente oficial y cupos.
 */
export function planActivacion(zonaId: string, nombre: string, telefono: string): Paso[] {
  const tel = telefono.replace(/[^\d+]/g, '');
  if (!/^\+\d{10,15}$/.test(tel)) throw new Error('el celular va con + y el código del país');
  if (nombre.trim().length < 3) throw new Error('falta el nombre');
  return [
    {
      que: `activar ${zonaId} con su Gerente ${nombre.trim()} (${tel.slice(0, 5)}…)`,
      sql: `INSERT INTO config (clave, valor) VALUES (?, ?)
            ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor`,
      params: [`zona_activar:${zonaId}`, JSON.stringify({ nombre: nombre.trim(), telefono: tel })],
    },
  ];
}

/** Lo que se comprueba al final (cada consulta devuelve `n`, y `minimo` es lo que tiene que dar). */
export function verificacion(
  d: DatosZona,
): { que: string; sql: string; params: string[]; minimo: number }[] {
  const z = d.id;
  return [
    {
      que: 'zona activa',
      sql: 'SELECT COUNT(*) AS n FROM zonas WHERE id = ? AND activa = 1',
      params: [z],
      minimo: 1,
    },
    {
      que: 'área activa',
      sql: "SELECT COUNT(*) AS n FROM areas WHERE zona_id = ? AND estado = 'activa'",
      params: [z],
      minimo: 1,
    },
    {
      que: 'marca de pánico',
      sql: "SELECT COUNT(*) AS n FROM config WHERE clave = ? AND valor = '1'",
      params: [`zona_exige_panico:${z}`],
      minimo: 1,
    },
    {
      que: 'servicios',
      sql: 'SELECT COUNT(*) AS n FROM servicios_zona WHERE zona_id = ?',
      params: [z],
      minimo: 1,
    },
    {
      que: 'tarifas activas (moto y carro)',
      sql: "SELECT COUNT(*) AS n FROM tarifas_viaje WHERE zona_id = ? AND activa = 1 AND servicio_id IN ('moto', 'carro')",
      params: [z],
      minimo: 2,
    },
    {
      que: 'salida del tabulador',
      sql: 'SELECT COUNT(*) AS n FROM tabulador_salidas WHERE zona_id = ?',
      params: [z],
      minimo: 1,
    },
    {
      que: 'rutas del tabulador',
      sql: 'SELECT COUNT(*) AS n FROM rutas_precio_zona WHERE zona_id = ? AND activa = 1',
      params: [z],
      minimo: d.sectores.length * 4,
    },
    {
      que: 'cupos de campaña',
      sql: 'SELECT COUNT(*) AS n FROM campana_cupos WHERE zona_id = ?',
      params: [z],
      minimo: d.cupos.length,
    },
  ];
}
