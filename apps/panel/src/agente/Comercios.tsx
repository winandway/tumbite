import { useEffect, useState } from 'react';
import { ErrorApi, type Idioma, enIdioma } from '@tumbite/compartido';
import { pedir } from '../panel/api';

/**
 * C-COMERCIOS-DEL-GERENTE (25 dic 2026, Richard: «piden aceptar la cuenta, nosotros la aceptamos, pero
 * luego se quedan allí») — todos los países. La pestaña «Comercios» del panel del Gerente: los
 * comercios de SUS ciudades y en qué va cada uno, con los aprobados sin carta arriba, que son los que
 * hay que visitar. Solo existe con el permiso encendido por el superadministrador. Las ciudades las
 * decide el servidor. Solo lee.
 */
export type PasoComercio = 'sin_carta' | 'pocos' | 'revision' | 'listo' | 'pausado';
export type ComercioCiudad = {
  id: string;
  nombre: string;
  ciudad: string;
  tipo: string;
  paso: PasoComercio;
  productos: number;
  abierto: boolean;
  registrado: string;
  aprobado: string | null;
  dias: number | null;
  recordatorios: number;
  telefono?: string | null;
};
export type DatosComercios = {
  zonas: { id: string; nombre: string }[];
  paraEmpezar: number;
  conContacto: boolean;
  totales: Record<PasoComercio, number>;
  comercios: ComercioCiudad[];
  limitado: boolean;
};

export const PASOS_COMERCIO: PasoComercio[] = [
  'sin_carta',
  'pocos',
  'revision',
  'listo',
  'pausado',
];

const T = {
  es: {
    pestana: 'Comercios',
    titulo: 'Comercios',
    de: (c: string) => `Los comercios de ${c} y en qué va cada uno.`,
    cargando: 'Cargando los comercios…',
    vacio: 'Todavía no hay comercios registrados en tu ciudad.',
    sinEnFiltro: 'No hay comercios en este grupo.',
    ver: 'Ver',
    todos: 'Todos',
    pasos: {
      sin_carta: 'Aprobado, sin carta',
      pocos: 'Le faltan productos',
      revision: 'En revisión',
      listo: 'Listo para vender',
      pausado: 'En pausa',
    },
    ayudarTitulo: (n: number) =>
      n === 1 ? 'Un comercio aprobado no tiene carta' : `${n} comercios aprobados no tienen carta`,
    ayudarTexto: (cuantos: number, n: number) =>
      cuantos === 1
        ? `Ya puede vender, pero no cargó ningún producto y por eso los clientes no lo ven. Visítalo y ayúdalo a subir sus primeros ${n} productos desde la app Divoox Merchant: uno por uno, con una foto de su carta o con una planilla.`
        : `Ya pueden vender, pero no cargaron ningún producto y por eso los clientes no los ven. Visítalos y ayúdalos a subir sus primeros ${n} productos desde la app Divoox Merchant: uno por uno, con una foto de su carta o con una planilla.`,
    registrado: (f: string) => `se registró el ${f}`,
    productos: (n: number) => (n === 1 ? '1 producto' : `${n} productos`),
    faltan: (tiene: number, meta: number) => `tiene ${tiene} de ${meta} para empezar`,
    aprobadoHace: (d: number) =>
      d === 0 ? 'aprobado hoy' : d === 1 ? 'aprobado ayer' : `aprobado hace ${d} días`,
    recordatorios: (n: number) =>
      n === 1 ? 'le enviamos 1 recordatorio' : `le enviamos ${n} recordatorios`,
    abierto: 'abierto ahora',
    cerrado: 'cerrado ahora',
    limitado: 'Se muestran los 500 más recientes.',
  },
  en: {
    pestana: 'Businesses',
    titulo: 'Businesses',
    de: (c: string) => `The businesses in ${c} and where each one stands.`,
    cargando: 'Loading businesses…',
    vacio: 'No businesses have signed up in your city yet.',
    sinEnFiltro: 'No businesses in this group.',
    ver: 'Show',
    todos: 'All',
    pasos: {
      sin_carta: 'Approved, no menu',
      pocos: 'Needs more items',
      revision: 'Under review',
      listo: 'Ready to sell',
      pausado: 'Paused',
    },
    ayudarTitulo: (n: number) =>
      n === 1 ? 'One approved business has no menu' : `${n} approved businesses have no menu`,
    ayudarTexto: (cuantos: number, n: number) =>
      cuantos === 1
        ? `It can already sell, but it has not added any items, so customers cannot see it. Visit the business and help it add its first ${n} items from the Divoox Merchant app: one by one, with a photo of its menu or with a spreadsheet.`
        : `They can already sell, but they have not added any items, so customers cannot see them. Visit them and help them add their first ${n} items from the Divoox Merchant app: one by one, with a photo of their menu or with a spreadsheet.`,
    registrado: (f: string) => `signed up on ${f}`,
    productos: (n: number) => (n === 1 ? '1 item' : `${n} items`),
    faltan: (tiene: number, meta: number) => `has ${tiene} of ${meta} to get started`,
    aprobadoHace: (d: number) =>
      d === 0 ? 'approved today' : d === 1 ? 'approved yesterday' : `approved ${d} days ago`,
    recordatorios: (n: number) => (n === 1 ? 'we sent 1 reminder' : `we sent ${n} reminders`),
    abierto: 'open now',
    cerrado: 'closed now',
    limitado: 'Showing the 500 most recent.',
  },
};
export const TEXTOS_COMERCIOS = T;

