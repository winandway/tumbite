import { useCallback, useState } from 'react';
import {
  ErrorApi,
  type Idioma,
  formatearMonto,
  montoATexto,
  textoAMonto,
} from '@tumbite/compartido';
import { api } from './api';

/**
 * C-POR-HORAS (14 dic 2026, aprobado por Richard): «Por horas» por ciudad, dentro de la
 * configuración de viajes. Encender o apagar Carro y Moto por horas en una ciudad y editar lo que
 * recibe el conductor por hora, de día y de noche. Lo que paga el cliente lo calcula el servidor con
 * el servicio de Divoox de la ciudad y se muestra al lado, para revisar antes de guardar.
 */
const T = {
  es: {
    titulo: 'Por horas',
    intro:
      'El cliente pide el carro (o la moto) con conductor por horas enteras, de 1 a 8, con precio cerrado. Aquí se enciende por ciudad y se fija lo que recibe el conductor por hora. El cliente paga eso más el servicio de Divoox de la ciudad.',
    ciudad: 'Ciudad',
    elegir: 'Elige una ciudad',
    carro: 'Carro',
    moto: 'Moto',
    encendido: 'Encendido en esta ciudad',
    dia: 'El conductor recibe por hora de día',
    noche: 'El conductor recibe por hora de noche',
    noches: (desde: number, hasta: number) => `La noche va de ${desde}:00 a ${hasta}:00.`,
    cliente: (dia: string, noche: string) => `El cliente paga ${dia} de día y ${noche} de noche.`,
    guardar: 'Guardar',
    guardado: 'Guardado. Los pedidos nuevos ya usan esta tarifa.',
    sinTarifa: 'Sin tarifa todavía en esta ciudad.',
    montoMalo: 'Escribe un monto mayor que cero.',
  },
  en: {
    titulo: 'By the hour',
    intro:
      'The rider books the car (or moto) with a driver for whole hours, from 1 to 8, at a closed price. Turn it on per city here and set what the driver gets per hour. The rider pays that plus the city’s Divoox service fee.',
    ciudad: 'City',
    elegir: 'Choose a city',
    carro: 'Car',
    moto: 'Moto',
    encendido: 'On in this city',
    dia: 'Driver gets per daytime hour',
    noche: 'Driver gets per nighttime hour',
    noches: (desde: number, hasta: number) => `Night runs from ${desde}:00 to ${hasta}:00.`,
    cliente: (dia: string, noche: string) => `The rider pays ${dia} by day and ${noche} by night.`,
    guardar: 'Save',
    guardado: 'Saved. New bookings already use this rate.',
    sinTarifa: 'No rate in this city yet.',
    montoMalo: 'Enter an amount greater than zero.',
  },
};

type TarifaPanel = {
  servicio: 'carro' | 'moto';
  activo: boolean;
  moneda: string;
  gananciaDia: number;
  gananciaNoche: number;
  nocheDesdeH: number;
  nocheHastaH: number;
  horasMax: number;
  cortesiaMin: number;
  avisoMin: number;
  esperaMin: number;
  precios: {
    dia: { conductor: number; cliente: number };
    noche: { conductor: number; cliente: number };
  };
};

const SERVICIOS = ['carro', 'moto'] as const;

export function PorHorasPanel({
  idioma,
  zonas,
}: {
  idioma: Idioma;
  zonas: { id: string; nombre: string }[];
}) {
  const t = idioma === 'en' ? T.en : T.es;
  const [zona, setZona] = useState('');
  const [tarifas, setTarifas] = useState<TarifaPanel[]>([]);
  const [falla, setFalla] = useState('');
  const [aviso, setAviso] = useState('');
  const cargar = useCallback(async (z: string) => {
    setFalla('');
    if (!z) return setTarifas([]);
    try {
      const r = await api.pedir<{ tarifas: TarifaPanel[] }>(
        'GET',
        `/datos/admin/viajes/por-horas?zona=${encodeURIComponent(z)}`,
      );
      setTarifas(r.tarifas);
    } catch (x) {
      setTarifas([]);
      setFalla(x instanceof ErrorApi ? x.message : String(x));
    }
  }, []);
  return (
    <section className="tarjeta-form" data-testid="por-horas-panel">
      <h2>{t.titulo}</h2>
      <p>{t.intro}</p>
      <label className="campo">
        <span>{t.ciudad}</span>
        <select
          value={zona}
          data-testid="por-horas-zona"
          onChange={(e) => {
            setAviso('');
            setZona(e.target.value);
            void cargar(e.target.value);
          }}
        >
          <option value="">{t.elegir}</option>
          {zonas.map((z) => (
            <option key={z.id} value={z.id}>
              {z.nombre}
            </option>
          ))}
        </select>
      </label>
      {falla ? (
        <p className="error-general" role="alert">
          {falla}
        </p>
      ) : null}
      {aviso ? <p role="status">{aviso}</p> : null}
      {zona
        ? SERVICIOS.map((s) => (
            <FilaPorHoras
              key={`${zona}-${s}`}
              idioma={idioma}
              zona={zona}
              servicio={s}
              tarifa={tarifas.find((x) => x.servicio === s) ?? null}
              alGuardar={() => {
                setAviso(t.guardado);
                void cargar(zona);
              }}
            />
          ))
        : null}
    </section>
  );
}

