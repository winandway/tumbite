import { PuertaCiudad } from './PuertaCiudad';
import { PuertaCelular } from './PuertaCelular';
import { PuertaCorreoWeb } from './PuertaCorreoWeb';
import { EnVivo } from './EnVivo';
import { OperacionCiudad } from './OperacionCiudad';
import { CuentasTrabadas } from './CuentasTrabadas';
import { SuperCasos } from './Casos';
import { useCasosPendientes } from './casosPendientes';
import { RUTAS_RESUMEN, borrarGuardados, esPortadaPanel, fijarDueno, precargar } from './precarga';
import { AvisosWebPanel, darDeBajaAlSalir } from './AvisosWebPanel';
import { Flota } from './Flota';
import { BarraNegocio, MisRestaurantes } from './MisRestaurantes';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AyudaInterna } from './AyudaInterna';
import { BaseAyudaInterna } from './AyudaAqui';
import { RUTA_VISTA_APP, esVistaDeApp } from './vistaApp';
import { Armazon, type CampanaArmazon, SesionArmazon } from './armazon/Armazon';
import { guardarVisto } from './armazon/Campana';
import { AccesoAlarma, ProveedorAvisosEnVivo } from './avisosEnVivo';
import { EVENTO_CAMBIO } from './sonarEvento';
import {
  type AvisoServidor,
  avisosDelRestaurante,
  avisosDelSuperadmin,
} from './armazon/avisosCampana';
import { EncabezadoPagina, Metricas, TarjetaMetrica } from './armazon/Piezas';
import {
  conPendientes,
  filtrosPendientes,
  gruposAdmin,
  gruposCuenta,
  gruposRestaurante,
  IconoDe,
  type PendienteItem,
  titulosGrupo,
} from './armazon/menus';

type PendienteMenu = { clave: string } & PendienteItem;
import {
  MARCA,
  PATRON_ID_FICHA,
  type Usuario,
  almacenNavegador,
  borrarBorradoresDe,
  enIdioma,
  type Idioma,
  entornoDeHost,
  llevaABaseAdmin,
} from '@tumbite/compartido';
import { Enlace } from '../Enlace';
import { SelectorIdioma } from '../SelectorIdioma';
import { useIdioma } from '../usarIdioma';
import { Acceso } from './Acceso';
import { Configuracion } from './Configuracion';
import { api } from './api';
import { TEXTOS_PANEL } from './textos';
import { MiRestaurante } from './MiRestaurante';
import { Menu } from './Menu';
import { Productos } from './Productos';
import { AdminRestaurantes } from './AdminRestaurantes';
import { TabuladorGerente } from './TabuladorGerente';
import { DatosEquipoGerente } from './DatosEquipoGerente';
import { AdminDinero } from './AdminDinero';
import { Resenas } from './Resenas';
import { Anuncios } from './Anuncios';
import { Promociones } from './Promociones';
import { Equipo } from './Equipo';
import { Billetera } from './Billetera';
import { RecargarPagoMovil } from './RecargarPagoMovil';
import { Regalos } from './Regalos';
import { Pedidos } from './Pedidos';
import { AdminEspera, AdminZonas } from './AdminZonas';
import { SuperFranquicias, SuperResumen, SuperTickets } from './Superadmin';
import { PanelFranquicia } from './PanelFranquicia';
import { PanelEmpresa } from '../../../flex/src/pantallas/PanelEmpresa';
import { TableroRestaurante } from './TableroRestaurante';
import { MiEmpresa } from './MiEmpresa';
import { SuperKyc } from './SuperKyc';
import { ConfiguracionVerificaciones } from './ConfiguracionVerificaciones';
import { SuperBandeja } from './SuperBandeja';
import { SuperReportes } from './SuperReportes';
import { SuperPedido, SuperPedidos } from './SuperPedido';
import {
  SuperCiudades,
  SuperCliente,
  SuperClientes,
  SuperRepartidor,
  SuperRepartidores,
  SuperRestaurante,
} from './SuperFichas';
import { AyudaBurbuja } from './AyudaBurbuja';
import { ir } from '../ruta';
import { SuperFinanzas } from './SuperFinanzas';
import { FichaEmpresaFlex, SuperEmpresasFlex } from './SuperEmpresasFlex';
import { InvitacionDuenoSinSesion, tokenDueno } from '../../../flex/src/pantallas/InvitacionDueno';
import { useMudanzaAlSitioAparte } from '../../../flex/src/mudanza';
import { SuperEquipo } from './SuperEquipo';
import { SuperAprobaciones } from './SuperAprobaciones';
import { SuperPiloto } from './SuperPiloto';
import { SuperRewards } from './SuperRewards';
import { SuperBanners } from './SuperBanners';
import { SuperGastos } from './SuperGastos';
import { SuperRegalosDivoox } from './SuperRegalosDivoox';
import { SuperSaldoConductores } from './SuperSaldoConductores';
import { SuperSaldoClientes } from './SuperSaldoClientes';
import { SuperAgentes } from './SuperAgentes';
import { SuperRetirosPagoMovil } from './SuperRetirosPagoMovil';
import { SuperReferidosEquipos } from './SuperReferidosEquipos';
import { MiFlotaSocio } from './MiFlotaSocio';
import { SuperGerentesZona } from './SuperGerentesZona';
import { SuperContratos } from './SuperContratos';
import { SuperPermisosGerentes } from './SuperPermisosGerentes';
import { SuperPostulacionesGerente } from './SuperPostulacionesGerente';
import { SuperCampana } from './SuperCampana';
import { Marketing } from './Marketing';
import { AvisosConductores } from './AvisosConductores';
import { SuperEstadoPublico } from './SuperEstadoPublico';
import { SuperCamila } from './SuperCamila';
import { SuperRezagados } from './SuperRezagados';
import { SuperInformes } from './SuperInformes';
import { SuperViajes } from './SuperViajes';
import { AlarmaPanico } from './AlarmaPanico';
import { SuperViajesFijos } from './SuperViajesFijos';
import { SuperViaje } from './SuperViaje';
import { SuperEmbudo } from './SuperEmbudo';
import { CiudadesMunicipios } from './CiudadesMunicipios';
import { SuperEsperaCiudad } from './SuperEsperaCiudad';
import { SuperComisiones } from './SuperComisiones';
import { SuperConfiguracion } from './SuperConfiguracion';
import { ProveedorHorario } from './horario';
import { SuperMoto } from './SuperMoto';
import { SuperCiudad } from './SuperCiudad';
import { pedir } from './api';
import { CABECERA_CELDA } from './celdasPanel';
import { BuscadorSuper } from './BuscadorSuper';
import {
  FranjaSegundoFactor,
  PermisosContexto,
  filtrarMenu,
  useAccesoInterno,
} from './permisosPanel';

