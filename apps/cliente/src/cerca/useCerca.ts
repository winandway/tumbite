import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { type Cerca, distanciaKm, leerCerca, puntoDePregunta } from '@tumbite/compartido';
import { almacenTelefono, useSesion, useSondeo } from '@tumbite/movil';
import type { Punto } from '../ubicacion';
import { mientrasLlega } from './logicaCerca';

/** Si las consultas fallan, lo último que se vio vale este rato; después no se muestra nada viejo. */
export const MS_VIGENCIA_CERCA = 75_000;
/** Afinar el GPS unos metros no borra lo que ya se ve. */
const KM_MISMO_LUGAR = 0.4;

type Leido = { punto: Punto; datos: Cerca | null; en: number };
// Lo último leído, para que la portada y «Pedir viaje» no arranquen en blanco al pasar de una a otra.
let ultimo: Leido | null = null;

// Si la última vez el servidor lo tenía encendido (se guarda en el teléfono; undefined = sin leer).
const LLAVE_ENCENDIDO = 'cerca-encendido';
let encendidoLaUltimaVez: boolean | undefined;
function recordarEncendido(si: boolean) {
  if (encendidoLaUltimaVez === si) return;
  encendidoLaUltimaVez = si;
  void Promise.resolve(almacenTelefono.guardar(LLAVE_ENCENDIDO, si ? 'si' : 'no')).catch(
    (e: unknown) => console.warn('cerca: no se pudo recordar', e),
  );
}

export type EstadoCerca =
  /** Falta la primera respuesta y la última vez salió: se guarda el lugar, vacío. */
  | { estado: 'cargando'; datos: null }
  /** Movió la recogida: el mapa se queda y los vehículos vienen en camino. */
  | { estado: 'moviendo'; datos: null }
  /** Sin ubicación, sin cobertura, apagado o sin red: la pantalla queda como siempre. */
  | { estado: 'no'; datos: null }
  | { estado: 'si'; datos: Cerca };

/**
 * C-CERCA-ANTES-DE-PEDIR (30 dic 2026) — todos los países. Cuántas motos y carros libres hay cerca de
 * `punto` y en unos cuántos minutos llegan. Pregunta cada `cadaMs` SOLO con la pantalla a la vista:
 * al cambiar de pantalla o mandar la app atrás, se detiene. Nunca pide la ubicación ni muestra un
 * error: si algo falla, la app sigue pidiendo como siempre.
 */
export function useCerca(
  punto: Punto | null,
  {
    activo = true,
    cadaMs,
    cotizaciones = '',
  }: {
    activo?: boolean;
    cadaMs: number;
    /** Las cotizaciones en pantalla, separadas por comas: cuenta a quien podría tomar ESE viaje. */
    cotizaciones?: string;
  },
): EstadoCerca {
  const { api } = useSesion();
  const [leido, setLeido] = useState<Leido | null>(ultimo);
  const [enfocada, setEnfocada] = useState(false);
  const [recordado, setRecordado] = useState(encendidoLaUltimaVez);
  const [despierta, setDespierta] = useState(AppState.currentState !== 'background');
  useFocusEffect(
    useCallback(() => {
      setEnfocada(true);
      return () => setEnfocada(false);
    }, []),
  );
  useEffect(() => {
    if (encendidoLaUltimaVez !== undefined) return;
    void Promise.resolve(almacenTelefono.leer(LLAVE_ENCENDIDO))
      .then((x) => {
        encendidoLaUltimaVez ??= x === 'si';
        setRecordado(encendidoLaUltimaVez);
      })
      .catch((e: unknown) => console.warn('cerca: no se pudo leer lo recordado', e));
  }, []);
  useEffect(() => {
    const s = AppState.addEventListener('change', (e) => setDespierta(e === 'active'));
    return () => s.remove();
  }, []);

  const p = punto && activo ? puntoDePregunta(punto) : null;
  const clave = p ? `${p.lat},${p.lng}` : '';
  const claveAhora = useRef(clave);
  useEffect(() => {
    claveAhora.current = clave;
  }, [clave]);

  const preguntar = useCallback(async () => {
    const [lat, lng] = clave.split(',').map(Number);
    if (lat == null || lng == null) return;
    const aqui = { lat, lng };
    try {
      const r = await api.pedir<unknown>(
        'GET',
        `/datos/viajes/cerca?lat=${lat}&lng=${lng}${cotizaciones ? `&cotizaciones=${cotizaciones}` : ''}`,
      );
      // La persona ya movió la recogida: esta respuesta es de otro lugar.
      if (claveAhora.current !== clave) return;
      ultimo = { punto: aqui, datos: leerCerca(r), en: Date.now() };
      recordarEncendido(ultimo.datos != null);
      setLeido(ultimo);
    } catch (e) {
      console.warn('cerca: no se pudo leer', e);
      if (claveAhora.current !== clave) return false;
      const vale =
        ultimo?.datos != null &&
        distanciaKm(ultimo.punto, aqui) <= KM_MISMO_LUGAR &&
        Date.now() - ultimo.en < MS_VIGENCIA_CERCA;
      if (!vale) {
        ultimo = { punto: aqui, datos: null, en: Date.now() };
        setLeido(ultimo);
      }
      return false;
    }
  }, [api, clave, cotizaciones]);
  useSondeo(preguntar, cadaMs, Boolean(clave) && enfocada && despierta);

  if (!p) return { estado: 'no', datos: null };
  if (leido && distanciaKm(leido.punto, p) <= KM_MISMO_LUGAR)
    return leido.datos ? { estado: 'si', datos: leido.datos } : { estado: 'no', datos: null };
  return {
    estado: mientrasLlega({
      antes: leido ? (leido.datos ? 'encendido' : 'apagado') : null,
      encendidoLaUltimaVez: recordado === true,
    }),
    datos: null,
  };
}