function FilaPorHoras({
  idioma,
  zona,
  servicio,
  tarifa,
  alGuardar,
}: {
  idioma: Idioma;
  zona: string;
  servicio: 'carro' | 'moto';
  tarifa: TarifaPanel | null;
  alGuardar: () => void;
}) {
  const t = idioma === 'en' ? T.en : T.es;
  const moneda = tarifa?.moneda ?? 'USD';
  const [activo, setActivo] = useState(tarifa?.activo ?? false);
  const [dia, setDia] = useState(tarifa ? montoATexto(tarifa.gananciaDia, moneda) : '');
  const [noche, setNoche] = useState(tarifa ? montoATexto(tarifa.gananciaNoche, moneda) : '');
  const [visto, setVisto] = useState(tarifa);
  if (visto !== tarifa) {
    setVisto(tarifa);
    setActivo(tarifa?.activo ?? false);
    setDia(tarifa ? montoATexto(tarifa.gananciaDia, moneda) : '');
    setNoche(tarifa ? montoATexto(tarifa.gananciaNoche, moneda) : '');
  }
  const [falla, setFalla] = useState('');
  const [guardando, setGuardando] = useState(false);
  async function guardar() {
    setFalla('');
    const gananciaDia = textoAMonto(dia, moneda);
    const gananciaNoche = textoAMonto(noche, moneda);
    if (!(gananciaDia > 0) || !(gananciaNoche > 0)) return setFalla(t.montoMalo);
    setGuardando(true);
    try {
      await api.pedir(
        'PUT',
        `/datos/admin/viajes/por-horas/${encodeURIComponent(zona)}/${servicio}`,
        {
          activo,
          gananciaDia,
          gananciaNoche,
          // Las reglas que esta pantalla no muestra se mandan como están, para no pisarlas.
          ...(tarifa
            ? {
                nocheDesdeH: tarifa.nocheDesdeH,
                nocheHastaH: tarifa.nocheHastaH,
                horasMax: tarifa.horasMax,
                cortesiaMin: tarifa.cortesiaMin,
                avisoMin: tarifa.avisoMin,
                esperaMin: tarifa.esperaMin,
              }
            : {}),
        },
      );
      alGuardar();
    } catch (x) {
      setFalla(x instanceof ErrorApi ? x.message : String(x));
    } finally {
      setGuardando(false);
    }
  }
  return (
    <fieldset
      data-testid={`por-horas-${servicio}`}
      style={{
        border: '1px solid #2a2a2a',
        borderRadius: 12,
        padding: 12,
        display: 'grid',
        gap: 8,
      }}
    >
      <legend style={{ fontWeight: 700 }}>{servicio === 'moto' ? t.moto : t.carro}</legend>
      {!tarifa ? <p style={{ margin: 0, color: '#666B73' }}>{t.sinTarifa}</p> : null}
      <label className="campo" style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <input
          type="checkbox"
          checked={activo}
          data-testid={`por-horas-${servicio}-activo`}
          onChange={(e) => setActivo(e.target.checked)}
        />
        <span>{t.encendido}</span>
      </label>
      <label className="campo">
        <span>{`${t.dia} (${moneda})`}</span>
        <input
          inputMode="decimal"
          value={dia}
          data-testid={`por-horas-${servicio}-dia`}
          onChange={(e) => setDia(e.target.value)}
        />
      </label>
      <label className="campo">
        <span>{`${t.noche} (${moneda})`}</span>
        <input
          inputMode="decimal"
          value={noche}
          data-testid={`por-horas-${servicio}-noche`}
          onChange={(e) => setNoche(e.target.value)}
        />
      </label>
      {tarifa ? (
        <p style={{ margin: 0, color: '#666B73' }} data-testid={`por-horas-${servicio}-cliente`}>
          {t.noches(tarifa.nocheDesdeH, tarifa.nocheHastaH)}{' '}
          {t.cliente(
            formatearMonto(tarifa.precios.dia.cliente, moneda, idioma),
            formatearMonto(tarifa.precios.noche.cliente, moneda, idioma),
          )}
        </p>
      ) : null}
      {falla ? (
        <p className="error-general" role="alert">
          {falla}
        </p>
      ) : null}
      <button
        type="button"
        className="boton"
        disabled={guardando}
        data-testid={`por-horas-${servicio}-guardar`}
        onClick={() => void guardar()}
      >
        {t.guardar}
      </button>
    </fieldset>
  );
}
