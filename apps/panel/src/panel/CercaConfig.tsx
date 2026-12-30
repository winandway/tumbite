import { useCallback, useEffect, useState } from 'react';
import { ErrorApi, type Idioma, enIdioma } from '@tumbite/compartido';
import { pedir } from './api';
import { usePermisos } from './permisosPanel';

/**
 * C-CERCA-ANTES-DE-PEDIR (30 dic 2026) — todos los países. «Motos y carros cerca, antes de pedir» en
 * Configuración: enciende o apaga, del todo o por ciudad, lo que la app del cliente muestra antes de
 * pedir. Se aplica en menos de un minuto, sin compilar ninguna app.
 */
type Ajustes = { encendido: boolean; zonasApagadas: string[] };
type Estado = Ajustes & { zonas: { id: string; nombre: string; pais: string }[] };

const T = {
  es: {
    titulo: 'Motos y carros cerca, antes de pedir',
    ayuda:
      'La app del cliente muestra cuántas motos y carros libres hay cerca y en unos cuántos minutos llega el más cercano. Nunca muestra quién es el conductor ni su lugar exacto. Apagado, la app pide como antes.',
    general: 'Encendido',
    ciudades: 'Ciudades',
    sinPermiso: 'Solo lo cambia quien tiene permiso de configuración.',
    guardado: 'Guardado. Se aplica en menos de un minuto.',
    falla: 'No se pudo guardar. Inténtalo otra vez.',
    sinCargar: 'No se pudo cargar. Recarga la página.',
  },
  en: {
    titulo: 'Motos and cars nearby, before requesting',
    ayuda:
      'The customer app shows how many motos and cars are available nearby and about how many minutes away the closest one is. It never shows who the driver is or their exact location. When off, the app works as before.',
    general: 'On',
    ciudades: 'Cities',
    sinPermiso: 'Only people with configuration permission can change it.',
    guardado: 'Saved. It applies in under a minute.',
    falla: 'Could not save. Try again.',
    sinCargar: 'Could not load. Reload the page.',
  },
};

export function CercaConfig({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const { puedeVer } = usePermisos();
  const puede = puedeVer('config.editar');
  const [estado, setEstado] = useState<Estado | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const cargar = useCallback(() => {
    pedir<Estado>('GET', '/datos/admin/cerca-antes-de-pedir')
      .then(setEstado)
      .catch((e: unknown) => {
        console.error('cerca antes de pedir', e);
        setAviso({ ok: false, texto: t.sinCargar });
      });
  }, [t]);
  useEffect(cargar, [cargar]);

  async function guardar(cambio: Partial<Ajustes>) {
    if (!estado) return;
    setEnviando(true);
    setAviso(null);
    try {
      const nuevo = await pedir<Ajustes>('PUT', '/datos/admin/cerca-antes-de-pedir', {
        encendido: estado.encendido,
        zonasApagadas: estado.zonasApagadas,
        ...cambio,
      });
      setEstado({ ...estado, ...nuevo });
      setAviso({ ok: true, texto: t.guardado });
    } catch (e) {
      setAviso({ ok: false, texto: e instanceof ErrorApi ? e.message : t.falla });
    } finally {
      setEnviando(false);
    }
  }

  return (
    <section className="tarjeta-form" aria-labelledby="cerca-titulo" data-testid="cerca-config">
      <h2 id="cerca-titulo">{t.titulo}</h2>
      <p className="ficha-nota">{t.ayuda}</p>
      {estado ? (
        <>
          <label className="casilla-fila">
            <input
              type="checkbox"
              role="switch"
              checked={estado.encendido}
              disabled={!puede || enviando}
              onChange={(e) => void guardar({ encendido: e.target.checked })}
              data-testid="cerca-general"
            />{' '}
            {t.general}
          </label>
          <h3>{t.ciudades}</h3>
          {estado.zonas.map((z) => (
            <label key={z.id} className="casilla-fila">
              <input
                type="checkbox"
                role="switch"
                checked={estado.encendido && !estado.zonasApagadas.includes(z.id)}
                disabled={!puede || enviando || !estado.encendido}
                onChange={(e) =>
                  void guardar({
                    zonasApagadas: e.target.checked
                      ? estado.zonasApagadas.filter((x) => x !== z.id)
                      : [...estado.zonasApagadas, z.id],
                  })
                }
                data-testid={`cerca-ciudad-${z.id}`}
              />{' '}
              {z.nombre}
            </label>
          ))}
        </>
      ) : null}
      {!puede ? <p className="suave">{t.sinPermiso}</p> : null}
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
