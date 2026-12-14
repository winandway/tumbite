import { useCallback, useEffect, useState } from 'react';
import { type Idioma, enIdioma } from '@tumbite/compartido';
import { pedir } from './api';
import { Pastilla, Tarjeta, type Tono } from './armazon/Piezas';

/**
 * C-ASISTENTE-BUSQUEDA · «Viajes sin conductor ahora» (14 dic 2026, Richard por Gerencia). Arriba de
 * «En vivo»: cada viaje que lleva buscando conductor, con su motivo en palabras («no hay carros
 * conectados», «el único carro conectado lo rechazó»), cuántos aprobados de ese tipo están
 * desconectados en la ciudad y a cuántos ya se les avisó, y lo último que se le dijo al pasajero.
 * Se pone al día cada 15 segundos mientras la pestaña está a la vista. Sin viajes esperando, no ocupa
 * lugar.
 */

type Motivo = 'ofreciendo' | 'buscando' | 'sin_conectados' | 'todos_rechazaron' | 'todos_ocupados';

export type ViajeSinConductor = {
  id: string;
  zona: string;
  servicio: string;
  segundos: number;
  motivo: Motivo;
  conectados: number;
  libres: number;
  rechazaron: number;
  ignoraron: number;
  kmCercano: number | null;
  desconectados: number;
  avisados: number;
  otroCerca: string | null;
  mensaje: string | null;
};

const PLURAL = {
  es: { moto: 'motos', carro: 'carros', otro: 'conductores' },
  en: { moto: 'motorcycles', carro: 'cars', otro: 'drivers' },
};
const SINGULAR = {
  es: { moto: 'moto', carro: 'carro', otro: 'conductor' },
  en: { moto: 'motorcycle', carro: 'car', otro: 'driver' },
};

const nombre = (s: string, idioma: Idioma, plural: boolean) => {
  const d = (plural ? PLURAL : SINGULAR)[idioma === 'en' ? 'en' : 'es'];
  return s === 'moto' ? d.moto : s === 'carro' ? d.carro : d.otro;
};

const T = {
  es: {
    titulo: 'Viajes sin conductor ahora',
    hace: (s: number) =>
      s < 60 ? `buscando hace ${s} s` : `buscando hace ${Math.floor(s / 60)} min`,
    motivo: (v: ViajeSinConductor, idioma: Idioma) => {
      const pl = nombre(v.servicio, idioma, true);
      const uno = nombre(v.servicio, idioma, false);
      if (v.motivo === 'sin_conectados') return `No hay ${pl} conectados`;
      if (v.motivo === 'todos_ocupados') return `Los ${pl} conectados están ocupados`;
      if (v.motivo === 'todos_rechazaron')
        return v.conectados === 1
          ? `El único ${uno} conectado lo rechazó`
          : `Los ${v.conectados} ${pl} conectados lo rechazaron o no respondieron`;
      if (v.motivo === 'ofreciendo') return `Se le está ofreciendo a un ${uno}`;
      return `Buscando entre ${v.libres} ${pl} libres`;
    },
    desconectados: (n: number, s: string, idioma: Idioma, avisados: number) =>
      n === 0
        ? `No hay ${nombre(s, idioma, true)} aprobados desconectados en la ciudad`
        : `${n} ${nombre(s, idioma, n !== 1)} aprobados desconectados · avisados: ${avisados}`,
    otro: (s: string, idioma: Idioma) => `Hay ${nombre(s, idioma, true)} libres cerca`,
    dijo: 'Al pasajero:',
  },
  en: {
    titulo: 'Trips without a driver right now',
    hace: (s: number) =>
      s < 60 ? `searching for ${s} s` : `searching for ${Math.floor(s / 60)} min`,
    motivo: (v: ViajeSinConductor, idioma: Idioma) => {
      const pl = nombre(v.servicio, idioma, true);
      const uno = nombre(v.servicio, idioma, false);
      if (v.motivo === 'sin_conectados') return `No ${pl} online`;
      if (v.motivo === 'todos_ocupados') return `The online ${pl} are busy`;
      if (v.motivo === 'todos_rechazaron')
        return v.conectados === 1
          ? `The only online ${uno} declined it`
          : `The ${v.conectados} online ${pl} declined it or didn’t answer`;
      if (v.motivo === 'ofreciendo') return `Being offered to a ${uno}`;
      return `Searching among ${v.libres} free ${pl}`;
    },
    desconectados: (n: number, s: string, idioma: Idioma, avisados: number) =>
      n === 0
        ? `No approved ${nombre(s, idioma, true)} offline in the city`
        : `${n} approved ${nombre(s, idioma, n !== 1)} offline · notified: ${avisados}`,
    otro: (s: string, idioma: Idioma) => `There are free ${nombre(s, idioma, true)} nearby`,
    dijo: 'To the rider:',
  },
};

const TONO: Record<Motivo, Tono> = {
  sin_conectados: 'problema',
  todos_rechazaron: 'problema',
  todos_ocupados: 'espera',
  ofreciendo: 'neutro',
  buscando: 'neutro',
};

export function ViajesSinConductorAhora({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const [viajes, setViajes] = useState<ViajeSinConductor[]>([]);
  const leer = useCallback(() => {
    pedir<{ viajes: ViajeSinConductor[] }>('GET', '/datos/admin/viajes-sin-conductor')
      .then((r) => setViajes(Array.isArray(r?.viajes) ? r.viajes : []))
      // La lista es un extra de «En vivo»: si falla, el tablero sigue y el fallo queda en la consola.
      .catch((e: unknown) => console.warn('viajes sin conductor: no se pudo leer', e));
  }, []);
  useEffect(() => {
    leer();
    const i = setInterval(() => {
      if (document.visibilityState === 'visible') leer();
    }, 15_000);
    return () => clearInterval(i);
  }, [leer]);
  if (!viajes.length) return null;
  return (
    <Tarjeta titulo={t.titulo} className="viajes-sin-conductor">
      <ul className="lista-limpia" data-testid="viajes-sin-conductor">
        {viajes.map((v) => (
          <li key={v.id} data-testid={`sin-conductor-${v.id}`} style={{ padding: '10px 0' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
              <Pastilla tono={TONO[v.motivo]}>{t.motivo(v, idioma)}</Pastilla>
              <strong>{v.zona}</strong>
              <span className="suave">· {t.hace(v.segundos)}</span>
            </div>
            <p className="suave" style={{ margin: '4px 0 0' }}>
              {t.desconectados(v.desconectados, v.servicio, idioma, v.avisados)}
              {v.otroCerca ? ` · ${t.otro(v.otroCerca, idioma)}` : ''}
            </p>
            {v.mensaje ? (
              <p style={{ margin: '4px 0 0' }}>
                <span className="suave">{t.dijo}</span> {v.mensaje}
              </p>
            ) : null}
          </li>
        ))}
      </ul>
    </Tarjeta>
  );
}
