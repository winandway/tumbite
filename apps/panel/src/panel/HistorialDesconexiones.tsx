import { useEffect, useState } from 'react';
import { enIdioma, type Idioma, textoRechazoConexion } from '@tumbite/compartido';
import { pedir } from './api';
import { pedir as pedirZona } from '../agente/zonaPanel';
import { haceCuanto } from './armazon/Campana';

/**
 * C-HISTORIAL-DESCONEXIONES (9 dic 2026, emergencia de Guayana) — todos los países. Quién se
 * desconectó en las últimas 72 horas, por qué, desde dónde (servidor, app, el conductor o el equipo)
 * y con qué versión de la app, más los avisos «Abre Divoox Driver» que se le dieron antes. La ven el
 * superadmin (en «Cuentas trabadas») y el Gerente de Zona (en «Mi equipo», solo su ciudad). Solo lee.
 * C-CONEXION-INTENTOS (26 dic 2026): también cuándo logró conectarse y por qué no pudo.
 */
export type EventoConexion = {
  id: number;
  conductor_id: string;
  nombre: string | null;
  zona_id: string | null;
  evento: 'aviso_senal' | 'desconectado' | 'conectado' | 'rechazado';
  motivo: string;
  /** Solo en `rechazado` y para el equipo: el código corto y cuántas veces lo intentó. */
  detalle?: string | null;
  veces?: number;
  origen: string;
  plataforma: string | null;
  version: string | null;
  en: string;
};

const T = {
  es: {
    titulo: (n: number) =>
      `Conexiones y desconexiones de las últimas 72 horas (${n} ${n === 1 ? 'desconexión' : 'desconexiones'})`,
    detalle:
      'Cada desconexión con su motivo, quién la hizo y la versión de la app. Antes de desconectar por falta de señal, el conductor recibe el aviso «Abre Divoox Driver». También sale cuándo se conectó y, si no pudo, por qué.',
    vacio: 'No hay conexiones ni desconexiones en las últimas 72 horas.',
    error: 'No pudimos leer el historial. Vuelve a intentar en un momento.',
    aviso: 'Aviso «Abre Divoox Driver»',
    desconectado: 'Desconectado',
    conectado: 'Se conectó',
    rechazado: (motivo: string) => `No pudo conectarse: ${motivo}`,
    codigo: (x: string) => `Código: ${x}`,
    veces: (n: number) => `Lo intentó ${n} veces`,
    sinNombre: 'Conductor',
    app: 'App',
    sinVersion: 'versión desconocida',
    motivos: {
      sin_senal: 'Sin recibir su ubicación',
      ofertas_sin_respuesta: 'No respondió 3 ofertas seguidas',
      conductor: 'Se desconectó por su cuenta',
      equipo: 'Lo desconectó el equipo',
      cuenta_suspendida: 'Cuenta suspendida',
      otra_sesion: 'Entró en otro celular',
      bloque_flex: 'Tomó un bloque de Flex',
      sin_motivo: 'Sin motivo registrado',
    } as Record<string, string>,
    origenes: {
      servidor: 'Servidor',
      app: 'App',
      conductor: 'Conductor',
      equipo: 'Equipo',
    } as Record<string, string>,
  },
  en: {
    titulo: (n: number) =>
      `Connections and disconnections in the last 72 hours (${n} ${n === 1 ? 'disconnection' : 'disconnections'})`,
    detalle:
      'Each disconnection with its reason, who did it and the app version. Before going offline for lack of signal, the driver gets an “Open Divoox Driver” message. It also shows when they went online and, if they couldn’t, why.',
    vacio: 'No connections or disconnections in the last 72 hours.',
    error: 'We couldn’t load the history. Try again in a moment.',
    aviso: '“Open Divoox Driver” message',
    desconectado: 'Went offline',
    conectado: 'Went online',
    rechazado: (motivo: string) => `Couldn’t go online: ${motivo}`,
    codigo: (x: string) => `Code: ${x}`,
    veces: (n: number) => `Tried ${n} times`,
    sinNombre: 'Driver',
    app: 'App',
    sinVersion: 'unknown version',
    motivos: {
      sin_senal: 'Location not received',
      ofertas_sin_respuesta: 'Didn’t answer 3 requests in a row',
      conductor: 'Went offline themselves',
      equipo: 'Taken offline by the team',
      cuenta_suspendida: 'Account suspended',
      otra_sesion: 'Signed in on another phone',
      bloque_flex: 'Took a Flex block',
      sin_motivo: 'No reason recorded',
    } as Record<string, string>,
    origenes: {
      servidor: 'Server',
      app: 'App',
      conductor: 'Driver',
      equipo: 'Team',
    } as Record<string, string>,
  },
};

