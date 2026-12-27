import { aSql, type Clase, type Evidencia, HORA, INICIO_CONEXIONES, type Razon } from './reglas';

/** Algo que pasó en la cuenta, leído de una tabla que Camila no escribe. */
export type Evento = {
  clase: Clase;
  tabla: string;
  en: number;
  /** Desde cuándo esperaba (se subió, se pidió, se bloqueó). Si ya esperaba al escribir, responde a su reclamo. */
  desde?: number;
  /** Un equipo que apareció por primera vez a esta hora. */
  nace?: number;
  /** Una vuelta anterior ya comprobó que era nueva (la tabla de origen pudo borrar lo de antes). */
  comprobada?: boolean;
  /** Una vuelta anterior la guardó como lo que hace nueva a la buena. */
  explica?: boolean;
};

type Regla = {
  /** Solo se puede comprobar con una cuenta de conductor. */
  deConductor: boolean;
  /** El plazo del tema, en horas desde la última respuesta. */
  horas: number;
  buenas: readonly { clase: Clase; horas: number }[];
  contrarias: readonly Clase[];
  /** Lo que la persona ya hizo y falta que aprueben. */
  pasos: readonly Clase[];
};
const buena = (horas: number, ...clases: Clase[]) => clases.map((clase) => ({ clase, horas }));

/** Los seis temas que hoy se pueden comprobar. Los demás no tienen señal. */
export const REGLAS_DE_TEMA: ReadonlyMap<string, Regla> = new Map<string, Regla>([
  [
    'conectarse',
    {
      deConductor: true,
      horas: 48,
      buenas: buena(48, 'conexion'),
      contrarias: ['rechazo_conexion'],
      pasos: [],
    },
  ],
  [
    'carreras_viajes',
    // Sin contraria: puede no haber demanda.
    { deConductor: true, horas: 48, buenas: buena(48, 'oferta'), contrarias: [], pasos: [] },
  ],
  [
    'documentos_aprobacion',
    {
      deConductor: true,
      horas: 72,
      buenas: buena(72, 'documento_aprobado', 'vehiculo_aprobado', 'bloqueo_levantado'),
      contrarias: ['documento_rechazado'],
      pasos: ['documento_subido'],
    },
  ],
  [
    'saldo_recarga',
    {
      deConductor: true,
      horas: 24,
      buenas: buena(24, 'recarga_aprobada', 'carga_equipo'),
      contrarias: ['recarga_rechazada'],
      pasos: [],
    },
  ],
  [
    'acceso_codigo',
    {
      deConductor: false,
      horas: 24,
      buenas: [...buena(1, 'sesion'), ...buena(24, 'correo_confirmado')],
      contrarias: [],
      pasos: [],
    },
  ],
  [
    'actualizar_instalar',
    {
      deConductor: false,
      horas: 48,
      buenas: buena(48, 'equipo_al_dia'),
      contrarias: [],
      pasos: [],
    },
  ],
]);
/** El plazo más largo: hasta aquí hay que leer antes del primer mensaje y después de la respuesta. */
export const HORAS_MAXIMAS = Math.max(...[...REGLAS_DE_TEMA.values()].map((r) => r.horas));

export type Lectura = {
  tema: string;
  resultado: 'buena' | 'contraria' | 'corre' | 'paso' | 'nada';
  /** La hora de la señal que decide. */
  en: number | null;
  razon: Razon;
  evidencia: Evidencia[];
};

const ultimoDe = (es: readonly Evento[]) =>
  es.reduce<Evento | undefined>((a, b) => (!a || b.en > a.en ? b : a), undefined);
const primeroDe = (es: readonly Evento[]) =>
  es.reduce<Evento | undefined>((a, b) => (!a || b.en < a.en ? b : a), undefined);

type Novedad =
  | { nueva: true; antes?: Evento | undefined }
  | { nueva: false; razon: Razon; previa?: Evento | undefined };

