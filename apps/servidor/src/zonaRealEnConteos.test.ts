import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { conductoresDeCiudad, cuentaDeConductor } from './saldoConductores';
import { idsConductoresEnZonaSql } from './cuentaPais';
import { mundo } from './pruebas/ayuda';

/**
 * C-ZONA-REAL-EN-CONTEOS (6 dic 2026, medido en producción) — todos los países. La columna
 * `repartidores.zona_id` nace en Miami (su valor por defecto). La zona REAL del conductor es la de su
 * fila solo si salió de una ubicación, de una elección o la puso el equipo; si no, la de su cuenta
 * (`zonaRealSql`). Los conteos, listas y repartos por ciudad leían la columna cruda: cinco conductores
 * venezolanos (cuentas de Agua Blanca, Caja Seca y Nueva Bolivia) contaban en Miami.
 */
const PUEBLO = 'VE-ZZ-AGUA';
const MIAMI = 'US-FL-MIAMI';

async function escenario() {
  const m = mundo({}, { host: 'staging.tumbite.com' });
  const q = (sql: string, ...v: unknown[]) =>
    m.DB.prepare(sql)
      .bind(...v)
      .run();
  await q(
    "INSERT OR IGNORE INTO zonas (id, nombre, pais, lat, lng, activa) VALUES (?, 'Agua Blanca', 'VE', 8.6, -71.6, 1)",
    PUEBLO,
  );
  const admin = await m.cuenta('admin', 'Equipo Divoox');
  // El venezolano: fila en el valor por defecto (sin ubicación ni elección), cuenta en su pueblo.
  const ve = await m.cuenta('repartidor', 'Conductor Agua Blanca');
  await q(
    `INSERT INTO repartidores (usuario_id, zona_id) VALUES (?, '${MIAMI}')
     ON CONFLICT(usuario_id) DO UPDATE SET zona_id = '${MIAMI}', ubicacion_en = NULL, ciudad_elegida_en = NULL`,
    ve.id,
  );
  await q('UPDATE usuarios SET zona_id = ? WHERE id = ?', PUEBLO, ve.id);
  // El de Miami de verdad: su ubicación lo puso ahí.
  const mia = await m.cuenta('repartidor', 'Conductor Miami');
  await q(
    `INSERT INTO repartidores (usuario_id, zona_id, ubicacion_en) VALUES (?, '${MIAMI}', datetime('now'))
     ON CONFLICT(usuario_id) DO UPDATE SET zona_id = '${MIAMI}', ubicacion_en = datetime('now')`,
    mia.id,
  );
  return { m, admin, ve, mia };
}

describe('C-ZONA-REAL-EN-CONTEOS · los conductores cuentan en su zona real', () => {
  it('la subconsulta de ids da al venezolano en su pueblo y no en Miami', async () => {
    const { m, ve, mia } = await escenario();
    const ids = async (z: string) =>
      (
        await m.DB.prepare(idsConductoresEnZonaSql('?1')).bind(z).all<{ usuario_id: string }>()
      ).results.map((f) => f.usuario_id);
    expect(await ids(PUEBLO)).toEqual([ve.id]);
    expect(await ids(MIAMI)).toContain(mia.id);
    expect(await ids(MIAMI)).not.toContain(ve.id);
  });

  it('Zonas y Ciudades del panel cuentan al venezolano en su pueblo', async () => {
    const { m, admin } = await escenario();
    const zonas = await m.llamar('GET', '/datos/admin/zonas?cuentas=todas', undefined, admin.token);
    expect(zonas.estado).toBe(200);
    const pueblo = zonas.datos.zonas.find((z: { id: string }) => z.id === PUEBLO);
    expect(pueblo.repartidores).toBe(1);
    const ciudades = await m.llamar('GET', '/datos/admin/ciudades', undefined, admin.token);
    expect(ciudades.estado).toBe(200);
    const lista = (ciudades.datos.ciudades ?? ciudades.datos) as {
      id: string;
      repartidores: number;
    }[];
    const c = lista.find((z) => z.id === PUEBLO);
    expect(c, JSON.stringify(ciudades.datos)).toBeTruthy();
    expect(c?.repartidores).toBe(1);
  });

  it('la lista de Conductores filtrada por su pueblo lo trae (y la de Miami no)', async () => {
    const { m, admin, ve, mia } = await escenario();
    const ids = async (z: string) =>
      (
        await m.llamar(
          'GET',
          `/datos/admin/repartidores?zona=${z}&cuentas=todas`,
          undefined,
          admin.token,
        )
      ).datos.repartidores.map((r: { id: string }) => r.id);
    expect(await ids(PUEBLO)).toEqual([ve.id]);
    const deMiami = await ids(MIAMI);
    expect(deMiami).toContain(mia.id);
    expect(deMiami).not.toContain(ve.id);
  });

  it('el saldo y el regalo se deciden con la ciudad de su cuenta, no con Miami', async () => {
    const { m, ve } = await escenario();
    expect((await cuentaDeConductor(m.DB, ve.id)).zonaId).toBe(PUEBLO);
    expect((await conductoresDeCiudad(m.DB, PUEBLO)).conductores.map((c) => c.id)).toEqual([ve.id]);
    expect((await conductoresDeCiudad(m.DB, MIAMI)).conductores.map((c) => c.id)).not.toContain(
      ve.id,
    );
  });

  it('«Sin equipo» de su pueblo lo trae para asignarlo', async () => {
    const { m, admin, ve } = await escenario();
    const r = await m.llamar('GET', `/datos/admin/lineas?zona=${PUEBLO}`, undefined, admin.token);
    expect(r.estado).toBe(200);
    expect(r.datos.sinLinea.map((x: { id: string }) => x.id)).toContain(ve.id);
  });
});

