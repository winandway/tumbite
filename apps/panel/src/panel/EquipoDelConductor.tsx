import { useEffect, useState } from 'react';
import { ErrorApi, type Idioma, enIdioma } from '@tumbite/compartido';
import { pedir } from './api';
import { AsignarEquipo } from './AsignarEquipo';
import { MenuTresPuntos } from './MenuTresPuntos';
import { usePermisos } from './permisosPanel';

/**
 * C-ASIGNAR-EQUIPO-FICHA / C-ASIGNAR-EQUIPO (30 nov 2026, Richard) — todos los países. En la ficha del
 * conductor: a qué equipo pertenece y «Asignar a un equipo» (la ventana con buscador de los equipos de
 * Gerente de Zona de su ciudad). Con equipo, el menú de tres puntos lo cambia o lo saca. Sin el permiso
 * de editar conductores solo se ve el equipo. C-FLEET-PARTNER-VISIBLE (17 dic 2026): debajo, su flota
 * («Luis Villamizar · Fleet Partner») o «Sin flota». Las direcciones van con /datos (C-PANEL-DATOS): sin él,
 * la ficha recibía la página del sitio en vez de los datos y la tarjeta nunca se veía.
 */
const T = {
  es: {
    titulo: 'Equipo',
    actual: 'Equipo actual',
    sinEquipo: 'Sin equipo',
    asignar: 'Asignar a un equipo',
    opciones: 'Opciones del equipo',
    cambiar: 'Cambiar de equipo',
    sacar: 'Sacar del equipo',
    gerente: (n: string) => `Gerente de Zona: ${n}`,
    flota: 'Flota',
    deFlota: (n: string) => `${n} · Fleet Partner`,
    sinFlota: 'Sin flota',
    sinConexion: 'No hay conexión. Revisa tu internet y vuelve a intentar.',
  },
  en: {
    titulo: 'Team',
    actual: 'Current team',
    sinEquipo: 'No team',
    asignar: 'Assign to a team',
    opciones: 'Team options',
    cambiar: 'Change team',
    sacar: 'Remove from team',
    gerente: (n: string) => `Zone Manager: ${n}`,
    flota: 'Fleet',
    deFlota: (n: string) => `${n} · Fleet Partner`,
    sinFlota: 'No fleet',
    sinConexion: 'No connection. Check your internet and try again.',
  },
};

type Equipo = { id: string; nombre: string; lider: string };
type Vista = {
  ciudad: string | null;
  actual: Equipo | null;
  /** C-FLEET-PARTNER-VISIBLE: la flota del conductor (sin valor en servidores viejos). */
  flota?: { id: string; nombre: string } | null;
  opciones: Equipo[];
};

export function EquipoDelConductor({ id, idioma }: { id: string; idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const puede = usePermisos().puedeVer('repartidores.editar');
  const [v, setV] = useState<Vista | null>(null);
  const [abierto, setAbierto] = useState(false);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);

  const leer = () =>
    pedir<Vista>('GET', `/datos/admin/repartidores/${encodeURIComponent(id)}/equipo`)
      .then(setV)
      .catch((e: unknown) =>
        setAviso({ ok: false, texto: e instanceof ErrorApi ? e.message : t.sinConexion }),
      );
  useEffect(() => {
    void leer();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (!v) return aviso ? <p role="alert">{aviso.texto}</p> : null;
  // Respuesta incompleta (o de otra versión del servidor): nada se rompe en la ficha.
  const actual = v.actual && typeof v.actual === 'object' && 'nombre' in v.actual ? v.actual : null;
  return (
    <div className="tarjeta-form" data-testid="ficha-equipo">
      <div className="super-titulo-acciones">
        <h2>{t.titulo}</h2>
        {puede && actual ? (
          <MenuTresPuntos
            etiqueta={t.opciones}
            opciones={[
              { texto: t.cambiar, alTocar: () => setAbierto(true) },
              { texto: t.sacar, peligro: true, alTocar: () => setAbierto(true) },
            ]}
          />
        ) : null}
      </div>
      <dl className="super-dl">
        <dt>{t.actual}</dt>
        <dd data-testid="ficha-equipo-actual">
          {actual ? `${actual.nombre} · ${t.gerente(actual.lider)}` : t.sinEquipo}
        </dd>
        <dt>{t.flota}</dt>
        <dd data-testid="ficha-flota">
          {v.flota?.nombre ? t.deFlota(v.flota.nombre) : t.sinFlota}
        </dd>
      </dl>
      {puede && !actual ? (
        <button
          type="button"
          className="boton"
          onClick={() => setAbierto(true)}
          data-testid="ficha-equipo-asignar"
        >
          {t.asignar}
        </button>
      ) : null}
      {abierto ? (
        <AsignarEquipo
          ids={[id]}
          idioma={idioma}
          alCerrar={() => setAbierto(false)}
          alCambiar={(texto) => {
            setAviso({ ok: true, texto });
            void leer();
          }}
        />
      ) : null}
      {aviso ? (
        <p role={aviso.ok ? 'status' : 'alert'} className={aviso.ok ? 'exito' : 'error'}>
          {aviso.texto}
        </p>
      ) : null}
    </div>
  );
}
