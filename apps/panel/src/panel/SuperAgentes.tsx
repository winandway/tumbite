import { PalancaKyc } from './PalancaKyc';
import { type Billetera, BilleteraVentas } from '../agente/BilleteraVentas';
import { useEffect, useRef, useState } from 'react';
import {
  CAMPOS_BORRADOR,
  ErrorApi,
  type Idioma,
  almacenNavegador,
  correoEjemplo,
  enIdioma,
  formatearMonto,
  llaveBorrador,
  marcaDeCampos,
  sha256Texto,
  useBorrador,
} from '@tumbite/compartido';
import { AvisoBorrador } from './AvisoBorrador';
import { RecargasGerencia } from './RecargasGerencia';
import { SelectorCiudad, zonasConPais } from './SelectorCiudad';
import { AyudaAqui } from './AyudaAqui';
import { TEXTOS_OPERACIONES } from '../agente/textosOperaciones';
import {
  type OperadorEquipo,
  OperadoresDelGerente,
  hechoPorEquipo,
  textosSuperOperaciones,
} from './SuperOperaciones';
import { PARRAFO_EFECTIVO_EN, textosCajaSinNegativo } from './textosCajaSinNegativo';
import { BotonCamara } from './camara';
import { MenuTresPuntos } from './MenuTresPuntos';
import { AlertasCaja, CajaGerente } from './CajaGerente';
import { api, pedir } from './api';
import { PromoDeGerente, ReporteSaldoPromocional } from './SuperPromoGerente';
import { type Bienvenida, BienvenidaAgente } from './BienvenidaAgente';
import {
  CargarRapido,
  QuienPoneElDinero,
  TEXTOS_CARGAR_SALDO,
  cargarDeLaDireccion,
  dolaresDeBs,
  esClaveConstancia,
  nuevaClave,
  reservadaParaConstancia,
  textoConversion,
  textoConversionABs,
} from './CargarSaldoGerente';
import {
  type AlertaAgente,
  BandejaAgentes,
  type CajaEquipo,
  CajaDeAgente,
  type FondoPorFirmar,
  NombrarAgente,
  textosExtra,
} from './SuperAgentesExtra';

/**
 * C-AGENTE-DIVOOX (18 nov 2026): Dinero → Agentes. El equipo enciende el servicio por ciudad, crea
 * y suspende agentes, les anota el fondo (lo que Divoox les transfiere por fuera), fija sus topes y
 * concilia: lo pagado, lo vendido y lo que debe cada parte. Todo queda en la auditoría.
 */
export const TEXTOS_SUPER_AGENTES = {
  es: {
    titulo: 'Saldo de Gerentes de Zona',
    ayuda:
      'El Gerente de Zona paga en efectivo las ganancias de los conductores y les vende saldo. Paga con el fondo que tú le transfieres por fuera y anotas aquí; sin fondo su panel no deja pagar. Lo que vende queda como dinero que te debe.',
    cargando: 'Cargando…',
    guardado: 'Guardado.',
    ciudades: 'Ciudades',
    ciudadesAyuda:
      'El servicio está apagado en cada ciudad hasta que lo enciendas. Encendido, los conductores de esa ciudad ven «Cobrar en efectivo».',
    ciudad: 'Ciudad',
    encendido: 'Encendido',
    apagado: 'Apagado',
    pagaEn: 'Se paga en',
    dolares: 'Dólares (solo enteros)',
    bolivares: 'Bolívares (tasa del día)',
    minimo: 'Mínimo del cobro (dólares)',
    topeConductor: 'Tope diario por conductor (dólares)',
    agentesCiudad: 'Gerente de Zona',
    editar: 'Editar',
    guardar: 'Guardar',
    cancelar: 'Cancelar',
    volver: 'Volver',
    agentes: 'Gerentes de Zona que venden saldo',
    sinAgentes: 'Todavía no hay Gerentes de Zona vendiendo saldo.',
    agente: 'Gerente de Zona',
    estado: 'Estado',
    estados: {
      activo: 'Activo',
      suspendido: 'Suspendido',
      sinClave: 'Le falta su celular para entrar',
      bloqueado: 'Pagos bloqueados',
    },
    fondo: 'Fondo',
    saldoVender: 'Saldo para vender (USD)',
    fondoBsCol: 'Fondo para pagar (Bs.)',
    debe: 'Debe por saldo vendido',
    pagado: 'Pagado',
    vendido: 'Vendido',
    abrir: 'Abrir',
    crear: 'Nombrar al Gerente de Zona',
    nombre: 'Nombre del Gerente de Zona o de su negocio',
    correo: 'Correo (opcional)',
    telefono: 'Celular con WhatsApp (entra con este número)',
    direccion: 'Dirección del local',
    horario: 'Horario de atención',
    idioma: 'Idioma de su panel',
    topePago: 'Tope por pago (dólares)',
    topeDia: 'Tope de pagos por día (dólares)',
    topeVenta: 'Tope por venta de saldo (dólares)',
    topeDeuda: 'Tope de saldo vendido sin entregar (dólares)',
    avisoFondo: 'Avisarme cuando el fondo baje de (dólares)',
    crearBoton: 'Guardar',
    creado: (n: string) => `${n} ya vende saldo como Gerente de Zona. Entra con su celular.`,
    enlacePrueba: 'Enlace de prueba (solo en el sitio de pruebas):',
    ficha: 'Ficha del Gerente de Zona',
    fondoRecibido: 'Fondo que le has dado',
    enLaMano: 'Dinero de Divoox que tiene en la mano',
    enLaManoAyuda: 'Su fondo sin usar más lo que cobró por saldo vendido.',
    operaciones: (n: number) => (n === 1 ? '1 operación' : `${n} operaciones`),
    anotar: 'Anotar un movimiento',
    concepto: 'Qué pasó',
    conceptos: {
      fondo: 'Le transferí fondo',
      devolucion_fondo: 'Me devolvió fondo que no usó',
      entrega: 'Me entregó el efectivo del saldo vendido',
      compensacion: 'Lo que debe por saldo vendido pasa a su fondo',
    } as Record<string, string>,
    monto: 'Monto (dólares)',
    comprobante: 'Comprobante (referencia de la transferencia o del recibo)',
    motivo: 'Nota (opcional)',
    revisar: 'Revisar',
    confirmarTexto: (c: string, m: string, n: string) =>
      `Vas a anotar «${c}» por ${m} a ${n}. Queda en su libro con tu nombre y no se borra.`,
    confirmar: 'Confirmar',
    anotado: 'Movimiento anotado.',
    sinBorrador:
      'No se envió la carga. Permite guardar datos en este navegador e inténtalo de nuevo.',
    datos: 'Datos y topes',
    opciones: 'Más opciones',
    suspender: 'Suspender la venta de saldo',
    reactivar: 'Reactivar la venta de saldo',
    desbloquear: 'Reactivar sus pagos',
    reiniciarPin: 'Reiniciar su PIN (olvidó el suyo)',
    mandarEnlace: 'Mandarle el enlace de la contraseña',
    enlaceMandado: 'Enlace mandado a su correo.',
    suspenderTexto:
      'Al suspenderlo se cierra su sesión y su panel deja de servir. Su fondo y su libro se conservan.',
    historial: 'Movimientos',
    acciones: 'Lo que hizo en su panel',
    fecha: 'Fecha',
    tipo: 'Movimiento',
    conductor: 'Conductor',
    recibo: 'Recibo',
    accion: 'Acción',
    detalle: 'Detalle',
    tipos: {
      pago: 'Pago a conductor',
      venta: 'Venta de saldo',
      fondo: 'Fondo transferido',
      devolucion_fondo: 'Fondo devuelto',
      entrega: 'Entregó lo vendido',
      compensacion: 'Lo vendido pasó a su fondo',
    } as Record<string, string>,
    nombresAccion: {
      entrada: 'Entró',
      salida: 'Salió',
      entrada_fallida: 'Contraseña equivocada',
      codigo_entrada_fallido: 'Código de entrada equivocado',
      clave_creada: 'Creó su contraseña',
      codigo_visto: 'Vio un código de cobro',
      codigo_fallido: 'Código de cobro equivocado',
      pago: 'Pagó',
      pago_rechazado: 'Pago rechazado',
      conductor_buscado: 'Buscó a un conductor',
      conductor_no_encontrado: 'Buscó y no encontró',
      venta: 'Vendió saldo',
      venta_rechazada: 'Venta rechazada',
    } as Record<string, string>,
    topes: (m: string) => `Tope fijo de Divoox: hasta ${m}.`,
  },
  en: {
    titulo: 'Zone Manager balance',
    ayuda:
      'The Zone Manager pays drivers’ earnings in cash and sells them balance. They pay out of the float you transfer outside the system and record here; without float their panel won’t pay. What they sell becomes money they owe you.',
    cargando: 'Loading…',
    guardado: 'Saved.',
    ciudades: 'Cities',
    ciudadesAyuda:
      'The service is off in every city until you turn it on. Once on, drivers in that city see “Cash out”.',
    ciudad: 'City',
    encendido: 'On',
    apagado: 'Off',
    pagaEn: 'Paid out in',
    dolares: 'Dollars (whole amounts only)',
    bolivares: 'Bolívares (today’s rate)',
    minimo: 'Minimum cash-out (dollars)',
    topeConductor: 'Daily limit per driver (dollars)',
    agentesCiudad: 'Zone Manager',
    editar: 'Edit',
    guardar: 'Save',
    cancelar: 'Cancel',
    volver: 'Back',
    agentes: 'Zone Managers selling balance',
    sinAgentes: 'No Zone Managers are selling balance yet.',
    agente: 'Zone Manager',
    estado: 'Status',
    estados: {
      activo: 'Active',
      suspendido: 'Suspended',
      sinClave: 'Needs a phone number to sign in',
      bloqueado: 'Payouts locked',
    },
    fondo: 'Float',
    saldoVender: 'Balance to sell (USD)',
    fondoBsCol: 'Fund to pay drivers (local currency)',
    debe: 'Owes for balance sold',
    pagado: 'Paid out',
    vendido: 'Sold',
    abrir: 'Open',
    crear: 'Name the Zone Manager',
    nombre: 'Zone Manager or business name',
    correo: 'Email (optional)',
    telefono: 'Mobile number with WhatsApp (they sign in with it)',
    direccion: 'Location address',
    horario: 'Business hours',
    idioma: 'Panel language',
    topePago: 'Limit per payout (dollars)',
    topeDia: 'Daily payout limit (dollars)',
    topeVenta: 'Limit per balance sale (dollars)',
    topeDeuda: 'Limit of balance sold but not handed over (dollars)',
    avisoFondo: 'Alert me when the float drops below (dollars)',
    crearBoton: 'Save',
    creado: (n: string) => `${n} now sells balance as Zone Manager. They sign in with their phone.`,
    enlacePrueba: 'Test link (staging only):',
    ficha: 'Zone Manager file',
    fondoRecibido: 'Float you’ve given them',
    enLaMano: 'Divoox money they’re holding',
    enLaManoAyuda: 'Their unused float plus what they collected for balance sold.',
    operaciones: (n: number) => (n === 1 ? '1 transaction' : `${n} transactions`),
    anotar: 'Record an entry',
    concepto: 'What happened',
    conceptos: {
      fondo: 'I transferred float to them',
      devolucion_fondo: 'They returned unused float',
      entrega: 'They handed over the cash from balance sold',
      compensacion: 'What they owe for balance sold moves to their float',
    } as Record<string, string>,
    monto: 'Amount (dollars)',
    comprobante: 'Receipt (transfer or receipt reference)',
    motivo: 'Note (optional)',
    revisar: 'Review',
    confirmarTexto: (c: string, m: string, n: string) =>
      `You’re about to record “${c}” for ${m} for ${n}. It stays in their ledger under your name and can’t be deleted.`,
    confirmar: 'Confirm',
    anotado: 'Entry recorded.',
    sinBorrador: 'The load was not sent. Allow this browser to save data and try again.',
    datos: 'Details and limits',
    opciones: 'More options',
    suspender: 'Suspend balance sales',
    reactivar: 'Reactivate balance sales',
    desbloquear: 'Turn their payouts back on',
    reiniciarPin: 'Reset their PIN (they forgot it)',
    mandarEnlace: 'Send the password link',
    enlaceMandado: 'Link sent to their email.',
    suspenderTexto:
      'Suspending closes their session and their panel stops working. Their float and ledger are kept.',
    historial: 'Activity',
    acciones: 'What they did in their panel',
    fecha: 'Date',
    tipo: 'Activity',
    conductor: 'Driver',
    recibo: 'Receipt',
    accion: 'Action',
    detalle: 'Detail',
    tipos: {
      pago: 'Driver payout',
      venta: 'Balance sale',
      fondo: 'Float transferred',
      devolucion_fondo: 'Float returned',
      entrega: 'Handed over sales',
      compensacion: 'Sales moved to their float',
    } as Record<string, string>,
    nombresAccion: {
      entrada: 'Signed in',
      salida: 'Signed out',
      entrada_fallida: 'Wrong password',
      codigo_entrada_fallido: 'Wrong sign-in code',
      clave_creada: 'Set their password',
      codigo_visto: 'Viewed a cash-out code',
      codigo_fallido: 'Wrong cash-out code',
      pago: 'Paid out',
      pago_rechazado: 'Payout rejected',
      conductor_buscado: 'Looked up a driver',
      conductor_no_encontrado: 'Looked up and found no one',
      venta: 'Sold balance',
      venta_rechazada: 'Sale rejected',
    } as Record<string, string>,
    topes: (m: string) => `Fixed Divoox maximum: up to ${m}.`,
  },
};
type Textos = (typeof TEXTOS_SUPER_AGENTES)['es'];

