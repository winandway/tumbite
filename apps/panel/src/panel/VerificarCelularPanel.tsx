import { useCallback, useEffect, useState } from 'react';
import {
  type Idioma,
  ErrorApi,
  almacenNavegador,
  enIdioma,
  useBorrador,
} from '@tumbite/compartido';
import { pedir } from './api';
import { usePermisos } from './permisosPanel';
import { AyudaAqui } from './AyudaAqui';
import { TarjetaAvance } from './armazon/Piezas';

/**
 * C-CODIGO-LLEGA (6 dic 2026, Richard por Gerencia) — todos los países. Lo del equipo para que la gente
 * confirme su celular:
 * - `MandarEnlaceVerificar`: «Mandarle el enlace para verificar» (ficha del cliente, del conductor y
 *   el ticket). Manda la plantilla «divoox_verificar_celular» por WhatsApp, una vez cada 24 horas.
 * - `SinVerificarLista`: en Clientes y Conductores, el filtro «Celular sin verificar» con su número y
 *   «Enviar a todos los sin verificar» (poco a poco, con barra, registro y «Parar»).
 * - `AjustesVerificarCelular`: en Configuración, el interruptor del envío a todos (APAGADO de fábrica:
 *   solo se enciende con la orden de Richard) y sus topes.
 * La explicación para el equipo está en la ayuda interna «?» (nunca en Docs públicos).
 */
const T = {
  es: {
    enlace: 'Mandarle el enlace para verificar',
    enviando: 'Enviando…',
    enlaceListo:
      'Listo: le llegó por WhatsApp el enlace para confirmar su celular. Se puede volver a mandar en 24 horas.',
    filtro: (n: number | null) =>
      n === null ? 'Celular sin verificar' : `Celular sin verificar: ${n}`,
    quitarFiltro: 'Ver todos',
    enviarTodos: 'Enviar a todos los sin verificar',
    apagado:
      'El envío a todos está apagado. Se enciende en Configuración, con la orden de Richard.',
    confirmar: (n: number) =>
      `Se le mandará por WhatsApp el enlace para confirmar el celular a ${n} personas, poco a poco. Se frena solo si Meta empieza a rechazar mensajes. ¿Empezar?`,
    tanda: 'Envío a todos los sin verificar',
    avance: (h: number, t: number) => `${h} de ${t}`,
    detalle: (e: number, f: number, o: number) =>
      `Enviados: ${e} · No salieron: ${f} · Saltados: ${o}`,
    parar: 'Parar',
    estados: {
      corriendo: 'Enviando poco a poco',
      parada: 'Parado',
      frenada: 'Frenado solo',
      terminada: 'Terminado',
    } as Record<string, string>,
    motivos: {
      parada_a_mano: 'lo paró alguien del equipo',
      interruptor_apagado: 'apagaron el interruptor en Configuración',
      calidad_baja: 'Meta bajó la calidad del número de WhatsApp',
      muchos_fallidos: 'demasiados mensajes no salieron',
      sin_meta: 'WhatsApp de Meta no está conectado',
      plantilla_no_aprobada: 'la plantilla todavía no está aprobada en Meta',
    } as Record<string, string>,
    registro: 'Últimos envíos',
    estadoMensaje: {
      enviando: 'enviando',
      enviado: 'enviado',
      entregado: 'entregado',
      leido: 'leído',
      fallido: 'no salió',
    } as Record<string, string>,
    ajustes: 'Enviar a todos el enlace para confirmar el celular',
    ajustesAyuda:
      'Apagado de fábrica. Solo se enciende con la orden de Richard. Va poco a poco y se frena solo si Meta empieza a rechazar mensajes o baja la calidad del número.',
    encendido: 'Encendido',
    porMinuto: 'Mensajes por minuto (de 1 a 60)',
    topeDia: 'Tope de mensajes por día',
    maxFallidos: 'Se frena si no salen más de este porcentaje',
    minMuestra: '…contando desde este número de mensajes',
    guardar: 'Guardar',
    guardado: 'Guardado.',
  },
  en: {
    enlace: 'Send them the link to verify',
    enviando: 'Sending…',
    enlaceListo:
      'Done: they got the link to confirm their phone on WhatsApp. It can be sent again in 24 hours.',
    filtro: (n: number | null) => (n === null ? 'Phone not verified' : `Phone not verified: ${n}`),
    quitarFiltro: 'See everyone',
    enviarTodos: 'Send to everyone not verified',
    apagado: 'Sending to everyone is off. It is turned on in Configuration, on Richard’s order.',
    confirmar: (n: number) =>
      `${n} people will get the link to confirm their phone on WhatsApp, a few at a time. It stops on its own if Meta starts rejecting messages. Start?`,
    tanda: 'Sending to everyone not verified',
    avance: (h: number, t: number) => `${h} of ${t}`,
    detalle: (e: number, f: number, o: number) => `Sent: ${e} · Failed: ${f} · Skipped: ${o}`,
    parar: 'Stop',
    estados: {
      corriendo: 'Sending a few at a time',
      parada: 'Stopped',
      frenada: 'Stopped on its own',
      terminada: 'Finished',
    } as Record<string, string>,
    motivos: {
      parada_a_mano: 'a team member stopped it',
      interruptor_apagado: 'the switch was turned off in Configuration',
      calidad_baja: 'Meta lowered the WhatsApp number’s quality',
      muchos_fallidos: 'too many messages failed',
      sin_meta: 'Meta WhatsApp is not connected',
      plantilla_no_aprobada: 'the template is not approved by Meta yet',
    } as Record<string, string>,
    registro: 'Latest sends',
    estadoMensaje: {
      enviando: 'sending',
      enviado: 'sent',
      entregado: 'delivered',
      leido: 'read',
      fallido: 'failed',
    } as Record<string, string>,
    ajustes: 'Send everyone the link to confirm their phone',
    ajustesAyuda:
      'Off by default. Only turned on by Richard’s order. It goes a few at a time and stops on its own if Meta starts rejecting messages or lowers the number’s quality.',
    encendido: 'On',
    porMinuto: 'Messages per minute (1 to 60)',
    topeDia: 'Daily message cap',
    maxFallidos: 'Stops if more than this percentage fails',
    minMuestra: '…counting from this many messages',
    guardar: 'Save',
    guardado: 'Saved.',
  },
};

