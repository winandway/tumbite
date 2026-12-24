import { useState } from 'react';
import {
  ErrorApi,
  type Idioma,
  almacenNavegador,
  enIdioma,
  useBorrador,
} from '@tumbite/compartido';
import { pedir } from './api';
import type { Bienvenida } from './BienvenidaAgente';
import { TEXTOS_CARGAR_SALDO } from './CargarSaldoGerente';
import { useHora } from './horario';
import { ListaCasos, TarjetaCaso, useFiltroCiudad } from './armazon/Piezas';

/**
 * Paquete E (30 nov 2026): lo nuevo de Dinero → Agentes para el equipo.
 * - C-AGENTE-ALERTAS: la bandeja (venta rara, el mismo conductor muchas veces, fondo bajo, PIN
 *   bloqueado), cada una con «Revisada».
 * - C-AGENTE-DOBLE-FIRMA: los fondos grandes esperando la segunda firma (de otra persona).
 * - C-AGENTE-ROL: nombrar «Agente Divoox» a cualquier cuenta, en una ciudad.
 * - C-AGENTE-CAJA y C-AGENTE-LIQUIDACION: la caja del agente y sus liquidaciones, con «Marcar
 *   pagada» y su referencia.
 */
export const T_EXTRA = {
  es: {
    bandeja: 'Para revisar',
    bandejaVacia: 'Nada para revisar en la venta de saldo.',
    tiposAlerta: {
      venta_rara: 'Venta fuera de lo normal',
      mismo_conductor: 'El mismo conductor muchas veces',
      fondo_bajo: 'Fondo bajo',
      pin_bloqueado: 'Panel bloqueado por PIN',
    } as Record<string, string>,
    revisada: 'Revisada',
    porFirmar: 'Fondos que esperan la segunda firma',
    porFirmarAyuda:
      'Un fondo grande lo anota una persona y lo firma OTRA. Revisa el comprobante en el banco antes de firmar.',
    firmar: (quien: string) => `Firmar el fondo de ${quien}`,
    rechazar: (quien: string) => `Rechazar el fondo de ${quien}`,
    comprobante: 'Comprobante',
    esperaFirma: 'Quedó esperando la segunda firma de otra persona del equipo.',
    nombrar: 'Nombrar al Gerente de Zona para vender saldo',
    nombrarAyuda:
      'Busca la cuenta del Gerente de Zona de esa zona por su correo o su teléfono completo. Entra a vender saldo con su celular, un código por WhatsApp y su PIN.',
    buscarCuenta: 'Correo o teléfono de la cuenta',
    buscar: 'Buscar',
    sinCuentas: 'No hay ninguna cuenta con ese dato.',
    yaEsAgente: 'Ya vende saldo',
    elegir: 'Elegir',
    ciudad: 'Ciudad donde atiende',
    direccion: 'Dirección del local',
    horario: 'Horario',
    lat: 'Latitud (para «Equipo Divoox de tu ciudad»)',
    lng: 'Longitud',
    nombrarBoton: 'Nombrar',
    nombrado: (n: string) => `${n} ya vende saldo como Gerente de Zona. Entra con su celular.`,
    caja: 'Caja del Gerente de Zona',
    hoy: 'Hoy',
    semana: 'Esta semana',
    mes: 'Este mes',
    vendido: 'vendido',
    efectivo: 'Efectivo',
    pagoMovil: 'Pago móvil',
    comision: 'Comisión de la semana',
    porLiquidar: 'Por liquidar',
    liquidaciones: 'Liquidaciones semanales',
    sinLiquidaciones: 'Todavía no hay liquidaciones.',
    semanaDel: (d: string) => `Semana del ${d}`,
    pendiente: 'Por pagar',
    pagada: 'Pagada',
    referencia: 'Referencia del pago',
    marcarPagada: 'Marcar pagada',
    cierres: 'Cierres del día',
    sinCierres: 'Todavía no cerró ningún día.',
    comisionCiudad: 'Comisión del Gerente de Zona (% del saldo vendido)',
    comisionCiudadAyuda: 'De fábrica, el 10 % de todo el saldo que vende. Vacío = 10 %.',
    ventaMinima: 'Venta mínima de saldo del Gerente (dólares)',
    ventaMinimaAyuda:
      'Lo menos que el Gerente vende de una vez. Vacío = 2 dólares. No es el mínimo del cobro en efectivo.',
    comisionAgente: 'Comisión de este Gerente de Zona (%)',
    comisionAgenteVacio: 'Vacío = la de su ciudad',
    dobleFirma: 'Doble firma desde (dólares)',
    dobleFirmaAyuda: 'Un fondo desde este monto necesita la firma de otra persona. Vacío = 500.',
    // C-SALDO-PREPAGO-GERENTE
    comisionSaldo: 'Comisión del saldo que vende',
    comisionSaldoAyuda:
      'Aquí el saldo para vender es prepago: cada venta lo baja. Elige cómo cobra el Gerente su comisión.',
    modosComision: {
      sumar_saldo: 'Se suma a su saldo para vender cada lunes',
      pago_aparte: 'Se la pagamos aparte',
      descuento_carga: 'Descuento al cargarle saldo (paga 90, recibe 100)',
    },
    topeVentaDia: 'Tope de ventas del día',
  },
  en: {
    bandeja: 'To review',
    bandejaVacia: 'Nothing to review in balance sales.',
    tiposAlerta: {
      venta_rara: 'Unusual sale',
      mismo_conductor: 'Same driver many times',
      fondo_bajo: 'Low float',
      pin_bloqueado: 'Panel locked by PIN',
    } as Record<string, string>,
    revisada: 'Reviewed',
    porFirmar: 'Floats waiting for a second signature',
    porFirmarAyuda:
      'A large float is entered by one person and signed by ANOTHER. Check the receipt at the bank before signing.',
    firmar: (quien: string) => `Sign ${quien}’s funding`,
    rechazar: (quien: string) => `Reject ${quien}’s funding`,
    comprobante: 'Receipt',
    esperaFirma: 'It is waiting for a second signature from another team member.',
    nombrar: 'Name the Zone Manager to sell balance',
    nombrarAyuda:
      'Find the account of that zone’s Zone Manager by email or full phone number. They sign in to sell balance with their phone, a WhatsApp code and their PIN.',
    buscarCuenta: 'Account email or phone',
    buscar: 'Search',
    sinCuentas: 'No account matches that.',
    yaEsAgente: 'Already sells balance',
    elegir: 'Choose',
    ciudad: 'City where they serve',
    direccion: 'Store address',
    horario: 'Hours',
    lat: 'Latitude (for “Divoox team in your city”)',
    lng: 'Longitude',
    nombrarBoton: 'Name',
    nombrado: (n: string) =>
      `${n} now sells balance as Zone Manager. They sign in with their phone.`,
    caja: 'Zone Manager register',
    hoy: 'Today',
    semana: 'This week',
    mes: 'This month',
    vendido: 'sold',
    efectivo: 'Cash',
    pagoMovil: 'Mobile payment',
    comision: 'Commission this week',
    porLiquidar: 'To settle',
    liquidaciones: 'Weekly settlements',
    sinLiquidaciones: 'No settlements yet.',
    semanaDel: (d: string) => `Week of ${d}`,
    pendiente: 'Pending',
    pagada: 'Paid',
    referencia: 'Payment reference',
    marcarPagada: 'Mark as paid',
    cierres: 'Day closings',
    sinCierres: 'No day closed yet.',
    comisionCiudad: 'Zone Manager commission (% of balance sold)',
    comisionCiudadAyuda: 'By default, 10% of all the balance they sell. Empty = 10%.',
    ventaMinima: "Manager's minimum balance sale (dollars)",
    ventaMinimaAyuda:
      'The least the Manager sells at once. Empty = 2 dollars. Not the cash-out minimum.',
    comisionAgente: 'This Zone Manager’s commission (%)',
    comisionAgenteVacio: 'Empty = their city’s',
    dobleFirma: 'Second signature from (dollars)',
    dobleFirmaAyuda: 'A float from this amount needs a second person’s signature. Empty = 500.',
    comisionSaldo: 'Commission on the balance they sell',
    comisionSaldoAyuda:
      'Here the balance to sell is prepaid: each sale takes it down. Pick how the Zone Manager gets their commission.',
    modosComision: {
      sumar_saldo: 'Added to their balance to sell every Monday',
      pago_aparte: 'We pay it separately',
      descuento_carga: 'Discount when loading balance (pays 90, gets 100)',
    },
    topeVentaDia: 'Daily sales limit',
  },
};
type TX = (typeof T_EXTRA)['es'];
export const textosExtra = (idioma: Idioma): TX => enIdioma(T_EXTRA, idioma);

