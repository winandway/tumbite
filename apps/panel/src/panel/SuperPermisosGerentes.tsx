import { useCallback, useEffect, useState } from 'react';
import {
  type AlcancePermiso,
  type Idioma,
  type PapelGerencia,
  type PermisoGerente,
  enIdioma,
} from '@tumbite/compartido';
import { pedir } from './api';
import { AyudaAqui } from './AyudaAqui';
import { EncabezadoPagina, EsqueletoTabla, EstadoVacio, Tarjeta } from './armazon/Piezas';
import './permisosGerentes.css';

/**
 * C-PALANCAS-GERENTE (12 dic 2026, Richard por Gerencia: «que nazca cerrado y que con el toggle yo
 * pueda poner qué ve y qué no ve cualquier gerente») — todos los países. «Permisos de gerentes»: cada
 * persona con panel de gerencia (Gerente de Zona y gerente de operaciones), agrupada por ciudad, con
 * un interruptor por permiso. Se guarda al tocarlo y queda en la bitácora. Arriba, encender o apagar
 * un permiso para toda una ciudad o todo un papel de una vez (pide confirmación). La palanca de
 * verificar conductores (C-PALANCA-KYC) vive aquí también, con sus mismos valores.
 * Panel interno: nunca va a Docs públicos.
 */
type Persona = {
  tipo: PapelGerencia;
  id: string;
  agenteId: string;
  nombre: string;
  esGerenteDeZona: boolean;
  gerente: string | null;
  estado: string;
  otrasCiudades: string[];
  permisos: Record<string, boolean>;
  alcances: Record<string, AlcancePermiso>;
  /** C-DELEGAR-GERENTE: lo que Divoox no le deja pasar a su equipo (solo del Gerente). */
  sinDelegar?: string[];
};
type Ciudad = { zonaId: string; ciudad: string; pais: string; personas: Persona[] };
type Datos = { permisos: PermisoGerente[]; ciudades: Ciudad[] };