/** C-DOMINIO-DIVISIONES: dónde vive el panel de empresas (una lectura pública, sin base). */
const leerSitioFlex = () => pedir<{ sitio: string | null }>('GET', '/datos/v1/flex/sitio');

/**
 * Sección del superadmin según la parte de la dirección después de su base secreta
 * (/panel/control-<id>). Las herramientas de siempre (restaurantes, dinero…) viven también ahí.
 */
/** C-CIUDAD-PRUEBAS: la ciudad de pruebas no aparece en producción. */
const enProduccion = () =>
  entornoDeHost(window.location.host) !== 'pruebas' &&
  entornoDeHost(window.location.host) !== 'local';

/**
 * C-SUPERADMIN-ENLACES (15 nov 2026): las fichas del superadmin aceptan CUALQUIER id de la base
 * (UUID, «zz-vivo-r-…», «vol-p-1»…), con UN solo patrón para todas. Antes cada ficha exigía un UUID
 * de 36 letras y un restaurante con otro id abría «Esta página no existe».
 */
// eslint-disable-next-line security/detect-non-literal-regexp -- patrón fijo del propio código (compartido)
const FICHA = new RegExp(`^/([a-z-]+)/(${PATRON_ID_FICHA})$`);
export const PREFIJOS_FICHA = [
  'orders',
  'pedidos',
  'customers',
  'drivers',
  'restaurants',
  'tickets',
  // C-CASOS-SOPORTE: el detalle de un caso (/cases/C-214).
  'cases',
  'verifications',
  'flexfinance',
  // C-FLEX-ALTA-POR-EQUIPO: la ficha de una empresa de Divoox Flex para el equipo.
  'flex-businesses',
  'team',
  // C-FICHA-OPERACION: la ficha de un viaje de auto, de moto o de un envío.
  'rides',
  // C-POSTULACION-GERENTE: la ficha de una postulación de Gerente de Zona.
  'zone-manager-applications',
] as const;

/** La ficha que corresponde a /<prefijo>/<id>, o null si la dirección no es de una ficha. */
function fichaAdmin(sub: string, base: string, idioma: 'es' | 'en'): React.ReactNode {
  const m = FICHA.exec(sub);
  const id = m?.[2];
  if (!m || !id) return null;
  switch (m[1]) {
    case 'orders':
    case 'pedidos':
      return <SuperPedido base={base} id={id} idioma={idioma} />;
    case 'customers':
      return <SuperCliente base={base} id={id} idioma={idioma} />;
    case 'drivers':
      return <SuperRepartidor base={base} id={id} idioma={idioma} />;
    case 'restaurants':
      return <SuperRestaurante base={base} id={id} idioma={idioma} />;
    case 'tickets':
      return <SuperTickets base={base} idioma={idioma} ticketId={id} />;
    case 'cases':
      return <SuperCasos base={base} idioma={idioma} id={id} />;
    case 'verifications':
      return <SuperKyc base={base} idioma={idioma} id={id} />;
    case 'flexfinance':
      return <SuperFinanzas base={base} idioma={idioma} empresaId={id} />;
    case 'flex-businesses':
      return <FichaEmpresaFlex base={base} id={id} idioma={idioma} />;
    case 'team':
      return <SuperEquipo base={base} idioma={idioma} miId="" personaId={id} />;
    case 'rides':
      return <SuperViaje base={base} id={id} idioma={idioma} />;
    case 'zone-manager-applications':
      return <SuperPostulacionesGerente base={base} idioma={idioma} id={id} />;
    default:
      return null;
  }
}

/** Una dirección vieja que lleva a la nueva sin dejar la vieja en el historial. */
function Redirigir({ a }: { a: string }) {
  useEffect(() => {
    window.history.replaceState(null, '', a);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }, [a]);
  return null;
}

