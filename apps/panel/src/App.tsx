import { Alianzas } from './sitio/Corporativa';
import {
  IDIOMAS_FLEX,
  LINEAS_CON_JEFE_ACTIVAS,
  textosRegionNoDisponible,
  enIdioma,
  escucharRegionNoDisponible,
  esPanelGerente,
  regionNoDisponible,
} from '@tumbite/compartido';
import { CentroMarca } from './sitio/CentroMarca';
import { GerentesZona } from './sitio/GerentesZona';
import { Olvide, Restablecer } from './panel/Restablecer';
import { AceptarInvitacion } from './panel/AceptarInvitacion';
import { InvitacionLider } from './sitio/InvitacionLider';
import { Confirmar } from './panel/Confirmar';
import { Docs } from './sitio/docs/Docs';
import { ComoFunciona } from './sitio/ComoFunciona';
import { Calculadora } from './sitio/Calculadora';
import { TicketPublico } from './sitio/TicketPublico';
import { ReciboSaldoPublico } from './sitio/ReciboSaldoPublico';
import { ViajeCompartido } from './sitio/ViajeCompartido';
import { PedidoCompartido } from './sitio/PedidoCompartido';
import { ReciboViaje } from './sitio/ReciboViaje';
import { RecorridoCompartido } from './sitio/RecorridoCompartido';
import { InvitacionConductor } from './sitio/InvitacionConductor';
import { InvitacionFlota } from './sitio/InvitacionFlota';
import { Seguimiento } from './sitio/Seguimiento';
import { ConfirmarUbicacion } from './sitio/ConfirmarUbicacion';
import { MarcoMapa } from './sitio/MarcoMapa';
import { RUTA_MARCO_MAPA } from '@tumbite/compartido/src/marcoMapa';
import { Flex } from './sitio/Flex';
import { Descargas } from './sitio/Descargas';
import { Estado } from './sitio/Estado';
import { Invitacion } from './sitio/Invitacion';
import { RegistraLinea } from './sitio/RegistraLinea';
import { UneteAlEquipoDeZona } from './sitio/UneteAlEquipoDeZona';
import { PaginaLugar } from './sitio/Lugar';
import { ir, useRuta } from './ruta';
import { conIdioma, enChino, enEspanol, sinIdioma } from './rutaIdioma';
import { enIdiomaDocs, esGuiaFlex } from './docsEnChino';
import { SelectorIdioma } from './SelectorIdioma';
import { Suspense, lazy, useEffect, useState } from 'react';
import { useIdioma } from './usarIdioma';
import { idiomaElegido } from './idioma';
import { Landing } from './sitio/Landing';
import { PaginaContacto } from './sitio/Contacto';
import { FormContacto } from './sitio/FormContacto';
import { Legal } from './sitio/Legal';
import { ConsentimientoSms } from './sitio/ConsentimientoSms';
import {
  BORRAR_CUENTA,
  PRIVACIDAD,
  SOPORTE,
  TERMINOS,
  TERMINOS_REPARTIDORES,
  CONDICIONES_PROMO,
  TERMINOS_RESTAURANTES,
} from './sitio/legales';
import { Sitio } from './sitio/Sitio';
import { EncuestaPrecios } from './sitio/EncuestaPrecios';
import { FirmaContrato } from './sitio/FirmaContrato';
import { RUTAS_VUELTA, Vuelta } from './sitio/Vuelta';
import { TEXTOS_SITIO } from './sitio/textos';
import { tituloPagina } from './tituloPagina';

/**
 * C-DOCS-SEO (18 nov 2026): el panel (restaurantes, administración, cobros) se baja solo al entrar a
 * /panel. Antes venía entero, con el guion de cobros de Stripe, en CADA página pública: una guía de
 * Docs cargaba en el celular más de dos megas de código que no usaba.
 */
const PanelApp = lazy(() => import('./panel/PanelApp').then((m) => ({ default: m.PanelApp })));
/** C-AGENTE-DIVOOX: el panel del agente también se baja solo al entrar a /agent. */
const Agente = lazy(() => import('./agente/Agente').then((m) => ({ default: m.Agente })));

