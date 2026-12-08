import { useEffect, useState } from 'react';
import { type Idioma, enIdioma, formatearMonto } from '@tumbite/compartido';
import { pedir } from '../panel/api';
import { type Resumen, TarjetaCiudadAporte } from '../panel/SuperAportesGerentes';
// Las barras, pastillas y tarjetas son las del panel (todo con prefijo pd-; .pd no se usa aquí).
import '../panel/armazon/armazon.css';

/**
 * C-APORTES-GERENTE (8 dic 2026, orden de Richard) — todos los países. «Tu aporte a la campaña» en el
 * panel del Gerente de Zona: SOLO lo suyo (su meta por ciudad, lo aportado, lo que falta, las fechas y
 * en qué se usó). Sin meta no se muestra nada. Lo anota el equipo de Divoox con la captura del pago.
 */
const T = {
  es: {
    titulo: 'Tu aporte a la campaña',
    ayuda:
      'Lo que aportas para la publicidad de tu zona, por ciudad. Divoox anota cada pago con su captura apenas lo recibe.',
    total: (a: string, m: string, f: string) => `Llevas ${a} de ${m}. Faltan ${f}.`,
    pagos: 'Tus pagos',
    sinPagos: 'Todavía no hay pagos anotados.',
    error: 'No pudimos cargar tu aporte. Vuelve a abrir «Mi caja» en un momento.',
    repartido: 'Entre tus ciudades',
    medios: {
      usdt: 'USDT',
      efectivo_usd: 'Efectivo en dólares',
      zelle: 'Zelle',
      transferencia: 'Transferencia',
      bolivares: 'Bolívares',
      otro: 'Otro',
    },
  },
  en: {
    titulo: 'Your campaign contribution',
    ayuda:
      'What you contribute to advertise your zone, by city. Divoox records each payment with its screenshot as soon as it arrives.',
    total: (a: string, m: string, f: string) => `You’ve contributed ${a} of ${m}. ${f} to go.`,
    pagos: 'Your payments',
    sinPagos: 'No payments recorded yet.',
    error: 'We couldn’t load your contribution. Open “My register” again in a moment.',
    repartido: 'Across your cities',
    medios: {
      usdt: 'USDT',
      efectivo_usd: 'Cash in dollars',
      zelle: 'Zelle',
      transferencia: 'Bank transfer',
      bolivares: 'Bolívars',
      otro: 'Other',
    },
  },
};

type Medio = keyof (typeof T)['es']['medios'];
type Datos = {
  resumen: Resumen;
  aportes: {
    id: string;
    metaId: string | null;
    fecha: string;
    monto: number;
    medio: Medio;
    montoOriginal: string;
  }[];
} | null;

export function MiAporte({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const [datos, setDatos] = useState<Datos>(null);
  const [fallo, setFallo] = useState(false);
  useEffect(() => {
    let vivo = true;
    pedir<{ aportes: Datos }>('GET', '/datos/agent/contributions')
      .then((r) => vivo && setDatos(r.aportes))
      .catch(() => vivo && setFallo(true));
    return () => {
      vivo = false;
    };
  }, []);
  if (fallo)
    return (
      <p className="pista agente-aporte" role="alert">
        {t.error}
      </p>
    );
  if (!datos) return null;
  const usd = (c: number) => formatearMonto(c, 'USD', idioma);
  const { total, ciudades } = datos.resumen;
  return (
    <section className="agente-aporte" data-testid="agente-aporte">
      <h2>{t.titulo}</h2>
      <p className="pista">{t.ayuda}</p>
      <p>
        <strong>{t.total(usd(total.aportado), usd(total.meta), usd(total.falta))}</strong>
      </p>
      <div className="aportes-ciudades">
        {ciudades.map((c) => (
          <TarjetaCiudadAporte key={c.id} c={c} idioma={idioma} paraGerente />
        ))}
      </div>
      <h3>{t.pagos}</h3>
      {datos.aportes.length ? (
        <ul className="agente-aporte-pagos">
          {datos.aportes.map((a) => (
            <li key={a.id}>
              <span>{a.fecha}</span>
              <strong>{usd(a.monto)}</strong>
              <span className="pista">
                {t.medios[a.medio]}
                {a.montoOriginal ? ` · ${a.montoOriginal}` : ''} ·{' '}
                {ciudades.find((c) => c.id === a.metaId)?.ciudad ?? t.repartido}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="pista">{t.sinPagos}</p>
      )}
    </section>
  );
}