export function seccionAdmin(sub: string, base: string, usuario: Usuario, idioma: 'es' | 'en') {
  if (sub === '') return <SuperResumen base={base} idioma={idioma} />;
  if (sub === '/tickets') return <SuperTickets base={base} idioma={idioma} ticketId={null} />;
  // C-CASOS-SOPORTE: los casos que piden las gerencias, con su número.
  if (sub === '/cases') return <SuperCasos base={base} idioma={idioma} id={null} />;
  // C-AYUDA-INTERNA: la ayuda del equipo («?» de la cabecera), solo bajo la dirección secreta.
  if (sub === '/help' || sub.startsWith('/help/'))
    return <AyudaInterna base={base} sub={sub.slice('/help'.length)} idioma={idioma} />;
  // C-MODERACION: los reportes de mensajes y reseñas.
  if (sub === '/moderation') return <SuperReportes idioma={idioma} />;
  if (sub === '/franchises') return <SuperFranquicias usuario={usuario} idioma={idioma} />;
  if (sub === '/cities') return <SuperCiudades base={base} idioma={idioma} />;
  if (sub === '/verifications') return <SuperKyc base={base} idioma={idioma} id={null} />;
  // C-VERIFICACIONES-BANDEJA: las reglas y el gasto de la comprobación automática, fuera de la bandeja.
  if (sub === '/verifications/settings')
    return <ConfiguracionVerificaciones base={base} idioma={idioma} />;
  if (sub === '/cash') return <SuperBandeja base={base} idioma={idioma} clave={null} />;
  const caso = /^\/cash\/([^/]+)$/.exec(sub);
  if (caso?.[1])
    return <SuperBandeja base={base} idioma={idioma} clave={decodeURIComponent(caso[1])} />;
  if (sub === '/rides') return <SuperViajes base={base} idioma={idioma} />;
  // C-VIAJES-FIJOS: la pestaña «Viajes fijos» del monitoreo de viajes.
  if (sub === '/rides/fixed') return <SuperViajesFijos base={base} idioma={idioma} />;
  // C-HORARIO-EMPLEADO: Configuración del superadmin (Horario; «Equipo interno» se suma aquí).
  if (sub === '/configuration')
    return <SuperConfiguracion idioma={idioma} base={base} miId={usuario.id} />;
  // C-COMISIONES-POR-CIUDAD: los porcentajes de Divoox, dentro de Configuración.
  if (sub === '/configuration/commissions') return <SuperComisiones base={base} idioma={idioma} />;
  // C-GASTOS-ENVIOS: cuánto se gasta en envíos (solo calcula).
  if (sub === '/costs') return <SuperGastos idioma={idioma} />;
  if (sub === '/moto') return <SuperMoto base={base} idioma={idioma} />;
  if (sub === '/team') return <SuperEquipo base={base} idioma={idioma} miId={usuario.id} />;
  if (sub === '/approvals')
    return <SuperAprobaciones idioma={idioma} miId={usuario.id} base={base} />;
  if (sub === '/pilot') return <SuperPiloto idioma={idioma} />;
  // C-CIUDAD-PRUEBAS: solo en el sitio de pruebas y en local (en producción no existe).
  if (sub === '/test-city' && !enProduccion()) return <SuperCiudad idioma={idioma} />;
  if (sub === '/rewards') return <SuperRewards idioma={idioma} />;
  // C-BANNERS: el administrador de banners del inicio de la app.
  if (sub === '/banners') return <SuperBanners idioma={idioma} />;
  // C-CUPON-DIVOOX: crear cupones, presupuesto en vivo, reporte y pago al conductor.
  if (sub === '/gift-codes') return <SuperRegalosDivoox idioma={idioma} />;
  // C-SALDO-CONDUCTOR: conductores por ciudad, carga de saldo y regalo de arranque.
  if (sub === '/driver-balance') return <SuperSaldoConductores idioma={idioma} />;
  // C-SALDO-CLIENTE: el Saldo Divoox de los clientes (buscar, cargar, revisar).
  if (sub === '/customer-balance') return <SuperSaldoClientes idioma={idioma} />;
  // C-AGENTE-DIVOOX: agentes que pagan ganancias en efectivo y venden saldo.
  // C-CARGAR-SALDO-GERENTE: «?cargar=…» (Resumen, buscador) vuelve a abrir el formulario de carga.
  if (sub === '/agents') return <SuperAgentes key={window.location.search} idioma={idioma} />;
  // C-RETIRO-PAGO-MOVIL: todos los retiros por pago móvil, con su captura y lo atrasado en rojo.
  if (sub === '/mobile-payouts') return <SuperRetirosPagoMovil idioma={idioma} />;
  // C-REFERIDOS-EQUIPOS: programas de referidos y equipos con su líder.
  if (sub === '/referrals') return <SuperReferidosEquipos idioma={idioma} />;
  // C-GERENTE-ZONA: un Gerente de Zona por zona; «Equipos de zona» (/lines) se retiró y lleva aquí.
  if (sub === '/zone-managers') return <SuperGerentesZona base={base} idioma={idioma} />;
  // C-CONTRATO-FIRMA: los contratos de zona.
  if (sub === '/contracts') return <SuperContratos idioma={idioma} />;
  // C-PALANCAS-GERENTE: qué ve cada gerente en su panel (un interruptor por permiso).
  if (sub === '/manager-permissions') return <SuperPermisosGerentes idioma={idioma} />;
  if (sub === '/lines') return <Redirigir a={`${base}/zone-managers`} />;
  // C-POSTULACION-GERENTE: las postulaciones de Gerente de Zona (la ficha va por fichaAdmin).
  if (sub === '/zone-manager-applications')
    return <SuperPostulacionesGerente base={base} idioma={idioma} id={null} />;
  // C-CAMILA-BUZON: el buzón de Camila (casos, conversaciones, aprendizaje, líderes y ajustes).
  if (sub === '/camila') return <SuperCamila idioma={idioma} />;
  // C-REZAGADOS: Camila le recuerda su paso a quien se quedó a medio registro (por zona).
  if (sub === '/signup-reminders') return <SuperRezagados base={base} idioma={idioma} />;
  if (sub === '/live') return <EnVivo idioma={idioma} />;
  // C-OPERACION-CIUDAD: la flota de una ciudad ahora.
  if (sub === '/city-operations') return <OperacionCiudad idioma={idioma} />;
  // C-CUENTAS-TRABADAS: quién puede trabajar y no trabaja, con el motivo y su arreglo.
  if (sub === '/stuck-accounts') return <CuentasTrabadas base={base} idioma={idioma} />;
  if (sub === '/reports') return <SuperInformes idioma={idioma} />;
  // C-CAMPANA-PANEL: cómo va la campaña (registros con su origen, aprobados, primer viaje).
  if (sub === '/campaign') return <SuperCampana base={base} idioma={idioma} />;
  // C-RASTRO: el embudo del registro.
  if (sub === '/signups') return <SuperEmbudo idioma={idioma} />;
  // C-REGISTRO-TODO-EL-PAIS: cuántos esperan en cada ciudad sin zona abierta.
  if (sub === '/city-waitlist') return <SuperEsperaCiudad base={base} idioma={idioma} />;
  if (sub === '/cities-catalog') return <CiudadesMunicipios base={base} idioma={idioma} />;
  if (sub === '/marketing') return <Marketing idioma={idioma} />;
  if (sub === '/driver-notices') return <AvisosConductores idioma={idioma} />;
  // C-PAGINA-ESTADO: lo que ve el público en divoox.com/status.
  if (sub === '/public-status') return <SuperEstadoPublico idioma={idioma} />;
  if (sub === '/flexfinance') return <SuperFinanzas base={base} idioma={idioma} empresaId={null} />;
  if (sub === '/flex-businesses') return <SuperEmpresasFlex base={base} idioma={idioma} />;
  if (sub === '/drivers') return <SuperRepartidores base={base} idioma={idioma} />;
  if (sub === '/customers') return <SuperClientes base={base} idioma={idioma} />;
  if (sub === '/restaurants') return <AdminRestaurantes idioma={idioma} base={base} />;
  if (sub === '/orders') return <SuperPedidos base={base} idioma={idioma} />;
  return fichaAdmin(sub, base, idioma) ?? seccion(`/panel${sub}`, usuario, idioma);
}

