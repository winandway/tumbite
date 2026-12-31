import type { ResumenMedida } from '@tumbite/prueba-transistor';

const s = (ms: number | null) => (ms === null ? 'sin datos' : `${(ms / 1000).toFixed(0)} s`);

export function textoResumen(r: ResumenMedida, ultima: string | null): string {
  return [
    `Conectado: ${r.horas.toFixed(2)} horas`,
    `Huecos de más de 150 s: ${r.huecos} (${r.huecosPorHora.toFixed(2)} por hora)`,
    `Hueco más largo: ${r.huecoMayorS.toFixed(0)} s`,
    `Proceso mudo (30 s o más): ${r.mudos}, el más largo ${r.mudoMayorS.toFixed(0)} s`,
    `Posiciones aceptadas: ${r.aceptadas}`,
    `Envíos que fallaron: ${r.enviosFallidos}`,
    `Edad: mediana ${s(r.edadMedianaMs)}, 95 % ${s(r.edadP95Ms)}, mayor ${s(r.edadMayorMs)}`,
    r.horasSinCargar > 0
      ? `Batería: ${r.bateriaGastada} % en ${r.horasSinCargar.toFixed(2)} horas sin cargar`
      : 'Batería: siempre cargando, no se midió',
    `Último envío: ${ultima ?? 'ninguno desde que abrió'}`,
  ].join('\n');
}