const T = {
  es: {
    titulo: 'Permisos de gerentes',
    detalle:
      'Qué ve y qué hace cada gerente en su panel. Revisa el acceso individual a fichas, retiros, correcciones y originales. Cada cambio queda guardado con tu nombre y la fecha.',
    cargando: 'Cargando a los gerentes',
    vacio: 'Todavía no hay gerentes con panel.',
    fallo: 'No se pudo guardar. Inténtalo otra vez.',
    falloCarga: 'No se pudo cargar la lista. Recarga la página.',
    gerente: 'Gerente de Zona',
    vendedor: 'Vende saldo',
    operaciones: 'Gerente de operaciones',
    equipoDe: (n: string) => `Equipo de ${n}`,
    tambien: (c: string) => `También dirige ${c}`,
    pausado: 'En pausa',
    suspendido: 'Suspendido',
    encendido: 'Encendido',
    apagado: 'Apagado',
    para: (permiso: string, nombre: string) => `${permiso}: ${nombre}`,
    requiere: (otro: string) => `Solo sirve con «${otro}» encendido.`,
    alcance: 'Qué ciudades ve',
    alcanceDe: (n: string) => `Qué ciudades ve ${n}`,
    zonas: 'Solo sus ciudades',
    pais: 'Todo su país',
    listo: (permiso: string, nombre: string, si: boolean) =>
      si
        ? `«${permiso}» quedó encendido para ${nombre}.`
        : `«${permiso}» quedó apagado para ${nombre}.`,
    listoAlcance: (nombre: string, pais: boolean) =>
      pais ? `${nombre} ahora ve todo su país.` : `${nombre} ahora ve solo sus ciudades.`,
    delegar: 'Puede pasarla a su equipo',
    delegarDe: (permiso: string, n: string) => `${n} puede pasar «${permiso}» a su equipo`,
    delegarPista: 'Si la bloqueas, lo que ya dio sigue igual: apágalo abajo si hace falta.',
    listoDelegar: (permiso: string, nombre: string, si: boolean) =>
      si
        ? `${nombre} ya puede pasar «${permiso}» a su equipo.`
        : `${nombre} ya no puede pasar «${permiso}» a su equipo.`,
    varios: 'Encender o apagar para varios',
    variosPista:
      'Para no ir persona por persona: elige el permiso y a quiénes. Solo cambia a quien no lo tenga ya así.',
    permiso: 'Permiso',
    quienes: 'A quiénes',
    elegir: 'Elige a quiénes',
    todosGerentes: 'Todos los Gerentes de Zona',
    todosOperaciones: 'Todos los gerentes de operaciones',
    ciudadDe: (c: string) => `Todos los de ${c}`,
    encender: 'Encender',
    apagar: 'Apagar',
    confirmar: (permiso: string, quienes: string, si: boolean) =>
      `Vas a ${si ? 'encender' : 'apagar'} «${permiso}» para: ${quienes}.`,
    si: (si: boolean): string => (si ? 'Sí, encender' : 'Sí, apagar'),
    cancelar: 'Cancelar',
    hecho: (n: number) =>
      n === 0
        ? 'Nadie cambió: ya lo tenían así.'
        : n === 1
          ? 'Listo: cambió una persona.'
          : `Listo: cambiaron ${n} personas.`,
  },
  en: {
    titulo: 'Manager permissions',
    detalle:
      'What each manager sees and does in their panel. Review individual access to driver records, withdrawals, corrections and original photos. Each change is saved with your name and the date.',
    cargando: 'Loading managers',
    vacio: 'There are no managers with a panel yet.',
    fallo: 'It couldn’t be saved. Try again.',
    falloCarga: 'The list couldn’t be loaded. Reload the page.',
    gerente: 'Zone Manager',
    vendedor: 'Sells balance',
    operaciones: 'Operations Manager',
    equipoDe: (n: string) => `Team of ${n}`,
    tambien: (c: string) => `Also runs ${c}`,
    pausado: 'Paused',
    suspendido: 'Suspended',
    encendido: 'On',
    apagado: 'Off',
    para: (permiso: string, nombre: string) => `${permiso}: ${nombre}`,
    requiere: (otro: string) => `Only works with “${otro}” turned on.`,
    alcance: 'Which cities they see',
    alcanceDe: (n: string) => `Which cities ${n} sees`,
    zonas: 'Only their cities',
    pais: 'Their whole country',
    listo: (permiso: string, nombre: string, si: boolean) =>
      si ? `“${permiso}” is now on for ${nombre}.` : `“${permiso}” is now off for ${nombre}.`,
    listoAlcance: (nombre: string, pais: boolean) =>
      pais ? `${nombre} now sees their whole country.` : `${nombre} now sees only their cities.`,
    delegar: 'Can pass it to their team',
    delegarDe: (permiso: string, n: string) => `${n} can pass “${permiso}” to their team`,
    delegarPista:
      'If you block it, what they already gave stays as is: turn it off below if needed.',
    listoDelegar: (permiso: string, nombre: string, si: boolean) =>
      si
        ? `${nombre} can now pass “${permiso}” to their team.`
        : `${nombre} can no longer pass “${permiso}” to their team.`,
    varios: 'Turn on or off for several',
    variosPista:
      'So you don’t go person by person: choose the permission and who gets it. It only changes people who don’t already have it that way.',
    permiso: 'Permission',
    quienes: 'Who',
    elegir: 'Choose who',
    todosGerentes: 'All Zone Managers',
    todosOperaciones: 'All Operations Managers',
    ciudadDe: (c: string) => `Everyone in ${c}`,
    encender: 'Turn on',
    apagar: 'Turn off',
    confirmar: (permiso: string, quienes: string, si: boolean) =>
      `You are about to turn ${si ? 'on' : 'off'} “${permiso}” for: ${quienes}.`,
    si: (si: boolean): string => (si ? 'Yes, turn on' : 'Yes, turn off'),
    cancelar: 'Cancel',
    hecho: (n: number) =>
      n === 0
        ? 'Nobody changed: they already had it that way.'
        : n === 1
          ? 'Done: one person changed.'
          : `Done: ${n} people changed.`,
  },
};
type Textos = (typeof T)['es'];

