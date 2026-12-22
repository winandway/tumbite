import { useEffect, useState, useLayoutEffect } from 'react';
import { ChevronRight, ShieldCheck } from 'lucide-react';
import { ErrorApi, type Idioma, PERMISOS_FICHA_GERENTE, enIdioma } from '@tumbite/compartido';
import { RevisarKyc } from '../panel/SuperKycFicha';
import { ModoKycZona, encenderPuenteAdmin, rutaAdmin } from '../panel/puenteAdmin';
import { PermisosContexto } from '../panel/permisosPanel';
import { Insignia } from '../panel/diseno/Insignia';
import { horasDesde } from '../panel/diseno/estados';
import { pedir } from '../panel/api';
import { CABECERA_ZONA, zonaAgenteActual } from './zonaPanel';

/**
 * C-KYC-ZONA (15 dic 2026, Richard por Gerencia, con Loriana y Fernando en Valencia) — todos los
 * países. «Verificaciones» del panel del Gerente: los conductores de SU ciudad que esperan una
 * decisión, y al tocar uno, la MISMA ficha de Verificaciones del superadmin (fotos, comparación,
 * aprobar o pedir de nuevo). La revisión automática va primero: aquí solo llega lo que no pudo
 * aprobar sola. Todo pasa por la puerta de zona del servidor (lista cerrada de rutas).
 */
export const TEXTOS_VERIFICACIONES_ZONA = {
  es: {
    pestana: 'Verificaciones',
    titulo: 'Verificaciones de tu ciudad',
    ayuda:
      'Los conductores de tu ciudad que esperan que alguien revise sus documentos. La revisión automática ya miró a cada uno: aquí llega solo lo que necesita a una persona.',
    porRevisar: 'Por revisar',
    rechazados: 'Pedidos de nuevo',
    vacio:
      'No hay nadie esperando. Cuando alguien de tu ciudad mande sus documentos, aparece aquí.',
    error: 'No pudimos cargar las verificaciones. Revisa tu internet y vuelve a intentarlo.',
    reintentar: 'Volver a intentar',
    espera: (h: number) =>
      h < 1
        ? 'Llegó hace menos de una hora'
        : h === 1
          ? 'Espera hace 1 hora'
          : `Espera hace ${h} horas`,
    falta: { identidad: 'Identidad', vehiculo: 'Vehículo', papeles: 'Papeles' } as Record<
      string,
      string
    >,
    abrir: (n: string) => `Revisar a ${n}`,
  },
  en: {
    pestana: 'Verifications',
    titulo: 'Verifications in your city',
    ayuda:
      'Drivers in your city waiting for someone to review their documents. Automatic review already looked at each one: only what needs a person reaches you here.',
    porRevisar: 'To review',
    rechazados: 'Asked again',
    vacio: 'Nobody is waiting. When someone in your city sends their documents, they show up here.',
    error: 'We couldn’t load the verifications. Check your internet and try again.',
    reintentar: 'Try again',
    espera: (h: number) =>
      h < 1 ? 'Arrived less than an hour ago' : h === 1 ? 'Waiting 1 hour' : `Waiting ${h} hours`,
    falta: { identidad: 'Identity', vehiculo: 'Vehicle', papeles: 'Documents' } as Record<
      string,
      string
    >,
    abrir: (n: string) => `Review ${n}`,
  },
};

type Fila = {
  id: string;
  nombre: string;
  codigo: string | null;
  telefono: string;
  enviado: string;
  miniatura: 'mini' | 'selfie' | null;
  porDecidir?: string[];
  motivo?: string;
};

/** Mientras está a la vista, la ficha del superadmin habla con la puerta de zona. */
/** Lo que la ficha puede mostrar al Gerente: solo los permisos de su puente (la misma lista del servidor). */
const PERMITIDOS_FICHA: ReadonlySet<string> = new Set(PERMISOS_FICHA_GERENTE);
export const PERMISOS_DE_LA_FICHA = {
  acceso: null,
  cargando: false,
  puedeVer: (permiso: string) => PERMITIDOS_FICHA.has(permiso),
  recargar: () => undefined,
};

function usePuenteZona() {
  useLayoutEffect(() => {
    const apagar = encenderPuenteAdmin(() => {
      const z = zonaAgenteActual();
      return z ? { [CABECERA_ZONA]: z } : ({} as Record<string, string>);
    });
    return apagar;
  }, []);
}

