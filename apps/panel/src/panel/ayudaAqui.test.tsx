import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AyudaAqui, BaseAyudaInterna, olvidarAyuda } from './AyudaAqui';

/**
 * C-AYUDA-AQUI (16 nov 2026, Richard) — todos los países. El «?» va al lado de cada parte del
 * superadmin que tiene explicación en la ayuda interna, y abre ESA explicación en un panel lateral.
 * Este candado falla si una pantalla con guía se queda sin su «?», o si una guía de la ayuda no
 * tiene ningún «?» que lleve a ella.
 */
const AQUI = __dirname;
const MAPA: [archivo: string, guia: string][] = [
  ['BuscadorSuper.tsx', 'search-orders-rides-people'],
  // C-ALTA-EQUIPO: «Registrar conductor» (prueba piloto).
  ['RegistrarConductor.tsx', 'register-driver-team'],
  ['SuperPedido.tsx', 'monitor-live-orders-rides'],
  // C-EMERGENCIA-CONDUCTOR-SE-ATIENDE: junto a «Emergencias abiertas».
  ['SuperViajes.tsx', 'panic-case-step-by-step'],
  ['SuperPedido.tsx', 'traffic-light-stuck'],
  ['FichaPiezas.tsx', 'read-order-ride-file'],
  ['RastreoVivo.tsx', 'read-order-ride-file'],
  ['SuperConfiguracion.tsx', 'time-zone-clock'],
  ['SuperConfiguracion.tsx', 'add-team-members-permissions'],
  ['SuperEquipo.tsx', 'add-team-members-permissions'],
  ['Superadmin.tsx', 'link-support-ticket'],
  ['Superadmin.tsx', 'how-divoox-works'],
  ['SuperReportes.tsx', 'flagged-content'],
  ['SuperPermisosGerentes.tsx', 'manager-permissions'],
  ['SuperAprobaciones.tsx', 'two-person-approval'],
  ['ResolverAutorizacion.tsx', 'resolve-expired-card-authorization'],
  ['SuperRegalosDivoox.tsx', 'create-divoox-gift-code'],
  // C-PROMOCIONES-PANEL: Dinero → Regalos → Promociones.
  ['PromocionesDivoox.tsx', 'divoox-promotions'],
  ['SuperSaldoConductores.tsx', 'driver-balance-top-up'],
  ['SuperSaldoClientes.tsx', 'customer-balance-top-up'],
  // C-SALDO-MASIVO y C-SALDO-BIENVENIDA
  ['SaldoCargaMasiva.tsx', 'customer-balance-bulk-gift'],
  ['SaldoRegalosAutomaticos.tsx', 'customer-balance-auto-gifts'],
  // C-REGALOS-TOPE-ZONA
  ['RegalosPorZona.tsx', 'zone-gift-limits'],
  // C-ESPERA-PUNTOS-PROMO
  ['PromoEsperaPuntos.tsx', 'wait-points-promotion'],
  ['RecargasRestaurantesAdmin.tsx', 'restaurant-balance-top-ups'],
  ['QuienPagaViajes.tsx', 'who-pays-ride-fee'],
  ['ComidaQuienPaga.tsx', 'food-who-pays-what'],
  ['ComidaQuienPaga.tsx', 'first-restaurant-venezuela'],
  ['SuperEmbudo.tsx', 'activity-trail'],
  ['SuperAgentes.tsx', 'divoox-agents'],
  ['SuperMoto.tsx', 'bolivar-reference-rate'],
  ['SuperMoto.tsx', 'open-peru-city'],
  // C-AMBULANCIA
  ['AmbulanciaZonas.tsx', 'ambulance-service'],
  // C-CAMIONES-CLASIFICADOS
  ['CamionesZonas.tsx', 'trucks-classifieds'],
  ['SuperReferidosEquipos.tsx', 'referrals-and-teams'],
  ['SuperGerentesZona.tsx', 'driver-lines'],
  ['SuperBanners.tsx', 'app-banners'],
  ['SuperCamila.tsx', 'camila-support-inbox'],
  // C-CAMILA-PROBLEMAS
  ['SuperCamilaProblemas.tsx', 'camila-repeated-problems'],
  // C-CAMILA-AUDITOR
  ['SuperCamilaAuditor.tsx', 'camila-auditor'],
  ['SuperRezagados.tsx', 'signup-reminders'],
  ['EnviarMensaje.tsx', 'signup-reminders'],
  ['CambiarCiudadConductor.tsx', 'change-driver-city'],
  ['PerfilTienda.tsx', 'store-profile-qrbott'],
  ['CorregirCorreo.tsx', 'fix-account-email'],
  // C-CORREGIR-NOMBRE
  ['CorregirNombre.tsx', 'fix-account-name'],
  // C-CUENTA-UNICA-UNIR
  ['UnirCuentas.tsx', 'merge-two-accounts'],
  ['SuperFichas.tsx', 'test-accounts'],
  ['AdminZonas.tsx', 'zone-municipality'],
  ['MunicipioZona.tsx', 'zone-municipality'],
  // C-ZONA-IDIOMA: la casilla «Idioma de la ciudad» de cada zona.
  ['AdminZonas.tsx', 'city-language'],
  // C-ZONA-HORA-ESTADO: el renglón «Zona horaria» de cada zona.
  ['HoraCobertura.tsx', 'city-time-zone'],
  // C-CARRO-EEUU: «Abrir un servicio de viajes en una ciudad» y el renglón «US · Carro».
  ['SuperMoto.tsx', 'us-car-service'],
  ['VerificacionCelular.tsx', 'sms-code-at-sign-up'],
  ['armazon/Campana.tsx', 'bell-and-menu-numbers'],
  ['avisosEnVivo.tsx', 'live-verifications'],
  // C-HISTORIAL-COMUNICACIONES: la pestaña «Mensajes» de la ficha.
  ['MensajesCuenta.tsx', 'user-messages-history'],
  // C-GASTOS-ENVIOS: la sección «Gastos».
  ['SuperGastos.tsx', 'sending-costs'],
  // C-COMISIONES-POR-CIUDAD: la pantalla y su tarjeta en Configuración.
  ['SuperComisiones.tsx', 'city-commissions'],
  ['SuperConfiguracion.tsx', 'city-commissions'],
  // C-CONTRATO-FIRMA: la sección «Contratos».
  ['SuperContratos.tsx', 'zone-agreements'],
  // C-MEDIDOR-BASES: «Capacidad de las bases» (Resumen) y «Topes del medidor» (Configuración).
  ['MedidorBases.tsx', 'capacity-meter'],
  // C-CAMBIAR-FOTO-PERFIL: las fotos nuevas en Verificaciones.
  ['CambiosFoto.tsx', 'driver-profile-photo'],
  // C-PROMO-CONDUCTOR-FUNDADOR: el bloque «El Aguinaldo Divoox» de Promociones.
  ['ConductorFundador.tsx', 'divoox-aguinaldo'],
  // C-TURNO-REPARTO: la tarjeta «Orden del reparto» de Configuración.
  ['RepartoTurnos.tsx', 'dispatch-order'],
  // C-DESPERTAR-NO-APAGA: la tarjeta «Aviso que revive la ubicación de Driver» de Configuración.
  ['DespertarRastreo.tsx', 'location-restore-alert'],
  // C-OFERTA-SEGUNDOS-PANEL
  ['OfertaSegundos.tsx', 'ride-offer-seconds'],
  // C-RADIO-OFERTA-PRECIO: la tarjeta «Distancia máxima hasta la recogida» de Configuración.
  ['OfertaRadio.tsx', 'ride-offer-radius'],
  ['EmergenciaEnCurso.tsx', 'panic-case-step-by-step'],
  // C-PRUEBA-TIMBRE: la tarjeta «Probar timbre de la zona» de Operación de ciudad.
  ['PruebaTimbre.tsx', 'ring-test'],
  // C-PREGUNTA-CORTA: la tarjeta «Pregunta corta de las apps» de Configuración.
  ['PreguntaCorta.tsx', 'apps-quick-check'],
  // C-CASOS-SOPORTE: la pantalla «Casos».
  ['Casos.tsx', 'cases'],
];
const fuente = (archivo: string) => readFileSync(join(AQUI, archivo), 'utf8');

