import { useCallback, useEffect, useState } from 'react';
import { ErrorApi, type Idioma, enIdioma } from '@tumbite/compartido';
import { pedir } from './api';
import { AyudaAqui } from './AyudaAqui';
import { usePermisos } from './permisosPanel';

/**
 * C-CIUDADES-VECINAS (27 dic 2026) — todos los países. «Ciudades que comparten conductores» en
 * Configuración: cada pareja de ciudades tiene su interruptor. Encendida, los viajes de Moto y Carro de
 * una le llegan también al conductor cercano de la otra. Vale en la siguiente vuelta, sin publicar nada.
 */
type Pareja = { a: string; b: string; encendido: boolean; nombreA: string; nombreB: string };
type Ciudad = { id: string; nombre: string; pais: string };
type Estado = { parejas: Pareja[]; ciudades: Ciudad[] };

const T = {
  es: {
    titulo: 'Ciudades que comparten conductores',
    ayuda:
      'Con una pareja encendida, los viajes de Moto y Carro de una ciudad también le llegan al conductor cercano de la otra, en los dos sentidos. No cambian la distancia máxima, el precio ni la comisión, y cada conductor conserva su ciudad. El cambio vale en segundos.',
    ninguna: 'Ninguna pareja todavía: cada ciudad reparte solo entre sus conductores.',
    si: 'Comparten conductores',
    no: 'Cada una por su lado',
    primera: 'Primera ciudad',
    segunda: 'Segunda ciudad',
    elige: 'Elige una ciudad',
    agregar: 'Compartir conductores',
    falta: 'Elige las dos ciudades para continuar.',
    sinPermiso: 'Solo lo cambia quien tiene permiso de configuración.',
    encendida: (a: string, b: string) => `${a} y ${b} ya comparten conductores.`,
    apagada: (a: string, b: string) => `${a} y ${b} ya no comparten conductores.`,
    falla: 'No se pudo cambiar. Inténtalo otra vez.',
  },
  en: {
    titulo: 'Cities that share drivers',
    ayuda:
      'With a pair on, Moto and Car rides from one city also reach the nearby driver from the other, both ways. The maximum distance, the fare and the commission do not change, and each driver keeps their city. The change applies within seconds.',
    ninguna: 'No pairs yet: each city only dispatches to its own drivers.',
    si: 'Sharing drivers',
    no: 'Each on its own',
    primera: 'First city',
    segunda: 'Second city',
    elige: 'Choose a city',
    agregar: 'Share drivers',
    falta: 'Choose both cities to continue.',
    sinPermiso: 'Only people with settings permission can change it.',
    encendida: (a: string, b: string) => `${a} and ${b} now share drivers.`,
    apagada: (a: string, b: string) => `${a} and ${b} no longer share drivers.`,
    falla: 'Could not change it. Try again.',
  },
};

export function CiudadesVecinas({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const { puedeVer } = usePermisos();
  const puede = puedeVer('config.editar');
  const [estado, setEstado] = useState<Estado | null>(null);
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const fallo = useCallback(
    (e: unknown) => setAviso({ ok: false, texto: e instanceof ErrorApi ? e.message : t.falla }),
    [t.falla],
  );
  const cargar = useCallback(
    () => pedir<Estado>('GET', '/datos/admin/ciudades-vecinas').then(setEstado).catch(fallo),
    [fallo],
  );
  useEffect(() => void cargar(), [cargar]);

  const ciudades = estado?.ciudades ?? [];
  const pais = ciudades.find((c) => c.id === a)?.pais;
  // La segunda ciudad es siempre otra y del mismo país: no se puede elegir una pareja que no vale.
  const segundas = ciudades.filter((c) => c.id !== a && c.pais === pais);
  const nombre = (id: string) => ciudades.find((c) => c.id === id)?.nombre ?? id;

  async function cambiar(p: { a: string; b: string; encendido: boolean }) {
    setEnviando(true);
    setAviso(null);
    try {
      await pedir('PUT', '/datos/admin/ciudades-vecinas', p);
      setAviso({
        ok: true,
        texto: (p.encendido ? t.encendida : t.apagada)(nombre(p.a), nombre(p.b)),
      });
      setA('');
      setB('');
      await cargar();
    } catch (e) {
      fallo(e);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <section
      className="tarjeta-form"
      aria-labelledby="ciudades-vecinas-titulo"
      data-testid="ciudades-vecinas"
    >
      <h2 id="ciudades-vecinas-titulo">
        {t.titulo}
        <AyudaAqui guia="cities-sharing-drivers" idioma={idioma} />
      </h2>
      <p className="ficha-nota">{t.ayuda}</p>
      {estado ? (
        <>
          {estado.parejas.length === 0 ? <p className="suave">{t.ninguna}</p> : null}
          {estado.parejas.map((p) => (
            <label className="casilla-fila" key={`${p.a}:${p.b}`}>
              <input
                type="checkbox"
                role="switch"
                checked={p.encendido}
                disabled={!puede || enviando}
                title={puede ? undefined : t.sinPermiso}
                aria-label={`${p.nombreA} · ${p.nombreB}`}
                onChange={(e) => void cambiar({ a: p.a, b: p.b, encendido: e.target.checked })}
              />{' '}
              <span>
                <strong>
                  {p.nombreA} · {p.nombreB}
                </strong>{' '}
                {p.encendido ? t.si : t.no}
              </span>
            </label>
          ))}
          {puede ? (
            <>
              <label>
                {t.primera}
                <select
                  value={a}
                  onChange={(e) => {
                    setA(e.target.value);
                    setB('');
                  }}
                >
                  <option value="">{t.elige}</option>
                  {ciudades.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nombre} ({c.pais})
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {t.segunda}
                <select value={b} disabled={!a} onChange={(e) => setB(e.target.value)}>
                  <option value="">{t.elige}</option>
                  {segundas.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nombre}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                className="boton"
                disabled={!a || !b || enviando}
                onClick={() => void cambiar({ a, b, encendido: true })}
              >
                {t.agregar}
              </button>
              {!a || !b ? <p className="suave">{t.falta}</p> : null}
            </>
          ) : (
            <p className="suave">{t.sinPermiso}</p>
          )}
        </>
      ) : null}
      {aviso ? (
        <p
          className={aviso.ok ? 'texto-exito' : 'error-general'}
          role={aviso.ok ? 'status' : 'alert'}
        >
          {aviso.texto}
        </p>
      ) : null}
    </section>
  );
}
