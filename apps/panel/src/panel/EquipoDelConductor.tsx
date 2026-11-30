import { useEffect, useState } from 'react';
import { ErrorApi, type Idioma, enIdioma } from '@tumbite/compartido';
import { pedir } from './api';
import { usePermisos } from './permisosPanel';

/**
 * C-ASIGNAR-EQUIPO-FICHA (30 nov 2026, Richard por Gerencia) — todos los países. En la ficha del
 * conductor: a qué equipo pertenece y «Asignar al equipo de…» con SOLO los equipos de Gerente de
 * Zona de su ciudad. Usa `GET`/`POST /admin/repartidores/:id/equipo`: el servidor vuelve a comprobar
 * la ciudad, deja el cambio en la auditoría con quién lo hizo y avisa al Gerente. Sin el permiso de
 * editar conductores solo se ve el equipo.
 */
const T = {
  es: {
    titulo: 'Equipo',
    actual: 'Equipo actual',
    sinEquipo: 'Sin equipo',
    asignar: 'Asignar al equipo de…',
    elegir: 'Elige el equipo',
    boton: 'Asignar',
    gerente: (n: string) => `Gerente de Zona: ${n}`,
    listo: (n: string) => `Listo, ahora es parte de ${n}. Su Gerente ya recibió el aviso.`,
    sinOpciones: (c: string | null) =>
      c
        ? `Todavía no hay un equipo de Gerente de Zona en ${c}.`
        : 'Este conductor todavía no tiene ciudad. Elige su ciudad antes de asignarle un equipo.',
    sinConexion: 'No hay conexión. Revisa tu internet y vuelve a intentar.',
  },
  en: {
    titulo: 'Team',
    actual: 'Current team',
    sinEquipo: 'No team',
    asignar: 'Assign to the team of…',
    elegir: 'Choose the team',
    boton: 'Assign',
    gerente: (n: string) => `Zone Manager: ${n}`,
    listo: (n: string) => `Done, they are now on ${n}. Their Zone Manager got the notice.`,
    sinOpciones: (c: string | null) =>
      c
        ? `There is no Zone Manager team in ${c} yet.`
        : 'This driver has no city yet. Choose their city before assigning a team.',
    sinConexion: 'No connection. Check your internet and try again.',
  },
};

type Equipo = { id: string; nombre: string; lider: string };
type Vista = { ciudad: string | null; actual: Equipo | null; opciones: Equipo[] };

export function EquipoDelConductor({ id, idioma }: { id: string; idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const puede = usePermisos().puedeVer('repartidores.editar');
  const [v, setV] = useState<Vista | null>(null);
  const [elegido, setElegido] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);

  const leer = () =>
    pedir<Vista>('GET', `/admin/repartidores/${encodeURIComponent(id)}/equipo`)
      .then(setV)
      .catch((e: unknown) =>
        setAviso({ ok: false, texto: e instanceof ErrorApi ? e.message : t.sinConexion }),
      );
  useEffect(() => {
    void leer();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  async function asignar() {
    if (!elegido) return;
    setEnviando(true);
    setAviso(null);
    try {
      const r = await pedir<{ equipo: Equipo }>(
        'POST',
        `/admin/repartidores/${encodeURIComponent(id)}/equipo`,
        { equipoId: elegido },
      );
      setAviso({ ok: true, texto: t.listo(r.equipo.nombre) });
      setElegido('');
      await leer();
    } catch (e) {
      setAviso({ ok: false, texto: e instanceof ErrorApi ? e.message : t.sinConexion });
    } finally {
      setEnviando(false);
    }
  }

  if (!v) return aviso ? <p role="alert">{aviso.texto}</p> : null;
  // Respuesta incompleta (o de otra versión del servidor): nada se rompe en la ficha.
  const opciones = (Array.isArray(v.opciones) ? v.opciones : []).filter(
    (o) => o.id !== v.actual?.id,
  );
  const actual = v.actual && typeof v.actual === 'object' && 'nombre' in v.actual ? v.actual : null;
  return (
    <div className="tarjeta-form" data-testid="ficha-equipo">
      <h2>{t.titulo}</h2>
      <dl className="super-dl">
        <dt>{t.actual}</dt>
        <dd data-testid="ficha-equipo-actual">
          {actual ? `${actual.nombre} · ${t.gerente(actual.lider)}` : t.sinEquipo}
        </dd>
      </dl>
      {puede ? (
        opciones.length ? (
          <div className="fila-acciones">
            <label>
              {t.asignar}
              <select
                value={elegido}
                onChange={(e) => setElegido(e.target.value)}
                aria-label={t.asignar}
              >
                <option value="">{t.elegir}</option>
                {opciones.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.nombre} · {t.gerente(o.lider)}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="boton"
              disabled={!elegido || enviando}
              onClick={() => void asignar()}
            >
              {t.boton}
            </button>
          </div>
        ) : actual ? null : (
          <p className="pista">{t.sinOpciones(v.ciudad)}</p>
        )
      ) : null}
      {aviso ? (
        <p role={aviso.ok ? 'status' : 'alert'} className={aviso.ok ? 'exito' : 'error'}>
          {aviso.texto}
        </p>
      ) : null}
    </div>
  );
}
