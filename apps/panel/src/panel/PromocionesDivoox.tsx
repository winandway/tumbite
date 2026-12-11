/* eslint-disable security/detect-object-injection -- las llaves son tipos de cuenta de una unión cerrada (clientes, conductores, comercios) y campos fijos del formulario */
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
import { ConductorFundador } from './ConductorFundador';
import { pedir } from './api';

/**
 * C-PROMOCIONES-PANEL (8 dic 2026, orden de Richard: «quiero manejar las promociones yo mismo») — todos
 * los países, Venezuela primero. Arriba de Dinero → Regalos, todo lo que regala Divoox:
 * 1. El regalo de bienvenida de clientes, conductores y comercios: hasta cuándo se da (fecha de corte),
 *    «Apagar ahora», el plazo de lo prometido, y el monto y el interruptor de cada ciudad.
 * 2. La promo por carreras, completa.
 * 3. «Clientes de conductores»: el enlace de referencia de los dueños de motos y carros.
 * Cada número se ve con lo regalado y lo que queda. Todo cambio queda en la auditoría con quien lo hizo.
 * Las horas se escriben y se leen en hora de Venezuela (UTC−4, sin horario de verano).
 */
const T = {
  es: {
    titulo: 'Promociones',
    ayuda:
      'Aquí decides qué regala Divoox, cuánto y hasta cuándo, por ciudad o por país, sin tocar código. Lo que ya se prometió a las cuentas creadas antes de un corte se respeta.',
    cargando: 'Cargando las promociones…',
    bienvenidaTitulo: 'Regalo de bienvenida',
    tipos: { clientes: 'Clientes', conductores: 'Conductores', comercios: 'Comercios' },
    sigue: 'Se está dando',
    sigueHasta: (f: string) => `Se da a las cuentas nuevas creadas hasta el ${f}`,
    sinCorte: 'Sin fecha de corte: se da a todas las cuentas nuevas',
    termino: (f: string) => `Terminó el ${f}: las cuentas nuevas ya no lo reciben`,
    corte: 'Fecha de corte (hora de Venezuela)',
    guardarCorte: 'Guardar fecha',
    apagarAhora: 'Apagar ahora',
    confirmarApagar: (t: string) =>
      `¿Apagar ahora el regalo de bienvenida de ${t}? Las cuentas nuevas desde este momento ya no lo reciben.`,
    quitarCorte: 'Seguir dándolo sin fecha',
    gracia: 'Plazo para lo prometido a las cuentas de antes del corte (hora de Venezuela)',
    graciaAyuda:
      'Las cuentas creadas antes del corte que todavía esperan su regalo (por ejemplo, sin el celular confirmado) lo reciben hasta esta fecha. Vacío: sin límite.',
    guardarGracia: 'Guardar plazo',
    ciudad: 'Ciudad',
    monto: 'Regalo',
    estado: 'Estado',
    presupuesto: 'Presupuesto',
    regalado: 'Regalado',
    queda: 'Queda',
    personas: 'Lo recibieron',
    encendido: 'Encendido',
    apagado: 'Apagado',
    encender: 'Encender',
    apagar: 'Apagar',
    cambiarMonto: 'Cambiar',
    nuevoMonto: (c: string) => `Regalo nuevo en ${c} (dólares)`,
    sinCiudades: 'Ninguna ciudad tiene este regalo configurado.',
    promoTitulo: 'Promo por carreras',
    promoAyuda:
      'El cliente que hace las carreras pagadas dentro de las fechas recibe el regalo una sola vez. Las carreras pagadas con regalo o con Saldo Divoox no cuentan.',
    activa: 'Encendida',
    desde: 'Desde (hora de Venezuela)',
    hasta: 'Hasta (hora de Venezuela)',
    carreras: 'Carreras pagadas',
    premio: 'Premio (dólares)',
    tope: 'Tope de personas',
    pais: 'País',
    vigencia: 'Días que dura el saldo ganado',
    guardarPromo: 'Guardar la promo',
    entregados: 'Premios entregados',
    enCamino: 'Van sumando carreras',
    sinPromo: 'No hay promoción por carreras. Llena los datos y guárdala para crearla.',
    clientesTitulo: 'Clientes de conductores',
    clientesAyuda:
      'El dueño de moto o carro comparte su enlace. El cliente que entra con él queda unido a ese conductor y el conductor gana una parte de la comisión de Divoox en cada viaje pagado de ese cliente, como saldo prepago que no se retira. Un solo nivel: nadie gana por los clientes de sus clientes.',
    ambito: 'País o ciudad',
    porcentaje: '% de la comisión',
    meses: 'Meses por cliente',
    topeMes: 'Tope por conductor al mes (dólares; vacío = sin tope)',
    sinTope: 'Sin tope',
    minimo: 'Se acredita cada (dólares)',
    presupuestoD: 'Presupuesto (dólares)',
    conductores: 'Conductores que ganaron',
    unidos: (n: number, r: number) =>
      `${n} clientes unidos a un conductor · ${r} sin premio por antifraude`,
    porDefecto: 'Sin guardar (valores de fábrica, apagado)',
    guardarPrograma: 'Guardar',
    agregarCiudad: 'Programa propio para una ciudad',
    elegir: 'Elige',
    guardado: 'Guardado.',
    cuposTitulo: 'Cupos por ciudad (los paga el Gerente de Zona)',
    cuposAyuda:
      'Los primeros clientes, motos y autos de la ciudad reciben su regalo una sola vez. No depende del regalo general ni de su fecha de corte. Cuando se llena el cupo, se cierra solo: la persona siguiente no recibe nada. Se encienden el día que la ciudad abre con su Gerente.',
    tiposCupo: { clientes: 'Clientes', motos: 'Motos', autos: 'Autos y camionetas' },
    tipo: 'Para',
    cupo: 'Cupo',
    contador: 'Lo recibieron',
    lleno: 'Lleno: se cerró solo',
    cambiarCupo: (c: string, t: string) => `Cupo nuevo de ${t} en ${c} (personas)`,
    sinCupos: 'Ninguna ciudad tiene cupos.',
  },
  en: {
    titulo: 'Promotions',
    ayuda:
      'Decide here what Divoox gives, how much and until when, by city or country, without touching code. What was already promised to accounts created before a cutoff is honored.',
    cargando: 'Loading promotions…',
    bienvenidaTitulo: 'Welcome gift',
    tipos: { clientes: 'Customers', conductores: 'Drivers', comercios: 'Businesses' },
    sigue: 'Being given',
    sigueHasta: (f: string) => `Given to new accounts created until ${f}`,
    sinCorte: 'No cutoff date: every new account gets it',
    termino: (f: string) => `Ended on ${f}: new accounts no longer get it`,
    corte: 'Cutoff date (Venezuela time)',
    guardarCorte: 'Save date',
    apagarAhora: 'Turn off now',
    confirmarApagar: (t: string) =>
      `Turn off the ${t} welcome gift now? New accounts from this moment on won’t get it.`,
    quitarCorte: 'Keep giving it with no date',
    gracia: 'Deadline for what was promised to accounts created before the cutoff (Venezuela time)',
    graciaAyuda:
      'Accounts created before the cutoff that are still waiting for their gift (for example, phone not confirmed yet) get it until this date. Empty: no limit.',
    guardarGracia: 'Save deadline',
    ciudad: 'City',
    monto: 'Gift',
    estado: 'Status',
    presupuesto: 'Budget',
    regalado: 'Given',
    queda: 'Left',
    personas: 'Received it',
    encendido: 'On',
    apagado: 'Off',
    encender: 'Turn on',
    apagar: 'Turn off',
    cambiarMonto: 'Change',
    nuevoMonto: (c: string) => `New gift in ${c} (dollars)`,
    sinCiudades: 'No city has this gift set up.',
    promoTitulo: 'Ride promo',
    promoAyuda:
      'A customer who takes the paid rides within the dates gets the gift once. Rides paid with a gift or Divoox Balance don’t count.',
    activa: 'On',
    desde: 'From (Venezuela time)',
    hasta: 'Until (Venezuela time)',
    carreras: 'Paid rides',
    premio: 'Reward (dollars)',
    tope: 'Limit of people',
    pais: 'Country',
    vigencia: 'Days the earned balance lasts',
    guardarPromo: 'Save promo',
    entregados: 'Rewards given',
    enCamino: 'Collecting rides',
    sinPromo: 'There’s no ride promo. Fill in the details and save to create it.',
    clientesTitulo: 'Drivers’ customers',
    clientesAyuda:
      'Motorcycle and car owners share their link. A customer who signs up with it is tied to that driver, and the driver earns a share of Divoox’s commission on each paid trip of that customer, as prepaid balance that can’t be withdrawn. One level only: nobody earns from their customers’ customers.',
    ambito: 'Country or city',
    porcentaje: '% of commission',
    meses: 'Months per customer',
    topeMes: 'Monthly cap per driver (dollars; empty = no cap)',
    sinTope: 'No cap',
    minimo: 'Credited every (dollars)',
    presupuestoD: 'Budget (dollars)',
    conductores: 'Drivers who earned',
    unidos: (n: number, r: number) =>
      `${n} customers tied to a driver · ${r} without reward by fraud checks`,
    porDefecto: 'Not saved (factory values, off)',
    guardarPrograma: 'Save',
    agregarCiudad: 'Own program for a city',
    elegir: 'Choose',
    guardado: 'Saved.',
    cuposTitulo: 'City quotas (paid by the Zone Manager)',
    cuposAyuda:
      'The first customers, motorcycles and cars in the city get their gift once. It doesn’t depend on the general gift or its cutoff date. When the quota fills up, it closes on its own: the next person gets nothing. They turn on the day the city opens with its Manager.',
    tiposCupo: { clientes: 'Customers', motos: 'Motorcycles', autos: 'Cars and SUVs' },
    tipo: 'For',
    cupo: 'Quota',
    contador: 'Received it',
    lleno: 'Full: closed on its own',
    cambiarCupo: (c: string, t: string) => `New ${t} quota in ${c} (people)`,
    sinCupos: 'No city has quotas.',
  },
};
type Textos = (typeof T)['es'];
type Tipo = 'clientes' | 'conductores' | 'comercios';

