import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Lock } from 'lucide-react';
import { type Idioma, enIdioma } from '@tumbite/compartido';
import { Enlace } from '../Enlace';
import { ir } from '../ruta';
import { api, pedir } from './api';
import { AyudaAqui } from './AyudaAqui';
import { SesionArmazon } from './armazon/Armazon';
import {
  EncabezadoPagina,
  EsqueletoTabla,
  EstadoVacio,
  ListaCasos,
  Pastilla,
  TarjetaCaso,
  useFiltroCiudad,
} from './armazon/Piezas';
import { AbrirCaso, AnotarPaso, CerrarCaso, errorEnPalabras } from './CasosFormularios';
import { DatosSolucion, LoAprendido } from './CasosAprendido';
import {
  type CiudadPosible,
  ElegirCiudad,
  RespuestaPreparada,
  RespuestaQueSalioSola,
} from './CasosBorrador';
import { NotasDelCaso } from './CasosNotas';
import { avisarCambioDeCasos } from './casosPendientes';
import { fechaSuper } from './horario';
import { usePermisos } from './permisosPanel';
import {
  type AdjuntoCaso,
  type CasoDeEquipo,
  type BorradorCaso,
  type EstadoCaso,
  GRUPOS,
  type NotaInterna,
  type NotaPublica,
  PALABRAS_CASO,
  type PersonaCasos,
  type Solucion,
  TONO_ESTADO,
  enAlarma,
  grupoDe,
  horasQuieto,
  numeroCaso,
  temaEnPalabras,
} from './casosTipos';
import './casos.css';

/**
 * C-CASOS-SOPORTE (25 dic 2026, Richard: «ya no aguanto más estar perdiendo el hilo de un tema») —
 * todos los países. La pantalla «Casos» del superadmin: cada pedido de una gerencia con su número, su
 * ciudad, quién lo lleva y cuánto hace que no se mueve. El detalle separa en dos bloques lo que ve quien
 * lo pidió y la nota interna, que nunca sale (C-CASOS-SOPORTE-DOS-CAPAS).
 */
