import { Fragment, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import {
  ESTADO_CANCELADA,
  ErrorApi,
  type Idioma,
  NOMBRES_COMERCIO,
  enIdioma,
  formatearMonto,
  quisoDecirCodigo,
  tramoCoincidente,
} from '@tumbite/compartido';
import { ir } from '../ruta';
import { pedir } from './api';
import { useHora } from './horario';
import { type GrupoMenu, IconoDe } from './armazon/menus';
import { PAUSA_TECLAS_MS, crearMemoria } from './memoriaBusqueda';
import { AyudaAqui } from './AyudaAqui';
import { buscarSecciones, seccionesParecidas } from './indiceSecciones';
import { ChuloGerente } from './ChuloGerente';

/**
 * C-BUSCADOR-SERIO (15 nov 2026, pedido de Richard). Todos los países. El buscador fijo arriba de
 * todo el superadmin: pedidos, viajes, clientes, repartidores, restaurantes, vehículos y tickets
 * (y las secciones del menú), agrupados, con lo que coincidió resaltado. Atajos «/» y Ctrl/Cmd+K;
 * flechas, Enter y Escape. Sugiere desde la primera letra, con una pausa de 200 ms entre teclas y
 * cancelando la petición anterior. Lo escrito no se guarda en ningún lado.
 *
 * C-BUSCADOR-INSTANTANEO (16 nov 2026): el código desde UNA letra («7», «b4»), con cuántos hay y
 * «Ver todos»; la pausa baja a 120 ms; lo ya buscado sale al instante de la memoria de la pestaña;
 * mientras llega lo nuevo se deja ver lo anterior (sin parpadeo); y si no hay nada se dice qué se
 * buscó y se sugiere («¿Quisiste decir #B4290C?»).
 *
 * C-BUSCADOR-SECCIONES (19 nov 2026, Richard escribió «kyc» y no salió nada): «Ir a…» va arriba con
 * las secciones y acciones del panel por su nombre y por sus sinónimos, en los dos idiomas, desde un
 * índice local (indiceSecciones.ts) y solo las que el permiso de la cuenta deja ver. Cada cuenta
 * trae su estado en palabras y, la de un conductor o un comercio, «Ver sus papeles». Sin resultados,
 * sugiere secciones parecidas: nunca un callejón sin salida.
 */
export const PAUSA_BUSCAR_MS = PAUSA_TECLAS_MS;

const T = {
  es: {
    buscar: 'Buscar en el superadmin',
    marcador: 'Pedido, cliente, teléfono o placa',
    atajo: 'Atajo: / o Ctrl+K',
    buscando: 'Buscando…',
    sinResultados:
      'No encontramos nada con eso. Prueba con el código del pedido, un teléfono o un correo.',
    noEncontramos: (q: string) => `No encontramos «${q}».`,
    pista:
      'Busca por el código (desde la primera letra), el nombre, el teléfono, el correo, la placa o el monto.',
    quisoDecir: '¿Quisiste decir',
    verTodos: (n: string) => `Ver los ${n} en Pedidos en curso`,
    enLista: 'Buscar en Pedidos en curso, con los cerrados',
    avisoMonto: 'Los montos se buscan solo en los últimos 30 días.',
    irDirecto: 'Enter abre la ficha',
    quizas: 'Quizás buscabas:',
    verPapeles: 'Ver sus papeles',
    grupos: {
      secciones: 'Ir a…',
      pedidos: 'Pedidos',
      viajes: 'Viajes',
      clientes: 'Clientes',
      repartidores: 'Repartidores y conductores',
      restaurantes: 'Comercios',
      vehiculos: 'Vehículos',
      tickets: 'Tickets',
      empresas: 'Empresas de Flex',
    } as Record<string, string>,
    estados: {
      pago_pendiente: 'Esperando pago',
      pagado: 'Pagado',
      aceptado: 'En cocina',
      listo: 'Listo para recoger',
      en_camino: 'En camino',
      entregado: 'Entregado',
      cancelado: 'Cancelado',
      buscando: 'Buscando conductor',
      asignado: 'Conductor asignado',
      conductor_llego: 'Conductor llegó',
      en_curso: 'En curso',
      terminado: 'Terminado',
      terminada: 'Terminado',
      cancelada: 'Cancelado',
      no_show: 'No se presentó',
      sin_conductor: 'Sin conductor',
      pendiente: 'En revisión',
      aprobado: 'Aprobado',
      pausado: 'Pausado',
      rechazado: 'No aprobado',
      abierto: 'Abierto',
      respondido: 'Respondido',
      cerrado: 'Cerrado',
      registrado: 'Registrado',
      en_revision: 'En revisión',
      suspendido: 'Suspendido',
      vencido: 'Vencido',
      retirado: 'Retirado',
      eliminada: 'Cuenta eliminada',
      sin_verificar: 'Sin verificar',
      papeles_pendientes: 'Papeles pendientes',
      sin_confirmar: 'Correo sin confirmar',
      registro_sin_terminar: 'Registro sin terminar',
      activa: 'Activa',
      pausada: 'Pausada',
    } as Record<string, string>,
    clases: {
      moto: 'Moto',
      carro: 'Carro',
      envios: 'Envío',
      scooter: 'Scooter',
      bicicleta: 'Bicicleta',
      a_pie: 'A pie',
      espera_comensal: 'Espera · cliente',
      espera_restaurante: 'Espera · comercio',
      espera_repartidor: 'Espera · repartidor',
      franquicia: 'Franquicia',
      queja: 'Queja',
      soporte: 'Soporte',
      registro: 'Dueño de comercio',
      empresa: 'Empresa',
    } as Record<string, string>,
  },
  en: {
    buscar: 'Search the admin',
    marcador: 'Order, customer, phone, or plate',
    atajo: 'Shortcut: / or Ctrl+K',
    buscando: 'Searching…',
    sinResultados: 'Nothing matches that. Try the order code, a phone number, or an email.',
    noEncontramos: (q: string) => `We couldn't find "${q}".`,
    pista: 'Search by code (from the first character), name, phone, email, plate, or amount.',
    quisoDecir: 'Did you mean',
    verTodos: (n: string) => `See all ${n} in Live orders`,
    enLista: 'Search Live orders, including closed ones',
    avisoMonto: 'Amounts are searched in the last 30 days only.',
    irDirecto: 'Press Enter to open it',
    quizas: 'Maybe you were looking for:',
    verPapeles: 'See their documents',
    grupos: {
      secciones: 'Go to…',
      pedidos: 'Orders',
      viajes: 'Rides',
      clientes: 'Customers',
      repartidores: 'Drivers',
      restaurantes: 'Merchants',
      vehiculos: 'Vehicles',
      tickets: 'Tickets',
      empresas: 'Flex businesses',
    } as Record<string, string>,
    estados: {
      pago_pendiente: 'Awaiting payment',
      pagado: 'Paid',
      aceptado: 'Being prepared',
      listo: 'Ready for pickup',
      en_camino: 'On the way',
      entregado: 'Delivered',
      cancelado: 'Canceled',
      buscando: 'Finding a driver',
      asignado: 'Driver assigned',
      conductor_llego: 'Driver arrived',
      en_curso: 'In progress',
      terminado: 'Completed',
      terminada: 'Completed',
      cancelada: 'Canceled',
      no_show: 'No-show',
      sin_conductor: 'No driver found',
      pendiente: 'Under review',
      aprobado: 'Approved',
      pausado: 'Paused',
      rechazado: 'Declined',
      abierto: 'Open',
      respondido: 'Answered',
      cerrado: 'Closed',
      registrado: 'Registered',
      en_revision: 'Under review',
      suspendido: 'Suspended',
      vencido: 'Expired',
      retirado: 'Retired',
      eliminada: 'Deleted account',
      sin_verificar: 'Not verified',
      papeles_pendientes: 'Documents pending',
      sin_confirmar: 'Email not confirmed',
      registro_sin_terminar: 'Sign-up not finished',
      activa: 'Active',
      pausada: 'Paused',
    } as Record<string, string>,
    clases: {
      moto: 'Moto',
      carro: 'Car',
      envios: 'Delivery',
      scooter: 'Scooter',
      bicicleta: 'Bicycle',
      a_pie: 'On foot',
      espera_comensal: 'Waitlist · customer',
      espera_restaurante: 'Waitlist · merchant',
      espera_repartidor: 'Waitlist · driver',
      franquicia: 'Franchise',
      queja: 'Complaint',
      soporte: 'Support',
      registro: 'Store owner',
      empresa: 'Business',
    } as Record<string, string>,
  },
};

/** El nombre de una clase (tipo de comercio, servicio, vehículo o ticket) en el idioma de la pantalla. */
function nombreClase(clase: string, idioma: Idioma, clases: Record<string, string>): string {
  const comercio = new Map(Object.entries(NOMBRES_COMERCIO)).get(clase);
  if (comercio) return idioma === 'en' ? comercio.en : comercio.es;
  return new Map(Object.entries(clases)).get(clase) ?? clase;
}

const EXITO = new Set(['entregado', 'terminado', 'terminada', 'aprobado', 'respondido', 'activa']);
const PROBLEMA = new Set([
  'cancelado',
  'cancelada',
  'rechazado',
  'suspendido',
  'vencido',
  'no_show',
  'sin_conductor',
  'eliminada',
]);
const NEUTRO = new Set([
  'pago_pendiente',
  'pendiente',
  'registrado',
  'en_revision',
  'cerrado',
  'pausado',
  'retirado',
  'sin_verificar',
  'papeles_pendientes',
  'sin_confirmar',
  'registro_sin_terminar',
  'pausada',
  'cerrada',
]);
/** Verde lo que salió bien, rojo los problemas, gris lo que espera o ya no cuenta. */
export function tonoEstado(
  estado: string | null | undefined,
): 'exito' | 'problema' | 'neutro' | 'vivo' {
  if (!estado) return 'neutro';
  if (EXITO.has(estado)) return 'exito';
  if (PROBLEMA.has(estado)) return 'problema';
  if (NEUTRO.has(estado)) return 'neutro';
  return 'vivo';
}

/** El nombre de un estado (pedido, viaje, comercio, ticket) en el idioma de la pantalla. */
export function nombreEstado(estado: string, idioma: Idioma): string {
  return new Map(Object.entries(enIdioma(T, idioma).estados)).get(estado) ?? estado;
}

/** El texto con la parte que coincidió en negrita (sin mirar acentos ni mayúsculas). */
export function Resaltado({ texto, buscado }: { texto: string; buscado: string }) {
  const tramo = buscado ? tramoCoincidente(texto, buscado) : null;
  if (!tramo) return <>{texto}</>;
  const [a, b] = tramo;
  return (
    <>
      {texto.slice(0, a)}
      <mark>{texto.slice(a, b)}</mark>
      {texto.slice(b)}
    </>
  );
}

type Resultado = {
  id: string;
  titulo: string;
  detalle: string;
  estado: string | null;
  ciudad: string | null;
  enlace: string;
  coincide: string;
  clase?: string | null;
  fecha?: string | null;
  monto?: number | null;
  moneda?: string | null;
  /** C-GERENTE-ZONA: la persona tiene un cargo activo de Gerente de Zona (chulito azul). */
  esGerente?: boolean;
  /** C-BUSCADOR-SECCIONES: el acceso directo debajo del resultado («Ver sus papeles»). */
  atajo?: { clave: 'papeles'; enlace: string };
};
type Respuesta = {
  q: string;
  /** C-BUSCADOR-INSTANTANEO: pedidos y viajes por código dicen cuántos hay en total. */
  grupos: { tipo: string; resultados: Resultado[]; total?: number; totalMas?: boolean }[];
  salto: string | null;
  avisoMonto: boolean;
};
type Opcion = {
  clave: string;
  grupo: string;
  a: string;
  resultado?: Resultado;
  icono?: string;
  texto?: string;
  /** «Ver todos» al pie de un grupo con más de los que se muestran. */
  verTodos?: string;
  /** La palabra que encontró la sección cuando no es su nombre («kyc»). */
  porque?: string | null;
  /** Dónde vive la sección en el menú («Operación»). */
  donde?: string;
  /** «Ver sus papeles» debajo de una cuenta. */
  papeles?: boolean;
};

/** Lo ya buscado, en la memoria de esta pestaña (C-BUSCADOR-INSTANTANEO). */
const MEMORIA = crearMemoria<Respuesta>();

const escribiendoEn = (e: EventTarget | null) => {
  const x = e as HTMLElement | null;
  if (!x) return false;
  return x.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(x.tagName);
};

export function BuscadorSuper({
  base,
  idioma,
  grupos = [],
}: {
  /** La dirección secreta del superadmin (/panel/control-…). */
  base: string;
  idioma: Idioma;
  /** Las secciones del menú, para el grupo «Ir a». */
  grupos?: GrupoMenu[];
}) {
  const t = enIdioma(T, idioma);
  // C-HORARIO-EMPLEADO: las fechas con la zona y el reloj del empleado.
  const h = useHora(idioma);
  const id = useId();
  const casilla = useRef<HTMLInputElement>(null);
  const caja = useRef<HTMLDivElement>(null);
  const [texto, setTexto] = useState('');
  const [abierto, setAbierto] = useState(false);
  const [respuesta, setRespuesta] = useState<Respuesta | null>(null);
  const [buscando, setBuscando] = useState(false);
  const [error, setError] = useState('');
  const [marcado, setMarcado] = useState(0);
  const corte = useRef<AbortController | null>(null);

  // Atajos: «/» (fuera de una casilla) y Ctrl/Cmd+K, desde cualquier pantalla del superadmin.
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if ((k === 'k' && (e.ctrlKey || e.metaKey)) || (e.key === '/' && !escribiendoEn(e.target))) {
        e.preventDefault();
        casilla.current?.focus();
        casilla.current?.select();
        setAbierto(true);
      }
    };
    document.addEventListener('keydown', tecla);
    return () => document.removeEventListener('keydown', tecla);
  }, []);

  // Cerrar al tocar fuera.
  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: MouseEvent) => {
      if (!caja.current?.contains(e.target as Node)) setAbierto(false);
    };
    document.addEventListener('mousedown', fuera);
    return () => document.removeEventListener('mousedown', fuera);
  }, [abierto]);

  // Buscar con una pausa entre teclas; la petición anterior se cancela. Lo ya buscado sale al
  // instante de la memoria; si ya no está vigente, se muestra igual y se pide de nuevo por detrás.
  const q = texto.trim();
  useEffect(() => {
    corte.current?.abort();
    if (!q) {
      corte.current = null;
      return;
    }
    // Lo guardado se dibuja directo (ver `enMemoria`); si está vigente, no se pide nada.
    const guardada = MEMORIA.leer(q);
    if (guardada?.vigente) {
      corte.current = null;
      return;
    }
    const control = new AbortController();
    corte.current = control;
    const reloj = setTimeout(
      () => {
        setBuscando(true);
        pedir<Respuesta>('GET', `/datos/admin/buscar?q=${encodeURIComponent(q)}`, undefined, {
          senal: control.signal,
        })
          .then((r) => {
            if (control.signal.aborted) return;
            MEMORIA.guardar(q, r);
            setRespuesta(r);
            setError('');
          })
          .catch((e: unknown) => {
            if (control.signal.aborted || (e instanceof ErrorApi && e.estado === ESTADO_CANCELADA))
              return;
            setError(e instanceof ErrorApi ? e.message : String(e));
          })
          .finally(() => {
            if (!control.signal.aborted) setBuscando(false);
          });
      },
      guardada ? 0 : PAUSA_BUSCAR_MS,
    );
    return () => {
      clearTimeout(reloj);
      control.abort();
    };
  }, [q]);

  // C-BUSCADOR-SECCIONES: el índice local (sin pedir nada al servidor), con los permisos del menú.
  const secciones = useMemo(
    () => buscarSecciones(grupos, q, idioma, base),
    [grupos, q, idioma, base],
  );

  const enMemoria = q ? (MEMORIA.leer(q)?.valor ?? null) : null;
  const vigente = respuesta && respuesta.q === q ? respuesta : enMemoria;
  // Mientras llega lo nuevo se deja ver lo anterior, atenuado (sin parpadear a «Buscando…»).
  const mostrada = vigente ?? (q && respuesta ? respuesta : null);
  const anterior = !vigente && mostrada !== null;
  const cifra = useCallback(
    (g: { total?: number; totalMas?: boolean }) =>
      `${(g.total ?? 0).toLocaleString(idioma === 'en' ? 'en-US' : 'es-US')}${g.totalMas ? '+' : ''}`,
    [idioma],
  );
  const opciones: Opcion[] = useMemo(
    () => [
      ...secciones.map((s) => ({
        clave: `secciones-${s.clave}`,
        grupo: 'secciones',
        a: s.a,
        icono: s.icono,
        texto: s.texto,
        porque: s.porque,
        donde: s.grupo,
      })),
      ...(mostrada?.grupos ?? []).flatMap((g) => [
        ...g.resultados.flatMap((r): Opcion[] => [
          {
            clave: `${g.tipo}-${r.id}`,
            grupo: g.tipo,
            a: `${base}${r.enlace}`,
            resultado: r,
          },
          // C-BUSCADOR-SECCIONES: «Ver sus papeles», una opción más del teclado, debajo de la cuenta.
          ...(r.atajo
            ? [
                {
                  clave: `${g.tipo}-${r.id}-papeles`,
                  grupo: g.tipo,
                  a: `${base}${r.atajo.enlace}`,
                  verTodos: t.verPapeles,
                  papeles: true,
                },
              ]
            : []),
        ]),
        // C-BUSCADOR-INSTANTANEO: «Ver todos» si hay más de los que caben aquí.
        ...(g.total !== undefined && (g.totalMas || g.total > g.resultados.length)
          ? [
              {
                clave: `${g.tipo}-ver-todos`,
                grupo: g.tipo,
                a: `${base}/orders?q=${encodeURIComponent(mostrada?.q ?? q)}`,
                verTodos: t.verTodos(cifra(g)),
              },
            ]
          : []),
      ]),
    ],
    [secciones, mostrada, base, q, t, cifra],
  );
  const totalDe = new Map((mostrada?.grupos ?? []).map((g) => [g.tipo, g]));
  const sugerencia = quisoDecirCodigo(q);
  const parecidas = useMemo(
    () => (opciones.length === 0 ? seccionesParecidas(grupos, q, idioma, base) : []),
    [opciones.length, grupos, q, idioma, base],
  );

  const elegir = useCallback((a: string) => {
    corte.current?.abort();
    setTexto('');
    setRespuesta(null);
    setAbierto(false);
    casilla.current?.blur();
    ir(a);
  }, []);

  const desplegado = abierto && q !== '';
  const idOpcion = (n: number) => `${id}-op-${n}`;
  return (
    <div className="pd-buscador bs" ref={caja} role="search">
      <Search size={18} aria-hidden="true" className="pd-buscador-lupa" />
      <input
        ref={casilla}
        type="search"
        role="combobox"
        aria-label={t.buscar}
        aria-expanded={desplegado}
        aria-controls={desplegado ? id : undefined}
        aria-autocomplete="list"
        aria-activedescendant={desplegado && opciones.length > 0 ? idOpcion(marcado) : undefined}
        aria-keyshortcuts="/ Control+K Meta+K"
        placeholder={t.marcador}
        title={t.atajo}
        value={texto}
        autoComplete="off"
        spellCheck={false}
        maxLength={80}
        onChange={(e) => {
          setTexto(e.target.value);
          setMarcado(0);
          setAbierto(true);
        }}
        onFocus={() => setAbierto(true)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' && opciones.length > 0) {
            e.preventDefault();
            setAbierto(true);
            setMarcado((m) => (m + 1) % opciones.length);
          } else if (e.key === 'ArrowUp' && opciones.length > 0) {
            e.preventDefault();
            setMarcado((m) => (m - 1 + opciones.length) % opciones.length);
          } else if (e.key === 'Enter') {
            e.preventDefault();
            // Lo anterior que se deja ver mientras llega lo nuevo no se abre con Enter.
            if (anterior) return;
            if (vigente?.salto) elegir(`${base}${vigente.salto}`);
            else {
              const o = opciones.at(marcado) ?? opciones[0];
              if (o) elegir(o.a);
            }
          } else if (e.key === 'Escape') {
            setAbierto(false);
            casilla.current?.blur();
          }
        }}
      />
      <kbd className="bs-atajo" aria-hidden="true">
        /
      </kbd>
      <AyudaAqui guia="search-orders-rides-people" idioma={idioma} />
      {desplegado ? (
        <div
          className={`pd-flotante pd-buscador-caja bs-caja${anterior ? ' bs-cargando' : ''}`}
          aria-busy={buscando}
        >
          {error ? (
            <p className="pd-flotante-vacio error-general" role="alert">
              {error}
            </p>
          ) : null}
          {vigente?.avisoMonto ? <p className="bs-aviso">{t.avisoMonto}</p> : null}
          {vigente?.salto ? <p className="bs-aviso">{t.irDirecto}</p> : null}
          {opciones.length === 0 && !error ? (
            buscando || !vigente ? (
              <p className="pd-flotante-vacio" role="status">
                {t.buscando}
              </p>
            ) : (
              <div className="pd-flotante-vacio bs-vacio" role="status">
                <p>
                  <strong>{t.noEncontramos(q)}</strong>
                </p>
                {sugerencia ? (
                  <p>
                    {t.quisoDecir}{' '}
                    <button
                      type="button"
                      className="bs-sugerencia"
                      onClick={() => setTexto(sugerencia)}
                    >
                      {sugerencia}
                    </button>
                    ?
                  </p>
                ) : null}
                {parecidas.length ? (
                  <>
                    <p>{t.quizas}</p>
                    <ul className="bs-parecidas">
                      {parecidas.map((s) => (
                        <li key={s.clave}>
                          <button
                            type="button"
                            className="bs-sugerencia"
                            onClick={() => elegir(s.a)}
                          >
                            <IconoDe clave={s.icono} tamano={16} />
                            <span>{s.texto}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </>
                ) : null}
                <p>{t.pista}</p>
                <p>
                  <button
                    type="button"
                    className="bs-sugerencia"
                    onClick={() => elegir(`${base}/orders?q=${encodeURIComponent(q)}`)}
                  >
                    {t.enLista}
                  </button>
                </p>
              </div>
            )
          ) : null}
          {opciones.length > 0 ? (
            <ul role="listbox" id={id} aria-label={t.buscar}>
              {opciones.map((o, i) => {
                const titulo = i === 0 || opciones[i - 1]?.grupo !== o.grupo;
                const yo = i;
                const r = o.resultado;
                return (
                  <Fragment key={o.clave}>
                    {titulo ? (
                      <li role="presentation" className="bs-grupo">
                        {t.grupos[o.grupo] ?? o.grupo}
                        {totalDe.get(o.grupo)?.total !== undefined ? (
                          <span className="bs-total"> · {cifra(totalDe.get(o.grupo) ?? {})}</span>
                        ) : null}
                      </li>
                    ) : null}
                    <li
                      id={idOpcion(yo)}
                      role="option"
                      aria-selected={yo === marcado}
                      className={`bs-opcion${r ? '' : ' bs-seccion'}${o.verTodos ? ' bs-ver-todos' : ''}${o.papeles ? ' bs-papeles' : ''}${yo === marcado ? ' pd-opcion-activa' : ''}`}
                      onMouseEnter={() => setMarcado(yo)}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => elegir(o.a)}
                    >
                      {o.verTodos ? (
                        <span>{o.verTodos} →</span>
                      ) : r ? (
                        <>
                          <span className="bs-principal">
                            <strong>
                              <Resaltado texto={r.titulo} buscado={r.coincide} />
                            </strong>{' '}
                            <ChuloGerente si={r.esGerente} idioma={idioma} />
                            <small>
                              {r.clase ? nombreClase(r.clase, idioma, t.clases) : null}
                              {r.clase && r.detalle ? ' · ' : null}
                              {r.detalle ? (
                                <Resaltado texto={r.detalle} buscado={r.coincide} />
                              ) : null}
                            </small>
                          </span>
                          <span className="bs-donde">
                            {r.estado ? (
                              <span className={`bs-estado bs-${tonoEstado(r.estado)}`}>
                                {t.estados[r.estado] ?? r.estado}
                              </span>
                            ) : null}
                            <small>
                              {[
                                r.ciudad,
                                r.monto != null
                                  ? formatearMonto(r.monto, r.moneda ?? 'USD', idioma)
                                  : null,
                                r.fecha ? h.fecha(r.fecha) : null,
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </small>
                          </span>
                        </>
                      ) : (
                        <>
                          <IconoDe clave={o.icono ?? ''} tamano={18} />
                          <span className="bs-principal">
                            <span>
                              <Resaltado texto={o.texto ?? ''} buscado={q} />
                            </span>
                            {o.porque || o.donde ? (
                              <small>
                                {o.porque ? <Resaltado texto={o.porque} buscado={q} /> : null}
                                {o.porque && o.donde ? ' · ' : null}
                                {o.donde}
                              </small>
                            ) : null}
                          </span>
                        </>
                      )}
                    </li>
                  </Fragment>
                );
              })}
            </ul>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
