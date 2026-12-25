import { type Idioma, enIdioma } from '@tumbite/compartido';

/**
 * C-RETIRO-CORREGIR-DATOS (25 dic 2026) — países donde el Gerente paga el retiro (hoy Venezuela). La
 * línea que dice que un retiro fue corregido o devuelto, por quién, cuándo y qué decía antes. Es la
 * misma pieza en el panel del Gerente y en el del equipo; solo se mira.
 */
type Datos = { banco: string; cedula: string; telefono: string };
export type CambioRetiro = {
  accion: 'corregido' | 'devuelto';
  por: 'gerente' | 'operaciones' | 'conductor';
  nombre: string;
  motivo: string;
  cuando: string;
  antes: Datos;
  despues: Datos;
};

const T = {
  es: {
    corregido: 'Datos corregidos por',
    devuelto: 'Devuelto al conductor por',
    papel: { gerente: 'Gerente de Zona', operaciones: 'Operaciones', conductor: 'el conductor' },
    antes: 'Antes decía',
  },
  en: {
    corregido: 'Details corrected by',
    devuelto: 'Returned to the driver by',
    papel: { gerente: 'Zone Manager', operaciones: 'Operations', conductor: 'the driver' },
    antes: 'It used to say',
  },
};

const cuando = (sql: string, idioma: Idioma) => {
  const d = new Date(`${sql.replace(' ', 'T')}Z`);
  return Number.isNaN(d.getTime())
    ? sql
    : d.toLocaleString(idioma === 'es' ? 'es' : 'en-US', {
        day: 'numeric',
        month: 'short',
        hour: 'numeric',
        minute: '2-digit',
      });
};

export function CambiosRetiro({
  cambios,
  idioma,
}: {
  cambios: CambioRetiro[] | undefined;
  idioma: Idioma;
}) {
  const t = enIdioma(T, idioma);
  return (
    <>
      {(cambios ?? []).map((c) => {
        const papel = new Map(Object.entries(t.papel)).get(c.por) ?? '';
        // Solo lo que cambió de verdad, para que se vea de un vistazo.
        const antes = [
          c.antes.banco !== c.despues.banco ? c.antes.banco : '',
          c.antes.cedula !== c.despues.cedula ? c.antes.cedula : '',
          c.antes.telefono !== c.despues.telefono ? c.antes.telefono : '',
        ].filter(Boolean);
        return (
          <small
            key={`${c.accion}-${c.cuando}-${antes.join()}`}
            className="pista cambio-retiro"
            data-testid={`cambio-retiro-${c.accion}`}
          >
            {c.accion === 'devuelto' ? t.devuelto : t.corregido}{' '}
            {c.nombre ? `${c.nombre} (${papel})` : papel} · {cuando(c.cuando, idioma)}
            {antes.length ? `. ${t.antes}: ${antes.join(' · ')}` : ''}
          </small>
        );
      })}
    </>
  );
}
