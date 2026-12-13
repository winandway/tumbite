import { useCallback, useEffect, useState } from 'react';
import { ErrorApi, type Idioma } from '@tumbite/compartido';
import { pedir } from '../panel/api';

/**
 * C-DELEGAR-GERENTE (13 dic 2026, Richard por Gerencia: «él con un toggle puede activar o quitar una
 * herramienta que él tenga») — todos los países. En «Operaciones», el Gerente de Zona enciende o
 * apaga a cada persona de su equipo, una por una, las herramientas que él mismo tiene. Lo de dinero y
 * los datos de contacto solo los da Divoox. Se guarda al tocar y queda en la bitácora.
 */
type Herramienta = {
  clave: string;
  nombre: { es: string; en: string };
  descripcion: { es: string; en: string };
  laTienes: boolean;
  bloqueada: boolean;
};
type Persona = { id: string; nombre: string; estado: string; permisos: Record<string, boolean> };
type Delegacion = { herramientas: Herramienta[]; equipo: Persona[] };

export const TEXTOS_HERRAMIENTAS = {
  es: {
    titulo: 'Herramientas de tu equipo',
    intro:
      'Enciende o apaga a cada persona de tu equipo las herramientas que tú tienes. Lo de dinero (ganancias, porcentajes y comisiones) y los datos de contacto solo los da Divoox.',
    encendida: 'Encendida',
    apagada: 'Apagada',
    noLaTienes: 'Tú no la tienes encendida: pídesela a Divoox para poder darla.',
    bloqueada: 'Divoox la dejó solo para ti.',
    para: (h: string, n: string) => `${h}: ${n}`,
    listo: (h: string, n: string, si: boolean) =>
      si ? `Listo: ${n} ya tiene «${h}».` : `Listo: ${n} ya no tiene «${h}».`,
    error: 'No se pudo guardar. Inténtalo otra vez.',
    cargando: 'Cargando las herramientas…',
  },
  en: {
    titulo: 'Your team’s tools',
    intro:
      'Turn on or off, for each person on your team, the tools you have. Money matters (earnings, percentages and fees) and contact details are only granted by Divoox.',
    encendida: 'On',
    apagada: 'Off',
    noLaTienes: 'You don’t have it turned on: ask Divoox for it to be able to share it.',
    bloqueada: 'Divoox kept it for you only.',
    para: (h: string, n: string) => `${h}: ${n}`,
    listo: (h: string, n: string, si: boolean) =>
      si ? `Done: ${n} now has “${h}”.` : `Done: ${n} no longer has “${h}”.`,
    error: 'It couldn’t be saved. Try again.',
    cargando: 'Loading the tools…',
  },
} as const;

export function HerramientasEquipo({ idioma }: { idioma: Idioma }) {
  const t = idioma === 'en' ? TEXTOS_HERRAMIENTAS.en : TEXTOS_HERRAMIENTAS.es;
  const en = idioma === 'en';
  const [datos, setDatos] = useState<Delegacion | null>(null);
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState('');
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string; de: string } | null>(null);
  const cargar = useCallback(
    () =>
      pedir<Delegacion>('GET', '/datos/agent/team-permissions').then(
        (d) => {
          setDatos(d);
          setError('');
        },
        (x: unknown) => setError(x instanceof ErrorApi && x.message ? x.message : t.error),
      ),
    [t.error],
  );
  useEffect(() => {
    void cargar();
  }, [cargar]);
  async function mover(p: Persona, h: Herramienta, activo: boolean) {
    setOcupado(`${p.id}:${h.clave}`);
    setAviso(null);
    const nombre = en ? h.nombre.en : h.nombre.es;
    try {
      await pedir('PUT', `/datos/agent/team-permissions/${encodeURIComponent(p.id)}`, {
        permiso: h.clave,
        activo,
      });
      await cargar();
      setAviso({ ok: true, de: p.id, texto: t.listo(nombre, p.nombre, activo) });
    } catch (x) {
      setAviso({
        ok: false,
        de: p.id,
        texto: x instanceof ErrorApi && x.message ? x.message : t.error,
      });
    } finally {
      setOcupado('');
    }
  }
  if (error)
    return (
      <p className="error-general" role="alert">
        {error}
      </p>
    );
  if (!datos) return <p className="pista">{t.cargando}</p>;
  // Un servidor de antes (sin esta ruta) o sin equipo: la sección no se dibuja.
  if (!Array.isArray(datos.equipo) || !Array.isArray(datos.herramientas) || !datos.equipo.length)
    return null;
  return (
    <section className="agente-op-seccion" data-testid="agente-herramientas">
      <h2>{t.titulo}</h2>
      <p className="pista">{t.intro}</p>
      <ul className="agente-herramientas">
        {datos.equipo.map((p) => (
          <li key={p.id} data-testid="agente-herramientas-persona">
            <strong>{p.nombre}</strong>
            <ul>
              {datos.herramientas.map((h) => {
                const activo = p.permisos[h.clave] === true;
                const nombre = en ? h.nombre.en : h.nombre.es;
                // Apagar siempre se puede; encender, solo lo suyo y lo que Divoox no bloqueó.
                const puede = activo || (h.laTienes && !h.bloqueada);
                return (
                  <li key={h.clave} className="agente-herramienta">
                    <div>
                      <span>{nombre}</span>
                      {!h.laTienes ? (
                        <small>{t.noLaTienes}</small>
                      ) : h.bloqueada ? (
                        <small>{t.bloqueada}</small>
                      ) : null}
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={activo}
                      aria-label={t.para(nombre, p.nombre)}
                      disabled={!puede || ocupado !== ''}
                      className={activo ? 'agente-interruptor encendido' : 'agente-interruptor'}
                      onClick={() => void mover(p, h, !activo)}
                      data-testid={`herramienta-${p.id}-${h.clave}`}
                    >
                      <span className="riel" aria-hidden="true">
                        <span className="perilla" />
                      </span>
                      <span>{activo ? t.encendida : t.apagada}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
            {aviso && aviso.de === p.id ? (
              <p
                className={aviso.ok ? 'texto-exito' : 'error-general'}
                role={aviso.ok ? 'status' : 'alert'}
              >
                {aviso.texto}
              </p>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
