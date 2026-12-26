/**
 * C-REGALO-VIAJE-REAL (19 nov 2026) — todos los países. Un viaje con regalo de Divoox solo le
 * acredita el regalo al conductor si el viaje fue real. Aquí vive la regla, sin base de datos: recibe
 * lo medido y devuelve los motivos por los que el regalo pasa a revisión (ninguno = se acredita).
 *
 * El viaje se termina SIEMPRE: esto nunca frena al conductor. Lo que no cumple no se pierde, queda
 * «en revisión» para que una persona del equipo lo apruebe o lo rechace (un GPS malo no castiga a un
 * conductor honesto).
 *
 * Ninguna plataforma publica sus umbrales (ficha docs/investigaciones-rea/2026-11-19-regalo-viaje-real.md):
 * estos son los de arranque de Divoox. Viven en el código a propósito: el panel no los puede aflojar.
 */
export const UMBRALES_VIAJE_REAL = {
  /** El conductor termina a esta distancia del destino, como mucho (metros). */
  radioDestinoM: 300,
  /** Su última ubicación tiene que ser de hace menos de estos minutos. */
  minutosUbicacion: 2,
  /** Recorrido medido por el servidor, como parte de la distancia cotizada. */
  parteDistancia: 0.5,
  /** Duración real (de «iniciar» a «terminar»), como parte de la cotizada. */
  parteDuracion: 0.4,
  /** Piso de duración (segundos), para viajes cotizados muy cortos. */
  pisoDuracionS: 120,
  /** Menos de esto recorrido es «no se movió» (metros). */
  pisoRecorridoM: 200,
  /** El teléfono del pasajero a más de esto del conductor cuenta como «lejos» (metros). */
  radioPasajeroM: 300,
  /** Lecturas del pasajero que hacen falta para opinar. */
  lecturasPasajero: 2,
  /** Regalos del mismo conductor con cuentas creadas el mismo día que disparan la alerta. */
  cuentasMismoDia: 3,
} as const;

export const MOTIVOS_REVISION = [
  'sin_moverse',
  'muy_corto',
  'lejos_destino',
  'sin_ubicacion',
  'pasajero_lejos',
  // C-VIAJE-SIN-PIN: el pasajero avisó desde su app «No estoy en el vehículo».
  'pasajero_no_abordo',
  // C-INICIO-IMPOSIBLE-DE-OLVIDAR: empezó a más de 1 km y el pasajero no confirmó que iba.
  'inicio_sin_confirmar',
] as const;
export type MotivoRevision = (typeof MOTIVOS_REVISION)[number];

export type MedidasViaje = {
  /** Lo cotizado. */
  cotizadaM: number;
  cotizadaS: number;
  /** Lo que midió el servidor con las ubicaciones del conductor mientras el viaje estaba en curso. */
  recorridoM: number;
  /** Segundos entre «iniciar» y «terminar». */
  duracionS: number;
  /**
   * Metros del conductor al destino al terminar. `null` = no tenía una ubicación reciente.
   * `undefined` = no se pudo mirar (el cierre lo hizo el reloj después): no cuenta en contra.
   */
  alDestinoM?: number | null;
  /** Lecturas del teléfono del pasajero durante el viaje: junto al conductor y lejos de él. */
  pasajeroCerca: number;
  pasajeroLejos: number;
  /**
   * C-VIAJE-REAL-BAJO-ANTES: el conductor confirmó en la app que el pasajero se bajó antes del destino
   * (C-VIAJE-DESTINO-TOLERANTE). Con el viaje hecho entero, terminar lejos del destino no es motivo.
   */
  bajoAntes?: boolean;
  /** C-VIAJE-REAL-SIN-TRAZA: el recorrido es la línea recta de la recogida al fin (no hubo traza). */
  recorridoEstimado?: boolean;
  /** C-VIAJE-SIN-PIN: el pasajero avisó desde su app que el viaje empezó sin él. */
  pasajeroNoAbordo?: boolean;
  /** C-INICIO-IMPOSIBLE-DE-OLVIDAR: empezó a más de 1 km y el pasajero no contestó «voy en el viaje». */
  inicioSinConfirmar?: boolean;
  /** Empezó lejos de la recogida, sin código y sin el sí del pasajero. */
  inicioLejos?: boolean;
  /** Inició sin código y sin una ubicación reciente: no se sabe si fue lejos. */
  inicioSinUbicacion?: boolean;
};

