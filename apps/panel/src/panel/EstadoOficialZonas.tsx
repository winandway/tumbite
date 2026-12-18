import { useCallback, useEffect, useState } from 'react';
import { ErrorApi, type Idioma, TERRITORIOS_VE, enIdioma } from '@tumbite/compartido';
import { pedir } from './api';
import { usePermisos } from './permisosPanel';

/**
 * C-TERRITORIOS-VE (16 dic 2026, plan territorial V4.1) — Venezuela. En Zonas: las ciudades cuyo estado
 * no está escrito con su código oficial. De ese estado sale la base de datos de sus cuentas. El equipo
 * las revisa y las corrige con un botón; el servidor guarda la foto de antes en la auditoría y nunca
 * adivina: lo que no se puede deducir queda para que una persona lo escriba en la ciudad. Sin nada
 * pendiente, no se muestra.
 */
type Cambio = { id: string; nombre: string; antes: string; despues: string };
type Plan = { cambios: Cambio[]; sinResolver: { id: string; nombre?: string | null }[] };

const NOMBRE = new Map<string, string>(TERRITORIOS_VE.map((x) => [x.iso, x.nombre]));

const T = {
  es: {
    titulo: 'Estado oficial de las ciudades',
    ayuda:
      'Cada ciudad de Venezuela tiene que llevar su estado con el código oficial: de ahí sale en qué base de datos viven sus cuentas. Estas ciudades lo tienen vacío o con un código viejo. Revisa la lista y corrígelas.',
    ciudad: 'Ciudad',
    antes: 'Hoy',
    despues: 'Quedará',
    vacio: 'sin estado',
    corregir: (n: number) => (n === 1 ? 'Corregir 1 ciudad' : `Corregir ${n} ciudades`),
    confirmar: (n: number) =>
      `¿Corregir el estado de ${n} ${n === 1 ? 'ciudad' : 'ciudades'}? Queda anotado quién lo hizo y cómo estaba antes.`,
    hecho: (n: number) =>
      n === 1
        ? '1 ciudad quedó con su estado oficial.'
        : `${n} ciudades quedaron con su estado oficial.`,
    sinResolver:
      'Estas ciudades no tienen ningún dato del que salga su estado. Escríbelo a mano en cada una:',
    sinPermiso: 'Solo lo cambia quien tiene permiso de configuración.',
    falla: 'No se pudo corregir. Inténtalo otra vez.',
  },
  en: {
    titulo: 'Official state of each city',
    ayuda:
      'Every city in Venezuela must carry its state with the official code: it decides which database its accounts live in. These cities have it empty or with an old code. Review the list and fix them.',
    ciudad: 'City',
    antes: 'Now',
    despues: 'Will be',
    vacio: 'no state',
    corregir: (n: number) => (n === 1 ? 'Fix 1 city' : `Fix ${n} cities`),
    confirmar: (n: number) =>
      `Fix the state of ${n} ${n === 1 ? 'city' : 'cities'}? Who did it and how it was before are recorded.`,
    hecho: (n: number) =>
      n === 1 ? '1 city now has its official state.' : `${n} cities now have their official state.`,
    sinResolver:
      'These cities have no data their state can be taken from. Type it by hand in each one:',
    sinPermiso: 'Only people with configuration permission can change it.',
    falla: 'Could not fix it. Try again.',
  },
};

export function EstadoOficialZonas({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const { puedeVer } = usePermisos();
  const puede = puedeVer('config.editar');
  const [plan, setPlan] = useState<Plan | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const cargar = useCallback(() => {
    pedir<Plan>('GET', '/datos/admin/zonas/estados-oficiales')
      // Una respuesta sin la forma esperada no rompe la pantalla de Zonas: la sección no sale.
      .then((r) =>
        setPlan(
          Array.isArray(r?.cambios) && Array.isArray(r?.sinResolver)
            ? r
            : { cambios: [], sinResolver: [] },
        ),
      )
      .catch((e: unknown) => console.error('estado oficial de las zonas', e));
  }, []);
  useEffect(cargar, [cargar]);

  async function corregir(cambios: Cambio[]) {
    if (!window.confirm(t.confirmar(cambios.length))) return;
    setEnviando(true);
    setAviso(null);
    try {
      const r = await pedir<{ aplicados: Cambio[] }>(
        'POST',
        '/datos/admin/zonas/estados-oficiales',
        {
          ids: cambios.map((x) => x.id),
        },
      );
      setAviso({ ok: true, texto: t.hecho(r.aplicados.length) });
      cargar();
    } catch (e) {
      setAviso({ ok: false, texto: e instanceof ErrorApi ? e.message : t.falla });
    } finally {
      setEnviando(false);
    }
  }

  const estado = (iso: string) => (iso ? `${NOMBRE.get(iso) ?? iso} (${iso})` : t.vacio);
  if (!plan || (!plan.cambios.length && !plan.sinResolver.length))
    return aviso ? (
      <p className={aviso.ok ? 'texto-exito' : 'error-general'} role="status">
        {aviso.texto}
      </p>
    ) : null;
  return (
    <section
      className="tarjeta-form"
      aria-labelledby="estado-oficial-titulo"
      data-testid="estado-oficial"
    >
      <h2 id="estado-oficial-titulo">{t.titulo}</h2>
      <p className="ficha-nota">{t.ayuda}</p>
      {plan.cambios.length ? (
        <>
          {/* A 375 px la tabla se desliza dentro de su caja, sin sacar la página de ancho. */}
          <div className="tabla-ancha">
            <table className="tabla">
              <thead>
                <tr>
                  <th>{t.ciudad}</th>
                  <th>{t.antes}</th>
                  <th>{t.despues}</th>
                </tr>
              </thead>
              <tbody>
                {plan.cambios.map((x) => (
                  <tr key={x.id} data-testid={`estado-oficial-${x.id}`}>
                    <td>{x.nombre}</td>
                    <td>{x.antes || t.vacio}</td>
                    <td>{estado(x.despues)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button
            type="button"
            className="boton"
            disabled={!puede || enviando}
            title={puede ? undefined : t.sinPermiso}
            onClick={() => void corregir(plan.cambios)}
            data-testid="estado-oficial-corregir"
          >
            {t.corregir(plan.cambios.length)}
          </button>
          {!puede ? <p className="suave">{t.sinPermiso}</p> : null}
        </>
      ) : null}
      {plan.sinResolver.length ? (
        <>
          <p>{t.sinResolver}</p>
          <ul>
            {plan.sinResolver.map((x) => (
              <li key={x.id}>{x.nombre ?? x.id}</li>
            ))}
          </ul>
        </>
      ) : null}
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
