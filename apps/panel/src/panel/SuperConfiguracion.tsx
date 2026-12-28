import { ControlesAvisos, VolumenAlarma } from './avisosEnVivo';
import { useEffect, useState } from 'react';
import {
  ErrorApi,
  type Idioma,
  abreviaturaZona,
  enIdioma,
  formatearFechaHora,
  nombreZona,
  zonaDelNavegador,
} from '@tumbite/compartido';
import { pedir } from './api';
import { useAjustesHorario, useHora } from './horario';
import { Enlace } from '../Enlace';
import { usePermisos } from './permisosPanel';
import { AyudaAqui } from './AyudaAqui';
import { LimitesPorMoneda } from './SuperAprobaciones';
import { SaldoRegalosAutomaticos } from './SaldoRegalosAutomaticos';
import { PromoEsperaPuntos } from './PromoEsperaPuntos';
import { RegalosPorZona } from './RegalosPorZona';
import { MetasBono } from './MetasBono';
import { VersionesApps } from './VersionesApps';
import { AnunciosInternosConfig } from './AnunciosInternosConfig';
import { EstadosPausaConfig } from './EstadosPausaConfig';
import { SmsRespaldoViaje } from './SmsRespaldoViaje';
import { CopiaBase } from './CopiaBase';
import { PreguntaCorta } from './PreguntaCorta';
import { AgenteOfertaConfig } from './AgenteOfertaConfig';
import { RecordatorioFotoVehiculo } from './RecordatorioFotoVehiculo';
import { LlamadaAppConfig } from './LlamadaAppConfig';
import { FlotaCobroSemanal } from './FlotaCobroSemanal';
import { RepartoTurnos } from './RepartoTurnos';
import { DespertarRastreo } from './DespertarRastreo';
import { OfertaSegundos } from './OfertaSegundos';
import { OfertaRadio } from './OfertaRadio';
import { EmergenciaEnCurso } from './EmergenciaEnCurso';
import { WhatsappFaltaAjustes } from './WhatsappFalta';
import { LlamadoConectarse, WhatsappAvisos } from './WhatsappAvisos';
import { WhatsappRecibo } from './WhatsappRecibo';
import { AjustesVerificarCelular } from './VerificarCelularPanel';
import { TabuladorSectores } from './TabuladorSectores';
import { DivooxOnePanel } from './DivooxOnePanel';
import { TopesMedidor } from './MedidorBases';