/** Los motivos por los que este regalo pasa a revisión. Vacío: el viaje fue real y se acredita. */
export function evaluarViajeReal(m: MedidasViaje): MotivoRevision[] {
  const U = UMBRALES_VIAJE_REAL;
  const motivos: MotivoRevision[] = [];
  const pisoRecorrido = Math.min(U.pisoRecorridoM, m.cotizadaM * U.parteDistancia);
  const pisoDuracion = Math.max(
    m.cotizadaS * U.parteDuracion,
    Math.min(U.pisoDuracionS, m.cotizadaS),
  );
  if (m.recorridoM < pisoRecorrido) motivos.push('sin_moverse');
  else if (m.recorridoM < m.cotizadaM * U.parteDistancia || m.duracionS < pisoDuracion)
    motivos.push('muy_corto');
  // Sin moverse y además en un suspiro: se dice lo más grave, una sola vez.
  if (m.alDestinoM === null) motivos.push('sin_ubicacion');
  else if (
    m.alDestinoM !== undefined &&
    m.alDestinoM > U.radioDestinoM &&
    // C-VIAJE-REAL-BAJO-ANTES: se bajó antes con el viaje hecho entero (como en Uber, no se castiga).
    !(m.bajoAntes === true && motivos.length === 0)
  )
    motivos.push('lejos_destino');
  if (m.pasajeroCerca + m.pasajeroLejos >= U.lecturasPasajero && m.pasajeroLejos > m.pasajeroCerca)
    motivos.push('pasajero_lejos');
  if (m.pasajeroNoAbordo === true) motivos.push('pasajero_no_abordo');
  if (m.inicioSinConfirmar === true) motivos.push('inicio_sin_confirmar');
  return motivos;
}

/**
 * C-INICIO-IMPOSIBLE-DE-OLVIDAR (26 dic 2026) — todos los países. Cuándo no sale solo el cobro de un
 * viaje que paga el PASAJERO (tarjeta, efectivo). Es más corto que `evaluarViajeReal` a propósito: un
 * viaje normal se cobra siempre; aquí solo entran los que empezaron lejos o los que él reportó.
 * [INF] Umbral nuestro, de arranque: ninguna plataforma publica el suyo.
 */
export const UMBRALES_COBRO_VIAJE = {
  /** [INF] Menos de esta parte de la distancia o del tiempo estimados es «casi nada de viaje». */
  parteMinima: 0.2,
} as const;

export function evaluarCobroViaje(m: MedidasViaje): MotivoRevision[] {
  const motivos: MotivoRevision[] = [];
  if (m.pasajeroNoAbordo === true) motivos.push('pasajero_no_abordo');
  if (m.inicioSinConfirmar === true) motivos.push('inicio_sin_confirmar');
  const parte = UMBRALES_COBRO_VIAJE.parteMinima;
  const pocoTiempo = m.duracionS < m.cotizadaS * parte;
  // Con la ubicación apagada no se sabe dónde empezó ni cuánto recorrió: solo cuenta el tiempo.
  if (
    (m.inicioLejos === true && (m.recorridoM < m.cotizadaM * parte || pocoTiempo)) ||
    (m.inicioSinUbicacion === true && pocoTiempo)
  )
    motivos.push('muy_corto');
  return motivos;
}

