import { useEffect, useState } from 'react';
import { Bike, Bus, Car, CarFront, Motorbike, Package, Truck, Users } from 'lucide-react';
import {
  type FlotaVerificaciones as Flota,
  type GrupoFlota,
  type Idioma,
  enIdioma,
  nombreGrupoFlota,
} from '@tumbite/compartido';
import { AyudaAqui } from './AyudaAqui';
import { pedir } from './api';

/**
 * C-VERIFICACIONES-FLOTA (12 dic 2026, orden de Richard por Gerencia: «quiero saber ahorita cuántos
 * autos tengo, cuántas motos, cuántos camiones, cuántas camionetas… y cada vez, cuántas están
 * conectadas, por si voy a enviar una promoción») — todos los países. La franja de flota de
 * Verificaciones, siempre arriba: una ficha por grupo con dos números (cuántos hay aprobados y cuántos
 * están conectados ahora) y el total de personas. Sigue a los filtros de lugar y de cuentas.
 *
 * - Tocar una ficha filtra la lista por ese grupo; tocarla otra vez quita el filtro.
 * - Se actualiza sola: al cambiar un filtro, cuando llega algo nuevo a Verificaciones (`vuelta`) y
 *   cada minuto mientras la pestaña está a la vista. Solo LEE: mirar no escribe nada.
 */
export const REFRESCO_FLOTA_MS = 60_000;

const T = {
  es: {
    titulo: 'Flota',
    aqui: (lugar: string) => `Flota · ${lugar}`,
    conductores: (n: number) => (n === 1 ? '1 conductor' : `${n} conductores`),
    conectados: (n: number) => (n === 1 ? '1 conectado' : `${n} conectados`),
    conectadas: (n: number) => (n === 1 ? '1 conectada' : `${n} conectadas`),
    ver: (grupo: string) => `Ver solo ${grupo.toLowerCase()} en la lista`,
    quitar: (grupo: string) => `Quitar el filtro de ${grupo.toLowerCase()}`,
    error: 'No se pudo leer la flota.',
    reintentar: 'Reintentar',
    cargando: 'Contando la flota…',
  },
  en: {
    titulo: 'Fleet',
    aqui: (lugar: string) => `Fleet · ${lugar}`,
    conductores: (n: number) => (n === 1 ? '1 driver' : `${n} drivers`),
    conectados: (n: number) => `${n} online`,
    conectadas: (n: number) => `${n} online`,
    ver: (grupo: string) => `Show only ${grupo.toLowerCase()} in the list`,
    quitar: (grupo: string) => `Remove the ${grupo.toLowerCase()} filter`,
    error: 'Could not read the fleet.',
    reintentar: 'Retry',
    cargando: 'Counting the fleet…',
  },
};

const ICONOS: Record<GrupoFlota, typeof Car> = {
  moto: Motorbike,
  // C-MOTOCARGA (13 dic 2026): la moto de tres ruedas con cajón de carga.
  motocarga: Package,
  // C-MOTOCARRO (13 dic 2026): la moto de tres ruedas cerrada, con techo (pasajeros y carga).
  motocarro: Bus,
  auto: Car,
  camioneta: CarFront,
  camion: Truck,
  otro: Bike,
};

/** Lee la franja con los filtros de la pantalla y la vuelve a leer sola. */
export function useFlota(consulta: string, vuelta: number) {
  const [estado, setEstado] = useState<{ clave: string; flota: Flota | null; error: boolean }>({
    clave: '',
    flota: null,
    error: false,
  });
  const [tic, setTic] = useState(0);
  useEffect(() => {
    // Con la pestaña en segundo plano no se pide nada; al volver, se lee de una vez.
    const reloj = setInterval(() => {
      if (document.visibilityState !== 'hidden') setTic((x) => x + 1);
    }, REFRESCO_FLOTA_MS);
    const alVolver = () => {
      if (document.visibilityState !== 'hidden') setTic((x) => x + 1);
    };
    document.addEventListener('visibilitychange', alVolver);
    return () => {
      clearInterval(reloj);
      document.removeEventListener('visibilitychange', alVolver);
    };
  }, []);
  useEffect(() => {
    let vivo = true;
    pedir<Flota>('GET', `/datos/admin/kyc/flota${consulta ? `?${consulta}` : ''}`)
      .then((f) => {
        if (!vivo) return;
        const bien = Array.isArray(f?.grupos) && Boolean(f?.total);
        setEstado((ant) => ({
          clave: consulta,
          flota: bien ? f : ant.clave === consulta ? ant.flota : null,
          error: !bien,
        }));
      })
      .catch(() => {
        // Un fallo de red no borra los números que ya se veían de ESTOS filtros.
        if (vivo)
          setEstado((ant) => ({
            clave: consulta,
            flota: ant.clave === consulta ? ant.flota : null,
            error: true,
          }));
      });
    return () => {
      vivo = false;
    };
  }, [consulta, vuelta, tic]);
  const alDia = estado.clave === consulta;
  return {
    flota: alDia ? estado.flota : null,
    error: alDia && estado.error,
    reintentar: () => setTic((x) => x + 1),
  };
}