const mensajeDe = (x: unknown) => (x instanceof ErrorApi ? x.message : String(x));
/** Busca un texto por su clave sin indexar el objeto a mano (regla de seguridad del lint). */
const textoDe = (lista: Record<string, string>, clave: string | null) =>
  clave ? new Map(Object.entries(lista)).get(clave) : undefined;
const deRol = (n: Record<RolVerificar, number>, rol: RolVerificar) =>
  rol === 'repartidor' ? n.repartidor : n.cliente;

export type RolVerificar = 'cliente' | 'repartidor';
type Ajustes = {
  encendido: boolean;
  porMinuto: number;
  topeDia: number;
  maxFallidosPct: number;
  minMuestra: number;
};
type Tanda = {
  id: string;
  rol: RolVerificar;
  estado: 'corriendo' | 'parada' | 'frenada' | 'terminada';
  motivo: string | null;
  total: number;
  enviados: number;
  fallidos: number;
  omitidos: number;
};
export type EstadoVerificar = {
  sinVerificar: Record<RolVerificar, number>;
  ajustes: Ajustes;
  tanda: Tanda | null;
  registro: { id: string; nombre: string; estado: string; creado_en: string }[];
};

/** Una respuesta incompleta (un servidor viejo, por ejemplo) no rompe la lista: no se muestra nada. */
function estadoValido(d: unknown): EstadoVerificar | null {
  const e = d as Partial<EstadoVerificar> | null;
  if (!e || typeof e !== 'object' || !e.sinVerificar || !e.ajustes) return null;
  return {
    sinVerificar: e.sinVerificar,
    ajustes: e.ajustes,
    tanda: e.tanda ?? null,
    registro: Array.isArray(e.registro) ? e.registro : [],
  };
}

