import { useCallback, useEffect, useState } from 'react';
import { ErrorApi, type Idioma, enIdioma } from '@tumbite/compartido';
import { pedir } from './api';
import { usePermisos } from './permisosPanel';

/**
 * C-PAUSA-POR-ESTADO (16 dic 2026, Richard por Gerencia: «uno falla, quedan otros trabajando») —
 * Venezuela. «Estados» en Configuración: cada estado con su propia base tiene su interruptor. Pausarlo
 * deja a ese estado con un aviso amable en sus apps y su reloj quieto (para una falla, una mudanza o una
 * restauración), en segundos y sin publicar. Los demás estados siguen trabajando. Solo aparece cuando
 * hay algún estado con su base encendida.
 */
type Fila = { celda: string; nombre: string; pausa: boolean };

const T = {
  es: {
    titulo: 'Estados',
    ayuda:
      'Cada estado tiene su propia base de datos: si uno falla, los demás siguen trabajando. Con el interruptor pausas un solo estado en segundos: sus clientes, conductores y negocios ven «Estamos haciendo mantenimiento en tu zona» y nada se cobra ni se reparte mientras tanto. Los demás estados no se enteran.',
    trabajando: 'Trabajando',
    enPausa: 'En pausa',
    confirmar: (n: string) =>
      `¿Pausar ${n}? Todas las personas de ${n} verán el aviso de mantenimiento hasta que lo reanudes.`,
    pausado: (n: string) =>
      `${n} quedó en pausa. Sus apps muestran el aviso en menos de un minuto.`,
    reanudado: (n: string) => `${n} volvió a trabajar.`,
    sinPermiso: 'Solo lo cambia quien tiene permiso de configuración.',
    falla: 'No se pudo cambiar. Inténtalo otra vez.',
  },
  en: {
    titulo: 'States',
    ayuda:
      'Each state has its own database: if one fails, the others keep working. The switch pauses a single state in seconds: its customers, drivers and businesses see “We are doing maintenance in your area”, and nothing is charged or paid out meanwhile. The other states are not affected.',
    trabajando: 'Working',
    enPausa: 'Paused',
    confirmar: (n: string) =>
      `Pause ${n}? Everyone in ${n} will see the maintenance notice until you resume it.`,
    pausado: (n: string) => `${n} is paused. Its apps show the notice in under a minute.`,
    reanudado: (n: string) => `${n} is working again.`,
    sinPermiso: 'Only people with configuration permission can change it.',
    falla: 'Could not change it. Try again.',
  },
};

export function EstadosPausaConfig({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const { puedeVer } = usePermisos();
  const puede = puedeVer('config.editar');
  const [filas, setFilas] = useState<Fila[] | null>(null);
  const [enviando, setEnviando] = useState<string | null>(null);
  const [aviso, setAviso] = useState<{ celda: string; ok: boolean; texto: string } | null>(null);
  const cargar = useCallback(() => {
    pedir<{ estados: Fila[] }>('GET', '/datos/admin/estados-pausa')
      .then((r) => setFilas(r.estados))
      .catch((e: unknown) => console.error('estados en pausa', e));
  }, []);
  useEffect(cargar, [cargar]);

  async function cambiar(f: Fila, pausa: boolean) {
    if (pausa && !window.confirm(t.confirmar(f.nombre))) return;
    setEnviando(f.celda);
    setAviso(null);
    try {
      await pedir('PUT', `/datos/admin/estados-pausa/${encodeURIComponent(f.celda)}`, { pausa });
      setAviso({
        celda: f.celda,
        ok: true,
        texto: pausa ? t.pausado(f.nombre) : t.reanudado(f.nombre),
      });
      cargar();
    } catch (e) {
      setAviso({ celda: f.celda, ok: false, texto: e instanceof ErrorApi ? e.message : t.falla });
    } finally {
      setEnviando(null);
    }
  }

  // Sin ningún estado con su base encendida, no hay nada que pausar: no se muestra.
  if (!filas?.length) return null;
  return (
    <section
      className="tarjeta-form"
      aria-labelledby="estados-pausa-titulo"
      data-testid="estados-pausa"
    >
      <h2 id="estados-pausa-titulo">{t.titulo}</h2>
      <p className="ficha-nota">{t.ayuda}</p>
      {filas.map((f) => (
        <div className="tarjeta" key={f.celda} data-testid={`estado-pausa-${f.celda}`}>
          <h3>{f.nombre}</h3>
          <label className="casilla-fila">
            <input
              type="checkbox"
              role="switch"
              checked={!f.pausa}
              disabled={!puede || enviando === f.celda}
              title={puede ? undefined : t.sinPermiso}
              aria-label={`${t.titulo}: ${f.nombre}`}
              onChange={(e) => void cambiar(f, !e.target.checked)}
              data-testid={`estado-interruptor-${f.celda}`}
            />{' '}
            <span className={f.pausa ? 'error-general' : 'texto-exito'}>
              {f.pausa ? t.enPausa : t.trabajando}
            </span>
          </label>
          {!puede ? <p className="suave">{t.sinPermiso}</p> : null}
          {aviso?.celda === f.celda ? (
            <p
              className={aviso.ok ? 'texto-exito' : 'error-general'}
              role={aviso.ok ? 'status' : 'alert'}
            >
              {aviso.texto}
            </p>
          ) : null}
        </div>
      ))}
    </section>
  );
}
