import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Banknote,
  Briefcase,
  Calculator,
  Tags,
  CircleHelp,
  ClipboardList,
  History,
  House,
  LifeBuoy,
  LogOut,
  Printer,
  ScanLine,
  ShieldCheck,
  Siren,
  Smartphone,
  Store,
  UserPlus,
  Users,
  Wallet,
  UserRound,
  Send,
} from 'lucide-react';
import { PreciosZona } from './PreciosZona';
import { BilleteraGerente } from './BilleteraGerente';
import {
  TEXTOS_BILLETERA_GERENTE,
  ErrorApi,
  type Idioma,
  MARCA,
  almacenNavegador,
  enIdioma,
  formatearMonto,
  textoLocal,
  useBorrador,
} from '@tumbite/compartido';
import { SelectorIdioma } from '../SelectorIdioma';
import { Campo, CampoClave } from '../panel/CampoClave';
import { Turnstile, reiniciarTurnstile } from '../panel/Turnstile';
import { pedir, ponerZonaAgente } from './zonaPanel';
import { SelectorZona, TodasLasZonas, ZONA_TODAS, type ZonaPanel } from './Zonas';
import { hacerInstalable } from './instalable';
import { ir } from '../ruta';
import { rutaPanelGerente } from '@tumbite/compartido';
import { conIdioma } from '../rutaIdioma';
import { TEXTOS_AGENTE } from './textos';
import { AnularVenta, CampoPin, Caja, CrearPin, textosCaja } from './Caja';
import { DarPromo, type EstadoPromo, TarjetaPromo, usePromo } from './Promo';
import { MiEquipo, TEXTOS_EQUIPO, TarjetaEnVivo, type VistaEquipo, useEquipo } from './Equipo';
import { RegistrarGerente } from './Registrar';
import { VerificacionConductor } from './Verificacion';
import { FichaZona } from './FichaZona';
import { VerificacionesZona, TEXTOS_VERIFICACIONES_ZONA } from './VerificacionesZona';
import { AvisoAlertasPanico, TEXTOS_ALERTAS_PANICO, useAlertasPanico } from './AlertasPanico';
import { MonitorCiudad } from './MonitorCiudad';
import { PanicoZona, TEXTOS_PANICO_ZONA } from './PanicoZona';
import './verificacionesZona.css';
import { RetirosPorPagar, TEXTOS_RETIROS, useRetirosPorPagar } from './Retiros';
import { MiPerfil, TarjetaPerfil } from './Perfil';
import { type AvisoPagoMovil, AvisoPagoMovilPanel } from './AvisoPagoMovil';
import { textosPerfil } from './textosPerfil';
import {
  AyudaOperador,
  CajaOperador,
  type DatosOperaciones,
  InicioOperador,
  PestanaOperaciones,
  textosOperaciones,
} from './Operaciones';
import { Deudores } from './Deudores';
import { LoNuevoDriver } from './LoNuevoDriver';
import { RegistrosGerente, TEXTOS_REGISTROS } from './Registros';
import { ComerciosGerente, TEXTOS_COMERCIOS } from './Comercios';
import { CuponesComidaGerente } from './CuponesComidaGerente';
import { MisCasos, TEXTOS_MIS_CASOS } from './MisCasos';
import { SoporteGerente, TEXTOS_SOPORTE, useSoporte } from './Soporte';
import { Recargas, TEXTOS_RECARGAS, useRecargasPendientes } from './Recargas';
import { AvisosConductores } from '../panel/AvisosConductores';
import './agente.css';
import { OfertaZona } from './OfertaZona';
import { TareasZona } from './TareasZona';

/**
 * C-AGENTE-DIVOOX (18 nov 2026): el panel del Agente Divoox (`/agent`, español en `/es/agent`).
 * Solo dos trabajos: «Pagar» (el conductor cobra sus ganancias con un código de un solo uso) y
 * «Vender saldo». Más su fondo, su historial y su guía. La sesión es propia y corta: entra con
 * correo y contraseña y confirma siempre con un código que llega a su correo.
 */
type T = (typeof TEXTOS_AGENTE)['es'];
/** C-PIN-OLVIDADO: el WhatsApp oficial de Divoox (lo atiende el equipo de soporte). */
const WHATSAPP_DIVOOX = '18665695258';

type Yo = {
  alcanceEquipo?: string;
  nombre: string;
  ciudad: string;
  servicioActivo: boolean;
  moneda: string;
  pagaEn: 'USD' | 'VES';
  tasa: { tasa: number; fecha: string } | null;
  fondo: number;
  fondoBajo: boolean;
  /** C-GERENTE-DOS-CAJAS: su fondo para pagar en bolívares (solo donde se paga en bolívares). */
  fondoBs?: { disponible: number; bajo: boolean; enRevision: number; propio?: boolean } | null;
  /** C-EFECTIVO-EN: su fondo está en una moneda y la ciudad entrega el efectivo en la otra. */
  monedaCruzada?: 'fondo_bs_efectivo_usd' | 'fondo_usd_efectivo_bs' | null;
  deuda: number;
  pagadoHoy: number;
  vendidoHoy: number;
  topePago: number;
  topeDia: number;
  topeVenta: number;
  ventaMinima: number;
  /** C-VENTA-MOTIVO: donde es prepago, su saldo para vender (la venta no puede pasar de él). */
  saldoParaVender?: number | null;
  topeDeuda: number;
  pagosBloqueados: boolean;
  /** C-AGENTE-PIN: sin PIN el panel le pide crearlo antes de mover dinero. */
  tienePin?: boolean;
  pais?: string;
  /** C-GERENTE-DOS-ZONAS: la zona que mira y todas sus zonas (el selector, con dos o más). */
  zona?: string;
  zonas?: ZonaPanel[];
  /**
   * C-GERENTE-OPERACIONES: solo si quien entró es un Gerente de Operaciones. Entonces el servidor NO
   * manda fondo, deuda ni topes de deuda: solo si se puede pagar (`hayFondo`).
   */
  operaciones?: DatosOperaciones;
  hayFondo?: boolean;
  /** C-PALANCAS-GERENTE: lo que el superadministrador le encendió a esta persona (nace todo apagado). */
  permisos?: Record<string, boolean>;
  /** C-PAGO-MOVIL-QUIEN-ATIENDE: sus conductores no tienen a quién pagarle (sin valor = todo bien). */
  avisoPagoMovil?: AvisoPagoMovil | null;
};
type Cobro = {
  id: string;
  monto: number;
  moneda: string;
  pagaEn: string;
  refTasa: number | null;
  refFecha: string | null;
  refMonto: number | null;
  expiraEn: string;
  conductor: { nombre: string; telefonoFinal: string; conFoto: boolean };
  alcanzaFondo: boolean;
  pasaTope: boolean;
};
type Recibo = {
  tipo: 'pago' | 'venta';
  numero: string;
  monto: number;
  moneda: string;
  pagaEn: string;
  refTasa: number | null;
  refMonto: number | null;
  cuando: string;
  conductor: string;
  fondo?: number | null;
  fondoBs?: number | null;
  saldoConductor?: number;
  deuda?: number;
};
type Conductor = { id: string; nombre: string; telefonoFinal: string; conFoto: boolean };
/** C-VENTA-COMERCIO: un comercio de su equipo (con su tienda creada). */
type ComercioVenta = { usuarioId: string; nombre: string; estado: string };
type Movimiento = {
  tipo: string;
  numero: string;
  /** C-AGENTE-DESHACER: la venta y si todavía se puede anular. */
  ventaId?: string | null;
  anulable?: boolean;
  monto: number;
  refMonto: number | null;
  cuando: string;
  conductor: string;
  concepto: string;
  /** C-GERENTE-OPERACIONES: «Carlos R.» (Operaciones), '' (el Gerente) o null (de antes). */
  hechoPor?: string | null;
};

const mensaje = (x: unknown) => (x instanceof ErrorApi ? x.message : String(x));
/** Las fechas del servidor vienen en UTC («2026-11-18 14:05:00»). */
/**
 * C-EFECTIVO-EN (9 dic 2026): el aviso en rojo cuando su fondo está en una moneda y su ciudad entrega
 * el efectivo en la otra. Divoox también lo ve en su campana al intentar pagar.
 */
const MONEDA_CRUZADA = {
  es: {
    fondo_bs_efectivo_usd:
      'Tu fondo para pagar está en bolívares, pero en tu ciudad el efectivo se entrega en dólares. No vas a poder pagar códigos de cobro hasta que Divoox lo arregle. Avísale.',
    fondo_usd_efectivo_bs:
      'Tu fondo está en dólares, pero en tu ciudad el efectivo se entrega en bolívares. No vas a poder pagar códigos de cobro hasta que Divoox te cargue el fondo en bolívares. Avísale.',
  },
  en: {
    fondo_bs_efectivo_usd:
      'Your fund to pay drivers is in bolívares, but cash in your city is paid in dollars. You won’t be able to pay cash-out codes until Divoox fixes it. Let them know.',
    fondo_usd_efectivo_bs:
      'Your fund is in dollars, but cash in your city is paid in bolívares. You won’t be able to pay cash-out codes until Divoox loads your fund in bolívares. Let them know.',
  },
} as const;

