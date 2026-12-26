import { useState } from 'react';
import {
  ErrorApi,
  type Idioma,
  almacenNavegador,
  enIdioma,
  horaDeCiudadNueva,
  mismaHoraTodoElAno,
  useBorrador,
  zonaHorariaReal,
} from '@tumbite/compartido';
import { AvisoBorrador } from './AvisoBorrador';
import { AyudaAqui } from './AyudaAqui';
import { pedir } from './api';

/**
 * C-ZONA-HORA-ESTADO (26 dic 2026) — todos los países. La hora, el radio y el punto central de una ciudad
 * que ya existe, a la vista en su tarjeta, y la forma segura de corregirlos: viaja solo lo escrito, y lo
 * demás se queda como estaba (C-ZONA-GUARDAR-SIN-PISAR).
 */
const T = {
  es: {
    hora: 'Zona horaria',
    radio: 'Radio (km)',
    lat: 'Latitud del centro',
    lng: 'Longitud del centro',
    centro: 'Centro',
    otraHora: (h: string) => `Por su estado debería ser ${h}. Compruébala y corrígela.`,
    quizas: (h: string) => `Por su ubicación podría ser ${h}. Compruébala.`,
    confirmar:
      'Su estado tiene dos zonas horarias, o no lo sabemos. Confirma que esta es la hora de la ciudad.',
    corregir: 'Corregir hora o cobertura',
    ayuda: 'Escribe solo lo que quieras cambiar. Lo que dejes vacío se queda como está.',
    guardar: 'Guardar cambios',
    cancelar: 'Cancelar',
    noExiste: 'Esa zona horaria no existe. Elígela de la lista, como America/Chicago.',
    numeros: 'El radio, la latitud y la longitud van en números.',
  },
  en: {
    hora: 'Time zone',
    radio: 'Radius (km)',
    lat: 'Center latitude',
    lng: 'Center longitude',
    centro: 'Center',
    otraHora: (h: string) => `Based on its state, it should be ${h}. Check it and fix it.`,
    quizas: (h: string) => `Based on its location, it could be ${h}. Check it.`,
    confirmar:
      'Its state has two time zones, or we don’t know the state. Confirm this is the city’s time zone.',
    corregir: 'Fix time zone or coverage',
    ayuda: 'Type only what you want to change. Anything left empty stays as it is.',
    guardar: 'Save changes',
    cancelar: 'Cancel',
    noExiste: 'That time zone does not exist. Pick it from the list, like America/Chicago.',
    numeros: 'Radius, latitude and longitude must be numbers.',
  },
};

const VACIO = { hora: '', radio: '', lat: '', lng: '' };
/** Las zonas reales que conoce el navegador, para sugerirlas al escribir. */
const zonasReales = () =>
  typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : [];

export function HoraCobertura({
  zona,
  cuenta,
  idioma,
  alGuardar,
}: {
  zona: {
    id: string;
    pais: string;
    region?: string;
    lat: number;
    lng: number;
    radioKm: number;
    zonaHoraria?: string;
  };
  cuenta: string;
  idioma: Idioma;
  alGuardar: () => Promise<unknown>;
}) {
  const t = enIdioma(T, idioma);
  const [abierto, setAbierto] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const b = useBorrador({
    formulario: `zona-hora-${zona.id}`,
    cuenta,
    inicial: VACIO,
    almacen: almacenNavegador,
  });
  const actual = zona.zonaHoraria ?? '';
  const debida = horaDeCiudadNueva(zona);
  // Solo en Estados Unidos: en los demás países la de fábrica no distingue sus estados.
  const distinta =
    zona.pais === 'US' && actual !== '' && !mismaHoraTodoElAno(actual, debida.zonaHoraria);
  const lista = `zonas-horarias-${zona.id}`;

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    const hora = b.valores.hora.trim();
    const real = hora ? zonaHorariaReal(hora) : null;
    if (hora && !real) return setError(t.noExiste);
    const { radio, lat, lng } = b.valores;
    const numeros = Object.entries({ radioKm: radio, lat, lng })
      .filter(([, texto]) => texto.trim() !== '')
      .map(([casilla, texto]) => [casilla, Number(texto.trim().replace(',', '.'))] as const);
    if (!numeros.every(([, n]) => Number.isFinite(n))) return setError(t.numeros);
    setGuardando(true);
    try {
      await pedir('PUT', '/datos/admin/zonas', {
        id: zona.id,
        pais: zona.pais,
        ...(real ? { zonaHoraria: real } : {}),
        ...Object.fromEntries(numeros),
      });
      await b.limpiar();
      setAbierto(false);
      await alGuardar();
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    } finally {
      setGuardando(false);
    }
  }

  const casillas = [
    { clave: 'radio', nombre: t.radio, valor: b.valores.radio, hoy: zona.radioKm },
    { clave: 'lat', nombre: t.lat, valor: b.valores.lat, hoy: zona.lat },
    { clave: 'lng', nombre: t.lng, valor: b.valores.lng, hoy: zona.lng },
  ] as const;

  return (
    <div className="lista-texto" style={{ flexBasis: '100%' }} data-testid={`zona-hora-${zona.id}`}>
      <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <span>
          {t.hora}: {actual}
        </span>
        <AyudaAqui guia="city-time-zone" parrafo={1} idioma={idioma} />
      </span>
      <span>
        {t.radio}: {zona.radioKm} · {t.centro}: {zona.lat}, {zona.lng}
      </span>
      {distinta ? (
        <strong>
          {debida.confirmar ? t.quizas(debida.zonaHoraria) : t.otraHora(debida.zonaHoraria)}
        </strong>
      ) : debida.confirmar ? (
        <span>{t.confirmar}</span>
      ) : null}
      {!abierto ? (
        <span>
          <button type="button" className="boton secundario chico" onClick={() => setAbierto(true)}>
            {t.corregir}
          </button>
        </span>
      ) : (
        <form className="formulario" onSubmit={(e) => void guardar(e)} noValidate>
          <p className="pista">{t.ayuda}</p>
          <AvisoBorrador
            visible={b.recuperado}
            idioma={idioma}
            empezar={() => void b.empezarDeNuevo()}
          />
          <label className="campo">
            <span>{t.hora}</span>
            <input
              value={b.valores.hora}
              onChange={(e) => b.cambiar('hora', e.target.value)}
              placeholder={actual}
              list={lista}
              maxLength={60}
              autoComplete="off"
            />
          </label>
          <datalist id={lista}>
            {zonasReales().map((z) => (
              <option key={z} value={z} />
            ))}
          </datalist>
          {casillas.map((k) => (
            <label className="campo" key={k.clave}>
              <span>{k.nombre}</span>
              <input
                inputMode="decimal"
                value={k.valor}
                onChange={(e) => b.cambiar(k.clave, e.target.value)}
                placeholder={String(k.hoy)}
              />
            </label>
          ))}
          <div className="fila-botones">
            <button type="submit" className="boton chico" disabled={guardando}>
              {t.guardar}
            </button>
            <button
              type="button"
              className="boton secundario chico"
              disabled={guardando}
              onClick={() => setAbierto(false)}
            >
              {t.cancelar}
            </button>
          </div>
        </form>
      )}
      {error && (
        <p className="error-general" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
