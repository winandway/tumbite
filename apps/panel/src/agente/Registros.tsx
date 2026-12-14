import { useEffect, useState } from 'react';
import { BadgeCheck, Smartphone, Store, UserRound, Users } from 'lucide-react';
import { ErrorApi, type Idioma, enIdioma } from '@tumbite/compartido';
import { pedir } from '../panel/api';

/**
 * C-PALANCAS-GERENTE · «Ver registros de su ciudad» (12 dic 2026, Richard: «que vieran cuántos se
 * registraron hoy, cuántos ayer, los mismos datos que yo veo de los registros») — todos los países.
 * La pestaña «Registros» del panel del gerente. Solo existe si el superadministrador le encendió el
 * permiso (el servidor rechaza la ruta sin él). Las ciudades las decide el servidor por quién es el
 * gerente: aquí no se elige ni se manda ninguna. Solo lee.
 */
type Cifras = {
  hoy: number;
  ayer: number;
  dias7: number;
  dias30: number;
  total: number;
  celular: number;
};
type Grupo = { clientes: Cifras; conductores: Cifras & { aprobados: number }; comercios: Cifras };
type Dia = { dia: string; clientes: number; conductores: number; comercios: number };
export type DatosRegistros = {
  alcance: 'zonas' | 'pais';
  zonas: { id: string; nombre: string }[];
  hoy: string;
  totales: Grupo;
  porCiudad: ({ zonaId: string; ciudad: string } & Grupo)[];
  porDia: Dia[];
  conContacto: boolean;
  recientes: {
    nombre: string;
    papel: 'cliente' | 'conductor' | 'comercio';
    ciudad: string;
    cuando: string;
    celularConfirmado: boolean;
    telefono?: string | null;
    correo?: string | null;
  }[];
};

const T = {
  es: {
    pestana: 'Registros',
    titulo: 'Registros',
    de: (c: string) =>
      `Personas que crearon su cuenta en ${c}. Los días van con la hora de tu ciudad.`,
    pais: 'todo tu país',
    // C-SOPORTE-GERENTE (13 dic 2026, Richard: «que puedan ver cuántos clientes ya tienen registrados»).
    enTotal: (clientes: string, conductores: string) =>
      `En total tienes ${clientes} clientes y ${conductores} conductores registrados.`,
    cargando: 'Cargando los registros…',
    clientes: 'Clientes',
    conductores: 'Conductores',
    comercios: 'Comercios',
    todos: 'Todos',
    hoy: 'hoy',
    ayer: 'Ayer',
    dias7: 'Últimos 7 días',
    dias30: 'Últimos 30 días',
    total: 'En total',
    celular: 'Confirmaron su celular',
    aprobados: 'Aprobados para trabajar',
    de100: (n: number, total: number) => `${miles(n, 'es')} de ${miles(total, 'es')}`,
    curva: 'Registros por día, últimos 30 días',
    ver: 'Ver',
    sinCurva: 'Todavía no hay registros en estos 30 días.',
    elDia: (dia: string, n: number) => `${dia}: ${n === 1 ? 'un registro' : `${n} registros`}`,
    toca: 'Toca una barra para ver ese día.',
    tabla: 'Ver los días como tabla',
    dia: 'Día',
    porCiudad: 'Por ciudad',
    ciudad: 'Ciudad',
    recientes: 'Últimos registros',
    sinRecientes: 'Todavía no se ha registrado nadie.',
    nombre: 'Nombre',
    papel: 'Tipo',
    fecha: 'Fecha',
    telefono: 'Celular',
    correo: 'Correo',
    confirmado: 'Celular confirmado',
    sinConfirmar: 'Celular sin confirmar',
    papeles: { cliente: 'Cliente', conductor: 'Conductor', comercio: 'Comercio' },
  },
  en: {
    pestana: 'Sign-ups',
    titulo: 'Sign-ups',
    de: (c: string) => `People who created their account in ${c}. Days follow your city’s time.`,
    pais: 'your whole country',
    enTotal: (clientes: string, conductores: string) =>
      `In total you have ${clientes} customers and ${conductores} drivers signed up.`,
    cargando: 'Loading sign-ups…',
    clientes: 'Customers',
    conductores: 'Drivers',
    comercios: 'Businesses',
    todos: 'All',
    hoy: 'today',
    ayer: 'Yesterday',
    dias7: 'Last 7 days',
    dias30: 'Last 30 days',
    total: 'In total',
    celular: 'Confirmed their phone',
    aprobados: 'Approved to work',
    de100: (n: number, total: number) => `${miles(n, 'en')} of ${miles(total, 'en')}`,
    curva: 'Sign-ups per day, last 30 days',
    ver: 'Show',
    sinCurva: 'No sign-ups in these 30 days yet.',
    elDia: (dia: string, n: number) => `${dia}: ${n === 1 ? 'one sign-up' : `${n} sign-ups`}`,
    toca: 'Tap a bar to see that day.',
    tabla: 'See the days as a table',
    dia: 'Day',
    porCiudad: 'By city',
    ciudad: 'City',
    recientes: 'Latest sign-ups',
    sinRecientes: 'Nobody has signed up yet.',
    nombre: 'Name',
    papel: 'Type',
    fecha: 'Date',
    telefono: 'Phone',
    correo: 'Email',
    confirmado: 'Phone confirmed',
    sinConfirmar: 'Phone not confirmed',
    papeles: { cliente: 'Customer', conductor: 'Driver', comercio: 'Business' },
  },
};
export const TEXTOS_REGISTROS = T;
type Textos = (typeof T)['es'];
type Serie = 'todos' | 'clientes' | 'conductores' | 'comercios';

