import { useEffect, useState } from 'react';
import {
  ErrorApi,
  type Idioma,
  almacenNavegador,
  enIdioma,
  useBorrador,
} from '@tumbite/compartido';
import { AvisoBorrador } from './AvisoBorrador';
import { AyudaAqui } from './AyudaAqui';
import { pedir } from './api';
import { fechaSuper } from './horario';
import { EstadoVacio, ListaCasos, TarjetaCaso } from './armazon/Piezas';
import { Insignia } from './diseno/Insignia';

/**
 * C-CAMILA-PROBLEMAS (24 dic 2026) — todos los países, cada uno por separado. «Problemas repetidos»
 * del buzón de Camila: lo que más se repite en los casos y tickets ya cerrados, por país y por tipo
 * de usuario, y la solución que el equipo dio. El equipo la aprueba, la corrige o la apaga aquí; sin
 * su aprobación Camila no la usa. Lo que se repite mucho y no tiene solución va arriba, marcado.
 */
const T = {
  es: {
    titulo: 'Problemas repetidos',
    ayuda:
      'Lo que más se repite en las conversaciones y tickets ya cerrados, por país y por tipo de usuario. Cuando una persona del equipo lo resolvió y la persona confirmó que le sirvió, la solución queda aquí escrita en general. Camila la usa solo después de que la apruebes.',
    cargando: 'Cargando…',
    resumen: (a: number, r: number) =>
      `${a} conversaciones revisadas · ${r} problemas que se repiten`,
    ultima: (f: string) => `Última revisión: ${f}`,
    nunca: 'Todavía no se ha revisado ninguna conversación.',
    esperando: {
      sin_ia: 'La revisión está en espera: la IA de Camila no está conectada o está apagada.',
      tope: 'La revisión está en espera hasta mañana: ya usó su parte del gasto diario de IA.',
    },
    encendido: 'Aprendizaje de soluciones: encendido',
    apagado:
      'Aprendizaje de soluciones: apagado. No se revisan conversaciones y Camila no usa ninguna solución de esta lista.',
    apagar: 'Apagar el aprendizaje de soluciones',
    encender: 'Encender el aprendizaje de soluciones',
    analizar: 'Revisar más conversaciones ahora',
    analizado: (n: number, p: number) =>
      n
        ? `Se revisaron ${n} conversaciones; ${p} con un problema.`
        : 'No hay conversaciones cerradas nuevas por revisar.',
    vacio: 'Todavía no hay problemas repetidos',
    vacioTexto:
      'Un problema aparece aquí cuando lo tuvieron tres cuentas distintas del mismo país y del mismo tipo.',
    cuentas: (n: number) => `${n} cuentas`,
    sinPais: 'Sin país',
    papeles: {
      cliente: 'Clientes',
      conductor: 'Conductores',
      comercio: 'Comercios',
      empresa: 'Empresas de Flex',
      visitante: 'Visitantes',
    },
    desde: (f: string, v: number) => `${v} veces desde el ${f}`,
    semana: (a: number, b: number) => `Últimos 7 días: ${a} · los 7 anteriores: ${b}`,
    tendencia: { sube: 'Sigue creciendo', igual: 'Estable', baja: 'Bajando' },
    resueltos: (c: number, p: number) =>
      `${c} confirmaron que se resolvió · ${p} no volvieron a escribir`,
    estados: {
      sin: 'Sin solución',
      propuesta: 'Solución por aprobar',
      aprobada: 'Camila la está usando',
      apagada: 'Apagada',
    },
    rojo: 'Se repite mucho y Camila no tiene con qué resolverlo: es un fallo del producto, no de soporte.',
    sensible:
      'Toca dinero, identidad, seguridad o algo legal. Se cuenta aquí para que se vea, pero siempre lo atiende una persona del equipo: Camila no lo aprende.',
    porFallos:
      'Se apagó sola: dos personas dijeron que no les sirvió. Corrígela y apruébala de nuevo.',
    uso: (u: number, f: number) => `Camila la usó ${u} veces · ${f} dijeron que no les sirvió`,
    fuente: (f: string) => `Aprendida de: ${f}`,
    tituloEs: 'El problema, en español',
    tituloEn: 'El problema, en inglés',
    frases: 'Frases con las que la gente lo describe (separadas por coma)',
    frasesAyuda:
      'Camila usa la solución cuando el mensaje trae estas frases. De dos a cuatro palabras cada una.',
    respuestaEs: 'Lo que contesta Camila, en español',
    respuestaEn: 'Lo que contesta Camila, en inglés',
    sinDatos:
      'Escríbela en general: sin nombres, celulares, placas, direcciones ni montos de nadie.',
    aprobar: (t: string) => `Aprobar la solución de «${t}»`,
    guardar: (t: string) => `Guardar los cambios de «${t}»`,
    reencender: (t: string) => `Guardar y volver a encender la de «${t}»`,
    canales: {
      whatsapp: 'WhatsApp',
      correo: 'correo',
      web: 'chat de la web',
      app: 'chat de la app',
      sms: 'SMS',
      ticket: 'ticket',
      chat: 'chat',
    },
    apagarUna: (t: string) => `Apagar la solución de «${t}»`,
    aprobada: 'Solución aprobada. Camila ya la usa.',
    apagadaOk: 'Solución apagada. Camila ya no la usa.',
    falta: 'Completa el problema, las frases y la respuesta en español y en inglés.',
  },
  en: {
    titulo: 'Repeated problems',
    ayuda:
      'What repeats the most in closed conversations and tickets, by country and by type of user. When someone on the team solved it and the person confirmed it worked, the solution is kept here in general terms. Camila uses it only after you approve it.',
    cargando: 'Loading…',
    resumen: (a: number, r: number) => `${a} conversations reviewed · ${r} repeated problems`,
    ultima: (f: string) => `Last review: ${f}`,
    nunca: 'No conversation has been reviewed yet.',
    esperando: {
      sin_ia: 'The review is on hold: Camila’s AI is not connected or is turned off.',
      tope: 'The review is on hold until tomorrow: it already used its share of the daily AI budget.',
    },
    encendido: 'Solution learning: on',
    apagado:
      'Solution learning: off. Conversations are not reviewed and Camila uses no solution from this list.',
    apagar: 'Turn solution learning off',
    encender: 'Turn solution learning on',
    analizar: 'Review more conversations now',
    analizado: (n: number, p: number) =>
      n
        ? `${n} conversations reviewed; ${p} with a problem.`
        : 'There are no new closed conversations to review.',
    vacio: 'No repeated problems yet',
    vacioTexto:
      'A problem shows up here once three different accounts from the same country and type had it.',
    cuentas: (n: number) => `${n} accounts`,
    sinPais: 'No country',
    papeles: {
      cliente: 'Customers',
      conductor: 'Drivers',
      comercio: 'Merchants',
      empresa: 'Flex businesses',
      visitante: 'Visitors',
    },
    desde: (f: string, v: number) => `${v} times since ${f}`,
    semana: (a: number, b: number) => `Last 7 days: ${a} · previous 7: ${b}`,
    tendencia: { sube: 'Still growing', igual: 'Steady', baja: 'Going down' },
    resueltos: (c: number, p: number) => `${c} confirmed it was solved · ${p} did not write again`,
    estados: {
      sin: 'No solution',
      propuesta: 'Solution to approve',
      aprobada: 'Camila is using it',
      apagada: 'Off',
    },
    rojo: 'It repeats a lot and Camila has nothing to solve it with: this is a product problem, not a support one.',
    sensible:
      'It involves money, identity, safety or something legal. It is counted here so you can see it, but a person on the team always handles it: Camila does not learn it.',
    porFallos:
      'It turned itself off: two people said it did not help. Fix it and approve it again.',
    uso: (u: number, f: number) => `Camila used it ${u} times · ${f} said it did not help`,
    fuente: (f: string) => `Learned from: ${f}`,
    tituloEs: 'The problem, in Spanish',
    tituloEn: 'The problem, in English',
    frases: 'Phrases people use to describe it (comma separated)',
    frasesAyuda:
      'Camila uses the solution when the message has these phrases. Two to four words each.',
    respuestaEs: 'What Camila answers, in Spanish',
    respuestaEn: 'What Camila answers, in English',
    sinDatos:
      'Write it in general terms: no names, phone numbers, plates, addresses or amounts of anyone.',
    aprobar: (t: string) => `Approve the solution for “${t}”`,
    guardar: (t: string) => `Save the changes to “${t}”`,
    reencender: (t: string) => `Save and turn on again the one for “${t}”`,
    canales: {
      whatsapp: 'WhatsApp',
      correo: 'email',
      web: 'website chat',
      app: 'app chat',
      sms: 'SMS',
      ticket: 'ticket',
      chat: 'chat',
    },
    apagarUna: (t: string) => `Turn off the solution for “${t}”`,
    aprobada: 'Solution approved. Camila is using it now.',
    apagadaOk: 'Solution turned off. Camila no longer uses it.',
    falta: 'Fill in the problem, the phrases and the answer in Spanish and in English.',
  },
};
type Textos = (typeof T)['es'];