type Corte = { fin: string | null; gracia: string | null; vigente: boolean };
type ReglaCliente = {
  id: string;
  zonaId: string;
  ciudad: string;
  monto: number;
  vigenciaDias: number;
  encendida: boolean;
  presupuesto: number;
  topeDiario: number | null;
  gastado: number;
  disponible: number;
  personas: number;
};
type RegaloCiudad = {
  zonaId: string;
  zona: string;
  monto: number;
  presupuesto: number;
  activo: boolean;
  topeDiario: number | null;
  vigenciaDias: number | null;
  dado: number;
  restante: number;
  conductores: number;
};
type PromoConfig = {
  activa: boolean;
  desde: string;
  hasta: string;
  carreras: number;
  monto: number;
  tope: number;
  pais: string;
  vigenciaDias: number;
};
type ProgramaClientes = {
  ambito: string;
  ciudad: string | null;
  activo: boolean;
  porcentaje: number;
  meses: number;
  /** null = sin tope por conductor al mes. */
  topeMes: number | null;
  minimo: number;
  presupuesto: number;
  porDefecto: boolean;
  gastado: number;
  disponible: number;
  conductores: number;
};
type CupoCiudad = {
  zonaId: string;
  ciudad: string;
  tipo: 'clientes' | 'motos' | 'autos';
  monto: number;
  cupo: number;
  vigenciaDias: number;
  encendido: boolean;
  dados: number;
  restante: number;
  lleno: boolean;
};
export type DatosPromociones = {
  cortes: Record<Tipo, Corte>;
  bienvenida: { clientes: ReglaCliente[]; conductores: RegaloCiudad[]; comercios: RegaloCiudad[] };
  promo: { config: PromoConfig | null; entregados: number; gastado: number; enCamino: number };
  clientesConductor: { programas: ProgramaClientes[]; clientesUnidos: number; rechazados: number };
  /** C-BONO-CUPO-CIUDAD: los cupos de campaña de cada ciudad (vacío en un servidor viejo). */
  cupos?: CupoCiudad[];
  zonas: { id: string; nombre: string; pais: string; moneda: string }[];
};

