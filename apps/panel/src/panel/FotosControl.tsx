import { useCallback, useEffect, useState } from 'react';
import { type Idioma, enIdioma } from '@tumbite/compartido';
import { api, pedir } from './api';
import { AyudaAqui } from './AyudaAqui';
import { FotoConLupa } from './KycPiezas';
import { fechaSuper } from './horario';
import { avisarDecision } from './sonarEvento';
import './verificaciones.css';

/**
 * C-FOTO-CONTROL-SOSPECHA (14 dic 2026, Richard: «la foto que le pedimos no deberíamos pedírsela tanto…
 * al menos que haya un evento sospechoso») — todos los países. Cada foto de control se compara sola con la
 * del registro; si coincide, nadie la mira. Si NO coincide o queda en duda, una máquina nunca la rechaza:
 * el conductor no se conecta hasta que una persona la mire, y aquí aparece con las dos fotos lado a lado
 * (la del registro y la de control). Si no hay ninguna, no se dibuja nada.
 */
const T = {
  es: {
    titulo: 'Fotos de control por revisar',
    detalle:
      'Compara las dos. «Es la misma persona» le devuelve el acceso al conductor; «No coincide» lo deja sin conectarse hasta hablar con él.',
    registro: 'Foto del registro',
    control: 'Foto de control',
    tomada: 'Tomada',
    bloqueado: 'No puede conectarse hasta que la revises',
    coincide: 'Es la misma persona',
    noCoincide: 'No coincide',
    motivos: {
      al_azar: 'Control de rutina',
      vuelta: 'Vuelve tras una pausa',
      aparato_nuevo: 'Celular nuevo',
      telefono_cambiado: 'Cambió su número',
      foto_perfil_cambiada: 'Cambió su foto de perfil',
      queja_identidad: 'Queja de un cliente: no era el conductor',
      pedida_por_equipo: 'La pidió el equipo',
      '': 'Foto anterior a la regla nueva',
    } as Record<string, string>,
    leyo: 'Lo que leyó la comparación',
    error: 'No pudimos cargar las fotos de control.',
    reintentar: 'Reintentar',
  },
  en: {
    titulo: 'Identity check photos to review',
    detalle:
      'Compare both. “Same person” gives the driver access back; “Doesn’t match” keeps them offline until you talk to them.',
    registro: 'Sign-up photo',
    control: 'Identity check photo',
    tomada: 'Taken',
    bloqueado: 'Can’t go online until you review it',
    coincide: 'Same person',
    noCoincide: 'Doesn’t match',
    motivos: {
      al_azar: 'Routine check',
      vuelta: 'Back after a break',
      aparato_nuevo: 'New phone',
      telefono_cambiado: 'Changed their phone number',
      foto_perfil_cambiada: 'Changed their profile photo',
      queja_identidad: 'Rider complaint: not the driver',
      pedida_por_equipo: 'Requested by the team',
      '': 'Photo from before the new rule',
    } as Record<string, string>,
    leyo: 'What the comparison read',
    error: 'We couldn’t load the identity check photos.',
    reintentar: 'Retry',
  },
};

type Control = {
  cid: string;
  id: string;
  nombre: string;
  motivo: string;
  lectura: string;
  similitud: number | null;
  tomadaEn: string;
  bloquea: boolean;
};

function Tarjeta({
  control,
  idioma,
  alDecidir,
}: {
  control: Control;
  idioma: Idioma;
  alDecidir: () => void;
}) {
  const t = enIdioma(T, idioma);
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  async function decidir(resultado: 'coincide' | 'no_coincide') {
    setError('');
    setOcupado(true);
    try {
      await api.pedir('PATCH', `/datos/admin/kyc/${control.id}/control/${control.cid}`, {
        resultado,
      });
      avisarDecision();
      alDecidir();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setOcupado(false);
    }
  }
  return (
    <li className="cambio-foto" data-testid={`foto-control-${control.cid}`}>
      <div className="cambio-foto-quien">
        <strong>{control.nombre}</strong>
        <span className="suave">{t.motivos[control.motivo] ?? control.motivo}</span>
        <span className="suave">
          {t.tomada}: {fechaSuper(control.tomadaEn, idioma)}
        </span>
        {control.bloquea ? (
          <span className="kyc-doc-motivo" role="alert">
            {t.bloqueado}
          </span>
        ) : null}
        {control.lectura ? (
          <span className="suave">
            {t.leyo}: {control.lectura}
            {control.similitud === null ? '' : ` (${control.similitud} %)`}
          </span>
        ) : null}
      </div>
      <div className="cambio-foto-par">
        <figure>
          <FotoConLupa
            src={`/datos/admin/kyc/${control.id}/foto/selfie`}
            alt={`${t.registro} · ${control.nombre}`}
            idioma={idioma}
            testId={`foto-registro-${control.cid}`}
          />
          <figcaption>{t.registro}</figcaption>
        </figure>
        <figure>
          <FotoConLupa
            src={`/datos/admin/kyc/${control.id}/control/${control.cid}`}
            alt={`${t.control} · ${control.nombre}`}
            idioma={idioma}
            testId={`foto-control-img-${control.cid}`}
          />
          <figcaption>{t.control}</figcaption>
        </figure>
      </div>
      <div className="fila-botones">
        <button
          type="button"
          className="boton chico"
          disabled={ocupado}
          onClick={() => void decidir('coincide')}
        >
          {t.coincide}
        </button>
        <button
          type="button"
          className="boton secundario chico"
          disabled={ocupado}
          onClick={() => void decidir('no_coincide')}
        >
          {t.noCoincide}
        </button>
      </div>
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
    </li>
  );
}

export function FotosControl({
  idioma,
  vuelta,
  alCambiar,
}: {
  idioma: Idioma;
  vuelta: number;
  alCambiar: () => void;
}) {
  const t = enIdioma(T, idioma);
  const [lista, setLista] = useState<Control[]>([]);
  const [fallo, setFallo] = useState(false);
  const cargar = useCallback(() => {
    pedir<{ controles: Control[] }>('GET', '/datos/admin/kyc/controles')
      .then((r) => {
        setLista(Array.isArray(r?.controles) ? r.controles : []);
        setFallo(false);
      })
      .catch(() => setFallo(true));
  }, []);
  useEffect(cargar, [cargar, vuelta]);
  if (fallo)
    return (
      <p className="error-general" role="alert">
        {t.error}{' '}
        <button type="button" className="enlace" onClick={cargar}>
          {t.reintentar}
        </button>
      </p>
    );
  if (!lista.length) return null;
  return (
    <section className="cambios-foto" data-testid="fotos-control">
      <h2>
        {t.titulo} ({lista.length}) <AyudaAqui guia="identity-check-photos" idioma={idioma} />
      </h2>
      <p className="suave">{t.detalle}</p>
      <ul>
        {lista.map((c) => (
          <Tarjeta
            key={c.cid}
            control={c}
            idioma={idioma}
            alDecidir={() => {
              setLista((x) => x.filter((y) => y.cid !== c.cid));
              alCambiar();
            }}
          />
        ))}
      </ul>
    </section>
  );
}
