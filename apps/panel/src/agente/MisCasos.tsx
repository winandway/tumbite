import { SugerenciaCorreo } from '../panel/SugerenciaCorreo';
import { useCallback, useEffect, useId, useState } from 'react';
import { ArrowLeft, Send } from 'lucide-react';
import {
  ErrorApi,
  type Idioma,
  almacenNavegador,
  enIdioma,
  useBorrador,
} from '@tumbite/compartido';
import { NotasDelCaso } from '../panel/CasosNotas';
import {
  type AdjuntoCaso,
  type Caso,
  type EstadoCaso,
  type NotaPublica,
  PALABRAS_CASO,
  numeroCaso,
} from '../panel/casosTipos';
import { pedir, verFotoAgente } from './zonaPanel';
import './agente.css';
import '../panel/casos.css';

/**
 * C-CASOS-SOPORTE (25 dic 2026, Richard) — todos los países. «Mis casos»: lo que un Gerente de Zona,
 * un Gerente de Operaciones o un Fleet Partner le pidió a Divoox, cada cosa con su número y su estado
 * real, y la casilla para preguntarle a Camila. La misma pieza en los dos paneles: solo cambia `ruta`.
 * Aquí solo existe la capa pública (C-CASOS-SOPORTE-DOS-CAPAS): se pintan campos conocidos, uno por uno.
 */