/** Páginas legales públicas (las tiendas de Apple y Google piden que existan y sean públicas). */
const LEGALES = new Map([
  ['/privacy', PRIVACIDAD],
  ['/terms', TERMINOS],
  ['/restaurant-terms', TERMINOS_RESTAURANTES],
  ['/driver-terms', TERMINOS_REPARTIDORES],
  ['/promo-terms', CONDICIONES_PROMO],
  ['/delete-account', BORRAR_CUENTA],
  ['/support', SOPORTE],
]);

/** C-GEOBLOQUEO-SANCIONES (16 dic 2026, Stripe): la misma pantalla que da el servidor, dentro de la web. */
function RegionNoDisponibleWeb({ idioma }: { idioma: 'es' | 'en' }) {
  const t = textosRegionNoDisponible(idioma);
  return (
    <main
      data-testid="region-no-disponible"
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
      }}
    >
      <div
        style={{
          maxWidth: 520,
          textAlign: 'center',
          border: '1px solid #2a2a2a',
          borderRadius: 16,
          padding: '32px 24px',
          boxShadow: '0 6px 24px rgba(0,0,0,.08)',
        }}
      >
        <h1 style={{ fontSize: 24, margin: '0 0 12px' }}>{t.titulo}</h1>
        <p style={{ fontSize: 16, color: '#4a4f57' }}>{t.cuerpo}</p>
        <p style={{ fontSize: 14, color: '#666B73' }}>{t.ayuda}</p>
      </div>
    </main>
  );
}

