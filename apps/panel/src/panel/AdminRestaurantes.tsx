import { useEffect, useState } from 'react';
import { ErrorApi, type Idioma, type Plan, type Restaurante, enIdioma } from '@tumbite/compartido';
import { pedir } from './api';
import { Enlace } from '../Enlace';
import { EtiquetaPrueba, FiltroCuentas, opcionMarcarPrueba } from './CuentasPrueba';
import { MenuTresPuntos } from './MenuTresPuntos';
import { usePreferencias } from './usePreferencias';
import { ListaCasos, TarjetaCaso, useFiltroCiudad } from './armazon/Piezas';

type Fila = Restaurante & {
  duenoCorreo: string;
  duenoNombre: string;
  duenoId?: string;
  /** C-TARJETA-POR-CASO: la ciudad (zona) del comercio. */
  ciudad?: string | null;
  /** C-CUENTA-PRUEBA: el dueño es cuenta de prueba. */
  esPrueba?: boolean;
  /** C-COMISION-10-13: la comisión que el sistema le aplica hoy. */
  comision?: { pb: number; etapa: 'arranque' | 'publicidad' | 'fija'; cambiaEn: string | null };
  /** C-COMERCIOS-REVISOR: lo que dijo el revisor automático (solo en revisión). */
  revision?: {
    resultado: 'aprobado' | 'falta' | 'persona' | null;
    faltan: string[];
    dudas: string[];
    avisadoEn: string | null;
    canal: string;
    paraPersona: boolean;
  } | null;
  /** C-COMERCIO-PARECE-REPETIDO: otros negocios con su mismo celular o su mismo nombre en la ciudad. */
  repetido?: { id: string; nombre: string; motivo: 'celular' | 'nombre' }[];
};

/** Lo que el revisor le pidió al comercio y lo dudoso que ve una persona, en palabras. */
const REVISION = {
  es: {
    faltan: {
      nombre: 'el nombre',
      telefono: 'un teléfono',
      direccion: 'la dirección',
      punto: 'el punto en el mapa',
      foto: 'la foto de portada',
      horario: 'el horario',
      documento: 'las fotos de verificación',
    } as Record<string, string>,
    dudas: {
      documento_por_revisar: 'documento enviado, por revisar',
      fuera_de_cobertura: 'el local está fuera de las ciudades abiertas',
      telefono_repetido: 'el teléfono ya es de otro comercio',
      nombre_repetido: 'ya hay otro comercio con el mismo nombre en la ciudad',
      sin_respuesta: 'no completó lo que se le pidió en 3 días',
    } as Record<string, string>,
    persona: 'Necesita que lo revises',
    sinRevisar: 'todavía sin revisar',
    sinRespuesta: 'no completó lo que se le pidió',
    pedido: 'El revisor le pidió',
    y: 'y',
    por: { 'whatsapp+correo': 'por WhatsApp y correo', correo: 'por correo' } as Record<
      string,
      string
    >,
  },
  en: {
    faltan: {
      nombre: 'the name',
      telefono: 'a phone number',
      direccion: 'the address',
      punto: 'the map location',
      foto: 'the cover photo',
      horario: 'the opening hours',
      documento: 'the verification photos',
    } as Record<string, string>,
    dudas: {
      documento_por_revisar: 'ID sent, to review',
      fuera_de_cobertura: 'the store is outside open cities',
      telefono_repetido: 'the phone belongs to another business',
      nombre_repetido: 'another business in the city has the same name',
      sin_respuesta: 'did not add what was requested in 3 days',
    } as Record<string, string>,
    persona: 'Needs your review',
    sinRevisar: 'not reviewed yet',
    sinRespuesta: 'did not add what was requested',
    pedido: 'The reviewer asked for',
    y: 'and',
    por: { 'whatsapp+correo': 'by WhatsApp and email', correo: 'by email' } as Record<
      string,
      string
    >,
  },
};