export function VerificacionesZona({
  idioma,
  alCambiarEsperan,
  inicial = null,
  alCerrar,
}: {
  idioma: Idioma;
  inicial?: string | null;
  alCerrar?: () => void;
  /** El número del menú: cuántos esperan. */
  alCambiarEsperan?: (n: number) => void;
}) {
  usePuenteZona();
  const t = enIdioma(TEXTOS_VERIFICACIONES_ZONA, idioma);
  const [abierto, setAbierto] = useState<string | null>(inicial);
  const [estado, setEstado] = useState<'por_revisar' | 'rechazado'>('por_revisar');
  const [filas, setFilas] = useState<Fila[] | null>(null);
  const [error, setError] = useState('');
  const [vuelta, setVuelta] = useState(0);
  useEffect(() => {
    let vivo = true;
    // C-DOS-BANDEJAS (17 dic 2026): el Gerente de Zona ve en UNA lista todo lo que espera en su zona: las
    // cuentas nuevas primero y, después, los documentos sueltos. En cada grupo, la espera más larga primero.
    const leer = (e: string) =>
      pedir<{ solicitudes: Fila[] }>(
        'GET',
        `/datos/admin/kyc?estado=${e}${e === 'rechazado' ? '' : '&orden=espera'}`,
      );
    (estado === 'por_revisar'
      ? Promise.all([leer('cuentas_nuevas'), leer('por_revisar')]).then(([n, d]) => ({
          solicitudes: [...(n.solicitudes ?? []), ...(d.solicitudes ?? [])],
        }))
      : leer(estado)
    )
      .then((r) => {
        if (!vivo) return;
        setError('');
        setFilas(r.solicitudes ?? []);
        if (estado === 'por_revisar') alCambiarEsperan?.((r.solicitudes ?? []).length);
      })
      .catch((x: unknown) => {
        console.warn('gerente: no se pudo leer las verificaciones', x);
        if (vivo) setError(x instanceof ErrorApi && x.message ? x.message : t.error);
      });
    return () => {
      vivo = false;
    };
  }, [estado, alCambiarEsperan, t.error, vuelta]);
  if (abierto)
    return (
      <ModoKycZona.Provider
        value={{
          alVolver: () => {
            if (inicial) alCerrar?.();
            setAbierto(null);
            setVuelta((n) => n + 1);
          },
        }}
      >
        {/* C-GERENTE-FICHA-SIN-ERRORES: la ficha del superadmin esconde lo que su permiso no da; aquí el
            permiso es solo el del puente, así el ojito del dato completo y demás no salen para el Gerente. */}
        <PermisosContexto.Provider value={PERMISOS_DE_LA_FICHA}>
          <div className="gerente-kyc-ficha" data-testid="gerente-kyc-ficha">
            <RevisarKyc base="" idioma={idioma} id={abierto} />
          </div>
        </PermisosContexto.Provider>
      </ModoKycZona.Provider>
    );
  return (
    <section className="gerente-kyc" data-testid="gerente-kyc">
      <h1>
        <ShieldCheck size={22} aria-hidden="true" /> {t.titulo}
      </h1>
      <p className="suave">{t.ayuda}</p>
      <div className="gerente-filtros" role="tablist" aria-label={t.titulo}>
        {(['por_revisar', 'rechazado'] as const).map((e) => (
          <button
            key={e}
            type="button"
            role="tab"
            aria-selected={estado === e}
            className={estado === e ? 'activa' : undefined}
            onClick={() => {
              if (estado === e) return;
              setFilas(null);
              setEstado(e);
            }}
          >
            {e === 'por_revisar' ? t.porRevisar : t.rechazados}
          </button>
        ))}
      </div>
      {error ? (
        <p className="agente-aviso peligro" role="alert">
          {error}{' '}
          <button type="button" className="enlace" onClick={() => setVuelta((n) => n + 1)}>
            {t.reintentar}
          </button>
        </p>
      ) : filas === null ? (
        <p className="pista" role="status">
          …
        </p>
      ) : filas.length === 0 ? (
        <p className="agente-aviso" role="status" data-testid="gerente-kyc-vacio">
          {t.vacio}
        </p>
      ) : (
        <ul className="gerente-kyc-lista">
          {filas.map((f) => {
            const horas = Math.floor(horasDesde(f.enviado));
            return (
              <li key={f.id}>
                <button
                  type="button"
                  className="gerente-kyc-fila"
                  aria-label={t.abrir(f.nombre)}
                  data-testid="gerente-kyc-fila"
                  onClick={() => setAbierto(f.id)}
                >
                  {f.miniatura ? (
                    <img
                      className="gerente-kyc-cara"
                      src={rutaAdmin(
                        `/datos/admin/kyc/${f.id}/foto/selfie${f.miniatura === 'mini' ? '?mini=1' : ''}`,
                      )}
                      alt=""
                      width={44}
                      height={44}
                      loading="lazy"
                    />
                  ) : (
                    <span className="gerente-kyc-cara" aria-hidden="true">
                      {f.nombre.slice(0, 1).toUpperCase()}
                    </span>
                  )}
                  <span className="gerente-kyc-datos">
                    <strong>{f.nombre}</strong>
                    <small className="suave">
                      {[f.codigo, f.telefono].filter(Boolean).join(' · ')}
                    </small>
                    <span className="gerente-kyc-insignias">
                      {estado === 'por_revisar' ? (
                        <Insignia tono={horas >= 24 ? 'problema' : 'pendiente'}>
                          {t.espera(horas)}
                        </Insignia>
                      ) : null}
                      {(f.porDecidir ?? []).map((p) => (
                        <Insignia key={p} tono="pendiente">
                          {new Map(Object.entries(t.falta)).get(p) ?? p}
                        </Insignia>
                      ))}
                    </span>
                    {f.motivo ? <small className="suave">{f.motivo}</small> : null}
                  </span>
                  <ChevronRight size={20} aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
