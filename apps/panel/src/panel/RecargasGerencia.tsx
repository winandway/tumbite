import { CapturaRecarga } from '../CapturaRecarga';
import {
  MontoRecibido,
  type RecargaRecibida,
  textoAcreditado,
  textoPedidoYRecibido,
  useMontoRecibido,
} from '../MontoRecibido';
import { useCallback, useEffect, useState } from 'react';
import { ErrorApi, type Idioma } from '@tumbite/compartido';
import { api, pedir } from './api';
import { ListaCasos, TarjetaCaso, useFiltroCiudad } from './armazon/Piezas';

/**
 * C-RECARGA-PAGO-MOVIL (13 dic 2026, Richard) — Venezuela. En «Gerentes de Zona» del superadmin:
 * 1. Quién confirma las recargas por pago móvil en cada ciudad (sin elegir, el Gerente de Zona).
 * 2. Las recargas que llevan más de una hora sin confirmar, con la captura, para confirmarlas o
 *    decir que no llegó en nombre del responsable (con SU saldo para vender, una sola vez).
 * 3. Las últimas atendidas, con lo pedido y lo que llegó cuando fue distinto (C-RECARGA-MONTO-RECIBIDO).
 */
type CiudadR = {
  zonaId: string;
  nombre: string;
  activo: boolean;
  recargasAgenteId?: string | null;
};
type AgR = { id: string; nombre: string; zonaId: string; estado: string };
type RecargaG = RecargaRecibida & {
  id: string;
  referencia: string;
  bancoOrigenNombre: string;
  creadoEn: string;
  conductor: string;
  responsable: string;
  ciudad: string;
  estado?: 'pendiente' | 'aprobada' | 'rechazada';
  motivo?: string | null;
  /** C-RECARGA-SIN-COMPROBANTE: la escribió el Gerente, no el conductor. */
  delGerente?: boolean;
  /** Referencia de un pago igual que el Gerente ya registró a mano. */
  parecida?: string | null;
};

export const TEXTOS_RECARGAS_GERENCIA = {
  es: {
    titulo: 'Recargas por pago móvil',
    ayuda:
      'Los conductores pagan al pago móvil del responsable de su ciudad y él confirma. Aquí sube lo que lleva más de una hora sin confirmar.',
    responsable: 'Quién confirma en cada ciudad',
    elGerente: 'El Gerente de Zona',
    guardar: 'Guardar',
    guardado: 'Listo: ya confirma las recargas de esa ciudad.',
    atrasadas: 'Sin confirmar hace más de una hora',
    ninguna: 'No hay recargas atrasadas.',
    verCaptura: 'Ver la captura',
    confirmar: (c: string) => `Sí llegó el pago de ${c}`,
    noLlego: (c: string) => `No llegó el pago de ${c}`,
    motivo: 'Motivo para el conductor',
    enviar: 'Avisar al conductor',
    acreditar: (c: string) => `Acreditar el saldo a ${c}`,
    cancelar: 'Cancelar',
    atendidas: 'Últimas atendidas',
    estado: { aprobada: 'Aprobada', rechazada: 'No llegó', pendiente: 'Esperando' },
    aprobada: (m: string) => `${m}Listo: el saldo ya está en la cuenta del conductor.`,
    rechazada: 'Listo: el conductor ya sabe que no llegó.',
    de: (c: string, r: string, ciudad: string) => `${c} le pagó a ${r} (${ciudad})`,
    delGerente: 'La registró el Gerente, sin el comprobante del conductor',
    parecida: (ref: string) =>
      `Ojo: el Gerente ya registró un pago igual de este conductor, con la referencia ${ref}. Confírmalo solo si en su banco hay dos pagos.`,
  },
  en: {
    titulo: 'Mobile payment top-ups',
    ayuda:
      'Drivers pay the mobile payment of the person in charge of their city, who confirms it. Anything unconfirmed for over an hour shows up here.',
    responsable: 'Who confirms in each city',
    elGerente: 'The Zone Manager',
    guardar: 'Save',
    guardado: 'Done: they now confirm top-ups for that city.',
    atrasadas: 'Unconfirmed for over an hour',
    ninguna: 'No late top-ups.',
    verCaptura: 'See the screenshot',
    confirmar: (c: string) => `${c}’s payment arrived`,
    noLlego: (c: string) => `${c}’s payment did not arrive`,
    motivo: 'Reason for the driver',
    enviar: 'Tell the driver',
    acreditar: (c: string) => `Credit the balance to ${c}`,
    cancelar: 'Cancel',
    atendidas: 'Recently handled',
    estado: { aprobada: 'Approved', rechazada: 'Did not arrive', pendiente: 'Waiting' },
    aprobada: (m: string) => `${m}Done: the balance is already in the driver’s account.`,
    rechazada: 'Done: the driver knows it did not arrive.',
    de: (c: string, r: string, ciudad: string) => `${c} paid ${r} (${ciudad})`,
    delGerente: 'Registered by the Manager, without the driver’s receipt',
    parecida: (ref: string) =>
      `Careful: the Manager already registered an equal payment from this driver, with reference ${ref}. Confirm it only if their bank shows two payments.`,
  },
};

