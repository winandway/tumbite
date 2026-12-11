import { useEffect, useState } from 'react';
import {
  ErrorApi,
  type Idioma,
  almacenNavegador,
  enIdioma,
  formatearMonto,
  useBorrador,
} from '@tumbite/compartido';
import { AvisoBorrador } from './AvisoBorrador';
import { AyudaAqui } from './AyudaAqui';
import { pedir } from './api';
import { conFirmaDueno } from './firmaDueno';

/**
 * C-CUPOS-REGALO-ZONA (6 dic 2026): los cupos de regalo de campaña de la ciudad elegida, dentro de
 * «Saldo de conductores» (es configuración de dinero: no lleva pantalla propia en el menú). Cada cupo
 * con su contador (dados y quedan) y su barra; se cierra solo al llenarse. Cambiar un cupo deja su
 * fila en la auditoría.
 */
export type TipoCupo = 'clientes' | 'motos' | 'autos';

export type Cupo = {
  zonaId: string;
  tipo: TipoCupo;
  monto: number;
  cupo: number;
  vigenciaDias: number;
  encendido: boolean;
  dados: number;
  restante: number;
  lleno: boolean;
};

const TIPOS: TipoCupo[] = ['clientes', 'motos', 'autos'];

const T = {
  es: {
    titulo: 'Cupos de regalo de campaña',
    ayuda:
      'Saldo de regalo para las primeras personas de esta ciudad: clientes con su celular confirmado, motos aprobadas y autos aprobados. Lo paga el aporte del Gerente de Zona. Va aparte del regalo para todas las cuentas: quien ya recibió ese no recibe este. Cada cupo se cierra solo al llenarse.',
    tipo: { clientes: 'Clientes', motos: 'Motos aprobadas', autos: 'Autos aprobados' },
    dados: 'Dados',
    quedan: 'Quedan',
    lleno: 'Lleno: ya no entrega',
    encendido: 'Encendido',
    apagado: 'Apagado',
    monto: 'Regalo por persona (USD)',
    cupo: 'Personas como máximo',
    vigencia: 'Días para usarlo',
    activo: 'Encendido',
    guardar: 'Guardar cupo',
    guardado: 'Cupo guardado.',
    sinCupos: 'Esta ciudad no tiene cupos de campaña. Escribe los números y guarda para crear uno.',
    cargando: 'Cargando…',
    montoMal: 'Escribe el regalo por persona, en dólares.',
    cupoMal: 'Escribe cuántas personas como máximo.',
  },
  en: {
    titulo: 'Campaign gift quotas',
    ayuda:
      'Gift balance for the first people in this city: customers with a confirmed phone, approved motorcycles and approved cars. The Zone Manager’s contribution pays for it. It is separate from the gift for every account: whoever already got that one does not get this one. Each quota closes on its own when it fills up.',
    tipo: { clientes: 'Customers', motos: 'Approved motorcycles', autos: 'Approved cars' },
    dados: 'Given',
    quedan: 'Left',
    lleno: 'Full: no longer gives',
    encendido: 'On',
    apagado: 'Off',
    monto: 'Gift per person (USD)',
    cupo: 'Maximum people',
    vigencia: 'Days to use it',
    activo: 'On',
    guardar: 'Save quota',
    guardado: 'Quota saved.',
    sinCupos: 'This city has no campaign quotas. Enter the numbers and save to create one.',
    cargando: 'Loading…',
    montoMal: 'Enter the gift per person, in dollars.',
    cupoMal: 'Enter the maximum number of people.',
  },
};

