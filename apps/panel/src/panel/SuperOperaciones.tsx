import { type Idioma, enIdioma } from '@tumbite/compartido';
import { type AvancePerfil, nombrePieza, textosPerfil } from '../agente/textosPerfil';

/**
 * C-GERENTE-OPERACIONES (8 dic 2026): en la ficha de cada Gerente de Zona, el equipo ve a sus
 * Gerentes de Operaciones (nombre, celular, estado, su parte, topes, efectivo en mano y qué le falta
 * de su perfil). Solo para
 * mirar: los agrega, pausa y quita el propio Gerente desde su panel.
 */
export type OperadorEquipo = {
  id: string;
  nombre: string;
  telefono: string;
  estado: 'activo' | 'pausado' | 'quitado';
  bloqueado: boolean;
  parteBp: number;
  topeVentaDia: number | null;
  topePagoDia: number | null;
  efectivoEnMano: number;
  /** C-OPERACIONES-PERFIL: cuánto llenó de «Mi perfil» y qué le falta. */
  perfil?: AvancePerfil;
  creadoEn: string;
};

export const TEXTOS_SUPER_OPERACIONES = {
  es: {
    titulo: 'Gerentes de Operaciones',
    ayuda:
      'Trabajan con las mismas herramientas del Gerente de Zona. Los agrega, pausa y quita el Gerente desde su panel; cada movimiento queda firmado con su nombre.',
    vacio: 'Este Gerente de Zona no tiene Gerentes de Operaciones.',
    nombre: 'Nombre',
    celular: 'Celular',
    estado: 'Estado',
    parte: 'Su parte',
    topes: 'Topes del día (venta / pago)',
    enMano: 'Efectivo en mano',
    perfil: 'Perfil',
    sinTope: 'Sin tope',
    estados: {
      activo: 'Activo',
      pausado: 'En pausa',
      quitado: 'Quitado',
      bloqueado: 'Bloqueado por PIN',
    },
    hechoPor: 'Hecho por',
    gerente: 'Gerente',
    deOperaciones: (n: string) => `${n} · Operaciones`,
  },
  en: {
    titulo: 'Operations Managers',
    ayuda:
      'They work with the same tools as the Zone Manager. The Zone Manager adds, pauses and removes them from their panel; every transaction is signed with their name.',
    vacio: 'This Zone Manager has no Operations Managers.',
    nombre: 'Name',
    celular: 'Phone',
    estado: 'Status',
    parte: 'Their share',
    topes: 'Daily limits (sales / payouts)',
    enMano: 'Cash on hand',
    perfil: 'Profile',
    sinTope: 'No limit',
    estados: {
      activo: 'Active',
      pausado: 'Paused',
      quitado: 'Removed',
      bloqueado: 'Locked (PIN)',
    },
    hechoPor: 'Done by',
    gerente: 'Manager',
    deOperaciones: (n: string) => `${n} · Operations`,
  },
};

export const textosSuperOperaciones = (idioma: Idioma) =>
  enIdioma(TEXTOS_SUPER_OPERACIONES, idioma);

/** Quién hizo un movimiento: el Gerente ('' o null) o un Gerente de Operaciones (su nombre). */
export const hechoPorEquipo = (idioma: Idioma, hechoPor: string | null | undefined) => {
  const t = textosSuperOperaciones(idioma);
  return hechoPor ? t.deOperaciones(hechoPor) : t.gerente;
};

export function OperadoresDelGerente({
  idioma,
  lista,
  dinero,
}: {
  idioma: Idioma;
  lista: OperadorEquipo[];
  dinero: (c: number) => string;
}) {
  const t = textosSuperOperaciones(idioma);
  const tp = textosPerfil(idioma);
  const perfil = (a: AvancePerfil | undefined) =>
    !a
      ? '—'
      : a.hechos >= a.total
        ? tp.perfilCompleto
        : `${tp.deTotal(a.hechos, a.total)} · ${tp.leFalta} ${a.faltan.map((x) => nombrePieza(tp.piezasDe, x)).join(', ')}`;
  const estado = (o: OperadorEquipo) =>
    o.bloqueado && o.estado === 'activo' ? t.estados.bloqueado : t.estados[o.estado];
  const tope = (c: number | null) => (c == null ? t.sinTope : dinero(c));
  const parte = (bp: number) =>
    idioma === 'es'
      ? `${(bp / 100).toLocaleString('es', { maximumFractionDigits: 2 })} %`
      : `${(bp / 100).toLocaleString('en-US', { maximumFractionDigits: 2 })}%`;
  return (
    <section data-testid="super-operaciones">
      <h3>{t.titulo}</h3>
      <p className="pista">{t.ayuda}</p>
      {lista.length === 0 ? (
        <p className="pista">{t.vacio}</p>
      ) : (
        <div className="tabla-ancha">
          <table className="tabla" aria-label={t.titulo}>
            <thead>
              <tr>
                <th>{t.nombre}</th>
                <th>{t.celular}</th>
                <th>{t.estado}</th>
                <th>{t.parte}</th>
                <th>{t.topes}</th>
                <th>{t.enMano}</th>
                <th>{t.perfil}</th>
              </tr>
            </thead>
            <tbody>
              {lista.map((o) => (
                <tr key={o.id}>
                  <td>{o.nombre}</td>
                  <td>{o.telefono}</td>
                  <td>{estado(o)}</td>
                  <td>{parte(o.parteBp)}</td>
                  <td>{`${tope(o.topeVentaDia)} / ${tope(o.topePagoDia)}`}</td>
                  <td>{dinero(o.efectivoEnMano)}</td>
                  <td data-testid="super-operaciones-perfil">{perfil(o.perfil)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
