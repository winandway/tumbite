import { useEffect, useState } from 'react';
import {
  ErrorApi,
  type Idioma,
  almacenNavegador,
  enIdioma,
  formatearMonto,
  useBorrador,
} from '@tumbite/compartido';
import { AvisoBorrador } from './AvisoBorrador';
import { MenuTresPuntos } from './MenuTresPuntos';
import { pedir } from './api';
import './miFlotaSocio.css';

/**
 * C-FLOTA-REGIMEN (16 dic 2026, Richard por Gerencia: «cuando él nos pase la lista de los nombres,
 * buscarlos uno por uno e irlos agregando… que él los vea cuántos tiene»). En la ficha del Socio de
 * Flota, «Agregar conductores»: un buscador (nombre, celular, cédula o placa) y una casilla para pegar
 * la lista del socio, que se busca línea por línea. Si hay dudas (dos personas con el mismo nombre) se
 * elige a mano por su placa, su celular y su ciudad. Entrar a la flota cambia su forma de cobro: el
 * regalo queda en cero y su dinero a su favor (lo dice el servidor al agregar). Cada alta y baja queda
 * en el historial con quién la hizo y cuándo.
 */
const T = {
  es: {
    titulo: 'Agregar conductores',
    ayuda: (s: string) =>
      `Para quien ya estaba registrado y no usó el código. Al entrar a la flota de ${s} trabaja sin recargar y paga cada semana lo que trabajó: su saldo de regalo queda en cero y lo que cargó con su dinero queda a su favor. Le llega un aviso en Divoox Driver.`,
    buscar: 'Buscar por nombre, celular, cédula o placa',
    botonBuscar: 'Buscar',
    lista: 'Pega la lista de nombres (uno por línea)',
    botonLista: 'Buscar la lista',
    agregarTodos: (n: number) =>
      n === 1 ? 'Agregar el encontrado a la flota' : `Agregar los ${n} encontrados a la flota`,
    confirmarLote: (n: number, s: string) =>
      `¿Agregar a ${n === 1 ? '1 conductor' : `${n} conductores`} a la flota de ${s}? Su saldo de regalo queda en cero y lo que cargaron con su dinero queda a su favor.`,
    resultadoLote: (a: number, f: number) =>
      `${a === 1 ? '1 conductor entró' : `${a} conductores entraron`} a la flota.${f ? ` ${f === 1 ? '1 no se pudo agregar' : `${f} no se pudieron agregar`}:` : ''}`,
    buscando: 'Buscando…',
    nadie: 'No encontramos a nadie. Prueba con su celular, su cédula o su placa.',
    varios: (n: number) => `Hay ${n} personas con ese nombre. Elige la correcta.`,
    uno: 'Encontramos a esta persona.',
    agregar: 'Agregar a la flota',
    yaEn: (f: string) => `Ya está en la flota de ${f}`,
    sinPlaca: 'sin placa',
    sinAprobar: 'sin aprobar todavía',
    agregado: (n: string, promo: string | null, propio: string | null) =>
      `${n} entró a la flota.${promo ? ` Su saldo de regalo (${promo}) quedó en cero.` : ''}${propio ? ` ${propio} de su dinero quedan a su favor.` : ''}`,
    enFlota: (n: number) =>
      n === 1 ? 'En la flota: 1 conductor' : `En la flota: ${n} conductores`,
    vacia: 'Todavía no hay nadie en la flota.',
    persona: 'Conductor',
    desde: 'Desde',
    semana: 'Esta semana',
    deuda: 'Deuda',
    viajes: (n: number) => (n === 1 ? '1 viaje' : `${n} viajes`),
    fletes: (n: number) => (n === 1 ? '1 flete' : `${n} fletes`),
    acciones: 'Más acciones',
    quitar: 'Quitar de la flota',
    confirmarQuitar: (n: string) =>
      `¿Quitar a ${n} de la flota? Su deuda queda a su nombre y vuelve a la forma de cobro normal de su ciudad.`,
    quitado: (n: string) => `${n} salió de la flota.`,
    historial: 'Historial de altas y bajas',
    alta: 'Entró',
    baja: 'Salió',
    porCodigo: 'con el código',
    porEquipo: (a: string | null) => (a ? `agregado por ${a}` : 'agregado por el equipo'),
    quitadoPor: (a: string | null) => (a ? `quitado por ${a}` : 'quitado por el equipo'),
    sinHistorial: 'Sin movimientos todavía.',
    cuentas: {
      al_dia: 'Al día',
      cerca_del_tope: 'Cerca del tope',
      tope: 'Llegó al tope',
      pausado: 'En pausa hasta pagar',
    } as Record<string, string>,
  },
  en: {
    titulo: 'Add drivers',
    ayuda: (s: string) =>
      `For people who were already signed up and didn’t use the code. Once in ${s}’s fleet they work without topping up and pay each week for what they worked: their gift balance goes to zero and what they loaded with their own money stays in their favor. They get a notice in Divoox Driver.`,
    buscar: 'Search by name, cell phone, ID number or plate',
    botonBuscar: 'Search',
    lista: 'Paste the list of names (one per line)',
    botonLista: 'Search the list',
    agregarTodos: (n: number) =>
      n === 1 ? 'Add the match to the fleet' : `Add the ${n} matches to the fleet`,
    confirmarLote: (n: number, s: string) =>
      `Add ${n === 1 ? '1 driver' : `${n} drivers`} to ${s}’s fleet? Their gift balance goes to zero and what they loaded with their own money stays in their favor.`,
    resultadoLote: (a: number, f: number) =>
      `${a === 1 ? '1 driver joined' : `${a} drivers joined`} the fleet.${f ? ` ${f === 1 ? '1 could not be added' : `${f} could not be added`}:` : ''}`,
    buscando: 'Searching…',
    nadie: 'We didn’t find anyone. Try their cell phone, ID number or plate.',
    varios: (n: number) => `There are ${n} people with that name. Pick the right one.`,
    uno: 'We found this person.',
    agregar: 'Add to the fleet',
    yaEn: (f: string) => `Already in ${f}’s fleet`,
    sinPlaca: 'no plate',
    sinAprobar: 'not approved yet',
    agregado: (n: string, promo: string | null, propio: string | null) =>
      `${n} joined the fleet.${promo ? ` Their gift balance (${promo}) went to zero.` : ''}${propio ? ` ${propio} of their own money stays in their favor.` : ''}`,
    enFlota: (n: number) => (n === 1 ? 'In the fleet: 1 driver' : `In the fleet: ${n} drivers`),
    vacia: 'No one is in the fleet yet.',
    persona: 'Driver',
    desde: 'Since',
    semana: 'This week',
    deuda: 'Owed',
    viajes: (n: number) => (n === 1 ? '1 trip' : `${n} trips`),
    fletes: (n: number) => (n === 1 ? '1 haul' : `${n} hauls`),
    acciones: 'More actions',
    quitar: 'Remove from the fleet',
    confirmarQuitar: (n: string) =>
      `Remove ${n} from the fleet? Their debt stays in their name and they go back to their city’s regular billing.`,
    quitado: (n: string) => `${n} left the fleet.`,
    historial: 'History of joins and removals',
    alta: 'Joined',
    baja: 'Left',
    porCodigo: 'with the code',
    porEquipo: (a: string | null) => (a ? `added by ${a}` : 'added by the team'),
    quitadoPor: (a: string | null) => (a ? `removed by ${a}` : 'removed by the team'),
    sinHistorial: 'No activity yet.',
    cuentas: {
      al_dia: 'Up to date',
      cerca_del_tope: 'Near the limit',
      tope: 'Reached the limit',
      pausado: 'Paused until paid',
    } as Record<string, string>,
  },
};

