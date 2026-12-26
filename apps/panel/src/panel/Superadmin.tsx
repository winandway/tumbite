import { PenLine } from 'lucide-react';
import { Insignia } from './diseno/Insignia';
import { IconoServicio } from './FichaPiezas';
import { Hora } from './horario';
import { NuevoReclamo, TEXTO_RECLAMO_ABIERTO } from './NuevoReclamo';
import { AvisoFiltrosGuardados } from './AvisoFiltrosGuardados';
import { usePreferencias } from './usePreferencias';
import {
  type CuentaDelTicket,
  EtiquetaEspera,
  FranjaCuenta,
  T_TICKET_CUENTA,
  esConsulta,
  tituloTicket,
} from './ticketCuenta';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  correoEjemplo,
  ErrorApi,
  type Idioma,
  type Usuario,
  almacenNavegador,
  enIdioma,
  formatearMonto,
  nombreServicioMonitoreo,
  useBorrador,
} from '@tumbite/compartido';
import { Enlace } from '../Enlace';
import { VerDato } from './DatoProtegido';
import { AvisoBorrador } from './AvisoBorrador';
import { SelectorCiudad, zonasConPais } from './SelectorCiudad';
import { GestionFranquicia, SolicitudesFranquicia } from './GestionFranquicia';
import { pedir } from './api';
import { CorreosPerdidos } from './CorreosPerdidos';
import { EncabezadoPagina, EsqueletoTabla, Pastilla } from './armazon/Piezas';
import { guardado, guardar, tomarPrecarga } from './precarga';
import { TableroSuper } from './TableroSuper';
import { TEXTOS_CARGAR_SALDO, enlaceCargarSaldo } from './CargarSaldoGerente';
import { AlertasCaja } from './CajaGerente';
import { AyudaAqui } from './AyudaAqui';
import { SugerenciaCorreo } from './SugerenciaCorreo';
import { AvisosZonaCentral } from './AvisosZonaCentral';
import { CapacidadBases } from './MedidorBases';
import { usePermisos } from './permisosPanel';

/** Punto 28: el canario de /datos/salud dentro del panel (antes solo se veía por la API). */
function SaludPiezas() {
  const [piezas, setPiezas] = useState<Record<string, string> | null>(null);
  useEffect(() => {
    let vivo = true;
    fetch('/datos/salud', { credentials: 'include' })
      .then((r) => r.json() as Promise<{ piezas: Record<string, string> }>)
      .then((r) => {
        if (vivo) setPiezas(r.piezas);
      })
      .catch(() => {
        if (vivo) setPiezas({});
      });
    return () => {
      vivo = false;
    };
  }, []);
  if (!piezas) return null;
  return (
    <ul className="pd-salud" aria-label="salud">
      {Object.entries(piezas).map(([pieza, estado]) => (
        <li key={pieza} className={estado === 'error' ? 'pd-salud-error' : undefined}>
          <span>{pieza}</span>
          <Pastilla
            tono={
              estado === 'ok'
                ? 'exito'
                : estado === 'error'
                  ? 'problema'
                  : estado === 'atrasado'
                    ? 'espera'
                    : 'neutro'
            }
          >
            {estado}
          </Pastilla>
        </li>
      ))}
    </ul>
  );
}

type ErrorServidor = {
  id: number;
  metodo: string;
  ruta: string;
  mensaje: string;
  creadoEn: string;
};

/**
 * C-ERRORES-VISIBLES: los últimos errores no controlados del servidor (ruta y mensaje, sin datos
 * personales). Antes solo iban a la consola del momento y no se podían revisar después.
 */
/** C-APP-SIN-CIERRES: los fallos de pantalla de las apps llegan con método «APP» y «app:pantalla». */
type Origen = 'todos' | 'servidor' | 'cliente' | 'repartidor' | 'restaurante';
function origenDe(e: ErrorServidor): Exclude<Origen, 'todos'> {
  if (e.metodo !== 'APP') return 'servidor';
  const app = e.ruta.split(':')[0];
  return app === 'cliente' || app === 'repartidor' || app === 'restaurante' ? app : 'servidor';
}