describe('C-AYUDA-AQUI: cada parte con guía lleva su «?»', () => {
  it('cada pantalla del superadmin con guía tiene su «?» apuntando a ella', () => {
    for (const [archivo, guia] of MAPA)
      expect(
        [...fuente(archivo).matchAll(/<AyudaAqui[^>]*guia="([a-z-]+)"/g)].map((m) => m[1]),
        `${archivo} sin «?» de ${guia}`,
      ).toContain(guia);
  });

  it('toda guía de la ayuda interna tiene al menos un «?» en el panel', () => {
    const guias = readFileSync(
      join(AQUI, '..', '..', '..', 'servidor', 'src', 'ayudaInterna', 'guias.ts'),
      'utf8',
    );
    const ids = new Set([...guias.matchAll(/^\s+id: '([a-z0-9-]+)',$/gm)].map((m) => m[1]));
    for (const id of ['start', 'monitoring', 'support', 'money', 'settings']) ids.delete(id);
    expect(ids.size).toBeGreaterThanOrEqual(11);
    const cubiertas = new Set(MAPA.map(([, g]) => g));
    for (const id of ids) expect(cubiertas.has(id ?? ''), `guía ${id} sin «?»`).toBe(true);
  });
});

const SECCIONES = [
  {
    id: 'monitoring',
    titulo: 'Monitoreo',
    guias: [
      {
        id: 'read-order-ride-file',
        titulo: 'Leer la ficha de un pedido o un viaje',
        resumen: 'Cada pedido y viaje tiene su ficha.',
        explicacion: [
          'La tarjeta Tiempos calcula cada paso.',
          'La tarjeta En vivo muestra el mapa.',
        ],
        pasos: ['Abre la ficha.'],
      },
    ],
  },
];