const T = {
  es: {
    titulo: 'Casos',
    detalle: 'Lo que piden los Gerentes y los Fleet Partners, cada cosa con su número.',
    pestanas: { casos: 'Casos', aprendido: 'Lo aprendido' },
    abrir: 'Abrir caso',
    buscar: 'Buscar por número, código, nombre, tipo o texto',
    paisSoluciones: 'País de las soluciones',
    estado: 'Estado',
    estados: {
      abiertos: 'Abiertos',
      todos: 'Todos',
      sin_origen: 'De «Mis casos», sin marca de la app',
    },
    vacioSinOrigen: 'No queda ningún caso de «Mis casos» sin marca. No hay nada que marcar.',
    enLaApp: 'Escrito en la app',
    marcarApp: (n: string) =>
      `Marcar el caso de ${n} como escrito en la app: no sale por las puertas automáticas`,
    confirmarApp: (n: string, numero: string) =>
      `¿Marcar el caso ${numero} de ${n} como escrito en la app? Las sesiones de trabajo dejan de verlo y de contestarlo, salvo que ${n} haya dado su permiso en la app. Lo lleva una persona desde aquí. A ${n} no le llega nada.`,
    marcadoYa: (numero: string) =>
      `Caso ${numero} marcado como escrito en la app. Ya no sale por las puertas automáticas.`,
    quitarApp: (n: string) => `Quitar la marca «escrito en la app» del caso de ${n}`,
    confirmarQuitar: (n: string, numero: string) =>
      `¿Quitar la marca del caso ${numero} de ${n}? Las sesiones de trabajo vuelven a verlo. Hazlo solo si sabes que no lo escribió dentro de la app.`,
    quitadaYa: (numero: string) =>
      `Quitamos la marca del caso ${numero}. Vuelve a salir por las puertas automáticas.`,
    marcaDelSistema:
      'El sistema vio que se escribió dentro de la app: esta marca no se quita. No sale por las puertas automáticas sin el permiso de la app.',
    marcaDelEquipo:
      'Una persona del equipo lo marcó como escrito en la app. No sale por las puertas automáticas sin el permiso de la app.',
    cargando: 'Cargando los casos',
    vacio: 'No hay casos aquí.',
    vacioAbiertos: 'No hay casos abiertos. Todo está resuelto.',
    sinResultados: (q: string) => `No encontramos casos ni soluciones para «${q}».`,
    parecidas: 'No hay un caso así, pero esto se parece a lo ya aprendido:',
    alta: 'Urgente',
    alarma: 'Nos toca y pasó el plazo',
    grupos: {
      sin_responder: 'Sin responder',
      nuestro: 'Lo tenemos nosotros',
      esperando: 'Esperando al Gerente',
      cerrado: 'Cerrados',
    },
    quieto: (h: number) => (h < 1 ? 'Se movió hace menos de una hora' : `Lleva ${h} h sin moverse`),
    sobre: (tipo: string, nombre: string) => (nombre ? `${tipo}: ${nombre}` : tipo),
    lleva: (q: string) => `Lo lleva: ${q}`,
    nadie: 'nadie todavía',
    tu: 'tú',
    equipo: 'una persona del equipo',
    sistema: 'el sistema',
    sola: 'La IA, sola',
    sesion: (n: string) => `sesión ${n}`,
    ver: (n: string) => `Ver y anotar el caso de ${n}`,
    soloVer: (n: string) => `Ver el caso de ${n}`,
    cerrar: (n: string) => `Cerrar el caso de ${n}`,
    volver: 'Volver a los casos',
    abierto: (f: string) => `Se abrió: ${f}`,
    cerrado: (f: string) => `Se cerró: ${f}`,
    publico: 'Lo que ve quien lo pidió',
    interna: 'Nota interna (nunca sale)',
    sinInterna: 'Sin notas internas.',
    aprendido: 'Cómo se resolvió',
    problema: 'Problema',
    causa: 'Causa',
    solucion: 'Solución',
    verFicha: 'Ver su ficha',
    correo: {
      enviado: 'El correo salió.',
      aplazado: 'El correo quedó en espera y sale más tarde.',
      fallido: 'El correo no salió: el caso sí quedó guardado.',
      sin_correo: 'No tiene correo para sus casos: lo verá en su panel.',
    },
    guardado: 'Paso guardado.',
    abiertoYa: (n: string) => `Caso ${n} abierto.`,
    sinCuenta: 'No encontramos la cuenta del afectado: quedó anotado solo su nombre.',
    cerradoYa: (n: string) => `Caso ${n} resuelto.`,
    afectadoAvisado: 'Al afectado se le avisó.',
    repetido: (n: number) => `Este tema ya pasó ${n} veces.`,
    subio: 'Subió a la fila para arreglarlo de raíz.',
  },
  en: {
    titulo: 'Cases',
    detalle: 'What Managers and Fleet Partners ask for, each with its own number.',
    pestanas: { casos: 'Cases', aprendido: 'What we learned' },
    abrir: 'Open case',
    buscar: 'Search by number, code, name, type or text',
    paisSoluciones: 'Country of the solutions',
    estado: 'Status',
    estados: { abiertos: 'Open', todos: 'All', sin_origen: 'From “My cases,” no app mark' },
    vacioSinOrigen: 'No “My cases” case is left without a mark. There is nothing to mark.',
    enLaApp: 'Written in the app',
    marcarApp: (n: string) =>
      `Mark ${n}’s case as written in the app: it won’t go out through the automated doors`,
    confirmarApp: (n: string, numero: string) =>
      `Mark ${n}’s case ${numero} as written in the app? Work sessions will stop seeing it and replying to it, unless ${n} gave permission in the app. A person handles it from here. ${n} won’t get anything.`,
    marcadoYa: (numero: string) =>
      `Case ${numero} marked as written in the app. It no longer goes out through the automated doors.`,
    quitarApp: (n: string) => `Remove the “written in the app” mark from ${n}’s case`,
    confirmarQuitar: (n: string, numero: string) =>
      `Remove the mark from ${n}’s case ${numero}? Work sessions will see it again. Do this only if you know it wasn’t written inside the app.`,
    quitadaYa: (numero: string) =>
      `We removed the mark from case ${numero}. It goes out through the automated doors again.`,
    marcaDelSistema:
      'The system saw it was written inside the app, so this mark can’t be removed. It doesn’t go out through the automated doors without the app permission.',
    marcaDelEquipo:
      'Someone on the team marked it as written in the app. It doesn’t go out through the automated doors without the app permission.',
    cargando: 'Loading cases',
    vacio: 'No cases here.',
    vacioAbiertos: 'No open cases. Everything is resolved.',
    sinResultados: (q: string) => `We found no cases or solutions for “${q}”.`,
    parecidas: 'There’s no case like that, but it looks like something we already learned:',
    alta: 'Urgent',
    alarma: 'It’s on us and past due',
    grupos: {
      sin_responder: 'Not answered yet',
      nuestro: 'On our side',
      esperando: 'Waiting for the Manager',
      cerrado: 'Closed',
    },
    quieto: (h: number) => (h < 1 ? 'Moved less than an hour ago' : `${h} h without moving`),
    sobre: (tipo: string, nombre: string) => (nombre ? `${tipo}: ${nombre}` : tipo),
    lleva: (q: string) => `Handled by: ${q}`,
    nadie: 'no one yet',
    tu: 'you',
    equipo: 'someone on the team',
    sistema: 'the system',
    sola: 'AI, on its own',
    sesion: (n: string) => `session ${n}`,
    ver: (n: string) => `View and update ${n}’s case`,
    soloVer: (n: string) => `View ${n}’s case`,
    cerrar: (n: string) => `Close ${n}’s case`,
    volver: 'Back to cases',
    abierto: (f: string) => `Opened: ${f}`,
    cerrado: (f: string) => `Closed: ${f}`,
    publico: 'What the person who asked sees',
    interna: 'Internal note (never sent)',
    sinInterna: 'No internal notes.',
    aprendido: 'How it was solved',
    problema: 'Problem',
    causa: 'Cause',
    solucion: 'Solution',
    verFicha: 'View their profile',
    correo: {
      enviado: 'The email went out.',
      aplazado: 'The email is on hold and goes out later.',
      fallido: 'The email didn’t go out, but the case was saved.',
      sin_correo: 'They have no email for cases: they’ll see it in their panel.',
    },
    guardado: 'Update saved.',
    abiertoYa: (n: string) => `Case ${n} opened.`,
    sinCuenta: 'We couldn’t find the affected account, so only their name was saved.',
    cerradoYa: (n: string) => `Case ${n} resolved.`,
    afectadoAvisado: 'The affected person was notified.',
    repetido: (n: number) => `This topic has come up ${n} times.`,
    subio: 'It went to the work queue to be fixed at the root.',
  },
};
type Textos = (typeof T)['es'];