export function App() {
  const rutaReal = useRuta();
  const espanol = enEspanol(rutaReal);
  // C-FLEX-DOCS-CHINO: /zh/docs/... es Docs de Divoox Flex en chino; el resto del sitio, en inglés.
  const chino = enChino(rutaReal);
  // El inglés es el principal: sin prefijo es inglés y /es/... es la misma página en español.
  // En las páginas públicas manda la dirección; en el panel, lo que la persona eligió.
  const ruta = sinIdioma(rutaReal);
  const [idiomaGuardado, guardarIdioma] = useIdioma();
  // El panel y las conversaciones privadas (/t/…) no tienen versión /es: usan lo que la persona eligió.
  const publica =
    !ruta.startsWith('/panel') &&
    !ruta.startsWith('/t/') &&
    !ruta.startsWith('/ride/') &&
    !ruta.startsWith('/order-status/') &&
    !ruta.startsWith('/driver-trip/') &&
    !ruta.startsWith('/deliver/');
  const idioma = espanol ? 'es' : publica ? 'en' : idiomaGuardado;
  useEffect(() => {
    document.documentElement.lang = chino ? 'zh-CN' : idioma;
  }, [idioma, chino]);
  // La pestaña sigue a la página y al idioma (C-TITULO-IDIOMA). Se mira después de pintar y otra
  // vez un poco después, porque algunas pantallas del panel arman su encabezado al cargar datos.
  useEffect(() => {
    const poner = () =>
      (document.title = tituloPagina(
        document.querySelector('main h1, h1')?.textContent ?? '',
        ruta === '/',
        idioma,
        ruta.startsWith('/panel'),
      ));
    const a = requestAnimationFrame(poner);
    const b = window.setTimeout(poner, 600);
    return () => {
      cancelAnimationFrame(a);
      window.clearTimeout(b);
    };
  }, [rutaReal, ruta, idioma]);
  // Quien ya eligió español en el selector vuelve a su idioma solo, sin perder el resto de la
  // dirección (los enlaces de los correos traen el código después del «?»).
  useEffect(() => {
    if (!publica || espanol || chino || idiomaElegido() !== 'es') return;
    const destino = conIdioma(ruta, 'es');
    if (destino === ruta) return;
    window.history.replaceState(null, '', destino + window.location.search + window.location.hash);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }, [publica, espanol, chino, ruta]);
  const [bloqueadaPorRegion, setBloqueadaPorRegion] = useState(regionNoDisponible());
  useEffect(
    () => escucharRegionNoDisponible(() => setBloqueadaPorRegion(regionNoDisponible())),
    [],
  );
  const cambiar = (nuevo: typeof idioma) => {
    guardarIdioma(nuevo);
    if (ruta.startsWith('/panel')) return;
    // En las páginas públicas, cambiar de idioma lleva a la dirección de ese idioma.
    const destino = conIdioma(ruta, nuevo);
    if (destino !== rutaReal) ir(destino);
  };

  // C-GEOBLOQUEO-SANCIONES: si el servidor dijo «no disponible en tu región» (451), todo queda tapado.
  if (bloqueadaPorRegion) return <RegionNoDisponibleWeb idioma={idioma} />;
  if (ruta.startsWith('/panel'))
    return (
      <Suspense fallback={<div className="cargando" role="status" aria-busy="true" />}>
        <PanelApp ruta={ruta} />
      </Suspense>
    );
  // C-UN-SOLO-NOMBRE: el panel donde el Gerente de Zona vende saldo (/manager y /es/gerente).
  if (esPanelGerente(ruta))
    return (
      <Suspense fallback={<div className="cargando" role="status" aria-busy="true" />}>
        <Agente ruta={ruta} idioma={idioma} />
      </Suspense>
    );
  // C-TARIFAS-PUBLICAS: también /city/<ciudad>/prices.
  if (/^\/(country|city|food)\/[a-z-]+$/.test(ruta) || /^\/city\/[a-z-]+\/prices$/.test(ruta))
    return (
      <Sitio idioma={idioma} cambiar={cambiar}>
        <PaginaLugar ruta={ruta} idioma={idioma} />
      </Sitio>
    );
  if (ruta === '/docs' || ruta.startsWith('/docs/')) {
    // C-FLEX-DOCS-CHINO: en las guías de Flex (y en todo Docs en chino) el selector ofrece tres
    // idiomas, estilo Amazon; elegir uno lleva a la misma guía en ese idioma.
    const conChino = chino || esGuiaFlex(ruta);
    const selector = conChino ? (
      <SelectorIdioma
        idioma={chino ? 'zh' : idioma}
        opciones={IDIOMAS_FLEX}
        cambiar={(nuevo) => {
          if (nuevo !== 'zh') guardarIdioma(nuevo);
          const destino = enIdiomaDocs(ruta, nuevo);
          if (destino !== rutaReal) ir(destino);
        }}
      />
    ) : undefined;
    return (
      <Sitio idioma={idioma} cambiar={cambiar} selector={selector}>
        <Docs ruta={ruta} idioma={chino ? 'zh' : idioma} />
      </Sitio>
    );
  }
  // C-FIADO-RECIBO: el recibo de una carga de saldo (enlace secreto, sin indexar, con lo mínimo).
  const reciboSaldo = /^\/balance-receipt\/([A-Za-z0-9_-]{40,60})$/.exec(ruta);
  if (reciboSaldo?.[1])
    return (
      <Sitio idioma={idioma} cambiar={cambiar}>
        <ReciboSaldoPublico llave={reciboSaldo[1]} idioma={idioma} />
      </Sitio>
    );
  // La conversación de un ticket: enlace secreto largo, privado y sin indexar.
  const ticket = /^\/t\/([A-Za-z0-9_-]{40,60})$/.exec(ruta);
  if (ticket?.[1])
    return (
      <Sitio idioma={idioma} cambiar={cambiar}>
        <TicketPublico codigo={ticket[1]} idioma={idioma} />
      </Sitio>
    );
  // Divoox Flex: «confirma dónde recibes» (enlace secreto que la empresa manda por WhatsApp).
  const entrega = /^\/deliver\/([A-Za-z0-9_-]{40,60})$/.exec(ruta);
  if (entrega?.[1])
    return (
      <Sitio idioma={idioma} cambiar={cambiar}>
        <ConfirmarUbicacion codigo={entrega[1]} idioma={idioma} />
      </Sitio>
    );
  // Divoox Flex: el enlace con el que una empresa invita a su conductor (C-FLEX-INVITAR-CONDUCTOR).
  const invitacion = /^\/driver\/join\/([A-Za-z0-9_-]{30,60})$/.exec(ruta);
  if (invitacion?.[1])
    return (
      <Sitio idioma={idioma} cambiar={cambiar}>
        <InvitacionConductor token={invitacion[1]} idioma={idioma} />
      </Sitio>
    );
  // C-INVITAR-LIDER-UN-PASO: el enlace personal de un líder de línea invitado.
  const invitacionLider = /^\/driver\/lead\/([A-Za-z0-9_-]{16,64})$/.exec(ruta);
  if (invitacionLider?.[1])
    return (
      <Sitio idioma={idioma} cambiar={cambiar}>
        <InvitacionLider token={invitacionLider[1]} idioma={idioma} />
      </Sitio>
    );
  // C-FLOTA-PROPIA: el enlace con el que un restaurante invita a su repartidor.
  const invitacionFlota = /^\/driver\/fleet\/([A-Za-z0-9_-]{30,60})$/.exec(ruta);
  if (invitacionFlota?.[1])
    return (
      <Sitio idioma={idioma} cambiar={cambiar}>
        <InvitacionFlota token={invitacionFlota[1]} idioma={idioma} />
      </Sitio>
    );
  // Divoox Flex: rastreo público por número de guía (/track y /track/<código>).
  const guia = ruta === '/track' ? '' : /^\/track\/([A-Za-z0-9]{8,20})$/.exec(ruta)?.[1];
  if (guia !== undefined)
    return (
      <Sitio idioma={idioma} cambiar={cambiar}>
        <Seguimiento codigo={guia || null} idioma={idioma} />
      </Sitio>
    );
  // C-SEGURIDAD-REPARTIDOR: el recorrido de un repartidor compartido con su contacto de confianza.
  const recorrido = /^\/driver-trip\/([A-Za-z0-9_-]{40,60})$/.exec(ruta);
  if (recorrido?.[1])
    return (
      <Sitio idioma={idioma} cambiar={cambiar}>
        <RecorridoCompartido codigo={recorrido[1]} idioma={idioma} />
      </Sitio>
    );
  // C-SEGUIMIENTO-COMPARTIDO: el seguimiento de un pedido compartido (enlace secreto, sin indexar).
  const pedidoCompartido = /^\/order-status\/([A-Za-z0-9_-]{40,60})$/.exec(ruta);
  if (pedidoCompartido?.[1])
    return (
      <Sitio idioma={idioma} cambiar={cambiar}>
        <PedidoCompartido codigo={pedidoCompartido[1]} idioma={idioma} />
      </Sitio>
    );
  // C-RECIBO-VIAJE: el recibo de un viaje por su enlace secreto (QR del conductor, correo, compartir).
  const reciboDeViaje = /^\/receipt\/([A-Za-z0-9_-]{40,60})$/.exec(ruta);
  if (reciboDeViaje?.[1])
    return (
      <Sitio idioma={idioma} cambiar={cambiar}>
        <ReciboViaje codigo={reciboDeViaje[1]} idioma={idioma} />
      </Sitio>
    );
  // C-MAPA-EN-MARCO: el marco del mapa, sin menú ni pie (lo enmarcan las páginas con código secreto).
  if (ruta === RUTA_MARCO_MAPA) return <MarcoMapa />;
  // Divoox Moto · M6: el viaje compartido en vivo (enlace secreto, sin indexar).
  const compartido = /^\/ride\/([A-Za-z0-9_-]{40,60})$/.exec(ruta);
  if (compartido?.[1])
    return (
      <Sitio idioma={idioma} cambiar={cambiar}>
        <ViajeCompartido codigo={compartido[1]} idioma={idioma} />
      </Sitio>
    );
  // C-TABULADOR-ENCUESTA: el equipo del Gerente vota sus precios (sin cuenta, solo votar).
  const encuesta = /^\/precios\/encuesta\/([A-Za-z0-9]{10,40})$/.exec(ruta);
  if (encuesta?.[1])
    return (
      <Sitio idioma={idioma} cambiar={cambiar}>
        <EncuestaPrecios token={encuesta[1]} idioma={idioma} />
      </Sitio>
    );
  // C-CONTRATO-FIRMA: el contrato de zona que el Gerente de Zona firma en línea (enlace privado).
  const contrato = /^\/contract\/([A-Za-z0-9_-]{43})$/.exec(ruta);
  if (contrato?.[1])
    return (
      <Sitio idioma={idioma} cambiar={cambiar}>
        <FirmaContrato token={contrato[1]} idioma={idioma} />
      </Sitio>
    );
  // C-DESCARGAS: la zona de descarga de las tres apps.
  if (ruta === '/download')
    return (
      <Sitio idioma={idioma} cambiar={cambiar}>
        <Descargas idioma={idioma} />
      </Sitio>
    );
  // C-PAGINA-ESTADO: la página pública de estado (/status y /es/status; /es/estado lleva aquí).
  if (ruta === '/status')
    return (
      <Sitio idioma={idioma} cambiar={cambiar}>
        <Estado idioma={idioma} />
      </Sitio>
    );
  if (ruta === '/investor-relations')
    return (
      <Sitio idioma={idioma} cambiar={cambiar}>
        <Alianzas idioma={idioma} />
      </Sitio>
    );
  if (ruta === '/flex')
    return (
      <Sitio idioma={idioma} cambiar={cambiar}>
        <Flex idioma={idioma} />
      </Sitio>
    );
  // C-REFERIDOS-EQUIPOS: el enlace de invitación de un líder o de una persona.
  if (ruta.startsWith('/join/'))
    return (
      <Sitio idioma={idioma} cambiar={cambiar}>
        <Invitacion idioma={idioma} codigo={ruta.slice('/join/'.length)} />
      </Sitio>
    );
  // C-LINEAS-TAXI: el formulario público de las líneas de taxi y mototaxi.
  if (ruta === '/register-line')
    return (
      <Sitio idioma={idioma} cambiar={cambiar}>
        {/* C-MODELO-GERENTE-ZONA: sin líneas con jefe, la dirección vieja invita a unirse al Gerente de Zona. */}
        {LINEAS_CON_JEFE_ACTIVAS ? (
          <RegistraLinea idioma={idioma} />
        ) : (
          <UneteAlEquipoDeZona idioma={idioma} />
        )}
      </Sitio>
    );
  // C-POSTULACION-GERENTE: el cargo de Gerente de Zona y su formulario (/gerentes lleva aquí).
  if (ruta === '/zone-managers')
    return (
      <Sitio idioma={idioma} cambiar={cambiar}>
        <GerentesZona idioma={idioma} />
      </Sitio>
    );
  // C-CENTRO-MARCA: el centro de marca (/marca, /es/marca y /en/brand llevan aquí).
  if (ruta === '/brand')
    return (
      <Sitio idioma={idioma} cambiar={cambiar}>
        <CentroMarca idioma={idioma} />
      </Sitio>
    );
  if (ruta === '/calculator')
    return (
      <Sitio idioma={idioma} cambiar={cambiar}>
        <Calculadora idioma={idioma} />
      </Sitio>
    );
  if (ruta === '/how-it-works')
    return (
      <Sitio idioma={idioma} cambiar={cambiar}>
        <ComoFunciona idioma={idioma} />
      </Sitio>
    );
  if (ruta === '/forgot-password')
    return (
      <Sitio idioma={idioma} cambiar={cambiar}>
        <Olvide idioma={idioma} />
      </Sitio>
    );
  if (ruta === '/confirm-email')
    return (
      <Sitio idioma={idioma} cambiar={cambiar}>
        <Confirmar idioma={idioma} />
      </Sitio>
    );
  // C-SMS-CONSENTIMIENTO: cómo se aceptan los SMS (Twilio pide esta página pública).
  if (ruta === '/sms-consent')
    return (
      <Sitio idioma={idioma} cambiar={cambiar}>
        <ConsentimientoSms idioma={idioma} />
      </Sitio>
    );
  if (ruta === '/contact')
    return (
      <Sitio idioma={idioma} cambiar={cambiar}>
        <PaginaContacto idioma={idioma} />
      </Sitio>
    );
  if (ruta === '/reset-password')
    return (
      <Sitio idioma={idioma} cambiar={cambiar}>
        <Restablecer idioma={idioma} />
      </Sitio>
    );
  // C-EQUIPO-INVITACION: la invitación de un solo uso al equipo interno.
  if (ruta === '/team-invite')
    return (
      <Sitio idioma={idioma} cambiar={cambiar}>
        <AceptarInvitacion idioma={idioma} />
      </Sitio>
    );

  const volver = enIdioma(TEXTOS_SITIO, idioma).volver;
  const legal = LEGALES.get(ruta) ?? null;

  const vuelta = RUTAS_VUELTA.find((r) => r === ruta);
  if (vuelta) {
    return (
      <Sitio idioma={idioma} cambiar={cambiar}>
        <Vuelta ruta={vuelta} idioma={idioma} />
      </Sitio>
    );
  }

  return (
    <Sitio idioma={idioma} cambiar={cambiar}>
      {legal ? (
        <>
          <Legal doc={enIdioma(legal, idioma)} volver={volver} idioma={idioma} />
          {/* C-CONTACTO: en Soporte, el formulario reemplaza al correo suelto. */}
          {ruta === '/support' ? (
            <main className="legal contacto">
              <FormContacto idioma={idioma} />
            </main>
          ) : null}
        </>
      ) : (
        <Landing idioma={idioma} />
      )}
    </Sitio>
  );
}