function seccion(ruta: string, usuario: Usuario, idioma: 'es' | 'en'): React.ReactNode {
  if (usuario.rol === 'restaurante') {
    if (ruta === '/panel/restaurant') return <MiRestaurante usuario={usuario} idioma={idioma} />;
    if (ruta === '/panel/menu') return <Menu usuario={usuario} idioma={idioma} />;
    if (ruta === '/panel/products') return <Productos idioma={idioma} />;
    if (ruta === '/panel/company') return <MiEmpresa usuario={usuario} idioma={idioma} />;
    if (ruta === '/panel/earnings') return <Billetera usuario={usuario} idioma={idioma} />;
    if (ruta === '/panel/gifts') return <Regalos usuario={usuario} idioma={idioma} />;
    if (ruta === '/panel/reviews') return <Resenas idioma={idioma} />;
    if (ruta === '/panel/ads') return <Anuncios usuario={usuario} idioma={idioma} />;
    if (ruta === '/panel/promotions') return <Promociones usuario={usuario} idioma={idioma} />;
    if (ruta === '/panel/team') return <Equipo idioma={idioma} />;
    if (ruta === '/panel/fleet') return <Flota idioma={idioma} />;
    if (ruta === '/panel/orders')
      return (
        <>
          {/* C-AVISOS-WEB: avisos del navegador también en la computadora del restaurante. */}
          <AvisosWebPanel usuario={usuario} idioma={idioma} />
          <Pedidos idioma={idioma} />
        </>
      );
  }
  if (usuario.rol === 'admin') {
    if (ruta === '/panel/restaurants') return <AdminRestaurantes idioma={idioma} />;
    if (ruta === '/panel/money') return <AdminDinero usuario={usuario} idioma={idioma} />;
    if (ruta === '/panel/zones') return <AdminZonas usuario={usuario} idioma={idioma} />;
    if (ruta === '/panel/waitlist') return <AdminEspera idioma={idioma} />;
  }
  return null;
}

type Estado = { cargando: true } | { cargando: false; usuario: Usuario | null };