const mensaje = (x: unknown) => (x instanceof ErrorApi ? x.message : String(x));
const bsTexto = (c: number, idioma: Idioma) =>
  `Bs ${(c / 100).toLocaleString(idioma === 'en' ? 'en-US' : 'es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function Fila({
  r,
  idioma,
  dinero,
  alTerminar,
}: {
  r: RecargaG;
  idioma: Idioma;
  dinero: (c: number) => string;
  alTerminar: (texto: string) => void;
}) {
  const t = TEXTOS_RECARGAS_GERENCIA[idioma === 'en' ? 'en' : 'es'];
  const [motivo, setMotivo] = useState('');
  const [modo, setModo] = useState<'ver' | 'si' | 'no'>('ver');
  const llego = useMontoRecibido(r, idioma);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  async function hacer(accion: 'aprobar' | 'rechazar') {
    if (ocupado) return;
    setOcupado(true);
    setError('');
    try {
      const hecho = await pedir<{ recarga?: RecargaG }>(
        'POST',
        `/datos/admin/recargas-pago-movil/${encodeURIComponent(r.id)}/${accion}`,
        accion === 'rechazar' ? { motivo } : llego.cuerpo,
      );
      alTerminar(
        accion === 'aprobar'
          ? t.aprobada(textoAcreditado(hecho.recarga, idioma, dinero))
          : t.rechazada,
      );
    } catch (x) {
      setError(mensaje(x));
    } finally {
      setOcupado(false);
    }
  }
  return (
    <TarjetaCaso
      testId={`gerencia-recarga-${r.id}`}
      quien={r.conductor}
      ciudad={r.ciudad}
      monto={dinero(r.monto)}
      montoTono="exito"
      detalle={t.de(r.conductor, r.responsable, r.ciudad)}
      acciones={
        modo === 'no' ? (
          <>
            <label className="campo">
              {t.motivo}
              <input
                type="text"
                maxLength={200}
                value={motivo}
                onChange={(e) => setMotivo(e.target.value)}
              />
            </label>
            <button
              type="button"
              className="boton"
              disabled={ocupado || motivo.trim().length < 3}
              onClick={() => void hacer('rechazar')}
            >
              {t.enviar}
            </button>
            <button type="button" className="enlace" onClick={() => setModo('ver')}>
              {t.cancelar}
            </button>
          </>
        ) : modo === 'si' ? (
          <>
            <button
              type="button"
              className="boton exito"
              disabled={ocupado || !llego.cuerpo}
              data-testid="gerencia-recarga-acreditar"
              onClick={() => void hacer('aprobar')}
            >
              {t.acreditar(r.conductor)}
            </button>
            <button type="button" className="enlace" onClick={() => setModo('ver')}>
              {t.cancelar}
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              className="boton exito"
              disabled={ocupado}
              data-testid="gerencia-recarga-si"
              onClick={() => setModo('si')}
            >
              {t.confirmar(r.conductor)}
            </button>
            <button
              type="button"
              className="boton secundario"
              disabled={ocupado}
              onClick={() => setModo('no')}
            >
              {t.noLlego(r.conductor)}
            </button>
          </>
        )
      }
    >
      <p>
        {r.pagadoEn === 'VES' && r.bs != null ? `${bsTexto(r.bs, idioma)} · ` : ''}
        {r.referencia}
        {r.bancoOrigenNombre ? ` · ${r.bancoOrigenNombre}` : ''}
      </p>
      {r.delGerente ? <p className="pista">{t.delGerente}</p> : null}
      {r.parecida ? (
        <p className="agente-aviso" role="status">
          {t.parecida(r.parecida)}
        </p>
      ) : null}
      <CapturaRecarga
        idioma={idioma}
        cargar={api.verFoto}
        ruta={`/datos/admin/recargas-pago-movil/${encodeURIComponent(r.id)}/captura`}
        texto={t.verCaptura}
      />
      {modo === 'si' ? (
        <MontoRecibido
          id={`gerencia-recibido-${r.id}`}
          r={r}
          idioma={idioma}
          dinero={dinero}
          monto={llego}
        />
      ) : null}
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
    </TarjetaCaso>
  );
}

export function RecargasGerencia({
  idioma,
  ciudades,
  agentes,
  dinero,
  alCambiar,
}: {
  idioma: Idioma;
  ciudades: CiudadR[];
  agentes: AgR[];
  dinero: (c: number) => string;
  alCambiar: () => void;
}) {
  const t = TEXTOS_RECARGAS_GERENCIA[idioma === 'en' ? 'en' : 'es'];
  const [atrasadas, setAtrasadas] = useState<RecargaG[] | null>(null);
  const [atendidas, setAtendidas] = useState<RecargaG[]>([]);
  const { visibles: atrasadasVisibles, selector: filtroCiudad } = useFiltroCiudad(
    atrasadas ?? [],
    idioma,
  );
  const [elegido, setElegido] = useState<Map<string, string>>(new Map());
  const [ok, setOk] = useState('');
  const [error, setError] = useState('');
  const cargar = useCallback(
    () =>
      pedir<{ recargas: RecargaG[]; atendidas?: RecargaG[] }>(
        'GET',
        '/datos/admin/recargas-pago-movil',
      )
        .then((r) => {
          setAtrasadas(r.recargas);
          setAtendidas(r.atendidas ?? []);
        })
        .catch((x: unknown) => setError(mensaje(x))),
    [],
  );
  useEffect(() => {
    void cargar();
  }, [cargar]);
  const activas = ciudades.filter((c) => c.activo);
  async function guardar(zona: string) {
    setError('');
    setOk('');
    try {
      const v = elegido.get(zona) ?? '';
      await pedir('PUT', `/datos/admin/agentes-ciudad/${encodeURIComponent(zona)}/recargas`, {
        agenteId: v || null,
      });
      setOk(t.guardado);
      alCambiar();
    } catch (x) {
      setError(mensaje(x));
    }
  }
  return (
    <section data-testid="recargas-gerencia">
      <h3>{t.titulo}</h3>
      <p className="pista">{t.ayuda}</p>
      {ok ? (
        <p className="agente-aviso exito" role="status">
          {ok}
        </p>
      ) : null}
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
      <h4>{t.atrasadas}</h4>
      {atrasadas?.length ? (
        <>
          {filtroCiudad}
          <ListaCasos testId="gerencia-recargas-atrasadas">
            {atrasadasVisibles.map((r) => (
              <Fila
                key={r.id}
                r={r}
                idioma={idioma}
                dinero={dinero}
                alTerminar={(texto) => {
                  setOk(texto);
                  void cargar();
                }}
              />
            ))}
          </ListaCasos>
        </>
      ) : atrasadas ? (
        <p className="pista">{t.ninguna}</p>
      ) : null}
      {atendidas.length ? (
        <>
          <h4>{t.atendidas}</h4>
          <ul className="recargar-lista" data-testid="gerencia-recargas-atendidas">
            {atendidas.map((r) => (
              <li key={r.id}>
                {r.conductor} · {r.ciudad} · {dinero(r.acreditado ?? r.monto)} · {r.referencia} ·{' '}
                <strong>{t.estado[r.estado ?? 'pendiente']}</strong>
                {textoPedidoYRecibido(r, idioma, dinero, ' · ')}
                {r.motivo ? ` · ${r.motivo}` : ''}
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {activas.length ? (
        <>
          <h4>{t.responsable}</h4>
          <ul className="recargar-lista">
            {activas.map((c) => {
              const deLaCiudad = agentes.filter(
                (a) => a.zonaId === c.zonaId && a.estado === 'activo',
              );
              const cambio = elegido.get(c.zonaId);
              const valor = cambio ?? c.recargasAgenteId ?? '';
              return (
                <li key={c.zonaId}>
                  <label className="campo">
                    {c.nombre}
                    <select
                      value={valor}
                      data-testid={`recargas-responsable-${c.zonaId}`}
                      onChange={(e) => setElegido(new Map(elegido).set(c.zonaId, e.target.value))}
                    >
                      <option value="">{t.elGerente}</option>
                      {deLaCiudad.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.nombre}
                        </option>
                      ))}
                    </select>
                  </label>
                  {cambio !== undefined && cambio !== (c.recargasAgenteId ?? '') ? (
                    <button type="button" className="boton" onClick={() => void guardar(c.zonaId)}>
                      {t.guardar}
                    </button>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </>
      ) : null}
    </section>
  );
}