export const TEXTOS_MIS_CASOS = {
  es: {
    pestana: 'Mis casos',
    codigo: 'Tu código de soporte:',
    codigoAyuda: 'Dilo cuando nos escribas y encontramos todos tus casos.',
    cargando: 'Cargando tus casos…',
    sinCorreo:
      'Pon el correo donde quieres recibir tus casos. Te escribimos ahí en cada cambio y puedes contestar desde el mismo correo.',
    correo: 'Tu correo para los casos',
    guardarCorreo: 'Guardar mi correo',
    correoListo: 'Listo. Tus casos te llegarán a ese correo.',
    porConfirmar:
      'Falta confirmar el correo de tu cuenta. Sin eso no puedes abrir casos escribiendo a soporte desde tu correo.',
    confirmar: 'Confirmar mi correo',
    confirmando: 'Enviando…',
    enlaceEnviado:
      'Te mandamos un enlace a tu correo. Ábrelo para confirmarlo. Si no lo ves, revisa la carpeta de correo no deseado.',
    correoMal: 'Escribe un correo completo.',
    preguntar: 'Pregúntale a Camila',
    preguntarAyuda: 'Por ejemplo: «¿cómo va lo de Carlos?» o «¿por qué Luis no recibe viajes?».',
    preguntarBoton: 'Preguntar',
    abrirBoton: 'Abrir un caso nuevo',
    escribe: 'Escribe qué necesitas, con unas palabras más.',
    verCaso: (n: string) => `Ver el caso ${n}`,
    lista: 'Tus casos',
    vacio: 'No tienes casos. Cuando nos pidas algo, aparece aquí con su número.',
    sobre: 'Sobre',
    movido: (f: string) => `Último movimiento: ${f}`,
    volver: 'Volver a mis casos',
    escribir: 'Escribe sobre este caso',
    enviar: 'Enviar',
    enviando: 'Enviando…',
    teToca: 'Te toca a ti',
    respuesta: 'Camila, del equipo de soporte',
    error: 'No se pudo completar. Intenta otra vez.',
    esperando: 'Esperando tu respuesta',
    ciudad: 'Casos de tu ciudad',
    ciudadAyuda: 'Los pidieron otras gerencias de tu ciudad.',
    pidio: (codigo: string) => `Lo pidió ${codigo}`,
    leToca: (codigo: string) => `Le toca a ${codigo}`,
    sigueAbierto: (hasta: string) =>
      `Sigue abierto hasta el ${hasta}. Si tienes otra pregunta, escríbela aquí o responde el correo; si no, se cierra solo.`,
    cerrado:
      'Este caso ya se cerró. Si el problema vuelve, escríbelo aquí y abrimos uno nuevo que sigue a este.',
    sigueAbiertoAjeno: (hasta: string) =>
      `Sigue abierto hasta el ${hasta}. Si quien lo pidió no escribe antes, se cierra solo.`,
    cerradoAjeno: 'Este caso ya se cerró.',
    soloLee: (codigo: string) =>
      `En este caso solo escribe quien lo pidió (${codigo}). Tú lo sigues desde aquí.`,
    esperandoA: (codigo: string) => `Esperando a ${codigo}`,
  },
  en: {
    pestana: 'My cases',
    codigo: 'Your support code:',
    codigoAyuda: 'Mention it when you write to us and we’ll find all your cases.',
    cargando: 'Loading your cases…',
    sinCorreo:
      'Add the email where you want to get your cases. We’ll write to you there on every change, and you can reply from that same email.',
    correo: 'Your email for cases',
    guardarCorreo: 'Save my email',
    correoListo: 'Done. Your cases will go to that email.',
    porConfirmar:
      'The email on your account is not confirmed yet. Until it is, you cannot open cases by writing to support from your email.',
    confirmar: 'Confirm my email',
    confirmando: 'Sending…',
    enlaceEnviado:
      'We sent a link to your email. Open it to confirm. If you do not see it, check your spam folder.',
    correoMal: 'Enter a complete email address.',
    preguntar: 'Ask Camila',
    preguntarAyuda: 'For example: “How is Mike’s case going?” or “Why isn’t Luke getting rides?”',
    preguntarBoton: 'Ask',
    abrirBoton: 'Open a new case',
    escribe: 'Tell us what you need in a few more words.',
    verCaso: (n: string) => `View case ${n}`,
    lista: 'Your cases',
    vacio: 'You have no cases. When you ask us for something, it shows up here with its number.',
    sobre: 'About',
    movido: (f: string) => `Last update: ${f}`,
    volver: 'Back to my cases',
    escribir: 'Write about this case',
    enviar: 'Send',
    enviando: 'Sending…',
    teToca: 'It’s your turn',
    respuesta: 'Camila, from the support team',
    error: 'Could not complete it. Please try again.',
    esperando: 'Waiting for your reply',
    ciudad: 'Cases in your city',
    ciudadAyuda: 'Other managers in your city asked for these.',
    pidio: (codigo: string) => `Requested by ${codigo}`,
    leToca: (codigo: string) => `It’s ${codigo}’s turn`,
    sigueAbierto: (hasta: string) =>
      `It stays open until ${hasta}. If you have another question, write it here or reply to the email; if not, it closes on its own.`,
    cerrado:
      'This case is now closed. If the problem comes back, write it here and we will open a new one that follows it.',
    sigueAbiertoAjeno: (hasta: string) =>
      `It stays open until ${hasta}. If the person who asked does not write before then, it closes on its own.`,
    cerradoAjeno: 'This case is now closed.',
    soloLee: (codigo: string) =>
      `Only the person who asked (${codigo}) can write in this case. You can follow it from here.`,
    esperandoA: (codigo: string) => `Waiting for ${codigo}`,
  },
};
type Textos = (typeof TEXTOS_MIS_CASOS)['es'];
type Vista = {
  codigo: string;
  ciudad: string;
  correo: string | null;
  /** El correo de su cuenta existe y está sin confirmar. */
  correoSinConfirmar?: boolean;
  casos: Caso[];
  /** Solo el Gerente de Zona: lo que pidieron las otras gerencias de su ciudad. */
  deLaCiudad?: Caso[];
};

const mensajeDe = (x: unknown, t: Textos) =>
  x instanceof ErrorApi && x.message ? x.message : t.error;

/** Un caso resuelto sigue abierto 72 horas (igual que en el servidor): cuándo se cierra solo. */
const HORAS_PARA_CERRAR = 72;
const cierraEn = (cerradoEn: string) =>
  new Date(`${cerradoEn.replace(' ', 'T')}Z`).getTime() + HORAS_PARA_CERRAR * 3_600_000;

/** La fecha del servidor (UTC) en la hora de quien mira. */
function cuando(fecha: string, idioma: Idioma) {
  const f = new Date(`${fecha.replace(' ', 'T')}Z`);
  if (Number.isNaN(f.getTime())) return fecha;
  return new Intl.DateTimeFormat(idioma === 'en' ? 'en-US' : 'es-US', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  }).format(f);
}