/** UTC de la base («AAAA-MM-DD HH:MM:SS») ↔ hora de Venezuela de un campo «datetime-local». */
export const aHoraVe = (utc: string | null) =>
  utc
    ? new Date(Date.parse(`${utc.replace(' ', 'T')}Z`) - 4 * 3_600_000).toISOString().slice(0, 16)
    : '';
export const deHoraVe = (local: string) =>
  local
    ? new Date(Date.parse(`${local}:00Z`) + 4 * 3_600_000)
        .toISOString()
        .replace('T', ' ')
        .slice(0, 19)
    : null;
const legible = (utc: string, idioma: Idioma) =>
  new Date(`${utc.replace(' ', 'T')}Z`).toLocaleString(idioma === 'en' ? 'en-US' : 'es-US', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Caracas',
  });
const aDolares = (centavos: number) => String(centavos / 100);
const aCentavos = (texto: string) => Math.round(Number(texto.replace(',', '.')) * 100);
/** Vacío = sin tope (null). */
const topeACentavos = (texto: string) => (texto.trim() === '' ? null : aCentavos(texto));

export function PromocionesDivoox({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const [datos, setDatos] = useState<DatosPromociones | null>(null);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const dinero = (c: number) => formatearMonto(c, 'USD', idioma);
  async function cargar() {
    try {
      const d = await pedir<DatosPromociones>('GET', '/datos/admin/regalos-divoox/promociones');
      if (!d?.cortes) throw new Error(t.cargando);
      setDatos(d);
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    }
  }
  useEffect(() => {
    let vivo = true;
    pedir<DatosPromociones>('GET', '/datos/admin/regalos-divoox/promociones')
      .then((d) => {
        if (!vivo) return;
        if (d?.cortes) setDatos(d);
        else setError(t.cargando);
      })
      .catch((x: unknown) => {
        if (vivo) setError(x instanceof ErrorApi ? x.message : String(x));
      });
    return () => {
      vivo = false;
    };
  }, [t.cargando]);
  async function hacer(metodo: 'PUT', ruta: string, cuerpo: unknown) {
    setError('');
    setOk('');
    try {
      await pedir(metodo, ruta, cuerpo);
      setOk(t.guardado);
      await cargar();
      return true;
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
      return false;
    }
  }
  if (!datos)
    return (
      <section data-testid="promociones">
        <h3>{t.titulo}</h3>
        <p className={error ? 'error-general' : 'pista'} role={error ? 'alert' : undefined}>
          {error || t.cargando}
        </p>
      </section>
    );
  return (
    <section data-testid="promociones" className="promociones">
      <h3>
        {t.titulo}
        <AyudaAqui guia="divoox-promotions" idioma={idioma} />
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

      <h4>{t.bienvenidaTitulo}</h4>
      {(['clientes', 'conductores', 'comercios'] as const).map((tipo) => (
        <BloqueBienvenida
          // La fecha guardada cambia → el bloque nace de nuevo con ella (sin efecto que la copie).
          key={`${tipo}-${datos.cortes[tipo].fin ?? ''}`}
          tipo={tipo}
          datos={datos}
          t={t}
          idioma={idioma}
          dinero={dinero}
          hacer={hacer}
        />
      ))}
      <Gracia
        key={datos.cortes.clientes.gracia ?? ''}
        corte={datos.cortes.clientes}
        t={t}
        hacer={hacer}
      />

      <h4>{t.cuposTitulo}</h4>
      <p className="pista">{t.cuposAyuda}</p>
      <CuposCiudad cupos={datos.cupos ?? []} t={t} dinero={dinero} hacer={hacer} />

      <h4>{t.promoTitulo}</h4>
      <p className="pista">{t.promoAyuda}</p>
      <FormPromo datos={datos} t={t} idioma={idioma} dinero={dinero} hacer={hacer} />

      <h4>{t.clientesTitulo}</h4>
      <p className="pista">{t.clientesAyuda}</p>
      <p className="pista" data-testid="clientes-unidos">
        {t.unidos(datos.clientesConductor.clientesUnidos, datos.clientesConductor.rechazados)}
      </p>
      {datos.clientesConductor.programas.map((p) => (
        <FormClientes key={p.ambito} p={p} t={t} dinero={dinero} hacer={hacer} />
      ))}
      <NuevoProgramaCiudad datos={datos} t={t} hacer={hacer} />

      {/* C-PROMO-CONDUCTOR-FUNDADOR: «Tu primera carrera va por Divoox». */}
      <ConductorFundador idioma={idioma} />
    </section>
  );
}

type Hacer = (metodo: 'PUT', ruta: string, cuerpo: unknown) => Promise<boolean>;

function BloqueBienvenida({
  tipo,
  datos,
  t,
  idioma,
  dinero,
  hacer,
}: {
  tipo: Tipo;
  datos: DatosPromociones;
  t: Textos;
  idioma: Idioma;
  dinero: (c: number) => string;
  hacer: Hacer;
}) {
  const corte = datos.cortes[tipo];
  const [fecha, setFecha] = useState(aHoraVe(corte.fin));
  const estado = !corte.fin
    ? t.sinCorte
    : corte.vigente
      ? t.sigueHasta(legible(corte.fin, idioma))
      : t.termino(legible(corte.fin, idioma));
  const filas =
    tipo === 'clientes'
      ? datos.bienvenida.clientes.map((r) => ({
          zonaId: r.zonaId,
          ciudad: r.ciudad,
          monto: r.monto,
          activo: r.encendida,
          presupuesto: r.presupuesto,
          regalado: r.gastado,
          queda: r.disponible,
          personas: r.personas,
          guardar: (cambio: { monto?: number; activo?: boolean }) =>
            hacer('PUT', '/datos/admin/saldo-regalos/reglas', {
              tipo: 'bienvenida',
              zonaId: r.zonaId,
              monto: cambio.monto ?? r.monto,
              vigenciaDias: r.vigenciaDias,
              encendida: cambio.activo ?? r.encendida,
              presupuesto: r.presupuesto,
              topeDiario: r.topeDiario ?? 1,
            }),
        }))
      : datos.bienvenida[tipo].map((r) => ({
          zonaId: r.zonaId,
          ciudad: r.zona,
          monto: r.monto,
          activo: r.activo,
          presupuesto: r.presupuesto,
          regalado: r.dado,
          queda: r.restante,
          personas: r.conductores,
          guardar: (cambio: { monto?: number; activo?: boolean }) =>
            hacer(
              'PUT',
              `/datos/admin/${tipo === 'conductores' ? 'regalo-conductor-nuevo' : 'regalo-comercio-nuevo'}/${encodeURIComponent(r.zonaId)}`,
              {
                monto: cambio.monto ?? r.monto,
                presupuesto: r.presupuesto,
                activo: cambio.activo ?? r.activo,
                topeDiario: r.topeDiario,
                vigenciaDias: r.vigenciaDias,
              },
            ),
        }));
  return (
    <div className="tarjeta promo-bloque" data-testid={`bienvenida-${tipo}`}>
      <p>
        <strong>{t.tipos[tipo]}</strong>{' '}
        <span className={corte.vigente ? 'regalo-estado regalo-encendido' : 'regalo-estado'}>
          {corte.vigente ? t.sigue : t.apagado}
        </span>
      </p>
      <p className="pista" data-testid={`estado-corte-${tipo}`}>
        {estado}
      </p>
      <div className="promo-fila">
        <label className="campo">
          {t.corte}
          <input
            type="datetime-local"
            value={fecha}
            data-testid={`corte-${tipo}`}
            onChange={(e) => setFecha(e.target.value)}
          />
        </label>
        <button
          type="button"
          className="boton"
          disabled={!fecha}
          onClick={() =>
            void hacer('PUT', `/datos/admin/regalos-divoox/promociones/corte/${tipo}`, {
              fin: deHoraVe(fecha),
            })
          }
        >
          {t.guardarCorte}
        </button>
        <button
          type="button"
          className="boton boton-peligro"
          data-testid={`apagar-${tipo}`}
          onClick={() => {
            if (window.confirm(t.confirmarApagar(t.tipos[tipo].toLowerCase())))
              void hacer('PUT', `/datos/admin/regalos-divoox/promociones/corte/${tipo}`, {
                fin: null,
                ahora: true,
              });
          }}
        >
          {t.apagarAhora}
        </button>
        {corte.fin ? (
          <button
            type="button"
            className="boton secundario"
            onClick={() =>
              void hacer('PUT', `/datos/admin/regalos-divoox/promociones/corte/${tipo}`, {
                fin: null,
              })
            }
          >
            {t.quitarCorte}
          </button>
        ) : null}
      </div>
      {filas.length === 0 ? (
        <p className="pista">{t.sinCiudades}</p>
      ) : (
        <div className="tabla-ancha">
          <table className="tabla" aria-label={`${t.bienvenidaTitulo} · ${t.tipos[tipo]}`}>
            <thead>
              <tr>
                <th>{t.ciudad}</th>
                <th>{t.monto}</th>
                <th>{t.estado}</th>
                <th>{t.regalado}</th>
                <th>{t.queda}</th>
                <th>{t.personas}</th>
              </tr>
            </thead>
            <tbody>
              {filas.map((f) => (
                <tr key={f.zonaId}>
                  <td>{f.ciudad}</td>
                  <td>
                    <CeldaMonto
                      monto={f.monto}
                      etiqueta={t.nuevoMonto(f.ciudad)}
                      t={t}
                      dinero={dinero}
                      guardar={(m) => f.guardar({ monto: m })}
                    />
                  </td>
                  <td>
                    <button
                      type="button"
                      className={f.activo ? 'boton secundario' : 'boton'}
                      onClick={() => void f.guardar({ activo: !f.activo })}
                    >
                      {f.activo ? `${t.encendido} · ${t.apagar}` : `${t.apagado} · ${t.encender}`}
                    </button>
                  </td>
                  <td>
                    {dinero(f.regalado)} / {dinero(f.presupuesto)}
                  </td>
                  <td>{dinero(f.queda)}</td>
                  <td>{f.personas}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function CeldaMonto({
  monto,
  etiqueta,
  t,
  dinero,
  guardar,
}: {
  monto: number;
  etiqueta: string;
  t: Textos;
  dinero: (c: number) => string;
  guardar: (centavos: number) => Promise<boolean>;
}) {
  const [editando, setEditando] = useState(false);
  const [valor, setValor] = useState(aDolares(monto));
  if (!editando)
    return (
      <>
        {dinero(monto)}{' '}
        <button
          type="button"
          className="enlace-boton"
          onClick={() => {
            setValor(aDolares(monto));
            setEditando(true);
          }}
        >
          {t.cambiarMonto}
        </button>
      </>
    );
  return (
    <span className="promo-monto">
      <input
        type="number"
        inputMode="decimal"
        min="0.01"
        step="0.01"
        aria-label={etiqueta}
        value={valor}
        onChange={(e) => setValor(e.target.value)}
      />
      <button
        type="button"
        className="boton"
        disabled={!(aCentavos(valor) > 0)}
        onClick={() => void guardar(aCentavos(valor)).then((hecho) => hecho && setEditando(false))}
      >
        {t.guardarPrograma}
      </button>
    </span>
  );
}

/**
 * C-BONO-CUPO-CIUDAD (8 dic 2026, contrato de Valencia y Maracay): los cupos de cada ciudad con su
 * contador («lo recibieron / cupo»). Se cambian por la misma ruta de Saldo de conductores → Cupos de
 * campaña, con su fila en la auditoría. El cupo nunca baja de lo ya dado (lo decide el servidor).
 */
function CuposCiudad({
  cupos,
  t,
  dinero,
  hacer,
}: {
  cupos: CupoCiudad[];
  t: Textos;
  dinero: (c: number) => string;
  hacer: Hacer;
}) {
  if (!cupos.length) return <p className="pista">{t.sinCupos}</p>;
  const guardar = (k: CupoCiudad, cambio: { monto?: number; cupo?: number; encendido?: boolean }) =>
    hacer(
      'PUT',
      `/datos/admin/campana-cupos/${encodeURIComponent(k.zonaId)}/${encodeURIComponent(k.tipo)}`,
      {
        monto: cambio.monto ?? k.monto,
        cupo: cambio.cupo ?? k.cupo,
        vigenciaDias: k.vigenciaDias,
        encendido: cambio.encendido ?? k.encendido,
      },
    );
  return (
    <div className="tabla-ancha tarjeta promo-bloque" data-testid="cupos-ciudad">
      <table className="tabla" aria-label={t.cuposTitulo}>
        <thead>
          <tr>
            <th>{t.ciudad}</th>
            <th>{t.tipo}</th>
            <th>{t.monto}</th>
            <th>{t.estado}</th>
            <th>{t.contador}</th>
          </tr>
        </thead>
        <tbody>
          {cupos.map((k) => (
            <tr key={`${k.zonaId}-${k.tipo}`} data-testid={`cupo-${k.zonaId}-${k.tipo}`}>
              <td>{k.ciudad}</td>
              <td>{t.tiposCupo[k.tipo]}</td>
              <td>
                <CeldaMonto
                  monto={k.monto}
                  etiqueta={t.nuevoMonto(k.ciudad)}
                  t={t}
                  dinero={dinero}
                  guardar={(m) => guardar(k, { monto: m })}
                />
              </td>
              <td>
                {k.lleno ? (
                  <span className="regalo-estado">{t.lleno}</span>
                ) : (
                  <button
                    type="button"
                    className={k.encendido ? 'boton secundario' : 'boton'}
                    onClick={() => void guardar(k, { encendido: !k.encendido })}
                  >
                    {k.encendido ? `${t.encendido} · ${t.apagar}` : `${t.apagado} · ${t.encender}`}
                  </button>
                )}
              </td>
              <td data-testid={`contador-${k.zonaId}-${k.tipo}`}>
                <CeldaCupo k={k} t={t} guardar={(n) => guardar(k, { cupo: n })} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function CeldaCupo({
  k,
  t,
  guardar,
}: {
  k: CupoCiudad;
  t: Textos;
  guardar: (personas: number) => Promise<boolean>;
}) {
  const [editando, setEditando] = useState(false);
  const [valor, setValor] = useState(String(k.cupo));
  const n = Number(valor);
  if (!editando)
    return (
      <>
        {k.dados} / {k.cupo}{' '}
        <button
          type="button"
          className="enlace-boton"
          onClick={() => {
            setValor(String(k.cupo));
            setEditando(true);
          }}
        >
          {t.cambiarMonto}
        </button>
      </>
    );
  return (
    <span className="promo-monto">
      <input
        type="number"
        inputMode="numeric"
        min={Math.max(1, k.dados)}
        step="1"
        aria-label={t.cambiarCupo(k.ciudad, t.tiposCupo[k.tipo].toLowerCase())}
        value={valor}
        onChange={(e) => setValor(e.target.value)}
      />
      <button
        type="button"
        className="boton"
        disabled={!(Number.isInteger(n) && n >= Math.max(1, k.dados))}
        onClick={() => void guardar(n).then((hecho) => hecho && setEditando(false))}
      >
        {t.guardarPrograma}
      </button>
    </span>
  );
}

function Gracia({ corte, t, hacer }: { corte: Corte; t: Textos; hacer: Hacer }) {
  const [fecha, setFecha] = useState(aHoraVe(corte.gracia));
  return (
    <div className="promo-fila">
      <label className="campo">
        {t.gracia}
        <input
          type="datetime-local"
          value={fecha}
          data-testid="gracia"
          onChange={(e) => setFecha(e.target.value)}
        />
        <small className="pista">{t.graciaAyuda}</small>
      </label>
      <button
        type="button"
        className="boton"
        onClick={() =>
          void hacer('PUT', '/datos/admin/regalos-divoox/promociones/corte/clientes', {
            fin: corte.fin,
            gracia: deHoraVe(fecha),
          })
        }
      >
        {t.guardarGracia}
      </button>
    </div>
  );
}

function FormPromo({
  datos,
  t,
  idioma,
  dinero,
  hacer,
}: {
  datos: DatosPromociones;
  t: Textos;
  idioma: Idioma;
  dinero: (c: number) => string;
  hacer: Hacer;
}) {
  const c = datos.promo.config;
  const base = {
    activa: c?.activa ?? false,
    desde: aHoraVe(c?.desde ?? null),
    hasta: aHoraVe(c?.hasta ?? null),
    carreras: String(c?.carreras ?? 5),
    monto: aDolares(c?.monto ?? 500),
    tope: String(c?.tope ?? 100),
    pais: c?.pais ?? 'VE',
    vigenciaDias: String(c?.vigenciaDias ?? 30),
  };
  const f = useBorrador({
    formulario: 'promo-carreras',
    cuenta: 'superadmin',
    inicial: base,
    almacen: almacenNavegador,
  });
  const { cargarBase } = f;
  const llave = JSON.stringify(base);
  useEffect(() => {
    void cargarBase(JSON.parse(llave) as typeof base);
    // La base cambia solo cuando cambia lo guardado.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [llave]);
  const v = f.valores;
  const paises = [...new Set(datos.zonas.map((z) => z.pais))];
  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    const hecho = await hacer('PUT', '/datos/admin/regalos-divoox/promo', {
      activa: v.activa,
      desde: deHoraVe(v.desde) ?? '',
      hasta: deHoraVe(v.hasta) ?? '',
      carreras: Number(v.carreras),
      monto: aCentavos(v.monto),
      tope: Number(v.tope),
      pais: v.pais,
      vigenciaDias: Number(v.vigenciaDias),
    });
    if (hecho) await f.limpiar();
  }
  return (
    <>
      {c ? (
        <div className="flex-kpis" data-testid="promo-numeros">
          <div className="flex-kpi">
            <span>{t.entregados}</span>
            <strong>
              {datos.promo.entregados} / {c.tope}
            </strong>
          </div>
          <div className="flex-kpi">
            <span>{t.regalado}</span>
            <strong>{dinero(datos.promo.gastado)}</strong>
          </div>
          <div className="flex-kpi">
            <span>{t.queda}</span>
            <strong>{dinero(Math.max(0, c.tope * c.monto - datos.promo.gastado))}</strong>
          </div>
          <div className="flex-kpi">
            <span>{t.enCamino}</span>
            <strong>{datos.promo.enCamino}</strong>
          </div>
        </div>
      ) : (
        <p className="pista">{t.sinPromo}</p>
      )}
      <AvisoBorrador
        visible={f.recuperado}
        idioma={idioma}
        empezar={() => void f.empezarDeNuevo()}
      />
      <form
        className="formulario tarjeta-form"
        onSubmit={(e) => void guardar(e)}
        data-testid="form-promo"
      >
        <label className="campo-casilla">
          <input
            type="checkbox"
            checked={v.activa}
            onChange={(e) => f.cambiar('activa', e.target.checked)}
          />
          {t.activa}
        </label>
        <label className="campo">
          {t.desde}
          <input
            type="datetime-local"
            value={v.desde}
            onChange={(e) => f.cambiar('desde', e.target.value)}
          />
        </label>
        <label className="campo">
          {t.hasta}
          <input
            type="datetime-local"
            value={v.hasta}
            onChange={(e) => f.cambiar('hasta', e.target.value)}
          />
        </label>
        <label className="campo">
          {t.carreras}
          <input
            type="number"
            inputMode="numeric"
            min="1"
            max="100"
            value={v.carreras}
            onChange={(e) => f.cambiar('carreras', e.target.value)}
          />
        </label>
        <label className="campo">
          {t.premio}
          <input
            type="number"
            inputMode="decimal"
            min="0.01"
            step="0.01"
            value={v.monto}
            onChange={(e) => f.cambiar('monto', e.target.value)}
          />
        </label>
        <label className="campo">
          {t.tope}
          <input
            type="number"
            inputMode="numeric"
            min="0"
            max="2000"
            data-testid="promo-tope"
            value={v.tope}
            onChange={(e) => f.cambiar('tope', e.target.value)}
          />
        </label>
        <label className="campo">
          {t.pais}
          <select value={v.pais} onChange={(e) => f.cambiar('pais', e.target.value)}>
            {paises.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </label>
        <label className="campo">
          {t.vigencia}
          <input
            type="number"
            inputMode="numeric"
            min="1"
            max="365"
            value={v.vigenciaDias}
            onChange={(e) => f.cambiar('vigenciaDias', e.target.value)}
          />
        </label>
        <button type="submit" className="boton">
          {t.guardarPromo}
        </button>
      </form>
    </>
  );
}

function FormClientes({
  p,
  t,
  dinero,
  hacer,
}: {
  p: ProgramaClientes;
  t: Textos;
  dinero: (c: number) => string;
  hacer: Hacer;
}) {
  const [v, setV] = useState(() => ({
    activo: p.activo,
    porcentaje: String(p.porcentaje),
    meses: String(p.meses),
    topeMes: p.topeMes === null ? '' : aDolares(p.topeMes),
    minimo: aDolares(p.minimo),
    presupuesto: aDolares(p.presupuesto),
  }));
  const cambiar = (k: keyof typeof v, valor: string | boolean) =>
    setV((x) => ({ ...x, [k]: valor }));
  return (
    <div className="tarjeta promo-bloque" data-testid={`clientes-${p.ambito}`}>
      <p>
        <strong>{p.ciudad ?? p.ambito}</strong>{' '}
        <span className={p.activo ? 'regalo-estado regalo-encendido' : 'regalo-estado'}>
          {p.activo ? t.encendido : t.apagado}
        </span>
        {p.porDefecto ? <span className="pista"> · {t.porDefecto}</span> : null}
      </p>
      <div className="flex-kpis">
        <div className="flex-kpi">
          <span>{t.regalado}</span>
          <strong>{dinero(p.gastado)}</strong>
        </div>
        <div className="flex-kpi">
          <span>{t.queda}</span>
          <strong>{dinero(p.disponible)}</strong>
        </div>
        <div className="flex-kpi">
          <span>{t.conductores}</span>
          <strong>{p.conductores}</strong>
        </div>
      </div>
      <div className="promo-fila">
        <label className="campo-casilla">
          <input
            type="checkbox"
            checked={v.activo}
            onChange={(e) => cambiar('activo', e.target.checked)}
          />
          {t.activa}
        </label>
        {(
          [
            ['porcentaje', t.porcentaje, 'numeric'],
            ['meses', t.meses, 'numeric'],
            ['topeMes', t.topeMes, 'decimal'],
            ['minimo', t.minimo, 'decimal'],
            ['presupuesto', t.presupuestoD, 'decimal'],
          ] as const
        ).map(([k, etiqueta, modo]) => (
          <label className="campo" key={k}>
            {etiqueta}
            <input
              type="number"
              inputMode={modo}
              step={modo === 'decimal' ? '0.01' : '1'}
              min="0"
              value={v[k]}
              placeholder={k === 'topeMes' ? t.sinTope : undefined}
              onChange={(e) => cambiar(k, e.target.value)}
            />
          </label>
        ))}
        <button
          type="button"
          className="boton"
          data-testid={`guardar-clientes-${p.ambito}`}
          onClick={() =>
            void hacer('PUT', `/datos/admin/clientes-conductor/${encodeURIComponent(p.ambito)}`, {
              activo: v.activo,
              porcentaje: Number(v.porcentaje),
              meses: Number(v.meses),
              topeMes: topeACentavos(v.topeMes),
              minimo: aCentavos(v.minimo),
              presupuesto: aCentavos(v.presupuesto),
            })
          }
        >
          {t.guardarPrograma}
        </button>
      </div>
    </div>
  );
}

function NuevoProgramaCiudad({
  datos,
  t,
  hacer,
}: {
  datos: DatosPromociones;
  t: Textos;
  hacer: Hacer;
}) {
  const [zona, setZona] = useState('');
  const usadas = new Set(datos.clientesConductor.programas.map((p) => p.ambito));
  const libres = datos.zonas.filter((z) => !usadas.has(z.id));
  if (!libres.length) return null;
  const pais = datos.zonas.find((z) => z.id === zona)?.pais;
  const delPais = datos.clientesConductor.programas.find((p) => p.ambito === pais);
  return (
    <div className="promo-fila">
      <label className="campo">
        {t.agregarCiudad}
        <select
          value={zona}
          onChange={(e) => setZona(e.target.value)}
          data-testid="clientes-ciudad"
        >
          <option value="">{t.elegir}</option>
          {libres.map((z) => (
            <option key={z.id} value={z.id}>
              {z.nombre} ({z.pais})
            </option>
          ))}
        </select>
      </label>
      <button
        type="button"
        className="boton secundario"
        disabled={!zona || !delPais}
        onClick={() =>
          delPais &&
          void hacer('PUT', `/datos/admin/clientes-conductor/${encodeURIComponent(zona)}`, {
            activo: false,
            porcentaje: delPais.porcentaje,
            meses: delPais.meses,
            topeMes: delPais.topeMes,
            minimo: delPais.minimo,
            presupuesto: delPais.presupuesto,
          }).then(() => setZona(''))
        }
      >
        {t.guardarPrograma}
      </button>
    </div>
  );
}