const mensaje = (x: unknown) => (x instanceof ErrorApi ? x.message : String(x));
/** C-HORARIO-EMPLEADO: el día por la pieza única de fechas del superadmin (mediodía UTC: el mismo día en América). */
function useDiaCorto(idioma: Idioma) {
  const hora = useHora(idioma);
  return (dia: string) => hora.fecha(`${dia} 12:00:00`, 'UTC', 'fecha');
}

export type AlertaAgente = {
  id: string;
  agenteId: string;
  agente: string;
  tipo: string;
  dia: string;
  detalle: string;
  creadoEn: string;
};
export type FondoPorFirmar = {
  id: string;
  agenteId: string;
  agente: string;
  monto: number;
  comprobante: string;
  motivo: string;
  ciudad?: string | null;
  /** C-FONDO-PROPIO-GERENTE: lo pone el Gerente de su cuenta; no hay captura que revisar. */
  propio?: boolean;
};

/** La bandeja del equipo: alertas y fondos por firmar. */
export function BandejaAgentes({
  idioma,
  alertas,
  porFirmar,
  dinero,
  alCambiar,
}: {
  idioma: Idioma;
  alertas: AlertaAgente[];
  porFirmar: FondoPorFirmar[];
  dinero: (c: number) => string;
  alCambiar: () => void;
}) {
  const t = textosExtra(idioma);
  const diaCorto = useDiaCorto(idioma);
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState('');
  const { visibles: porFirmarVisibles, selector: filtroCiudad } = useFiltroCiudad(
    porFirmar,
    idioma,
  );
  async function hacer(id: string, metodo: () => Promise<unknown>) {
    setError('');
    setOcupado(id);
    try {
      await metodo();
      alCambiar();
    } catch (x) {
      setError(mensaje(x));
    } finally {
      setOcupado('');
    }
  }
  return (
    <div className="flex-tarjeta" data-testid="agentes-bandeja">
      <h3>{t.bandeja}</h3>
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
      {alertas.length === 0 && porFirmar.length === 0 ? (
        <p className="pista">{t.bandejaVacia}</p>
      ) : null}
      {porFirmar.length ? (
        <>
          <h4>{t.porFirmar}</h4>
          <p className="pista">{t.porFirmarAyuda}</p>
          {filtroCiudad}
          <ListaCasos testId="agentes-por-firmar">
            {porFirmarVisibles.map((f) => (
              <TarjetaCaso
                key={f.id}
                testId={`agente-fondo-${f.id}`}
                quien={f.agente}
                ciudad={f.ciudad}
                monto={dinero(f.monto)}
                montoTono="exito"
                acciones={
                  <>
                    <button
                      type="button"
                      className="boton exito"
                      disabled={Boolean(ocupado)}
                      onClick={() =>
                        void hacer(f.id, () =>
                          pedir('POST', `/datos/admin/agentes/fondos/${f.id}/firmar`, {
                            aprobar: true,
                          }),
                        )
                      }
                    >
                      {t.firmar(f.agente)}
                    </button>
                    <button
                      type="button"
                      className="boton secundario"
                      disabled={Boolean(ocupado)}
                      onClick={() =>
                        void hacer(f.id, () =>
                          pedir('POST', `/datos/admin/agentes/fondos/${f.id}/firmar`, {
                            aprobar: false,
                          }),
                        )
                      }
                    >
                      {t.rechazar(f.agente)}
                    </button>
                  </>
                }
              >
                <p>
                  {f.propio
                    ? enIdioma(TEXTOS_CARGAR_SALDO, idioma).fondoPropio
                    : `${t.comprobante} ${f.comprobante}`}
                  {f.motivo ? ` · ${f.motivo}` : ''}
                </p>
              </TarjetaCaso>
            ))}
          </ListaCasos>
        </>
      ) : null}
      {alertas.length ? (
        <ul className="lista-simple" data-testid="agentes-alertas">
          {alertas.map((a) => (
            <li key={a.id}>
              <strong>{t.tiposAlerta[a.tipo] ?? a.tipo}</strong> · {a.agente} · {diaCorto(a.dia)}
              <br />
              <span className="pista">{a.detalle}</span>
              <span className="fila-botones">
                <button
                  type="button"
                  className="boton secundario"
                  disabled={Boolean(ocupado)}
                  onClick={() =>
                    void hacer(a.id, () =>
                      pedir('POST', `/datos/admin/agentes/alertas/${a.id}/vista`, {}),
                    )
                  }
                >
                  {t.revisada}
                </button>
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

type Cuenta = {
  id: string;
  nombre: string;
  correo: string;
  rol: string;
  telefonoFinal: string;
  yaEsAgente: boolean;
};

/** C-AGENTE-ROL: nombrar Agente Divoox a una cuenta que ya existe, en una ciudad. */
export function NombrarAgente({
  idioma,
  ciudades,
  alNombrar,
}: {
  idioma: Idioma;
  ciudades: { zonaId: string; nombre: string }[];
  alNombrar: (mensaje: string, bienvenida?: Bienvenida) => void;
}) {
  const t = textosExtra(idioma);
  // C-BORRADOR-TODOS: lo escrito no se pierde al recargar.
  const b = useBorrador({
    formulario: 'agente-nombrar',
    cuenta: 'superadmin',
    inicial: {
      q: '',
      zonaId: ciudades[0]?.zonaId ?? '',
      direccion: '',
      horario: '',
      lat: '',
      lng: '',
    },
    almacen: almacenNavegador,
  });
  const { q, zonaId, direccion, horario, lat, lng } = b.valores;
  const setQ = (v: string) => b.cambiar('q', v);
  const setZonaId = (v: string) => b.cambiar('zonaId', v);
  const setDireccion = (v: string) => b.cambiar('direccion', v);
  const setHorario = (v: string) => b.cambiar('horario', v);
  const setLat = (v: string) => b.cambiar('lat', v);
  const setLng = (v: string) => b.cambiar('lng', v);
  const [cuentas, setCuentas] = useState<Cuenta[] | null>(null);
  const [elegida, setElegida] = useState<Cuenta | null>(null);
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  async function buscar(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setElegida(null);
    try {
      const r = await pedir<{ cuentas: Cuenta[] }>(
        'GET',
        `/datos/admin/agentes/cuentas?q=${encodeURIComponent(q.trim())}`,
      );
      setCuentas(r.cuentas);
    } catch (x) {
      setError(mensaje(x));
    }
  }
  async function nombrar() {
    if (!elegida) return;
    setError('');
    setOcupado(true);
    try {
      const r = await pedir<{ bienvenida?: Bienvenida }>(
        'POST',
        '/datos/admin/agentes/desde-cuenta',
        {
          usuarioId: elegida.id,
          zonaId,
          direccion,
          horario,
          lat: lat.trim() ? Number(lat) : null,
          lng: lng.trim() ? Number(lng) : null,
        },
      );
      alNombrar(t.nombrado(elegida.nombre), r.bienvenida);
      setElegida(null);
      setCuentas(null);
      await b.limpiar();
    } catch (x) {
      setError(mensaje(x));
    } finally {
      setOcupado(false);
    }
  }
  return (
    <div className="flex-tarjeta" data-testid="agente-nombrar">
      <h3>{t.nombrar}</h3>
      <p className="pista">{t.nombrarAyuda}</p>
      <form className="formulario" noValidate onSubmit={buscar}>
        <label className="campo">
          {t.buscarCuenta}
          <input value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" />
        </label>
        <div className="fila-botones">
          <button type="submit" className="boton secundario" disabled={q.trim().length < 4}>
            {t.buscar}
          </button>
        </div>
      </form>
      {cuentas && cuentas.length === 0 ? <p className="pista">{t.sinCuentas}</p> : null}
      {cuentas && cuentas.length && !elegida ? (
        <ul className="lista-simple" data-testid="agente-nombrar-cuentas">
          {cuentas.map((c) => (
            <li key={c.id}>
              <strong>{c.nombre}</strong> · {c.correo}
              {c.telefonoFinal ? ` · ••${c.telefonoFinal}` : ''}
              <span className="fila-botones">
                {/* C-GERENTE-CON-PANEL: al nombrarlo Gerente ya nace su panel; aquí se completa
                    dónde atiende y se le vuelve a mandar la bienvenida. */}
                {c.yaEsAgente ? <span className="pista">{t.yaEsAgente}</span> : null}
                <button type="button" className="boton secundario" onClick={() => setElegida(c)}>
                  {t.elegir}
                </button>
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      {elegida ? (
        <div className="formulario">
          <p>
            <strong>{elegida.nombre}</strong> · {elegida.correo}
          </p>
          <label className="campo">
            {t.ciudad}
            <select value={zonaId} onChange={(e) => setZonaId(e.target.value)}>
              {ciudades.map((c) => (
                <option key={c.zonaId} value={c.zonaId}>
                  {c.nombre}
                </option>
              ))}
            </select>
          </label>
          <label className="campo">
            {t.direccion}
            <input value={direccion} onChange={(e) => setDireccion(e.target.value)} />
          </label>
          <label className="campo">
            {t.horario}
            <input value={horario} onChange={(e) => setHorario(e.target.value)} />
          </label>
          <label className="campo">
            {t.lat}
            <input inputMode="decimal" value={lat} onChange={(e) => setLat(e.target.value)} />
          </label>
          <label className="campo">
            {t.lng}
            <input inputMode="decimal" value={lng} onChange={(e) => setLng(e.target.value)} />
          </label>
          <div className="fila-botones">
            <button
              type="button"
              className="boton"
              disabled={ocupado || !zonaId}
              onClick={() => void nombrar()}
            >
              {t.nombrarBoton}
            </button>
          </div>
        </div>
      ) : null}
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

type Sumas = { vendido: number; efectivo: number; pagoMovil: number };
export type CajaEquipo = {
  caja: {
    hoy: Sumas;
    semana: Sumas;
    mes: Sumas;
    comision: { definida: boolean; bp: number | null; semana: number };
    porLiquidar: number;
  } | null;
  liquidaciones: {
    id: string;
    semana: string;
    aLiquidar: number;
    estado: 'pendiente' | 'pagada';
    referencia: string | null;
  }[];
  cierres: { dia: string; vendido: number; efectivo: number; pagoMovil: number }[];
};

/** C-AGENTE-CAJA y C-AGENTE-LIQUIDACION: la caja del agente en su ficha, con «Marcar pagada». */
export function CajaDeAgente({
  idioma,
  agenteId,
  datos,
  dinero,
  alCambiar,
}: {
  idioma: Idioma;
  agenteId: string;
  datos: CajaEquipo;
  dinero: (c: number) => string;
  alCambiar: () => void;
}) {
  const t = textosExtra(idioma);
  const diaCorto = useDiaCorto(idioma);
  const [pagando, setPagando] = useState<string | null>(null);
  const [referencia, setReferencia] = useState('');
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  async function pagar(lid: string) {
    setError('');
    setOcupado(true);
    try {
      await pedir('POST', `/datos/admin/agentes/${agenteId}/liquidaciones/${lid}/pagar`, {
        referencia,
      });
      setPagando(null);
      alCambiar();
    } catch (x) {
      setError(mensaje(x));
    } finally {
      setOcupado(false);
    }
  }
  const c = datos.caja;
  // C-FICHA-GERENTE-LIMPIA (8 dic 2026, Richard: «horrible de feo»): el número grande es UNO solo (lo
  // vendido); el efectivo y el pago móvil van debajo, en letra pequeña gris. Nunca una frase larga
  // dentro del número grande.
  const detalle = (s: Sumas) =>
    `${t.efectivo} ${dinero(s.efectivo)} · ${t.pagoMovil} ${dinero(s.pagoMovil)}`;
  const linea = (s: Sumas) => `${dinero(s.vendido)} ${t.vendido} · ${detalle(s)}`;
  const tarjetas: [string, string, string | null][] = c
    ? [
        [t.hoy, dinero(c.hoy.vendido), detalle(c.hoy)],
        [t.semana, dinero(c.semana.vendido), detalle(c.semana)],
        [t.mes, dinero(c.mes.vendido), detalle(c.mes)],
        [t.comision, dinero(c.comision.semana), null],
        [t.porLiquidar, dinero(c.porLiquidar), null],
      ]
    : [];
  return (
    <div className="flex-tarjeta" data-testid="agente-caja-equipo">
      <h3>{t.caja}</h3>
      {c ? (
        <div className="flex-kpis">
          {tarjetas.map(([etiqueta, valor, debajo]) => (
            <div key={etiqueta} className="flex-kpi">
              <span>{etiqueta}</span>
              <strong>{valor}</strong>
              {debajo ? <small className="flex-kpi-detalle">{debajo}</small> : null}
            </div>
          ))}
        </div>
      ) : null}
      <h4>{t.liquidaciones}</h4>
      {datos.liquidaciones.length === 0 ? (
        <p className="pista">{t.sinLiquidaciones}</p>
      ) : (
        <ul className="lista-simple" data-testid="agente-liquidaciones-equipo">
          {datos.liquidaciones.map((l) => (
            <li key={l.id}>
              <strong>{t.semanaDel(diaCorto(l.semana))}</strong> · {dinero(l.aLiquidar)} ·{' '}
              {l.estado === 'pagada' ? `${t.pagada} · ${l.referencia ?? ''}` : t.pendiente}
              {l.estado === 'pendiente' ? (
                pagando === l.id ? (
                  <span className="fila-botones">
                    <input
                      aria-label={t.referencia}
                      placeholder={t.referencia}
                      value={referencia}
                      onChange={(e) => setReferencia(e.target.value)}
                    />
                    <button
                      type="button"
                      className="boton exito"
                      disabled={ocupado || referencia.trim().length < 3}
                      onClick={() => void pagar(l.id)}
                    >
                      {t.marcarPagada}
                    </button>
                  </span>
                ) : (
                  <span className="fila-botones">
                    <button
                      type="button"
                      className="boton secundario"
                      onClick={() => {
                        setReferencia('');
                        setPagando(l.id);
                      }}
                    >
                      {t.marcarPagada}
                    </button>
                  </span>
                )
              ) : null}
            </li>
          ))}
        </ul>
      )}
      <h4>{t.cierres}</h4>
      {datos.cierres.length === 0 ? (
        <p className="pista">{t.sinCierres}</p>
      ) : (
        <ul className="lista-simple">
          {datos.cierres.map((x) => (
            <li key={x.dia}>
              <strong>{diaCorto(x.dia)}</strong> · {linea(x)}
            </li>
          ))}
        </ul>
      )}
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
