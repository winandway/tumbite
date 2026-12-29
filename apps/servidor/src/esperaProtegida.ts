import { LATIDO_UBICACION_MS } from '@tumbite/compartido';
export const intervaloQuieto = LATIDO_UBICACION_MS / 1000;

// C-ESPERA-ACREDITADA. El soporte conserva v.llego_en. Para facturar, desde_gps es
// el origen efectivo: cada hueco sin cobertura lo adelanta por los segundos sin prueba.
// El latido solo delimita cuándo empezar de cero. Nunca prolonga la vigencia del GPS.
const comienzo = `COALESCE((SELECT l.en_punto_en FROM llegadas_viaje l WHERE l.operacion_id=v.operacion_id AND l.lejos=1),v.llego_en)`;
const protegida = `EXISTS (SELECT 1 FROM proteccion_llegada pr
 WHERE pr.operacion_id=v.operacion_id AND pr.asignado_en=v.asignado_en AND pr.conductor_id=(SELECT o.conductor_id FROM operaciones o WHERE o.id=v.operacion_id))`;
const corte = "unixepoch(COALESCE(v.iniciado_en,'now'))";
const ancla = 'unixepoch(COALESCE(ll.en_punto_en,v.llego_en))';

const inicioAcreditado = `CASE WHEN ${protegida}
 THEN (SELECT CASE WHEN pr.salida=1 OR pr.ultimo_gps IS NULL
 OR (ll.lejos=1 AND (ll.en_punto_en IS NULL OR COALESCE(pr.desde_gps,0)<${ancla}))
 OR ${corte} - pr.ultimo_gps NOT BETWEEN 0 AND json_extract(pr.regla,'$.edad')
 THEN NULL ELSE datetime(MAX(COALESCE(pr.desde_gps,0),${ancla}),'unixepoch') END
 FROM proteccion_llegada pr JOIN llegadas_viaje ll ON ll.operacion_id=pr.operacion_id WHERE pr.operacion_id=v.operacion_id)
`;
export const SQL_ESPERA_DESDE = `${inicioAcreditado} ELSE ${comienzo} END`;

// La tarjeta se pausa con segundos_esperando nulo. Driver antiguo aún necesita la hora del gesto.
export const SQL_RELOJ_LLEGADA = `${inicioAcreditado} ELSE v.llego_en END`;
// Las asignaciones ajenas al piloto mantienen el reloj y redondeo publicados.
function segundos(hasta: string) {
  return `CASE WHEN ${protegida} THEN ${corte}-unixepoch(${SQL_ESPERA_DESDE})
    ELSE CAST((julianday(${hasta}) - julianday(${comienzo})) * 86400 AS INTEGER) END`;
}
export const SQL_SEGUNDOS_ESPERA = segundos("'now'");
export const SQL_SEGUNDOS_AL_INICIO = segundos('v.iniciado_en');

// La aproximación termina en el gesto. Una confirmación posterior no la alarga.
export const SQL_CAMINO_PROTEGIDO = `CASE WHEN v.llego_en IS NOT NULL AND ${protegida}
 THEN MAX(0,unixepoch(v.llego_en)-unixepoch(v.asignado_en)) END`;