const CLASE = {
  aviso_senal: 'aviso',
  desconectado: 'fuera',
  conectado: 'dentro',
  rechazado: 'no-pudo',
} as const;

const enMinuscula = (x: string) => x.charAt(0).toLowerCase() + x.slice(1);

export function HistorialDesconexiones({ ruta, idioma }: { ruta: string; idioma: Idioma }) {
  const zona = ruta.startsWith('/datos/agent/');
  const t = enIdioma(T, idioma);
  const [eventos, setEventos] = useState<EventoConexion[] | null>(null);
  const [fallo, setFallo] = useState(false);
  useEffect(() => {
    let vivo = true;
    const consultar = zona ? pedirZona : pedir;
    consultar<{ eventos: EventoConexion[] }>('GET', ruta)
      .then((r) => vivo && setEventos(r.eventos ?? []))
      .catch(() => vivo && setFallo(true));
    return () => {
      vivo = false;
    };
  }, [ruta, zona]);
  const desconexiones = (eventos ?? []).filter((e) => e.evento === 'desconectado').length;
  return (
    <details className="historial-desconexiones" data-testid="historial-desconexiones">
      <summary>
        <strong>{t.titulo(desconexiones)}</strong>
      </summary>
      {!zona && <p className="suave">{t.detalle}</p>}
      {fallo ? (
        <p className="error-general" role="alert">
          {t.error}
        </p>
      ) : eventos === null ? null : eventos.length === 0 ? (
        <p className="suave">{t.vacio}</p>
      ) : (
        <ul className="historial-desconexiones-lista">
          {eventos.map((e) => (
            <li
              key={`${e.evento}-${e.id}`}
              className={`historial-desconexion ${CLASE[e.evento] ?? ''}`}
              data-testid="historial-desconexion"
            >
              <span className="historial-desconexion-quien">
                <strong>{e.nombre || t.sinNombre}</strong>
                <small className="suave">{haceCuanto(e.en, idioma)}</small>
              </span>
              <span className="historial-desconexion-que">
                {e.evento === 'conectado' ? (
                  <strong>{t.conectado}</strong>
                ) : e.evento === 'rechazado' ? (
                  <>
                    <strong>
                      {t.rechazado(enMinuscula(textoRechazoConexion(e.motivo, idioma)))}
                    </strong>
                    {!zona &&
                      e.detalle &&
                      (e.motivo === 'otro' || e.motivo === 'fallo_servidor') && (
                        <small className="suave">{t.codigo(e.detalle)}</small>
                      )}
                    {(e.veces ?? 1) > 1 && <small>{t.veces(e.veces ?? 1)}</small>}
                  </>
                ) : (
                  <>
                    <strong>{e.evento === 'aviso_senal' ? t.aviso : t.desconectado}</strong>
                    <small>{t.motivos[e.motivo] ?? (zona ? t.motivos.sin_motivo : e.motivo)}</small>
                  </>
                )}
              </span>
              {!zona && (
                <span className="historial-desconexion-donde">
                  <small>{t.origenes[e.origen] ?? e.origen}</small>
                  <small className="suave">
                    {t.app}: {[e.plataforma, e.version ?? t.sinVersion].filter(Boolean).join(' ')}
                  </small>
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </details>
  );
}