type Papel = keyof Textos['papeles'];
type Problema = {
  id: string;
  pais: string;
  papel: Papel;
  tituloEs: string;
  tituloEn: string;
  frases: string;
  veces: number;
  cuentas: number;
  confirmados: number;
  presuntos: number;
  primeraVez: string;
  semana: number;
  semanaAnterior: number;
  tendencia: 'sube' | 'igual' | 'baja';
  sensible: boolean;
  estado: 'sin' | 'propuesta' | 'aprobada' | 'apagada';
  rojo: boolean;
  respuestaEs: string;
  respuestaEn: string;
  fuente: string;
  usos: number;
  fallos: number;
  apagadaPorFallos: boolean;
};
type Datos = {
  problemas: Problema[];
  resumen: {
    encendido: boolean;
    analizados: number;
    ultima: string;
    esperando: '' | 'sin_ia' | 'tope';
    repetidos: number;
  };
};

const mensajeDe = (x: unknown) => (x instanceof ErrorApi ? x.message : String(x));
const TONO = {
  sin: 'apagado',
  propuesta: 'pendiente',
  aprobada: 'hecho',
  apagada: 'apagado',
} as const;

function nombreDePais(codigo: string, idioma: Idioma, sinPais: string) {
  if (!codigo) return sinPais;
  try {
    return new Intl.DisplayNames([idioma], { type: 'region' }).of(codigo) ?? codigo;
  } catch {
    return codigo;
  }
}
/** Un día («2026-12-18»), con la pieza única de fechas del panel (C-HORARIO-EMPLEADO). */
const fecha = (iso: string, idioma: Idioma) =>
  fechaSuper(iso.length <= 10 ? `${iso}T12:00:00Z` : iso, idioma, {
    estilo: 'fecha_larga',
    zona: 'UTC',
    vacio: iso,
  });