function ErroresServidor({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const [errores, setErrores] = useState<ErrorServidor[] | null>(null);
  const [origen, setOrigen] = useState<Origen>('todos');
  useEffect(() => {
    let vivo = true;
    pedir<{ errores: ErrorServidor[] }>('GET', '/datos/admin/errores')
      .then((r) => {
        if (vivo) setErrores(r.errores);
      })
      .catch(() => {
        if (vivo) setErrores([]);
      });
    return () => {
      vivo = false;
    };
  }, []);
  if (!errores) return null;
  if (!errores.length) return <p className="ok">{t.sinErrores}</p>;
  const vistos = errores.filter((e) => origen === 'todos' || origenDe(e) === origen);
  return (
    <div className="tabla-ancha">
      <label>
        {t.origen}{' '}
        <select value={origen} onChange={(e) => setOrigen(e.target.value as Origen)}>
          {Object.entries(t.origenes).map(([o, nombre]) => (
            <option key={o} value={o}>
              {nombre}
            </option>
          ))}
        </select>
      </label>
      {!vistos.length ? <p className="ok">{t.sinErrores}</p> : null}
      <table className="tabla" aria-label={t.errores}>
        <thead>
          <tr>
            <th>{t.cuando}</th>
            <th>{t.ruta}</th>
            <th>{t.mensaje}</th>
          </tr>
        </thead>
        <tbody>
          {vistos.slice(0, 20).map((e) => (
            <tr key={e.id}>
              <td>
                <Hora fecha={e.creadoEn} idioma={idioma} />
              </td>
              <td>
                {e.metodo === 'APP'
                  ? `${t.origenes[origenDe(e)]} · ${e.ruta.split(':').slice(1).join(':') || '?'}`
                  : `${e.metodo} ${e.ruta}`}
              </td>
              <td>{e.mensaje}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const T = {
  es: {
    resumen: 'Resumen',
    resumenDetalle: 'Cómo va Divoox hoy: pedidos, viajes, personas y lo que espera por el equipo.',
    salud: 'Salud del sistema (canario)',
    saludAyuda:
      'Cada pieza dice ok, pendiente (apagada a propósito), atrasado o error. Si algo está en error, el equipo ya recibió el correo del canario.',
    dinero: 'Dinero de ayer',
    errores: 'Errores del servidor',
    erroresAyuda:
      'Los últimos fallos que el servidor no supo manejar (la persona vio «Algo salió mal»). Hora en UTC.',
    sinErrores: 'Sin errores registrados.',
    origen: 'Origen',
    origenes: {
      todos: 'Todos',
      servidor: 'Servidor',
      cliente: 'App cliente',
      repartidor: 'App Driver',
      restaurante: 'App Divoox Merchant',
    },
    cuando: 'Cuándo',
    ruta: 'Dónde',
    mensaje: 'Mensaje',
    cuadra: 'Cuadra',
    noCuadra: 'NO cuadra: revisar',
    sinConciliar: 'Todavía sin conciliar',
    activarWallets: 'Activar Apple Pay y Google Pay en la web',
    walletsOk: 'Dominio registrado en Stripe. Apple Pay:',
    revisores: 'Cuentas para los revisores de las tiendas',
    revisoresAyuda:
      'Crea las cuentas que falten. Las existentes conservan su contraseña. Copia las claves nuevas directamente en Acceso a la aplicación de Google Play o en Apple; no las envíes por chat. Crear las cuentas no verifica el recorrido completo.',
    crearRevisores: 'Crear las cuentas del revisor',
    revisoresListas:
      'Copia las contraseñas nuevas ahora: no se vuelven a mostrar. Las existentes se conservan.',
    revisoresExistente: 'Cuenta existente: conserva su contraseña.',
    revisoresRenovar: 'Cambiar esta contraseña',
    revisoresConfirmar:
      'La clave anterior dejará de funcionar. Actualiza también el acceso en la tienda.',
    revisoresAceptar: 'Confirmar cambio de contraseña',
    revisoresCancelar: 'Cancelar',
    revisoresOpciones: 'Más opciones de la cuenta',
    roles: {
      cliente: 'Cliente (app Divoox)',
      repartidor: 'Repartidor (Divoox Driver)',
      restaurante: 'Comercio (Divoox Merchant)',
    },
    franquicias: 'Franquicias',
    vendidas: 'Vendidas',
    activas: 'Activas',
    interesados: 'Interesados en franquicia',
    tickets: 'Tickets abiertos',
    motos: 'Motos',
    ciudad: 'Ciudad',
    estado: 'Estado',
    pedidos30: 'Pedidos (30 días)',
    ventas30: 'Ventas (30 días)',
    ganancia30: 'Ganancia (30 días)',
    restaurantes: 'Comercios',
    repartidores: 'Repartidores',
    sinFranquicia: 'Ciudades sin franquicia',
    estados: {
      prospecto: 'Prospecto',
      vendida: 'Vendida',
      activa: 'Activa',
      pausada: 'Pausada',
      cerrada: 'Cerrada',
    },
    nombreFranquicia: 'Nombre de la franquicia (ej. Miami Norte)',
    gestionar: 'Territorio y equipo',
    ocultarGestion: 'Ocultar territorio y equipo',
    porCiudad: 'Resultados por ciudad',
    cargando: 'Cargando…',
    franquiciasCol: 'Franquicias',
    areasCol: 'Áreas',
    areasLibres: 'Áreas sin franquicia',
    nueva: 'Nueva franquicia',
    zona: 'Ciudad (zona)',
    elegir: 'Elige una ciudad',
    duenoCorreo: 'Correo del franquiciado',
    notas: 'Notas privadas',
    crear: 'Crear franquicia',
    guardar: 'Guardar',
    guardado: 'Guardado',
    suPanel: 'Su panel',
    bandeja: 'Bandeja de tickets',
    todos: 'Todos',
    abiertos: 'Abiertos',
    respondidos: 'Respondidos',
    cerrados: 'Cerrados',
    vacio: 'No hay tickets aquí.',
    tipos: {
      espera_comensal: 'Espera · cliente',
      espera_restaurante: 'Espera · comercio',
      espera_repartidor: 'Espera · repartidor',
      franquicia: 'Franquicia',
      queja: 'Queja',
      soporte: 'Soporte',
    },
    estadosTicket: { abierto: 'Abierto', respondido: 'Respondido', cerrado: 'Cerrado' },
    volver: '← Bandeja',
    responder: 'Tu respuesta (le llega por correo)',
    enviar: 'Responder',
    cerrar: 'Cerrar ticket',
    reabrir: 'Reabrir',
    persona: 'Persona',
    equipo: 'Equipo',
    notaCamila: 'Nota de Camila para el equipo:',
    camilaRespondio: 'Camila respondió sola. Revisa su respuesta y, si hace falta, corrígela.',
    camilaEquipo: 'Camila lo dejó para el equipo:',
    camilaAutor: 'Camila (respuesta automática)',
    camilaCorregir: 'Corregir esta respuesta',
    motivosCamila: {
      seguridad: 'seguridad',
      dinero: 'dinero',
      cuenta: 'cuenta con problemas',
      reclamo: 'reclamo',
      pide_persona: 'pidió hablar con una persona',
      no_segura: 'no estaba segura de la respuesta',
      solo_personas: 'la persona pidió que no se usen sus datos con IA',
    } as Record<string, string>,
    enlacePublico: 'Enlace de la persona',
    otros: 'Más herramientas',
  },
  en: {
    resumen: 'Overview',
    resumenDetalle:
      'How Divoox is doing today: orders, rides, people and what’s waiting on the team.',
    salud: 'System health (canary)',
    saludAyuda:
      'Each piece says ok, pending (turned off on purpose), delayed or error. If something is in error, the team already got the canary email.',
    dinero: 'Yesterday’s money',
    errores: 'Server errors',
    erroresAyuda:
      'The latest failures the server could not handle (the person saw “Something went wrong”). Time in UTC.',
    sinErrores: 'No errors recorded.',
    origen: 'Source',
    origenes: {
      todos: 'All',
      servidor: 'Server',
      cliente: 'Customer app',
      repartidor: 'Driver app',
      restaurante: 'Divoox Merchant app',
    },
    cuando: 'When',
    ruta: 'Where',
    mensaje: 'Message',
    cuadra: 'Adds up',
    noCuadra: 'Does NOT add up: review',
    sinConciliar: 'Not reconciled yet',
    activarWallets: 'Enable Apple Pay and Google Pay on the web',
    walletsOk: 'Domain registered with Stripe. Apple Pay:',
    revisores: 'App store reviewer accounts',
    revisoresAyuda:
      'Creates missing accounts and preserves existing passwords. Copy new passwords directly into Google Play App access or Apple; do not send them through chat. Creating accounts does not verify the full review journey.',
    crearRevisores: 'Create reviewer accounts',
    revisoresListas:
      'Copy new passwords now: they are not shown again. Existing passwords are preserved.',
    revisoresExistente: 'Existing account: password unchanged.',
    revisoresRenovar: 'Change this password',
    revisoresConfirmar:
      'The previous password will stop working. Update the store access details too.',
    revisoresAceptar: 'Confirm password change',
    revisoresCancelar: 'Cancel',
    revisoresOpciones: 'More account options',
    roles: {
      cliente: 'Customer (Divoox app)',
      repartidor: 'Driver (Divoox Driver)',
      restaurante: 'Merchant (Divoox Merchant)',
    },
    franquicias: 'Franchises',
    vendidas: 'Sold',
    activas: 'Active',
    interesados: 'Franchise leads',
    tickets: 'Open tickets',
    motos: 'Motorbikes',
    ciudad: 'City',
    estado: 'Status',
    pedidos30: 'Orders (30 days)',
    ventas30: 'Sales (30 days)',
    ganancia30: 'Earnings (30 days)',
    restaurantes: 'Merchants',
    repartidores: 'Drivers',
    sinFranquicia: 'Cities without a franchise',
    estados: {
      prospecto: 'Prospect',
      vendida: 'Sold',
      activa: 'Active',
      pausada: 'Paused',
      cerrada: 'Closed',
    },
    nombreFranquicia: 'Franchise name (e.g. Miami North)',
    gestionar: 'Territory and team',
    ocultarGestion: 'Hide territory and team',
    porCiudad: 'Results by city',
    cargando: 'Loading…',
    franquiciasCol: 'Franchises',
    areasCol: 'Areas',
    areasLibres: 'Areas without a franchise',
    nueva: 'New franchise',
    zona: 'City (zone)',
    elegir: 'Choose a city',
    duenoCorreo: 'Franchisee email',
    notas: 'Private notes',
    crear: 'Create franchise',
    guardar: 'Save',
    guardado: 'Saved',
    suPanel: 'Their dashboard',
    bandeja: 'Ticket inbox',
    todos: 'All',
    abiertos: 'Open',
    respondidos: 'Answered',
    cerrados: 'Closed',
    vacio: 'No tickets here.',
    tipos: {
      espera_comensal: 'Waitlist · customer',
      espera_restaurante: 'Waitlist · merchant',
      espera_repartidor: 'Waitlist · driver',
      franquicia: 'Franchise',
      queja: 'Complaint',
      soporte: 'Support',
    },
    estadosTicket: { abierto: 'Open', respondido: 'Answered', cerrado: 'Closed' },
    volver: '← Inbox',
    responder: 'Your reply (they get it by email)',
    enviar: 'Reply',
    cerrar: 'Close ticket',
    reabrir: 'Reopen',
    persona: 'Person',
    equipo: 'Team',
    notaCamila: 'Camila’s note for the team:',
    camilaRespondio: 'Camila replied on her own. Review her answer and correct it if needed.',
    camilaEquipo: 'Camila left it for the team:',
    camilaAutor: 'Camila (automatic reply)',
    camilaCorregir: 'Correct this reply',
    motivosCamila: {
      seguridad: 'safety',
      dinero: 'money',
      cuenta: 'account problem',
      reclamo: 'complaint',
      pide_persona: 'asked for a person',
      no_segura: 'was not sure of the answer',
      solo_personas: 'the person asked us not to use their data with AI',
    } as Record<string, string>,
    enlacePublico: 'Their link',
    otros: 'More tools',
  },
};

type Metricas = {
  pedidosHoy: number;
  pedidos30: number;
  ventas30: number;
  ganancia30: number;
  /** C-MONEDA-RECORRIDO: la moneda de la ciudad; cada fila se muestra en la suya, sin sumar. */
  moneda?: string;
  restaurantes: number;
  restaurantesAbiertos: number;
  repartidores: number;
  repartidoresConectados: number;
  ticketsAbiertos: number;
};
type Franquicia = {
  id: string;
  nombre: string;
  areas: number;
  zonaId: string;
  ciudad: string;
  pais: string;
  estado: 'prospecto' | 'vendida' | 'activa' | 'pausada' | 'cerrada';
  duenoCorreo: string;
  motos: number;
  notas: string;
  ruta: string;
  metricas: Metricas;
};
type Resumen = {
  totales: {
    franquicias: number;
    vendidas: number;
    activas: number;
    interesados: number;
    ticketsAbiertos: number;
    motos: number;
  };
  franquicias: Franquicia[];
  ciudades: {
    id: string;
    ciudad: string;
    pais: string;
    activa: boolean;
    franquicias: number;
    areas: number;
    areasLibres: number;
    metricas: Metricas;
  }[];
  sinFranquicia: {
    id: string;
    ciudad: string;
    pais: string;
    activa: boolean;
    metricas: Metricas;
  }[];
};

/** Resumen del superadmin: franquicias, lo que produce cada una, motos y ciudades libres. */
export function SuperResumen({ base, idioma }: { base: string; idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const { puedeVer } = usePermisos();
  // C-RESUMEN-RAPIDO: se dibuja al instante con los últimos números de esta pestaña (o esqueletos
  // grises) y cada parte se llena cuando llega; nunca una página en blanco.
  const [r, setR] = useState<Resumen | null>(() => guardado<Resumen>('/datos/admin/resumen'));
  const [error, setError] = useState('');
  const [conciliacion, setConciliacion] = useState<{ dia: string; cuadra: boolean } | null>(() =>
    guardado<{ dia: string; cuadra: boolean }>('/datos/admin/conciliacion#ultima'),
  );
  const [wallets, setWallets] = useState('');
  const [revisores, setRevisores] = useState<
    { rol: string; correo: string; clave: string | null }[]
  >([]);
  const [errorRevisores, setErrorRevisores] = useState('');
  const [ocupadoRevisores, setOcupadoRevisores] = useState(false);
  const candadoRevisores = useRef(false);
  const [renovarRol, setRenovarRol] = useState<string | null>(null);
  useEffect(() => {
    tomarPrecarga<Resumen>('/datos/admin/resumen')
      .then((x) => {
        setR(x);
        setError('');
        guardar('/datos/admin/resumen', x);
      })
      .catch((x: unknown) => setError(x instanceof ErrorApi ? x.message : String(x)));
    tomarPrecarga<{ conciliaciones: { dia: string; cuadra: boolean }[] }>(
      '/datos/admin/conciliacion',
    )
      .then((c) => {
        const ultima = c.conciliaciones[0] ?? null;
        setConciliacion(ultima);
        guardar('/datos/admin/conciliacion#ultima', ultima);
      })
      .catch(() => setConciliacion(null));
  }, []);
  async function activarWallets() {
    try {
      const w = await pedir<{ applePay: string; googlePay: string }>(
        'POST',
        '/datos/admin/stripe/dominio',
        { dominio: window.location.hostname.replace(/^www\./, '') },
      );
      setWallets(`${t.walletsOk} ${w.applePay} · Google Pay: ${w.googlePay}`);
    } catch (x) {
      setWallets(x instanceof ErrorApi ? x.message : String(x));
    }
  }
  async function crearRevisores() {
    if (candadoRevisores.current) return;
    candadoRevisores.current = true;
    setOcupadoRevisores(true);
    setErrorRevisores('');
    try {
      const x = await pedir<{ cuentas: { rol: string; correo: string; clave: string | null }[] }>(
        'POST',
        '/datos/admin/revisores',
        {},
      );
      setRevisores((anteriores) =>
        x.cuentas.map((cuenta) => ({
          ...cuenta,
          clave: cuenta.clave ?? anteriores.find((a) => a.correo === cuenta.correo)?.clave ?? null,
        })),
      );
    } catch (e) {
      setErrorRevisores(e instanceof ErrorApi ? e.message : String(e));
    } finally {
      candadoRevisores.current = false;
      setOcupadoRevisores(false);
    }
  }
  async function renovarClave(rol: string) {
    if (candadoRevisores.current) return;
    candadoRevisores.current = true;
    setOcupadoRevisores(true);
    setErrorRevisores('');
    try {
      const x = await pedir<{ rol: string; correo: string; clave: string }>(
        'POST',
        `/datos/admin/revisores/${rol}/clave`,
        { confirmar: true },
      );
      setRevisores((anteriores) => anteriores.map((a) => (a.rol === rol ? x : a)));
      setRenovarRol(null);
    } catch (e) {
      setErrorRevisores(e instanceof ErrorApi ? e.message : String(e));
    } finally {
      candadoRevisores.current = false;
      setOcupadoRevisores(false);
    }
  }
  const dinero = (c: number, moneda = 'USD') => formatearMonto(c, moneda, idioma);
  return (
    <section className="super">
      <EncabezadoPagina titulo={t.resumen} detalle={t.resumenDetalle}>
        <AyudaAqui guia="how-divoox-works" idioma={idioma} />
      </EncabezadoPagina>
      {/* C-CAJA-GERENTE: un Gerente con dinero de Divoox en la mano y retiros esperando más de 24 h. */}
      <AlertasCaja idioma={idioma} />
      {/* C-AVISOS-ZONA-LOCALES: solo lo que la zona no pudo resolver, en una tarjeta. */}
      <AvisosZonaCentral idioma={idioma} base={base} />
      {/* C-MEDIDOR-BASES: cuánto pesa cada base contra su tope; avisa al equipo al 70 %. */}
      {puedeVer('monitoreo.ver') ? <CapacidadBases idioma={idioma} base={base} /> : null}
      {/* C-CARGAR-SALDO-GERENTE: la tarea de dinero del día, a un toque desde el Resumen. */}
      <div className="fila-botones">
        <Enlace a={enlaceCargarSaldo(base)} className="boton">
          {enIdioma(TEXTOS_CARGAR_SALDO, idioma).resumenBoton}
        </Enlace>
      </div>
      {error && !r ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
      <TableroSuper
        base={base}
        idioma={idioma}
        totales={r?.totales ?? null}
        dinero={{
          texto: !conciliacion ? t.sinConciliar : conciliacion.cuadra ? t.cuadra : t.noCuadra,
          tono: !conciliacion ? 'suave' : conciliacion.cuadra ? 'exito' : 'problema',
          extra: (
            <>
              <button type="button" className="enlace" onClick={() => void activarWallets()}>
                {t.activarWallets}
              </button>
              {wallets ? <span className="suave"> {wallets}</span> : null}
            </>
          ),
        }}
      />
      <h2>{t.revisores}</h2>
      <p className="suave">{t.revisoresAyuda}</p>
      <button
        type="button"
        className="boton"
        disabled={ocupadoRevisores}
        onClick={() => void crearRevisores()}
      >
        {t.crearRevisores}
      </button>
      {errorRevisores ? <p role="alert">{errorRevisores}</p> : null}
      {revisores.length ? (
        <div>
          <p role="status">{t.revisoresListas}</p>
          <div className="tabla-ancha">
            <table className="tabla tabla-revisores">
              <tbody>
                {revisores.map((c) => (
                  <tr key={c.correo}>
                    <td>
                      {c.rol === 'cliente'
                        ? t.roles.cliente
                        : c.rol === 'repartidor'
                          ? t.roles.repartidor
                          : t.roles.restaurante}
                    </td>
                    <td>
                      <code>{c.correo}</code>
                    </td>
                    <td>
                      {c.clave ? <code>{c.clave}</code> : <span>{t.revisoresExistente}</span>}
                    </td>
                    <td>
                      <details>
                        <summary aria-label={t.revisoresOpciones}>⋮</summary>
                        <button
                          type="button"
                          disabled={ocupadoRevisores}
                          onClick={() => setRenovarRol(c.rol)}
                        >
                          {t.revisoresRenovar}
                        </button>
                      </details>
                      {renovarRol === c.rol ? (
                        <div>
                          <p>{t.revisoresConfirmar}</p>
                          <button
                            type="button"
                            disabled={ocupadoRevisores}
                            onClick={() => void renovarClave(c.rol)}
                          >
                            {t.revisoresAceptar}
                          </button>
                          <button
                            type="button"
                            disabled={ocupadoRevisores}
                            onClick={() => setRenovarRol(null)}
                          >
                            {t.revisoresCancelar}
                          </button>
                        </div>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
      <h2>{t.salud}</h2>
      <p className="suave">{t.saludAyuda}</p>
      <SaludPiezas />
      <CorreosPerdidos idioma={idioma} />
      <h2>{t.errores}</h2>
      <p className="suave">{t.erroresAyuda}</p>
      <ErroresServidor idioma={idioma} />
      <h2>{t.franquicias}</h2>
      {r ? (
        <div className="tabla-ancha">
          <table className="tabla">
            <thead>
              <tr>
                <th>{t.ciudad}</th>
                <th>{t.estado}</th>
                <th>{t.pedidos30}</th>
                <th>{t.ventas30}</th>
                <th>{t.ganancia30}</th>
                <th>{t.restaurantes}</th>
                <th>{t.repartidores}</th>
                <th>{t.motos}</th>
                <th>{t.tickets}</th>
              </tr>
            </thead>
            <tbody>
              {r.franquicias.map((f) => (
                <tr key={f.id}>
                  <td>
                    <Enlace a={`/panel/${f.ruta}`}>{f.nombre}</Enlace>
                    {f.nombre !== f.ciudad ? <small> · {f.ciudad}</small> : null}
                  </td>
                  <td>{t.estados[f.estado]}</td>
                  <td>{f.metricas.pedidos30}</td>
                  <td>{dinero(f.metricas.ventas30, f.metricas.moneda)}</td>
                  <td>{dinero(f.metricas.ganancia30, f.metricas.moneda)}</td>
                  <td>
                    {f.metricas.restaurantesAbiertos}/{f.metricas.restaurantes}
                  </td>
                  <td>
                    {f.metricas.repartidoresConectados}/{f.metricas.repartidores}
                  </td>
                  <td>{f.motos}</td>
                  <td>{f.metricas.ticketsAbiertos}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EsqueletoTabla etiqueta={t.cargando} />
      )}
      <h2>{t.porCiudad}</h2>
      {r ? (
        <div className="tabla-ancha">
          <table className="tabla">
            <thead>
              <tr>
                <th>{t.ciudad}</th>
                <th>{t.franquiciasCol}</th>
                <th>{t.areasCol}</th>
                <th>{t.areasLibres}</th>
                <th>{t.pedidos30}</th>
                <th>{t.ventas30}</th>
                <th>{t.restaurantes}</th>
                <th>{t.repartidores}</th>
              </tr>
            </thead>
            <tbody>
              {r.ciudades.map((z) => (
                <tr key={z.id}>
                  <td>
                    {z.ciudad} <small>({z.pais})</small>
                  </td>
                  <td>{z.franquicias}</td>
                  <td>{z.areas}</td>
                  <td>{z.areasLibres}</td>
                  <td>{z.metricas.pedidos30}</td>
                  <td>{dinero(z.metricas.ventas30, z.metricas.moneda)}</td>
                  <td>{z.metricas.restaurantes}</td>
                  <td>{z.metricas.repartidores}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EsqueletoTabla etiqueta={t.cargando} />
      )}
    </section>
  );
}

type FilaTicket = {
  id: string;
  tipo: keyof (typeof T)['es']['tipos'];
  estado: keyof (typeof T)['es']['estadosTicket'];
  nombre: string;
  correo: string;
  asunto: string;
  ciudad: string;
  pais: string;
  actualizado: string;
  ultimo: string;
  /** C-TICKETS-EQUIPO */
  prioridad?: 'urgente' | 'alta' | 'normal' | 'baja';
  asignadoA?: string | null;
  asignadoNombre?: string | null;
  /** C-MONITOREO-SERVICIOS: de qué servicio es (comida, tiendas, auto, moto, envíos o general). */
  servicio?: string | null;
  pedidoId?: string | null;
  operacionId?: string | null;
  /** C-TICKET-CUENTA: si quien escribió ya tiene cuenta. */
  tieneCuenta?: boolean;
};

/** C-TICKET-ESPERA: los grupos de la bandeja (quien pide ayuda o quien se anotó en la espera). */
const GRUPOS_TICKET = ['ayuda', 'espera', 'todos'] as const;

/** Los servicios del filtro de la bandeja (los mismos de «Pedidos en curso», más «general»). */
const SERVICIOS_TICKET = [
  'todos',
  'comida',
  'tiendas',
  'auto',
  'moto',
  'envios',
  'carga',
  'general',
] as const;

const TK = {
  es: {
    servicio: 'Servicio',
    verViaje: 'Ver el viaje',
    verPedido: 'Ver el pedido',
    prioridad: 'Prioridad',
    prioridades: { urgente: 'Urgente', alta: 'Alta', normal: 'Normal', baja: 'Baja' },
    asignado: 'A cargo de',
    nadie: 'Nadie',
    mios: 'Míos',
    sinAsignar: 'Sin asignar',
    plantilla: 'Respuesta guardada',
    elegir: 'Elegir…',
    guardarPlantilla: 'Guardar este texto como respuesta',
    tituloPlantilla: 'Título de la respuesta',
    grupos: { ayuda: 'Piden ayuda', espera: 'Lista de espera', todos: 'Todo' },
    mejorar: 'Mejorar redacción',
    mejorando: 'Mejorando…',
    mejorado: 'Revisa el texto mejorado antes de mandarlo.',
    deshacer: 'Volver a mi texto',
  },
  en: {
    servicio: 'Service',
    verViaje: 'View the ride',
    verPedido: 'View the order',
    prioridad: 'Priority',
    prioridades: { urgente: 'Urgent', alta: 'High', normal: 'Normal', baja: 'Low' },
    asignado: 'Assigned to',
    nadie: 'Nobody',
    mios: 'Mine',
    sinAsignar: 'Unassigned',
    plantilla: 'Saved reply',
    elegir: 'Choose…',
    guardarPlantilla: 'Save this text as a reply',
    tituloPlantilla: 'Reply title',
    grupos: { ayuda: 'Need help', espera: 'Waitlist', todos: 'All' },
    mejorar: 'Improve writing',
    mejorando: 'Improving…',
    mejorado: 'Check the improved text before sending it.',
    deshacer: 'Back to my text',
  },
};
const PRIORIDADES = ['urgente', 'alta', 'normal', 'baja'] as const;
const nombrePrioridad = (tk: (typeof TK)['es'], p: string) =>
  new Map(Object.entries(tk.prioridades)).get(p) ?? p;

/** Bandeja de tickets: lista con filtros, o un ticket con su conversación si viene el id. */
export function SuperTickets({
  base,
  idioma,
  ticketId,
}: {
  base: string;
  idioma: Idioma;
  ticketId: string | null;
}) {
  if (ticketId) return <SuperTicket base={base} idioma={idioma} id={ticketId} />;
  return <BandejaTickets base={base} idioma={idioma} />;
}

/** La bandeja de tickets. Estado y «A cargo» se guardan por empleado (C-FILTROS-GUARDADOS). */
function BandejaTickets({ base, idioma }: { base: string; idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const filtroTipo = new URLSearchParams(window.location.search).get('tipo') ?? '';
  const tk = enIdioma(TK, idioma);
  const pref = usePreferencias('tickets', {
    estado: 'abierto',
    asignado: '',
    servicio: 'todos',
    grupo: 'ayuda',
  });
  const grupo = (GRUPOS_TICKET as readonly string[]).includes(pref.valores.grupo ?? '')
    ? (pref.valores.grupo ?? 'ayuda')
    : 'ayuda';
  const [porGrupo, setPorGrupo] = useState<{ ayuda: number; espera: number } | null>(null);
  const servicio = (SERVICIOS_TICKET as readonly string[]).includes(pref.valores.servicio ?? '')
    ? (pref.valores.servicio ?? 'todos')
    : 'todos';
  const [recarga, setRecarga] = useState(0);
  const [avisoNuevo, setAvisoNuevo] = useState('');
  // C-CONTADORES-DE-TAREA: el número del menú lleva a los tickets abiertos (?estado=abierto): ese
  // enlace manda en esta visita, sin cambiar el filtro guardado.
  const [estadoDeEnlace, setEstadoDeEnlace] = useState<string | null>(() =>
    new URLSearchParams(window.location.search).get('estado') === 'abierto' ? 'abierto' : null,
  );
  // «todos» se guarda con nombre; el servidor lo pide sin estado.
  const estado =
    estadoDeEnlace ?? (pref.valores.estado === 'todos' ? '' : (pref.valores.estado ?? 'abierto'));
  const asignado = pref.valores.asignado ?? '';
  const setEstado = (v: string) => {
    setEstadoDeEnlace(null);
    pref.cambiar('estado', v || 'todos');
  };
  const setAsignado = (v: string) => pref.cambiar('asignado', v);
  const [lista, setLista] = useState<FilaTicket[] | null>(null);
  useEffect(() => {
    const q = new URLSearchParams();
    if (estado) q.set('estado', estado);
    if (filtroTipo) q.set('tipo', filtroTipo);
    if (asignado) q.set('asignado', asignado);
    if (servicio !== 'todos') q.set('servicio', servicio);
    if (grupo !== 'todos') q.set('grupo', grupo);
    pedir<{ tickets: FilaTicket[]; abiertosPorGrupo?: { ayuda: number; espera: number } }>(
      'GET',
      `/datos/admin/tickets?${q.toString()}`,
    )
      .then((r) => {
        setLista(r.tickets);
        setPorGrupo(r.abiertosPorGrupo ?? null);
      })
      .catch(() => setLista([]));
  }, [estado, filtroTipo, asignado, servicio, grupo, recarga]);
  const tc = enIdioma(T_TICKET_CUENTA, idioma);

  return (
    <section className="super">
      <h1>
        {t.bandeja}
        <AyudaAqui guia="link-support-ticket" idioma={idioma} />
      </h1>
      <AvisoFiltrosGuardados
        visible={pref.guardados}
        idioma={idioma}
        restablecer={pref.restablecer}
      />
      <div className="super-filtros" role="tablist">
        {(
          [
            ['abierto', t.abiertos],
            ['respondido', t.respondidos],
            ['cerrado', t.cerrados],
            ['', t.todos],
          ] as const
        ).map(([v, texto]) => (
          <button
            key={v || 'todos'}
            type="button"
            role="tab"
            aria-selected={estado === v}
            className={estado === v ? 'activa' : undefined}
            onClick={() => setEstado(v)}
          >
            {texto}
          </button>
        ))}
        {(
          [
            ['mios', tk.mios],
            ['sin', tk.sinAsignar],
          ] as const
        ).map(([v, texto]) => (
          <button
            key={v}
            type="button"
            aria-pressed={asignado === v}
            className={asignado === v ? 'activa' : undefined}
            onClick={() => setAsignado(asignado === v ? '' : v)}
          >
            {texto}
          </button>
        ))}
      </div>
      <div className="super-filtros ticket-grupos" data-testid="ticket-grupos">
        {GRUPOS_TICKET.map((g) => {
          const n = g === 'ayuda' ? porGrupo?.ayuda : g === 'espera' ? porGrupo?.espera : null;
          return (
            <button
              key={g}
              type="button"
              aria-pressed={grupo === g}
              className={grupo === g ? 'activa' : undefined}
              onClick={() => pref.cambiar('grupo', g)}
            >
              {new Map(Object.entries(tk.grupos)).get(g)}
              {n ? <span className="ticket-grupo-n">{n}</span> : null}
            </button>
          );
        })}
      </div>
      <div className="super-busqueda super-pedidos-filtros">
        <label className="campo campo-en-linea">
          <span>{tk.servicio}</span>
          <select value={servicio} onChange={(e) => pref.cambiar('servicio', e.target.value)}>
            {SERVICIOS_TICKET.map((sv) => (
              <option key={sv} value={sv}>
                {nombreServicioMonitoreo(sv, idioma === 'en' ? 'en' : 'es')}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="ficha-reclamo-caja">
        {avisoNuevo ? (
          <p className="ok" role="status">
            {avisoNuevo}
          </p>
        ) : null}
        <NuevoReclamo
          idioma={idioma}
          alAbrir={() => {
            setAvisoNuevo(enIdioma(TEXTO_RECLAMO_ABIERTO, idioma).abierto);
            setRecarga((n) => n + 1);
          }}
        />
      </div>
      {lista === null ? (
        <p role="status">…</p>
      ) : lista.length === 0 ? (
        <p>{t.vacio}</p>
      ) : (
        <ul className="super-bandeja">
          {lista.map((x) => (
            <li key={x.id}>
              <Enlace a={`${base}/tickets/${x.id}`}>
                <IconoServicio servicio={x.servicio ?? 'general'} idioma={idioma} />{' '}
                <span className="insignia">{esConsulta(x) ? tc.consulta : t.tipos[x.tipo]}</span>{' '}
                {x.prioridad && x.prioridad !== 'normal' ? (
                  <Insignia tono={x.prioridad === 'urgente' ? 'problema' : 'apagado'}>
                    {nombrePrioridad(tk, x.prioridad)}
                  </Insignia>
                ) : null}{' '}
                <strong>{tituloTicket(x, idioma)}</strong> · {x.nombre}{' '}
                <span className={x.tieneCuenta ? 'ticket-con-cuenta' : 'ticket-sin-cuenta'}>
                  {x.tieneCuenta ? tc.tieneCuenta : tc.sinCuenta}
                </span>
                {x.asignadoNombre ? ` · ${tk.asignado}: ${x.asignadoNombre}` : ''}
                <small>
                  {t.estadosTicket[x.estado]} · <Hora fecha={x.actualizado} idioma={idioma} /> ·{' '}
                  {(x.ultimo ?? '').slice(0, 120)}
                </small>
              </Enlace>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

type Ticket = FilaTicket & {
  telefono: string;
  /** C-CELULAR-VERIFICADO: si el celular y el correo del ticket son los verificados de su cuenta
   *  (null: el ticket no tiene cuenta, no se pinta marca). */
  telefonoVerificado?: boolean | null;
  correoConfirmado?: boolean | null;
  idioma?: string;
  datos: Record<string, unknown>;
  enlace: string;
  /** C-TICKET-CUENTA: la cuenta que coincide (null: todavía no tiene). */
  cuenta?: CuentaDelTicket | null;
  /** C-CAMILA-TICKETS: porCamila marca la respuesta que escribió Camila. */
  mensajes: { autor: 'persona' | 'equipo'; texto: string; fecha: string; porCamila?: boolean }[];
};

/** C-CAMILA-TICKETS: qué hizo Camila con el ticket (respondió o lo dejó al equipo, y por qué). */
function marcaCamila(datos: Record<string, unknown> | undefined) {
  const c = datos?.camila as { accion?: unknown; motivo?: unknown } | undefined;
  if (c?.accion === 'respondio') return { accion: 'respondio' as const };
  if (c?.accion === 'equipo')
    return { accion: 'equipo' as const, motivo: typeof c.motivo === 'string' ? c.motivo : '' };
  return null;
}

function SuperTicket({ base, idioma, id }: { base: string; idioma: Idioma; id: string }) {
  const t = enIdioma(T, idioma);
  const tk = enIdioma(TK, idioma);
  const [equipo, setEquipo] = useState<{ id: string; nombre: string }[]>([]);
  const [plantillas, setPlantillas] = useState<
    { id: string; titulo: string; textoEs: string; textoEn: string }[]
  >([]);
  const cargarPlantillas = useCallback(() => {
    pedir<{ plantillas: { id: string; titulo: string; textoEs: string; textoEn: string }[] }>(
      'GET',
      '/datos/admin/tickets/plantillas',
    )
      .then((r) => setPlantillas(r.plantillas ?? []))
      .catch(() => setPlantillas([]));
  }, []);
  useEffect(() => {
    pedir<{ equipo: { id: string; nombre: string }[] }>('GET', '/datos/admin/equipo')
      .then((r) => setEquipo(r.equipo ?? []))
      .catch(() => setEquipo([]));
    cargarPlantillas();
  }, [cargarPlantillas]);
  const [x, setX] = useState<Ticket | null>(null);
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  const tc = enIdioma(T_TICKET_CUENTA, idioma);
  // C-MEJORAR-REDACCION: el texto de antes de mejorarlo, para volver a él.
  const [antes, setAntes] = useState<string | null>(null);
  const [mejorando, setMejorando] = useState(false);
  const b = useBorrador({
    formulario: 'respuesta-ticket',
    cuenta: id,
    inicial: { texto: '' },
    almacen: almacenNavegador,
  });
  const cargar = useCallback(() => {
    pedir<{ ticket: Ticket }>('GET', `/datos/admin/tickets/${id}`)
      .then((r) => setX(r.ticket))
      .catch((e: unknown) => setError(e instanceof ErrorApi ? e.message : String(e)));
  }, [id]);
  useEffect(cargar, [cargar]);

  async function responder(e: React.FormEvent) {
    e.preventDefault();
    if (!b.valores.texto.trim()) return;
    setEnviando(true);
    setError('');
    try {
      await pedir('POST', `/datos/admin/tickets/${id}/mensajes`, { texto: b.valores.texto });
      await b.limpiar();
      setAntes(null);
      cargar();
    } catch (er) {
      setError(er instanceof ErrorApi ? er.message : String(er));
    } finally {
      setEnviando(false);
    }
  }
  async function mejorar() {
    const texto = b.valores.texto.trim();
    if (!texto) return;
    setMejorando(true);
    setError('');
    try {
      const r = await pedir<{ texto: string }>('POST', `/datos/admin/tickets/${id}/mejorar`, {
        texto,
      });
      setAntes(b.valores.texto);
      b.cambiar('texto', r.texto);
    } catch (er) {
      setError(er instanceof ErrorApi ? er.message : String(er));
    } finally {
      setMejorando(false);
    }
  }
  async function cambiarEstado(estado: string) {
    await pedir('PATCH', `/datos/admin/tickets/${id}`, { estado });
    cargar();
  }
  async function cambiarTicket(cambio: { prioridad?: string; asignadoA?: string | null }) {
    setError('');
    try {
      await pedir('PATCH', `/datos/admin/tickets/${id}`, cambio);
      cargar();
    } catch (er) {
      setError(er instanceof ErrorApi ? er.message : String(er));
    }
  }
  async function guardarPlantilla() {
    const titulo = window.prompt(tk.tituloPlantilla);
    if (!titulo?.trim()) return;
    try {
      const texto = b.valores.texto;
      await pedir('POST', '/datos/admin/tickets/plantillas', {
        titulo,
        textoEs: texto,
        textoEn: x?.idioma === 'en' ? texto : '',
      });
      cargarPlantillas();
    } catch (er) {
      setError(er instanceof ErrorApi ? er.message : String(er));
    }
  }

  if (!x) return <p role={error ? 'alert' : 'status'}>{error || '…'}</p>;
  return (
    <section className="super ticket">
      <Enlace a={`${base}/tickets`} className="docs-volver">
        {t.volver}
      </Enlace>
      <h1>{tituloTicket(x, idioma)}</h1>
      <FranjaCuenta cuenta={x.cuenta} base={base} idioma={idioma} />
      <EtiquetaEspera tipo={x.tipo} ciudad={x.ciudad} idioma={idioma} />
      <p>
        <span className="insignia">{esConsulta(x) ? tc.consulta : t.tipos[x.tipo]}</span>{' '}
        {t.estadosTicket[x.estado]} · <strong>{x.nombre}</strong> ·{' '}
        {/* C-PERMISOS-FINOS: el contacto va enmascarado; «Ver dato» con su permiso (queda registrado). */}
        <VerDato
          tipo="ticket"
          id={x.id}
          campo="correo"
          mascara={x.correo}
          idioma={idioma}
          verificado={x.correoConfirmado}
        />
        {x.telefono ? (
          <>
            {' · '}
            <VerDato
              tipo="ticket"
              id={x.id}
              campo="telefono"
              mascara={x.telefono}
              idioma={idioma}
              verificado={x.telefonoVerificado}
            />
          </>
        ) : null}
        {x.ciudad || x.pais ? ` · ${[x.ciudad, x.pais].filter(Boolean).join(', ')}` : ''}
      </p>
      <p>
        {t.enlacePublico}: <a href={x.enlace}>{x.enlace.slice(0, 18)}…</a>
      </p>
      {x.pedidoId || x.operacionId ? (
        <p>
          <IconoServicio servicio={x.servicio ?? 'general'} idioma={idioma} />{' '}
          {x.operacionId ? (
            <Enlace a={`${base}/rides/${x.operacionId}`}>
              {tk.verViaje} #{x.operacionId.slice(0, 6).toUpperCase()}
            </Enlace>
          ) : (
            <Enlace a={`${base}/orders/${x.pedidoId ?? ''}`}>
              {tk.verPedido} #{(x.pedidoId ?? '').slice(0, 6).toUpperCase()}
            </Enlace>
          )}
        </p>
      ) : null}
      <div className="flex-inline">
        <label className="campo">
          <span>{tk.prioridad}</span>
          <select
            value={x.prioridad ?? 'normal'}
            onChange={(e) => void cambiarTicket({ prioridad: e.target.value })}
          >
            {PRIORIDADES.map((p) => (
              <option key={p} value={p}>
                {nombrePrioridad(tk, p)}
              </option>
            ))}
          </select>
        </label>
        <label className="campo">
          <span>{tk.asignado}</span>
          <select
            value={x.asignadoA ?? ''}
            onChange={(e) => void cambiarTicket({ asignadoA: e.target.value || null })}
          >
            <option value="">{tk.nadie}</option>
            {equipo.map((m) => (
              <option key={m.id} value={m.id}>
                {m.nombre}
              </option>
            ))}
          </select>
        </label>
      </div>
      {/* C-CAMILA-REGALO-CLIENTE: lo que Camila respondió sola o lo que dejó para revisar. */}
      {typeof (x.datos?.camila as { nota?: unknown } | undefined)?.nota === 'string' ? (
        <p className="aviso nota-camila" data-testid="nota-camila">
          <strong>{t.notaCamila}</strong> {String((x.datos.camila as { nota: string }).nota)}
        </p>
      ) : null}
      {(() => {
        const mc = marcaCamila(x.datos);
        if (!mc) return null;
        return (
          <p className="aviso nota-camila" data-testid="marca-camila">
            {mc.accion === 'respondio' ? (
              t.camilaRespondio
            ) : (
              <>
                <strong>{t.camilaEquipo}</strong> {t.motivosCamila[mc.motivo] ?? mc.motivo}
              </>
            )}
          </p>
        );
      })()}
      <ol className="ticket-hilo">
        {x.mensajes.map((m, i) => (
          <li
            key={`${m.fecha}-${i}`}
            className={m.autor === 'equipo' ? 'del-equipo' : 'de-persona'}
          >
            <strong>
              {m.porCamila ? t.camilaAutor : m.autor === 'equipo' ? t.equipo : t.persona}
            </strong>
            <Hora fecha={m.fecha} idioma={idioma} />
            <p>{m.texto}</p>
            {m.porCamila ? (
              <button
                type="button"
                className="enlace-boton"
                data-testid="corregir-camila"
                onClick={() => b.cambiar('texto', m.texto)}
              >
                {t.camilaCorregir}
              </button>
            ) : null}
          </li>
        ))}
      </ol>
      <form className="formulario ticket-responder" onSubmit={responder} noValidate>
        <AvisoBorrador
          visible={b.recuperado}
          idioma={idioma}
          empezar={() => void b.empezarDeNuevo()}
        />
        {plantillas.length ? (
          <label className="campo">
            <span>{tk.plantilla}</span>
            <select
              value=""
              onChange={(e) => {
                const p = plantillas.find((q) => q.id === e.target.value);
                if (p) b.cambiar('texto', x.idioma === 'en' && p.textoEn ? p.textoEn : p.textoEs);
              }}
            >
              <option value="">{tk.elegir}</option>
              {plantillas.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.titulo}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <label className="campo">
          <span>{t.responder}</span>
          <textarea
            rows={5}
            value={b.valores.texto}
            onChange={(e) => {
              b.cambiar('texto', e.target.value);
              if (!e.target.value.trim()) setAntes(null);
            }}
          />
        </label>
        <div className="ticket-mejorar">
          <button
            type="button"
            className="boton secundario"
            data-testid="mejorar-redaccion"
            disabled={mejorando || enviando || b.valores.texto.trim().length < 2}
            onClick={() => void mejorar()}
          >
            <PenLine size={16} aria-hidden="true" /> {mejorando ? tk.mejorando : tk.mejorar}
          </button>
          {antes !== null ? (
            <>
              <span className="ticket-mejorado" role="status">
                {tk.mejorado}
              </span>
              <button
                type="button"
                className="enlace-boton"
                onClick={() => {
                  b.cambiar('texto', antes);
                  setAntes(null);
                }}
              >
                {tk.deshacer}
              </button>
            </>
          ) : null}
        </div>
        {error && (
          <p className="error-general" role="alert">
            {error}
          </p>
        )}
        <div className="fila-botones">
          <button type="submit" className="boton" disabled={enviando || !b.valores.texto.trim()}>
            {t.enviar}
          </button>
          <button
            type="button"
            className="boton secundario"
            disabled={!b.valores.texto.trim()}
            onClick={() => void guardarPlantilla()}
          >
            {tk.guardarPlantilla}
          </button>
          {x.estado === 'cerrado' ? (
            <button
              type="button"
              className="boton secundario"
              onClick={() => void cambiarEstado('abierto')}
            >
              {t.reabrir}
            </button>
          ) : (
            <button
              type="button"
              className="boton secundario"
              onClick={() => void cambiarEstado('cerrado')}
            >
              {t.cerrar}
            </button>
          )}
        </div>
      </form>
    </section>
  );
}

type Zona = { id: string; nombre: string };

/** Alta y edición de franquicias. */
export function SuperFranquicias({ usuario, idioma }: { usuario: Usuario; idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const [r, setR] = useState<Resumen | null>(null);
  const [zonas, setZonas] = useState<Zona[]>([]);
  const [error, setError] = useState<{ mensaje: string; campo?: string } | null>(null);
  const [aviso, setAviso] = useState('');
  const [abierta, setAbierta] = useState<string | null>(null);
  const b = useBorrador({
    formulario: 'nueva-franquicia',
    cuenta: usuario.id,
    inicial: {
      zonaId: '',
      nombre: '',
      estado: 'prospecto',
      duenoCorreo: '',
      motos: '0',
      notas: '',
    },
    almacen: almacenNavegador,
  });
  const cargar = useCallback(() => {
    void pedir<Resumen>('GET', '/datos/admin/resumen').then(setR);
    void pedir<{ zonas: Zona[] }>('GET', '/datos/admin/zonas')
      .then((z) => setZonas(z.zonas))
      .catch(() => setZonas([]));
  }, []);
  useEffect(cargar, [cargar]);

  async function crear(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await pedir('POST', '/datos/admin/franquicias', {
        ...b.valores,
        motos: Number(b.valores.motos),
      });
      await b.limpiar();
      cargar();
    } catch (x) {
      setError(
        x instanceof ErrorApi ? { mensaje: x.message, campo: x.campo } : { mensaje: String(x) },
      );
    }
  }
  async function guardar(f: Franquicia, cambios: Partial<Franquicia>) {
    setAviso('');
    await pedir('PATCH', `/datos/admin/franquicias/${f.id}`, cambios);
    setAviso(t.guardado);
    cargar();
  }

  return (
    <section className="super">
      <h1>{t.franquicias}</h1>
      {aviso && (
        <p className="ok" role="status">
          {aviso}
        </p>
      )}
      <ul className="super-franquicias">
        {r?.franquicias.map((f) => (
          <li key={f.id} className="tarjeta-form">
            <h2>
              {f.nombre}{' '}
              <small>
                ({f.ciudad}, {f.pais})
              </small>
            </h2>
            <label className="campo">
              <span>{t.nombreFranquicia}</span>
              <input
                defaultValue={f.nombre === f.ciudad ? '' : f.nombre}
                onBlur={(e) => void guardar(f, { nombre: e.target.value })}
              />
            </label>
            <label className="campo">
              <span>{t.estado}</span>
              <select
                value={f.estado}
                onChange={(e) =>
                  void guardar(f, { estado: e.target.value as Franquicia['estado'] })
                }
              >
                {Object.entries(t.estados).map(([v, n]) => (
                  <option key={v} value={v}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
            <label className="campo">
              <span>{t.motos}</span>
              <input
                type="number"
                min={0}
                defaultValue={f.motos}
                onBlur={(e) => void guardar(f, { motos: Number(e.target.value) })}
              />
            </label>
            <label className="campo">
              <span>{t.duenoCorreo}</span>
              <input
                type="email"
                defaultValue={f.duenoCorreo}
                placeholder={correoEjemplo(idioma)}
                onBlur={(e) => void guardar(f, { duenoCorreo: e.target.value })}
              />
            </label>
            <p>
              {t.suPanel}:{' '}
              <Enlace a={`/panel/${f.ruta}`}>{`/panel/${f.ruta.slice(0, 32)}…`}</Enlace>
            </p>
            <button
              type="button"
              className="boton secundario"
              aria-expanded={abierta === f.id}
              onClick={() => setAbierta(abierta === f.id ? null : f.id)}
            >
              {abierta === f.id ? t.ocultarGestion : t.gestionar}
            </button>
            {abierta === f.id && <GestionFranquicia id={f.id} usuario={usuario} idioma={idioma} />}
          </li>
        ))}
      </ul>

      <form onSubmit={crear} className="formulario tarjeta-form" noValidate>
        <h2>{t.nueva}</h2>
        <AvisoBorrador
          visible={b.recuperado}
          idioma={idioma}
          empezar={() => void b.empezarDeNuevo()}
        />
        <div className="campo">
          <span>{t.zona}</span>
          <SelectorCiudad
            zonas={zonasConPais(zonas)}
            valor={b.valores.zonaId || null}
            alCambiar={(id) => b.cambiar('zonaId', id ?? '')}
            idioma={idioma}
            pantalla="franquicia-alta"
            recordar={false}
          />
        </div>
        <label className="campo">
          <span>{t.nombreFranquicia}</span>
          <input value={b.valores.nombre} onChange={(e) => b.cambiar('nombre', e.target.value)} />
        </label>
        <label className="campo">
          <span>{t.estado}</span>
          <select value={b.valores.estado} onChange={(e) => b.cambiar('estado', e.target.value)}>
            {Object.entries(t.estados).map(([v, n]) => (
              <option key={v} value={v}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <label className="campo">
          <span>{t.duenoCorreo}</span>
          <input
            type="email"
            value={b.valores.duenoCorreo}
            placeholder={correoEjemplo(idioma)}
            onChange={(e) => b.cambiar('duenoCorreo', e.target.value)}
          />
          <SugerenciaCorreo
            correo={b.valores.duenoCorreo}
            idioma={idioma}
            aceptar={(x) => b.cambiar('duenoCorreo', x)}
          />
        </label>
        <label className="campo">
          <span>{t.motos}</span>
          <input
            type="number"
            min={0}
            value={b.valores.motos}
            onChange={(e) => b.cambiar('motos', e.target.value)}
          />
        </label>
        <label className="campo">
          <span>{t.notas}</span>
          <textarea
            rows={3}
            value={b.valores.notas}
            onChange={(e) => b.cambiar('notas', e.target.value)}
          />
        </label>
        {error && (
          <p className="error-general" role="alert">
            {error.mensaje}
          </p>
        )}
        <button type="submit" className="boton">
          {t.crear}
        </button>
      </form>
      <SolicitudesFranquicia zonas={zonas} idioma={idioma} alCrear={cargar} />
    </section>
  );
}