const T = {
  es: {
    titulo: 'Configuración',
    intro:
      'Ajustes del superadmin. Cada empleado guarda los suyos: siguen a tu cuenta en cualquier computadora.',
    horario: 'Horario',
    horarioAyuda:
      'Cómo se escriben las fechas y horas en todo el superadmin. En automático, cada hora se muestra en la zona de la ciudad del pedido o del viaje, y dice de qué zona es cuando no coincide con la tuya.',
    formato: 'Formato de hora',
    formatos: {
      auto: 'Automático (12 horas en Estados Unidos)',
      '12': '12 horas, con a. m. y p. m.',
      '24': '24 horas',
    } as Record<string, string>,
    zona: 'Zona horaria',
    automatica: 'Automática: la de la ciudad de cada pedido o viaje',
    fija: 'Fija',
    tuComputadora: 'la de esta computadora',
    ejemplo: 'Así se ven las horas ahora:',
    ciudades: 'Ciudades activas',
    ciudadesAyuda: 'Qué hora es ahora mismo en cada ciudad donde Divoox está encendido.',
    sinCiudades: 'No hay ciudades activas.',
    tuZona: 'Tu zona',
    cargando: 'Cargando…',
    guardado: 'Usando tu horario guardado.',
    automaticoTodo: 'Volver a automático',
    alarma: 'Alarma de avisos',
    alarmaAyuda:
      'Cuando llega un mensaje a soporte, un documento o una verificación, la alarma suena una vez y el aviso de arriba sigue hasta que toques «Visto». Aquí la silencias, la vuelves a encender y le ajustas el volumen (el mismo para todas las alarmas del panel); se guarda en tu cuenta. El altavoz de la barra de arriba hace lo mismo sin venir aquí.',
    equipo: 'Equipo interno',
    equipoAyuda:
      'Quién entra al panel, con qué plantilla de puesto y en qué ciudades; invitaciones, registro de lo que hizo y vio cada persona, y tus avisos por correo.',
    abrirEquipo: 'Abrir Equipo interno',
    comisiones: 'Comisiones por ciudad',
    comisionesAyuda:
      'El porcentaje de Divoox en cada ciudad: moto, carro, envíos, camiones y comercios. Y el general de cada país.',
    abrirComisiones: 'Abrir Comisiones por ciudad',
  },
  en: {
    titulo: 'Configuration',
    intro:
      'Superadmin settings. Each team member keeps their own: they follow your account on any computer.',
    horario: 'Time',
    horarioAyuda:
      'How dates and times are written across the superadmin. On automatic, each time is shown in the time zone of the order’s or ride’s city, and says which zone it is when it doesn’t match yours.',
    formato: 'Time format',
    formatos: {
      auto: 'Automatic (12-hour in the United States)',
      '12': '12-hour, with AM and PM',
      '24': '24-hour',
    } as Record<string, string>,
    zona: 'Time zone',
    automatica: 'Automatic: the city of each order or ride',
    fija: 'Fixed',
    tuComputadora: 'this computer’s',
    ejemplo: 'This is how times look right now:',
    ciudades: 'Active cities',
    ciudadesAyuda: 'What time it is right now in every city where Divoox is on.',
    sinCiudades: 'There are no active cities.',
    tuZona: 'Your zone',
    cargando: 'Loading…',
    guardado: 'Using your saved time settings.',
    automaticoTodo: 'Back to automatic',
    alarma: 'Alert sound',
    alarmaAyuda:
      'When a support message, a document or a verification arrives, the alarm rings once and the notice at the top stays until you tap «Seen». Mute it, turn it back on and set its volume here (the same for every dashboard alarm); it’s saved to your account. The speaker in the top bar does the same without coming here.',
    equipo: 'Internal team',
    equipoAyuda:
      'Who can sign in to the panel, with which role template and in which cities; invitations, the log of what each person did and viewed, and your email alerts.',
    comisiones: 'Commissions by city',
    comisionesAyuda:
      'Divoox’s percentage in each city: moto, car, deliveries, trucks and businesses. And each country’s default.',
    abrirComisiones: 'Open Commissions by city',
    abrirEquipo: 'Open Internal team',
  },
};

type Ciudad = { id: string; nombre: string; pais: string; zonaHoraria: string };

/** Zonas comunes que se ofrecen además de las de las ciudades activas. */
const ZONAS_COMUNES = [
  'America/New_York',
  'America/Detroit',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'America/Caracas',
  'America/Bogota',
  'America/Mexico_City',
  'Europe/Madrid',
  'UTC',
];

/**
 * C-HORARIO-EMPLEADO (15 nov 2026, pedido de Richard: «Horarios en Configuración»). Todos los
 * países. La sección Configuración del superadmin con el bloque «Horario»: formato de hora (12 o 24
 * horas, automático según el país), zona horaria (automática según la ciudad del dato, o fija) y
 * las ciudades activas con la hora de allá ahora mismo. Se guarda por empleado
 * (`preferencias_internas`, pantalla «horario»). Aquí se sumará «Equipo interno».
 */
