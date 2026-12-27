import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import type { Api } from '@tumbite/compartido';
import { useHojaAnuncio, useSesion } from '@tumbite/movil';
import {
  type DatosHojaCargas,
  type FichaDeCamion,
  type Reparto,
  type RespuestaCargas,
  type RespuestaFicha,
  cargasQueSaltan,
  esAvisoDeCargaNueva,
  hojaPuedeSaltar,
  juntarHoja,
  perdidasNuevas,
} from './logica';
import { vistasDe } from './memoriaCargas';

const FRESCO_MS = 60_000;

/**
 * C-CAMIONES-CLASIFICADOS (26 dic 2026, Richard: «que cuando él se conecte, le salte la oferta que le
 * hicieron en su camión») — Venezuela. Cuándo sale «Cargas para tu camión»: al abrir Driver, al
 * conectarse y al llegar el aviso con la app abierta. Lee solo cuando puede saltar: con un viaje, una
 * oferta u otra hoja en pantalla espera, y al quedar libre lee de nuevo. No pregunta nada si la persona
 * no tiene un camión.
 */
export function useHojaCargas({
  api,
  vista,
  conCamion,
  conectado,
  ocupado,
  otraHoja,
}: {
  api: Api;
  vista: string;
  /** Tiene la entrada «Camiones»: un camión aprobado en una ciudad abierta. */
  conCamion: boolean;
  conectado: boolean;
  /** Viaje, pedido, oferta o bloque en curso. */
  ocupado: boolean;
  /** Otra hoja de Driver abierta o por salir. */
  otraHoja: boolean;
}) {
  const { usuario, permisosPorExplicar } = useSesion();
  const uid = usuario?.id ?? '';
  const anuncio = useHojaAnuncio();
  const [hoja, setHoja] = useState<DatosHojaCargas | null>(null);
  const [camiones, setCamiones] = useState<FichaDeCamion[]>([]);
  const [aviso, setAviso] = useState(0);
  const leidaEn = useRef(0);
  const libre =
    conCamion &&
    uid !== '' &&
    hojaPuedeSaltar({
      enInicio: vista === 'inicio',
      ocupado,
      otraHoja: otraHoja || anuncio !== 'cerrada' || permisosPorExplicar,
    });

  // En Camiones ya ve la lista completa: la hoja no vuelve a salir con lo mismo.
  const [vistaAntes, setVistaAntes] = useState(vista);
  if (vistaAntes !== vista) {
    setVistaAntes(vista);
    if (vista === 'camiones') setHoja(null);
  }

  const leer = useCallback(async () => {
    try {
      const r = await api.pedir<RespuestaCargas>('GET', '/datos/conductor/camiones/cargas');
      const vistas = await vistasDe(uid);
      const nuevas = {
        cargas: cargasQueSaltan(r.cargas, vistas),
        perdidas: perdidasNuevas(r.perdidas, vistas),
      };
      if (nuevas.cargas.length) {
        // Solo para elegir con cuál camión: si falla, la hoja sale igual y lo escoge el servidor.
        const ficha = await api
          .pedir<RespuestaFicha>('GET', '/datos/conductor/camiones/ficha')
          .catch((e: unknown) => {
            console.warn('camiones: no se pudieron leer sus camiones', e);
            return null;
          });
        if (ficha) setCamiones(ficha.camiones);
      }
      setHoja((antes) => juntarHoja(antes, r.cargas, nuevas));
    } catch (e) {
      leidaEn.current = 0;
      console.warn('camiones: no se pudieron leer las cargas para la hoja', e);
    }
  }, [api, uid]);

  // Conectarse o recibir el aviso de una carga pide leer ya, sin esperar el minuto.
  const conectadoAntes = useRef(false);
  const avisoLeido = useRef(0);
  useEffect(() => {
    if (!libre) return;
    const yaMismo = (conectado && !conectadoAntes.current) || aviso !== avisoLeido.current;
    conectadoAntes.current = conectado;
    avisoLeido.current = aviso;
    if (!yaMismo && Date.now() - leidaEn.current < FRESCO_MS) return;
    leidaEn.current = Date.now();
    void leer();
  }, [libre, conectado, aviso, leer]);

  // Al volver a la app, como mucho una vez por minuto.
  useEffect(() => {
    if (!libre) return;
    const sub = AppState.addEventListener('change', (e) => {
      if (e !== 'active' || Date.now() - leidaEn.current < FRESCO_MS) return;
      leidaEn.current = Date.now();
      void leer();
    });
    return () => sub.remove();
  }, [libre, leer]);

  // En vivo: el aviso de una carga con la app abierta. La notificación sale igual, con su sonido.
  useEffect(() => {
    if (!conCamion || Platform.OS === 'web') return;
    let vivo = true;
    let quitar: (() => void) | null = null;
    void import('expo-notifications')
      .then((N) => {
        if (!vivo) return;
        const sub = N.addNotificationReceivedListener((n) => {
          if (esAvisoDeCargaNueva(n.request.content.data as Record<string, unknown>))
            setAviso((x) => x + 1);
        });
        quitar = () => sub.remove();
      })
      .catch((e: unknown) => console.warn('camiones: no se pudo escuchar el aviso de cargas', e));
    return () => {
      vivo = false;
      quitar?.();
    };
  }, [conCamion]);

  const cerrar = useCallback(() => setHoja(null), []);
  const quitar = useCallback(
    (id: string) => setHoja((h) => (h ? { ...h, cargas: h.cargas.filter((c) => c.id !== id) } : h)),
    [],
  );
  const contestada = useCallback(
    (id: string, miRespuesta: Reparto) =>
      setHoja((h) =>
        h ? { ...h, cargas: h.cargas.map((c) => (c.id === id ? { ...c, miRespuesta } : c)) } : h,
      ),
    [],
  );
  return {
    uid,
    datos: hoja,
    camiones,
    visible: libre && Boolean(hoja && (hoja.cargas.length || hoja.perdidas.length)),
    cerrar,
    quitar,
    contestada,
  };
}

export type HojaDeCargas = ReturnType<typeof useHojaCargas>;