/** ¿Es nueva? Un tramo igual de largo antes del primer mensaje no la tenía, o responde al reclamo. */
function novedad(b: Evento, horas: number, inicio: number, eventos: readonly Evento[]): Novedad {
  if (b.comprobada) return { nueva: true, antes: eventos.find((e) => e.explica) };
  if (b.desde !== undefined && b.desde <= inicio) return { nueva: true };
  const desde = inicio - horas * HORA;
  if (b.clase === 'equipo_al_dia') {
    if (b.nace !== undefined && b.nace > inicio) return { nueva: true };
    // De un equipo solo se guarda cómo está hoy: es nuevo si antes se vio por debajo de la mínima.
    const viejo = primeroDe(
      eventos.filter((e) => e.clase === 'equipo_viejo' && e.en >= desde && e.en < b.en),
    );
    return viejo ? { nueva: true, antes: viejo } : { nueva: false, razon: 'sin_historia' };
  }
  if (b.clase === 'conexion') {
    // Lo venían rechazando y por fin se conectó: eso es lo que reclamaba.
    const rechazo = ultimoDe(
      eventos.filter((e) => e.clase === 'rechazo_conexion' && e.en >= desde && e.en < b.en),
    );
    const entreMedio = eventos.some(
      (e) => rechazo && e.clase === 'conexion' && e.en >= rechazo.en && e.en < b.en,
    );
    if (rechazo && !entreMedio) return { nueva: true, antes: rechazo };
  }
  const previa = ultimoDe(
    eventos.filter(
      (e) =>
        e.en >= desde &&
        e.en < inicio &&
        // Un documento ya reemplazado no dice si estuvo aprobado: no se sabe, así que cuenta como previo.
        (e.clase === b.clase ||
          (b.clase === 'documento_aprobado' && e.clase === 'documento_reemplazado')),
    ),
  );
  if (previa) return { nueva: false, razon: 'ya_estaba', previa };
  if (b.clase === 'conexion' && desde < INICIO_CONEXIONES)
    return { nueva: false, razon: 'sin_historia' };
  return { nueva: true };
}

/** Lo que dicen los registros sobre un tema de un asunto. Manda la última señal en el tiempo. */
export function leerSenal(
  tema: string,
  regla: Regla,
  a: { inicio: number; respuesta: number | null },
  eventos: readonly Evento[],
  ahora: number,
): Lectura {
  const anotar = (uso: Evidencia['uso'], e: Evento | undefined): Evidencia[] =>
    e ? [{ tema, uso, clase: e.clase, tabla: e.tabla, en: aSql(e.en) }] : [];
  // El equipo visto con una versión vieja se guarda desde ya: su tabla solo dice cómo está hoy.
  const equipoViejo = regla.buenas.some((b) => b.clase === 'equipo_al_dia')
    ? anotar(
        'antes',
        primeroDe(
          eventos.filter(
            (e) => e.clase === 'equipo_viejo' && e.en >= a.inicio - regla.horas * HORA,
          ),
        ),
      )
    : [];
  const nada = (razon: Razon, evidencia: Evidencia[] = []): Lectura => ({
    tema,
    resultado: 'nada',
    en: null,
    razon,
    evidencia: evidencia.length ? evidencia : equipoViejo,
  });
  const { inicio, respuesta } = a;
  if (respuesta === null) return nada('sin_respuesta');
  const dentro = (e: Evento, horas: number) =>
    e.en > respuesta && e.en <= respuesta + horas * HORA && e.en <= ahora;
  const contraria = ultimoDe(
    eventos.filter((e) => regla.contrarias.includes(e.clase) && dentro(e, regla.horas)),
  );
  const buenas = regla.buenas
    .flatMap(({ clase, horas }) =>
      eventos.filter((e) => e.clase === clase && dentro(e, horas)).map((e) => ({ e, horas })),
    )
    .filter(({ e }) => !contraria || e.en > contraria.en)
    .sort((x, y) => x.e.en - y.e.en);
  let razon: Razon = 'sin_senal';
  let descartada: Evidencia[] = [];
  for (const { e, horas } of buenas) {
    const n = novedad(e, horas, inicio, eventos);
    if (n.nueva)
      return {
        tema,
        resultado: 'buena',
        en: e.en,
        razon: 'senal_nueva',
        evidencia: [...anotar('antes', n.antes), ...anotar('buena', e)],
      };
    if (!descartada.length) {
      razon = n.razon;
      descartada = [...anotar('previa', n.previa), ...anotar('no_cuenta', e)];
    }
  }
  if (contraria && !buenas.length)
    return {
      tema,
      resultado: 'contraria',
      en: contraria.en,
      razon: 'senal_contraria',
      evidencia: anotar('contraria', contraria),
    };
  if (ahora < respuesta + regla.horas * HORA)
    return { ...nada('plazo_corre', descartada), resultado: 'corre' };
  const paso = primeroDe(
    eventos.filter((e) => regla.pasos.includes(e.clase) && dentro(e, regla.horas)),
  );
  if (paso)
    return {
      tema,
      resultado: 'paso',
      en: paso.en,
      razon: 'falta_aprobacion',
      evidencia: anotar('paso', paso),
    };
  return nada(razon, descartada);
}

/** Lo guardado en vueltas anteriores vuelve a contar: su tabla de origen pudo borrarlo. */
export function eventosGuardados(
  evidencia: readonly Evidencia[],
  tema: string,
  aMs: (hora: string) => number | null,
): Evento[] {
  return evidencia.flatMap((x) => {
    const en = aMs(x.en);
    if (en === null || x.tema !== tema || x.clase === 'palabras') return [];
    return [
      {
        clase: x.clase,
        tabla: x.tabla,
        en,
        comprobada: x.uso === 'buena',
        explica: x.uso === 'antes',
      },
    ];
  });
}
