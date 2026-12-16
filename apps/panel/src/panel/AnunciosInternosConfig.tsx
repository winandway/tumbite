import { useCallback, useEffect, useState } from 'react';
import { ErrorApi, type Idioma, enIdioma } from '@tumbite/compartido';
import { pedir } from './api';
import { AyudaAqui } from './AyudaAqui';
import { usePermisos } from './permisosPanel';

/**
 * C-ANUNCIOS-CON-TOPE (16 dic 2026, Richard) — todos los países. «Anuncios emergentes» en
 * Configuración: cada anuncio con su interruptor (apagarlo lo saca de la web y de las apps en
 * menos de un minuto, sin compilar), su alcance (personas distintas que lo vieron / meta), su tope por
 * persona y su fecha de fin. Richard: «si hay un toggle, desconéctalo, que no salga más».
 */
type Fila = {
  id: string;
  titulo: { es: string; en: string };
  superficies: ('web' | 'driver' | 'cliente')[];
  desde: string;
  hasta: string;
  topePorPersona: number;
  metaAlcance: number;
  alcanzados: number;
  apagado: boolean;
  vivo: boolean;
  vencido: boolean;
};

const T = {
  es: {
    titulo: 'Anuncios emergentes',
    ayuda:
      'La ventana que sale encima al abrir la web o una app. Cada anuncio sale como mucho dos veces a la misma persona, nunca dos días seguidos, y no vuelve si la persona lo cierra. Se apaga solo al llegar a su meta de personas o a su fecha de fin. Con el interruptor lo apagas para todos en menos de un minuto.',
    encendido: 'Encendido',
    apagado: 'Apagado',
    estadoVivo: 'Saliendo ahora',
    estadoApagado: 'Apagado por el equipo',
    estadoMeta: 'Meta cumplida: ya no sale',
    estadoVencido: 'Terminó su fecha: ya no sale',
    alcance: (n: number, meta: number) => `Lo vieron ${n} de ${meta} personas`,
    tope: (n: number) => `Hasta ${n} veces por persona, nunca dos días seguidos`,
    fechas: (d: string, h: string) => `Del ${d} al ${h} (ese día ya no sale)`,
    donde: 'Dónde sale',
    superficie: { web: 'Web pública', driver: 'Divoox Driver', cliente: 'App Divoox' },
    sinPermiso: 'Solo lo cambia quien tiene permiso de configuración.',
    guardadoApagado: 'Apagado. Deja de salir en menos de un minuto.',
    guardadoEncendido: 'Encendido. Sale con sus topes de siempre.',
    falla: 'No se pudo cambiar. Inténtalo otra vez.',
    vacio: 'No hay anuncios en el catálogo.',
  },
  en: {
    titulo: 'Pop-up announcements',
    ayuda:
      'The window shown on top when opening the website or an app. Each announcement shows at most twice to the same person, never two days in a row, and never again once closed. It turns off by itself when it reaches its audience goal or its end date. The switch turns it off for everyone in under a minute.',
    encendido: 'On',
    apagado: 'Off',
    estadoVivo: 'Showing now',
    estadoApagado: 'Turned off by the team',
    estadoMeta: 'Goal reached: no longer showing',
    estadoVencido: 'End date passed: no longer showing',
    alcance: (n: number, meta: number) => `Seen by ${n} of ${meta} people`,
    tope: (n: number) => `Up to ${n} times per person, never two days in a row`,
    fechas: (d: string, h: string) => `From ${d} to ${h} (not shown on that day)`,
    donde: 'Where it shows',
    superficie: { web: 'Public website', driver: 'Divoox Driver', cliente: 'Divoox app' },
    sinPermiso: 'Only people with configuration permission can change it.',
    guardadoApagado: 'Off. It stops showing in under a minute.',
    guardadoEncendido: 'On. It shows with its usual limits.',
    falla: 'Could not change it. Try again.',
    vacio: 'There are no announcements in the catalog.',
  },
};

/** El nombre de cada lugar donde sale (sin índices sueltos). */
function nombreSuperficie(n: { web: string; driver: string; cliente: string }, s: string) {
  return s === 'web' ? n.web : s === 'driver' ? n.driver : n.cliente;
}