export function CuposCampana({ zonaId, idioma }: { zonaId: string; idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const [cupos, setCupos] = useState<Cupo[] | null>(null);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [vuelta, setVuelta] = useState(0);
  useEffect(() => {
    let vivo = true;
    pedir<{ cupos: Cupo[] }>('GET', `/datos/admin/campana-cupos?zona=${encodeURIComponent(zonaId)}`)
      .then((d) => {
        if (vivo) setCupos(d.cupos);
      })
      .catch((x: unknown) => {
        if (vivo) setError(x instanceof ErrorApi ? x.message : String(x));
      });
    return () => {
      vivo = false;
    };
  }, [zonaId, vuelta]);
  return (
    <div className="flex-tarjeta" data-testid="saldo-cupos-campana">
      <h3>
        {t.titulo}
        <AyudaAqui guia="driver-balance-top-up" idioma={idioma} />
      </h3>
      <p className="pista">{t.ayuda}</p>
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
      {ok ? (
        <p className="texto-exito" role="status">
          {ok}
        </p>
      ) : null}
      {!cupos ? (
        error ? null : (
          <p className="pista">{t.cargando}</p>
        )
      ) : (
        <>
          {cupos.length === 0 ? <p className="pista">{t.sinCupos}</p> : null}
          {TIPOS.map((tipo) => (
            <UnCupo
              key={`${zonaId}-${tipo}-${vuelta}`}
              zonaId={zonaId}
              tipo={tipo}
              cupo={cupos.find((c) => c.tipo === tipo) ?? null}
              t={t}
              idioma={idioma}
              alGuardar={() => {
                setOk(t.guardado);
                setVuelta((n) => n + 1);
              }}
              setError={setError}
            />
          ))}
        </>
      )}
    </div>
  );
}

function UnCupo({
  zonaId,
  tipo,
  cupo,
  t,
  idioma,
  alGuardar,
  setError,
}: {
  zonaId: string;
  tipo: TipoCupo;
  cupo: Cupo | null;
  t: (typeof T)['es'];
  idioma: Idioma;
  alGuardar: () => void;
  setError: (s: string) => void;
}) {
  const b = useBorrador({
    formulario: `cupo-campana-${zonaId}-${tipo}`,
    cuenta: 'superadmin',
    inicial: {
      monto: cupo ? String(cupo.monto / 100) : '',
      cupo: cupo ? String(cupo.cupo) : '',
      vigenciaDias: cupo ? String(cupo.vigenciaDias) : '30',
      encendido: cupo?.encendido ?? false,
    },
    almacen: almacenNavegador,
  });
  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    const monto = Math.round(Number(b.valores.monto.replace(',', '.')) * 100);
    const personas = Math.round(Number(b.valores.cupo));
    if (!(monto > 0)) return setError(t.montoMal);
    if (!(personas > 0)) return setError(t.cupoMal);
    try {
      await conFirmaDueno(
        (motivo) =>
          pedir('PUT', `/datos/admin/campana-cupos/${encodeURIComponent(zonaId)}/${tipo}`, {
            motivo,
            monto,
            cupo: personas,
            vigenciaDias: Math.max(1, Math.round(Number(b.valores.vigenciaDias) || 30)),
            encendido: b.valores.encendido,
          }),
        idioma,
      );
      await b.limpiar();
      alGuardar();
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    }
  }
  const pct = cupo ? `${Math.min(100, (cupo.dados / Math.max(1, cupo.cupo)) * 100)}%` : '0%';
  // eslint-disable-next-line security/detect-object-injection -- llave fija de una lista del propio código
  const nombre = t.tipo[tipo];
  return (
    <section className="cupo-campana" data-testid={`cupo-${tipo}`} aria-label={nombre}>
      <h4>
        {nombre}{' '}
        {cupo ? (
          <span
            className={`regalo-estado ${cupo.encendido && !cupo.lleno ? 'regalo-encendido' : ''}`}
          >
            {cupo.lleno ? t.lleno : cupo.encendido ? t.encendido : t.apagado}
          </span>
        ) : null}
      </h4>
      {cupo ? (
        <>
          <div
            className="regalo-barra"
            role="img"
            aria-label={`${t.dados} ${cupo.dados} / ${cupo.cupo}`}
          >
            <i className="regalo-gastado" style={{ width: pct }} />
          </div>
          <p data-testid={`cupo-${tipo}-contador`}>
            {t.dados}: <strong>{cupo.dados}</strong> · {t.quedan}: <strong>{cupo.restante}</strong>{' '}
            · {formatearMonto(cupo.monto, 'USD', idioma)}
          </p>
        </>
      ) : null}
      <AvisoBorrador
        visible={b.recuperado}
        idioma={idioma}
        empezar={() => void b.empezarDeNuevo()}
      />
      <form className="formulario" noValidate onSubmit={(e) => void guardar(e)}>
        <label className="campo">
          {t.monto}
          <input
            type="number"
            inputMode="decimal"
            min="0"
            step="0.01"
            value={b.valores.monto}
            onChange={(e) => b.cambiar('monto', e.target.value)}
          />
        </label>
        <label className="campo">
          {t.cupo}
          <input
            type="number"
            inputMode="numeric"
            min="1"
            step="1"
            value={b.valores.cupo}
            onChange={(e) => b.cambiar('cupo', e.target.value)}
          />
        </label>
        <label className="campo">
          {t.vigencia}
          <input
            type="number"
            inputMode="numeric"
            min="1"
            step="1"
            value={b.valores.vigenciaDias}
            onChange={(e) => b.cambiar('vigenciaDias', e.target.value)}
          />
        </label>
        <label className="casilla-fila">
          <input
            type="checkbox"
            checked={b.valores.encendido}
            onChange={(e) => b.cambiar('encendido', e.target.checked)}
          />
          {t.activo}
        </label>
        <button type="submit" className="boton">
          {t.guardar}
        </button>
      </form>
    </section>
  );
}