function TextoRevision({ r, idioma }: { r: NonNullable<Fila['revision']>; idioma: Idioma }) {
  const t = enIdioma(REVISION, idioma);
  const de = (m: Record<string, string>, xs: string[]) =>
    xs.map((x) => new Map(Object.entries(m)).get(x) ?? x).join(', ');
  // «A, B y C»: la lista de lo pedido se lee como una frase.
  const lista = (m: Record<string, string>, xs: string[]) => {
    const ys = xs.map((x) => new Map(Object.entries(m)).get(x) ?? x);
    return ys.length > 1 ? `${ys.slice(0, -1).join(', ')} ${t.y} ${ys.at(-1)}` : ys.join('');
  };
  const motivos = [
    ...(r.resultado == null ? [t.sinRevisar] : []),
    ...(r.dudas.length ? [de(t.dudas, r.dudas)] : []),
    // Si el reloj todavía no lo pasó a «persona», igual se dice.
    ...(r.resultado === 'falta' && r.paraPersona ? [t.sinRespuesta] : []),
  ];
  return (
    <>
      {r.paraPersona ? (
        <span
          className="insignia insignia-rechazado frase-larga"
          data-testid="comercio-para-persona"
        >
          {t.persona}
          {motivos.length ? `: ${motivos.join(' · ')}` : ''}
        </span>
      ) : null}
      {r.faltan.length ? (
        <span data-testid="comercio-pedido">
          {t.pedido} {lista(t.faltan, r.faltan)}
          {r.canal ? ` · ${new Map(Object.entries(t.por)).get(r.canal) ?? ''}` : ''}
        </span>
      ) : null}
    </>
  );
}

/** Horas enteras desde una fecha de la base (UTC, «YYYY-MM-DD HH:MM:SS»). */
const horasDesde = (fecha: string) =>
  Math.max(0, Math.floor((Date.now() - Date.parse(`${fecha.replace(' ', 'T')}Z`)) / 3_600_000));

const T = {
  es: {
    titulo: 'Comercios',
    vacio: 'Todavía no hay comercios registrados.',
    aprobar: (n: string) => `Aprobar a ${n}`,
    repetido: 'Parece repetido',
    repetidoPor: { celular: 'mismo celular', nombre: 'mismo nombre en la ciudad' },
    repetidoMira: 'Revísalo antes de aprobar.',
    repetidoConfirmar: (otros: string) =>
      `Este comercio parece repetido (${otros}). ¿Aprobarlo igual?`,
    pausar: (n: string) => `Pausar a ${n}`,
    rechazar: (n: string) => `No aprobar a ${n}`,
    opciones: 'Más opciones',
    reactivar: (n: string) => `Reactivar a ${n}`,
    plan: 'Comisión',
    comision: (pct: string, fecha: string | null) =>
      fecha ? `${pct} hasta el ${fecha}, luego 13 %` : `${pct} (3 % va a publicidad)`,
    comisionFija: (pct: string) => `${pct} fijo de la zona`,
    abierto: 'Abierto',
    cerrado: 'Cerrado',
    // C-PENDIENTE-UNA-FUENTE (12 dic 2026, Richard): los que esperan, arriba y con su tiempo.
    porAprobar: (n: number) => `Por aprobar (${n})`,
    todos: (n: number) => `Todos (${n})`,
    nadaPorAprobar: 'No hay comercios esperando aprobación.',
    espera: (h: number) =>
      h < 1
        ? 'Espera desde hace menos de una hora'
        : h < 48
          ? `Espera desde hace ${h} ${h === 1 ? 'hora' : 'horas'}`
          : `Espera desde hace ${Math.floor(h / 24)} días`,
    estados: {
      pendiente: 'En revisión',
      aprobado: 'Aprobado',
      pausado: 'Pausado',
      rechazado: 'No aprobado',
    },
  },
  en: {
    titulo: 'Merchants',
    vacio: 'No merchants have signed up yet.',
    aprobar: (n: string) => `Approve ${n}`,
    repetido: 'Looks like a duplicate',
    repetidoPor: { celular: 'same phone', nombre: 'same name in the city' },
    repetidoMira: 'Check it before approving.',
    repetidoConfirmar: (otros: string) =>
      `This business looks like a duplicate (${otros}). Approve it anyway?`,
    pausar: (n: string) => `Pause ${n}`,
    rechazar: (n: string) => `Decline ${n}`,
    opciones: 'More options',
    reactivar: (n: string) => `Reactivate ${n}`,
    plan: 'Commission',
    comision: (pct: string, fecha: string | null) =>
      fecha ? `${pct} until ${fecha}, then 13%` : `${pct} (3% goes to advertising)`,
    comisionFija: (pct: string) => `${pct} flat rate for the zone`,
    abierto: 'Open',
    cerrado: 'Closed',
    porAprobar: (n: number) => `To approve (${n})`,
    todos: (n: number) => `All (${n})`,
    nadaPorAprobar: 'No businesses are waiting for approval.',
    espera: (h: number) =>
      h < 1
        ? 'Waiting for less than an hour'
        : h < 48
          ? `Waiting for ${h} ${h === 1 ? 'hour' : 'hours'}`
          : `Waiting for ${Math.floor(h / 24)} days`,
    estados: {
      pendiente: 'Under review',
      aprobado: 'Approved',
      pausado: 'Paused',
      rechazado: 'Declined',
    },
  },
};