const fecha = (sql: string, idioma: Idioma, soloHora = false) => {
  const d = new Date(`${sql.replace(' ', 'T')}Z`);
  if (Number.isNaN(d.getTime())) return sql;
  return d.toLocaleString(
    idioma === 'es' ? 'es' : 'en-US',
    soloHora
      ? { hour: 'numeric', minute: '2-digit' }
      : { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' },
  );
};
const bolivares = (monto: number | null, tasa: number | null, idioma: Idioma) =>
  monto == null ? '' : textoLocal({ moneda: 'VES', monto, tasa: tasa ?? 0, fecha: '' }, idioma);

/**
 * C-ENLACE-BANDEJA (13 dic 2026): los avisos al Gerente (correo, celular) abren su panel directo en la
 * bandeja que toca: «?vista=soporte», «?vista=recargas», «?vista=retiros» o «?vista=caja». Cualquier otro valor: el inicio.
 */
// C-PANICO-ALERTAS-ZONA: «?vista=panico» abre la pestaña «Pánico» (el enlace de la alerta).
// C-CASOS-SOPORTE: «?vista=casos» abre «Mis casos».
export const VISTAS_DE_ENLACE = [
  'precios',
  'soporte',
  'recargas',
  'retiros',
  'caja',
  'registros',
  'panico',
  'casos',
] as const;
export function vistaDeEnlace(search: string): 'inicio' | (typeof VISTAS_DE_ENLACE)[number] {
  const v = new URLSearchParams(search).get('vista');
  return (VISTAS_DE_ENLACE as readonly string[]).includes(v ?? '')
    ? (v as (typeof VISTAS_DE_ENLACE)[number])
    : 'inicio';
}

export function Agente({
  ruta,
  idioma,
}: {
  /** La dirección sin el prefijo de idioma: `/manager`, `/gerente` o su `/password`. */
  ruta: string;
  idioma: Idioma;
}) {
  const t = enIdioma(TEXTOS_AGENTE, idioma);
  const [yo, setYo] = useState<Yo | null>(null);
  const [paso, setPaso] = useState<'cargando' | 'entrar' | 'codigo' | 'dentro'>('cargando');
  // C-AGENTE-CODIGO-WHATSAPP: por dónde llegó el código (WhatsApp o correo), para decirlo bien.
  const [canal, setCanal] = useState<'whatsapp' | 'correo'>('whatsapp');
  const [pidePin, setPidePin] = useState(true);
  // C-ENTRADA-NUNCA-MUDA (15 dic 2026): el número que escribió, para mostrárselo en el segundo paso.
  const [telefonoPedido, setTelefonoPedido] = useState('');
  // C-CODIGO-EN-PRUEBAS (7 dic 2026): SOLO el sitio de pruebas devuelve el código (el servidor lo decide
  // por el dominio); ahí se muestra para entrar a las cuentas de demostración sin WhatsApp.
  const [codigoPrueba, setCodigoPrueba] = useState('');
  // C-GERENTE-DOS-ZONAS: qué zona mira (vacío = la principal; «todas» = el resumen de todas).
  const [zonaSel, setZonaSel] = useState('');
  const zonas = yo?.zonas ?? [];
  const cargar = useCallback(async () => {
    try {
      const r = await pedir<{ agente: Yo }>('GET', '/datos/agent/me');
      setYo(r.agente);
      setPaso('dentro');
    } catch {
      setYo(null);
      setPaso((p) => (p === 'codigo' ? p : 'entrar'));
    }
  }, []);
  const elegirZona = (z: string) => {
    setZonaSel(z);
    ponerZonaAgente(z === ZONA_TODAS ? null : z);
    if (z !== ZONA_TODAS) void cargar();
  };
  // C-AGENTE-INSTALABLE: el panel se puede agregar a la pantalla de inicio como aplicación.
  useEffect(() => hacerInstalable(document, idioma === 'en' ? 'en' : 'es'), [idioma]);
  useEffect(() => {
    if (ruta.endsWith('/password')) return;
    let vivo = true;
    pedir<{ agente: Yo }>('GET', '/datos/agent/me')
      .then((r) => {
        if (!vivo) return;
        setYo(r.agente);
        setPaso('dentro');
      })
      .catch(() => {
        if (vivo) setPaso('entrar');
      });
    return () => {
      vivo = false;
    };
  }, [ruta]);
  const cambiarIdioma = (nuevo: Idioma) => {
    if (yo) void pedir('PUT', '/datos/agent/language', { idioma: nuevo }).catch(() => undefined);
    ir(conIdioma(ruta, nuevo) + window.location.search);
  };
  async function salir() {
    await pedir('POST', '/datos/agent/logout').catch(() => undefined);
    // Carga completa: nada de lo que estaba en pantalla queda en memoria.
    window.location.assign(rutaPanelGerente(idioma === 'en' ? 'en' : 'es'));
  }
  return (
    <div className="agente notranslate" translate="no" lang={idioma} data-testid="agente">
      <header className="agente-cabecera">
        <div className="agente-marca">
          <img
            loading="lazy"
            decoding="async"
            src="/marca/divoox-logo-oscuro.svg"
            alt="Divoox"
            width="104"
            height="28"
          />
          <span>{yo?.operaciones ? textosOperaciones(idioma).marcaOperador : t.marca}</span>
        </div>
        <div className="agente-cabecera-lado">
          {yo ? (
            <span className="agente-quien" data-testid="agente-quien">
              {yo.operaciones
                ? `${yo.nombre} · ${textosOperaciones(idioma).equipoDe(yo.operaciones.gerente)}`
                : `${yo.nombre} · ${yo.ciudad}`}
            </span>
          ) : null}
          <SelectorIdioma idioma={idioma} cambiar={cambiarIdioma} />
          {yo ? (
            <button type="button" className="agente-salir" onClick={() => void salir()}>
              <LogOut size={16} aria-hidden="true" />
              {t.salir}
            </button>
          ) : null}
        </div>
      </header>
      {ruta.endsWith('/password') ? (
        <CrearClave t={t} idioma={idioma} />
      ) : paso === 'cargando' ? (
        <main className="agente-caja">
          <p className="pista" role="status">
            {t.cargando}
          </p>
        </main>
      ) : paso === 'entrar' ? (
        <Entrar
          t={t}
          idioma={idioma}
          alPasar={(c, p, prueba, tel) => {
            setTelefonoPedido(tel);
            setCanal(c);
            setPidePin(p);
            setCodigoPrueba(prueba ?? '');
            setPaso('codigo');
          }}
        />
      ) : paso === 'codigo' ? (
        <SegundoPaso
          t={t}
          canal={canal}
          pidePin={pidePin}
          codigoPrueba={codigoPrueba}
          telefono={telefonoPedido}
          alEntrar={() => void cargar()}
          alVolver={() => setPaso('entrar')}
        />
      ) : yo ? (
        <>
          {zonas.length > 1 ? (
            <div className="agente-zonas-barra sin-imprimir">
              <SelectorZona
                idioma={idioma}
                zonas={zonas}
                valor={zonaSel || yo.zona || zonas[0]?.id || ''}
                alCambiar={elegirZona}
              />
            </div>
          ) : null}
          {zonaSel === ZONA_TODAS ? (
            <main className="agente-dentro">
              <TodasLasZonas idioma={idioma} zonas={zonas} alAbrir={elegirZona} />
            </main>
          ) : (
            <Dentro
              key={JSON.stringify([zonaSel, yo.alcanceEquipo])}
              t={t}
              idioma={idioma}
              yo={yo}
              recargar={cargar}
            />
          )}
        </>
      ) : null}
      <footer className="agente-pie sin-imprimir">
        © {new Date().getFullYear()} divoox.com | {t.derechos} {t.desarrollo}{' '}
        <a href={MARCA.sitioEmpresa} target="_blank" rel="noopener noreferrer">
          {MARCA.empresa}
        </a>
      </footer>
    </div>
  );
}

// ───────────────────────────── Entrar ─────────────────────────────

function Entrar({
  t,
  idioma,
  alPasar,
}: {
  t: T;
  idioma: Idioma;
  alPasar: (
    canal: 'whatsapp' | 'correo',
    pidePin: boolean,
    codigoPrueba: string | undefined,
    telefono: string,
  ) => void;
}) {
  // C-AGENTE-SOLO-CELULAR: el agente entra solo con su número de celular (nada de correo ni
  // contraseña). El número sí se guarda como borrador; el código y el PIN, nunca.
  const b = useBorrador({
    formulario: 'agente-entrar-celular',
    inicial: { telefono: '' },
    almacen: almacenNavegador,
  });
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [sitio, setSitio] = useState('');
  const v = b.valores;
  useEffect(() => {
    let vivo = true;
    pedir<{ turnstileSitio?: string }>('GET', '/datos/publico')
      .then((p) => {
        if (vivo) setSitio(p.turnstileSitio ?? '');
      })
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, []);
  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (v.telefono.replace(/\D/g, '').length < 7) {
      setError(t.celularFalta);
      return;
    }
    setEnviando(true);
    try {
      const r = await pedir<{ canal?: string; pidePin?: boolean; codigoPrueba?: string }>(
        'POST',
        '/datos/agent/login/phone',
        { telefono: v.telefono },
      );
      alPasar(
        r.canal === 'correo' ? 'correo' : 'whatsapp',
        r.pidePin !== false,
        r.codigoPrueba,
        v.telefono,
      );
    } catch (x) {
      setError(mensaje(x));
    } finally {
      // C-TURNSTILE-LISTO: el pase del escudo sirve una sola vez; después de cada intento, otro.
      reiniciarTurnstile();
      setEnviando(false);
    }
  }
  return (
    <main className="agente-caja" data-testid="agente-entrar">
      <ShieldCheck className="agente-escudo" size={36} aria-hidden="true" />
      <h1>{t.tituloEntrar}</h1>
      <p className="pista">{t.ayudaEntrar}</p>
      <form onSubmit={enviar} noValidate>
        <Campo
          casilla="celular"
          pais={idioma === 'en' ? 'US' : 'VE'}
          etiqueta={t.celular}
          tipo="tel"
          modoTeclado="tel"
          valor={v.telefono}
          cambiar={(x) => b.cambiar('telefono', x)}
          autoComplete="tel"
          placeholder={t.celularEjemplo}
        />
        {error ? (
          <p className="error-general" role="alert">
            {error}
          </p>
        ) : null}
        <Turnstile sitio={sitio} idioma={idioma} />
        <button
          type="submit"
          className="boton ancho"
          disabled={enviando}
          data-testid="agente-entrar-enviar"
        >
          {enviando ? t.enviando : t.recibirCodigo}
        </button>
      </form>
    </main>
  );
}

function SegundoPaso({
  t,
  alEntrar,
  alVolver,
  canal,
  pidePin,
  codigoPrueba = '',
  telefono = '',
}: {
  t: T;
  alEntrar: () => void;
  alVolver: () => void;
  canal: 'whatsapp' | 'correo';
  pidePin: boolean;
  codigoPrueba?: string;
  telefono?: string;
}) {
  // El código de un solo uso y el PIN nunca se guardan en el navegador (lo sensible no).
  const [codigo, setCodigo] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setEnviando(true);
    try {
      await pedir('POST', '/datos/agent/verify', {
        codigo: codigo.trim(),
        ...(pidePin ? { pin } : {}),
      });
      alEntrar();
    } catch (x) {
      setError(mensaje(x));
      setPin('');
    } finally {
      setEnviando(false);
    }
  }
  const listo = codigo.length === 6 && (!pidePin || pin.length === 4);
  return (
    <main className="agente-caja" data-testid="agente-codigo">
      <ShieldCheck className="agente-escudo" size={36} aria-hidden="true" />
      <h1>{t.tituloCodigo}</h1>
      <p className="pista" data-testid="agente-codigo-canal" data-canal={canal}>
        {canal === 'whatsapp' ? t.ayudaCodigoWhatsapp : t.ayudaCodigo}
      </p>
      {/* C-ENTRADA-NUNCA-MUDA: el servidor no dice si el número existe (para no regalar a nadie la lista), así
          que la pantalla enseña el número escrito y qué revisar si el código no llega. */}
      {telefono ? (
        <p className="pista" data-testid="agente-codigo-numero">
          {t.codigoParaNumero(telefono)} {t.noLlega}
        </p>
      ) : null}
      {/^\d{6}$/.test(codigoPrueba) ? (
        <p className="agente-aviso" role="status" data-testid="agente-codigo-prueba">
          {t.codigoDePrueba(codigoPrueba)}
        </p>
      ) : null}
      <form onSubmit={enviar} noValidate>
        <div className="campo">
          <label htmlFor="agente-codigo-entrada">{t.codigo}</label>
          <input
            id="agente-codigo-entrada"
            className="agente-codigo"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            placeholder="000000"
            value={codigo}
            onChange={(e) => setCodigo(e.target.value.replace(/\D/g, ''))}
          />
        </div>
        {pidePin ? (
          <div className="campo">
            <label htmlFor="agente-pin-entrada">{t.pinEntrada}</label>
            <input
              id="agente-pin-entrada"
              data-testid="agente-pin-entrada"
              className="agente-codigo"
              type="password"
              inputMode="numeric"
              autoComplete="off"
              maxLength={4}
              placeholder="••••"
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
            />
          </div>
        ) : null}
        {error ? (
          <p className="error-general" role="alert">
            {error}
          </p>
        ) : null}
        <button type="submit" className="boton ancho" disabled={enviando || !listo}>
          {enviando ? t.enviando : t.confirmar}
        </button>
      </form>
      {pidePin ? (
        <p className="pista" data-testid="agente-olvide-pin">
          {t.olvidePin}{' '}
          <a
            href={`https://wa.me/${WHATSAPP_DIVOOX}?text=${encodeURIComponent(t.olvidePinMensaje)}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            {t.olvidePinBoton}
          </a>
        </p>
      ) : null}
      <button type="button" className="enlace" onClick={alVolver}>
        {t.otroCodigo}
      </button>
    </main>
  );
}

function CrearClave({ t, idioma }: { t: T; idioma: Idioma }) {
  const token = new URLSearchParams(window.location.search).get('token') ?? '';
  // Las contraseñas nunca se guardan como borrador.
  const [clave, setClave] = useState('');
  const [otra, setOtra] = useState('');
  const [error, setError] = useState('');
  const [lista, setLista] = useState(false);
  const [enviando, setEnviando] = useState(false);
  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (clave !== otra) {
      setError(t.claveDistinta);
      return;
    }
    setEnviando(true);
    try {
      await pedir('POST', '/datos/agent/password', { token, clave });
      setLista(true);
    } catch (x) {
      setError(mensaje(x));
    } finally {
      setEnviando(false);
    }
  }
  return (
    <main className="agente-caja" data-testid="agente-clave">
      <ShieldCheck className="agente-escudo" size={36} aria-hidden="true" />
      <h1>{t.tituloClave}</h1>
      {lista ? (
        <>
          <p className="texto-exito" role="status">
            {t.claveLista}
          </p>
          <a className="boton ancho" href={rutaPanelGerente(idioma === 'en' ? 'en' : 'es')}>
            {t.entrar}
          </a>
        </>
      ) : token.length < 20 ? (
        <p className="error-general" role="alert">
          {t.enlaceMalo}
        </p>
      ) : (
        <form onSubmit={enviar} noValidate>
          <p className="pista">{t.ayudaClave}</p>
          <CampoClave
            etiqueta={t.claveNueva}
            valor={clave}
            cambiar={setClave}
            textoVer={t.verClave}
            textoOcultar={t.ocultarClave}
            autoComplete="new-password"
          />
          <CampoClave
            etiqueta={t.claveRepetir}
            valor={otra}
            cambiar={setOtra}
            textoVer={t.verClave}
            textoOcultar={t.ocultarClave}
            autoComplete="new-password"
          />
          {error ? (
            <p className="error-general" role="alert">
              {error}
            </p>
          ) : null}
          <button type="submit" className="boton ancho" disabled={enviando}>
            {enviando ? t.enviando : t.guardarClave}
          </button>
        </form>
      )}
    </main>
  );
}

// ───────────────────────────── Dentro ─────────────────────────────

function Dentro({
  t,
  idioma,
  yo,
  recargar,
}: {
  t: T;
  idioma: Idioma;
  yo: Yo;
  recargar: () => Promise<void>;
}) {
  const [vista, setVista] = useState<
    | 'inicio'
    | 'equipo'
    | 'registrar'
    | 'verificar'
    | 'pagar'
    | 'vender'
    | 'promo'
    | 'historial'
    | 'caja'
    | 'retiros'
    | 'operaciones'
    | 'registros'
    | 'comercios'
    | 'precios'
    | 'soporte'
    | 'casos'
    | 'avisos'
    | 'perfil'
    | 'ayuda'
    | 'recargas'
    | 'billetera'
    | 'kyc'
    | 'panico'
  >(() => vistaDeEnlace(window.location.search));
  const to = textosOperaciones(idioma);
  const op = yo.operaciones ?? null;
  // C-GERENTE-COMPLETA-VERIFICACION: el conductor cuya verificación está abierta.
  const [verificando, setVerificando] = useState<string | null>(null);
  const verificar = (id: string) => {
    setVerificando(id);
    setVista('verificar');
  };
  // C-PANEL-GERENTE: su equipo en vivo (conectados, en carrera, listos) y registrar conductores.
  const equipo = useEquipo(JSON.stringify([yo.alcanceEquipo, yo.zona, !!op]));
  // C-PALANCA-KYC: sin el permiso no hay «Registrar conductor» ni «Verificación».
  const puedeKyc = equipo.vista?.puedeKyc !== false;
  const te = enIdioma(TEXTOS_EQUIPO, idioma);
  // C-PROMO-GERENTE: su saldo promocional, aparte del de venta.
  const { promo, setPromo } = usePromo();
  const tc = textosCaja(idioma);
  const [recibo, setRecibo] = useState<Recibo | null>(null);
  const dinero = (c: number) => formatearMonto(c, yo.moneda, idioma);
  const terminar = (r: Recibo) => {
    setRecibo(r);
    void recargar();
  };
  // C-RETIRO-PAGO-MOVIL: los retiros que el Gerente paga por pago móvil (con su número si hay).
  const retiros = useRetirosPorPagar();
  const tr = enIdioma(TEXTOS_RETIROS, idioma);
  const vePrecios = !!op && !!yo.alcanceEquipo && yo.permisos?.['tabulador.zona'] === true;
  const pestanaPrecios: readonly (readonly ['precios', string, typeof Tags])[] = vePrecios
    ? [['precios', idioma === 'en' ? 'Prices' : 'Precios', Tags]]
    : [];
  const veRegistros = yo.permisos?.['registros.ver'] === true;
  // C-COMERCIOS-DEL-GERENTE: «Comercios», solo con el permiso encendido.
  const veComercios = yo.permisos?.['comercios.ver'] === true;
  // C-SOPORTE-GERENTE: «Soporte», solo con el permiso encendido; su número son las personas que esperan.
  const veSoporte = yo.permisos?.['soporte.ver'] === true;
  const soporte = useSoporte(veSoporte);
  const ts = enIdioma(TEXTOS_SOPORTE, idioma);
  // C-RECARGA-PAGO-MOVIL: «Recargas por confirmar» de su ciudad; su número son las que esperan.
  const [vueltaRecargas, setVueltaRecargas] = useState(0);
  const recargasEsperan = useRecargasPendientes(true, vueltaRecargas);
  const tre = enIdioma(TEXTOS_RECARGAS, idioma);
  // C-AVISOS-GENERALES: «Avisos» a los conductores de su ciudad, solo con su permiso encendido.
  const veAvisos = yo.permisos?.['avisos.conductores'] === true;
  // C-KYC-ZONA: «Verificaciones» de su ciudad (la bandeja del superadmin, después del robot), con su permiso.
  const [revision, setRevision] = useState<string | null>(null);
  const ficha = !op && equipo.vista?.esGerente === true && yo.permisos?.['ficha.estado'] === true;
  const veKyc = yo.permisos?.['kyc.revisar'] === true;
  // C-PANICO-PREGUNTA: «Pánico» de su ciudad, arriba (lo más urgente), solo con su permiso.
  const vePanico = yo.permisos?.['panico.zona'] === true;
  // C-PANICO-ALERTAS-ZONA: su interruptor de alertas y los pánicos abiertos (una lectura al entrar).
  const alertas = useAlertasPanico();
  const panicosAbiertos = alertas.estado?.panicos?.abiertos ?? 0;
  // Con su tipo escrito: otra rama condicional dentro de la lista la vuelve demasiado compleja para tsc.
  const pestanaComercios: readonly (readonly ['comercios', string, typeof Store])[] = veComercios
    ? [['comercios', enIdioma(TEXTOS_COMERCIOS, idioma).pestana, Store]]
    : [];
  const pestanas = [
    ['inicio', t.inicio, House],
    ...(vePanico
      ? ([['panico', enIdioma(TEXTOS_PANICO_ZONA, idioma).pestana, Siren]] as const)
      : []),
    ...(veKyc
      ? ([['kyc', enIdioma(TEXTOS_VERIFICACIONES_ZONA, idioma).pestana, ShieldCheck]] as const)
      : []),
    ['recargas', tre.pestana, Smartphone],
    ...pestanaPrecios,
    // C-BILLETERA-GANANCIAS: «Mi billetera», solo del Gerente de Zona (nunca de su equipo).
    ...(!op && equipo.vista?.esGerente
      ? ([['billetera', enIdioma(TEXTOS_BILLETERA_GERENTE, idioma).pestana, Wallet]] as const)
      : []),
    ...(veSoporte ? ([['soporte', ts.pestana, LifeBuoy]] as const) : []),
    // C-CASOS-SOPORTE: lo que él le pide a Divoox, para todos los que entran, sin permiso aparte.
    ['casos', enIdioma(TEXTOS_MIS_CASOS, idioma).pestana, ClipboardList],
    ...(equipo.vista?.esGerente ? ([['equipo', te.enVivo, Users]] as const) : []),
    // C-GERENTE-OPERACIONES: su equipo de operaciones, solo para el Gerente de Zona.
    ...(!op && equipo.vista?.esGerente ? ([['operaciones', to.pestana, Briefcase]] as const) : []),
    // C-PALANCAS-GERENTE: «Registros», solo con el permiso encendido por el superadministrador.
    ...(veRegistros
      ? ([['registros', enIdioma(TEXTOS_REGISTROS, idioma).pestana, UserPlus]] as const)
      : []),
    ...pestanaComercios,
    ...(veAvisos ? ([['avisos', idioma === 'en' ? 'Notices' : 'Avisos', Send]] as const) : []),
    ['retiros', tr.pestana, Banknote],
    ['caja', tc.caja, Calculator],
    ['historial', t.historial, History],
    // C-OPERACIONES-PERFIL: «Mi perfil», solo del Gerente de Operaciones.
    ...(op ? ([['perfil', textosPerfil(idioma).pestana, UserRound]] as const) : []),
    ['ayuda', t.ayuda, CircleHelp],
  ] as const;
  // C-AGENTE-PIN: sin PIN no se mueve dinero; la primera vez lo crea aquí.
  if (yo.tienePin === false)
    return (
      <main className="agente-dentro">
        <CrearPin idioma={idioma} alListo={() => void recargar()} />
      </main>
    );
  return (
    <main className="agente-dentro">
      <nav className="agente-pestanas" aria-label={t.marca}>
        {pestanas.map(([clave, nombre, Icono]) => (
          <button
            key={clave}
            type="button"
            className={vista === clave ? 'activa' : undefined}
            aria-current={vista === clave ? 'page' : undefined}
            onClick={() => {
              setRecibo(null);
              setRevision(null);
              setVista(clave);
              if (clave === 'soporte') void soporte.releer();
            }}
          >
            <Icono size={18} aria-hidden="true" />
            {nombre}
            {clave === 'soporte' && soporte.esperando ? (
              <span className="agente-insignia" aria-label={ts.esperan(soporte.esperando)}>
                {soporte.esperando}
              </span>
            ) : null}
            {clave === 'panico' && panicosAbiertos ? (
              <span
                className="agente-insignia"
                aria-label={enIdioma(TEXTOS_ALERTAS_PANICO, idioma).abiertos(panicosAbiertos)}
              >
                {panicosAbiertos}
              </span>
            ) : null}
            {clave === 'recargas' && recargasEsperan ? (
              <span className="agente-insignia" aria-label={tre.esperan(recargasEsperan)}>
                {recargasEsperan}
              </span>
            ) : null}
            {clave === 'retiros' && retiros.porPagar ? (
              // El número va en una insignia: la palabra no se alarga ni pisa la pestaña de al lado.
              <span className="agente-insignia" aria-label={tr.porPagarN(retiros.porPagar)}>
                {retiros.porPagar}
              </span>
            ) : null}
          </button>
        ))}
      </nav>
      {ficha && !recibo && (
        <FichaZona
          key={JSON.stringify([yo.zona, vista, revision])}
          idioma={idioma}
          alVerificar={equipo.vista?.zona && puedeKyc ? verificar : undefined}
          alRevisar={
            veKyc
              ? (id) => {
                  setRevision(id);
                  setVista('kyc');
                }
              : undefined
          }
        />
      )}
      {vista !== 'panico' && !recibo ? (
        <AvisoAlertasPanico
          idioma={idioma}
          estado={alertas.estado}
          esGerenteDeZona={!op && equipo.vista?.esGerente === true}
          alCambiar={alertas.releer}
          alAbrir={() => setVista('panico')}
        />
      ) : null}
      {vista === 'inicio' && op && !recibo && (
        <MonitorCiudad
          key={yo.zona}
          idioma={idioma}
          viajes={yo.permisos?.['viajes.activos'] === true}
          mapa={yo.permisos?.['flota.mapa'] === true}
        />
      )}
      {recibo ? (
        <VerRecibo
          t={t}
          idioma={idioma}
          r={recibo}
          dinero={dinero}
          alCerrar={() => {
            setRecibo(null);
            setVista('inicio');
          }}
        />
      ) : vista === 'inicio' && op ? (
        <InicioOperador
          idioma={idioma}
          nombre={yo.nombre}
          op={op}
          dinero={dinero}
          servicioActivo={yo.servicioActivo}
          pagosBloqueados={yo.pagosBloqueados}
          hayFondo={yo.hayFondo !== false}
          vendidoHoy={yo.vendidoHoy}
          pagadoHoy={yo.pagadoHoy}
          retirosPorPagar={retiros.porPagar}
          alPagar={() => setVista('pagar')}
          alVender={() => setVista('vender')}
          etiquetas={{
            vender: t.vender,
            pagar: t.pagar,
            vendidoHoy: t.vendidoHoy,
            pagadoHoy: t.pagadoHoy,
          }}
          arriba={
            <>
              {/* C-AVISOS-ZONA-LOCALES: la tarea de la zona es de los Gerentes de Operaciones. */}
              <TareasZona
                idioma={idioma}
                alVerificar={equipo.vista?.zona && puedeKyc ? verificar : undefined}
              />
              <AvisoPagoMovilPanel
                idioma={idioma}
                aviso={yo.avisoPagoMovil}
                alAbrirPerfil={() => setVista('perfil')}
              />
              <OfertaZona idioma={idioma} />
              <TarjetaPerfil
                idioma={idioma}
                avance={op.perfil}
                alAbrir={() => setVista('perfil')}
              />
              <TarjetaEnVivo
                idioma={idioma}
                vista={equipo.vista}
                alVer={() => setVista('equipo')}
                alRegistrar={() => setVista('registrar')}
              />
            </>
          }
          abajo={
            <TarjetaPromo
              idioma={idioma}
              promo={promo}
              alDar={() => setVista('promo')}
              sinEntrega
            />
          }
        />
      ) : vista === 'inicio' ? (
        <Inicio
          t={t}
          idioma={idioma}
          yo={yo}
          dinero={dinero}
          ir={setVista}
          promo={promo}
          equipo={equipo.vista}
          alVerificar={equipo.vista?.zona && puedeKyc ? verificar : undefined}
        />
      ) : vista === 'equipo' ? (
        <MiEquipo
          key={equipo.vista?.zona?.id}
          ficha={ficha}
          idioma={idioma}
          vista={equipo.vista}
          fallo={equipo.fallo}
          alVerificar={equipo.vista?.zona && puedeKyc ? verificar : undefined}
        />
      ) : vista === 'registrar' && equipo.vista?.zona && puedeKyc ? (
        <RegistrarGerente
          idioma={idioma}
          zona={equipo.vista.zona}
          alTerminar={() => void equipo.recargar()}
          alVolver={() => setVista('inicio')}
          alCompletar={verificar}
        />
      ) : vista === 'verificar' && verificando && equipo.vista?.zona && puedeKyc ? (
        <VerificacionConductor
          key={verificando}
          idioma={idioma}
          conductorId={verificando}
          zona={equipo.vista.zona}
          alVolver={() => {
            void equipo.recargar();
            setVista('equipo');
          }}
        />
      ) : vista === 'promo' ? (
        <DarPromo
          idioma={idioma}
          cuenta={yo.nombre}
          promo={promo}
          alCambiar={setPromo}
          alVolver={() => setVista('inicio')}
        />
      ) : vista === 'pagar' ? (
        <Pagar
          t={t}
          idioma={idioma}
          dinero={dinero}
          alTerminar={terminar}
          alVolver={() => {
            void recargar();
            setVista('inicio');
          }}
        />
      ) : vista === 'vender' ? (
        <Vender
          t={t}
          idioma={idioma}
          yo={yo}
          dinero={dinero}
          alTerminar={terminar}
          alVolver={() => setVista('inicio')}
        />
      ) : vista === 'historial' ? (
        <Historial
          t={t}
          idioma={idioma}
          dinero={dinero}
          alCambiar={() => void recargar()}
          conQuien={!op}
        />
      ) : vista === 'operaciones' && !op && equipo.vista?.esGerente ? (
        <PestanaOperaciones idioma={idioma} />
      ) : vista === 'precios' ? (
        vePrecios && yo.alcanceEquipo ? (
          <PreciosZona idioma={idioma} cuenta={yo.alcanceEquipo} />
        ) : (
          <p role="alert">
            {idioma === 'en'
              ? 'This account cannot access zone prices. Contact Support.'
              : 'Esta cuenta no tiene acceso a los precios de la zona. Comunícate con Soporte.'}
          </p>
        )
      ) : vista === 'soporte' && veSoporte ? (
        <SoporteGerente
          idioma={idioma}
          bandeja={soporte.bandeja}
          fallo={soporte.fallo}
          releer={soporte.releer}
        />
      ) : vista === 'casos' ? (
        <MisCasos key={yo.zona} idioma={idioma} ruta="/datos/agent/cases" />
      ) : vista === 'panico' && vePanico ? (
        <PanicoZona
          idioma={idioma}
          alertas={alertas.estado}
          alCambiarAlertas={alertas.releer}
          esGerenteDeZona={!op && equipo.vista?.esGerente === true}
        />
      ) : vista === 'kyc' && veKyc ? (
        <VerificacionesZona
          key={revision}
          inicial={revision}
          alCerrar={() => setRevision(null)}
          idioma={idioma}
        />
      ) : vista === 'recargas' ? (
        <Recargas
          idioma={idioma}
          alVender={yo.servicioActivo ? () => setVista('vender') : undefined}
          alPerfil={op?.perfil?.faltan.includes('pagoMovil') ? () => setVista('perfil') : undefined}
          dinero={dinero}
          alCambiar={() => {
            setVueltaRecargas((n) => n + 1);
            void recargar();
          }}
        />
      ) : vista === 'registros' && veRegistros ? (
        <RegistrosGerente idioma={idioma} />
      ) : vista === 'comercios' && veComercios ? (
        <>
          <ComerciosGerente idioma={idioma} />
          {/* C-CUPON-COMIDA-GERENTE: solo el Gerente, y solo con su interruptor encendido. */}
          {!op && yo.permisos?.['comercios.cupones'] === true ? (
            <CuponesComidaGerente idioma={idioma} cuenta={yo.nombre} />
          ) : null}
        </>
      ) : vista === 'avisos' && veAvisos ? (
        <AvisosConductores idioma={idioma} modo="gerente" />
      ) : vista === 'perfil' && op ? (
        <MiPerfil idioma={idioma} cuenta={yo.nombre} alCambiar={() => void recargar()} />
      ) : vista === 'retiros' ? (
        <>
          <RetirosPorPagar idioma={idioma} alCambiar={retiros.releer} memoria={retiros.memoria} />
          {/* C-CREDITO-CONDUCTOR: quién de su zona le debe a Divoox por comisiones. */}
          {!op && equipo.vista?.esGerente && <Deudores idioma={idioma} />}
        </>
      ) : vista === 'billetera' && !op && equipo.vista?.esGerente ? (
        <BilleteraGerente idioma={idioma} />
      ) : vista === 'caja' && op ? (
        <CajaOperador idioma={idioma} pagoMovil={yo.pais === 'VE'} />
      ) : vista === 'caja' ? (
        <Caja
          idioma={idioma}
          dinero={dinero}
          pagoMovil={yo.pais === 'VE'}
          alBilletera={equipo.vista?.esGerente ? () => setVista('billetera') : undefined}
        />
      ) : op ? (
        <AyudaOperador idioma={idioma} />
      ) : (
        <Ayuda t={t} idioma={idioma} />
      )}
    </main>
  );
}

function Inicio({
  t,
  idioma,
  yo,
  dinero,
  ir: abrir,
  promo,
  equipo,
  alVerificar,
}: {
  t: T;
  idioma: Idioma;
  yo: Yo;
  dinero: (c: number) => string;
  ir: (v: 'pagar' | 'vender' | 'promo' | 'equipo' | 'registrar') => void;
  promo: EstadoPromo | null;
  equipo: VistaEquipo | null;
  alVerificar?: (id: string) => void;
}) {
  // C-COBRO-BS-SIN-DOLARES: donde se paga en bolívares manda el fondo en bolívares.
  const sinFondo = yo.fondoBs ? yo.fondoBs.disponible <= 0 : yo.fondo <= 0;
  return (
    <section data-testid="agente-inicio">
      {/* C-AVISOS-ZONA-LOCALES: lo que la zona necesita, arriba de todo. */}
      <TareasZona idioma={idioma} alVerificar={alVerificar} />
      <AvisoPagoMovilPanel idioma={idioma} aviso={yo.avisoPagoMovil} />
      <OfertaZona idioma={idioma} />
      <TarjetaEnVivo
        idioma={idioma}
        vista={equipo}
        alVer={() => abrir('equipo')}
        alRegistrar={() => abrir('registrar')}
      />
      {!yo.servicioActivo ? (
        <p className="agente-aviso" role="status">
          {t.apagado}
        </p>
      ) : null}
      {yo.pagosBloqueados ? (
        <p className="agente-aviso peligro" role="alert">
          {t.bloqueado}
        </p>
      ) : null}
      {sinFondo && yo.servicioActivo && !yo.pagosBloqueados ? (
        <p className="agente-aviso" role="status" data-testid="agente-sin-fondo">
          {yo.fondoBs?.propio ? t.fondoPropioVacio : t.sinFondo}
        </p>
      ) : null}
      <div className="agente-trabajos">
        <button
          type="button"
          className="agente-trabajo pagar"
          data-testid="agente-ir-pagar"
          disabled={!yo.servicioActivo || yo.pagosBloqueados || sinFondo}
          onClick={() => abrir('pagar')}
        >
          <Banknote size={34} aria-hidden="true" />
          <strong>{t.pagar}</strong>
          <span>{t.pagarAyuda}</span>
        </button>
        <button
          type="button"
          className="agente-trabajo vender"
          data-testid="agente-ir-vender"
          disabled={!yo.servicioActivo}
          onClick={() => abrir('vender')}
        >
          <Wallet size={34} aria-hidden="true" />
          <strong>{t.vender}</strong>
          <span>{t.venderAyuda}</span>
        </button>
      </div>
      {yo.fondoBs?.propio && yo.monedaCruzada === 'fondo_bs_efectivo_usd' ? (
        <p className="agente-aviso" role="status" data-testid="agente-fondo-propio-codigos">
          {t.fondoPropioCodigos}
        </p>
      ) : yo.monedaCruzada ? (
        <p className="error-general" role="alert" data-testid="agente-moneda-cruzada">
          {MONEDA_CRUZADA[idioma === 'es' ? 'es' : 'en'][yo.monedaCruzada]}
        </p>
      ) : null}
      <div className="agente-tarjetas">
        {yo.fondoBs ? (
          <>
            <div
              className={`agente-tarjeta fondo${yo.fondoBs.bajo ? ' bajo' : ''}`}
              data-testid="agente-fondo-bs"
            >
              <span>
                <Wallet size={18} aria-hidden="true" />
                {t.fondoBs}
              </span>
              <strong>{formatearMonto(yo.fondoBs.disponible, 'VES', idioma)}</strong>
              {yo.fondoBs.bajo ? (
                <small>{yo.fondoBs.propio ? t.fondoPropioBajo : t.fondoBsBajo}</small>
              ) : null}
            </div>
            <div className="agente-tarjeta" data-testid="agente-saldo-vender">
              <span>{t.saldoVender}</span>
              <strong>{dinero(yo.fondo)}</strong>
              <small>{t.saldoVenderAyuda}</small>
            </div>
          </>
        ) : (
          <div
            className={`agente-tarjeta fondo${yo.fondoBajo ? ' bajo' : ''}`}
            data-testid="agente-fondo"
          >
            <span>
              <Wallet size={18} aria-hidden="true" />
              {t.fondo}
            </span>
            <strong>{dinero(yo.fondo)}</strong>
            {yo.fondoBajo ? <small>{sinFondo ? t.sinFondo : t.fondoBajo}</small> : null}
          </div>
        )}
        <div className="agente-tarjeta">
          <span>{t.deuda}</span>
          <strong>{dinero(yo.deuda)}</strong>
          <small>{`${t.de} ${dinero(yo.topeDeuda)}`}</small>
        </div>
        <div className="agente-tarjeta">
          <span>{t.pagadoHoy}</span>
          <strong>{dinero(yo.pagadoHoy)}</strong>
          <small>{`${t.de} ${dinero(yo.topeDia)}`}</small>
        </div>
        <div className="agente-tarjeta">
          <span>{t.vendidoHoy}</span>
          <strong>{dinero(yo.vendidoHoy)}</strong>
        </div>
      </div>
      <TarjetaPromo idioma={idioma} promo={promo} alDar={() => abrir('promo')} />
      {yo.pagaEn === 'VES' && yo.tasa ? (
        <p className="pista">
          {t.tasa(
            yo.tasa.tasa.toLocaleString(idioma === 'es' ? 'es' : 'en-US', {
              minimumFractionDigits: 2,
              maximumFractionDigits: 4,
            }),
            yo.tasa.fecha,
          )}
        </p>
      ) : null}
      {/* C-LO-NUEVO-EN-TU-APP: el texto de la versión nueva de Driver, para su grupo. */}
      {equipo?.esGerente ? <LoNuevoDriver idioma={idioma} /> : null}
    </section>
  );
}

function FotoConductor({ objeto, conFoto, t }: { objeto: string; conFoto: boolean; t: T }) {
  const [rota, setRota] = useState(false);
  if (!conFoto || rota) return <p className="agente-sin-foto">{t.sinFoto}</p>;
  return (
    <img
      loading="lazy"
      decoding="async"
      className="agente-foto"
      src={`/datos/agent/photo/${encodeURIComponent(objeto)}`}
      alt={t.conductor}
      width="112"
      height="112"
      onError={() => setRota(true)}
    />
  );
}

/** Lee el código de 6 números de la foto de un QR (la toma la cámara del teléfono). */
async function leerQr(archivo: File): Promise<string | null> {
  const [{ default: jsQR }, imagen] = await Promise.all([
    import('jsqr'),
    createImageBitmap(archivo),
  ]);
  const escala = Math.min(1, 1400 / Math.max(imagen.width, imagen.height));
  const lienzo = document.createElement('canvas');
  lienzo.width = Math.round(imagen.width * escala);
  lienzo.height = Math.round(imagen.height * escala);
  const ctx = lienzo.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
  const datos = ctx.getImageData(0, 0, lienzo.width, lienzo.height);
  const leido = jsQR(datos.data, datos.width, datos.height)?.data ?? '';
  return /(\d{6})\s*$/.exec(leido)?.[1] ?? null;
}

/** «Desliza para marcar pagado»: llega al final y confirma. Con el teclado, Enter o espacio. */
function Deslizar({
  texto,
  ocupado,
  alCompletar,
}: {
  texto: string;
  ocupado: boolean;
  alCompletar: () => void;
}) {
  const pista = useRef<HTMLDivElement>(null);
  const [x, setX] = useState(0);
  const arrastrando = useRef(false);
  const tope = () => Math.max(1, (pista.current?.clientWidth ?? 280) - 56);
  const mover = (clienteX: number) => {
    const caja = pista.current?.getBoundingClientRect();
    if (!caja) return;
    setX(Math.min(tope(), Math.max(0, clienteX - caja.left - 28)));
  };
  const soltar = () => {
    if (!arrastrando.current) return;
    arrastrando.current = false;
    if (x >= tope() * 0.92) alCompletar();
    else setX(0);
  };
  return (
    <div
      ref={pista}
      className={`agente-deslizar${ocupado ? ' ocupado' : ''}`}
      onPointerMove={(e) => {
        if (arrastrando.current && !ocupado) mover(e.clientX);
      }}
      onPointerUp={soltar}
      onPointerLeave={soltar}
    >
      <span>{texto}</span>
      <button
        type="button"
        data-testid="agente-deslizar"
        aria-label={texto}
        disabled={ocupado}
        style={{ transform: `translateX(${x}px)` }}
        onPointerDown={(e) => {
          arrastrando.current = true;
          e.currentTarget.setPointerCapture?.(e.pointerId);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            alCompletar();
          }
        }}
      >
        ›
      </button>
    </div>
  );
}

function Pagar({
  t,
  idioma,
  dinero,
  alTerminar,
  alVolver,
}: {
  t: T;
  idioma: Idioma;
  dinero: (c: number) => string;
  alTerminar: (r: Recibo) => void;
  alVolver: () => void;
}) {
  // El código de cobro es de un solo uso: no se guarda como borrador.
  const [codigo, setCodigo] = useState('');
  const [cobro, setCobro] = useState<Cobro | null>(null);
  const [confirmando, setConfirmando] = useState(false);
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState('');
  const [pin, setPin] = useState('');
  const tc = textosCaja(idioma);
  async function buscar(valor = codigo) {
    setError('');
    setOcupado('buscar');
    try {
      const r = await pedir<{ cobro: Cobro }>('POST', '/datos/agent/payouts/lookup', {
        codigo: valor,
      });
      setCobro(r.cobro);
    } catch (x) {
      setError(mensaje(x));
    } finally {
      setOcupado('');
    }
  }
  async function escanear(archivo: File | undefined) {
    if (!archivo) return;
    setError('');
    setOcupado('qr');
    try {
      const leido = await leerQr(archivo);
      if (!leido) {
        setError(t.sinQr);
        return;
      }
      setCodigo(leido);
      await buscar(leido);
    } catch {
      setError(t.sinQr);
    } finally {
      setOcupado('');
    }
  }
  async function pagar() {
    if (!cobro || ocupado) return;
    setError('');
    setOcupado('pagar');
    try {
      const r = await pedir<{ recibo: Recibo }>(
        'POST',
        `/datos/agent/payouts/${encodeURIComponent(cobro.id)}/pay`,
        { codigo, pin },
      );
      alTerminar(r.recibo);
    } catch (x) {
      setError(mensaje(x));
      setPin('');
      setConfirmando(false);
    } finally {
      setOcupado('');
    }
  }
  const bs = cobro ? bolivares(cobro.refMonto, cobro.refTasa, idioma) : '';
  const entrega = cobro ? (cobro.pagaEn === 'VES' && bs ? bs : dinero(cobro.monto)) : '';
  return (
    <section className="agente-flujo" data-testid="agente-pagar">
      <h1>{t.pagarTitulo}</h1>
      {!cobro ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void buscar();
          }}
          noValidate
        >
          <p className="pista">{t.pagarPaso}</p>
          <div className="campo">
            <label htmlFor="agente-cobro-codigo">{t.codigoCobro}</label>
            <input
              id="agente-cobro-codigo"
              className="agente-codigo"
              inputMode="numeric"
              autoComplete="off"
              maxLength={6}
              placeholder="000000"
              value={codigo}
              onChange={(e) => setCodigo(e.target.value.replace(/\D/g, ''))}
            />
          </div>
          {error ? (
            <p className="error-general" role="alert">
              {error}
            </p>
          ) : null}
          <div className="agente-botones">
            <button
              type="submit"
              className="boton"
              disabled={codigo.length !== 6 || Boolean(ocupado)}
            >
              {ocupado === 'buscar' ? t.enviando : t.buscar}
            </button>
            <label className={`boton secundario agente-escanear${ocupado ? ' ocupado' : ''}`}>
              <ScanLine size={18} aria-hidden="true" />
              {ocupado === 'qr' ? t.escaneando : t.escanear}
              <input
                type="file"
                accept="image/*"
                capture="environment"
                disabled={Boolean(ocupado)}
                onChange={(e) => {
                  void escanear(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </label>
            <button type="button" className="enlace" onClick={alVolver}>
              {t.volver}
            </button>
          </div>
        </form>
      ) : (
        <div className="agente-ficha" data-testid="agente-cobro">
          <div className="agente-persona">
            <FotoConductor objeto={cobro.id} conFoto={cobro.conductor.conFoto} t={t} />
            <div>
              <small>{t.conductor}</small>
              <strong>{cobro.conductor.nombre}</strong>
              {cobro.conductor.telefonoFinal ? (
                <span>{t.telefonoFinal(cobro.conductor.telefonoFinal)}</span>
              ) : null}
              {cobro.conductor.conFoto ? <span className="pista">{t.revisaCara}</span> : null}
            </div>
          </div>
          <dl className="agente-montos">
            <div>
              <dt>{t.monto}</dt>
              <dd>{dinero(cobro.monto)}</dd>
            </div>
            <div className="entrega">
              <dt>{t.entregas}</dt>
              <dd data-testid="agente-entrega">{entrega}</dd>
            </div>
          </dl>
          <p className="pista">{t.vence(fecha(cobro.expiraEn, idioma))}</p>
          {!cobro.alcanzaFondo ? (
            <p className="error-general" role="alert">
              {t.noAlcanza}
            </p>
          ) : cobro.pasaTope ? (
            <p className="error-general" role="alert">
              {t.pasaTope}
            </p>
          ) : null}
          {error ? (
            <p className="error-general" role="alert">
              {error}
            </p>
          ) : null}
          {confirmando ? (
            <div className="agente-confirmar" data-testid="agente-confirmar">
              <p>{t.confirmaPago(entrega, cobro.conductor.nombre)}</p>
              <CampoPin
                id="agente-pin-pago"
                etiqueta={tc.pinConfirma}
                valor={pin}
                cambiar={setPin}
                autoFocus
              />
              <Deslizar
                texto={ocupado === 'pagar' ? t.pagando : t.desliza}
                ocupado={ocupado === 'pagar' || pin.length !== 4}
                alCompletar={() => void pagar()}
              />
              <button type="button" className="enlace" onClick={() => setConfirmando(false)}>
                {t.volver}
              </button>
            </div>
          ) : (
            <div className="agente-botones">
              <button
                type="button"
                className="boton"
                data-testid="agente-ya-entregue"
                disabled={!cobro.alcanzaFondo || cobro.pasaTope}
                onClick={() => setConfirmando(true)}
              >
                {t.yaEntregue}
              </button>
              <button type="button" className="enlace" onClick={alVolver}>
                {t.cancelar}
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function Vender({
  t,
  idioma,
  yo,
  dinero,
  alTerminar,
  alVolver,
}: {
  t: T;
  idioma: Idioma;
  yo: Yo;
  dinero: (c: number) => string;
  alTerminar: (r: Recibo) => void;
  alVolver: () => void;
}) {
  const b = useBorrador({
    formulario: 'agente-vender',
    cuenta: yo.nombre,
    inicial: { telefono: '', codigo: '', monto: '' },
    almacen: almacenNavegador,
  });
  const v = b.valores;
  const [conductor, setConductor] = useState<Conductor | null>(null);
  // C-VENTA-COMERCIO: o un comercio de su equipo (se vende igual, con su PIN).
  const [comercios, setComercios] = useState<ComercioVenta[] | null>(null);
  const [comercio, setComercio] = useState<ComercioVenta | null>(null);
  useEffect(() => {
    let vivo = true;
    pedir<{ comercios: ComercioVenta[] }>('GET', '/datos/agent/businesses')
      .then((r) => vivo && setComercios(r.comercios))
      .catch((x: unknown) => {
        console.warn('agente: no se pudieron leer sus comercios', x);
        if (vivo) setComercios([]);
      });
    return () => {
      vivo = false;
    };
  }, []);
  const quien = conductor ?? comercio;
  const [revisando, setRevisando] = useState(false);
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [pin, setPin] = useState('');
  // C-AGENTE-CAJA: cómo le pagó el conductor (el pago móvil solo existe en Venezuela).
  const [medio, setMedio] = useState<'efectivo' | 'pago_movil'>('efectivo');
  const tc = textosCaja(idioma);
  const conPagoMovil = yo.pais === 'VE';
  // C-VENTA-DOS-MONEDAS (13 dic 2026, Richard): en Venezuela cada venta se cobra en dólares o en
  // bolívares (a la tasa BCV del momento, que queda fijada con la venta).
  const [cobradoEn, setCobradoEn] = useState<'USD' | 'VES'>(yo.pagaEn === 'VES' ? 'VES' : 'USD');
  // Una llave por venta: repetir el toque (sin internet, doble clic) no vende dos veces.
  const idem = useRef(crypto.randomUUID());
  const centavos = Math.round(Number(v.monto.replace(',', '.')) * 100);
  // C-VENTA-MOTIVO: el máximo de verdad (por venta y, donde es prepago, su saldo para vender), y por
  // qué no deja seguir: nunca un botón apagado sin explicar.
  const saldo = typeof yo.saldoParaVender === 'number' ? yo.saldoParaVender : null;
  const maximoVenta = saldo === null ? yo.topeVenta : Math.min(yo.topeVenta, saldo);
  const montoOk =
    Number.isSafeInteger(centavos) && centavos >= yo.ventaMinima && centavos <= maximoVenta;
  const motivoMonto =
    !v.monto.trim() || montoOk
      ? ''
      : !Number.isSafeInteger(centavos) || centavos < yo.ventaMinima
        ? t.bajoMinimo(dinero(yo.ventaMinima))
        : centavos > yo.topeVenta
          ? t.sobreMaximo(dinero(yo.topeVenta))
          : t.sinSaldoVenta(dinero(saldo ?? 0));
  const enBs = conductor ? cobradoEn === 'VES' : yo.pagaEn === 'VES';
  const bs =
    enBs && yo.tasa && montoOk
      ? bolivares(Math.round(centavos * yo.tasa.tasa), yo.tasa.tasa, idioma)
      : '';
  const faltaTasa = enBs && !yo.tasa;
  const cobra = bs || (montoOk ? dinero(centavos) : '');
  async function buscar(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setOcupado(true);
    try {
      const r = await pedir<{ conductor: Conductor }>('POST', '/datos/agent/drivers/find', {
        ...(v.codigo.trim() ? { codigo: v.codigo.trim() } : { telefono: v.telefono.trim() }),
      });
      setConductor(r.conductor);
    } catch (x) {
      setError(mensaje(x));
    } finally {
      setOcupado(false);
    }
  }
  async function vender() {
    if (!quien || !montoOk || ocupado) return;
    setError('');
    setOcupado(true);
    try {
      const r = await pedir<{ recibo: Recibo }>(
        'POST',
        comercio ? '/datos/agent/business-sales' : '/datos/agent/sales',
        {
          ...(comercio ? { usuarioId: comercio.usuarioId } : { conductorId: conductor!.id }),
          monto: centavos,
          idem: idem.current,
          medio: conPagoMovil ? medio : 'efectivo',
          ...(conductor && conPagoMovil ? { cobradoEn } : {}),
          pin,
        },
      );
      await b.limpiar();
      alTerminar(r.recibo);
    } catch (x) {
      setError(mensaje(x));
      setPin('');
      setRevisando(false);
    } finally {
      setOcupado(false);
    }
  }
  return (
    <section className="agente-flujo" data-testid="agente-vender">
      <h1>{t.venderTitulo}</h1>
      {b.recuperado ? (
        <p className="aviso-borrador">
          {t.recuperado}{' '}
          <button type="button" className="enlace" onClick={() => void b.empezarDeNuevo()}>
            {t.empezarDeNuevo}
          </button>
        </p>
      ) : null}
      {!quien ? (
        <>
          <form onSubmit={buscar} noValidate>
            <p className="pista">{t.venderPaso}</p>
            <Campo
              casilla="celular"
              etiqueta={t.telefono}
              tipo="tel"
              valor={v.telefono}
              cambiar={(x) => b.cambiar('telefono', x)}
              autoComplete="off"
              placeholder={t.telefono}
            />
            <Campo
              etiqueta={t.oCodigo}
              valor={v.codigo}
              cambiar={(x) => b.cambiar('codigo', x.toUpperCase())}
              autoComplete="off"
              placeholder={t.oCodigo}
            />
            {error ? (
              <p className="error-general" role="alert">
                {error}
              </p>
            ) : null}
            <div className="agente-botones">
              <button
                type="submit"
                className="boton"
                disabled={ocupado || (!v.telefono.trim() && !v.codigo.trim())}
              >
                {ocupado ? t.enviando : t.buscar}
              </button>
              <button type="button" className="enlace" onClick={alVolver}>
                {t.volver}
              </button>
            </div>
          </form>
          {comercios ? (
            <div className="agente-comercios" data-testid="agente-comercios">
              <h2>{t.misComercios}</h2>
              {comercios.length ? (
                comercios.map((c) => (
                  <button
                    key={c.usuarioId}
                    type="button"
                    className="boton secundario"
                    data-testid={`agente-comercio-${c.usuarioId}`}
                    onClick={() => {
                      setError('');
                      setComercio(c);
                    }}
                  >
                    {c.nombre}
                  </button>
                ))
              ) : (
                <p className="pista">{t.sinComercios}</p>
              )}
            </div>
          ) : null}
        </>
      ) : (
        <div className="agente-ficha" data-testid="agente-venta">
          <div className="agente-persona">
            {conductor ? (
              <FotoConductor objeto={conductor.id} conFoto={conductor.conFoto} t={t} />
            ) : null}
            <div>
              <small>{conductor ? t.conductor : t.comercio}</small>
              <strong>{quien.nombre}</strong>
              {conductor?.telefonoFinal ? (
                <span>{t.telefonoFinal(conductor.telefonoFinal)}</span>
              ) : null}
            </div>
          </div>
          {revisando ? (
            <div className="agente-confirmar" data-testid="agente-confirmar">
              <p>{t.confirmaVenta(cobra, quien.nombre)}</p>
              {conductor && conPagoMovil ? (
                <fieldset className="agente-medio" data-testid="agente-moneda">
                  <legend>{tc.moneda}</legend>
                  {(
                    [
                      ['USD', tc.enDolares],
                      ['VES', tc.enBolivares],
                    ] as const
                  ).map(([valor, nombre]) => (
                    <label key={valor}>
                      <input
                        type="radio"
                        name="agente-moneda"
                        value={valor}
                        data-testid={`agente-moneda-${valor}`}
                        checked={cobradoEn === valor}
                        onChange={() => setCobradoEn(valor)}
                      />
                      {nombre}
                    </label>
                  ))}
                  {cobradoEn === 'VES' ? (
                    <small className="pista" data-testid="agente-tasa-venta">
                      {yo.tasa
                        ? tc.tasaDelDia(
                            yo.tasa.tasa.toLocaleString(idioma === 'en' ? 'en-US' : 'es-VE'),
                          )
                        : tc.sinTasa}
                    </small>
                  ) : null}
                </fieldset>
              ) : null}
              {conPagoMovil ? (
                <fieldset className="agente-medio" data-testid="agente-medio">
                  <legend>{tc.medio}</legend>
                  {(
                    [
                      ['efectivo', tc.efectivo],
                      ['pago_movil', tc.pagoMovil],
                    ] as const
                  ).map(([valor, nombre]) => (
                    <label key={valor}>
                      <input
                        type="radio"
                        name="agente-medio"
                        value={valor}
                        checked={medio === valor}
                        onChange={() => setMedio(valor)}
                      />
                      {nombre}
                    </label>
                  ))}
                </fieldset>
              ) : null}
              <CampoPin
                id="agente-pin-venta"
                etiqueta={tc.pinConfirma}
                valor={pin}
                cambiar={setPin}
                autoFocus
              />
              {error ? (
                <p className="error-general" role="alert">
                  {error}
                </p>
              ) : null}
              <div className="agente-botones">
                <button
                  type="button"
                  className="boton"
                  data-testid="agente-ya-cobre"
                  disabled={ocupado || pin.length !== 4 || faltaTasa}
                  onClick={() => void vender()}
                >
                  {ocupado ? t.vendiendo : t.yaCobre}
                </button>
                <button type="button" className="enlace" onClick={() => setRevisando(false)}>
                  {t.volver}
                </button>
              </div>
            </div>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (montoOk) setRevisando(true);
              }}
              noValidate
            >
              <Campo
                casilla="monto"
                etiqueta={t.montoVenta}
                valor={v.monto}
                cambiar={(x) => b.cambiar('monto', x.replace(/[^\d.,]/g, ''))}
                autoComplete="off"
                placeholder="0.00"
              />
              <div className="agente-rapidos">
                {[500, 1000, 2000]
                  .filter((c) => c >= yo.ventaMinima && c <= maximoVenta)
                  .map((c) => (
                    <button
                      key={c}
                      type="button"
                      className="boton secundario"
                      onClick={() => b.cambiar('monto', String(c / 100))}
                    >
                      {dinero(c)}
                    </button>
                  ))}
              </div>
              <p className="pista" data-testid="agente-venta-limites">
                {t.limites(dinero(yo.ventaMinima), dinero(yo.topeVenta))}
              </p>
              {saldo !== null && saldo < yo.ventaMinima ? (
                <p className="agente-aviso" role="status" data-testid="agente-venta-sin-saldo">
                  {t.sinSaldoVenta(dinero(saldo))}
                </p>
              ) : null}
              {motivoMonto ? (
                <p className="error-general" role="alert" data-testid="agente-venta-motivo">
                  {motivoMonto}
                </p>
              ) : null}
              {cobra ? (
                <dl className="agente-montos">
                  <div className="entrega">
                    <dt>{t.cobras}</dt>
                    <dd data-testid="agente-cobra">{cobra}</dd>
                  </div>
                </dl>
              ) : null}
              {error ? (
                <p className="error-general" role="alert">
                  {error}
                </p>
              ) : null}
              <div className="agente-botones">
                <button type="submit" className="boton" disabled={!montoOk}>
                  {t.revisar}
                </button>
                <button
                  type="button"
                  className="enlace"
                  onClick={() => {
                    setError('');
                    setConductor(null);
                    setComercio(null);
                  }}
                >
                  {t.otroConductor}
                </button>
              </div>
            </form>
          )}
        </div>
      )}
    </section>
  );
}

function VerRecibo({
  t,
  idioma,
  r,
  dinero,
  alCerrar,
}: {
  t: T;
  idioma: Idioma;
  r: Recibo;
  dinero: (c: number) => string;
  alCerrar: () => void;
}) {
  const bs = bolivares(r.refMonto, r.refTasa, idioma);
  return (
    <section className="agente-recibo" data-testid="agente-recibo">
      <h1>{r.tipo === 'pago' ? t.reciboPago : t.reciboVenta}</h1>
      <p className="agente-recibo-monto">{dinero(r.monto)}</p>
      {r.pagaEn === 'VES' && bs ? <p className="agente-recibo-bs">{bs}</p> : null}
      <dl>
        <div>
          <dt>{t.recibo}</dt>
          <dd>{r.numero}</dd>
        </div>
        <div>
          <dt>{t.conductor}</dt>
          <dd>{r.conductor}</dd>
        </div>
        <div>
          <dt>{t.fecha}</dt>
          <dd>{fecha(r.cuando, idioma)}</dd>
        </div>
        {r.fondo != null ? (
          <div>
            <dt>{t.fondoQueda}</dt>
            <dd>{dinero(r.fondo)}</dd>
          </div>
        ) : null}
        {r.fondoBs != null ? (
          <div>
            <dt>{t.fondoQueda}</dt>
            <dd>{formatearMonto(r.fondoBs, 'VES', idioma)}</dd>
          </div>
        ) : null}
        {r.saldoConductor != null ? (
          <div>
            <dt>{t.saldoConductor}</dt>
            <dd>{dinero(r.saldoConductor)}</dd>
          </div>
        ) : null}
        {r.deuda != null ? (
          <div>
            <dt>{t.deudaQueda}</dt>
            <dd>{dinero(r.deuda)}</dd>
          </div>
        ) : null}
      </dl>
      <p className="pista">{t.avisoConductor}</p>
      <div className="agente-botones sin-imprimir">
        <button type="button" className="boton" onClick={alCerrar}>
          {t.listo}
        </button>
        <button type="button" className="boton secundario" onClick={() => window.print()}>
          <Printer size={16} aria-hidden="true" /> {t.imprimir}
        </button>
      </div>
    </section>
  );
}

function Historial({
  t,
  idioma,
  dinero,
  alCambiar,
  conQuien,
}: {
  t: T;
  idioma: Idioma;
  dinero: (c: number) => string;
  alCambiar: () => void;
  /** C-GERENTE-OPERACIONES: el Gerente ve quién hizo cada cosa (el otro solo ve lo suyo). */
  conQuien: boolean;
}) {
  const [filas, setFilas] = useState<Movimiento[] | null>(null);
  const [error, setError] = useState('');
  const tc = textosCaja(idioma);
  const to = textosOperaciones(idioma);
  const quien = (m: Movimiento) => (m.hechoPor ? to.deOperaciones(m.hechoPor) : to.tu);
  const cargar = useCallback(() => {
    pedir<{ historial: Movimiento[] }>('GET', '/datos/agent/history')
      .then((r) => setFilas(r.historial))
      .catch((x: unknown) => setError(mensaje(x)));
  }, []);
  useEffect(() => {
    cargar();
  }, [cargar]);
  const nombre = (m: Movimiento) =>
    m.tipo === 'venta_anulada'
      ? `${t.tipos.venta ?? ''} · ${tc.anulada}`
      : (t.tipos[m.tipo === 'pago' || m.tipo === 'venta' ? m.tipo : m.concepto] ??
        to.tipos[m.concepto] ??
        m.concepto);
  // Lo que sale (un pago o un retiro) va con signo menos; lo que entra, sin signo. Registrar y
  // verificar no mueven dinero: sin monto.
  const monto = (m: Movimiento) =>
    m.concepto === 'firma_registro' || m.concepto === 'firma_verificacion'
      ? ''
      : m.tipo === 'pago' || m.tipo === 'retiro'
        ? `−${dinero(m.monto)}`
        : dinero(Math.abs(m.monto));
  return (
    <section data-testid="agente-historial">
      <h1>{t.historial}</h1>
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : !filas ? (
        <p className="pista">{t.cargando}</p>
      ) : filas.length === 0 ? (
        <p className="pista">{t.historialVacio}</p>
      ) : (
        <div className="tabla-ancha">
          <table className="tabla" aria-label={t.historial}>
            <thead>
              <tr>
                <th>{t.fecha}</th>
                <th>{t.tipo}</th>
                <th>{t.conductor}</th>
                <th>{t.monto}</th>
                <th>{t.recibo}</th>
                {conQuien ? <th>{to.hechoPor}</th> : null}
                <th aria-label={tc.anular} />
              </tr>
            </thead>
            <tbody>
              {filas.map((m, i) => (
                <tr key={`${m.tipo}-${m.numero}-${i}`}>
                  <td>{fecha(m.cuando, idioma)}</td>
                  <td>{nombre(m)}</td>
                  <td>{m.conductor}</td>
                  <td>{monto(m)}</td>
                  <td>{m.numero}</td>
                  {conQuien ? <td data-testid="agente-historial-quien">{quien(m)}</td> : null}
                  <td>
                    {m.anulable && m.ventaId ? (
                      <AnularVenta
                        idioma={idioma}
                        ventaId={m.ventaId}
                        alListo={() => {
                          cargar();
                          alCambiar();
                        }}
                      />
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function Ayuda({ t, idioma }: { t: T; idioma: Idioma }) {
  return (
    <section className="agente-ayuda" data-testid="agente-ayuda">
      <h1>{t.ayudaTitulo}</h1>
      {[...t.guia, ...textosCaja(idioma).guia].map((bloque) => (
        <article key={bloque.titulo}>
          <h2>{bloque.titulo}</h2>
          <ol>
            {bloque.pasos.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ol>
        </article>
      ))}
    </section>
  );
}
