// C-CAMIONETA (6 dic 2026) — todos los países. La lógica pura del guion reclasificar-camionetas.mjs:
// qué vehículos registrados como «auto» son en realidad camionetas, pick-ups o vans (por marca y
// modelo, con la lista única de packages/compartido/src/carrocerias.ts) y las sentencias que lo
// corrigen SIN tocar el estado ni la aprobación, con su línea en la auditoría.
import { carroceriaSugerida, plazasDelModelo } from '../../packages/compartido/src/carrocerias.ts';

/** La consulta de los candidatos: carros vivos que siguen como «auto». */
export const CONSULTA_CANDIDATOS = `SELECT v.id, v.marca, v.modelo, v.anio, v.plazas, v.carroceria, v.estado,
       (SELECT z.nombre FROM repartidores r JOIN zonas z ON z.id = r.zona_id WHERE r.usuario_id = v.conductor_id) AS zona
  FROM vehiculos v
 WHERE v.tipo = 'carro' AND COALESCE(v.carroceria, 'auto') = 'auto' AND v.estado != 'retirado'
 ORDER BY v.creado_en`;

/**
 * Los cambios propuestos. Las plazas solo suben (nunca bajan) y solo con un modelo de tres filas
 * conocido: una camioneta de 5 plazas queda con las suyas y no recibe la Camioneta (XL).
 */
export function planReclasificar(filas) {
  const cambios = [];
  for (const f of filas) {
    const sugerida = carroceriaSugerida(f.marca ?? '', f.modelo ?? '');
    if (!sugerida) continue;
    // Pick-up: el modelo no dice la cabina. Registrada con 3 plazas o más (o sin plazas anotadas) es
    // de doble cabina y sigue llevando pasajeros; con menos es de cabina sencilla (solo carga).
    const sencilla = sugerida === 'pickup' && f.plazas != null && f.plazas < 3;
    const carroceria = sugerida === 'pickup' && !sencilla ? 'pickup_doble' : sugerida;
    const deFabrica = plazasDelModelo(f.marca ?? '', f.modelo ?? '');
    const plazas =
      deFabrica && deFabrica > (f.plazas ?? 0)
        ? deFabrica
        : carroceria === 'pickup_doble' && f.plazas == null
          ? 4
          : (f.plazas ?? null);
    cambios.push({
      id: f.id,
      vehiculo: `${f.marca ?? ''} ${f.modelo ?? ''}`.trim(),
      anio: f.anio ?? null,
      zona: f.zona ?? null,
      estado: f.estado,
      antes: { carroceria: f.carroceria ?? 'auto', plazas: f.plazas ?? null },
      despues: { carroceria, plazas },
    });
  }
  return cambios;
}

/**
 * Las sentencias de UN cambio: solo carrocería y plazas (el estado, la aprobación y los papeles no se
 * tocan) y, si de verdad cambia (sigue en «auto»), su línea en la auditoría con quién lo hizo.
 * La auditoría va PRIMERO: si el guion se corta entre las dos, el vehículo sigue en «auto», la
 * siguiente pasada lo vuelve a ver y aplica el cambio sin duplicar la línea (nunca un cambio sin rastro).
 */
export function sentenciasDe(cambio, actorId) {
  return [
    {
      sql: "INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) SELECT ?, 'vehiculo.carroceria', ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM auditoria_admin WHERE accion = 'vehiculo.carroceria' AND objeto = ?) AND EXISTS (SELECT 1 FROM vehiculos WHERE id = ? AND COALESCE(carroceria, 'auto') = 'auto')",
      params: [
        actorId,
        `vehiculo:${cambio.id}`,
        JSON.stringify({ ...cambio.antes, estado: cambio.estado }),
        JSON.stringify({
          ...cambio.despues,
          motivo: 'Reclasificación por marca y modelo (C-CAMIONETA)',
        }),
        `vehiculo:${cambio.id}`,
        cambio.id,
      ],
    },
    {
      sql: "UPDATE vehiculos SET carroceria = ?, plazas = ?, actualizado_en = datetime('now') WHERE id = ? AND COALESCE(carroceria, 'auto') = 'auto'",
      params: [cambio.despues.carroceria, cambio.despues.plazas, cambio.id],
    },
  ];
}