export function PanelApp({ ruta }: { ruta: string }) {
  const [idioma, cambiarLocal] = useIdioma();
  const t = enIdioma(TEXTOS_PANEL, idioma);
  const [estado, setEstado] = useState<Estado>({ cargando: true });
  // C-AVISOS-IDIOMA: con sesión, el idioma elegido también va a la cuenta: los avisos del navegador,
  // los correos y los SMS salen en ese idioma.
  const conSesion = !estado.cargando && Boolean(estado.usuario);
  const cambiar = useCallback(
    (i: Idioma) => {
      cambiarLocal(i);
      if (conSesion)
        void pedir('PUT', '/datos/cuentas/idioma', { idioma: i }).catch(() => undefined);
    },
    [cambiarLocal, conSesion],
  );

  useEffect(() => {
    api
      .yo()
      .then((r) => setEstado({ cargando: false, usuario: r.usuario }))
      .catch(() => setEstado({ cargando: false, usuario: null }));
  }, []);

  async function borrarCuenta(usuario: Usuario) {
    try {
      await borrarBorradoresDe(almacenNavegador, usuario.id);
      window.location.href = '/';
    } catch (e) {
      window.alert(e instanceof Error ? e.message : String(e));
    }
  }

  async function salir(usuario: Usuario) {
    // C-AVISOS-WEB: primero este navegador deja de recibir los avisos de la cuenta (tope de 3 s).
    await darDeBajaAlSalir();
    try {
      await api.salir();
    } catch (e) {
      console.warn('salir: el servidor no respondió, se sale igual', e);
    }
    await borrarBorradoresDe(almacenNavegador, usuario.id);
    borrarGuardados();
    window.location.href = '/panel'; // carga completa: nada queda de la sesión anterior
  }

  const usuario = estado.cargando ? null : estado.usuario;

  // Dirección secreta del superadmin: solo el servidor la sabe y solo se la dice a un admin.
  const [baseAdmin, setBaseAdmin] = useState<string | null>(null);
  const [miFranquicia, setMiFranquicia] = useState<string | null>(null);
  // C-TABULADOR-SERVIDOR: el Gerente de Zona ve «Tabulador de mi zona» (solo si es Gerente hoy).
  const [conTabulador, setConTabulador] = useState(false);
  const [esGerenteZona, setEsGerenteZona] = useState(false);
  // C-SOCIO-FLOTA: el Socio de Flota ve «Mi flota» (solo si su cuenta está unida a una flota).
  const [esSocioFlota, setEsSocioFlota] = useState(false);
  useEffect(() => {
    if (!usuario) return;
    fijarDueno(usuario.id);
    if (usuario.rol === 'admin' && esPortadaPanel(window.location.pathname))
      // C-RESUMEN-RAPIDO: los números del Resumen salen a la vez que la ruta privada, no después.
      for (const r of RUTAS_RESUMEN) precargar(r);
    if (usuario.rol === 'admin')
      // C-PANEL-SIN-RECHAZO-SUELTO (16 nov 2026): sin red, la ruta del superadmin no deja un error
      // sin atrapar (rompía la verificación del principal de forma intermitente); se queda en /panel.
      void pedir<{ ruta: string | null }>('GET', '/datos/admin/ruta')
        .then((r) => setBaseAdmin(r.ruta ? `/panel/${r.ruta}` : '/panel'))
        .catch((e: unknown) => console.warn('panel: no se pudo leer la ruta del superadmin', e));
    else {
      void pedir<{ ruta: string | null }>('GET', '/datos/mi-franquicia')
        .then((r) => setMiFranquicia(r.ruta ? `/panel/${r.ruta}` : null))
        .catch(() => setMiFranquicia(null));
      if (usuario.rol !== 'restaurante')
        void pedir<{ zonas: { fleetPartner?: boolean }[] }>('GET', '/datos/gerente-zona/tabulador')
          .then((r) => {
            setConTabulador(r.zonas.length > 0);
            setEsGerenteZona(r.zonas.some((z) => !z.fleetPartner));
          })
          .catch(() => {
            setEsGerenteZona(false);
            setConTabulador(false);
          });
      if (usuario.rol !== 'restaurante')
        void pedir<{ socio: unknown }>('GET', '/datos/socio-flota/mi-flota')
          .then((r) => setEsSocioFlota(Boolean(r.socio)))
          .catch(() => setEsSocioFlota(false));
    }
  }, [usuario]);
  // C-FLOTA-PROPIA / C-SOLO-LO-TERMINADO: «Mis repartidores» solo aparece donde ya se puede usar.
  const [flotaDisponible, setFlotaDisponible] = useState(false);
  useEffect(() => {
    if (usuario?.rol !== 'restaurante') return;
    void pedir<{ disponible?: boolean }>('GET', '/datos/mi-restaurante/flota')
      .then((r) => setFlotaDisponible(r?.disponible === true))
      .catch(() => setFlotaDisponible(false));
  }, [usuario]);
  // C-MERCHANT-PALABRAS: el tipo de negocio decide si el menú dice «Menú» o «Catálogo».
  const [tipoComercio, setTipoComercio] = useState<string | undefined>(undefined);
  useEffect(() => {
    if (usuario?.rol !== 'restaurante') return;
    const leerTipo = () =>
      void pedir<{ restaurante: { tipoComercio?: string } | null }>('GET', '/datos/mi-restaurante')
        .then((r) =>
          setTipoComercio(
            r.restaurante ? (r.restaurante.tipoComercio ?? 'restaurante') : undefined,
          ),
        )
        .catch(() => setTipoComercio(undefined));
    leerTipo();
    // Al guardar «Mi comercio» con otro tipo, el menú cambia enseguida.
    window.addEventListener('divoox:tipo-comercio', leerTipo);
    return () => window.removeEventListener('divoox:tipo-comercio', leerTipo);
  }, [usuario]);
  // El admin siempre trabaja bajo su dirección secreta: /panel y las rutas viejas lo llevan ahí.
  useEffect(() => {
    if (!baseAdmin || baseAdmin === '/panel') return;
    if (ruta === '/panel') ir(baseAdmin);
    // C-VERIFICACIONES-EN-VIVO / C-CAMILA-ENLACES-RICHARD: un enlace corto (/panel/zones, el del correo
    // /panel/verifications/<id>…) lleva a esa pantalla bajo la dirección secreta, que nunca va escrita.
    else if (llevaABaseAdmin(ruta)) ir(`${baseAdmin}${ruta.slice('/panel'.length)}`);
  }, [baseAdmin, ruta]);

  const esControl = ruta.startsWith('/panel/control-');
  const esFranquicia = ruta.startsWith('/panel/franchise-');
  // Divoox Flex (empresas de paquetería): cualquier cuenta con sesión; el servidor decide qué ve.
  const esFlex = ruta === '/panel/business' || ruta.startsWith('/panel/business/');
  // C-DOMINIO-DIVISIONES: con el sitio aparte encendido, la empresa se muda a flex.divoox.com.
  useMudanzaAlSitioAparte(esFlex, leerSitioFlex);
  const esAdmin = usuario?.rol === 'admin';
  const esRestaurante = usuario?.rol === 'restaurante';
  const raizAdmin = esAdmin && baseAdmin ? baseAdmin : '/panel';
  // C-PERMISOS-FINOS: los permisos efectivos de quien entró (una lectura por sesión del panel).
  const permisos = useAccesoInterno(esAdmin);
  // C-PANEL-ARMAZON: el menú de cada rol, en grupos y con su ícono (armazon/menus.ts).
  const grupos = !usuario
    ? []
    : esAdmin
      ? filtrarMenu(gruposAdmin(t, idioma, raizAdmin, ruta, !enProduccion()), permisos.puedeVer)
      : esRestaurante
        ? gruposRestaurante(t, idioma, ruta, flotaDisponible, tipoComercio)
        : gruposCuenta(t, idioma, ruta, miFranquicia, esGerenteZona, esSocioFlota, conTabulador);

  // C-CAMPANA-SE-VACIA: la campana (lo que llegó y si ya lo vio, guardado por cuenta en el servidor).
  const [campanaCruda, setCampanaCruda] = useState<AvisoServidor[]>([]);
  // C-AVISOS-MENU / C-CONTADORES-DE-TAREA: lo que espera una acción en cada sección del menú.
  const [pendientesMenu, setPendientesMenu] = useState<PendienteMenu[]>([]);
  const ultimaLectura = useRef(0);
  useEffect(() => {
    if (!usuario || (!esAdmin && !esRestaurante)) return;
    const leer = () => {
      if (document.visibilityState === 'hidden') return;
      // Al cambiar de sección se vuelve a mirar (así el número baja al hacer la tarea), como mucho cada 10 s.
      if (Date.now() - ultimaLectura.current < 10_000) return;
      ultimaLectura.current = Date.now();
      // C-COLAS-DE-TODOS-LOS-ESTADOS: el equipo cuenta lo de la central y lo de cada estado encendido.
      void pedir<{ campana?: { avisos: AvisoServidor[] }; menu?: PendienteMenu[] }>(
        'GET',
        '/datos/panel/avisos',
        undefined,
        esAdmin ? { cabeceras: { [CABECERA_CELDA]: 'TODAS' } } : undefined,
      )
        .then((r) => {
          setCampanaCruda(r.campana?.avisos ?? []);
          setPendientesMenu(r.menu ?? []);
        })
        .catch((e: unknown) => console.warn('avisos del panel: no se pudieron leer', e));
    };
    leer();
    // Una lectura chica cada 30 s y solo con la pestaña a la vista (mirar no escribe nada).
    const reloj = window.setInterval(leer, 30_000);
    // C-VERIFICACIONES-EN-VIVO: si la marca de verificaciones cambió, la campana y el menú enseguida.
    const alCambiar = () => {
      ultimaLectura.current = 0;
      leer();
    };
    window.addEventListener(EVENTO_CAMBIO, alCambiar);
    return () => {
      window.clearInterval(reloj);
      window.removeEventListener(EVENTO_CAMBIO, alCambiar);
    };
  }, [usuario, esAdmin, esRestaurante, ruta]);
  // C-CASOS-SOPORTE-ALARMA: el número de «Casos» y su rojo se cuentan aquí con la lista de abiertos.
  const casosPendientes = useCasosPendientes(esAdmin && permisos.puedeVer('tickets.ver'));
  const gruposConAvisos = conPendientes(
    esAdmin || esRestaurante ? conPendientes(grupos, pendientesMenu, filtrosPendientes) : grupos,
    casosPendientes,
  );
  const campana: CampanaArmazon = {
    avisos: esAdmin
      ? avisosDelSuperadmin(campanaCruda, raizAdmin, idioma)
      : avisosDelRestaurante(campanaCruda, idioma),
    // Solo el gesto de abrirla con algo nuevo escribe (una fila): «visto hasta» para esta cuenta.
    alAbrir: (hasta) => guardarVisto(esAdmin ? 'superadmin' : 'restaurante', hasta),
  };

  const sesion = useMemo(
    () => ({
      usuario,
      idioma,
      cambiar,
      salir: () => {
        if (usuario) void salir(usuario);
      },
    }),
    [usuario, idioma, cambiar],
  );

  // C-IPHONE-SOLO-VIAJES: la configuración abierta desde una app, sin menú ni enlaces a otras partes.
  const vistaApp = esVistaDeApp(ruta, window.location.search);
  const configuracion = usuario ? (
    <Configuracion
      usuario={usuario}
      sinCumple={vistaApp}
      idioma={idioma}
      alCambiar={(u) => setEstado({ cargando: false, usuario: u })}
      alBorrar={
        vistaApp
          ? async () => {
              await borrarBorradoresDe(almacenNavegador, usuario.id);
              // Sin salir a la portada del sitio: queda en esta misma vista, que pide volver a la app.
              window.location.href = `${RUTA_VISTA_APP}?vista=app`;
            }
          : () => borrarCuenta(usuario)
      }
      // En la vista de app la sesión se cierra en la app, no aquí.
      alSalir={vistaApp ? undefined : () => salir(usuario)}
    />
  ) : null;

  // La dirección del superadmin no existe para nadie más (ni siquiera muestra el login).
  if (
    esControl &&
    !estado.cargando &&
    (usuario?.rol !== 'admin' || (baseAdmin && !ruta.startsWith(baseAdmin)))
  )
    return (
      <div className="pagina">
        <main className="contenido">
          <h1>{t.noExiste}</h1>
          <Enlace a="/">{t.alInicio}</Enlace>
        </main>
      </div>
    );

  // C-IPHONE-SOLO-VIAJES: en la vista de app, sin sesión no hay cabecera, acceso ni enlaces.
  if (vistaApp && (estado.cargando || !usuario))
    return (
      <div className="pagina panel" data-vista="app">
        <main className="contenido" data-testid="ajustes-sin-menu">
          <p role={estado.cargando ? undefined : 'alert'}>
            {estado.cargando ? t.cargando : t.vistaAppSinSesion}
          </p>
        </main>
      </div>
    );

  // Sin sesión (o mientras se sabe): la cabecera sencilla con el logo y el idioma.
  if (estado.cargando || !usuario)
    return (
      <div className="pagina panel">
        <header className="cabecera">
          <Enlace a="/" className="logo">
            <img
              className="logo-marca"
              src="/marca/divoox-logo.svg"
              alt={MARCA.nombre}
              width={138}
              height={34}
            />
          </Enlace>
          <div className="cabecera-derecha">
            <SelectorIdioma idioma={idioma} cambiar={cambiar} />
          </div>
        </header>
        {estado.cargando ? (
          <main className="contenido">
            <p>{t.cargando}</p>
          </main>
        ) : (
          (() => {
            const alEntrar = (u: Usuario) => setEstado({ cargando: false, usuario: u });
            // C-FLEX-ALTA-POR-EQUIPO: el dueño invitado ve qué empresa le entregan y crea su cuenta.
            const token = tokenDueno(ruta);
            return token ? (
              <InvitacionDuenoSinSesion token={token} idioma={idioma} alEntrar={alEntrar} />
            ) : (
              <Acceso
                idioma={idioma}
                tipo={esFlex ? 'empresa' : 'restaurante'}
                alEntrar={alEntrar}
              />
            );
          })()
        )}
      </div>
    );

  let contenido: React.ReactNode;
  if (esFlex)
    // Divoox Flex arma su propio menú (depende de la empresa): usa el mismo armazón, en azul.
    return (
      <SesionArmazon.Provider value={sesion}>
        <div className="pagina panel">
          {/* C-CODIGO-LLEGA: la cuenta de empresa también confirma su celular en la web. */}
          {/* C-FLEX-ALTA-POR-EQUIPO: aceptar la propiedad va antes de la puerta (confirma el correo). */}
          {tokenDueno(ruta) ? (
            <PanelEmpresa ruta={ruta} idioma={idioma} />
          ) : (
            <PuertaCelular activa idioma={idioma}>
              <PanelEmpresa ruta={ruta} idioma={idioma} />
            </PuertaCelular>
          )}
          {esRestaurante && <AyudaBurbuja idioma={idioma} />}
        </div>
      </SesionArmazon.Provider>
    );
  if (esFranquicia) {
    const g = titulosGrupo(idioma);
    return (
      <SesionArmazon.Provider value={sesion}>
        <div className="pagina panel">
          <Armazon
            grupos={[
              {
                titulo: g.operacion,
                items: [{ clave: 'inicio', texto: t.menuAdmin.inicio, a: ruta, activo: true }],
              },
              {
                titulo: g.ajustes,
                items: [{ clave: 'settings', texto: t.configuracion, a: '/panel/settings' }],
              },
            ]}
            volver={
              esAdmin && baseAdmin
                ? { texto: t.volverSuperadmin, a: `${baseAdmin}/franchises` }
                : undefined
            }
          >
            <PanelFranquicia ruta={ruta.slice('/panel/'.length)} idioma={idioma} />
          </Armazon>
          {esRestaurante && <AyudaBurbuja idioma={idioma} />}
        </div>
      </SesionArmazon.Provider>
    );
  }
  if (ruta === '/panel/settings') contenido = configuracion;
  else if (!esAdmin && !esRestaurante && ruta === '/panel/zone-prices')
    contenido = <TabuladorGerente idioma={idioma} />;
  else if (!esAdmin && !esRestaurante && esSocioFlota && ruta === '/panel/fleet')
    contenido = <MiFlotaSocio idioma={idioma} />;
  else if (!esAdmin && !esRestaurante && ruta === '/panel/team-details')
    contenido = <DatosEquipoGerente idioma={idioma} nombre={usuario.nombre} />;
  else if (usuario.rol === 'repartidor' && ruta === '/panel/top-up')
    // C-RECARGA-PAGO-MOVIL: «Ya pagué» por pago móvil desde la web (divoox.com/panel/top-up).
    contenido = <RecargarPagoMovil idioma={idioma} />;
  else if (usuario.rol === 'repartidor' && ruta === '/panel/earnings')
    // C-ALTA-COBROS-DENTRO: Driver abre aquí sus cobros (puente con la sesión ya iniciada).
    contenido = <Billetera usuario={usuario} idioma={idioma} />;
  else if (!esAdmin && !esRestaurante)
    contenido = (
      <section className="super">
        <EncabezadoPagina
          titulo={`${t.hola}, ${usuario.nombre.split(' ')[0] ?? ''}`}
          detalle={t.soloEquipo}
        />
        <Metricas>
          <li className="pd-metrica">
            <a className="pd-metrica-enlace" href="/app/">
              <TarjetaMetricaCuerpo icono="app" etiqueta={t.irApp} detalle={t.irAppAyuda} />
            </a>
          </li>
          {miFranquicia ? (
            <TarjetaMetrica
              icono="franchise"
              etiqueta={t.miFranquicia}
              valor=""
              detalle={t.miFranquiciaAyuda}
              a={miFranquicia}
            />
          ) : null}
          {esSocioFlota ? (
            <TarjetaMetrica
              icono="myfleet"
              etiqueta={t.miFlota}
              valor=""
              detalle={t.miFlotaAyuda}
              a="/panel/fleet"
            />
          ) : null}
          {conTabulador ? (
            <TarjetaMetrica
              icono="rides"
              etiqueta={t.tabuladorZona}
              valor=""
              detalle={t.tabuladorZonaAyuda}
              a="/panel/zone-prices"
            />
          ) : null}
          {esGerenteZona ? (
            <TarjetaMetrica
              icono="myteam"
              etiqueta={t.datosEquipo}
              valor=""
              detalle={t.datosEquipoAyuda}
              a="/panel/team-details"
            />
          ) : null}
          <TarjetaMetrica
            icono="flex"
            tono="logistica"
            etiqueta={t.flex}
            valor=""
            detalle={t.flexLema}
            a="/panel/business"
          />
          <TarjetaMetrica
            icono="settings"
            etiqueta={t.configuracion}
            valor=""
            detalle={t.configuracionAyuda}
            a="/panel/settings"
          />
        </Metricas>
        {/* C-CUENTA-UNICA-RESTAURANTE: sus restaurantes y «Registrar mi restaurante». */}
        <MisRestaurantes idioma={idioma} />
      </section>
    );
  else
    contenido =
      (esAdmin && baseAdmin && ruta.startsWith(baseAdmin)
        ? seccionAdmin(ruta.slice(baseAdmin.length), baseAdmin, usuario, idioma)
        : seccion(ruta, usuario, idioma)) ??
      (ruta === '/panel' && esRestaurante ? (
        <TableroRestaurante nombre={usuario.nombre.split(' ')[0] ?? ''} idioma={idioma} />
      ) : ruta === '/panel' ? (
        <EncabezadoPagina
          titulo={`${t.hola}, ${usuario.nombre.split(' ')[0] ?? ''}`}
          detalle={t.bienvenidaAdmin}
        />
      ) : (
        <p role="alert">{t.noExiste}</p>
      ));
  // C-CUENTA-UNICA-RESTAURANTE: la persona dueña ve con cuál de sus restaurantes trabaja.
  if (esRestaurante)
    contenido = (
      <>
        <BarraNegocio idioma={idioma} />
        {contenido}
      </>
    );
  // C-SIN-CIUDAD-NO-EXISTE: la cuenta de cliente, conductor o negocio sin ciudad no pasa sin elegirla.
  if (!esAdmin)
    contenido = (
      <PuertaCiudad activa negocio={esRestaurante} idioma={idioma}>
        {contenido}
      </PuertaCiudad>
    );
  // C-COMERCIO-CONTACTOS (21 dic 2026, Richard): el comercio confirma también su correo (después del
  // celular, que pide la puerta de abajo). Cada cuenta arma su puerta de nuevo (key).
  if (esRestaurante)
    contenido = (
      <PuertaCorreoWeb key={`correo-${usuario?.id ?? ''}`} activa idioma={idioma}>
        {contenido}
      </PuertaCorreoWeb>
    );
  // C-CODIGO-LLEGA: la misma pantalla de confirmar el celular que las apps (código, WhatsApp y SMS).
  if (!esAdmin)
    contenido = (
      <PuertaCelular activa idioma={idioma}>
        {contenido}
      </PuertaCelular>
    );

  // C-IPHONE-SOLO-VIAJES: la configuración sola, sin el armazón (ni menú, ni buscador, ni campana).
  if (vistaApp)
    return (
      <SesionArmazon.Provider value={sesion}>
        <div className="pagina panel" data-vista="app">
          <main className="contenido" data-testid="ajustes-sin-menu">
            {contenido}
          </main>
        </div>
      </SesionArmazon.Provider>
    );

  return (
    <SesionArmazon.Provider value={sesion}>
      <PermisosContexto.Provider value={permisos}>
        <div className="pagina panel">
          <ConHorario activo={esAdmin}>
            {/* C-VERIFICACIONES-EN-VIVO: solo el equipo, bajo su dirección secreta. */}
            <ConAvisosEnVivo
              activo={Boolean(esAdmin && baseAdmin && baseAdmin !== '/panel')}
              idioma={idioma}
              base={baseAdmin}
            >
              {/* C-AYUDA-AQUI: los «?» de cada parte solo existen bajo la dirección secreta. */}
              <BaseAyudaInterna.Provider
                value={esAdmin && baseAdmin && baseAdmin !== '/panel' ? baseAdmin : null}
              >
                <Armazon
                  grupos={gruposConAvisos}
                  campana={campana}
                  buscador={
                    esAdmin && baseAdmin && baseAdmin !== '/panel' ? (
                      <BuscadorSuper base={baseAdmin} idioma={idioma} grupos={grupos} />
                    ) : undefined
                  }
                  ayuda={
                    esAdmin && baseAdmin && baseAdmin !== '/panel' ? `${baseAdmin}/help` : undefined
                  }
                  // C-VOLUMEN-ALARMA: el ícono de la alarma, con su interruptor y su volumen.
                  accesos={
                    esAdmin && baseAdmin && baseAdmin !== '/panel' ? (
                      <AccesoAlarma idioma={idioma} />
                    ) : undefined
                  }
                >
                  {esAdmin ? <FranjaSegundoFactor idioma={idioma} /> : null}
                  {contenido}
                </Armazon>
              </BaseAyudaInterna.Provider>
            </ConAvisosEnVivo>
          </ConHorario>
          {esRestaurante && <AyudaBurbuja idioma={idioma} />}
        </div>
      </PermisosContexto.Provider>
    </SesionArmazon.Provider>
  );
}