/** `ajeno`: el código de quien lo pidió, cuando no es quien mira. */
function EstadoMio({
  estado,
  idioma,
  ajeno,
}: {
  estado: EstadoCaso;
  idioma: Idioma;
  ajeno: string | null;
}) {
  const t = enIdioma(TEXTOS_MIS_CASOS, idioma);
  const p = enIdioma(PALABRAS_CASO, idioma);
  return estado === 'esperando_gerente' ? (
    <span className="soporte-marca pendiente">{ajeno ? t.esperandoA(ajeno) : t.esperando}</span>
  ) : (
    // eslint-disable-next-line security/detect-object-injection -- estado es una unión cerrada
    <span className="soporte-marca">{p.estados[estado]}</span>
  );
}

function Respuesta({ texto, t }: { texto: string; t: Textos }) {
  return (
    <div className="soporte-casos" role="status" data-testid="camila-respuesta">
      <strong>{t.respuesta}</strong>
      <p className="mis-casos-respuesta">{texto}</p>
    </div>
  );
}

export function MisCasos({
  idioma,
  ruta,
}: {
  idioma: Idioma;
  /** «/datos/agent/cases» (Gerente) o «/datos/socio-flota/casos» (Fleet Partner). */
  ruta: '/datos/agent/cases' | '/datos/socio-flota/casos';
}) {
  const t = enIdioma(TEXTOS_MIS_CASOS, idioma);
  const [vista, setVista] = useState<Vista | null>(null);
  const [error, setError] = useState('');
  const [abierto, setAbierto] = useState<number | null>(null);
  const [correoListo, setCorreoListo] = useState(false);
  const leer = useCallback(
    () =>
      pedir<Vista>('GET', ruta).then(
        (v) => {
          setVista(v);
          setError('');
        },
        (x: unknown) => setError(mensajeDe(x, enIdioma(TEXTOS_MIS_CASOS, idioma))),
      ),
    [ruta, idioma],
  );
  useEffect(() => {
    void leer();
  }, [leer]);
  if (!vista)
    return (
      <section className="mis-casos" data-testid="mis-casos">
        <h2>{t.pestana}</h2>
        <p className={error ? 'agente-aviso' : 'pista'} role={error ? 'alert' : 'status'}>
          {error || t.cargando}
        </p>
      </section>
    );
  if (abierto !== null)
    return (
      <section className="mis-casos" data-testid="mis-casos">
        <UnCaso
          key={abierto}
          numero={abierto}
          miCodigo={vista.codigo}
          ruta={ruta}
          idioma={idioma}
          alAbrir={setAbierto}
          alVolver={() => {
            setAbierto(null);
            void leer();
          }}
        />
      </section>
    );
  return (
    <section className="mis-casos" data-testid="mis-casos">
      <h2>{t.pestana}</h2>
      <div className="mis-casos-codigo" data-testid="mis-casos-codigo">
        <p>
          {t.codigo} <strong>{vista.codigo}</strong>
        </p>
        <p className="pista">{t.codigoAyuda}</p>
      </div>
      {error ? (
        <p className="agente-aviso peligro" role="alert">
          {error}
        </p>
      ) : null}
      {correoListo ? (
        <p className="agente-aviso exito" role="status">
          {t.correoListo}
        </p>
      ) : vista.correo === null ? (
        <PonerMiCorreo
          t={t}
          idioma={idioma}
          ruta={ruta}
          alPoner={() => {
            setCorreoListo(true);
            void leer();
          }}
        />
      ) : null}
      {vista.correoSinConfirmar ? <ConfirmarMiCorreo t={t} ruta={ruta} /> : null}
      <Preguntar t={t} ruta={ruta} alAbrir={setAbierto} alCambiar={() => void leer()} />
      <h3>{t.lista}</h3>
      {vista.casos.length === 0 ? (
        <p className="pista">{t.vacio}</p>
      ) : (
        <ListaMia casos={vista.casos} idioma={idioma} alAbrir={setAbierto} />
      )}
      {vista.deLaCiudad?.length ? (
        <div data-testid="casos-de-la-ciudad">
          <h3>{t.ciudad}</h3>
          <p className="pista">{t.ciudadAyuda}</p>
          <ListaMia casos={vista.deLaCiudad} idioma={idioma} alAbrir={setAbierto} ajenos />
        </div>
      ) : null}
    </section>
  );
}