/** El interruptor: se ve encendido (verde) o apagado (gris) y dice su estado en palabras. */
function Interruptor({
  etiqueta,
  activo,
  ocupado,
  t,
  alCambiar,
  prueba,
}: {
  etiqueta: string;
  activo: boolean;
  ocupado: boolean;
  t: Textos;
  alCambiar: (nuevo: boolean) => void;
  prueba: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={activo}
      aria-label={etiqueta}
      disabled={ocupado}
      className={activo ? 'pg-interruptor encendido' : 'pg-interruptor'}
      onClick={() => alCambiar(!activo)}
      data-testid={prueba}
    >
      <span className="pg-riel" aria-hidden="true">
        <span className="pg-perilla" />
      </span>
      <span className="pg-estado">{activo ? t.encendido : t.apagado}</span>
    </button>
  );
}

export function SuperPermisosGerentes({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const [datos, setDatos] = useState<Datos | null>(null);
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState('');
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string; de: string } | null>(null);
  // Para varios.
  const [permisoVarios, setPermisoVarios] = useState('');
  const [quienes, setQuienes] = useState('');
  const [porConfirmar, setPorConfirmar] = useState<boolean | null>(null);
  const [avisoVarios, setAvisoVarios] = useState<{ ok: boolean; texto: string } | null>(null);

  const cargar = useCallback(
    () =>
      pedir<Datos>('GET', '/datos/admin/permisos-gerentes')
        .then((r) => {
          setDatos(r);
          setPermisoVarios((p) => p || (r.permisos[0]?.clave ?? ''));
          setError('');
        })
        .catch(() => setError(t.falloCarga)),
    [t.falloCarga],
  );
  useEffect(() => {
    void cargar();
  }, [cargar]);

  const nombreDe = (p: PermisoGerente) => (idioma === 'en' ? p.nombre.en : p.nombre.es);
  const descripcionDe = (p: PermisoGerente) =>
    idioma === 'en' ? p.descripcion.en : p.descripcion.es;

  async function moverDelegar(x: Persona, p: PermisoGerente, puede: boolean) {
    setOcupado(`${x.tipo}:${x.id}:${p.clave}:delegar`);
    setAviso(null);
    try {
      await pedir('PUT', '/datos/admin/permisos-gerentes/bloqueo', {
        agenteId: x.id,
        permiso: p.clave,
        bloqueado: !puede,
      });
      await cargar();
      setAviso({
        ok: true,
        de: `${x.tipo}:${x.id}`,
        texto: t.listoDelegar(nombreDe(p), x.nombre, puede),
      });
    } catch (e) {
      setAviso({
        ok: false,
        de: `${x.tipo}:${x.id}`,
        texto: e instanceof Error && e.message ? e.message : t.fallo,
      });
    } finally {
      setOcupado('');
    }
  }

  async function mover(x: Persona, p: PermisoGerente, activo: boolean, alcance?: AlcancePermiso) {
    const clave = `${x.tipo}:${x.id}:${p.clave}`;
    setOcupado(clave);
    setAviso(null);
    try {
      await pedir('PUT', '/datos/admin/permisos-gerentes', {
        tipo: x.tipo,
        id: x.id,
        permiso: p.clave,
        activo,
        ...(alcance ? { alcance } : {}),
      });
      await cargar();
      setAviso({
        ok: true,
        de: `${x.tipo}:${x.id}`,
        texto: alcance
          ? t.listoAlcance(x.nombre, alcance === 'pais')
          : t.listo(nombreDe(p), x.nombre, activo),
      });
    } catch (e) {
      setAviso({
        ok: false,
        de: `${x.tipo}:${x.id}`,
        texto: e instanceof Error && e.message ? e.message : t.fallo,
      });
    } finally {
      setOcupado('');
    }
  }

  const opciones = datos
    ? [
        { valor: 'papel:gerente', texto: t.todosGerentes },
        { valor: 'papel:operaciones', texto: t.todosOperaciones },
        ...datos.ciudades.map((c) => ({
          valor: `zona:${c.zonaId}`,
          texto: t.ciudadDe(`${c.ciudad} (${c.pais})`),
        })),
      ]
    : [];
  const permisoElegido = datos?.permisos.find((p) => p.clave === permisoVarios);

  async function moverVarios(activo: boolean) {
    if (!permisoElegido || !quienes) return;
    setOcupado('varios');
    setAvisoVarios(null);
    try {
      const [clase, valor] = [
        quienes.slice(0, quienes.indexOf(':')),
        quienes.slice(quienes.indexOf(':') + 1),
      ];
      const r = await pedir<{ cambiados: number }>('PUT', '/datos/admin/permisos-gerentes/todos', {
        permiso: permisoElegido.clave,
        activo,
        ...(clase === 'papel' ? { papel: valor } : { zonaId: valor }),
      });
      await cargar();
      setAvisoVarios({ ok: true, texto: t.hecho(r.cambiados) });
    } catch (e) {
      setAvisoVarios({ ok: false, texto: e instanceof Error && e.message ? e.message : t.fallo });
    } finally {
      setOcupado('');
      setPorConfirmar(null);
    }
  }

  const papelDe = (x: Persona) =>
    x.tipo === 'operaciones' ? t.operaciones : x.esGerenteDeZona ? t.gerente : t.vendedor;

  return (
    <div className="pg" data-testid="permisos-gerentes">
      <EncabezadoPagina titulo={t.titulo} detalle={t.detalle}>
        <AyudaAqui guia="manager-permissions" idioma={idioma} />
      </EncabezadoPagina>
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : !datos ? (
        <EsqueletoTabla filas={4} etiqueta={t.cargando} />
      ) : datos.ciudades.length === 0 ? (
        <EstadoVacio titulo={t.vacio} />
      ) : (
        <>
          <Tarjeta titulo={t.varios} className="pg-varios">
            <p className="pg-pista">{t.variosPista}</p>
            <div className="pg-varios-fila">
              <label>
                {t.permiso}
                <select
                  value={permisoVarios}
                  onChange={(e) => {
                    setPermisoVarios(e.target.value);
                    setPorConfirmar(null);
                  }}
                  data-testid="varios-permiso"
                >
                  {datos.permisos.map((p) => (
                    <option key={p.clave} value={p.clave}>
                      {nombreDe(p)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {t.quienes}
                <select
                  value={quienes}
                  onChange={(e) => {
                    setQuienes(e.target.value);
                    setPorConfirmar(null);
                  }}
                  data-testid="varios-quienes"
                >
                  <option value="">{t.elegir}</option>
                  {opciones.map((o) => (
                    <option key={o.valor} value={o.valor}>
                      {o.texto}
                    </option>
                  ))}
                </select>
              </label>
              <div className="pg-varios-botones">
                <button
                  type="button"
                  className="boton"
                  disabled={!quienes || ocupado === 'varios'}
                  onClick={() => setPorConfirmar(true)}
                >
                  {t.encender}
                </button>
                <button
                  type="button"
                  className="boton secundario"
                  disabled={!quienes || ocupado === 'varios'}
                  onClick={() => setPorConfirmar(false)}
                >
                  {t.apagar}
                </button>
              </div>
            </div>
            {porConfirmar !== null && permisoElegido && quienes ? (
              <div className="pg-confirmar" role="alertdialog" aria-label={t.varios}>
                <p>
                  {t.confirmar(
                    nombreDe(permisoElegido),
                    opciones.find((o) => o.valor === quienes)?.texto ?? '',
                    porConfirmar,
                  )}
                </p>
                <div className="pg-varios-botones">
                  <button
                    type="button"
                    className="boton"
                    disabled={ocupado === 'varios'}
                    onClick={() => void moverVarios(porConfirmar)}
                    data-testid="varios-confirmar"
                  >
                    {t.si(porConfirmar)}
                  </button>
                  <button
                    type="button"
                    className="boton secundario"
                    onClick={() => setPorConfirmar(null)}
                  >
                    {t.cancelar}
                  </button>
                </div>
              </div>
            ) : null}
            {avisoVarios ? (
              <p
                className={avisoVarios.ok ? 'texto-exito' : 'error-general'}
                role={avisoVarios.ok ? 'status' : 'alert'}
              >
                {avisoVarios.texto}
              </p>
            ) : null}
          </Tarjeta>
          {datos.ciudades.map((c) => (
            <Tarjeta key={c.zonaId} titulo={`${c.ciudad} (${c.pais})`} className="pg-ciudad">
              <ul className="pg-personas">
                {c.personas.map((x) => (
                  <li key={`${x.tipo}:${x.id}`} data-testid={`persona-${x.id}`}>
                    <div className="pg-persona">
                      <strong>{x.nombre}</strong>
                      <span className="pg-papel">{papelDe(x)}</span>
                      {x.gerente ? <small>{t.equipoDe(x.gerente)}</small> : null}
                      {x.otrasCiudades.length ? (
                        <small>{t.tambien(x.otrasCiudades.join(', '))}</small>
                      ) : null}
                      {x.estado === 'pausado' ? (
                        <small className="pg-pausa">{t.pausado}</small>
                      ) : null}
                      {x.estado === 'suspendido' ? (
                        <small className="pg-pausa">{t.suspendido}</small>
                      ) : null}
                    </div>
                    <ul className="pg-palancas">
                      {datos.permisos
                        .filter((p) => p.papeles.includes(x.tipo))
                        .map((p) => {
                          const activo = x.permisos[p.clave] === true;
                          const requerido = p.requiere
                            ? datos.permisos.find((o) => o.clave === p.requiere)
                            : undefined;
                          return (
                            <li key={p.clave}>
                              <div className="pg-palanca-texto">
                                <span>{nombreDe(p)}</span>
                                <small>{descripcionDe(p)}</small>
                                {requerido && activo && !x.permisos[requerido.clave] ? (
                                  <small className="pg-pausa">
                                    {t.requiere(nombreDe(requerido))}
                                  </small>
                                ) : null}
                                {p.conAlcancePais && activo ? (
                                  <label className="pg-alcance">
                                    {t.alcance}
                                    <select
                                      aria-label={t.alcanceDe(x.nombre)}
                                      value={x.alcances[p.clave] ?? 'zonas'}
                                      disabled={ocupado !== ''}
                                      onChange={(e) =>
                                        void mover(x, p, true, e.target.value as AlcancePermiso)
                                      }
                                      data-testid={`alcance-${x.id}-${p.clave}`}
                                    >
                                      <option value="zonas">{t.zonas}</option>
                                      <option value="pais">{t.pais}</option>
                                    </select>
                                  </label>
                                ) : null}
                                {x.tipo === 'gerente' && p.delegable && activo ? (
                                  <label className="pg-delegar">
                                    <input
                                      type="checkbox"
                                      checked={!(x.sinDelegar ?? []).includes(p.clave)}
                                      disabled={ocupado !== ''}
                                      aria-label={t.delegarDe(nombreDe(p), x.nombre)}
                                      onChange={(e) => void moverDelegar(x, p, e.target.checked)}
                                      data-testid={`delegar-${x.id}-${p.clave}`}
                                    />
                                    <span>{t.delegar}</span>
                                    {(x.sinDelegar ?? []).includes(p.clave) ? (
                                      <small>{t.delegarPista}</small>
                                    ) : null}
                                  </label>
                                ) : null}
                              </div>
                              <Interruptor
                                etiqueta={t.para(nombreDe(p), x.nombre)}
                                activo={activo}
                                ocupado={ocupado !== ''}
                                t={t}
                                alCambiar={(nuevo) => void mover(x, p, nuevo)}
                                prueba={`palanca-${x.id}-${p.clave}`}
                              />
                            </li>
                          );
                        })}
                    </ul>
                    {aviso && aviso.de === `${x.tipo}:${x.id}` ? (
                      <p
                        className={aviso.ok ? 'texto-exito' : 'error-general'}
                        role={aviso.ok ? 'status' : 'alert'}
                      >
                        {aviso.texto}
                      </p>
                    ) : null}
                  </li>
                ))}
              </ul>
            </Tarjeta>
          ))}
        </>
      )}
    </div>
  );
}