type Ag = {
  id: string;
  /** C-PALANCA-KYC: «Puede verificar conductores (KYC)». */
  puedeKyc?: boolean;
  nombre: string;
  correo: string;
  telefono: string | null;
  idioma: string;
  zonaId: string;
  ciudad: string;
  direccion: string;
  horario: string;
  estado: string;
  conClave: boolean;
  pagosBloqueados: boolean;
  topePago: number;
  topeDia: number;
  topeVenta: number;
  topeDeuda: number;
  topeVentaDia?: number;
  /** C-AGENTE-COMISION-10: la propia del agente (sin valor = la de su ciudad). */
  comisionBp?: number | null;
  usuarioId?: string | null;
  lat?: number | null;
  lng?: number | null;
  avisoFondo: number;
  fondo: number;
  /** C-DOS-CAJAS-GERENTE: la caja en bolívares para pagar conductores (null = no tiene). */
  fondoBs?: number | null;
  fondoBajo: boolean;
  deuda: number;
  fondoRecibido: number;
  pagado: number;
  pagos: number;
  vendido: number;
  ventas: number;
};
type Ciudad = {
  zonaId: string;
  /** C-RECARGA-PAGO-MOVIL: quién confirma las recargas (null = el Gerente de Zona). */
  recargasAgenteId?: string | null;
  nombre: string;
  pais: string;
  moneda: string;
  activo: boolean;
  pagaEn: 'USD' | 'VES';
  /** C-EFECTIVO-EN: en qué se entrega el efectivo (null = como pagaEn). */
  efectivoEn?: 'USD' | 'VES' | null;
  minimo: number;
  topeConductorDia: number;
  /** C-AGENTE-COMISION-10: la que rige en la ciudad (10 % de fábrica si no se fijó otra). */
  comisionBp: number;
  comisionDeFabrica?: boolean;
  dobleFirmaDesde?: number | null;
  /** C-SALDO-PREPAGO-GERENTE: prepago donde se paga en bolívares, y cómo cobra su comisión. */
  saldoPrepago?: boolean;
  comisionSaldo?: 'sumar_saldo' | 'pago_aparte' | 'descuento_carga';
  /** C-VENTA-MINIMA-GERENTE: la venta mínima propia (null = la de fábrica, 2 dólares). */
  ventaMinima?: number | null;
  agentes: number;
};
type Topes = Record<string, number>;
type Datos = {
  agentes: Ag[];
  ciudades: Ciudad[];
  topes: Topes;
  alertas?: AlertaAgente[];
  porFirmar?: FondoPorFirmar[];
};
type Ficha = CajaEquipo & {
  agente: Ag;
  historial: {
    tipo: string;
    numero: string;
    monto: number;
    cuando: string;
    conductor: string;
    concepto: string;
    motivo: string;
    /** C-GERENTE-OPERACIONES: '' o null = el Gerente; un nombre = su Gerente de Operaciones. */
    hechoPor?: string | null;
    refMonto?: number | null;
    captura?: string | null;
  }[];
  /** C-GERENTE-OPERACIONES: sus Gerentes de Operaciones. */
  operaciones?: OperadorEquipo[];
  acciones: { accion: string; objeto: string; detalle: string; ip: string; creadoEn: string }[];
  /** C-CARGAR-SALDO-GERENTE: la tasa del día de su país (null si no usa bolívares o no hay). */
  tasa?: { tasa: number; fecha: string } | null;
  /** C-FONDO-PROPIO-GERENTE: su tope por carga (céntimos), solo donde la ciudad lo tiene autorizado. */
  fondoPropio?: { tope: number } | null;
  /** C-BILLETERA-GERENTE: lo cobrado en dólares y bolívares, lo entregado y venta por venta. */
  billetera?: Billetera;
};