/** «Mandarle el enlace para verificar», para una persona. */
export function MandarEnlaceVerificar({ id, idioma }: { id: string; idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const puede = usePermisos().puedeVer('clientes.corregir_correo');
  const [estado, setEstado] = useState<'listo' | 'enviando' | 'hecho'>('listo');
  const [error, setError] = useState('');
  if (!puede) return null;
  return (
    <div className="mandar-enlace-verificar" data-testid="mandar-enlace-verificar">
      {estado !== 'hecho' ? (
        <button
          type="button"
          className="boton secundario"
          disabled={estado === 'enviando'}
          onClick={() => {
            setEstado('enviando');
            setError('');
            pedir('POST', `/datos/admin/usuarios/${encodeURIComponent(id)}/telefono/enlace`, {})
              .then(() => setEstado('hecho'))
              .catch((x: unknown) => {
                setError(mensajeDe(x));
                setEstado('listo');
              });
          }}
        >
          {estado === 'enviando' ? t.enviando : t.enlace}
        </button>
      ) : (
        <p className="texto-exito" role="status">
          {t.enlaceListo}
        </p>
      )}
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** En Clientes y Conductores: el filtro con su número y el envío a todos. */
export function SinVerificarLista({
  rol,
  idioma,
  activo,
  alCambiar,
}: {
  rol: RolVerificar;
  idioma: Idioma;
  /** El filtro «Celular sin verificar» está puesto. */
  activo: boolean;
  alCambiar: (activo: boolean) => void;
}) {
  const t = enIdioma(T, idioma);
  const { puedeVer } = usePermisos();
  const puedeContar = puedeVer('marketing.ver');
  const puedeEnviar = puedeVer('marketing.enviar');
  const [e, setE] = useState<EstadoVerificar | null>(null);
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);

  const cargar = useCallback(() => {
    if (!puedeContar) return Promise.resolve();
    return pedir<EstadoVerificar>('GET', `/datos/admin/verificar-celular?rol=${rol}`)
      .then((d) => setE(estadoValido(d)))
      .catch((x: unknown) => setError(mensajeDe(x)));
  }, [puedeContar, rol]);
  useEffect(() => {
    void cargar();
  }, [cargar]);
  // Mientras la tanda corre, se mira cada 10 segundos (solo leer: no escribe nada).
  const corriendo = e?.tanda?.estado === 'corriendo';
  useEffect(() => {
    if (!corriendo) return;
    const reloj = setInterval(() => void cargar(), 10_000);
    return () => clearInterval(reloj);
  }, [corriendo, cargar]);

  const n = e ? deRol(e.sinVerificar, rol) : null;

  async function empezar() {
    if (!e || ocupado) return;
    if (!window.confirm(t.confirmar(deRol(e.sinVerificar, rol)))) return;
    setOcupado(true);
    setError('');
    try {
      await pedir('POST', '/datos/admin/verificar-celular/tanda', { rol, confirmar: true });
      await cargar();
    } catch (x) {
      setError(mensajeDe(x));
    } finally {
      setOcupado(false);
    }
  }

  async function parar() {
    if (!e?.tanda || ocupado) return;
    setOcupado(true);
    try {
      await pedir(
        'POST',
        `/datos/admin/verificar-celular/tanda/${encodeURIComponent(e.tanda.id)}/parar`,
        {},
      );
      await cargar();
    } catch (x) {
      setError(mensajeDe(x));
    } finally {
      setOcupado(false);
    }
  }

  const tanda = e?.tanda ?? null;
  const hechos = tanda ? tanda.enviados + tanda.fallidos + tanda.omitidos : 0;
  return (
    <div className="sin-verificar-lista" data-testid="sin-verificar-lista">
      <div className="fila-acciones">
        <button
          type="button"
          className={activo ? 'boton chico' : 'boton secundario chico'}
          aria-pressed={activo}
          data-testid="filtro-sin-verificar"
          onClick={() => alCambiar(!activo)}
        >
          {activo ? t.quitarFiltro : t.filtro(n)}
        </button>
        {puedeEnviar && e && !corriendo ? (
          <button
            type="button"
            className="boton secundario chico"
            data-testid="enviar-todos-sin-verificar"
            disabled={!e.ajustes.encendido || ocupado || deRol(e.sinVerificar, rol) === 0}
            onClick={() => void empezar()}
          >
            {t.enviarTodos}
          </button>
        ) : null}
        <AyudaAqui guia="phone-verification-team" idioma={idioma} />
      </div>
      {puedeEnviar && e && !e.ajustes.encendido ? (
        <p className="pista" data-testid="envio-todos-apagado">
          {t.apagado}
        </p>
      ) : null}
      {tanda ? (
        <div className="tanda-verificar" data-testid="tanda-verificar">
          <TarjetaAvance
            titulo={`${t.tanda} · ${textoDe(t.estados, tanda.estado) ?? tanda.estado}`}
            porcentaje={tanda.total ? (hechos * 100) / tanda.total : 0}
            detalle={`${t.avance(hechos, tanda.total)} · ${t.detalle(tanda.enviados, tanda.fallidos, tanda.omitidos)}${
              textoDe(t.motivos, tanda.motivo) ? ` · ${textoDe(t.motivos, tanda.motivo)}` : ''
            }`}
            tono={tanda.estado === 'frenada' ? 'problema' : 'exito'}
          />
          {corriendo && puedeEnviar ? (
            <button
              type="button"
              className="boton secundario chico"
              data-testid="parar-tanda"
              disabled={ocupado}
              onClick={() => void parar()}
            >
              {t.parar}
            </button>
          ) : null}
          {e && e.registro.length ? (
            <details>
              <summary>{t.registro}</summary>
              <ul className="lista-simple" data-testid="registro-tanda">
                {e.registro.map((r) => (
                  <li key={`${r.id}-${r.creado_en}`}>
                    {r.nombre} · {textoDe(t.estadoMensaje, r.estado) ?? r.estado}
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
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

/** En Configuración: el interruptor del envío a todos y sus topes. */
export function AjustesVerificarCelular({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const puedeGuardar = usePermisos().puedeVer('marketing.editar');
  const b = useBorrador<Ajustes>({
    formulario: 'verificar-celular-ajustes',
    cuenta: 'superadmin',
    inicial: { encendido: false, porMinuto: 5, topeDia: 250, maxFallidosPct: 15, minMuestra: 20 },
    almacen: almacenNavegador,
  });
  const { cargarBase } = b;
  const [listo, setListo] = useState(false);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => {
    pedir<EstadoVerificar>('GET', '/datos/admin/verificar-celular')
      .then((d) => {
        const v = estadoValido(d);
        if (v) cargarBase(v.ajustes);
        setListo(true);
      })
      .catch((x: unknown) => setError(mensajeDe(x)));
  }, [cargarBase]);

  async function guardar() {
    setOcupado(true);
    setError('');
    setOk('');
    try {
      const r = await pedir<{ ajustes: Ajustes }>(
        'PUT',
        '/datos/admin/verificar-celular/ajustes',
        b.valores,
      );
      b.cargar(r.ajustes);
      setOk(t.guardado);
    } catch (x) {
      setError(mensajeDe(x));
    } finally {
      setOcupado(false);
    }
  }

  const numero = (
    clave: Exclude<keyof Ajustes, 'encendido'>,
    etiqueta: string,
    min: number,
    max: number,
  ) => (
    <label className="campo">
      <span>{etiqueta}</span>
      <input
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        value={new Map(Object.entries(b.valores)).get(clave) as number}
        onChange={(ev) =>
          b.cambiar(clave, Math.max(min, Math.min(max, Number(ev.target.value) || min)))
        }
      />
    </label>
  );

  return (
    <section className="flex-tarjeta" data-testid="ajustes-verificar-celular">
      <h2>
        {t.ajustes} <AyudaAqui guia="phone-verification-team" idioma={idioma} />
      </h2>
      <p className="pista">{t.ajustesAyuda}</p>
      {listo ? (
        <form
          onSubmit={(ev) => {
            ev.preventDefault();
            void guardar();
          }}
        >
          <fieldset className="rez-sin-marco" disabled={!puedeGuardar || ocupado}>
            <label className="campo-casilla">
              <input
                type="checkbox"
                data-testid="verificar-celular-encendido"
                checked={b.valores.encendido}
                onChange={(ev) => b.cambiar('encendido', ev.target.checked)}
              />{' '}
              {t.encendido}
            </label>
            {numero('porMinuto', t.porMinuto, 1, 60)}
            {numero('topeDia', t.topeDia, 1, 100000)}
            {numero('maxFallidosPct', t.maxFallidos, 1, 100)}
            {numero('minMuestra', t.minMuestra, 5, 1000)}
            <button type="submit" className="boton">
              {t.guardar}
            </button>
          </fieldset>
        </form>
      ) : null}
      {ok ? (
        <p className="texto-exito" role="status">
          {ok}
        </p>
      ) : null}
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  );
}
