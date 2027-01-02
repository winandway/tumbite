import { PAISES_CAMIONES } from '@tumbite/compartido';
import { SQL_ZONA_INTERNA_DE_PRUEBA } from '../pruebaSinReales';

/**
 * C-CAMIONES-DOS-LADOS (27 dic 2026, orden de Gerencia) — Venezuela. Lo de prueba y lo real no se mezclan:
 * cada cuenta ve, publica, recibe y contesta solo en su lado. No mira quién es la persona, solo su zona:
 *
 * - Una cuenta es de PRUEBA si su zona es una zona interna de pruebas de un país de Camiones. La zona es la
 *   de la cuenta; si no tiene, la ciudad base del conductor, y la de su ficha de última, porque esa la mueve
 *   el GPS al conectarse y quien viaja no cambia de lado.
 * - Todo lo demás es REAL: sin cuenta, sin zona, o en otro país. Quien está en «Novi (pruebas)» contrata
 *   desde Estados Unidos, así que es real, igual que cualquiera que contrata desde fuera.
 *
 * `z` es el alias de la zona; `zona` y `usuario`, una columna o un parámetro numerado, nunca un valor suelto.
 */
const PAISES = PAISES_CAMIONES.map((p) => `'${p}'`).join(', ');
const zonaDePrueba = (z: string) =>
  `(${z}.pais IN (${PAISES}) AND ${SQL_ZONA_INTERNA_DE_PRUEBA(z)})`;

const cuentaDePrueba = (usuario: string) => `COALESCE((SELECT ${zonaDePrueba('lz')}
    FROM usuarios lu LEFT JOIN repartidores lr ON lr.usuario_id = lu.id
    JOIN zonas lz ON lz.id = COALESCE(lu.zona_id, lr.zona_base_id, lr.zona_id)
   WHERE lu.id = ${usuario}), 0)`;

/** Condición SQL: esa zona y esa cuenta están en el mismo lado. Con una cuenta vacía, el lado real. */
export const sqlMismoLado = (zona: string, usuario: string) =>
  `(SELECT ${zonaDePrueba('mz')} FROM zonas mz WHERE mz.id = ${zona}) = ${cuentaDePrueba(usuario)}`;

/**
 * Condición SQL: el camión de ese conductor, que está en `zona`, lo puede ver `quienMira`. Un camión de
 * prueba conectado dentro de una ciudad de verdad (o al revés) no sale en ninguna de las dos.
 */
export const sqlCamionALaVista = (zona: string, conductor: string, quienMira: string) =>
  `${sqlMismoLado(zona, conductor)} AND ${sqlMismoLado(zona, quienMira)}`;
