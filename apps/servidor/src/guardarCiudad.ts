import {
  horaDeCiudadNueva,
  idiomaDeFabrica,
  zonaDeFabrica,
  zonaHorariaReal,
} from '@tumbite/compartido';
import { exigirCodigoDeNueva } from './codigoCiudad';
import { ErrorDatos } from './validar';

/**
 * C-ZONA-GUARDAR-SIN-PISAR (26 dic 2026) — todos los países. La ÚNICA pieza que crea o pone al día una
 * ciudad desde el panel. La usan las tres puertas: Zonas, abrir un servicio de viajes y abrir Comida.
 *
 * En una ciudad que ya existe solo cambia lo que llega escrito; su moneda y su país no cambian nunca por
 * aquí (sus tarifas, topes y saldos están en esa moneda). Una nueva nace completa con lo de su país.
 */
export interface CiudadEscrita {
  id: string;
  pais: string;
  nombre?: string;
  moneda?: string;
  zonaHoraria?: string;
  lat?: number;
  lng?: number;
  radioKm?: number;
  activa?: boolean;
  region?: string;
  idioma?: 'en' | 'es';
}
interface CiudadGuardada {
  pais: string;
  moneda: string;
  lat: number;
  lng: number;
}
export interface PlanCiudad {
  existia: boolean;
  /** La moneda real de la ciudad: la que ya tiene o, si es nueva, la escrita o la de su país. */
  moneda: string;
  /** Es nueva o cambió su punto central. */
  movida: boolean;
  escribir: () => Promise<void>;
}

/**
 * Lee la ciudad y revisa lo escrito SIN guardar nada: si algo no se puede, lanza el error. Lo devuelto
 * trae `escribir()`, que se llama al final, cuando la puerta ya hizo sus propias comprobaciones.
 */
export async function prepararCiudad(
  db: D1Database,
  d: CiudadEscrita,
  deNueva: { radioKm: number; moneda?: string },
): Promise<PlanCiudad> {
  const pais = d.pais.toUpperCase();
  const existia = await db
    .prepare('SELECT pais, moneda, lat, lng FROM zonas WHERE id = ?')
    .bind(d.id)
    .first<CiudadGuardada>();
  exigirCodigoDeNueva(d.id, existia);
  const conPunto = d.lat !== undefined && d.lng !== undefined && !(d.lat === 0 && d.lng === 0);
  if (!conPunto && (d.lat !== undefined || d.lng !== undefined))
    throw new ErrorDatos(
      'Escribe la latitud y la longitud del centro, las dos, o deja las dos vacías.',
      d.lat === undefined ? 'lat' : 'lng',
      422,
    );
  if (!existia && (!d.nombre || !conPunto))
    throw new ErrorDatos(
      'Una ciudad nueva necesita su nombre, su latitud y su longitud.',
      d.nombre ? 'lat' : 'nombre',
      422,
    );
  if (existia && existia.pais.toUpperCase() !== pais)
    throw new ErrorDatos(
      'Esta ciudad ya existe en otro país, y volver a guardarla no se lo cambia. No se guardó nada.',
      'pais',
      409,
    );
  if (existia && d.moneda && d.moneda.toUpperCase() !== existia.moneda.toUpperCase())
    throw new ErrorDatos(
      'Esta ciudad ya cobra en otra moneda, y volver a guardarla no se la cambia. No se guardó nada.',
      'moneda',
      409,
    );
  // C-ZONA-HORA-ESTADO: solo una zona horaria real; una nueva sin escribirla nace con la de su estado.
  const horaEscrita = d.zonaHoraria ? zonaHorariaReal(d.zonaHoraria) : null;
  if (d.zonaHoraria && !horaEscrita)
    throw new ErrorDatos(
      'Esa zona horaria no existe. Escríbela con su nombre completo, como America/Chicago.',
      'zonaHoraria',
      422,
    );
  const moneda = (
    existia?.moneda ??
    d.moneda ??
    deNueva.moneda ??
    zonaDeFabrica(pais).moneda
  ).toUpperCase();
  const valores = [
    d.id,
    d.nombre ?? '',
    pais,
    moneda,
    horaEscrita ?? horaDeCiudadNueva({ ...d, pais }).zonaHoraria,
    d.lat ?? 0,
    d.lng ?? 0,
    d.radioKm ?? deNueva.radioKm,
    d.activa ? 1 : 0,
    (d.region ?? '').toUpperCase(),
    // C-ZONA-IDIOMA: nace en el idioma de su país; a una que ya existe no se le toca si no llega.
    d.idioma ?? idiomaDeFabrica(pais),
  ];
  const llegaron = [
    horaEscrita ? 1 : 0,
    d.idioma ? 1 : 0,
    d.activa === undefined ? 0 : 1,
    conPunto ? 1 : 0,
    d.radioKm === undefined ? 0 : 1,
  ];
  // C-REABRIR-CIUDAD (7 dic 2026): primero se crea si no existe y DESPUÉS se actualiza aparte. Con un
  // «insertar o actualizar» en una sola orden, el «ignorar duplicados» del disparador zonas_catalogo_activa
  // queda anulado y volver a activar una ciudad apagada reventaba (choque en servicios_zona).
  const escribir = async () => {
    const escrita = await db.batch([
      db
        .prepare(
          `INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa, region, idioma) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11)`,
        )
        .bind(...valores),
      db
        .prepare(
          // La moneda y el país no están en el UPDATE a propósito. Lo demás, solo si llegó escrito: la
          // región importa en una ciudad de código corto (la edad de reparto sale de ahí).
          `UPDATE zonas SET nombre = CASE WHEN ?2 <> '' THEN ?2 ELSE nombre END,
             zona_horaria = CASE WHEN ?7 = 1 THEN ?3 ELSE zona_horaria END,
             idioma = CASE WHEN ?8 = 1 THEN ?6 ELSE idioma END,
             activa = CASE WHEN ?9 = 1 THEN ?4 ELSE activa END,
             lat = CASE WHEN ?10 = 1 THEN ?12 ELSE lat END,
             lng = CASE WHEN ?10 = 1 THEN ?13 ELSE lng END,
             radio_km = CASE WHEN ?11 = 1 THEN ?14 ELSE radio_km END,
             region = CASE WHEN ?5 <> '' THEN ?5 ELSE region END
           WHERE id = ?1`,
        )
        .bind(
          d.id,
          valores[1],
          valores[4],
          valores[8],
          valores[9],
          valores[10],
          ...llegaron,
          valores[5],
          valores[6],
          valores[7],
        ),
    ]);
    if (!escrita.at(1)?.meta.changes)
      throw new ErrorDatos('No pudimos guardar la ciudad. Revisa sus datos.', undefined, 422);
  };
  return {
    existia: Boolean(existia),
    moneda,
    movida: !existia || (conPunto && (d.lat !== existia.lat || d.lng !== existia.lng)),
    escribir,
  };
}