/** «whatsapp · 2026-12-18» dicho para una persona: «WhatsApp · 18 dic 2026». */
function fuenteLegible(fuente: string, t: Textos, idioma: Idioma) {
  const [canal = '', dia = ''] = fuente.split(' · ');
  const nombre = new Map(Object.entries(t.canales)).get(canal) ?? canal;
  return dia ? `${nombre} · ${fecha(dia, idioma)}` : nombre;
}

export function ProblemasRepetidos({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const [datos, setDatos] = useState<Datos | null>(null);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [vuelta, setVuelta] = useState(0);
  const cargar = () => setVuelta((n) => n + 1);
  useEffect(() => {
    let vivo = true;
    pedir<Datos>('GET', '/datos/admin/camila/problemas')
      .then((d) => vivo && setDatos(d))
      .catch((x: unknown) => vivo && setError(mensajeDe(x)));
    return () => {
      vivo = false;
    };
  }, [vuelta]);

  async function hacer(accion: () => Promise<string>) {
    setError('');
    setAviso('');
    setOcupado(true);
    try {
      setAviso(await accion());
      cargar();
    } catch (x) {
      setError(mensajeDe(x));
    } finally {
      setOcupado(false);
    }
  }

  if (!datos)
    return error ? (
      <p className="error" role="alert">
        {error}
      </p>
    ) : (
      <p className="pista">{t.cargando}</p>
    );
  const r = datos.resumen;
  return (
    <section data-testid="camila-problemas">
      <h3>
        {t.titulo}
        <AyudaAqui guia="camila-repeated-problems" idioma={idioma} />
      </h3>
      <p className="pista">{t.ayuda}</p>
      <p data-testid="camila-problemas-resumen">
        <Insignia tono={r.encendido ? 'hecho' : 'apagado'}>
          {r.encendido ? t.encendido : t.apagado}
        </Insignia>
      </p>
      <p className="pista">
        {t.resumen(r.analizados, r.repetidos)} ·{' '}
        {r.ultima ? t.ultima(fecha(r.ultima, idioma)) : t.nunca}
      </p>
      {r.encendido && r.esperando ? <p className="pista">{t.esperando[r.esperando]}</p> : null}
      <div className="fila-botones">
        {r.encendido ? (
          <button
            type="button"
            className="boton secundario"
            disabled={ocupado}
            onClick={() =>
              void hacer(async () => {
                const x = await pedir<{ mirados: number; problemas: number }>(
                  'POST',
                  '/datos/admin/camila/problemas/analizar',
                );
                return t.analizado(x.mirados, x.problemas);
              })
            }
          >
            {t.analizar}
          </button>
        ) : null}
        <button
          type="button"
          className="boton secundario"
          disabled={ocupado}
          onClick={() =>
            void hacer(async () => {
              await pedir('PUT', '/datos/admin/camila/problemas/interruptor', {
                encendido: !r.encendido,
              });
              return '';
            })
          }
        >
          {r.encendido ? t.apagar : t.encender}
        </button>
      </div>
      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : null}
      {aviso ? (
        <p className="texto-exito" role="status">
          {aviso}
        </p>
      ) : null}
      {datos.problemas.length ? (
        <ListaCasos testId="camila-problemas-lista">
          {datos.problemas.map((p) => (
            <TarjetaProblema
              key={p.id}
              p={p}
              t={t}
              idioma={idioma}
              alDecidir={(m) => {
                setError('');
                setAviso(m);
                cargar();
              }}
              setError={setError}
            />
          ))}
        </ListaCasos>
      ) : (
        <EstadoVacio titulo={t.vacio} texto={t.vacioTexto} />
      )}
    </section>
  );
}