/** «2027-02-01» → «1 de febrero de 2027» / «February 1, 2027». */
function dia(valor: string, idioma: Idioma) {
  const d = new Date(`${valor}T12:00:00Z`);
  return Number.isNaN(d.getTime())
    ? valor
    : d.toLocaleDateString(idioma === 'en' ? 'en-US' : 'es', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC',
      });
}

export function AnunciosInternosConfig({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const { puedeVer } = usePermisos();
  const puede = puedeVer('config.editar');
  const [filas, setFilas] = useState<Fila[] | null>(null);
  const [enviando, setEnviando] = useState<string | null>(null);
  const [aviso, setAviso] = useState<{ id: string; ok: boolean; texto: string } | null>(null);
  const cargar = useCallback(() => {
    pedir<{ anuncios: Fila[] }>('GET', '/datos/admin/anuncios-internos')
      .then((r) => setFilas(r.anuncios))
      .catch((e: unknown) => console.error('anuncios emergentes', e));
  }, []);
  useEffect(cargar, [cargar]);

  async function cambiar(f: Fila, encender: boolean) {
    setEnviando(f.id);
    setAviso(null);
    try {
      await pedir('PUT', `/datos/admin/anuncios-internos/${encodeURIComponent(f.id)}`, {
        apagado: !encender,
      });
      setAviso({ id: f.id, ok: true, texto: encender ? t.guardadoEncendido : t.guardadoApagado });
      cargar();
    } catch (e) {
      setAviso({ id: f.id, ok: false, texto: e instanceof ErrorApi ? e.message : t.falla });
    } finally {
      setEnviando(null);
    }
  }

  // Primero los que siguen saliendo; los vencidos, al final.
  const orden = [...(filas ?? [])].sort((a, b) => Number(a.vencido) - Number(b.vencido));
  return (
    <section
      className="tarjeta-form"
      aria-labelledby="anuncios-internos-titulo"
      data-testid="anuncios-internos"
    >
      <h2 id="anuncios-internos-titulo">
        {t.titulo}
        <AyudaAqui guia="popup-announcements-limits" idioma={idioma} />
      </h2>
      <p className="ficha-nota">{t.ayuda}</p>
      {filas && !filas.length ? <p className="suave">{t.vacio}</p> : null}
      {orden.map((f) => {
        const estado = f.vencido
          ? t.estadoVencido
          : f.apagado
            ? t.estadoApagado
            : f.alcanzados >= f.metaAlcance
              ? t.estadoMeta
              : t.estadoVivo;
        return (
          <div className="tarjeta" key={f.id} data-testid={`anuncio-interno-config-${f.id}`}>
            <h3>{idioma === 'en' ? f.titulo.en : f.titulo.es}</h3>
            <p className={f.vivo ? 'texto-exito' : 'suave'} data-testid={`anuncio-estado-${f.id}`}>
              {estado}
            </p>
            <label className="casilla-fila">
              <input
                type="checkbox"
                role="switch"
                checked={!f.apagado && !f.vencido}
                disabled={!puede || f.vencido || enviando === f.id}
                title={puede ? undefined : t.sinPermiso}
                aria-label={`${t.titulo}: ${idioma === 'en' ? f.titulo.en : f.titulo.es}`}
                onChange={(e) => void cambiar(f, e.target.checked)}
                data-testid={`anuncio-interruptor-${f.id}`}
              />{' '}
              {f.apagado || f.vencido ? t.apagado : t.encendido}
            </label>
            <p className="suave">{t.alcance(f.alcanzados, f.metaAlcance)}</p>
            <p className="suave">{t.tope(f.topePorPersona)}</p>
            <p className="suave">{t.fechas(dia(f.desde, idioma), dia(f.hasta, idioma))}</p>
            <p className="suave">
              {t.donde}: {f.superficies.map((s) => nombreSuperficie(t.superficie, s)).join(' · ')}
            </p>
            {!puede ? <p className="suave">{t.sinPermiso}</p> : null}
            {aviso?.id === f.id ? (
              <p
                className={aviso.ok ? 'texto-exito' : 'error-general'}
                role={aviso.ok ? 'status' : 'alert'}
              >
                {aviso.texto}
              </p>
            ) : null}
          </div>
        );
      })}
    </section>
  );
}