const local = (idioma: Idioma) => (idioma === 'en' ? 'en-US' : 'es-US');
/** Un número con su separador de miles (1,284), para que las cifras grandes se lean de un vistazo. */
function miles(n: number, idioma: Idioma) {
  return n.toLocaleString(idioma === 'en' ? 'en-US' : 'es-US');
}
/** «12 dic» a partir de «2026-12-12» (sin pasar por la hora del navegador). */
function diaCorto(dia: string, idioma: Idioma) {
  const [a, m, d] = dia.split('-').map(Number);
  return new Intl.DateTimeFormat(local(idioma), {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(Date.UTC(a ?? 2026, (m ?? 1) - 1, d ?? 1));
}
/** La fecha y la hora de un registro (el servidor la da en UTC), en la hora de quien mira. */
function cuandoFue(cuando: string, idioma: Idioma) {
  const f = new Date(`${cuando.replace(' ', 'T')}Z`);
  if (Number.isNaN(f.getTime())) return cuando;
  return new Intl.DateTimeFormat(local(idioma), {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  }).format(f);
}

function TarjetaPapel({
  t,
  idioma,
  titulo,
  icono,
  c,
  aprobados,
  prueba,
}: {
  t: Textos;
  idioma: Idioma;
  titulo: string;
  icono: React.ReactNode;
  c: Cifras;
  aprobados?: number;
  prueba: string;
}) {
  return (
    <article className="registros-tarjeta" data-testid={prueba}>
      <h3>
        {icono}
        {titulo}
      </h3>
      <p className="registros-hoy">
        <strong>{miles(c.hoy, idioma)}</strong> {t.hoy}
      </p>
      <dl>
        <div>
          <dt>{t.ayer}</dt>
          <dd>{miles(c.ayer, idioma)}</dd>
        </div>
        <div>
          <dt>{t.dias7}</dt>
          <dd>{miles(c.dias7, idioma)}</dd>
        </div>
        <div>
          <dt>{t.dias30}</dt>
          <dd>{miles(c.dias30, idioma)}</dd>
        </div>
        <div className="registros-total">
          <dt>{t.total}</dt>
          <dd>{miles(c.total, idioma)}</dd>
        </div>
        <div>
          <dt>
            <Smartphone size={14} aria-hidden="true" /> {t.celular}
          </dt>
          <dd>{t.de100(c.celular, c.total)}</dd>
        </div>
        {aprobados === undefined ? null : (
          <div>
            <dt>
              <BadgeCheck size={14} aria-hidden="true" /> {t.aprobados}
            </dt>
            <dd className="registros-exito">{t.de100(aprobados, c.total)}</dd>
          </div>
        )}
      </dl>
    </article>
  );
}

function Curva({ t, idioma, dias }: { t: Textos; idioma: Idioma; dias: Dia[] }) {
  const [serie, setSerie] = useState<Serie>('todos');
  const [elegido, setElegido] = useState<number | null>(null);
  const valor = (d: Dia) =>
    serie === 'todos'
      ? d.clientes + d.conductores + d.comercios
      : serie === 'clientes'
        ? d.clientes
        : serie === 'conductores'
          ? d.conductores
          : d.comercios;
  const max = Math.max(0, ...dias.map(valor));
  // Tope redondo de la escala: 1, 2 o 5 por su potencia de diez.
  const potencia = max > 0 ? 10 ** Math.floor(Math.log10(max)) : 1;
  const tope = [1, 2, 5, 10].map((m) => m * potencia).find((m) => m >= max) ?? 1;
  const series: [Serie, string][] = [
    ['todos', t.todos],
    ['clientes', t.clientes],
    ['conductores', t.conductores],
    ['comercios', t.comercios],
  ];
  const sel = elegido === null ? null : (dias.at(elegido) ?? null);
  return (
    <section className="registros-curva" data-testid="registros-curva">
      <h3>{t.curva}</h3>
      <div className="registros-series" role="group" aria-label={t.ver}>
        {series.map(([clave, nombre]) => (
          <button
            key={clave}
            type="button"
            aria-pressed={serie === clave}
            className={serie === clave ? 'activa' : undefined}
            onClick={() => setSerie(clave)}
          >
            {nombre}
          </button>
        ))}
      </div>
      {max <= 0 ? (
        <p className="pista">{t.sinCurva}</p>
      ) : (
        <>
          <p className="registros-lectura" role="status">
            {sel ? t.elDia(diaCorto(sel.dia, idioma), valor(sel)) : t.toca}
          </p>
          <div className="registros-grafica">
            <div className="registros-eje" aria-hidden="true">
              <span>{tope}</span>
              <span>0</span>
            </div>
            <ol className="registros-barras">
              {dias.map((d, i) => (
                <li key={d.dia}>
                  <button
                    type="button"
                    className={elegido === i ? 'elegida' : undefined}
                    aria-label={t.elDia(diaCorto(d.dia, idioma), valor(d))}
                    onMouseEnter={() => setElegido(i)}
                    onFocus={() => setElegido(i)}
                    onClick={() => setElegido(i)}
                  >
                    <span style={{ height: `${(valor(d) / tope) * 100}%` }} />
                  </button>
                </li>
              ))}
            </ol>
          </div>
          <div className="registros-fechas" aria-hidden="true">
            <span>{dias[0] ? diaCorto(dias[0].dia, idioma) : ''}</span>
            <span>{dias.length ? diaCorto(dias[dias.length - 1]!.dia, idioma) : ''}</span>
          </div>
        </>
      )}
      <details className="registros-tabla-dias">
        <summary>{t.tabla}</summary>
        <div className="registros-tabla-caja">
          <table>
            <thead>
              <tr>
                <th scope="col">{t.dia}</th>
                <th scope="col">{t.clientes}</th>
                <th scope="col">{t.conductores}</th>
                <th scope="col">{t.comercios}</th>
              </tr>
            </thead>
            <tbody>
              {[...dias].reverse().map((d) => (
                <tr key={d.dia}>
                  <th scope="row">{diaCorto(d.dia, idioma)}</th>
                  <td>{d.clientes}</td>
                  <td>{d.conductores}</td>
                  <td>{d.comercios}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}

export function RegistrosGerente({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const [datos, setDatos] = useState<DatosRegistros | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let vivo = true;
    // Sin zona en la petición: el servidor decide las ciudades por quién es el gerente.
    pedir<DatosRegistros>('GET', '/datos/agent/signups')
      .then((d) => vivo && setDatos(d))
      .catch((x: unknown) => vivo && setError(x instanceof ErrorApi ? x.message : String(x)));
    return () => {
      vivo = false;
    };
  }, []);
  if (error)
    return (
      <section className="agente-flujo" data-testid="agente-registros">
        <h2>{t.titulo}</h2>
        <p className="agente-aviso" role="alert">
          {error}
        </p>
      </section>
    );
  if (!datos)
    return (
      <section className="agente-flujo" data-testid="agente-registros">
        <h2>{t.titulo}</h2>
        <p className="pista" role="status">
          {t.cargando}
        </p>
      </section>
    );
  const ciudades = datos.alcance === 'pais' ? t.pais : datos.zonas.map((z) => z.nombre).join(', ');
  // eslint-disable-next-line security/detect-object-injection -- la llave es una cifra tipada del propio código
  const suma = (g: Grupo, k: keyof Cifras) => g.clientes[k] + g.conductores[k] + g.comercios[k];
  return (
    <section className="agente-flujo registros" data-testid="agente-registros">
      <h2>{t.titulo}</h2>
      <p className="pista">{t.de(ciudades)}</p>
      <p className="registros-en-total" data-testid="registros-en-total">
        {t.enTotal(
          miles(datos.totales.clientes.total, idioma),
          miles(datos.totales.conductores.total, idioma),
        )}
      </p>
      <div className="registros-tarjetas">
        <TarjetaPapel
          t={t}
          idioma={idioma}
          titulo={t.clientes}
          icono={<Users size={18} aria-hidden="true" />}
          c={datos.totales.clientes}
          prueba="registros-clientes"
        />
        <TarjetaPapel
          t={t}
          idioma={idioma}
          titulo={t.conductores}
          icono={<UserRound size={18} aria-hidden="true" />}
          c={datos.totales.conductores}
          aprobados={datos.totales.conductores.aprobados}
          prueba="registros-conductores"
        />
        <TarjetaPapel
          t={t}
          idioma={idioma}
          titulo={t.comercios}
          icono={<Store size={18} aria-hidden="true" />}
          c={datos.totales.comercios}
          prueba="registros-comercios"
        />
      </div>
      <Curva t={t} idioma={idioma} dias={datos.porDia} />
      {datos.porCiudad.length > 1 ? (
        <section data-testid="registros-ciudades">
          <h3>{t.porCiudad}</h3>
          <div className="registros-tabla-caja">
            <table>
              <thead>
                <tr>
                  <th scope="col">{t.ciudad}</th>
                  <th scope="col">{t.hoy}</th>
                  <th scope="col">{t.ayer}</th>
                  <th scope="col">{t.dias7}</th>
                  <th scope="col">{t.dias30}</th>
                  <th scope="col">{t.total}</th>
                </tr>
              </thead>
              <tbody>
                {datos.porCiudad.map((c) => (
                  <tr key={c.zonaId}>
                    <th scope="row">{c.ciudad}</th>
                    <td>{suma(c, 'hoy')}</td>
                    <td>{suma(c, 'ayer')}</td>
                    <td>{suma(c, 'dias7')}</td>
                    <td>{suma(c, 'dias30')}</td>
                    <td>{suma(c, 'total')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
      <section data-testid="registros-recientes">
        <h3>{t.recientes}</h3>
        {datos.recientes.length === 0 ? (
          <p className="pista">{t.sinRecientes}</p>
        ) : (
          <ul className="registros-lista">
            {datos.recientes.map((r, i) => (
              <li key={`${r.cuando}-${i}`}>
                <div>
                  <strong>{r.nombre}</strong>
                  <span>
                    {t.papeles[r.papel]}
                    {datos.zonas.length > 1 && r.ciudad ? ` · ${r.ciudad}` : ''}
                    {' · '}
                    {r.celularConfirmado ? t.confirmado : t.sinConfirmar}
                  </span>
                  {datos.conContacto && (r.telefono || r.correo) ? (
                    <span className="registros-contacto">
                      {[r.telefono, r.correo].filter(Boolean).join(' · ')}
                    </span>
                  ) : null}
                </div>
                <time>{cuandoFue(r.cuando, idioma)}</time>
              </li>
            ))}
          </ul>
        )}
      </section>
    </section>
  );
}