/**
 * El candado de texto: ninguna consulta del servidor vuelve a comparar la zona CRUDA de la fila del
 * conductor (`r.zona_id = …`, `= d.zona_id`, `GROUP BY d.zona_id`) ni a usar
 * `COALESCE(r.zona_id, u.zona_id)`. Se usa `zonaRealSql`, `zonaDeLaFichaSql`,
 * `idsConductoresEnZonaSql` o `contarConductoresEnZonaSql` (cuentaPais.ts). Cada excepción lleva su
 * motivo y se revisa si cambia.
 */
const EXCEPCIONES: { archivo: string; fragmento?: string; motivo: string }[] = [
  // La vista de elegibles es el despacho: el conductor que recibe viajes está conectado y su ubicación
  // ya fijó la zona de su fila (fijarZonaPorUbicacion al conectarse).
  { archivo: 'esquemaFase3.ts', motivo: 'vista conductores_elegibles (despacho)' },
  // Disparadores creados con IF NOT EXISTS: cambiarlos exige una migración aparte (anotado en FILA.md).
  { archivo: 'esquemaPlazo.ts', motivo: 'disparadores ya creados en producción; migración aparte' },
  // Lee la ELECCIÓN del propio conductor (ciudad_elegida_en dice si es real); el país al elegir sale
  // de su cuenta en la misma ruta.
  {
    archivo: 'rutas/conductorPapeles.ts',
    fragmento: 'r.ciudad_elegida_en',
    motivo: 'elección de ciudad del propio conductor',
  },
  // Mueve la posición de conductores CONECTADOS de esa zona (el GPS en vivo).
  { archivo: 'rutas/interno.ts', fragmento: 'repartidores.conectado = 1', motivo: 'GPS en vivo' },
  // La ficha del equipo toma la ciudad con zonaRealDe; esta columna es solo de apoyo.
  {
    archivo: 'rutas/superadmin.ts',
    fragmento: 'LEFT JOIN zonas z ON z.id = d.zona_id WHERE u.id = ?',
    motivo: 'ficha: la ciudad sale de zonaRealDe',
  },
];
const exceptuada = (archivo: string, cadena: string) =>
  EXCEPCIONES.some((e) => e.archivo === archivo && (!e.fragmento || cadena.includes(e.fragmento)));

function archivosDelServidor(dir: string, salida: string[] = []) {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) {
      if (n !== 'pruebas') archivosDelServidor(p, salida);
    } else if (p.endsWith('.ts') && !p.endsWith('.test.ts')) salida.push(p);
  }
  return salida;
}
const NO_ALIAS = /^(de|y|con|por|del|son|sin|se|que|est|as|nace|a)$/i;

describe('C-ZONA-REAL-EN-CONTEOS · candado de texto', () => {
  it('ninguna consulta compara la zona cruda de la fila del conductor', () => {
    const raiz = __dirname;
    const hallazgos: string[] = [];
    for (const a of archivosDelServidor(raiz)) {
      const nombre = relative(raiz, a);
      const texto = readFileSync(a, 'utf8');
      if (
        /COALESCE\((r|d|ard)\.zona_id, (u|aru)\.zona_id\)/.test(texto) &&
        nombre !== 'cuentaPais.ts'
      )
        hallazgos.push(`${nombre}: COALESCE(fila, cuenta) — usa zonaDeLaFichaSql`);
      const cadenas =
        texto.match(/`(?:[^`\\]|\\.)*`|'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"/g) ?? [];
      for (const c of cadenas) {
        if (exceptuada(nombre, c)) continue;
        // eslint-disable-next-line security/detect-unsafe-regex -- solo pruebas, sobre el código propio
        const alias = [...c.matchAll(/\brepartidores\s+(?:AS\s+)?([a-z]{1,4})\b/gi)]
          .map((x) => x[1] as string)
          .filter((x) => !NO_ALIAS.test(x));
        if (/UPDATE repartidores\b/i.test(c)) alias.push('repartidores');
        for (const al of new Set(alias)) {
          // eslint-disable-next-line security/detect-non-literal-regexp -- alias de 1 a 4 letras del código propio
          const re = new RegExp(
            `\\b${al}\\.zona_id\\s*(?:=|IN\\b)|=\\s*${al}\\.zona_id\\b|GROUP BY ${al}\\.zona_id`,
          );
          if (re.test(c)) hallazgos.push(`${nombre}: ${c.replace(/\s+/g, ' ').slice(0, 160)}`);
        }
      }
    }
    expect(hallazgos, hallazgos.join('\n')).toEqual([]);
  });
});