function ListaMia({
  casos,
  idioma,
  alAbrir,
  ajenos = false,
}: {
  casos: Caso[];
  idioma: Idioma;
  alAbrir: (numero: number) => void;
  ajenos?: boolean;
}) {
  const t = enIdioma(TEXTOS_MIS_CASOS, idioma);
  return (
    <ul className="soporte-lista">
      {casos.map((c) => (
        <li key={c.id}>
          <button
            type="button"
            className={
              !ajenos && c.estado === 'esperando_gerente' ? 'soporte-fila espera' : 'soporte-fila'
            }
            data-testid={`mi-caso-${c.numero}`}
            onClick={() => alAbrir(c.numero)}
          >
            <span className="soporte-fila-cabeza">
              <strong>{numeroCaso(c.numero)}</strong>
              <EstadoMio estado={c.estado} idioma={idioma} ajeno={ajenos ? c.codigo : null} />
            </span>
            <span className="soporte-asunto">{c.resumen}</span>
            <small className="pista">
              {[
                ajenos ? t.pidio(c.codigo) : '',
                c.afectado_nombre ? `${t.sobre}: ${c.afectado_nombre}` : '',
                t.movido(cuando(c.movido_en, idioma)),
              ]
                .filter(Boolean)
                .join(' · ')}
            </small>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** El correo de la cuenta está sin confirmar: el aviso y el botón que manda el enlace. */
function ConfirmarMiCorreo({ t, ruta }: { t: Textos; ruta: string }) {
  const [estado, setEstado] = useState<'quieto' | 'enviando' | 'enviado'>('quieto');
  const [error, setError] = useState('');
  async function mandar() {
    setEstado('enviando');
    setError('');
    try {
      await pedir('POST', `${ruta}/confirm-email`, {});
      setEstado('enviado');
    } catch (x) {
      setError(mensajeDe(x, t));
      setEstado('quieto');
    }
  }
  if (estado === 'enviado')
    return (
      <p className="agente-aviso exito" role="status" data-testid="mis-casos-enlace-enviado">
        {t.enlaceEnviado}
      </p>
    );
  return (
    <div className="agente-aviso" data-testid="mis-casos-confirmar-correo">
      <p>{t.porConfirmar}</p>
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
      <button
        type="button"
        className="boton"
        disabled={estado === 'enviando'}
        onClick={() => void mandar()}
      >
        {estado === 'enviando' ? t.confirmando : t.confirmar}
      </button>
    </div>
  );
}

function PonerMiCorreo({
  t,
  idioma,
  ruta,
  alPoner,
}: {
  t: Textos;
  idioma: Idioma;
  ruta: string;
  alPoner: () => void;
}) {
  const id = useId();
  const b = useBorrador({
    formulario: `mis-casos-correo-${ruta}`,
    cuenta: 'gerente',
    inicial: { correo: '' },
    almacen: almacenNavegador,
  });
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  async function guardar() {
    const correo = b.valores.correo.trim();
    if (!/^\S+@\S+\.\S+$/.test(correo)) return setError(t.correoMal);
    setEnviando(true);
    setError('');
    try {
      await pedir('PUT', `${ruta}/email`, { correo });
      await b.limpiar();
      alPoner();
    } catch (x) {
      setError(mensajeDe(x, t));
    } finally {
      setEnviando(false);
    }
  }
  return (
    <div className="agente-aviso" data-testid="mis-casos-sin-correo">
      <p>{t.sinCorreo}</p>
      <div className="campo">
        <label htmlFor={id}>{t.correo}</label>
        <input
          id={id}
          type="email"
          autoComplete="email"
          maxLength={160}
          value={b.valores.correo}
          onChange={(e) => b.cambiar('correo', e.target.value)}
        />
        <SugerenciaCorreo
          correo={b.valores.correo}
          idioma={idioma}
          aceptar={(c) => b.cambiar('correo', c)}
        />
      </div>
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
      <button type="button" className="boton" disabled={enviando} onClick={() => void guardar()}>
        {enviando ? t.enviando : t.guardarCorreo}
      </button>
    </div>
  );
}

function Preguntar({
  t,
  ruta,
  alAbrir,
  alCambiar,
}: {
  t: Textos;
  ruta: string;
  alAbrir: (numero: number) => void;
  alCambiar: () => void;
}) {
  const id = useId();
  const b = useBorrador({
    formulario: `mis-casos-pregunta-${ruta}`,
    cuenta: 'gerente',
    inicial: { texto: '' },
    almacen: almacenNavegador,
  });
  const [respuesta, setRespuesta] = useState<{ texto: string; caso: number | null } | null>(null);
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  async function preguntar(abrir: boolean) {
    const texto = b.valores.texto.trim();
    if (texto.length < 3) return setError(t.escribe);
    setEnviando(true);
    setError('');
    setRespuesta(null);
    try {
      const r = await pedir<{ respuesta: string; caso: number | null }>('POST', `${ruta}/ask`, {
        texto,
        ...(abrir ? { abrir: true } : {}),
      });
      setRespuesta({ texto: r.respuesta, caso: r.caso });
      if (r.caso !== null) alCambiar();
      // Con un caso abierto, el texto ya quedó en él; una pregunta se deja por si la quiere afinar.
      if (abrir && r.caso !== null) await b.limpiar();
    } catch (x) {
      setError(mensajeDe(x, t));
    } finally {
      setEnviando(false);
    }
  }
  return (
    <div data-testid="mis-casos-preguntar">
      <h3>{t.preguntar}</h3>
      <div className="campo">
        <label htmlFor={id}>{t.preguntarAyuda}</label>
        <textarea
          id={id}
          rows={3}
          maxLength={600}
          value={b.valores.texto}
          onChange={(e) => b.cambiar('texto', e.target.value)}
        />
      </div>
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
      <div className="soporte-acciones">
        <button
          type="button"
          className="boton"
          disabled={enviando}
          onClick={() => void preguntar(false)}
        >
          {enviando ? t.enviando : t.preguntarBoton}
        </button>
        <button
          type="button"
          className="boton secundario"
          disabled={enviando}
          onClick={() => void preguntar(true)}
        >
          {t.abrirBoton}
        </button>
      </div>
      {respuesta ? <Respuesta texto={respuesta.texto} t={t} /> : null}
      {respuesta && respuesta.caso !== null ? (
        <button
          type="button"
          className="boton secundario"
          onClick={() => alAbrir(respuesta.caso ?? 0)}
        >
          {t.verCaso(numeroCaso(respuesta.caso))}
        </button>
      ) : null}
    </div>
  );
}

type DetalleMio = { caso: Caso; notas: NotaPublica[]; adjuntos?: AdjuntoCaso[] };

function UnCaso({
  numero,
  miCodigo,
  ruta,
  idioma,
  alAbrir,
  alVolver,
}: {
  numero: number;
  miCodigo: string;
  ruta: string;
  idioma: Idioma;
  alAbrir: (numero: number) => void;
  alVolver: () => void;
}) {
  const t = enIdioma(TEXTOS_MIS_CASOS, idioma);
  const id = useId();
  const b = useBorrador({
    formulario: `mis-casos-${ruta}-${numero}`,
    cuenta: 'gerente',
    inicial: { texto: '' },
    almacen: almacenNavegador,
  });
  const [d, setD] = useState<DetalleMio | null>(null);
  const [error, setError] = useState('');
  const [respuesta, setRespuesta] = useState<{ texto: string; caso: number } | null>(null);
  const [enviando, setEnviando] = useState(false);
  // La hora en que se abrió el caso en pantalla: basta para saber si ya pasó su plazo de 72 horas.
  const [ahora] = useState(() => Date.now());
  const leer = useCallback(
    () =>
      pedir<DetalleMio>('GET', `${ruta}/${numero}`)
        .then(setD)
        .catch((x: unknown) => setError(mensajeDe(x, enIdioma(TEXTOS_MIS_CASOS, idioma)))),
    [ruta, numero, idioma],
  );
  useEffect(() => {
    void leer();
  }, [leer]);
  async function enviar() {
    const texto = b.valores.texto.trim();
    if (texto.length < 2) return setError(t.escribe);
    setEnviando(true);
    setError('');
    setRespuesta(null);
    try {
      const r = await pedir<{ respuesta: string; caso: number }>(
        'POST',
        `${ruta}/${numero}/message`,
        { texto },
      );
      await b.limpiar();
      setRespuesta({ texto: r.respuesta, caso: r.caso });
      await leer();
    } catch (x) {
      setError(mensajeDe(x, t));
    } finally {
      setEnviando(false);
    }
  }
  const ajeno = d && d.caso.codigo !== miCodigo ? d.caso.codigo : null;
  const esperado =
    d?.caso.estado === 'esperando_gerente'
      ? [...d.notas].reverse().find((n) => n.te_toca)?.te_toca
      : undefined;
  return (
    <div className="soporte-hilo" data-testid="mi-caso">
      <button type="button" className="boton secundario" onClick={alVolver}>
        <ArrowLeft size={16} aria-hidden="true" />
        {t.volver}
      </button>
      {d ? (
        <>
          <h3>
            {numeroCaso(d.caso.numero)} · {d.caso.resumen}
          </h3>
          <p className="soporte-fila-cabeza">
            <EstadoMio estado={d.caso.estado} idioma={idioma} ajeno={ajeno} />
            <small className="pista">
              {[
                ajeno ? t.pidio(ajeno) : '',
                d.caso.afectado_nombre ? `${t.sobre}: ${d.caso.afectado_nombre}` : '',
                t.movido(cuando(d.caso.movido_en, idioma)),
              ]
                .filter(Boolean)
                .join(' · ')}
            </small>
          </p>
          {d.caso.estado === 'resuelto' && d.caso.cerrado_en ? (
            <p className="pista" data-testid="mi-caso-cierre">
              {cierraEn(d.caso.cerrado_en) > ahora
                ? (ajeno ? t.sigueAbiertoAjeno : t.sigueAbierto)(
                    cuando(
                      new Date(cierraEn(d.caso.cerrado_en))
                        .toISOString()
                        .slice(0, 19)
                        .replace('T', ' '),
                      idioma,
                    ),
                  )
                : ajeno
                  ? t.cerradoAjeno
                  : t.cerrado}
            </p>
          ) : null}
          {esperado ? (
            <div className="casos-parte casos-te-toca" data-testid="mi-caso-te-toca">
              <span>{ajeno ? t.leToca(ajeno) : t.teToca}</span>
              <p>{esperado}</p>
            </div>
          ) : null}
          <NotasDelCaso
            notas={d.notas}
            idioma={idioma}
            para={ajeno ? 'ciudad' : 'gerencia'}
            adjuntos={d.adjuntos}
            rutaCapturas={`${ruta}/${d.caso.numero}/attachments`}
            verFoto={verFotoAgente}
            fecha={(f) => cuando(f, idioma)}
          />
          {ajeno ? (
            <p className="pista" data-testid="mi-caso-solo-lee">
              {t.soloLee(ajeno)}
            </p>
          ) : (
            <div className="campo">
              <label htmlFor={id}>{t.escribir}</label>
              <textarea
                id={id}
                rows={4}
                maxLength={3000}
                value={b.valores.texto}
                onChange={(e) => b.cambiar('texto', e.target.value)}
              />
            </div>
          )}
        </>
      ) : error ? null : (
        <p className="pista" role="status">
          {t.cargando}
        </p>
      )}
      {error ? (
        <p className="agente-aviso peligro" role="alert">
          {error}
        </p>
      ) : null}
      {respuesta?.texto ? <Respuesta texto={respuesta.texto} t={t} /> : null}
      {d && !ajeno ? (
        <div className="soporte-acciones">
          <button type="button" className="boton" disabled={enviando} onClick={() => void enviar()}>
            <Send size={16} aria-hidden="true" />
            {enviando ? t.enviando : t.enviar}
          </button>
          {respuesta && respuesta.caso !== numero ? (
            <button
              type="button"
              className="boton secundario"
              onClick={() => alAbrir(respuesta.caso)}
            >
              {t.verCaso(numeroCaso(respuesta.caso))}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
