import { CONFIANZA_VERDE } from './verificacionIa';

/**
 * C-KYC-AUTO (11 dic 2026, orden de Richard por Gerencia: «Sí, constrúyela») — todos los países.
 *
 * La regla de la verificación automática de conductores. PURA: recibe lo que ya está guardado de un
 * conductor (la ficha del equipo) y dice tres cosas:
 *
 * - `aprobar`: lo que se aprueba solo, porque está CLARO.
 * - `pedir`: la foto mala que se le pide otra vez al conductor (una sola vez por documento).
 * - `motivos`: por qué lo demás va a revisión del equipo.
 *
 * «Claro» quiere decir, y nada menos:
 * - la cédula se lee bien: su foto en verde, confianza alta y con su número leído;
 * - la cara es la misma del documento («misma», verde, confianza alta); si la primera comparación quedó
 *   en «dudoso», vale la segunda solo con su interruptor en «activo» (C-SEGUNDA-MIRADA);
 * - no hay otra cuenta con la misma cédula ni con la misma cara, ni un cruce que no cuadre;
 * - la licencia y el seguro, si están en revisión, en verde y con su fecha de vencimiento leída y
 *   vigente (sin fecha no se sabe si está vigente: lo mira una persona);
 * - las fotos del vehículo, si están en revisión: el frente y el interior muestran ese vehículo con
 *   confianza alta, y la placa leída es igual a la escrita o a la del título.
 *
 * Nunca aprueba sin lectura de la IA. Ante la duda, a revisión. Si la identidad no se puede aprobar
 * sola, NADA de ese conductor se aprueba solo: lo mira una persona entero.
 *
 * C-LECTURA-PAPELES (16 dic 2026, decisión de Gerencia dentro de la orden de Richard):
 * - el título del vehículo (`registro`) se aprueba solo si se lee claro, con confianza alta, la placa
 *   leída en él es IGUAL a la escrita Y a la de la foto de la placa, y el dueño que dice es el mismo
 *   conductor. Dueño distinto («dueno_distinto»): a una persona, porque puede ser un familiar. Si no
 *   se lee, se le pide la foto otra vez;
 * - la licencia del otro vehículo (`licencia_otra`, la que subió por «Tus papeles» sin ser la de su
 *   servicio) se decide con la misma regla que la licencia. No se pide sola: lo mira una persona.
 */

export const CLAVES_AUTO = [
  'cedula',
  'cara',
  'licencia',
  'seguro',
  'foto_frente',
  'foto_placa',
  'foto_interior',
  'registro',
  'licencia_otra',
] as const;
export type ClaveAuto = (typeof CLAVES_AUTO)[number];

/** La lectura de UNA foto del asistente (cédula, cara, licencia, seguro), como quedó guardada. */
export type FotoAuto = {
  paso: string;
  color: string;
  confianza: number | null;
  /** null = la lectura no lo dice (foto sin IA). */
  legible: boolean | null;
  /** La IA vio OTRA clase de foto que la que pide el paso. */
  otraClase: boolean;
  /** Su país no la exige (el reverso de Venezuela). */
  opcional: boolean;
  /** C-SEGURO-NO-CERTIFICADO: en la casilla del seguro subió su certificado médico vial. */
  certificadoMedico?: boolean;
  /**
   * C-SEGURO-NO-CERTIFICADO: la lectura ya trae la marca (sí o no). Un seguro leído antes de que
   * existiera no se aprueba solo: podría ser el certificado médico que el lector viejo dejaba pasar.
   */
  conMarcaCertificado?: boolean;
};

export type DocAuto = {
  clave: string;
  estado: 'aprobado' | 'revision' | 'falta' | 'pedido';
  /** No frena ni se le pide (la licencia del otro vehículo): lo mira una persona, nunca el robot. */
  opcional: boolean;
  /** Hay con qué decidirlo (su fila de papel o de documento del vehículo). */
  decidible: boolean;
  ia: {
    color: string;
    clase: string | null;
    numero: string | null;
    vence: string | null;
    confianza: number | null;
  } | null;
  fotos: FotoAuto[];
  /** Solo la cara: la segunda mirada de SUS fotos de hoy, si se hizo (C-SEGUNDA-MIRADA). */
  segunda?: { resultado: string; confianza: number | null; color: string } | null;
  /** Solo la placa: lo leído cruzado con lo escrito o con el título. */
  placa?: { estado: 'igual' | 'dudosa' | 'distinta' | 'unica' } | null;
  /** Solo el título: si el dueño que dice es el conductor (C-LECTURA-PAPELES). */
  titular?: 'si' | 'no' | 'sin_titular' | null;
  /** Solo el título: su placa igual a la escrita y a la de la foto de la placa. */
  placaTitulo?: { escrita: boolean; foto: boolean } | null;
};

