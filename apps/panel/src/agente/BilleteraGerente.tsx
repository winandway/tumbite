import { useCallback, useEffect, useState } from 'react';
import {
  ErrorApi,
  type DatosBilleteraGerente,
  type FilaBilleteraGerente,
  type Idioma,
  type SumaBilletera,
  TEXTOS_BILLETERA_GERENTE,
  enBolivaresBilletera,
  enIdioma,
  fechaSemanaBilletera,
  formatearMonto,
  nombreMesBilletera,
  partesDelMes,
} from '@tumbite/compartido';
import { pedir } from './zonaPanel';
import { type Billetera, BilleteraVentas } from './BilleteraVentas';

/**
 * C-BILLETERA-GANANCIAS (14 dic 2026, Richard por Gerencia): «Mi billetera» del Gerente de Zona en su
 * panel web. Arriba, grande, el total por cobrar (todo lo ganado y no pagado, sin cortes de semana);
 * debajo lo cobrado, cada mes con lo que salió de la venta de saldo y de su equipo, el historial de
 * liquidaciones y el dinero de sus ventas (la billetera de C-BILLETERA-GERENTE, ya no en «Mi caja»).
 */
export function BilleteraGerente({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(TEXTOS_BILLETERA_GERENTE, idioma);
  const [datos, setDatos] = useState<DatosBilleteraGerente | null>(null);
  const [error, setError] = useState('');
  const cargar = useCallback(
    () =>
      pedir<{ billetera: DatosBilleteraGerente | null }>('GET', '/datos/agent/wallet')
        .then((r) => {
          setError('');
          setDatos(r.billetera);
        })
        .catch((x: unknown) => setError(x instanceof ErrorApi ? x.message : t.error)),
    [t.error],
  );
  useEffect(() => {
    void cargar();
  }, [cargar]);
  if (error)
    return (
      <p className="agente-aviso" role="alert">
        {error}
      </p>
    );
  if (!datos) return <p className="agente-ayuda">…</p>;
  return <VistaBilletera datos={datos} idioma={idioma} />;
}

const monto = (s: SumaBilletera[], idioma: Idioma) =>
  s.length
    ? s.map((x) => formatearMonto(x.total, x.moneda, idioma)).join(' · ')
    : formatearMonto(0, 'USD', idioma);

/** El total en bolívares a la tasa BCV del día, en letra pequeña (solo donde hay tasa). */
function Bs({
  sumas,
  datos,
  idioma,
  testid,
}: {
  sumas: SumaBilletera[];
  datos: DatosBilleteraGerente;
  idioma: Idioma;
  testid?: string;
}) {
  const texto = enBolivaresBilletera(sumas, datos.tasa, idioma);
  return texto ? (
    <small className="billetera-gz-bs" data-testid={testid}>
      {texto}
    </small>
  ) : null;
}

export function VistaBilletera({
  datos,
  idioma,
}: {
  datos: DatosBilleteraGerente;
  idioma: Idioma;
}) {
  const t = enIdioma(TEXTOS_BILLETERA_GERENTE, idioma);
  const dinero = (c: number, moneda = 'USD') => formatearMonto(c, moneda, idioma);
  const vacia = datos.historial.length === 0;
  return (
    <section className="billetera-gz" data-testid="billetera-gerente">
      <div className="billetera-gz-hero" data-testid="billetera-por-cobrar">
        <span className="billetera-gz-lab">{t.porCobrar}</span>
        <strong className="billetera-gz-monto">{monto(datos.porCobrar, idioma)}</strong>
        <Bs
          sumas={datos.porCobrar}
          datos={datos}
          idioma={idioma}
          testid="billetera-por-cobrar-bs"
        />
        <small>{t.porCobrarAyuda}</small>
        <div className="billetera-gz-chips">
          <span className="billetera-gz-chip" data-testid="billetera-esta-semana">
            {t.estaSemana} <b>+{monto(datos.enCurso, idioma)}</b>
          </span>
          <span className="billetera-gz-chip" data-testid="billetera-por-pagar">
            {t.porPagar} <b>{monto(datos.porPagar, idioma)}</b>
          </span>
        </div>
      </div>
      <div className="billetera-gz-dos">
        <div className="agente-tarjeta">
          <span>{t.cobrado}</span>
          <strong className="billetera-gz-verde" data-testid="billetera-cobrado">
            {monto(datos.cobrado, idioma)}
          </strong>
          <Bs sumas={datos.cobrado} datos={datos} idioma={idioma} />
        </div>
        <div className="agente-tarjeta">
          <span>{t.ganado}</span>
          <strong className="billetera-gz-azul" data-testid="billetera-ganado">
            {monto(datos.ganado, idioma)}
          </strong>
          <Bs sumas={datos.ganado} datos={datos} idioma={idioma} />
        </div>
      </div>

      {vacia ? (
        <p className="billetera-gz-vacia" data-testid="billetera-vacia">
          {t.sinNada}
        </p>
      ) : (
        <>
          <h3>{t.porMes}</h3>
          <div className="billetera-gz-tarjeta">
            {datos.meses.map((m) => {
              const partes = partesDelMes(m);
              return (
                <div
                  key={`${m.mes}-${m.moneda}`}
                  className="billetera-gz-mes"
                  data-testid={`billetera-mes-${m.mes}-${m.moneda}`}
                >
                  <div className="billetera-gz-fila fuerte">
                    <b>{nombreMesBilletera(m.mes, idioma)}</b>
                    <b className="billetera-gz-verde">{dinero(m.total, m.moneda)}</b>
                  </div>
                  <div className="billetera-gz-barra" aria-hidden="true">
                    <i className="venta" style={{ width: `${partes.venta}%` }} />
                    <i className="equipo" style={{ width: `${partes.equipo}%` }} />
                  </div>
                  <div className="billetera-gz-fila">
                    <span>{t.venta(datos.pctVenta)}</span>
                    <span>{dinero(m.venta, m.moneda)}</span>
                  </div>
                  <div className="billetera-gz-fila">
                    <span>{t.equipo(datos.pctEquipo)}</span>
                    <span>{dinero(m.equipo, m.moneda)}</span>
                  </div>
                </div>
              );
            })}
            <div className="billetera-gz-leyenda">
              <span className="venta">{t.leyendaVenta}</span>
              <span className="equipo">{t.leyendaEquipo}</span>
            </div>
          </div>

          <h3>{t.liquidaciones}</h3>
          <ul
            className="billetera-gz-tarjeta billetera-gz-historial"
            data-testid="billetera-historial"
          >
            {datos.historial.map((f) => (
              <li
                key={f.id ?? `${f.semana}-${f.origen}-${f.moneda}-${f.estado}`}
                data-testid={`billetera-liq-${f.semana}-${f.origen}`}
              >
                <div>
                  {t.semanaDel(fechaSemanaBilletera(f.semana, idioma))}
                  <small>{detalleFila(f, t)}</small>
                </div>
                <b>{dinero(f.total, f.moneda)}</b>
                <span className={`billetera-gz-pill ${f.estado}`}>{t.estados[f.estado]}</span>
              </li>
            ))}
          </ul>
        </>
      )}

      {datos.ventas ? (
        <BilleteraVentas
          datos={datos.ventas as unknown as Billetera}
          idioma={idioma}
          dinero={(c) => dinero(c)}
        />
      ) : null}
    </section>
  );
}

/** El renglón chico de cada liquidación: de dónde sale y, si no está pagada, en qué va. */
function detalleFila(f: FilaBilleteraGerente, t: (typeof TEXTOS_BILLETERA_GERENTE)['es']) {
  const origen = f.origen === 'venta' ? t.deVenta : t.deEquipo;
  if (f.estado === 'en_curso') return `${origen} · ${t.seVaSumando}`;
  if (f.estado === 'calculando') return `${origen} · ${t.calculandoAyuda}`;
  if (f.referencia === 'SUMADA-AL-SALDO') return `${origen} · ${t.sumadaAlSaldo}`;
  return origen;
}
