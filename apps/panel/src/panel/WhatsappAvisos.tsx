/* eslint-disable security/detect-object-injection -- las claves son servicios, ciudades y estados de listas propias o del servidor (validadas con zod) */
import { useCallback, useEffect, useState } from 'react';
import { ErrorApi, type Idioma, enIdioma } from '@tumbite/compartido';
import { Insignia } from './diseno/Insignia';
import { pedir } from './api';
import { usePermisos } from './permisosPanel';
import './rezagados.css';

/**
 * C-WHATSAPP-PEDIDOS (30 nov 2026, encargo 0.6 de Richard) — todos los países. En Configuración:
 * - el tablero de los avisos de pedidos por WhatsApp (enviados, entregados, leídos y fallidos de los
 *   últimos siete días y de hoy);
 * - el estado en Meta de cada plantilla (español e inglés);
 * - el interruptor por servicio y por ciudad, y los topes del día.
 * Cambiarlo es de alguien con alcance total (el servidor lo exige y lo audita).
 */

type Servicio = 'viaje' | 'envio' | 'comida' | 'logistica' | 'saldo' | 'conductor';
const SERVICIOS: readonly Servicio[] = [
  'viaje',
  'envio',
  'comida',
  'logistica',
  'saldo',
  'conductor',
];

type Ajustes = {
  servicios: Record<Servicio, boolean>;
  apagadosPorZona: Record<string, Servicio[]>;
  topeDiario: number;
  presupuestoDiaUsd: number;
  costoUsd: number;
};
type EstadoMeta = { estado: string; categoria: string | null; motivo: string | null } | null;
type Datos = {
  ajustes: Ajustes;
  tablero: {
    total: { enviados: number; entregados: number; leidos: number; fallidos: number; hoy: number };
    porAviso: Record<string, Record<string, number>>;
  };
  plantillas: {
    nombre: string;
    idioma: string;
    servicio: Servicio;
    imagen: boolean;
    cuerpo: string;
    estado: EstadoMeta;
  }[];
  zonas: { id: string; nombre: string; pais: string }[];
};

const T = {
  es: {
    titulo: 'Avisos de pedidos por WhatsApp',
    ayuda:
      'Le avisan al cliente antes de que pregunte: conductor asignado, llegó, terminado, paquete recogido con su foto, pedido aceptado, en camino con la foto de la comida, entregado y cancelado. Solo salen con la plantilla aprobada por Meta y a quien confirmó su celular por WhatsApp.',
    cargando: 'Cargando…',
    enviados: 'Enviados (7 días)',
    entregados: 'Entregados',
    leidos: 'Leídos',
    fallidos: 'Fallidos',
    hoy: 'Hoy',
    servicios: 'Servicios encendidos',
    nombres: {
      viaje: 'Mototaxi y taxi',
      envio: 'Envíos',
      comida: 'Comida y comercios',
      logistica: 'Logística',
      saldo: 'Saldo cargado',
      conductor: 'Conductores (llamado y bonos)',
    } as Record<Servicio, string>,
    ciudad: 'Apagar en una ciudad',
    elegirCiudad: 'Elige la ciudad',
    apagadoEn: 'Apagado en esta ciudad',
    tope: 'Mensajes al día como mucho',
    presupuesto: 'Dólares al día como mucho',
    guardar: 'Guardar',
    guardando: 'Guardando…',
    guardado: 'Guardado.',
    plantillas: 'Plantillas en Meta',
    conFoto: 'con foto',
    estados: {
      APPROVED: 'Aprobada',
      PENDING: 'En revisión',
      REJECTED: 'Rechazada',
      PAUSED: 'En pausa',
      DISABLED: 'Desactivada',
      IN_APPEAL: 'En apelación',
      sin_crear: 'Sin crear',
    } as Record<string, string>,
    soloTotal: 'Para cambiarlo hace falta alcance total.',
  },
  en: {
    titulo: 'Order updates on WhatsApp',
    ayuda:
      'They tell the customer before they ask: driver assigned, arrived, trip finished, package picked up with its photo, order accepted, on the way with the food photo, delivered and canceled. They only go out with the template approved by Meta and to people who confirmed their phone on WhatsApp.',
    cargando: 'Loading…',
    enviados: 'Sent (7 days)',
    entregados: 'Delivered',
    leidos: 'Read',
    fallidos: 'Failed',
    hoy: 'Today',
    servicios: 'Services on',
    nombres: {
      viaje: 'Moto and car rides',
      envio: 'Deliveries',
      comida: 'Food and stores',
      logistica: 'Logistics',
      saldo: 'Balance added',
      conductor: 'Drivers (call to go online and bonuses)',
    } as Record<Servicio, string>,
    ciudad: 'Turn off in a city',
    elegirCiudad: 'Choose the city',
    apagadoEn: 'Off in this city',
    tope: 'Maximum messages per day',
    presupuesto: 'Maximum dollars per day',
    guardar: 'Save',
    guardando: 'Saving…',
    guardado: 'Saved.',
    plantillas: 'Templates in Meta',
    conFoto: 'with photo',
    estados: {
      APPROVED: 'Approved',
      PENDING: 'In review',
      REJECTED: 'Rejected',
      PAUSED: 'Paused',
      DISABLED: 'Disabled',
      IN_APPEAL: 'In appeal',
      sin_crear: 'Not created',
    } as Record<string, string>,
    soloTotal: 'Changing this needs full access.',
  },
};