export function AdminRestaurantes({ idioma, base }: { idioma: Idioma; base?: string }) {
  const t = enIdioma(T, idioma);
  const [lista, setLista] = useState<Fila[] | null>(null);
  const [error, setError] = useState('');
  // C-CUENTA-PRUEBA: «Cuentas: reales» por defecto, recordado.
  const pref = usePreferencias('restaurantes', { cuentas: 'reales' });
  const cuentas = pref.valores.cuentas || 'reales';
  const [vuelta, setVuelta] = useState(0);
  // Por defecto, «Por aprobar» si hay alguno esperando; si no, todos.
  const [vista, setVista] = useState<'aprobar' | 'todos' | null>(null);

  useEffect(() => {
    const p = new URLSearchParams();
    const zona = new URLSearchParams(window.location.search).get('zona');
    if (zona) p.set('zona', zona);
    p.set('cuentas', cuentas);
    pedir<{ restaurantes: Fila[] }>('GET', `/datos/admin/restaurantes?${p.toString()}`)
      .then((r) => setLista(r.restaurantes))
      .catch((e: unknown) => setError(e instanceof ErrorApi ? e.message : String(e)));
  }, [cuentas, vuelta]);

  async function cambiar(r: Fila, cambio: { estado?: Restaurante['estado']; plan?: Plan }) {
    setError('');
    try {
      const x = await pedir<{ restaurante: Restaurante }>(
        'PATCH',
        `/datos/admin/restaurantes/${r.id}`,
        cambio,
      );
      setLista((l) => (l ?? []).map((f) => (f.id === r.id ? { ...f, ...x.restaurante } : f)));
    } catch (e) {
      setError(e instanceof ErrorApi ? e.message : String(e));
    }
  }

  const porAprobar = (lista ?? []).filter((r) => r.estado === 'pendiente');
  const mirando = vista ?? (porAprobar.length ? 'aprobar' : 'todos');
  const { visibles, selector: filtroCiudad } = useFiltroCiudad(
    mirando === 'aprobar' ? porAprobar : (lista ?? []),
    idioma,
  );
  if (!lista) return error ? <p className="error-general">{error}</p> : null;
  return (
    <section>
      <h1>{t.titulo}</h1>
      <div className="super-busqueda" role="search">
        <FiltroCuentas
          valor={cuentas}
          cambiar={(v) => pref.cambiar('cuentas', v)}
          idioma={idioma}
        />
      </div>
      {error && (
        <p className="error-general" role="alert">
          {error}
        </p>
      )}
      <div className="super-filtros" role="tablist" aria-label={t.titulo}>
        {(
          [
            ['aprobar', t.porAprobar(porAprobar.length)],
            ['todos', t.todos(lista.length)],
          ] as const
        ).map(([clave, texto]) => (
          <button
            key={clave}
            type="button"
            role="tab"
            aria-selected={mirando === clave}
            className={mirando === clave ? 'activa' : undefined}
            data-testid={`comercios-${clave}`}
            onClick={() => setVista(clave)}
          >
            {texto}
          </button>
        ))}
      </div>
      {lista.length === 0 && <p>{t.vacio}</p>}
      {lista.length > 0 && mirando === 'aprobar' && porAprobar.length === 0 ? (
        <p>{t.nadaPorAprobar}</p>
      ) : null}
      {filtroCiudad}
      <ListaCasos testId="comercios-lista">
        {visibles.map((r) => (
          <TarjetaCaso
            key={r.id}
            testId={`comercio-${r.id}`}
            quien={r.nombre}
            ciudad={r.ciudad}
            acciones={
              <>
                {r.estado !== 'aprobado' && (
                  <button
                    type="button"
                    className="boton"
                    onClick={() => {
                      // C-COMERCIO-PARECE-REPETIDO: el que parece repetido se confirma antes de aprobar.
                      if (
                        r.estado === 'pendiente' &&
                        r.repetido?.length &&
                        !window.confirm(
                          t.repetidoConfirmar(
                            r.repetido
                              .map((o) => `${o.nombre}: ${t.repetidoPor[o.motivo]}`)
                              .join('; '),
                          ),
                        )
                      )
                        return;
                      void cambiar(r, { estado: 'aprobado' });
                    }}
                  >
                    {r.estado === 'pendiente' ? t.aprobar(r.nombre) : t.reactivar(r.nombre)}
                  </button>
                )}
                {r.estado === 'aprobado' && (
                  <button
                    type="button"
                    className="boton secundario"
                    onClick={() => void cambiar(r, { estado: 'pausado' })}
                  >
                    {t.pausar(r.nombre)}
                  </button>
                )}
                {r.estado === 'pendiente' && (
                  <button
                    type="button"
                    className="boton secundario"
                    onClick={() => void cambiar(r, { estado: 'rechazado' })}
                  >
                    {t.rechazar(r.nombre)}
                  </button>
                )}
                {r.duenoId ? (
                  <MenuTresPuntos
                    etiqueta={t.opciones}
                    opciones={[
                      opcionMarcarPrueba(
                        r.duenoId,
                        r.esPrueba === true,
                        idioma,
                        () => setVuelta((n) => n + 1),
                        setError,
                      ),
                    ]}
                  />
                ) : null}
              </>
            }
          >
            <div className="lista-texto">
              <strong>
                {base ? <Enlace a={`${base}/restaurants/${r.id}`}>{r.nombre}</Enlace> : null}
              </strong>{' '}
              <EtiquetaPrueba si={r.esPrueba} idioma={idioma} />
              <span>
                {r.duenoNombre} · {r.duenoCorreo}
              </span>
              <span>{r.direccion}</span>
              <span className={`insignia insignia-${r.estado}`}>
                {t.estados[r.estado]}
                {r.estado === 'aprobado' ? ` · ${r.abierto ? t.abierto : t.cerrado}` : ''}
              </span>
              {r.estado === 'pendiente' && r.creadoEn ? (
                <span className="pista" data-testid="comercio-espera" data-dinamico>
                  {t.espera(horasDesde(r.creadoEn))}
                </span>
              ) : null}
              {r.revision ? <TextoRevision r={r.revision} idioma={idioma} /> : null}
              {r.estado === 'pendiente' && r.repetido?.length ? (
                <p
                  className="aviso-alarma aviso-repetido"
                  role="status"
                  data-testid={`comercio-repetido-${r.id}`}
                >
                  <strong>{t.repetido}:</strong>{' '}
                  {r.repetido.map((o, i) => (
                    <span key={o.id}>
                      {i ? ' · ' : ''}
                      {base ? (
                        <Enlace a={`${base}/restaurants/${o.id}`}>{o.nombre}</Enlace>
                      ) : (
                        o.nombre
                      )}{' '}
                      ({t.repetidoPor[o.motivo]})
                    </span>
                  ))}
                  . {t.repetidoMira}
                </p>
              ) : null}
            </div>
            {r.comision ? (
              <span className="campo-compacto" data-testid={`comision-${r.id}`}>
                {t.plan}:{' '}
                {r.comision.etapa === 'fija'
                  ? t.comisionFija(
                      idioma === 'en' ? `${r.comision.pb / 100}%` : `${r.comision.pb / 100} %`,
                    )
                  : t.comision(
                      idioma === 'en' ? `${r.comision.pb / 100}%` : `${r.comision.pb / 100} %`,
                      r.comision.cambiaEn
                        ? new Date(r.comision.cambiaEn).toLocaleDateString(
                            idioma === 'en' ? 'en-US' : 'es-US',
                            { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' },
                          )
                        : null,
                    )}
              </span>
            ) : null}
          </TarjetaCaso>
        ))}
      </ListaCasos>
    </section>
  );
}