export type EntradaAuto = {
  hoy: string;
  /** Se puede decidir la identidad por separado. Nunca se aprueba el papel sin fecha. */
  aplazables?: readonly ('licencia' | 'seguro')[];
  documentos: DocAuto[];
  /** Otra cuenta tiene la misma cédula / una cara parecida. */
  cedulaRepetida: boolean;
  caraParecida: boolean;
  /** Algo leído en su documento contradice lo que escribió (C-CRUCES-DOCUMENTO). */
  cruces: number;
  /** Los documentos que el sistema YA pidió de nuevo una vez: la segunda la mira una persona. */
  yaPedidos: readonly string[];
  /** Aprobar también las fotos del vehículo que están claras. */
  conVehiculo: boolean;
  /** C-SEGUNDA-MIRADA: la segunda mirada cuenta para aprobar (interruptor en «activo»). */
  segundaActiva?: boolean;
};

export const MOTIVOS_AUTO = [
  'sin_lectura',
  'no_verde',
  'sin_numero',
  'cara_no_coincide',
  'cedula_repetida',
  'cara_parecida',
  'cruce',
  'sin_fecha',
  'vencido',
  'placa',
  'foto_mala_otra_vez',
  'identidad_pendiente',
  'sin_enviar',
  'dueno_distinto',
  'sin_titular',
] as const;
export type MotivoAuto = (typeof MOTIVOS_AUTO)[number];

export type MotivoPedir = 'ilegible' | 'otro_documento' | 'no_es_vehiculo' | 'certificado_medico';

export type PlanAuto = {
  aprobar: { clave: ClaveAuto; venceEn: string | null }[];
  pedir: { clave: ClaveAuto; motivo: MotivoPedir }[];
  motivos: { clave: string; motivo: MotivoAuto }[];
};

const esClaveAuto = (c: string): c is ClaveAuto => (CLAVES_AUTO as readonly string[]).includes(c);

