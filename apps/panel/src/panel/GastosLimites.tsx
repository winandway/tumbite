import { useState } from 'react';
import { type Idioma, enIdioma } from '@tumbite/compartido';
import { AyudaAqui } from './AyudaAqui';
import { useHora } from './horario';

/**
 * C-GASTOS-CONECTADOS (1 ene 2027, Richard: «es importante para saberlo, porque a veces nos olvidamos
 * de eso») — todos los países. «Límites que nos pusimos»: una tarjeta por límite. Solo se mira: aquí no
 * se cambia ninguno. Los números y los textos llegan del servidor (`gastosLimites.ts`), la única lista.
 */
type Unidad = 'consultas' | 'usd' | 'mensajes' | 'imagenes' | 'avisos';
type Cantidad = { n: number; unidad: Unidad; aproximado?: boolean };
type Texto = { nombre: string; siLlega: string; evita: string; donde: string };
type Grupo = 'mapas' | 'ia' | 'mensajes';
export type Limite = {
  id: string;
  grupo: Grupo;
  limite: Cantidad[] | null;
  periodo: 'dia' | '24h' | 'mes' | 'persona';
  antes?: number;
  /** Una fecha, «antes» (ya existía al armar la lista) o `null` (nadie la anotó). */
  desde: string | null;
  comprobado?: string;
  soloAvisa?: boolean;
  /** Ausente: no hay contador. `null`: no se pudo leer. */
  usado?: Cantidad | null;
  porEstado?: boolean;
  es: Texto;
  en: Texto;
};

const T = {
  es: {
    titulo: 'Límites que nos pusimos',
    sub: 'Frenos puestos por nosotros para que un error o un abuso no dispare la cuenta. Aquí solo se miran.',
    reinicio:
      'Los del día vuelven a cero a medianoche: los de Google, hora de California; los nuestros, a las 8 de la noche de Venezuela.',
    error: 'No se pudieron leer los límites. Lo demás de esta pantalla sigue igual.',
    grupos: { mapas: 'Mapas', ia: 'Inteligencia artificial', mensajes: 'Mensajes' },
    unidad: {
      consultas: ['consulta', 'consultas'],
      mensajes: ['mensaje', 'mensajes'],
      imagenes: ['imagen', 'imágenes'],
      avisos: ['aviso', 'avisos'],
      usd: ['', ''],
    },
    periodo: {
      dia: 'al día',
      '24h': 'en 24 horas',
      mes: 'al mes',
      persona: 'al día por persona',
    },
    o: ' o ',
    sinLimite: 'No se pudo leer el límite',
    antes: (n: string) => `Antes: ${n}`,
    van: {
      dia: 'Hoy van',
      '24h': 'En las últimas 24 horas van',
      mes: 'Este mes van',
      persona: 'Van',
    },
    aproximado: ' (aproximado)',
    porEstado: 'Cada estado lleva su cuenta: este es el que más va.',
    sinUso: 'No se pudo leer lo usado hoy',
    siLlega: 'Si se llega',
    evita: 'Qué evita',
    desde: 'Desde',
    sinFecha: 'Sin fecha anotada',
    yaEstaba: 'Ya estaba antes del 1 de enero de 2027',
    donde: 'Dónde se cambia',
    avisa: 'Avisa, no corta',
    aMano: (f: string) => `Anotado a mano · comprobado el ${f}`,
  },
  en: {
    titulo: 'Limits we set for ourselves',
    sub: 'Stops we put in place so a bug or abuse does not run up the bill. This is view only.',
    reinicio:
      'Daily limits reset at midnight: Google’s on California time; ours at midnight UTC, 7 or 8 p.m. Eastern.',
    error: 'The limits could not be read. The rest of this screen is unaffected.',
    grupos: { mapas: 'Maps', ia: 'Artificial intelligence', mensajes: 'Messages' },
    unidad: {
      consultas: ['request', 'requests'],
      mensajes: ['message', 'messages'],
      imagenes: ['image', 'images'],
      avisos: ['alert', 'alerts'],
      usd: ['', ''],
    },
    periodo: {
      dia: 'per day',
      '24h': 'in 24 hours',
      mes: 'per month',
      persona: 'per day per person',
    },
    o: ' or ',
    sinLimite: 'The limit could not be read',
    antes: (n: string) => `Before: ${n}`,
    van: { dia: 'Today:', '24h': 'In the last 24 hours:', mes: 'This month:', persona: 'So far:' },
    aproximado: ' (approximate)',
    porEstado: 'Each state keeps its own count: this is the highest one.',
    sinUso: 'Today’s usage could not be read',
    siLlega: 'If it is reached',
    evita: 'What it prevents',
    desde: 'Since',
    sinFecha: 'No date recorded',
    yaEstaba: 'Already in place before January 1, 2027',
    donde: 'Where to change it',
    avisa: 'Alerts, does not stop',
    aMano: (f: string) => `Entered by hand · checked on ${f}`,
  },
};
const GRUPOS: readonly Grupo[] = ['mapas', 'ia', 'mensajes'];