const aCentavos = (s: string) => Math.round(Number(String(s).replace(',', '.') || 0) * 100);
const aDolares = (c: number) => String(c / 100);
const mensaje = (x: unknown) => (x instanceof ErrorApi ? x.message : String(x));
const cuando = (sql: string, idioma: Idioma) => {
  const d = new Date(`${sql.replace(' ', 'T')}Z`);
  return Number.isNaN(d.getTime())
    ? sql
    : d.toLocaleString(idioma === 'es' ? 'es' : 'en-US', {
        day: 'numeric',
        month: 'short',
        hour: 'numeric',
        minute: '2-digit',
      });
};

export function SuperAgentes({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(TEXTOS_SUPER_AGENTES, idioma);
  const [datos, setDatos] = useState<Datos | null>(null);
  const [vuelta, setVuelta] = useState(0);
  // C-CARGAR-SALDO-GERENTE: «?cargar=<id>» abre ese Gerente con el formulario de carga listo;
  // «?cargar=1» enfoca el cargador de arriba para elegirlo.
  const [pedido] = useState(cargarDeLaDireccion);
  const pedidoUsado = useRef(false);
  const [abierto, setAbierto] = useState<string | null>(null);
  const [cargar, setCargar] = useState(false);
  const [editarCiudad, setEditarCiudad] = useState<Ciudad | null>(null);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  // C-AGENTE-SOLO-CELULAR: la bienvenida del agente recién nombrado (enviada o para mandar a mano).
  const [bienvenida, setBienvenida] = useState<Bienvenida | null>(null);
  useEffect(() => {
    let vivo = true;
    pedir<Datos>('GET', '/datos/admin/agentes')
      .then((d) => {
        if (!vivo) return;
        setDatos(d);
        if (pedido && !pedidoUsado.current && d.agentes.some((a) => a.id === pedido)) {
          pedidoUsado.current = true;
          setCargar(true);
          setAbierto(pedido);
        }
      })
      .catch((x: unknown) => {
        if (vivo) setError(mensaje(x));
      });
    return () => {
      vivo = false;
    };
  }, [vuelta, pedido]);
  const recargar = () => setVuelta((n) => n + 1);
  const dinero = (c: number) => formatearMonto(c, 'USD', idioma);
  if (!datos)
    return (
      <div className="super" data-testid="super-agentes">
        <h2>{t.titulo}</h2>
        {error ? (
          <p className="error-general" role="alert">
            {error}
          </p>
        ) : (
          <p className="pista">{t.cargando}</p>
        )}
      </div>
    );
  const estadoDe = (a: Ag) =>
    a.estado !== 'activo'
      ? t.estados.suspendido
      : !a.conClave
        ? t.estados.sinClave
        : a.pagosBloqueados
          ? t.estados.bloqueado
          : t.estados.activo;
  if (abierto)
    return (
      <FichaAgente
        id={abierto}
        t={t}
        idioma={idioma}
        dinero={dinero}
        datos={datos}
        estadoDe={estadoDe}
        cargar={cargar}
        alVolver={() => {
          setAbierto(null);
          setCargar(false);
          recargar();
        }}
      />
    );
  // Primero las ciudades encendidas o con agentes; el resto queda a mano más abajo.
  const ciudades = [...datos.ciudades].sort(
    (a, b) => Number(b.activo) - Number(a.activo) || b.agentes - a.agentes,
  );
  return (
    <div className="super" data-testid="super-agentes">
      <h2>
        {t.titulo}
        <AyudaAqui guia="divoox-agents" idioma={idioma} />
      </h2>
      <p className="pista">{t.ayuda}</p>
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
      {ok ? (
        <p className="texto-exito" role="status">
          {ok}
        </p>
      ) : null}
      {bienvenida ? <BienvenidaAgente b={bienvenida} idioma={idioma} /> : null}
      <BandejaAgentes
        idioma={idioma}
        alertas={datos.alertas ?? []}
        porFirmar={datos.porFirmar ?? []}
        dinero={dinero}
        alCambiar={recargar}
      />
      <AlertasCaja
        idioma={idioma}
        alAbrir={(id) => {
          setOk('');
          setAbierto(id);
        }}
      />
      <CargarRapido
        idioma={idioma}
        enfocar={pedido === '1'}
        gerentes={datos.agentes.map((a) => ({
          id: a.id,
          nombre: a.nombre,
          ciudad: a.ciudad,
          activo: a.estado === 'activo',
        }))}
        alElegir={(id) => {
          setOk('');
          setCargar(true);
          setAbierto(id);
        }}
      />
      <ReporteSaldoPromocional idioma={idioma} />
      <h3>{t.agentes}</h3>
      {datos.agentes.length === 0 ? (
        <p className="pista">{t.sinAgentes}</p>
      ) : (
        <div className="tabla-ancha">
          <table className="tabla" aria-label={t.agentes} data-testid="agentes-tabla">
            <thead>
              <tr>
                <th>{t.agente}</th>
                <th>{t.ciudad}</th>
                <th>{t.estado}</th>
                <th>{t.saldoVender}</th>
                <th>{t.fondoBsCol}</th>
                <th>{t.debe}</th>
                <th>{t.pagado}</th>
                <th>{t.vendido}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {datos.agentes.map((a) => (
                <tr key={a.id}>
                  <td>{a.nombre}</td>
                  <td>{a.ciudad}</td>
                  <td>{estadoDe(a)}</td>
                  <td
                    className={a.fondoBajo ? 'peligro' : undefined}
                    data-testid={`agente-saldo-vender-${a.id}`}
                  >
                    {dinero(a.fondo)}
                  </td>
                  <td data-testid={`agente-fondo-bs-${a.id}`}>
                    {a.fondoBs == null ? '—' : formatearMonto(a.fondoBs, 'VES', idioma)}
                  </td>
                  <td>{dinero(a.deuda)}</td>
                  <td>{dinero(a.pagado)}</td>
                  <td>{dinero(a.vendido)}</td>
                  <td>
                    <div className="fila-botones">
                      {a.estado === 'activo' ? (
                        <button
                          type="button"
                          className="boton"
                          data-testid={`cargar-saldo-${a.id}`}
                          onClick={() => {
                            setOk('');
                            setCargar(true);
                            setAbierto(a.id);
                          }}
                        >
                          {enIdioma(TEXTOS_CARGAR_SALDO, idioma).cargar}
                        </button>
                      ) : null}
                      <button
                        type="button"
                        className="boton secundario"
                        onClick={() => {
                          setOk('');
                          setCargar(false);
                          setAbierto(a.id);
                        }}
                      >
                        {t.abrir}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {/* C-UN-GERENTE-VENDE: no hay alta suelta; se nombra al Gerente de Zona desde su cuenta. */}
      <NombrarAgente
        idioma={idioma}
        ciudades={ciudades}
        alNombrar={(m, bv) => {
          setOk(m);
          setBienvenida(bv ?? null);
          recargar();
        }}
      />
      {/* C-RECARGA-PAGO-MOVIL: lo atrasado y quién confirma en cada ciudad. */}
      <RecargasGerencia
        idioma={idioma}
        ciudades={datos.ciudades}
        agentes={datos.agentes}
        dinero={dinero}
        alCambiar={recargar}
      />
      <h3>{t.ciudades}</h3>
      <p className="pista">{t.ciudadesAyuda}</p>
      {editarCiudad ? (
        <FormCiudad
          key={editarCiudad.zonaId}
          c={editarCiudad}
          t={t}
          idioma={idioma}
          alGuardar={() => {
            setEditarCiudad(null);
            setOk(t.guardado);
            recargar();
          }}
          alCancelar={() => setEditarCiudad(null)}
        />
      ) : null}
      <div className="tabla-ancha">
        <table className="tabla" aria-label={t.ciudades} data-testid="agentes-ciudades">
          <thead>
            <tr>
              <th>{t.ciudad}</th>
              <th>{t.estado}</th>
              <th>{textosCajaSinNegativo(idioma).colEfectivo}</th>
              <th>{textosCajaSinNegativo(idioma).colSaldo}</th>
              <th>{t.minimo}</th>
              <th>{t.topeConductor}</th>
              <th>{textosExtra(idioma).comisionCiudad}</th>
              <th>{t.agentesCiudad}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {ciudades.map((c) => (
              <tr key={c.zonaId}>
                <td>{c.nombre}</td>
                <td>
                  <span
                    className={`regalo-estado ${c.activo ? 'regalo-encendido' : 'regalo-apagado'}`}
                  >
                    {c.activo ? t.encendido : t.apagado}
                  </span>
                </td>
                <td data-testid={`agentes-efectivo-${c.zonaId}`}>
                  {(c.efectivoEn ?? c.pagaEn) === 'VES' ? t.bolivares : t.dolares}
                </td>
                <td>{c.pagaEn === 'VES' ? t.bolivares : t.dolares}</td>
                <td>{dinero(c.minimo)}</td>
                <td>{dinero(c.topeConductorDia)}</td>
                <td data-testid={`agentes-comision-${c.zonaId}`}>
                  {`${(c.comisionBp / 100).toLocaleString(idioma === 'es' ? 'es' : 'en-US')} %`}
                </td>
                <td>{c.agentes}</td>
                <td>
                  <button
                    type="button"
                    className="boton secundario"
                    onClick={() => {
                      setOk('');
                      setEditarCiudad(c);
                    }}
                  >
                    {t.editar}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function FormCiudad({
  c,
  t,
  idioma,
  alGuardar,
  alCancelar,
}: {
  c: Ciudad;
  t: Textos;
  idioma: Idioma;
  alGuardar: () => void;
  alCancelar: () => void;
}) {
  const b = useBorrador({
    formulario: `agentes-ciudad-${c.zonaId}`,
    cuenta: 'superadmin',
    inicial: {
      activo: c.activo,
      pagaEn: c.pagaEn as string,
      efectivoEn: (c.efectivoEn ?? c.pagaEn) as string,
      minimo: aDolares(c.minimo),
      tope: aDolares(c.topeConductorDia),
      comision: String(c.comisionBp / 100),
      dobleFirma: c.dobleFirmaDesde == null ? '' : aDolares(c.dobleFirmaDesde),
      comisionSaldo: (c.comisionSaldo ?? 'sumar_saldo') as string,
      ventaMinima: c.ventaMinima == null ? '' : aDolares(c.ventaMinima),
    },
    almacen: almacenNavegador,
  });
  const v = b.valores;
  const tc = textosCajaSinNegativo(idioma);
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setEnviando(true);
    try {
      await pedir('PUT', `/datos/admin/agentes-ciudad/${encodeURIComponent(c.zonaId)}`, {
        activo: v.activo,
        pagaEn: v.pagaEn,
        // C-EFECTIVO-EN: se guarda siempre la elección (igual a pagaEn también es una elección).
        efectivoEn: v.efectivoEn,
        minimo: aCentavos(v.minimo),
        topeConductorDia: aCentavos(v.tope),
        // C-AGENTE-COMISION-10: vacío = la de fábrica (10 %).
        comisionBp: v.comision.trim()
          ? Math.round(Number(v.comision.replace(',', '.')) * 100)
          : null,
        dobleFirmaDesde: v.dobleFirma.trim() ? aCentavos(v.dobleFirma) : null,
        comisionSaldo: v.comisionSaldo,
        // C-VENTA-MINIMA-GERENTE: vacío = la de fábrica (2 dólares).
        ventaMinima: v.ventaMinima.trim() ? aCentavos(v.ventaMinima) : null,
      });
      await b.limpiar();
      alGuardar();
    } catch (x) {
      setError(mensaje(x));
    } finally {
      setEnviando(false);
    }
  }
  return (
    <div className="flex-tarjeta" data-testid="agentes-ciudad-form">
      <h3>{c.nombre}</h3>
      <AvisoBorrador
        visible={b.recuperado}
        idioma={idioma}
        empezar={() => void b.empezarDeNuevo()}
      />
      <form className="formulario" noValidate onSubmit={guardar}>
        <label className="casilla">
          <input
            type="checkbox"
            checked={v.activo}
            onChange={(e) => b.cambiar('activo', e.target.checked)}
          />{' '}
          {t.encendido}
        </label>
        <label className="campo">
          <span>
            {tc.efectivoEn}{' '}
            <AyudaAqui guia="divoox-agents" parrafo={PARRAFO_EFECTIVO_EN} idioma={idioma} />
          </span>
          <select
            value={v.efectivoEn}
            data-testid="agentes-ciudad-efectivo-en"
            onChange={(e) => b.cambiar('efectivoEn', e.target.value)}
          >
            <option value="USD">{tc.efectivoDolares}</option>
            {c.pais === 'VE' ? <option value="VES">{tc.efectivoBolivares}</option> : null}
          </select>
        </label>
        <label className="campo">
          <span>
            {tc.saldoVenderEn}{' '}
            <AyudaAqui guia="divoox-agents" parrafo={PARRAFO_EFECTIVO_EN} idioma={idioma} />
          </span>
          <select
            value={v.pagaEn}
            data-testid="agentes-ciudad-paga-en"
            onChange={(e) => b.cambiar('pagaEn', e.target.value)}
          >
            <option value="USD">{tc.saldoDolares}</option>
            {c.pais === 'VE' ? <option value="VES">{tc.saldoBolivares}</option> : null}
          </select>
        </label>
        <label className="campo">
          {t.minimo}
          <input
            type="number"
            inputMode="decimal"
            min="1"
            step="0.01"
            value={v.minimo}
            onChange={(e) => b.cambiar('minimo', e.target.value)}
          />
        </label>
        <label className="campo">
          {t.topeConductor}
          <input
            type="number"
            inputMode="decimal"
            min="1"
            step="0.01"
            value={v.tope}
            onChange={(e) => b.cambiar('tope', e.target.value)}
          />
        </label>
        <label className="campo">
          {textosExtra(idioma).comisionCiudad}
          <input
            type="number"
            inputMode="decimal"
            min="0.01"
            max="20"
            step="0.01"
            placeholder="10"
            value={v.comision}
            data-testid="agentes-ciudad-comision"
            onChange={(e) => b.cambiar('comision', e.target.value)}
          />
          <small className="pista">{textosExtra(idioma).comisionCiudadAyuda}</small>
        </label>
        <label className="campo">
          {textosExtra(idioma).ventaMinima}
          <input
            type="number"
            inputMode="decimal"
            min="1"
            step="0.01"
            placeholder="2"
            value={v.ventaMinima}
            data-testid="agentes-ciudad-venta-minima"
            onChange={(e) => b.cambiar('ventaMinima', e.target.value)}
          />
          <small className="pista">{textosExtra(idioma).ventaMinimaAyuda}</small>
        </label>
        <label className="campo">
          {textosExtra(idioma).dobleFirma}
          <input
            type="number"
            inputMode="decimal"
            min="10"
            step="1"
            placeholder="500"
            value={v.dobleFirma}
            onChange={(e) => b.cambiar('dobleFirma', e.target.value)}
          />
          <small className="pista">{textosExtra(idioma).dobleFirmaAyuda}</small>
        </label>
        {v.pagaEn === 'VES' ? (
          <label className="campo">
            {textosExtra(idioma).comisionSaldo}
            <select
              value={v.comisionSaldo}
              data-testid="agentes-ciudad-comision-saldo"
              onChange={(e) => b.cambiar('comisionSaldo', e.target.value)}
            >
              {Object.entries(textosExtra(idioma).modosComision).map(([m, texto]) => (
                <option key={m} value={m}>
                  {texto}
                </option>
              ))}
            </select>
            <small className="pista">{textosExtra(idioma).comisionSaldoAyuda}</small>
          </label>
        ) : null}
        {error ? (
          <p className="error-general" role="alert">
            {error}
          </p>
        ) : null}
        <div className="fila-botones">
          <button type="submit" className="boton" disabled={enviando}>
            {t.guardar}
          </button>
          <button type="button" className="boton secundario" onClick={alCancelar}>
            {t.cancelar}
          </button>
        </div>
      </form>
    </div>
  );
}

const CAMPOS_TOPE = [
  ['topePago', 'pagoMaximo'],
  ['topeDia', 'diaMaximo'],
  ['topeVenta', 'ventaMaxima'],
  ['topeDeuda', 'deudaMaxima'],
  ['avisoFondo', 'anotacionMaxima'],
  ['topeVentaDia', 'diaMaximo'],
] as const;

/** Crear un agente o editar sus datos y topes (la misma pieza). */
function FormAgente({
  t,
  idioma,
  ciudades,
  topes,
  dinero,
  agente,
  alGuardar,
}: {
  t: Textos;
  idioma: Idioma;
  ciudades: Ciudad[];
  topes: Topes;
  dinero: (c: number) => string;
  agente?: Ag;
  alGuardar: (mensaje: string, bienvenida?: Bienvenida) => void;
}) {
  const b = useBorrador({
    formulario: agente ? `agente-editar-${agente.id}` : 'agente-crear',
    cuenta: 'superadmin',
    inicial: {
      nombre: agente?.nombre ?? '',
      correo: agente?.correo ?? '',
      telefono: agente?.telefono ?? '',
      zonaId: agente?.zonaId ?? ciudades[0]?.zonaId ?? '',
      direccion: agente?.direccion ?? '',
      horario: agente?.horario ?? '',
      idioma: agente?.idioma ?? 'es',
      topePago: aDolares(agente?.topePago ?? 10_000),
      topeDia: aDolares(agente?.topeDia ?? 50_000),
      topeVenta: aDolares(agente?.topeVenta ?? 10_000),
      topeDeuda: aDolares(agente?.topeDeuda ?? 50_000),
      avisoFondo: aDolares(agente?.avisoFondo ?? 5_000),
      topeVentaDia: aDolares(agente?.topeVentaDia ?? 50_000),
      comision: agente?.comisionBp == null ? '' : String(agente.comisionBp / 100),
      lat: agente?.lat == null ? '' : String(agente.lat),
      lng: agente?.lng == null ? '' : String(agente.lng),
    },
    almacen: almacenNavegador,
  });
  const v = b.valores;
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setEnviando(true);
    const cuerpo = {
      nombre: v.nombre,
      telefono: v.telefono,
      zonaId: v.zonaId,
      direccion: v.direccion,
      horario: v.horario,
      idioma: v.idioma,
      topePago: aCentavos(v.topePago),
      topeDia: aCentavos(v.topeDia),
      topeVenta: aCentavos(v.topeVenta),
      topeDeuda: aCentavos(v.topeDeuda),
      avisoFondo: aCentavos(v.avisoFondo),
      topeVentaDia: aCentavos(v.topeVentaDia),
      // C-AGENTE-COMISION-10: vacío = la de su ciudad.
      ...(agente
        ? {
            comisionBp: v.comision.trim()
              ? Math.round(Number(v.comision.replace(',', '.')) * 100)
              : null,
          }
        : {}),
      // C-AGENTES-CERCA: dónde atiende (vacío = sin ubicación).
      lat: v.lat.trim() ? Number(v.lat) : null,
      lng: v.lng.trim() ? Number(v.lng) : null,
    };
    try {
      if (agente) {
        await pedir('PATCH', `/datos/admin/agentes/${agente.id}`, cuerpo);
        await b.limpiar();
        alGuardar(t.guardado);
      } else {
        const r = await pedir<{ bienvenida?: Bienvenida }>('POST', '/datos/admin/agentes', {
          ...cuerpo,
          correo: v.correo,
        });
        await b.limpiar();
        alGuardar(t.creado(v.nombre), r.bienvenida);
      }
    } catch (x) {
      setError(mensaje(x));
    } finally {
      setEnviando(false);
    }
  }
  // Lectura por nombre de casilla sin indexar el objeto con una variable (regla de seguridad).
  const valorDe = (clave: string) =>
    String(new Map<string, unknown>(Object.entries(v)).get(clave) ?? '');
  const texto = (
    clave: 'nombre' | 'correo' | 'telefono' | 'direccion' | 'horario',
    etiqueta: string,
    tipo = 'text',
    marcador = etiqueta,
  ) => (
    <label className="campo">
      {etiqueta}
      <input
        type={tipo}
        value={valorDe(clave)}
        placeholder={marcador}
        onChange={(e) => b.cambiar(clave, e.target.value)}
      />
    </label>
  );
  return (
    <div className="flex-tarjeta" data-testid={agente ? 'agente-editar' : 'agente-crear'}>
      <h3>{agente ? t.datos : t.crear}</h3>
      <AvisoBorrador
        visible={b.recuperado}
        idioma={idioma}
        empezar={() => void b.empezarDeNuevo()}
      />
      <form className="formulario" noValidate onSubmit={guardar}>
        {texto('nombre', t.nombre)}
        {/* C-AGENTE-SOLO-CELULAR: entra con su celular (obligatorio); el correo es opcional. */}
        {texto(
          'telefono',
          t.telefono,
          'tel',
          idioma === 'en' ? '+1 248 555 0123' : '+58 414 123 4567',
        )}
        {agente ? null : texto('correo', t.correo, 'email', correoEjemplo(idioma))}
        <div className="campo">
          {t.ciudad}
          <SelectorCiudad
            zonas={zonasConPais(ciudades.map((c) => ({ id: c.zonaId, nombre: c.nombre })))}
            valor={v.zonaId || null}
            alCambiar={(id) => b.cambiar('zonaId', id ?? '')}
            idioma={idioma}
            pantalla="agentes-alta"
            recordar={false}
          />
        </div>
        {texto('direccion', t.direccion)}
        {texto('horario', t.horario)}
        <label className="campo">
          {t.idioma}
          <select value={v.idioma} onChange={(e) => b.cambiar('idioma', e.target.value)}>
            <option value="es">español - ES</option>
            <option value="en">English - EN</option>
          </select>
        </label>
        {CAMPOS_TOPE.map(([clave, maximo]) => (
          <label className="campo" key={clave}>
            {clave === 'topeVentaDia'
              ? textosExtra(idioma).topeVentaDia
              : String(new Map<string, unknown>(Object.entries(t)).get(clave) ?? '')}
            <input
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              value={valorDe(clave)}
              onChange={(e) => b.cambiar(clave, e.target.value)}
            />
            <small className="pista">
              {t.topes(dinero(new Map(Object.entries(topes)).get(maximo) ?? 0))}
            </small>
          </label>
        ))}
        {agente ? (
          <label className="campo">
            {textosExtra(idioma).comisionAgente}
            <input
              type="number"
              inputMode="decimal"
              min="0"
              max="50"
              step="0.5"
              value={v.comision}
              placeholder={textosExtra(idioma).comisionAgenteVacio}
              data-testid="agente-form-comision"
              onChange={(e) => b.cambiar('comision', e.target.value)}
            />
          </label>
        ) : null}
        <label className="campo">
          {textosExtra(idioma).lat}
          <input
            inputMode="decimal"
            value={v.lat}
            onChange={(e) => b.cambiar('lat', e.target.value)}
          />
        </label>
        <label className="campo">
          {textosExtra(idioma).lng}
          <input
            inputMode="decimal"
            value={v.lng}
            onChange={(e) => b.cambiar('lng', e.target.value)}
          />
        </label>
        {error ? (
          <p className="error-general" role="alert">
            {error}
          </p>
        ) : null}
        <div className="fila-botones">
          <button type="submit" className="boton" disabled={enviando}>
            {agente ? t.guardar : t.crearBoton}
          </button>
        </div>
      </form>
    </div>
  );
}

function FichaAgente({
  id,
  t,
  idioma,
  dinero,
  datos,
  estadoDe,
  cargar = false,
  alVolver,
}: {
  id: string;
  t: Textos;
  idioma: Idioma;
  dinero: (c: number) => string;
  datos: Datos;
  estadoDe: (a: Ag) => string;
  cargar?: boolean;
  alVolver: () => void;
}) {
  const [ficha, setFicha] = useState<Ficha | null>(null);
  // C-CARGAR-SALDO-GERENTE: cada toque a «Cargar saldo» vuelve a llevar al formulario.
  const [cargarVez, setCargarVez] = useState(cargar ? 1 : 0);
  const [vuelta, setVuelta] = useState(0);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [suspendiendo, setSuspendiendo] = useState(false);
  useEffect(() => {
    let vivo = true;
    pedir<Ficha>('GET', `/datos/admin/agentes/${id}`)
      .then((d) => {
        if (vivo) setFicha(d);
      })
      .catch((x: unknown) => {
        if (vivo) setError(mensaje(x));
      });
    return () => {
      vivo = false;
    };
  }, [id, vuelta]);
  const recargar = () => setVuelta((n) => n + 1);
  async function cambiar(cuerpo: Record<string, unknown>) {
    setError('');
    setOk('');
    try {
      await pedir('PATCH', `/datos/admin/agentes/${id}`, cuerpo);
      setSuspendiendo(false);
      setOk(t.guardado);
      recargar();
    } catch (x) {
      setError(mensaje(x));
    }
  }
  async function mandarEnlace() {
    setError('');
    setOk('');
    try {
      await pedir('POST', `/datos/admin/agentes/${id}/enlace`, {});
      setOk(t.enlaceMandado);
    } catch (x) {
      setError(mensaje(x));
    }
  }
  const a = ficha?.agente;
  return (
    <div className="super" data-testid="agente-ficha">
      <button type="button" className="enlace" onClick={alVolver}>
        ← {t.agentes}
      </button>
      <h2>{a ? a.nombre : t.ficha}</h2>
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
      {ok ? (
        <p className="texto-exito" role="status">
          {ok}
        </p>
      ) : null}
      {!ficha || !a ? (
        <p className="pista">{t.cargando}</p>
      ) : (
        <>
          {/* C-FICHA-GERENTE-LIMPIA (8 dic 2026, Richard): arriba de todo, el botón rojo que lleva directo
              a «Anotar un movimiento» con «Le transferí fondo» elegido (y la conversión desde bolívares). */}
          {a.estado === 'activo' ? (
            <button
              type="button"
              className="boton boton-grande"
              data-testid="ficha-cargar-saldo"
              onClick={() => setCargarVez((n) => n + 1)}
            >
              {enIdioma(TEXTOS_CARGAR_SALDO, idioma).cargarFondo}
            </button>
          ) : null}
          <div className="fila-botones">
            <span className="pista">{`${a.ciudad} · ${a.correo} · ${estadoDe(a)}`}</span>
            <MenuTresPuntos
              etiqueta={t.opciones}
              opciones={[
                { texto: t.mandarEnlace, alTocar: () => void mandarEnlace() },
                // C-PIN-OLVIDADO: confirmado que es él, al entrar crea un PIN nuevo.
                { texto: t.reiniciarPin, alTocar: () => void cambiar({ reiniciarPin: true }) },
                ...(a.pagosBloqueados
                  ? [
                      {
                        texto: t.desbloquear,
                        alTocar: () => void cambiar({ desbloquearPagos: true }),
                      },
                    ]
                  : []),
                a.estado === 'activo'
                  ? { texto: t.suspender, peligro: true, alTocar: () => setSuspendiendo(true) }
                  : { texto: t.reactivar, alTocar: () => void cambiar({ estado: 'activo' }) },
              ]}
            />
          </div>
          {suspendiendo ? (
            <div className="flex-tarjeta" data-testid="agente-suspender">
              <p>{t.suspenderTexto}</p>
              <div className="fila-botones">
                <button
                  type="button"
                  className="boton"
                  onClick={() => void cambiar({ estado: 'suspendido' })}
                >
                  {t.suspender}
                </button>
                <button
                  type="button"
                  className="boton secundario"
                  onClick={() => setSuspendiendo(false)}
                >
                  {t.cancelar}
                </button>
              </div>
            </div>
          ) : null}
          <div className="flex-kpis" data-testid="agente-conciliacion">
            {(
              [
                [t.saldoVender, dinero(a.fondo), a.fondoBajo],
                ...(a.fondoBs == null
                  ? []
                  : ([[t.fondoBsCol, formatearMonto(a.fondoBs, 'VES', idioma), false]] as const)),
                [t.debe, dinero(a.deuda), false],
                [t.enLaMano, dinero(a.fondo + a.deuda), false],
                [t.fondoRecibido, dinero(a.fondoRecibido), false],
                [`${t.pagado} · ${t.operaciones(a.pagos)}`, dinero(a.pagado), false],
                [`${t.vendido} · ${t.operaciones(a.ventas)}`, dinero(a.vendido), false],
              ] as const
            ).map(([etiqueta, valor, rojo]) => (
              <div key={etiqueta} className="flex-kpi">
                <span>{etiqueta}</span>
                <strong className={rojo ? 'peligro' : undefined}>{valor}</strong>
              </div>
            ))}
          </div>
          <p className="pista">{t.enLaManoAyuda}</p>
          <CajaGerente key={`caja-${vuelta}`} agenteId={a.id} idioma={idioma} />
          <BilleteraVentas datos={ficha?.billetera} idioma={idioma} dinero={dinero} delEquipo />
          <CajaDeAgente
            idioma={idioma}
            agenteId={a.id}
            datos={ficha}
            dinero={dinero}
            alCambiar={() => {
              setOk(t.guardado);
              recargar();
            }}
          />
          <FormLibro
            key={a.id}
            a={a}
            t={t}
            idioma={idioma}
            dinero={dinero}
            tasa={ficha.tasa ?? null}
            fondoPropio={ficha.fondoPropio ?? null}
            cargarVez={cargarVez}
            tope={datos.topes.anotacionMaxima ?? 0}
            alAnotar={() => {
              setOk(t.anotado);
              recargar();
            }}
          />
          <FormAgente
            key={`${a.id}-${vuelta}`}
            t={t}
            idioma={idioma}
            ciudades={datos.ciudades}
            topes={datos.topes}
            dinero={dinero}
            agente={a}
            alGuardar={(m) => {
              setOk(m);
              recargar();
            }}
          />
          {/* C-PALANCA-KYC: la palanca del Gerente, junto a la de cada gerente de operaciones. */}
          <PalancaKyc
            idioma={idioma}
            agenteId={a.id}
            nombre={a.nombre}
            valor={a.puedeKyc !== false}
          />
          {/* C-OPERACIONES-DESDE-SUPERADMIN: el equipo también agrega Gerentes de Operaciones aquí. */}
          <OperadoresDelGerente
            idioma={idioma}
            lista={ficha.operaciones ?? []}
            dinero={dinero}
            agenteId={a.id}
            pais={datos.ciudades.find((x) => x.zonaId === a.zonaId)?.pais ?? null}
            puedeAgregar={a.estado === 'activo'}
            alAgregar={(r) => {
              setError('');
              setFicha((f) => (f ? { ...f, operaciones: r.operaciones } : f));
              setOk(textosSuperOperaciones(idioma).agregado(r.nombre));
              recargar();
            }}
            alCorregir={(operaciones, aviso) => {
              setError('');
              setFicha((f) => (f ? { ...f, operaciones } : f));
              setOk(aviso);
            }}
          />
          {/* El saldo para regalar es otra cosa: va abajo, después de cargar fondo y de los datos. */}
          <PromoDeGerente agenteId={a.id} nombre={a.nombre} idioma={idioma} />
          <h3>{t.historial}</h3>
          <div className="tabla-ancha">
            <table className="tabla" aria-label={t.historial} data-testid="agente-historial">
              <thead>
                <tr>
                  <th>{t.fecha}</th>
                  <th>{t.tipo}</th>
                  <th>{t.conductor}</th>
                  <th>{t.monto}</th>
                  <th>{t.recibo}</th>
                  <th>{textosSuperOperaciones(idioma).hechoPor}</th>
                </tr>
              </thead>
              <tbody>
                {ficha.historial.map((m, i) => (
                  <tr key={`${m.cuando}-${i}`}>
                    <td>{cuando(m.cuando, idioma)}</td>
                    <td>
                      {m.tipo === 'venta_anulada'
                        ? `${t.tipos.venta ?? ''} · ${idioma === 'es' ? 'anulada' : 'reversed'}`
                        : (t.tipos[m.tipo === 'pago' || m.tipo === 'venta' ? m.tipo : m.concepto] ??
                          enIdioma(TEXTOS_OPERACIONES, idioma).tipos[m.concepto] ??
                          m.concepto)}
                    </td>
                    <td>{m.conductor}</td>
                    <td>
                      {dinero(Math.abs(m.monto))}
                      {m.refMonto && m.concepto === 'fondo' ? (
                        <span className="pista">{` · Bs ${(m.refMonto / 100).toLocaleString(idioma === 'es' ? 'es-VE' : 'en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}</span>
                      ) : null}
                    </td>
                    <td>
                      {m.numero || m.motivo}
                      {m.captura ? (
                        <>
                          {' '}
                          <a href={m.captura} target="_blank" rel="noreferrer" className="enlace">
                            {enIdioma(TEXTOS_CARGAR_SALDO, idioma).verCaptura}
                          </a>
                        </>
                      ) : null}
                    </td>
                    <td>{hechoPorEquipo(idioma, m.hechoPor)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <h3>{t.acciones}</h3>
          <div className="tabla-ancha">
            <table className="tabla" aria-label={t.acciones} data-testid="agente-acciones">
              <thead>
                <tr>
                  <th>{t.fecha}</th>
                  <th>{t.accion}</th>
                  <th>{t.detalle}</th>
                  <th>IP</th>
                </tr>
              </thead>
              <tbody>
                {ficha.acciones.map((x, i) => (
                  <tr key={`${x.creadoEn}-${i}`}>
                    <td>{cuando(x.creadoEn, idioma)}</td>
                    <td>{t.nombresAccion[x.accion] ?? x.accion}</td>
                    <td>{x.detalle}</td>
                    <td>{x.ip}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

function FormLibro({
  a,
  t,
  idioma,
  dinero,
  tasa,
  fondoPropio,
  cargarVez,
  tope,
  alAnotar,
}: {
  a: Ag;
  t: Textos;
  idioma: Idioma;
  dinero: (c: number) => string;
  /** C-CARGAR-SALDO-GERENTE: la tasa del día de su país, si paga en bolívares. */
  tasa: { tasa: number; fecha: string } | null;
  fondoPropio: { tope: number } | null;
  /** Sube cada vez que se toca «Cargar saldo»: elige «Le transferí fondo» y trae el formulario. */
  cargarVez: number;
  tope: number;
  alAnotar: () => void;
}) {
  const tc = enIdioma(TEXTOS_CARGAR_SALDO, idioma);
  const formulario = `agente-libro-${a.id}`;
  const b = useBorrador({
    formulario,
    cuenta: 'superadmin',
    inicial: {
      concepto: 'fondo',
      monto: '',
      comprobante: '',
      motivo: '',
      enBs: '',
      bolivares: '',
      // C-GERENTE-DOS-CAJAS: a qué caja va y en qué moneda se escribe (vacío: lo de siempre).
      caja: '',
      moneda: '',
      // C-FONDO-PROPIO-GERENTE: vacío = lo transfirió Divoox, con captura.
      origen: '',
      intentoPropio: null as { semilla: string; clave: string } | null,
    },
    almacen: almacenNavegador,
  });
  const v = b.valores;
  const [revisando, setRevisando] = useState(false);
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [captura, setCaptura] = useState<File | null>(null);
  // La constancia se queda en memoria y jamás sustituye la captura de una transferencia.
  const [constancia, setConstancia] = useState<{ foto: File; clave?: string } | null>(null);
  function limpiarArchivos() {
    setCaptura(null);
    setConstancia(null);
  }
  const tarjeta = useRef<HTMLDivElement>(null);
  const primera = useRef<HTMLInputElement>(null);
  // Cada toque a «Cargar saldo» deja elegido «Le transferí fondo» (ajuste durante el render, como
  // recomienda React) y lleva la vista al formulario.
  const [vez, setVez] = useState(0);
  if (vez !== cargarVez) {
    setVez(cargarVez);
    setRevisando(false);
    if (cargarVez && v.concepto !== 'fondo') b.cambiar('concepto', 'fondo');
  }
  useEffect(() => {
    if (!cargarVez) return;
    tarjeta.current?.scrollIntoView?.({ block: 'start' });
    primera.current?.focus();
  }, [cargarVez]);
  // C-GERENTE-DOS-CAJAS (8 dic 2026, Richard): donde hay tasa del día (Venezuela) el Gerente tiene dos
  // cajas: «Para pagar conductores» en bolívares y «Para vender saldo» en dólares. Se elige la caja y
  // la moneda en que se le transfirió; por omisión, bolívares a pagar y dólares a vender.
  const conCajas = (v.concepto === 'fondo' || v.concepto === 'devolucion_fondo') && Boolean(tasa);
  const caja: 'pagar' | 'vender' = conCajas && v.caja !== 'vender' ? 'pagar' : 'vender';
  const monedaCaja = caja === 'pagar' ? 'VES' : 'USD';
  // C-SALDO-VENDER-SIN-CAPTURA (9 dic 2026, Richard): el saldo para vender es digital y lo emite
  // Divoox. Su carga es una recarga directa en dólares: monto y nota, sin comprobante ni captura.
  const recargaDirecta = v.concepto === 'fondo' && caja === 'vender';
  // C-FONDO-PROPIO-GERENTE (23 dic 2026, Richard): en las ciudades autorizadas los bolívares para pagar
  // a los conductores los pone el Gerente de su cuenta. La constancia interna es opcional.
  const conOrigen = Boolean(fondoPropio) && v.concepto === 'fondo' && caja === 'pagar';
  const propio = conOrigen && v.origen === 'propio';
  const moneda =
    conCajas &&
    !propio &&
    v.concepto === 'fondo' &&
    !recargaDirecta &&
    (v.moneda === 'VES' || v.moneda === 'USD')
      ? v.moneda
      : monedaCaja;
  // La clave de la recarga: una por cada «Revisar», para que un doble toque no la anote dos veces.
  const claveRecarga = useRef('');
  const enBs = moneda === 'VES';
  const bolivares = enBs ? aCentavos(v.bolivares) : 0;
  const usdEscrito = enBs ? 0 : aCentavos(v.monto);
  // Lo que entra a la caja, en SU moneda (el servidor lo vuelve a calcular con la tasa vigente).
  const monto =
    caja === 'pagar'
      ? enBs
        ? bolivares
        : tasa
          ? Math.round(usdEscrito * tasa.tasa)
          : 0
      : enBs && tasa
        ? dolaresDeBs(bolivares, tasa.tasa)
        : usdEscrito;
  const enSuMoneda = (c: number) => formatearMonto(c, monedaCaja, idioma);
  const conversion =
    tasa && moneda !== monedaCaja
      ? enBs
        ? textoConversion(idioma, bolivares, tasa.tasa)
        : textoConversionABs(idioma, usdEscrito, tasa.tasa)
      : null;
  async function confirmar() {
    setError('');
    setEnviando(true);
    try {
      let comprobante = recargaDirecta ? claveRecarga.current : v.comprobante;
      let claveConstancia: string | undefined;
      if (propio) {
        // El autoguardado espera medio segundo. Si se cierra la página durante el POST, la clave
        // ya debe estar a salvo. Ante un 409 también se conserva hasta limpiar el borrador.
        const llave = llaveBorrador(formulario, 'superadmin');
        const borrador = JSON.stringify({ ...v, [CAMPOS_BORRADOR]: marcaDeCampos(v, v) });
        almacenNavegador.guardar(llave, borrador);
        if (!v.intentoPropio || almacenNavegador.leer(llave) !== borrador) {
          setRevisando(false);
          setError(t.sinBorrador);
          return;
        }
        comprobante = v.intentoPropio.clave;
        if (constancia) {
          claveConstancia = constancia.clave;
          if (!claveConstancia) {
            const subida = await api.subirArchivo<{ captura: string }>(
              constancia.foto,
              `/datos/admin/agentes/${a.id}/captura?constancia=1`,
            );
            if (!esClaveConstancia(subida?.captura)) throw new ErrorApi(tc.errorConstancia, 422);
            claveConstancia = subida.captura;
            setConstancia({ ...constancia, clave: claveConstancia });
          }
        }
      }
      let archivo: string | undefined;
      if (captura && v.concepto === 'fondo' && !recargaDirecta && !propio) {
        const subida = await api.subirArchivo<{ captura: string }>(
          captura,
          `/datos/admin/agentes/${a.id}/captura`,
        );
        if (reservadaParaConstancia(subida.captura)) throw new ErrorApi(tc.constanciaNoEsPago, 422);
        archivo = subida.captura;
      }
      const r = await pedir<{ esperaFirma?: boolean }>(
        'POST',
        `/datos/admin/agentes/${a.id}/libro`,
        {
          concepto: v.concepto,
          ...(conCajas ? { caja } : {}),
          ...(enBs ? { bolivares } : { monto: usdEscrito }),
          ...(propio ? { origen: 'propio' } : {}),
          comprobante,
          motivo: v.motivo,
          ...(archivo ? { captura: archivo } : {}),
          ...(claveConstancia ? { constancia: claveConstancia } : {}),
        },
      );
      await b.limpiar();
      limpiarArchivos();
      setRevisando(false);
      // C-AGENTE-DOBLE-FIRMA: un fondo grande queda esperando la firma de otra persona.
      if (r.esperaFirma) setError(textosExtra(idioma).esperaFirma);
      alAnotar();
    } catch (x) {
      setRevisando(false);
      setError(mensaje(x));
    } finally {
      setEnviando(false);
    }
  }
  return (
    <div className="flex-tarjeta" data-testid="agente-libro" ref={tarjeta}>
      <h3>{cargarVez ? tc.cargar : t.anotar}</h3>
      <p className="pista">{t.topes(dinero(tope))}</p>
      <AvisoBorrador
        visible={b.recuperado}
        idioma={idioma}
        empezar={() => {
          if (enviando) return;
          setRevisando(false);
          limpiarArchivos();
          void b.empezarDeNuevo();
        }}
      />
      {revisando ? (
        <>
          <p data-testid="agente-libro-confirmar">
            {t.confirmarTexto(
              recargaDirecta
                ? `${tc.recarga} · ${tc.cajas.vender}`
                : propio
                  ? `${constancia ? tc.fondoConConstancia : tc.fondoPropio} · ${tc.cajas.pagar}`
                  : conCajas
                    ? `${t.conceptos[v.concepto] ?? v.concepto} · ${caja === 'pagar' ? tc.cajas.pagar : tc.cajas.vender}`
                    : (t.conceptos[v.concepto] ?? v.concepto),
              enSuMoneda(monto),
              a.nombre,
            )}
          </p>
          {conversion ? (
            <p className="pista" data-testid="agente-libro-conversion-confirmar">
              {conversion}
            </p>
          ) : null}
          <div className="fila-botones">
            <button
              type="button"
              className="boton exito"
              disabled={enviando}
              onClick={() => void confirmar()}
            >
              {t.confirmar}
            </button>
            <button
              type="button"
              className="boton secundario"
              disabled={enviando}
              onClick={() => setRevisando(false)}
            >
              {t.volver}
            </button>
          </div>
        </>
      ) : (
        <form
          className="formulario"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            setError('');
            if (monto <= 0) return setError(t.monto);
            if (recargaDirecta) {
              claveRecarga.current = `RECARGA-${nuevaClave()}`;
              return setRevisando(true);
            }
            if (propio) {
              if (fondoPropio && monto > fondoPropio.tope)
                return setError(tc.pasaTopePropio(enSuMoneda(fondoPropio.tope)));
              if (v.motivo.trim().length < 3) return setError(tc.faltaNota);
              // C-FONDO-PROPIO-GERENTE: una semilla por borrador y una clave por carga, incluso si
              // se edita y se vuelve al monto y nota originales. No guardamos otra copia de la nota.
              const semilla = v.intentoPropio?.semilla || nuevaClave();
              const datos = JSON.stringify([semilla, a.id, v.origen, bolivares, v.motivo.trim()]);
              // sha256Texto recibe ASCII. La clave debe caber en los 60 caracteres del comprobante.
              const clave = `PROPIO-${sha256Texto(encodeURIComponent(datos)).slice(0, 32).toUpperCase()}`;
              b.cambiar('intentoPropio', { semilla, clave });
              return setRevisando(true);
            }
            if (v.comprobante.trim().length < 3) return setError(t.comprobante);
            if (reservadaParaConstancia(v.comprobante)) return setError(tc.constanciaNoEsPago);
            // C-CAJA-GERENTE: el dinero que sí sale (fondo para pagar conductores) lleva su captura.
            if (v.concepto === 'fondo' && !captura) return setError(tc.faltaCaptura);
            setRevisando(true);
          }}
        >
          <label className="campo">
            {t.concepto}
            <select
              value={v.concepto}
              onChange={(e) => {
                limpiarArchivos();
                b.cambiar('concepto', e.target.value);
              }}
            >
              {Object.entries(t.conceptos).map(([clave, nombre]) => (
                <option key={clave} value={clave}>
                  {clave === 'fondo' && propio ? tc.cargarFondo : nombre}
                </option>
              ))}
            </select>
          </label>
          {conCajas ? (
            <label className="campo">
              {tc.caja}
              <select
                value={caja}
                data-testid="agente-libro-caja"
                onChange={(e) => {
                  limpiarArchivos();
                  b.cambiar('caja', e.target.value);
                  // Cambiar de caja vuelve a su moneda de siempre.
                  b.cambiar('moneda', '');
                }}
              >
                <option value="pagar">{tc.cajas.pagar}</option>
                <option value="vender">{tc.cajas.vender}</option>
              </select>
            </label>
          ) : null}
          {recargaDirecta ? (
            <p className="pista" data-testid="agente-libro-recarga">
              {tc.recargaAyuda}
            </p>
          ) : null}
          {conOrigen && fondoPropio ? (
            <QuienPoneElDinero
              idioma={idioma}
              propio={propio}
              tope={fondoPropio.tope}
              alElegir={(o) => {
                limpiarArchivos();
                b.cambiar('origen', o);
              }}
            />
          ) : null}
          {conCajas && v.concepto === 'fondo' && !recargaDirecta && !propio ? (
            <label className="campo">
              {tc.moneda}
              <select
                value={moneda}
                data-testid="agente-libro-moneda"
                onChange={(e) => b.cambiar('moneda', e.target.value)}
              >
                <option value="VES">{tc.monedas.VES}</option>
                <option value="USD">{tc.monedas.USD}</option>
              </select>
            </label>
          ) : null}
          {enBs ? (
            <>
              <label className="campo">
                {tc.bolivares}
                <input
                  ref={primera}
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="0.01"
                  data-testid="agente-libro-bolivares"
                  value={v.bolivares}
                  onChange={(e) => b.cambiar('bolivares', e.target.value)}
                />
              </label>
              {conversion && tasa ? (
                <p className="pista" role="status" data-testid="agente-libro-conversion">
                  {bolivares > 0 ? conversion : tc.tasaDe(tasa.fecha)}
                </p>
              ) : null}
            </>
          ) : (
            <>
              <label className="campo">
                {conCajas ? tc.dolares : t.monto}
                <input
                  ref={primera}
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="0.01"
                  data-testid="agente-libro-monto"
                  value={v.monto}
                  onChange={(e) => b.cambiar('monto', e.target.value)}
                />
              </label>
              {conversion && tasa ? (
                <p className="pista" role="status" data-testid="agente-libro-conversion">
                  {usdEscrito > 0 ? conversion : tc.tasaDe(tasa.fecha)}
                </p>
              ) : null}
            </>
          )}
          {recargaDirecta || propio ? null : (
            <label className="campo">
              {enBs ? tc.comprobanteBs : t.comprobante}
              <input
                value={v.comprobante}
                onChange={(e) => b.cambiar('comprobante', e.target.value)}
              />
            </label>
          )}
          {propio ? (
            <div className="campo">
              <label>
                {tc.constancia}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  data-testid="agente-libro-constancia"
                  onChange={(e) => {
                    const foto = e.target.files?.[0];
                    setConstancia(foto ? { foto } : null);
                  }}
                />
              </label>
              <BotonCamara
                idioma={idioma}
                alTomar={(foto) => setConstancia({ foto })}
                alFallar={setError}
              />
              {constancia ? <span className="pista">{tc.constanciaLista}</span> : null}
            </div>
          ) : null}
          {v.concepto === 'fondo' && !recargaDirecta && !propio ? (
            <label className="campo">
              {tc.captura}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                data-testid="agente-libro-captura"
                onChange={(e) => setCaptura(e.target.files?.[0] ?? null)}
              />
              <BotonCamara idioma={idioma} alTomar={setCaptura} alFallar={setError} />
              {captura ? <span className="pista">{tc.capturaLista}</span> : null}
            </label>
          ) : null}
          <label className="campo">
            {propio ? tc.notaPropia : t.motivo}
            {/* El servidor acepta 120 letras: la casilla no deja pasar de ahí (sin aviso en inglés). */}
            <input
              value={v.motivo}
              maxLength={120}
              onChange={(e) => b.cambiar('motivo', e.target.value)}
            />
          </label>
          <div className="fila-botones">
            <button type="submit" className="boton">
              {t.revisar}
            </button>
          </div>
        </form>
      )}
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