const tonoDe = (e: string | undefined) =>
  e === 'APPROVED'
    ? ('hecho' as const)
    : e === 'REJECTED' || e === 'DISABLED'
      ? ('problema' as const)
      : e === 'PENDING' || e === 'IN_APPEAL'
        ? ('pendiente' as const)
        : ('apagado' as const);

export function WhatsappAvisos({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const { puedeVer } = usePermisos();
  const puedeGuardar = puedeVer('tickets.configurar');
  const [d, setD] = useState<Datos | null>(null);
  const [a, setA] = useState<Ajustes | null>(null);
  const [zona, setZona] = useState('');
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const leer = useCallback(() => {
    pedir<Datos>('GET', '/datos/admin/camila/whatsapp-avisos')
      .then((x) => {
        setD(x);
        setA(x.ajustes);
      })
      .catch((e: unknown) => setError(e instanceof ErrorApi ? e.message : String(e)));
  }, []);
  useEffect(leer, [leer]);
  async function guardar() {
    if (!a) return;
    setOcupado(true);
    setMsg('');
    setError('');
    try {
      await pedir('PUT', '/datos/admin/camila/whatsapp-avisos', a);
      setMsg(t.guardado);
      leer();
    } catch (e) {
      setError(e instanceof ErrorApi ? e.message : String(e));
    } finally {
      setOcupado(false);
    }
  }
  if (!d || !a)
    return (
      <section className="flex-tarjeta rez-tarjeta" data-testid="whatsapp-avisos">
        <h2>{t.titulo}</h2>
        <p className={error ? 'error-general' : 'pista'} role={error ? 'alert' : undefined}>
          {error || t.cargando}
        </p>
      </section>
    );
  const k = d.tablero.total;
  const apagados = zona ? (a.apagadosPorZona[zona] ?? []) : [];
  const cambiarZona = (s: Servicio, apagar: boolean) => {
    const lista = new Set(apagados);
    if (apagar) lista.add(s);
    else lista.delete(s);
    const resto = { ...a.apagadosPorZona };
    if (lista.size) resto[zona] = [...lista];
    else delete resto[zona];
    setA({ ...a, apagadosPorZona: resto });
  };
  const porNombre = new Map<string, Datos['plantillas']>();
  for (const p of d.plantillas) porNombre.set(p.nombre, [...(porNombre.get(p.nombre) ?? []), p]);
  return (
    <section className="flex-tarjeta rez-tarjeta" data-testid="whatsapp-avisos">
      <h2>{t.titulo}</h2>
      <p className="pista">{t.ayuda}</p>
      <div className="wa-cifras" data-testid="whatsapp-avisos-tablero">
        {[
          [t.enviados, k.enviados],
          [t.entregados, k.entregados],
          [t.leidos, k.leidos],
          [t.fallidos, k.fallidos],
          [t.hoy, k.hoy],
        ].map(([etq, n]) => (
          <div key={String(etq)} className="wa-cifra">
            <strong>{n}</strong>
            <span>{etq}</span>
          </div>
        ))}
      </div>
      <fieldset className="rez-sin-marco" disabled={!puedeGuardar || ocupado}>
        <legend>{t.servicios}</legend>
        {SERVICIOS.map((s) => (
          <label key={s} className="casilla-fila">
            <input
              type="checkbox"
              checked={a.servicios[s]}
              onChange={(e) => setA({ ...a, servicios: { ...a.servicios, [s]: e.target.checked } })}
              data-testid={`whatsapp-avisos-servicio-${s}`}
            />{' '}
            {t.nombres[s]}
          </label>
        ))}
        <label className="campo">
          {t.ciudad}
          <select
            value={zona}
            onChange={(e) => setZona(e.target.value)}
            data-testid="whatsapp-avisos-zona"
          >
            <option value="">{t.elegirCiudad}</option>
            {d.zonas.map((z) => (
              <option key={z.id} value={z.id}>
                {z.nombre} ({z.pais})
              </option>
            ))}
          </select>
        </label>
        {zona
          ? SERVICIOS.map((s) => (
              <label key={`z-${s}`} className="casilla-fila">
                <input
                  type="checkbox"
                  checked={apagados.includes(s)}
                  onChange={(e) => cambiarZona(s, e.target.checked)}
                />{' '}
                {t.nombres[s]} · {t.apagadoEn}
              </label>
            ))
          : null}
        <div className="wa-fila">
          <label className="campo">
            {t.tope}
            <input
              type="number"
              min={0}
              max={20000}
              value={a.topeDiario}
              onChange={(e) =>
                setA({ ...a, topeDiario: Math.max(0, Math.floor(Number(e.target.value) || 0)) })
              }
            />
          </label>
          <label className="campo">
            {t.presupuesto}
            <input
              type="number"
              min={0}
              max={500}
              step={0.5}
              value={a.presupuestoDiaUsd}
              onChange={(e) =>
                setA({ ...a, presupuestoDiaUsd: Math.max(0, Number(e.target.value) || 0) })
              }
            />
          </label>
        </div>
        <button
          type="button"
          className="boton"
          onClick={() => void guardar()}
          data-testid="whatsapp-avisos-guardar"
        >
          {ocupado ? t.guardando : t.guardar}
        </button>
      </fieldset>
      {!puedeGuardar ? <p className="pista">{t.soloTotal}</p> : null}
      {msg ? <p className="exito-general">{msg}</p> : null}
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
      <h3>{t.plantillas}</h3>
      <ul className="wa-plantillas" data-testid="whatsapp-avisos-plantillas">
        {[...porNombre.entries()].map(([nombre, ps]) => (
          <li key={nombre}>
            <code title={nombre}>{nombre}</code>
            {ps[0]?.imagen ? <span className="pista"> · {t.conFoto}</span> : null}{' '}
            {ps.map((p) => (
              <Insignia key={p.idioma} tono={tonoDe(p.estado?.estado)}>
                {p.idioma === 'es' ? 'ES' : 'EN'} ·{' '}
                {t.estados[p.estado?.estado ?? 'sin_crear'] ?? p.estado?.estado}
              </Insignia>
            ))}
            {ps.some((p) => p.estado?.motivo) ? (
              <span className="pista">
                {' '}
                {ps
                  .map((p) => p.estado?.motivo)
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

// ───────── 0.5b-2: el llamado a conectarse cuando la ciudad está en rojo

type AjustesLlamado = {
  encendido: boolean;
  demandaMinima: number;
  factor: number;
  porPersonaDia: number;
  horasEntre: number;
  horaDesde: number;
  horaHasta: number;
  lotePorZona: number;
  zonasApagadas: string[];
};
type DatosLlamado = {
  ajustes: AjustesLlamado;
  resumen: { hoy: number; hoyConectados: number; semana: number; semanaConectados: number };
};

const TL = {
  es: {
    titulo: 'Llamado a conectarse',
    ayuda:
      'Cuando una ciudad está en rojo (muchos pedidos esperando conductor y pocos libres), avisamos en la app y por WhatsApp a los conductores que podrían recibirlos y no están conectados. Cada conductor puede apagarlo en su perfil.',
    encendido: 'Encendido',
    hoy: 'Llamados hoy',
    hoyConectados: 'Se conectaron por el aviso hoy',
    semana: 'Llamados (7 días)',
    tasa: 'Se conectaron (7 días)',
    demandaMinima: 'Pedidos esperando, como mínimo',
    factor: 'Veces más pedidos que conductores libres',
    porPersonaDia: 'Avisos por conductor al día',
    horasEntre: 'Horas entre un aviso y otro',
    horaDesde: 'Desde la hora (de la ciudad)',
    horaHasta: 'Hasta la hora',
    lote: 'Conductores por ciudad en cada vuelta',
    guardar: 'Guardar',
    guardado: 'Guardado.',
    cargando: 'Cargando…',
  },
  en: {
    titulo: 'Call to go online',
    ayuda:
      'When a city is in red (many requests waiting for a driver and few free), we alert in the app and on WhatsApp the drivers who could take them and are offline. Each driver can turn it off in their profile.',
    encendido: 'On',
    hoy: 'Calls today',
    hoyConectados: 'Went online from the alert today',
    semana: 'Calls (7 days)',
    tasa: 'Went online (7 days)',
    demandaMinima: 'Minimum requests waiting',
    factor: 'Times more requests than free drivers',
    porPersonaDia: 'Alerts per driver per day',
    horasEntre: 'Hours between alerts',
    horaDesde: 'From hour (city time)',
    horaHasta: 'Until hour',
    lote: 'Drivers per city each round',
    guardar: 'Save',
    guardado: 'Saved.',
    cargando: 'Loading…',
  },
};

export function LlamadoConectarse({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(TL, idioma);
  const { puedeVer } = usePermisos();
  const [d, setD] = useState<DatosLlamado | null>(null);
  const [a, setA] = useState<AjustesLlamado | null>(null);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    pedir<DatosLlamado>('GET', '/datos/admin/camila/llamado-conectarse')
      .then((x) => {
        setD(x);
        setA(x.ajustes);
      })
      .catch((e: unknown) => setError(e instanceof ErrorApi ? e.message : String(e)));
  }, []);
  if (!d || !a)
    return (
      <section className="flex-tarjeta rez-tarjeta" data-testid="llamado-conectarse">
        <h2>{t.titulo}</h2>
        <p className={error ? 'error-general' : 'pista'}>{error || t.cargando}</p>
      </section>
    );
  const numero = (
    k: keyof AjustesLlamado,
    etiqueta: string,
    min: number,
    max: number,
    paso = 1,
  ) => (
    <label className="campo" key={k}>
      {etiqueta}
      <input
        type="number"
        min={min}
        max={max}
        step={paso}
        value={Number(a[k])}
        onChange={(e) =>
          setA({ ...a, [k]: Math.min(max, Math.max(min, Number(e.target.value) || min)) })
        }
      />
    </label>
  );
  const r = d.resumen;
  return (
    <section className="flex-tarjeta rez-tarjeta" data-testid="llamado-conectarse">
      <h2>{t.titulo}</h2>
      <p className="pista">{t.ayuda}</p>
      <div className="wa-cifras" data-testid="llamado-resumen">
        {[
          [t.hoy, r.hoy],
          [t.hoyConectados, r.hoyConectados],
          [t.semana, r.semana],
          [t.tasa, r.semana ? `${Math.round((r.semanaConectados / r.semana) * 100)} %` : '—'],
        ].map(([etq, n]) => (
          <div key={String(etq)} className="wa-cifra">
            <strong>{n}</strong>
            <span>{etq}</span>
          </div>
        ))}
      </div>
      <fieldset className="rez-sin-marco" disabled={!puedeVer('tickets.configurar')}>
        <label className="casilla-fila">
          <input
            type="checkbox"
            checked={a.encendido}
            onChange={(e) => setA({ ...a, encendido: e.target.checked })}
            data-testid="llamado-encendido"
          />{' '}
          {t.encendido}
        </label>
        <div className="wa-fila">
          {numero('demandaMinima', t.demandaMinima, 1, 100)}
          {numero('factor', t.factor, 1, 10, 0.5)}
          {numero('porPersonaDia', t.porPersonaDia, 0, 5)}
          {numero('horasEntre', t.horasEntre, 1, 24)}
          {numero('horaDesde', t.horaDesde, 0, 23)}
          {numero('horaHasta', t.horaHasta, 1, 24)}
          {numero('lotePorZona', t.lote, 1, 50)}
        </div>
        <button
          type="button"
          className="boton"
          data-testid="llamado-guardar"
          onClick={() => {
            setMsg('');
            setError('');
            pedir('PUT', '/datos/admin/camila/llamado-conectarse', a)
              .then(() => setMsg(t.guardado))
              .catch((e: unknown) => setError(e instanceof ErrorApi ? e.message : String(e)));
          }}
        >
          {t.guardar}
        </button>
      </fieldset>
      {msg ? <p className="exito-general">{msg}</p> : null}
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  );
}