describe('C-AYUDA-AQUI: el panel lateral', () => {
  beforeEach(() => {
    olvidarAyuda();
    vi.stubGlobal(
      'fetch',
      async () =>
        new Response(JSON.stringify({ secciones: SECCIONES }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
    );
  });
  afterEach(() => vi.unstubAllGlobals());

  it('fuera del superadmin no dibuja nada (ningún otro panel ve la ayuda del equipo)', () => {
    render(<AyudaAqui guia="read-order-ride-file" idioma="es" />);
    expect(screen.queryByRole('button', { name: 'Cómo funciona esta parte' })).toBeNull();
  });

  it('abre la explicación de ESA parte sin salir de la pantalla, con enlace a la guía completa', async () => {
    render(
      <BaseAyudaInterna.Provider value="/panel/control-abc">
        <h2>
          En vivo <AyudaAqui guia="read-order-ride-file" parrafo={1} idioma="es" />
        </h2>
      </BaseAyudaInterna.Provider>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Cómo funciona esta parte' }));
    const panel = await screen.findByRole('dialog', {
      name: 'Leer la ficha de un pedido o un viaje',
    });
    const parte = within(panel).getByText('Esta parte').parentElement as HTMLElement;
    expect(parte).toHaveTextContent('La tarjeta En vivo muestra el mapa.');
    expect(within(panel).getByRole('link', { name: /guía completa/ })).toHaveAttribute(
      'href',
      '/panel/control-abc/help/read-order-ride-file',
    );
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
