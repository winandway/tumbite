import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from 'expo-router';
import {
  type Cerca,
  MS_ENTRE_CONSULTAS_CERCA,
  distanciaKm,
  leerCerca,
  puntoDePregunta,
} from '@tumbite/compartido';
import { useSesion, useSondeo } from '@tumbite/movil';
import type { Punto } from '../ubicacion';

/** Si las consultas fallan, lo último que se vio vale este rato; después no se muestra nada viejo. */
export const MS_VIGENCIA_CERCA = 75_000;
/** Afinar el GPS unos metros no borra lo que ya se ve. */
const KM_MISMO_LUGAR = 0.4;

type Leido = { punto: Punto; datos: Cerca | null; en: number };
// Lo último leído, para que la portada y «Pedir viaje» no arranquen en blanco al pasar de una a otra.
let ultimo: Leido | null = null;

export type EstadoCerca =
  /** Todavía no llega la primera respuesta (se guarda el lugar para que nada salte). */
  | { estado: 'cargando'; datos: null }
  /** Sin ubicación, sin cobertura, apagado o sin red: la pantalla queda como siempre. */
  | { estado: 'no'; datos: null }
  | { estado: 'si'; datos: Cerca };

/**
 * C-CERCA-ANTES-DE-PEDIR (30 dic 2026) — todos los países. Cuántas motos y carros libres hay cerca de
 * `punto` y en unos cuántos minutos llegan. Pregunta cada 25 segundos SOLO con la pantalla a la vista:
 * al cambiar de pantalla o mandar la app atrás, se detiene. Nunca pide la ubicación ni muestra un
 * error: si algo falla, la app sigue pidiendo como siempre.
 */
export function useCerca(punto: Punto | null, activo = true): EstadoCerca {
  const { api } = useSesion();
  const [leido, setLeido] = useState<Leido | null>(ultimo);
  const [enfocada, setEnfocada] = useState(false);
  const [despierta, setDespierta] = useState(AppState.currentState !== 'background');
  useFocusEffect(
    useCallback(() => {
      setEnfocada(true);
      return () => setEnfocada(false);
    }, []),
  );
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
      const r = await api.pedir<unknown>('GET', `/datos/viajes/cerca?lat=${lat}&lng=${lng}`);
      // La persona ya movió la recogida: esta respuesta es de otro lugar.
      if (claveAhora.current !== clave) return;
      ultimo = { punto: aqui, datos: leerCerca(r), en: Date.now() };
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
  }, [api, clave]);
  useSondeo(preguntar, MS_ENTRE_CONSULTAS_CERCA, Boolean(clave) && enfocada && despierta);

  if (!p) return { estado: 'no', datos: null };
  if (leido && distanciaKm(leido.punto, p) <= KM_MISMO_LUGAR)
    return leido.datos ? { estado: 'si', datos: leido.datos } : { estado: 'no', datos: null };
  // Donde la última vez no hubo nada que mostrar, no se guarda el lugar: aparece si llega.
  return leido && !leido.datos
    ? { estado: 'no', datos: null }
    : { estado: 'cargando', datos: null };
}