function TarjetaProblema({
  p,
  t,
  idioma,
  alDecidir,
  setError,
}: {
  p: Problema;
  t: Textos;
  idioma: Idioma;
  alDecidir: (mensaje: string) => void;
  setError: (s: string) => void;
}) {
  const b = useBorrador({
    formulario: `camila-problema-${p.id}`,
    cuenta: 'superadmin',
    inicial: {
      tituloEs: p.tituloEs,
      tituloEn: p.tituloEn,
      frases: p.frases.split(',').filter(Boolean).join(', '),
      respuestaEs: p.respuestaEs,
      respuestaEn: p.respuestaEn,
    },
    almacen: almacenNavegador,
  });
  const [enviando, setEnviando] = useState(false);
  const v = b.valores;
  const titulo = (idioma === 'en' ? p.tituloEn : p.tituloEs) || p.tituloEs;

  async function enviar(accion: 'aprobar' | 'apagar') {
    setError('');
    if (accion === 'aprobar' && Object.values(v).some((x) => x.trim().length < 4))
      return setError(t.falta);
    setEnviando(true);
    try {
      await pedir(
        'POST',
        `/datos/admin/camila/problemas/${encodeURIComponent(p.id)}/${accion}`,
        accion === 'aprobar' ? v : undefined,
      );
      await b.limpiar();
      alDecidir(accion === 'aprobar' ? t.aprobada : t.apagadaOk);
    } catch (x) {
      setError(mensajeDe(x));
    } finally {
      setEnviando(false);
    }
  }
  const casilla = (campo: keyof typeof v, etiqueta: string, filas: number, pista?: string) => (
    <label className="campo">
      {etiqueta}
      <textarea
        rows={filas}
        value={new Map(Object.entries(v)).get(campo) ?? ''}
        onChange={(e) => b.cambiar(campo, e.target.value)}
      />
      {pista ? <small className="pista">{pista}</small> : null}
    </label>
  );
  return (
    <TarjetaCaso
      testId={`camila-problema-${p.id}`}
      quien={titulo}
      ciudad={`${nombreDePais(p.pais, idioma, t.sinPais)} · ${t.papeles[p.papel]}`}
      monto={t.cuentas(p.cuentas)}
      montoTono="neutro"
      detalle={
        <>
          {t.desde(fecha(p.primeraVez, idioma), p.veces)} · {t.semana(p.semana, p.semanaAnterior)} ·{' '}
          {t.tendencia[p.tendencia]}
        </>
      }
      acciones={
        p.sensible ? undefined : (
          <>
            <button
              type="button"
              className="boton exito"
              disabled={enviando}
              onClick={() => void enviar('aprobar')}
            >
              {p.estado === 'aprobada'
                ? t.guardar(titulo)
                : p.estado === 'apagada'
                  ? t.reencender(titulo)
                  : t.aprobar(titulo)}
            </button>
            {p.estado === 'aprobada' ? (
              <button
                type="button"
                className="boton secundario"
                disabled={enviando}
                onClick={() => void enviar('apagar')}
              >
                {t.apagarUna(titulo)}
              </button>
            ) : null}
          </>
        )
      }
    >
      <p>
        {p.rojo ? (
          <Insignia tono="problema" testId={`camila-problema-rojo-${p.id}`}>
            {t.rojo}
          </Insignia>
        ) : (
          <Insignia tono={TONO[p.estado]}>{t.estados[p.estado]}</Insignia>
        )}
      </p>
      <p className="pista">{t.resueltos(p.confirmados, p.presuntos)}</p>
      {p.sensible ? (
        <p className="pista">{t.sensible}</p>
      ) : (
        <>
          {p.apagadaPorFallos ? <p className="error">{t.porFallos}</p> : null}
          {p.usos || p.fallos ? <p className="pista">{t.uso(p.usos, p.fallos)}</p> : null}
          {p.fuente ? (
            <p className="pista">{t.fuente(fuenteLegible(p.fuente, t, idioma))}</p>
          ) : null}
          <AvisoBorrador
            visible={b.recuperado}
            idioma={idioma}
            empezar={() => void b.empezarDeNuevo()}
          />
          <div className="camila-dos-columnas">
            {casilla('tituloEs', t.tituloEs, 2)}
            {casilla('tituloEn', t.tituloEn, 2)}
            {casilla('respuestaEs', t.respuestaEs, 5, t.sinDatos)}
            {casilla('respuestaEn', t.respuestaEn, 5, t.sinDatos)}
          </div>
          {casilla('frases', t.frases, 2, t.frasesAyuda)}
        </>
      )}
    </TarjetaCaso>
  );
}