const metros = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1)} km` : `${Math.round(n)} m`);
const recorrido = (m: MedidasViaje) =>
  `${metros(m.recorridoM)}${m.recorridoEstimado ? ' en línea recta' : ''}`;
const minutos = (s: number) => (s >= 90 ? `${Math.round(s / 60)} min` : `${Math.round(s)} s`);

/** El motivo en palabras del equipo, con lo medido (para el reporte del superadmin). */
export function detalleRevision(motivos: MotivoRevision[], m: MedidasViaje): string {
  const frases: Record<MotivoRevision, string> = {
    sin_moverse: `Terminó sin moverse: recorrió ${recorrido(m)} de ${metros(m.cotizadaM)} cotizados.`,
    muy_corto: `Demasiado corto: ${recorrido(m)} en ${minutos(m.duracionS)}, contra ${metros(m.cotizadaM)} y ${minutos(m.cotizadaS)} cotizados.`,
    lejos_destino: `Terminó a ${metros(m.alDestinoM ?? 0)} del destino.`,
    sin_ubicacion: 'Terminó sin una ubicación reciente del conductor.',
    pasajero_lejos: `El teléfono del pasajero estuvo lejos del conductor (${m.pasajeroLejos} de ${m.pasajeroCerca + m.pasajeroLejos} lecturas).`,
    pasajero_no_abordo: 'El pasajero avisó desde su app que no iba en el vehículo.',
    inicio_sin_confirmar:
      'Empezó a más de 1 km de la recogida y el pasajero no confirmó que iba en el viaje.',
  };
  const de = new Map(Object.entries(frases));
  return motivos.map((x) => de.get(x) ?? '').join(' ');
}

/**
 * C-REGALO-EN-REVISION-VISIBLE (9 dic 2026, Richard) — todos los países. El motivo de la revisión en
 * palabras del CONDUCTOR, en su idioma, para su app y sus avisos: «terminó a 676 m del destino». Sale
 * del detalle que guardó el equipo (`detalleRevision`, en español); en inglés las distancias van en
 * millas o pies, como el resto de la app en inglés. Una frase que no se reconoce no se inventa: en
 * español se deja tal cual y en inglés va una frase general.
 */
export function detalleParaConductor(detalle: string, idioma: 'es' | 'en'): string {
  // Una frase termina en punto seguido de espacio o del final («2.0 km» no corta).
  const partes = detalle
    .split(/\.(?:\s+|$)/)
    .map((f) => f.trim())
    .filter(Boolean)
    .map((f) => (idioma === 'en' ? fraseEnIngles(f) : fraseConductorEs(f)));
  const texto = [...new Set(partes)].join('; ');
  if (!texto)
    return idioma === 'en' ? 'the trip did not look complete' : 'el viaje no parece completo';
  return texto;
}

/** «Terminó a 676 m del destino» → «terminó a 676 m del destino» (y «del conductor» → «de ti»). */
function fraseConductorEs(f: string): string {
  const t = f
    .replace('sin una ubicación reciente del conductor', 'sin una ubicación reciente de tu celular')
    .replace('estuvo lejos del conductor', 'estuvo lejos de ti');
  return t.charAt(0).toLowerCase() + t.slice(1);
}

/** «676 m» o «2.0 km» → millas o pies (como lo lee un conductor en Estados Unidos). */
function distanciaEn(texto: string): string {
  const m = /^([\d.]+) (m|km)$/.exec(texto.trim());
  if (!m) return texto;
  const metros = Number(m[1]) * (m[2] === 'km' ? 1000 : 1);
  const millas = metros / 1609.34;
  return millas < 0.1 ? `${Math.round(metros * 3.28084)} ft` : `${millas.toFixed(1)} mi`;
}

function fraseEnIngles(f: string): string {
  let r: RegExpExecArray | null;
  if ((r = /^Terminó sin moverse: recorrió (.+) de (.+) cotizados$/.exec(f)))
    return `it ended without moving: ${distanciaEn(r[1] ?? '')} driven of ${distanciaEn(r[2] ?? '')} quoted`;
  if ((r = /^Demasiado corto: (.+) en (.+), contra (.+) y (.+) cotizados$/.exec(f)))
    return `it was too short: ${distanciaEn(r[1] ?? '')} in ${r[2] ?? ''}, against ${distanciaEn(r[3] ?? '')} and ${r[4] ?? ''} quoted`;
  if ((r = /^Terminó a (.+) del destino$/.exec(f)))
    return `it ended ${distanciaEn(r[1] ?? '')} from the destination`;
  if (/^Terminó sin una ubicación reciente del conductor$/.test(f))
    return 'it ended without a recent location from your phone';
  if (/^Empezó a más de 1 km de la recogida y el pasajero no confirmó/.test(f))
    return 'it started far from the pickup point and the rider didn’t confirm they were on board';
  if (
    (r = /^El teléfono del pasajero estuvo lejos del conductor \((\d+) de (\d+) lecturas\)$/.exec(
      f,
    ))
  )
    return `the rider’s phone was far from you (${r[1]} of ${r[2]} readings)`;
  return 'the trip did not look complete';
}