/** Una fecha AAAA-MM-DD real (2029-02-31 no lo es). */
export function fechaReal(s: string | null | undefined): string | null {
  const t = (s ?? '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) return null;
  const f = new Date(`${t}T00:00:00Z`);
  return !Number.isNaN(f.getTime()) && f.toISOString().slice(0, 10) === t ? t : null;
}

const alta = (c: number | null | undefined) => Number(c ?? 0) >= CONFIANZA_VERDE;

/**
 * La foto MALA sin lugar a dudas: no se lee (borrosa, cortada, con reflejo) o es otro documento, con
 * la IA segura. Una foto «de otra foto» o vencida NO se pide sola: eso lo mira una persona.
 */
export function fotoMala(d: DocAuto): MotivoPedir | null {
  // La otra licencia no se pide sola: pedirla tocaría la licencia de su servicio.
  if (d.clave === 'licencia_otra') return null;
  if (d.clave === 'foto_frente' || d.clave === 'foto_interior')
    return d.ia && d.ia.color === 'rojo' && alta(d.ia.confianza) ? 'no_es_vehiculo' : null;
  // C-SEGURO-NO-CERTIFICADO: el certificado médico en la casilla del seguro se pide otra vez con su
  // motivo propio, amable (es una confusión, no una trampa). Nunca se aprueba.
  if (
    d.clave === 'seguro' &&
    d.fotos.some((f) => f.certificadoMedico && !f.opcional && alta(f.confianza))
  )
    return 'certificado_medico';
  for (const f of d.fotos) {
    if (f.opcional || f.color !== 'rojo' || !alta(f.confianza)) continue;
    if (f.otraClase) return 'otro_documento';
    if (f.legible === false) return 'ilegible';
  }
  return null;
}

const esMisma = (
  x: { resultado: string | null; color: string; confianza: number | null } | null | undefined,
) => x?.resultado === 'misma' && x.color === 'verde' && alta(x.confianza);

/**
 * C-SEGUNDA-MIRADA: ¿la cara es clara? Con la primera comparación, como siempre; o, si el interruptor
 * está en «activo» y la primera quedó en «dudoso», con la segunda. Una primera «distinta» no se levanta.
 */
function caraClara(d: DocAuto, e: EntradaAuto): boolean {
  if (!d.ia) return false;
  if (esMisma({ resultado: d.ia.clase, color: d.ia.color, confianza: d.ia.confianza })) return true;
  return e.segundaActiva === true && d.ia.clase === 'dudoso' && esMisma(d.segunda);
}

/**
 * C-SEGUNDA-MIRADA: ¿lo ÚNICO que frena esta identidad es una cara «dudoso»? Se le pregunta a la misma
 * regla qué haría si la segunda mirada saliera clara: así «todo lo demás en verde» no es otra lista.
 */
export function soloFaltaLaCara(e: EntradaAuto): boolean {
  const cara = e.documentos.find((d) => d.clave === 'cara');
  if (cara?.estado !== 'revision' || cara.ia?.clase !== 'dudoso') return false;
  const clara = { resultado: 'misma', color: 'verde', confianza: 100 };
  return planAuto({
    ...e,
    segundaActiva: true,
    documentos: e.documentos.map((d) => (d.clave === 'cara' ? { ...d, segunda: clara } : d)),
  }).aprobar.some((a) => a.clave === 'cara');
}

/** Por qué ESTE documento no está claro (vacío = claro). */
export function dudasDe(d: DocAuto, e: EntradaAuto): MotivoAuto[] {
  if (d.clave === 'foto_placa') return d.placa?.estado === 'igual' ? [] : ['placa'];
  if (d.clave === 'foto_frente' || d.clave === 'foto_interior') {
    if (!d.ia) return ['sin_lectura'];
    return d.ia.color === 'verde' && alta(d.ia.confianza) ? [] : ['no_verde'];
  }
  const exigidas = d.fotos.filter((f) => !f.opcional);
  const incierta = exigidas.some(
    (f) =>
      f.color !== 'verde' ||
      !alta(f.confianza) ||
      f.legible === false ||
      f.otraClase ||
      f.certificadoMedico,
  );
  if (d.clave === 'cara') {
    // La cara: la comparación con el documento (no solo que la foto sea una cara).
    if (!d.ia || d.ia.color === 'sin_ia') return ['sin_lectura'];
    const dudas: MotivoAuto[] = [];
    if (!caraClara(d, e)) dudas.push('cara_no_coincide');
    if (incierta) dudas.push('no_verde');
    if (e.caraParecida) dudas.push('cara_parecida');
    return dudas;
  }
  if (!d.ia || !exigidas.length || exigidas.some((f) => f.color === 'sin_ia'))
    return ['sin_lectura'];
  const dudas: MotivoAuto[] = [];
  if (incierta) dudas.push('no_verde');
  if (d.clave === 'registro') {
    // C-LECTURA-PAPELES: la placa del título igual a la escrita Y a la de la foto de la placa.
    if (!(d.placaTitulo?.escrita && d.placaTitulo.foto)) dudas.push('placa');
    if (d.titular === 'no') dudas.push('dueno_distinto');
    else if (d.titular !== 'si') dudas.push('sin_titular');
    return dudas;
  }
  if (d.clave === 'cedula') {
    if (!(d.ia.numero ?? '').trim()) dudas.push('sin_numero');
    if (e.cedulaRepetida) dudas.push('cedula_repetida');
    if (e.cruces > 0) dudas.push('cruce');
    return dudas;
  }
  // C-SEGURO-NO-CERTIFICADO: un seguro leído antes de la marca no se aprueba solo (se relee o lo
  // mira una persona).
  if (d.clave === 'seguro' && exigidas.some((f) => !f.conMarcaCertificado))
    dudas.push('sin_lectura');
  // La licencia y el seguro: vigentes de verdad, con su fecha leída.
  const vence = fechaReal(d.ia.vence);
  if (!vence) dudas.push('sin_fecha');
  else if (vence <= e.hoy) dudas.push('vencido');
  return dudas;
}

export function planAuto(e: EntradaAuto): PlanAuto {
  const plan: PlanAuto = { aprobar: [], pedir: [], motivos: [] };
  const mios = e.documentos.filter((d) => esClaveAuto(d.clave) && !d.opcional);
  const deVehiculo = (c: string) => c.startsWith('foto_') || c === 'registro';
  const enRevision = mios.filter(
    (d) => d.estado === 'revision' && (e.conVehiculo || !deVehiculo(d.clave)),
  );
  // 1. La foto mala se pide otra vez (una sola vez por documento; la segunda, a una persona).
  const pedidas = new Set<string>();
  for (const d of enRevision) {
    const mala = fotoMala(d);
    if (!mala) continue;
    if (e.yaPedidos.includes(d.clave))
      plan.motivos.push({ clave: d.clave, motivo: 'foto_mala_otra_vez' });
    else {
      plan.pedir.push({ clave: d.clave as ClaveAuto, motivo: mala });
      pedidas.add(d.clave);
    }
  }
  // 2. Lo que sigue en revisión, documento por documento.
  const quedan = enRevision.filter(
    (d) => !pedidas.has(d.clave) && !plan.motivos.some((m) => m.clave === d.clave),
  );
  const claros: DocAuto[] = [];
  for (const d of quedan) {
    const dudas = d.decidible ? dudasDe(d, e) : (['sin_enviar'] as MotivoAuto[]);
    if (dudas.length) for (const motivo of dudas) plan.motivos.push({ clave: d.clave, motivo });
    else claros.push(d);
  }
  // 3. La identidad (cédula y cara van juntas: es UNA verificación). Para aprobarla sola hacen falta
  // TODAS las condiciones: las dos claras, y los papeles exigibles también. Dentro del plazo solo se separa una fecha aún sin leer.
  const estadoDe = (c: string) => mios.find((d) => d.clave === c)?.estado;
  const identidadAprobada = estadoDe('cedula') === 'aprobado' && estadoDe('cara') === 'aprobado';
  const identidadEnRevision = estadoDe('cedula') === 'revision' || estadoDe('cara') === 'revision';
  const claro = (c: string) => claros.some((d) => d.clave === c);
  const puedeEsperar = (clave: 'licencia' | 'seguro') => {
    if (!e.aplazables?.includes(clave)) return false;
    const d = quedan.find((x) => x.clave === clave);
    const dudas = plan.motivos.filter((m) => m.clave === clave);
    return (
      d?.decidible &&
      d.ia &&
      !d.ia.vence &&
      dudas.length === 1 &&
      dudas[0]?.motivo === 'sin_fecha' &&
      d.fotos.every(
        (f) => f.opcional || (f.legible === true && !f.otraClase && !f.certificadoMedico),
      )
    );
  };
  const papelesBien = (['licencia', 'seguro'] as const).every(
    // La que se le acaba de pedir otra vez ya no espera al equipo: no frena la identidad.
    (c) => estadoDe(c) !== 'revision' || claro(c) || pedidas.has(c) || puedeEsperar(c),
  );
  const identidadSeAprueba =
    identidadEnRevision &&
    (['cedula', 'cara'] as const).every((c) => estadoDe(c) === 'aprobado' || claro(c)) &&
    papelesBien;
  if (!identidadAprobada && !identidadSeAprueba) {
    // Sin la identidad no se aprueba nada de esa persona: la mira el equipo entera.
    for (const d of claros)
      if (d.clave !== 'cedula' && d.clave !== 'cara')
        plan.motivos.push({ clave: d.clave, motivo: 'identidad_pendiente' });
    return plan;
  }
  for (const d of claros) {
    if ((d.clave === 'cedula' || d.clave === 'cara') && !identidadSeAprueba) continue;
    plan.aprobar.push({
      clave: d.clave as ClaveAuto,
      venceEn:
        d.clave === 'licencia' || d.clave === 'seguro' || d.clave === 'licencia_otra'
          ? fechaReal(d.ia?.vence)
          : null,
    });
  }
  return plan;
}

/** Los textos que lee el conductor cuando se le pide otra vez una foto. Palabras simples, es y en. */
export const TEXTO_PEDIR: Record<MotivoPedir, { es: string; en: string }> = {
  ilegible: {
    es: 'la foto no se lee bien. Tómala otra vez con buena luz, sin reflejos y con todo dentro del marco',
    en: 'the photo is hard to read. Take it again in good light, with no glare and everything inside the frame',
  },
  otro_documento: {
    es: 'la foto muestra otra cosa. Tómale la foto al documento que se pide en ese paso',
    en: 'the photo shows something else. Take a photo of the document that step asks for',
  },
  no_es_vehiculo: {
    es: 'en la foto no se ve tu vehículo. Tómale la foto al vehículo de verdad, completo y de cerca',
    en: 'the photo doesn’t show your vehicle. Take a photo of the real vehicle, whole and up close',
  },
  // C-SEGURO-NO-CERTIFICADO: la de su país (con el nombre de allá) sale de `avisoCertificadoMedico`.
  certificado_medico: {
    es: 'ese es tu certificado médico. Aquí va la póliza de seguro de tu vehículo, la que te dio tu aseguradora',
    en: 'that’s your medical certificate for your driver’s license. Here we need your vehicle’s insurance policy, the one your insurance company gave you',
  },
};