export function FlotaVerificaciones({
  consulta,
  vuelta,
  lugar,
  elegido,
  alElegir,
  idioma,
}: {
  /** Los filtros de lugar y de cuentas de la pantalla, ya como consulta (`zona=…&cuentas=…`). */
  consulta: string;
  /** Sube cuando llega algo nuevo a Verificaciones: la franja se vuelve a leer. */
  vuelta: number;
  /** El nombre del lugar filtrado («Ciudad Guayana»), o vacío con todas las ciudades. */
  lugar: string;
  elegido: GrupoFlota | '';
  alElegir: (g: GrupoFlota | '') => void;
  idioma: Idioma;
}) {
  const t = enIdioma(T, idioma);
  const { flota, error, reintentar } = useFlota(consulta, vuelta);
  const femenino = (g: GrupoFlota) => g === 'moto' || g === 'motocarga' || g === 'camioneta';
  return (
    <section
      className="kyc-flota"
      aria-label={lugar ? t.aqui(lugar) : t.titulo}
      data-testid="flota-verificaciones"
    >
      <div className="kyc-flota-total" data-testid="flota-total">
        <span className="kyc-flota-nombre">
          <Users size={16} aria-hidden="true" /> {lugar ? t.aqui(lugar) : t.titulo}
          <AyudaAqui guia="verifications-fleet" idioma={idioma} />
        </span>
        {flota ? (
          <>
            <strong className="kyc-flota-numero">{t.conductores(flota.total.conductores)}</strong>
            <span className="kyc-flota-conectados" data-hay={flota.total.conectados > 0}>
              <span className="kyc-flota-punto" aria-hidden="true" />
              {t.conectados(flota.total.conectados)}
            </span>
          </>
        ) : error ? (
          <span className="suave" role="alert">
            {t.error}{' '}
            <button type="button" className="enlace" onClick={reintentar}>
              {t.reintentar}
            </button>
          </span>
        ) : (
          <span className="suave" role="status">
            {t.cargando}
          </span>
        )}
      </div>
      {(flota?.grupos ?? []).map((g) => {
        const Icono = ICONOS[g.grupo];
        const nombre = nombreGrupoFlota(g.grupo, idioma);
        const activo = elegido === g.grupo;
        return (
          <button
            key={g.grupo}
            type="button"
            className={activo ? 'kyc-flota-ficha activa' : 'kyc-flota-ficha'}
            aria-pressed={activo}
            title={activo ? t.quitar(nombre) : t.ver(nombre)}
            onClick={() => alElegir(activo ? '' : g.grupo)}
            data-testid={`flota-${g.grupo}`}
          >
            <span className="kyc-flota-nombre">
              <Icono size={18} aria-hidden="true" /> {nombre}
            </span>
            <strong className="kyc-flota-numero" data-testid={`flota-${g.grupo}-hay`}>
              {g.vehiculos}
            </strong>
            <span
              className="kyc-flota-conectados"
              data-hay={g.conectados > 0}
              data-testid={`flota-${g.grupo}-conectados`}
            >
              <span className="kyc-flota-punto" aria-hidden="true" />
              {femenino(g.grupo) ? t.conectadas(g.conectados) : t.conectados(g.conectados)}
            </span>
          </button>
        );
      })}
    </section>
  );
}