type Candidato = {
  id: string;
  nombre: string;
  celular: string | null;
  ciudad: string | null;
  placa: string | null;
  flota: string | null;
  aprobado: boolean;
};
type Cuenta = {
  moneda: string;
  deuda: number;
  tope: number;
  viajes: number;
  /** Fletes de Camiones de la semana; su precio no entra en lo generado. */
  fletes?: number;
  generado: number;
  estado: string;
};
type Miembro = { id: string; nombre: string; desde: string; cuenta: Cuenta | null };
type Movimiento = {
  accion: 'alta' | 'baja';
  via: 'codigo' | 'admin';
  cuando: string;
  conductor: string;
  autor: string | null;
  promoBorrado: number;
  saldoPropio: number;
  moneda: string | null;
};
const CLASE_CUENTA: Record<string, string> = {
  cerca_del_tope: 'insignia insignia-pendiente',
  tope: 'insignia insignia-rechazado',
  pausado: 'insignia insignia-rechazado',
};
type Linea = { texto: string; candidatos: Candidato[] | null };

export function FlotaAgregar({
  idioma,
  socio,
}: {
  idioma: Idioma;
  socio: { id: string; nombre: string };
}) {
  const t = enIdioma(T, idioma);
  const i = idioma === 'en' ? 'en' : 'es';
  // Lo escrito (la búsqueda y la lista que pasó el socio) no se pierde si se cierra la pestaña.
  const b = useBorrador({
    formulario: `flota-agregar-${socio.id}`,
    cuenta: 'superadmin',
    inicial: { q: '', lista: '' },
    almacen: almacenNavegador,
  });
  const q = b.valores.q;
  const lista = b.valores.lista;
  const [resultados, setResultados] = useState<Candidato[] | null>(null);
  const [lineas, setLineas] = useState<Linea[]>([]);
  const [miembros, setMiembros] = useState<Miembro[]>([]);
  const [historial, setHistorial] = useState<Movimiento[]>([]);
  const [ok, setOk] = useState('');
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const rutaSocio = `/datos/admin/socios-flota/${encodeURIComponent(socio.id)}`;

  // Cada alta o baja pide la lista de nuevo (sube «vuelta»); la respuesta llega en el callback.
  const [vuelta, setVuelta] = useState(0);
  const cargar = () => setVuelta((v) => v + 1);
  useEffect(() => {
    let vivo = true;
    pedir<{ conductores: Miembro[]; historial: Movimiento[] }>('GET', `${rutaSocio}/conductores`)
      .then((r) => {
        if (!vivo) return;
        setMiembros(r.conductores);
        setHistorial(r.historial);
      })
      .catch((x: unknown) => {
        if (vivo) setError(x instanceof ErrorApi ? x.message : String(x));
      });
    return () => {
      vivo = false;
    };
  }, [rutaSocio, vuelta]);

  const buscarUno = (texto: string) =>
    pedir<{ conductores: Candidato[] }>(
      'GET',
      `${rutaSocio}/buscar?q=${encodeURIComponent(texto)}`,
    ).then((r) => r.conductores);

  async function buscar(e: React.FormEvent) {
    e.preventDefault();
    if (q.trim().length < 2) return;
    setError('');
    setOcupado(true);
    try {
      setResultados(await buscarUno(q.trim()));
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    } finally {
      setOcupado(false);
    }
  }

  async function buscarLista(e: React.FormEvent) {
    e.preventDefault();
    const textos = [
      ...new Set(
        lista
          .split('\n')
          .map((l) => l.trim())
          .filter((l) => l.length >= 2),
      ),
    ].slice(0, 100);
    setError('');
    setLineas(textos.map((texto) => ({ texto, candidatos: null })));
    // Una por una (como lo pidió Richard), para no cargar la base con cien búsquedas a la vez.
    for (const [n, texto] of textos.entries()) {
      let candidatos: Candidato[] = [];
      try {
        candidatos = await buscarUno(texto);
      } catch (x) {
        setError(x instanceof ErrorApi ? x.message : String(x));
      }
      setLineas((ls) => ls.map((l, k) => (k === n ? { ...l, candidatos } : l)));
    }
  }

  async function agregar(c: Candidato) {
    setError('');
    setOk('');
    try {
      const r = await pedir<{ promoBorrado: number; saldoPropio: number }>(
        'POST',
        `${rutaSocio}/conductores`,
        { usuarioId: c.id },
      );
      setOk(
        t.agregado(
          c.nombre,
          r.promoBorrado > 0 ? formatearMonto(r.promoBorrado, 'USD', i) : null,
          r.saldoPropio > 0 ? formatearMonto(r.saldoPropio, 'USD', i) : null,
        ),
      );
      const marcar = (x: Candidato) => (x.id === c.id ? { ...x, flota: socio.nombre } : x);
      setResultados((rs) => rs?.map(marcar) ?? null);
      setLineas((ls) => ls.map((l) => ({ ...l, candidatos: l.candidatos?.map(marcar) ?? null })));
      cargar();
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    }
  }

  // C-FLEET-PARTNER-VISIBLE: de la lista pegada, quien salió UNA sola vez y todavía no está en ninguna flota.
  const listos = [
    ...new Map(
      lineas.flatMap((l) =>
        l.candidatos?.length === 1 && !l.candidatos[0]?.flota
          ? [[l.candidatos[0]!.id, l.candidatos[0]!] as const]
          : [],
      ),
    ).values(),
  ];

  async function agregarListos() {
    if (!listos.length || !window.confirm(t.confirmarLote(listos.length, socio.nombre))) return;
    setError('');
    setOk('');
    setOcupado(true);
    try {
      const r = await pedir<{
        agregados: number;
        resultados: { usuarioId: string; ok: boolean; motivo: string | null }[];
      }>('POST', `${rutaSocio}/conductores/lote`, { usuarioIds: listos.map((c) => c.id) });
      const dentro = new Set(r.resultados.filter((x) => x.ok).map((x) => x.usuarioId));
      const fallas = r.resultados.filter((x) => !x.ok);
      const nombre = new Map(listos.map((c) => [c.id, c.nombre]));
      setOk(
        [
          t.resultadoLote(r.agregados, fallas.length),
          ...fallas.map((x) => `${nombre.get(x.usuarioId) ?? x.usuarioId}: ${x.motivo ?? ''}`),
        ].join('\n'),
      );
      const marcar = (x: Candidato) => (dentro.has(x.id) ? { ...x, flota: socio.nombre } : x);
      setResultados((rs) => rs?.map(marcar) ?? null);
      setLineas((ls) => ls.map((l) => ({ ...l, candidatos: l.candidatos?.map(marcar) ?? null })));
      cargar();
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    } finally {
      setOcupado(false);
    }
  }

  async function quitar(m: Miembro) {
    if (!window.confirm(t.confirmarQuitar(m.nombre))) return;
    setError('');
    setOk('');
    try {
      await pedir('DELETE', `${rutaSocio}/conductores/${encodeURIComponent(m.id)}`);
      setOk(t.quitado(m.nombre));
      cargar();
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    }
  }

  const tarjeta = (c: Candidato) => (
    <li key={c.id} className="flota-candidato">
      <div>
        <strong>{c.nombre}</strong>
        <span className="pista">
          {' · '}
          {[c.placa ?? t.sinPlaca, c.celular, c.ciudad, c.aprobado ? null : t.sinAprobar]
            .filter(Boolean)
            .join(' · ')}
        </span>
      </div>
      {c.flota ? (
        <span className="insignia">{t.yaEn(c.flota)}</span>
      ) : (
        <button type="button" className="boton secundario" onClick={() => void agregar(c)}>
          {t.agregar}
        </button>
      )}
    </li>
  );

  return (
    <div className="flex-tarjeta" data-testid="flota-agregar">
      <h4>{t.titulo}</h4>
      <p className="pista">{t.ayuda(socio.nombre)}</p>
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
      {ok ? (
        <p className="texto-exito" role="status" style={{ whiteSpace: 'pre-line' }}>
          {ok}
        </p>
      ) : null}
      <AvisoBorrador
        visible={b.recuperado}
        idioma={idioma}
        empezar={() => void b.empezarDeNuevo()}
      />
      <form className="formulario" noValidate onSubmit={(e) => void buscar(e)}>
        <label className="campo">
          {t.buscar}
          <input type="search" value={q} onChange={(e) => b.cambiar('q', e.target.value)} />
        </label>
        <button type="submit" className="boton" disabled={ocupado}>
          {ocupado ? t.buscando : t.botonBuscar}
        </button>
      </form>
      {resultados ? (
        <ul className="flota-candidatos" data-testid="flota-resultados">
          {resultados.length ? resultados.map(tarjeta) : <li className="pista">{t.nadie}</li>}
        </ul>
      ) : null}
      <form className="formulario" noValidate onSubmit={(e) => void buscarLista(e)}>
        <label className="campo">
          {t.lista}
          <textarea rows={5} value={lista} onChange={(e) => b.cambiar('lista', e.target.value)} />
        </label>
        <button type="submit" className="boton secundario">
          {t.botonLista}
        </button>
      </form>
      {listos.length ? (
        <button
          type="button"
          className="boton"
          disabled={ocupado}
          onClick={() => void agregarListos()}
          data-testid="flota-agregar-listos"
        >
          {t.agregarTodos(listos.length)}
        </button>
      ) : null}
      {lineas.length ? (
        <ol className="flota-lineas">
          {lineas.map((l, n) => (
            <li key={`${n}-${l.texto}`} data-testid={`flota-linea-${n}`}>
              <p>
                <strong>{l.texto}</strong>{' '}
                <span className="pista">
                  {l.candidatos == null
                    ? t.buscando
                    : l.candidatos.length === 0
                      ? t.nadie
                      : l.candidatos.length === 1
                        ? t.uno
                        : t.varios(l.candidatos.length)}
                </span>
              </p>
              {l.candidatos?.length ? (
                <ul className="flota-candidatos">{l.candidatos.map(tarjeta)}</ul>
              ) : null}
            </li>
          ))}
        </ol>
      ) : null}
      <h4>{t.enFlota(miembros.length)}</h4>
      {miembros.length === 0 ? (
        <p className="pista">{t.vacia}</p>
      ) : (
        <div className="tabla-ancha">
          <table
            className="tabla"
            data-testid="flota-miembros"
            aria-label={t.enFlota(miembros.length)}
          >
            <thead>
              <tr>
                <th>{t.persona}</th>
                <th>{t.desde}</th>
                <th>{t.semana}</th>
                <th>{t.deuda}</th>
                <th aria-label={t.acciones} />
              </tr>
            </thead>
            <tbody>
              {miembros.map((m) => (
                <tr key={m.id}>
                  <td>
                    <strong>{m.nombre}</strong>
                  </td>
                  <td>{m.desde.slice(0, 10)}</td>
                  <td>
                    {m.cuenta ? (
                      <>
                        {t.viajes(m.cuenta.viajes)}
                        {m.cuenta.fletes ? ` · ${t.fletes(m.cuenta.fletes)}` : ''} ·{' '}
                        <span className="mi-flota-verde">
                          {formatearMonto(m.cuenta.generado, m.cuenta.moneda, i)}
                        </span>
                      </>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td>
                    {m.cuenta ? (
                      <>
                        <span className={m.cuenta.deuda > 0 ? 'mi-flota-rojo' : undefined}>
                          {formatearMonto(m.cuenta.deuda, m.cuenta.moneda, i)}
                        </span>{' '}
                        {/* Sin tope en esa moneda, solo lo que debe. */}
                        {m.cuenta.tope > 0
                          ? `/ ${formatearMonto(m.cuenta.tope, m.cuenta.moneda, i)} `
                          : null}
                        {m.cuenta.estado !== 'al_dia' ? (
                          <span className={CLASE_CUENTA[m.cuenta.estado] ?? 'insignia'}>
                            {new Map(Object.entries(t.cuentas)).get(m.cuenta.estado) ??
                              m.cuenta.estado}
                          </span>
                        ) : null}
                      </>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td>
                    <MenuTresPuntos
                      etiqueta={`${t.acciones}: ${m.nombre}`}
                      opciones={[{ texto: t.quitar, peligro: true, alTocar: () => void quitar(m) }]}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <h4>{t.historial}</h4>
      {historial.length === 0 ? (
        <p className="pista">{t.sinHistorial}</p>
      ) : (
        <ul className="flota-historial" data-testid="flota-historial">
          {historial.map((h, n) => (
            <li key={`${h.cuando}-${n}`}>
              <span className="pista">{h.cuando.slice(0, 16)}</span>{' '}
              <strong>{h.accion === 'alta' ? t.alta : t.baja}</strong> {h.conductor} ·{' '}
              {h.accion === 'baja'
                ? t.quitadoPor(h.autor)
                : h.via === 'codigo'
                  ? t.porCodigo
                  : t.porEquipo(h.autor)}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