/** «1 dic»: el día de una fecha del servidor (UTC), en el idioma del panel. */
function fechaCorta(fecha: string, idioma: Idioma): string {
  const d = new Date(`${fecha.replace(' ', 'T')}Z`);
  if (Number.isNaN(d.getTime())) return fecha.slice(0, 10);
  return d.toLocaleDateString(idioma === 'en' ? 'en-US' : 'es', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
}

/** La línea de detalle de un comercio, en el orden en que el Gerente la necesita. */
export function detalleComercio(c: ComercioCiudad, meta: number, idioma: Idioma): string {
  const t = enIdioma(T, idioma);
  const partes: string[] = [];
  if (c.paso === 'pocos') partes.push(t.faltan(c.productos, meta));
  else if (c.paso !== 'revision') partes.push(t.productos(c.productos));
  else partes.push(t.registrado(fechaCorta(c.registrado, idioma)));
  if (c.dias != null && c.paso !== 'listo') partes.push(t.aprobadoHace(c.dias));
  if (c.recordatorios > 0 && (c.paso === 'sin_carta' || c.paso === 'pocos'))
    partes.push(t.recordatorios(c.recordatorios));
  if (c.paso === 'listo') partes.push(c.abierto ? t.abierto : t.cerrado);
  return partes.join(' · ');
}

export function ComerciosGerente({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const [datos, setDatos] = useState<DatosComercios | null>(null);
  const [error, setError] = useState('');
  const [filtro, setFiltro] = useState<PasoComercio | 'todos'>('todos');
  useEffect(() => {
    let vivo = true;
    // Sin zona en la petición: el servidor decide las ciudades por quién es el gerente.
    pedir<DatosComercios>('GET', '/datos/agent/city-businesses')
      .then((d) => vivo && setDatos(d))
      .catch((x: unknown) => vivo && setError(x instanceof ErrorApi ? x.message : String(x)));
    return () => {
      vivo = false;
    };
  }, []);
  if (error || !datos)
    return (
      <section className="agente-flujo" data-testid="agente-comercios-ciudad">
        <h2>{t.titulo}</h2>
        {error ? (
          <p className="agente-aviso" role="alert">
            {error}
          </p>
        ) : (
          <p className="pista" role="status">
            {t.cargando}
          </p>
        )}
      </section>
    );
  const nombres = new Map(Object.entries(t.pasos));
  const cuentas = new Map(Object.entries(datos.totales));
  const visibles = datos.comercios.filter((c) => filtro === 'todos' || c.paso === filtro);
  const sinCarta = datos.totales.sin_carta;
  return (
    <section className="agente-flujo registros" data-testid="agente-comercios-ciudad">
      <h2>{t.titulo}</h2>
      <p className="pista">{t.de(datos.zonas.map((z) => z.nombre).join(', '))}</p>
      {sinCarta > 0 ? (
        <div className="comercios-ayudar" data-testid="comercios-ayudar">
          <strong>{t.ayudarTitulo(sinCarta)}</strong>
          <p>{t.ayudarTexto(sinCarta, datos.paraEmpezar)}</p>
        </div>
      ) : null}
      {datos.comercios.length === 0 ? (
        <p className="pista">{t.vacio}</p>
      ) : (
        <>
          <div className="registros-series" role="group" aria-label={t.ver}>
            <button
              type="button"
              aria-pressed={filtro === 'todos'}
              className={filtro === 'todos' ? 'activa' : undefined}
              onClick={() => setFiltro('todos')}
            >
              {t.todos} ({datos.comercios.length})
            </button>
            {PASOS_COMERCIO.filter((p) => (cuentas.get(p) ?? 0) > 0).map((p) => (
              <button
                key={p}
                type="button"
                aria-pressed={filtro === p}
                className={filtro === p ? 'activa' : undefined}
                onClick={() => setFiltro(p)}
              >
                {nombres.get(p)} ({cuentas.get(p)})
              </button>
            ))}
          </div>
          {visibles.length === 0 ? (
            <p className="pista">{t.sinEnFiltro}</p>
          ) : (
            <ul className="registros-lista" data-testid="comercios-lista">
              {visibles.map((c) => (
                <li key={c.id}>
                  <div>
                    <strong>{c.nombre}</strong>
                    <span>
                      {[
                        datos.zonas.length > 1 ? c.ciudad : '',
                        detalleComercio(c, datos.paraEmpezar, idioma),
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                    {datos.conContacto && c.telefono ? (
                      <a className="registros-contacto" href={`tel:${c.telefono}`}>
                        {c.telefono}
                      </a>
                    ) : null}
                  </div>
                  <span className={`comercios-paso comercios-paso-${c.paso}`}>
                    {nombres.get(c.paso)}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {datos.limitado ? <p className="pista">{t.limitado}</p> : null}
        </>
      )}
    </section>
  );
}