export function SuperConfiguracion({
  idioma,
  base = '',
  miId = '',
}: {
  idioma: Idioma;
  base?: string;
  miId?: string;
}) {
  const { puedeVer } = usePermisos();
  const t = enIdioma(T, idioma);
  const { ajustes, cambiar, restablecer, guardados } = useAjustesHorario();
  const h = useHora(idioma);
  const [ciudades, setCiudades] = useState<Ciudad[] | null>(null);
  const [error, setError] = useState('');
  const [ahora, setAhora] = useState(() => Date.now());
  useEffect(() => {
    pedir<{ ciudades: Ciudad[] }>('GET', '/datos/admin/horario/ciudades')
      .then((r) => setCiudades(r.ciudades))
      .catch((e: unknown) => setError(e instanceof ErrorApi ? e.message : String(e)));
    // La hora de cada ciudad se renueva cada 30 segundos (sin pedir nada al servidor).
    const reloj = setInterval(() => setAhora(Date.now()), 30_000);
    return () => clearInterval(reloj);
  }, []);
  const navegador = zonaDelNavegador();
  const zonas = [
    ...new Set([...(ciudades ?? []).map((c) => c.zonaHoraria), ...ZONAS_COMUNES, navegador]),
  ].sort();
  // Las claves «12» y «24» parecen números: el orden se fija a mano (automático primero).
  const nombresFormato = new Map(Object.entries(t.formatos));
  const formatos = ['auto', '12', '24'].map((v) => [v, nombresFormato.get(v) ?? v] as const);
  const fija = ajustes.zonaHoraria !== 'auto';
  return (
    <section className="super">
      <h1>{t.titulo}</h1>
      <p>{t.intro}</p>
      {/* C-COMISIONES-POR-CIUDAD: los porcentajes por ciudad, lo primero (Richard no los encontraba). */}
      {base && puedeVer('dinero.ver') ? (
        <section className="tarjeta-form" aria-labelledby="comisiones-titulo">
          <h2 id="comisiones-titulo">
            {t.comisiones}
            <AyudaAqui guia="city-commissions" idioma={idioma} />
          </h2>
          <p className="ficha-nota">{t.comisionesAyuda}</p>
          <Enlace a={`${base}/configuration/commissions`} className="boton secundario">
            {t.abrirComisiones}
          </Enlace>
        </section>
      ) : null}
      <section className="tarjeta-form" aria-labelledby="alarma-titulo" data-testid="ajuste-alarma">
        <h2 id="alarma-titulo">{t.alarma}</h2>
        <p className="ficha-nota">{t.alarmaAyuda}</p>
        <ControlesAvisos idioma={idioma} />
        {/* C-VOLUMEN-ALARMA: el volumen de TODAS las alarmas del panel y «Probar sonido». */}
        <VolumenAlarma idioma={idioma} conInterruptor={false} />
      </section>
      {base && (puedeVer('equipo.ver') || puedeVer('avisos.recibir')) ? (
        <section className="tarjeta-form" aria-labelledby="equipo-titulo">
          <h2 id="equipo-titulo">
            {t.equipo}
            <AyudaAqui guia="add-team-members-permissions" idioma={idioma} />
          </h2>
          <p className="ficha-nota">{t.equipoAyuda}</p>
          <Enlace a={`${base}/team`} className="boton secundario">
            {t.abrirEquipo}
          </Enlace>
        </section>
      ) : null}
      {/* C-DIVOOX-ONE: pedir el viaje hablando, encendido por ciudad, con su gasto y su medición. */}
      {base && puedeVer('config.ver') ? <DivooxOnePanel idioma={idioma} /> : null}
      {/* C-MEDIDOR-BASES: desde qué cifra se avisa al equipo (al 70 % de cada tope de cada base). */}
      {base && puedeVer('config.ver') ? <TopesMedidor idioma={idioma} /> : null}
      {/* C-TABULADOR-SECTORES: el tabulador de cada ciudad (sectores, moto y carro, importar y calibrar). */}
      {base && puedeVer('viajes.ver') ? <TabuladorSectores idioma={idioma} /> : null}
      {/* C-MENU-POR-USO: el límite por moneda del control dual es configuración (antes en «Para aprobar»). */}
      {base && miId && puedeVer('dinero.ver') ? (
        <LimitesPorMoneda idioma={idioma} miId={miId} />
      ) : null}
      {/* C-REGALOS-TOPE-ZONA: los regalos encendidos por zona, con lo gastado y el tope de la zona. */}
      {base && puedeVer('dinero.ver') ? <RegalosPorZona idioma={idioma} /> : null}
      {/* C-ESPERA-PUNTOS-PROMO: la promoción de espera con puntos, por país y por ciudad. */}
      {base && puedeVer('dinero.ver') ? <PromoEsperaPuntos idioma={idioma} /> : null}
      {/* C-SALDO-BIENVENIDA / C-SALDO-FIDELIDAD: los regalos automáticos del Saldo Divoox por ciudad. */}
      {base && puedeVer('dinero.ver') ? <SaldoRegalosAutomaticos idioma={idioma} /> : null}
      {/* 0.5b-3: bonos por meta para conductores, con presupuesto y cupo. */}
      {base && puedeVer('dinero.ver') ? <MetasBono idioma={idioma} /> : null}
      {/* C-FLOTA-REGIMEN: el cobro semanal de las flotas nace apagado; solo Richard lo enciende. */}
      {base && puedeVer('dinero.ver') ? <FlotaCobroSemanal idioma={idioma} /> : null}
      {/* C-WHATSAPP-PAIS (27 nov 2026, Richard): el interruptor de WhatsApp por país también aquí, con
          sus topes y el estado de cada plantilla (es la misma pieza de Recordatorios de registro). */}
      {base && puedeVer('tickets.configurar') ? <WhatsappFaltaAjustes idioma={idioma} /> : null}
      {/* C-WHATSAPP-PEDIDOS: los avisos de pedidos por WhatsApp (tablero, plantillas e interruptores). */}
      {base && puedeVer('tickets.ver') ? <WhatsappAvisos idioma={idioma} /> : null}
      {/* C-RECIBO-VIAJE: el recibo de viaje por WhatsApp, apagado por país y con su tope del día. */}
      {base && puedeVer('tickets.ver') ? <WhatsappRecibo idioma={idioma} /> : null}
      {/* 0.5b-2: el llamado a conectarse cuando la ciudad está en rojo. */}
      {base && puedeVer('tickets.ver') ? <LlamadoConectarse idioma={idioma} /> : null}
      {/* C-AVISO-ACTUALIZAR: la última versión de cada app en la tienda y la mínima que sirve. */}
      {base && puedeVer('config.ver') ? <VersionesApps idioma={idioma} /> : null}
      {/* C-ANUNCIOS-CON-TOPE: el interruptor de los anuncios emergentes de la web y las apps. */}
      {base && puedeVer('config.ver') ? <EstadosPausaConfig idioma={idioma} /> : null}
      {base && puedeVer('config.ver') ? <AnunciosInternosConfig idioma={idioma} /> : null}
      {/* C-SMS-RESPALDO-VIAJE: el SMS al pasajero que no tiene avisos (interruptor y lo de hoy). */}
      {base && puedeVer('config.ver') ? <SmsRespaldoViaje idioma={idioma} /> : null}
      {/* C-COPIA-A-SU-HORA: la copia diaria de la base, a su hora, con su interruptor. */}
      {base && puedeVer('config.ver') ? <CopiaBase idioma={idioma} /> : null}
      {/* C-TURNO-REPARTO: el orden del reparto (viajes y comida), con su interruptor. */}
      {base && puedeVer('config.ver') ? <RepartoTurnos idioma={idioma} /> : null}
      {/* C-DESPERTAR-NO-APAGA: el aviso que revive la ubicación de Driver (apagado de fábrica). */}
      {base && puedeVer('config.ver') ? <DespertarRastreo idioma={idioma} /> : null}
      {/* C-OFERTA-SEGUNDOS-PANEL: los segundos para aceptar un viaje o envío (de fábrica 35). */}
      {base && puedeVer('config.ver') ? <OfertaSegundos idioma={idioma} /> : null}
      {/* C-RADIO-OFERTA-PRECIO: hasta qué distancia se ofrece un viaje, junto a sus segundos. */}
      {base && puedeVer('config.ver') ? <OfertaRadio idioma={idioma} /> : null}
      {/* C-EMERGENCIA-CONDUCTOR-SE-ATIENDE: hasta cuándo un viaje terminado cuenta como en curso. */}
      {base && puedeVer('config.ver') ? <EmergenciaEnCurso idioma={idioma} /> : null}
      {/* C-PREGUNTA-CORTA: «¿hay algo nuevo?» por app y por ciudad (apagada de fábrica). */}
      {base && puedeVer('config.ver') ? <PreguntaCorta idioma={idioma} /> : null}
      {/* C-AGENTE-OFERTA: el agente que llama a conectarse a los desconectados cuando un viaje espera. */}
      {base && puedeVer('config.ver') ? <AgenteOfertaConfig idioma={idioma} /> : null}
      {/* C-VEHICULO-SIN-FOTOS: el recordatorio de la foto del vehículo, ciudad por ciudad. */}
      {base && puedeVer('config.ver') ? <RecordatorioFotoVehiculo idioma={idioma} /> : null}
      {/* C-LLAMADA-APP: en qué países se llaman pasajero y conductor por la app (sin números). */}
      {base && puedeVer('config.ver') ? <LlamadaAppConfig idioma={idioma} /> : null}
      {/* C-CODIGO-LLEGA: el interruptor del envío a todos (apagado de fábrica) y sus topes. */}
      {base && puedeVer('marketing.ver') ? <AjustesVerificarCelular idioma={idioma} /> : null}
      <section className="tarjeta-form configuracion-horario" aria-labelledby="horario-titulo">
        <h2 id="horario-titulo">
          {t.horario}
          <AyudaAqui guia="time-zone-clock" idioma={idioma} />
        </h2>
        <p className="ficha-nota">{t.horarioAyuda}</p>
        <fieldset className="configuracion-grupo">
          <legend>{t.formato}</legend>
          {formatos.map(([v, texto]) => (
            <label key={v} className="configuracion-opcion">
              <input
                type="radio"
                name="formato-hora"
                value={v}
                checked={(ajustes.formato || 'auto') === v}
                onChange={() => cambiar('formato', v)}
              />
              <span>{texto}</span>
            </label>
          ))}
        </fieldset>
        <fieldset className="configuracion-grupo">
          <legend>{t.zona}</legend>
          <label className="configuracion-opcion">
            <input
              type="radio"
              name="zona-hora"
              checked={!fija}
              onChange={() => cambiar('zonaHoraria', 'auto')}
            />
            <span>{t.automatica}</span>
          </label>
          <label className="configuracion-opcion">
            <input
              type="radio"
              name="zona-hora"
              checked={fija}
              onChange={() => cambiar('zonaHoraria', navegador)}
            />
            <span>{t.fija}</span>
          </label>
          {fija ? (
            <select
              aria-label={t.zona}
              value={ajustes.zonaHoraria}
              onChange={(e) => cambiar('zonaHoraria', e.target.value)}
            >
              {zonas.map((z) => (
                <option key={z} value={z}>
                  {nombreZona(z)} · {abreviaturaZona(z, ahora, idioma)}
                  {z === navegador ? ` (${t.tuComputadora})` : ''}
                </option>
              ))}
            </select>
          ) : null}
        </fieldset>
        <p>
          {t.ejemplo} <strong>{h.fecha(ahora, null, 'hora')}</strong> · {t.tuZona}:{' '}
          {nombreZona(h.zonaEmpleado)} ({abreviaturaZona(h.zonaEmpleado, ahora, idioma)})
        </p>
        {guardados ? (
          <p className="aviso-borrador filtros-guardados">
            {t.guardado}{' '}
            <button type="button" className="enlace" onClick={restablecer}>
              {t.automaticoTodo}
            </button>
          </p>
        ) : null}
      </section>
      <section className="tarjeta-form" aria-labelledby="ciudades-hora-titulo">
        <h2 id="ciudades-hora-titulo">{t.ciudades}</h2>
        <p className="ficha-nota">{t.ciudadesAyuda}</p>
        {error ? (
          <p className="error-general" role="alert">
            {error}
          </p>
        ) : null}
        {!ciudades && !error ? <p>{t.cargando}</p> : null}
        {ciudades?.length === 0 ? <p>{t.sinCiudades}</p> : null}
        {ciudades?.length ? (
          <ul className="configuracion-ciudades">
            {ciudades.map((c) => (
              <li key={c.id}>
                <span>
                  <strong>{c.nombre}</strong> <small>{c.pais}</small>
                </span>
                <span className="configuracion-hora">
                  {formatearFechaHora(ahora, {
                    idioma,
                    formato: h.formato,
                    zona: c.zonaHoraria,
                    estilo: 'hora',
                  })}{' '}
                  <small>
                    {abreviaturaZona(c.zonaHoraria, ahora, idioma)} · {nombreZona(c.zonaHoraria)}
                  </small>
                </span>
              </li>
            ))}
          </ul>
        ) : null}
      </section>
    </section>
  );
}