export function GastosLimites({ limites, idioma }: { limites: Limite[] | null; idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const hora = useHora(idioma);
  const [grupo, setGrupo] = useState<Grupo>('mapas');
  const region = idioma === 'en' ? 'en-US' : 'es-VE';
  const numero = (n: number) => n.toLocaleString(region);
  const dolares = (n: number) =>
    `$${n.toLocaleString(region, {
      minimumFractionDigits: Number.isInteger(n) ? 0 : 2,
      maximumFractionDigits: n > 0 && n < 0.01 ? 3 : 2,
    })}`;
  const cantidad = (c: Cantidad) => {
    if (c.unidad === 'usd') return dolares(c.n);
    const [una, varias] = new Map(Object.entries(t.unidad)).get(c.unidad) ?? ['', ''];
    return `${numero(c.n)} ${c.n === 1 ? una : varias}`;
  };
  // El mediodía evita que la zona horaria de quien mira corra la fecha un día.
  const dia = (f: string) => hora.fecha(`${f} 12:00:00`, null, 'fecha_larga');
  const de = <V,>(o: Record<string, V>, k: string) => new Map(Object.entries(o)).get(k) as V;

  return (
    <div className="tarjeta-form" data-testid="gastos-limites">
      <div className="gastos-cabeza">
        <h2>{t.titulo}</h2>
        <AyudaAqui guia="provider-costs" idioma={idioma} />
      </div>
      <p className="gastos-sub">{t.sub}</p>
      {limites === null ? (
        <p role="alert" className="error">
          {t.error}
        </p>
      ) : (
        <>
          <div className="gastos-filtros">
            {GRUPOS.map((g) => (
              <button key={g} type="button" aria-pressed={g === grupo} onClick={() => setGrupo(g)}>
                {de(t.grupos, g)} ({limites.filter((l) => l.grupo === g).length})
              </button>
            ))}
          </div>
          <div className="gastos-limites">
            {limites
              .filter((l) => l.grupo === grupo)
              .map((l) => {
                const x = idioma === 'en' ? l.en : l.es;
                return (
                  <article key={l.id} className="gastos-limite" data-testid={`limite-${l.id}`}>
                    <h3>{x.nombre}</h3>
                    <p className="gastos-limite-monto">
                      <strong>
                        {l.limite
                          ? `${l.limite.map(cantidad).join(t.o)} ${de(t.periodo, l.periodo)}`
                          : t.sinLimite}
                      </strong>
                      {l.antes ? <small>{t.antes(numero(l.antes))}</small> : null}
                    </p>
                    {l.soloAvisa ? (
                      <span className="gastos-etiqueta gastos-e-tope">{t.avisa}</span>
                    ) : null}
                    {l.usado === undefined ? null : (
                      <p className="gastos-limite-uso">
                        {l.usado === null ? (
                          t.sinUso
                        ) : (
                          <>
                            {de(t.van, l.periodo)}{' '}
                            {l.usado.unidad === 'usd' ? (
                              <span className="gastos-rojo">{dolares(l.usado.n)}</span>
                            ) : (
                              numero(l.usado.n)
                            )}
                            {l.usado.aproximado ? t.aproximado : ''}
                          </>
                        )}
                        {l.usado && l.porEstado ? <small>{t.porEstado}</small> : null}
                      </p>
                    )}
                    <dl>
                      <dt>{t.siLlega}</dt>
                      <dd>{x.siLlega}</dd>
                      <dt>{t.evita}</dt>
                      <dd>{x.evita}</dd>
                      <dt>{t.desde}</dt>
                      <dd>
                        {!l.desde ? t.sinFecha : l.desde === 'antes' ? t.yaEstaba : dia(l.desde)}
                      </dd>
                      <dt>{t.donde}</dt>
                      <dd>{x.donde}</dd>
                    </dl>
                    {l.comprobado ? (
                      <p className="gastos-limite-nota">{t.aMano(dia(l.comprobado))}</p>
                    ) : null}
                  </article>
                );
              })}
          </div>
          <p className="gastos-nota">{t.reinicio}</p>
        </>
      )}
    </div>
  );
}