/** C-VERIFICACIONES-EN-VIVO: la vigía y el sonido, solo para el equipo (las demás cuentas, nada). */
function ConAvisosEnVivo({
  activo,
  idioma,
  base,
  children,
}: {
  activo: boolean;
  idioma: 'es' | 'en';
  base?: string | null;
  children: React.ReactNode;
}) {
  return activo ? (
    <ProveedorAvisosEnVivo activo idioma={idioma} base={base ?? null}>
      {/* C-PANICO-PANEL: un pánico sin atender suena y se ve en rojo aunque la pestaña esté detrás. */}
      {base ? <AlarmaPanico idioma={idioma} base={base} /> : null}
      {children}
    </ProveedorAvisosEnVivo>
  ) : (
    <>{children}</>
  );
}

/**
 * C-HORARIO-EMPLEADO: el horario del empleado (reloj y zona) solo se lee para el equipo interno
 * (es una ruta del superadmin); las demás cuentas siguen con el de su computadora.
 */
function ConHorario({ activo, children }: { activo: boolean; children: React.ReactNode }) {
  return activo ? <ProveedorHorario>{children}</ProveedorHorario> : <>{children}</>;
}

/** El cuerpo de una tarjeta de acceso (ícono, nombre y una línea) para un enlace que sale del panel. */
function TarjetaMetricaCuerpo({
  icono,
  etiqueta,
  detalle,
}: {
  icono: string;
  etiqueta: string;
  detalle: string;
}) {
  return (
    <>
      <span className="pd-metrica-icono pd-tono-neutro" aria-hidden="true">
        <IconoDe clave={icono} tamano={22} />
      </span>
      <span className="pd-metrica-texto">
        <span className="pd-metrica-etiqueta">{etiqueta}</span>
        <small className="pd-metrica-detalle">{detalle}</small>
      </span>
    </>
  );
}
