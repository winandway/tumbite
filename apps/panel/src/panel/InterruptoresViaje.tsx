import { useCallback, useEffect, useState } from 'react';
import {
  ErrorApi,
  type Idioma,
  almacenNavegador,
  enIdioma,
  useBorrador,
} from '@tumbite/compartido';
import { api } from './api';
import { AvisoBorrador } from './AvisoBorrador';

/**
 * C-MOTO-CIUDAD (30 oct 2026): los interruptores de cada ciudad, como Uber en cada mercado: la selfie
 * del conductor con el casco. C-VIAJE-SIN-PIN (21 dic 2026, orden de Richard): el código para empezar
 * el viaje no se decide por ciudad ni lo elige el pasajero: solo lo lleva el viaje de un menor (26 dic 2026).
 */
const T = {
  es: {
    titulo: 'Interruptores por ciudad',
    ayuda: 'Sin ajuste, la ciudad no pide la selfie con casco.',
    codigoPasajero:
      'Los viajes empiezan sin código en todas las ciudades y nadie puede encenderlo. Solo el viaje de un menor lo lleva siempre, para protegerlo.',
    ninguno: 'Ninguna ciudad tiene ajustes todavía.',
    ciudad: 'Código de la ciudad (por ejemplo US-FL-MIAMI)',
    casco: 'Pedir la selfie con el casco puesto antes de aceptar (vale 12 horas)',
    guardar: 'Guardar interruptores',
    guardado: 'Interruptores guardados. Los viajes nuevos ya los usan.',
    si: 'selfie con casco',
  },
  en: {
    titulo: 'Switches by city',
    ayuda: 'With no settings, the city doesn’t ask for the helmet selfie.',
    codigoPasajero:
      'Rides start without a code in every city and no one can turn it on. Only a minor’s ride always has one, to protect them.',
    ninguno: 'No city has settings yet.',
    ciudad: 'City code (for example US-FL-MIAMI)',
    casco: 'Require a selfie with the helmet on before accepting (valid for 12 hours)',
    guardar: 'Save switches',
    guardado: 'Switches saved. New rides use them now.',
    si: 'helmet selfie',
  },
};

type Ajuste = { zona: string; servicio: string; selfieCasco: boolean };

export function InterruptoresViaje({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const [ajustes, setAjustes] = useState<Ajuste[]>([]);
  const [falla, setFalla] = useState('');
  const [aviso, setAviso] = useState('');
  const b = useBorrador({
    formulario: 'interruptores-moto',
    inicial: { zona: '', selfieCasco: false },
    almacen: almacenNavegador,
  });
  const cargar = useCallback(() => {
    api
      .pedir<{ ajustes: Ajuste[] }>('GET', '/datos/admin/viajes/ajustes')
      .then((r) => setAjustes(r.ajustes))
      .catch((x: unknown) => setFalla(x instanceof ErrorApi ? x.message : String(x)));
  }, []);
  useEffect(cargar, [cargar]);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setFalla('');
    setAviso('');
    try {
      await api.pedir('PUT', '/datos/admin/viajes/ajustes', {
        zona: b.valores.zona.trim().toUpperCase(),
        servicio: 'moto',
        selfieCasco: b.valores.selfieCasco,
      });
      await b.limpiar();
      setAviso(t.guardado);
      cargar();
    } catch (x) {
      setFalla(x instanceof ErrorApi ? x.message : String(x));
    }
  }

  return (
    <>
      <h2>{t.titulo}</h2>
      <p>{t.ayuda}</p>
      <p data-testid="codigo-por-pasajero">{t.codigoPasajero}</p>
      {falla && (
        <p className="error-general" role="alert">
          {falla}
        </p>
      )}
      {aviso && <p role="status">{aviso}</p>}
      {ajustes.length ? (
        <ul className="tarjetas">
          {ajustes.map((a) => (
            <li key={`${a.zona}-${a.servicio}`}>
              <strong>{a.zona}</strong>
              {a.selfieCasco ? ` · ${t.si}` : ''}
            </li>
          ))}
        </ul>
      ) : (
        <p>{t.ninguno}</p>
      )}
      <form className="flex-form" onSubmit={(e) => void guardar(e)} noValidate>
        <AvisoBorrador
          visible={b.recuperado}
          idioma={idioma}
          empezar={() => void b.empezarDeNuevo()}
        />
        <label className="campo">
          <span>{t.ciudad}</span>
          <input value={b.valores.zona} onChange={(e) => b.cambiar('zona', e.target.value)} />
        </label>
        <label className="campo">
          <span>
            <input
              type="checkbox"
              checked={b.valores.selfieCasco}
              onChange={(e) => b.cambiar('selfieCasco', e.target.checked)}
            />{' '}
            {t.casco}
          </span>
        </label>
        <button type="submit" className="boton">
          {t.guardar}
        </button>
      </form>
    </>
  );
}