const correoEnPalabras = (t: Textos, correo: string) =>
  new Map(Object.entries(t.correo)).get(correo) ?? '';

/** «sesion:valencia», «equipo:<id>» o un nombre escrito a mano, en palabras. */
function quienEnPalabras(quien: string | undefined, t: Textos, miId: string | undefined) {
  if (!quien) return t.nadie;
  if (quien === 'sistema') return t.sistema;
  if (quien === 'camila:sola') return t.sola;
  if (quien.startsWith('sesion:')) return t.sesion(quien.slice('sesion:'.length));
  if (quien.startsWith('equipo:')) return miId && quien === `equipo:${miId}` ? t.tu : t.equipo;
  return quien;
}

/** Número, estado, urgencia y alarma: lo que se mira primero, igual en la lista y en el detalle. */
function Marcas({ c, idioma }: { c: CasoDeEquipo; idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const p = enIdioma(PALABRAS_CASO, idioma);
  return (
    <span className="casos-marcas">
      <span className="casos-numero">{numeroCaso(c.numero)}</span>
      <Pastilla tono={TONO_ESTADO[c.estado]}>{p.estados[c.estado]}</Pastilla>
      {c.urgencia === 'alta' ? <Pastilla tono="marca">{t.alta}</Pastilla> : null}
      {enAlarma(c) ? (
        <span data-testid="caso-alarma">
          <Pastilla tono="problema">{t.alarma}</Pastilla>
        </span>
      ) : null}
      {c.de_la_app ? (
        <span data-testid="caso-de-la-app">
          <Pastilla tono="espera">{t.enLaApp}</Pastilla>
        </span>
      ) : null}
    </span>
  );
}

function Datos({ c, idioma }: { c: CasoDeEquipo; idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const p = enIdioma(PALABRAS_CASO, idioma);
  const miId = useContext(SesionArmazon).usuario?.id;
  return (
    <>
      <p className="casos-resumen">{c.resumen}</p>
      <p>
        {[
          p.tipos[c.tipo],
          c.afectado_tipo ? t.sobre(p.afectados[c.afectado_tipo], c.afectado_nombre) : '',
        ]
          .filter(Boolean)
          .join(' · ')}
      </p>
      <p>
        {[
          // El buscador devuelve el caso sin quién lo lleva: ahí no se inventa «nadie».
          c.lleva === undefined ? '' : t.lleva(quienEnPalabras(c.lleva, t, miId)),
          c.estado === 'resuelto' ? '' : t.quieto(horasQuieto(c)),
        ]
          .filter(Boolean)
          .join(' · ')}
      </p>
    </>
  );
}

/**
 * «Escrito en la app», a mano: para los casos de «Mis casos» que entraron antes de que el sistema lo anotara solo.
 * Marcado, no sale por la puerta de las sesiones de trabajo. La marca que puso el sistema no se quita.
 */
function MarcaDeLaApp({
  c,
  quien,
  idioma,
  puede,
  alCambiar,
}: {
  c: CasoDeEquipo;
  quien: string;
  idioma: Idioma;
  puede: boolean;
  alCambiar: (aviso: string) => void;
}) {
  const t = enIdioma(T, idioma);
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  const numero = numeroCaso(c.numero);
  const poner = async (marcar: boolean) => {
    if (!window.confirm((marcar ? t.confirmarApp : t.confirmarQuitar)(quien, numero))) return;
    setEnviando(true);
    setError('');
    try {
      await pedir('POST', `/datos/admin/casos-soporte/${numero}/escrito-en-la-app`, { marcar });
      alCambiar((marcar ? t.marcadoYa : t.quitadaYa)(numero));
    } catch (x) {
      setError(errorEnPalabras(x));
    } finally {
      setEnviando(false);
    }
  };
  if (!c.de_la_app && !puede) return null;
  return (
    <div className="casos-marca-app" data-testid="caso-marca-app">
      {c.de_la_app ? (
        <p>{c.de_la_app === 'sistema' ? t.marcaDelSistema : t.marcaDelEquipo}</p>
      ) : null}
      {puede && c.de_la_app !== 'sistema' ? (
        <button
          type="button"
          className="boton secundario chico"
          disabled={enviando}
          onClick={() => void poner(!c.de_la_app)}
        >
          {c.de_la_app ? t.quitarApp(quien) : t.marcarApp(quien)}
        </button>
      ) : null}
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

type Filtro = 'abiertos' | 'todos' | 'sin_origen' | EstadoCaso;
type Hallazgo = { q: string; casos: CasoDeEquipo[]; soluciones: Solucion[] };

export function SuperCasos({
  base,
  idioma,
  id,
}: {
  base: string;
  idioma: Idioma;
  /** «C-214»: el caso abierto; `null`: la lista. */
  id: string | null;
}) {
  const t = enIdioma(T, idioma);
  const p = enIdioma(PALABRAS_CASO, idioma);
  const puedeResponder = usePermisos().puedeVer('tickets.responder');
  const [pestana, setPestana] = useState<'casos' | 'aprendido'>('casos');
  const [estado, setEstado] = useState<Filtro>('abiertos');
  const [lista, setLista] = useState<CasoDeEquipo[] | null>(null);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [abriendo, setAbriendo] = useState(false);
  /** El caso cuyo formulario de cierre se pidió desde la tarjeta. */
  const [porCerrar, setPorCerrar] = useState<string | null>(null);
  const [personas, setPersonas] = useState<PersonaCasos[]>([]);
  const [texto, setTexto] = useState('');
  const [hallazgo, setHallazgo] = useState<Hallazgo | null>(null);
  const [paisElegido, setPaisElegido] = useState('');
  // Solo vale la última lectura pedida: una lenta de otro filtro no pisa a la nueva.
  const vuelta = useRef(0);

  const leer = useCallback(() => {
    const mia = ++vuelta.current;
    pedir<{ casos: CasoDeEquipo[] }>('GET', `/datos/admin/casos-soporte?estado=${estado}`)
      .then((r) => {
        if (mia !== vuelta.current) return;
        setLista(r.casos);
        setError('');
      })
      .catch((x: unknown) => {
        if (mia === vuelta.current) setError(errorEnPalabras(x));
      });
  }, [estado]);
  // Al volver del detalle (id vuelve a null) la lista se lee otra vez.
  useEffect(() => {
    if (id === null) leer();
  }, [leer, id]);

  const leerPersonas = useCallback(() => {
    pedir<{ personas: PersonaCasos[] }>('GET', '/datos/admin/casos-soporte/personas')
      .then((r) => setPersonas(r.personas ?? []))
      .catch((x: unknown) => setError(errorEnPalabras(x)));
  }, []);

  const paises = [...new Set((lista ?? []).map((c) => c.pais).filter(Boolean))].sort();
  const pais = paisElegido || paises[0] || 'VE';
  const q = texto.trim();
  useEffect(() => {
    if (q.length < 2) return;
    let vivo = true;
    const espera = window.setTimeout(() => {
      pedir<Omit<Hallazgo, 'q'>>(
        'GET',
        `/datos/admin/casos-soporte/buscar?q=${encodeURIComponent(q)}&pais=${pais}`,
      )
        .then((r) => {
          if (vivo) setHallazgo({ q, casos: r.casos, soluciones: r.soluciones });
        })
        .catch((x: unknown) => {
          if (vivo) setError(errorEnPalabras(x));
        });
    }, 350);
    return () => {
      vivo = false;
      window.clearTimeout(espera);
    };
  }, [q, pais]);
  const buscando = q.length >= 2;
  // Las personas hacen falta para abrir un caso y en el buscador, que devuelve el caso sin el nombre.
  const faltanPersonas = abriendo || buscando;
  useEffect(() => {
    if (faltanPersonas) leerPersonas();
  }, [faltanPersonas, leerPersonas]);
  const hallado = buscando ? hallazgo : null;
  const { visibles, selector } = useFiltroCiudad(
    buscando ? (hallado?.casos ?? []) : (lista ?? []),
    idioma,
  );

  const nombreDe = (c: CasoDeEquipo) =>
    c.persona_nombre || personas.find((x) => x.codigo === c.codigo)?.nombre || '';
  const abrirCaso = (c: CasoDeEquipo, cerrar: boolean) => {
    setAviso('');
    setPorCerrar(cerrar ? numeroCaso(c.numero) : null);
    ir(`${base}/cases/${numeroCaso(c.numero)}`);
  };

  if (id !== null)
    return (
      <DetalleCaso
        key={id}
        base={base}
        idioma={idioma}
        id={id}
        avisoInicial={aviso}
        cerrarYa={porCerrar === id}
      />
    );

  const cargandoLista = buscando ? hallado === null : lista === null;
  return (
    <section className="super" data-testid="casos">
      <EncabezadoPagina titulo={t.titulo} detalle={t.detalle}>
        <AyudaAqui guia="cases" idioma={idioma} />
        {puedeResponder ? (
          <button
            type="button"
            className="boton"
            onClick={() => {
              setPestana('casos');
              setAbriendo(true);
            }}
          >
            {t.abrir}
          </button>
        ) : null}
      </EncabezadoPagina>
      <div className="super-filtros" role="tablist" aria-label={t.titulo}>
        {(['casos', 'aprendido'] as const).map((k) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={pestana === k}
            className={pestana === k ? 'activa' : undefined}
            onClick={() => setPestana(k)}
          >
            {/* eslint-disable-next-line security/detect-object-injection -- lista cerrada */}
            {t.pestanas[k]}
          </button>
        ))}
      </div>
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
      {pestana === 'aprendido' ? (
        <LoAprendido idioma={idioma} />
      ) : (
        <>
          {abriendo ? (
            <AbrirCaso
              personas={personas}
              idioma={idioma}
              alCambiarPersonas={leerPersonas}
              alCancelar={() => setAbriendo(false)}
              alAbrir={(r) => {
                const numero = numeroCaso(r.caso.numero);
                setAbriendo(false);
                setPorCerrar(null);
                setAviso(
                  [
                    t.abiertoYa(numero),
                    correoEnPalabras(t, r.correo),
                    r.caso.afectado_tipo && !r.cuentaEncontrada ? t.sinCuenta : '',
                  ]
                    .filter(Boolean)
                    .join(' '),
                );
                avisarCambioDeCasos();
                ir(`${base}/cases/${numero}`);
              }}
            />
          ) : null}
          <div className="super-busqueda">
            <input
              type="search"
              aria-label={t.buscar}
              placeholder={t.buscar}
              maxLength={300}
              value={texto}
              onChange={(e) => {
                setHallazgo(null);
                setError('');
                setTexto(e.target.value);
              }}
            />
            <select
              aria-label={t.estado}
              value={estado}
              disabled={buscando}
              onChange={(e) => {
                setLista(null);
                setEstado(e.target.value as Filtro);
              }}
            >
              <option value="abiertos">{t.estados.abiertos}</option>
              <option value="todos">{t.estados.todos}</option>
              {(['recibido', 'en_proceso', 'esperando_gerente', 'resuelto'] as const).map((e) => (
                <option key={e} value={e}>
                  {/* eslint-disable-next-line security/detect-object-injection -- lista cerrada */}
                  {p.estados[e]}
                </option>
              ))}
              <option value="sin_origen">{t.estados.sin_origen}</option>
            </select>
            {buscando && paises.length > 1 ? (
              <select
                aria-label={t.paisSoluciones}
                value={pais}
                onChange={(e) => setPaisElegido(e.target.value)}
              >
                {paises.map((x) => (
                  <option key={x} value={x}>
                    {x}
                  </option>
                ))}
              </select>
            ) : null}
          </div>
          {selector}
          {cargandoLista ? (
            error ? null : (
              <EsqueletoTabla filas={5} etiqueta={t.cargando} />
            )
          ) : visibles.length ? (
            <div data-testid="casos-lista">
              {GRUPOS.map((g) => {
                const suyos = visibles.filter((c) => grupoDe(c) === g);
                if (!suyos.length) return null;
                return (
                  <section key={g} className="casos-grupo" data-testid={`casos-grupo-${g}`}>
                    <h2>
                      {/* eslint-disable-next-line security/detect-object-injection -- lista cerrada */}
                      {t.grupos[g]} <span className="casos-suave">({suyos.length})</span>
                    </h2>
                    <ListaCasos>
                      {suyos.map((c) => {
                        const nombre = nombreDe(c);
                        const quien = nombre || c.codigo;
                        return (
                          <TarjetaCaso
                            key={c.id}
                            quien={[nombre, c.codigo].filter(Boolean).join(' · ')}
                            ciudad={c.ciudad}
                            testId={`caso-${numeroCaso(c.numero)}`}
                            acciones={
                              <>
                                <button
                                  type="button"
                                  className="boton chico"
                                  onClick={() => abrirCaso(c, false)}
                                >
                                  {puedeResponder && c.estado !== 'resuelto'
                                    ? t.ver(quien)
                                    : t.soloVer(quien)}
                                </button>
                                {puedeResponder && c.estado !== 'resuelto' ? (
                                  <button
                                    type="button"
                                    className="boton secundario chico"
                                    onClick={() => abrirCaso(c, true)}
                                  >
                                    {t.cerrar(quien)}
                                  </button>
                                ) : null}
                              </>
                            }
                          >
                            <Marcas c={c} idioma={idioma} />
                            <Datos c={c} idioma={idioma} />
                          </TarjetaCaso>
                        );
                      })}
                    </ListaCasos>
                  </section>
                );
              })}
            </div>
          ) : hallado?.soluciones.length ? (
            <div data-testid="casos-parecidas">
              <p>{t.parecidas}</p>
              <ListaCasos>
                {hallado.soluciones.map((s) => (
                  <article key={s.id} className="pd-caso">
                    <h4 className="pd-caso-quien">{temaEnPalabras(s.tema)}</h4>
                    <DatosSolucion s={s} idioma={idioma} />
                  </article>
                ))}
              </ListaCasos>
            </div>
          ) : (
            <EstadoVacio
              titulo={
                hallado
                  ? t.sinResultados(hallado.q)
                  : estado === 'sin_origen'
                    ? t.vacioSinOrigen
                    : estado === 'abiertos'
                      ? t.vacioAbiertos
                      : t.vacio
              }
            />
          )}
        </>
      )}
    </section>
  );
}

type Detalle = {
  caso: CasoDeEquipo;
  publico: NotaPublica[];
  interno: NotaInterna[];
  adjuntos?: AdjuntoCaso[];
  borrador?: BorradorCaso | null;
  /** La última respuesta salió sola y nadie la ha corregido. */
  salioSola?: boolean;
  /** Solo si el caso nació sin decir de cuál de sus ciudades es. */
  ciudades?: CiudadPosible[];
};
const FICHA_DE = { conductor: 'drivers', cliente: 'customers' } as const;

function DetalleCaso({
  base,
  idioma,
  id,
  avisoInicial,
  cerrarYa,
}: {
  base: string;
  idioma: Idioma;
  id: string;
  avisoInicial: string;
  cerrarYa: boolean;
}) {
  const t = enIdioma(T, idioma);
  const miId = useContext(SesionArmazon).usuario?.id;
  const puedeResponder = usePermisos().puedeVer('tickets.responder');
  const [d, setD] = useState<Detalle | null>(null);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState(avisoInicial);
  const [cerrando, setCerrando] = useState(cerrarYa);
  /** La respuesta preparada que se pasó al formulario para corregirla. */
  const [porCorregir, setPorCorregir] = useState<BorradorCaso | null>(null);
  const [corrigiendo, setCorrigiendo] = useState(false);
  const [corrigeSola, setCorrigeSola] = useState(false);
  const leer = useCallback(() => {
    pedir<Detalle>('GET', `/datos/admin/casos-soporte/${encodeURIComponent(id)}`)
      .then((r) => {
        setD(r);
        setError('');
      })
      .catch((x: unknown) => setError(errorEnPalabras(x)));
  }, [id]);
  useEffect(() => leer(), [leer]);
  const volver = (
    <p>
      <Enlace a={`${base}/cases`}>
        <ArrowLeft size={16} aria-hidden="true" /> {t.volver}
      </Enlace>
    </p>
  );
  if (!d)
    return (
      <section className="super" data-testid="caso-detalle">
        {volver}
        {error ? (
          <p className="error-general" role="alert">
            {error}
          </p>
        ) : (
          <EsqueletoTabla filas={5} etiqueta={t.cargando} />
        )}
      </section>
    );
  const c = d.caso;
  const quien = c.persona_nombre || c.codigo;
  const fecha = (f: string) => fechaSuper(f, idioma);
  const alMover = (texto: string) => {
    setAviso(texto);
    setCerrando(false);
    setPorCorregir(null);
    setCorrigiendo(false);
    setCorrigeSola(false);
    leer();
    avisarCambioDeCasos();
    window.scrollTo(0, 0);
  };
  const ficha =
    c.afectado_id && c.afectado_tipo && c.afectado_tipo !== 'comercio'
      ? `${base}/${FICHA_DE[c.afectado_tipo]}/${c.afectado_id}`
      : null;
  return (
    <section className="super" data-testid="caso-detalle">
      {volver}
      <EncabezadoPagina
        titulo={`${numeroCaso(c.numero)} · ${quien}`}
        detalle={[c.codigo, c.ciudad].filter(Boolean).join(' · ')}
      >
        <AyudaAqui guia="cases" idioma={idioma} />
      </EncabezadoPagina>
      {aviso ? (
        <p className="exito-general" role="status">
          {aviso}
        </p>
      ) : null}
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
      <div className="casos-panel pd-caso-cuerpo">
        <Marcas c={c} idioma={idioma} />
        <Datos c={c} idioma={idioma} />
        <p>
          {[t.abierto(fecha(c.creado_en)), c.cerrado_en ? t.cerrado(fecha(c.cerrado_en)) : '']
            .filter(Boolean)
            .join(' · ')}
        </p>
        {ficha ? <Enlace a={ficha}>{t.verFicha}</Enlace> : null}
        <MarcaDeLaApp
          c={c}
          quien={quien}
          idioma={idioma}
          puede={puedeResponder}
          alCambiar={alMover}
        />
      </div>
      {c.estado === 'resuelto' && c.solucion ? (
        <div className="casos-panel">
          <h2>{t.aprendido}</h2>
          {(
            [
              [t.problema, c.problema],
              [t.causa, c.causa],
              [t.solucion, c.solucion],
            ] as const
          ).map(([rotulo, valor]) =>
            valor ? (
              <div key={rotulo} className="casos-parte">
                <span>{rotulo}</span>
                <p>{valor}</p>
              </div>
            ) : null,
          )}
        </div>
      ) : null}
      {d.ciudades?.length && puedeResponder ? (
        <ElegirCiudad
          caso={c}
          ciudades={d.ciudades}
          nombre={quien}
          idioma={idioma}
          alMover={alMover}
        />
      ) : null}
      {d.borrador && c.estado !== 'resuelto' && puedeResponder && !cerrando ? (
        <RespuestaPreparada
          caso={c}
          borrador={d.borrador}
          nombre={quien}
          idioma={idioma}
          corrigiendo={corrigiendo}
          alCorregir={setPorCorregir}
          alDecidir={(texto, correo) =>
            alMover([texto, correoEnPalabras(t, correo)].filter(Boolean).join(' '))
          }
        />
      ) : null}
      {d.salioSola && c.estado !== 'resuelto' && puedeResponder && !cerrando ? (
        <RespuestaQueSalioSola
          nombre={quien}
          idioma={idioma}
          corrigiendo={corrigeSola}
          alCorregir={() => setCorrigeSola(true)}
        />
      ) : null}
      <div className="casos-capas">
        <div className="casos-panel" data-testid="caso-publico">
          <h2>{t.publico}</h2>
          <NotasDelCaso
            notas={d.publico}
            idioma={idioma}
            para="equipo"
            fecha={fecha}
            adjuntos={d.adjuntos}
            rutaCapturas={`/datos/admin/casos-soporte/${numeroCaso(c.numero)}/capturas`}
            verFoto={api.verFoto}
          />
        </div>
        <div className="casos-panel casos-interna" data-testid="caso-interno">
          <h2 className="casos-rotulo">
            <Lock size={18} aria-hidden="true" />
            {t.interna}
          </h2>
          {d.interno.length ? (
            <ol className="casos-notas">
              {d.interno.map((n) => (
                <li key={n.id} className="casos-nota">
                  <p className="casos-nota-cabeza">
                    <strong>{quienEnPalabras(n.quien, t, miId)}</strong> · {fecha(n.creado_en)}
                  </p>
                  <p className="casos-texto">{n.texto}</p>
                </li>
              ))}
            </ol>
          ) : (
            <p className="casos-suave">{t.sinInterna}</p>
          )}
        </div>
      </div>
      {!puedeResponder ? null : cerrando && c.estado !== 'resuelto' ? (
        <CerrarCaso
          caso={c}
          nombre={quien}
          idioma={idioma}
          alCancelar={() => setCerrando(false)}
          alCerrar={(r) =>
            alMover(
              [
                t.cerradoYa(numeroCaso(c.numero)),
                correoEnPalabras(t, r.correo),
                r.afectado === 'avisado' ? t.afectadoAvisado : '',
                r.veces > 1 ? t.repetido(r.veces) : '',
                r.subioALaFila ? t.subio : '',
              ]
                .filter(Boolean)
                .join(' '),
            )
          }
        />
      ) : (
        <>
          {c.estado === 'resuelto' ? null : (
            <p>
              <button type="button" className="boton secundario" onClick={() => setCerrando(true)}>
                {t.cerrar(quien)}
              </button>
            </p>
          )}
          <AnotarPaso
            caso={c}
            propuesta={porCorregir}
            corrige={corrigeSola}
            alTomar={(tomada) => {
              setPorCorregir(null);
              setCorrigiendo(tomada);
            }}
            nombre={quien}
            idioma={idioma}
            alGuardar={(r) =>
              alMover([t.guardado, correoEnPalabras(t, r.correo)].filter(Boolean).join(' '))
            }
          />
        </>
      )}
    </section>
  );
}
