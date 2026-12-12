import { useEffect, useState } from 'react';
import { type Idioma, ErrorApi, enIdioma } from '@tumbite/compartido';
import { pedir } from './api';
import { Insignia } from './diseno/Insignia';
import type { Tono } from './diseno/estados';
import { palabra } from './diseno/palabras';
import { useHora } from './horario';
import { AyudaAqui } from './AyudaAqui';

/**
 * C-HISTORIAL-COMUNICACIONES (2 dic 2026, Richard: «para uno saber qué se le envió o qué se conversó
 * con ese usuario») — todos los países. La pestaña «Mensajes» de la ficha de cliente, conductor,
 * comercio o Gerente de Zona: correo, SMS, WhatsApp, avisos al celular, Soporte y Camila, tickets y
 * el chat del pedido, del más nuevo al más viejo, con filtro por canal y el texto completo al tocar.
 *
 * Se abre a pedido (la lista se lee cuando alguien abre la pestaña) y mirarla no escribe nada.
 */
export const CANALES_MENSAJES = [
  'correo',
  'sms',
  'whatsapp',
  'push',
  'soporte',
  'ticket',
  'chat',
] as const;
export type CanalMensaje = (typeof CANALES_MENSAJES)[number];

export type MensajeCuenta = {
  id: string;
  canal: CanalMensaje;
  direccion: 'enviado' | 'recibido';
  autor: 'sistema' | 'camila' | 'soporte' | 'persona' | 'otro';
  asunto: string;
  texto: string;
  estado: string;
  fecha: string;
  referencia: string | null;
};

const T = {
  es: {
    titulo: 'Mensajes',
    resumen: 'Todo lo que se le envió y lo que se conversó con esta persona.',
    todos: 'Todos',
    canales: {
      correo: 'Correo',
      sms: 'SMS',
      whatsapp: 'WhatsApp',
      push: 'Avisos al celular',
      soporte: 'Chat de soporte',
      ticket: 'Tickets',
      chat: 'Chat del pedido',
    },
    filtro: 'Filtrar por canal',
    enviado: 'Enviado',
    recibido: 'Recibido',
    autores: {
      sistema: 'Divoox',
      camila: 'Camila',
      soporte: 'Soporte',
      persona: 'La persona',
      otro: 'La otra parte',
    },
    estados: {
      enviado: 'Enviado',
      enviando: 'Enviando',
      sent: 'Enviado',
      entregado: 'Entregado',
      delivered: 'Entregado',
      read: 'Leído',
      leido: 'Leído',
      recibido: 'Recibido',
      fallido: 'No salió',
      failed: 'No salió',
      error: 'No salió',
      rebotado: 'Rebotó',
      aplazado: 'Sale mañana (cupo del día)',
      omitido: 'No salió (cupo del día)',
      bloqueado: 'Frenado',
      sin_destino: 'Sin destino',
      abierto: 'Abierto',
      respondido: 'Respondido',
      cerrado: 'Cerrado',
    },
    asuntos: {
      codigo_telefono: 'Código para confirmar el celular',
      codigo_recuperar: 'Código para recuperar la cuenta',
      aviso_clave_cambiada: 'Se cambió la contraseña',
      registro_recordatorio: 'Recordatorio del registro',
    },
    ref: 'Referencia',
    verTodo: 'Ver el texto completo',
    verMenos: 'Ver menos',
    vacio: 'No hay mensajes en este canal.',
    vacioTodo: 'Todavía no se le ha enviado nada a esta persona.',
    cargando: 'Cargando…',
    nota: 'Los códigos de acceso y los enlaces con llave se ven tapados.',
  },
  en: {
    titulo: 'Messages',
    resumen: 'Everything that was sent to this person and every conversation with them.',
    todos: 'All',
    canales: {
      correo: 'Email',
      sms: 'SMS',
      whatsapp: 'WhatsApp',
      push: 'Phone notifications',
      soporte: 'Support chat',
      ticket: 'Tickets',
      chat: 'Order chat',
    },
    filtro: 'Filter by channel',
    enviado: 'Sent',
    recibido: 'Received',
    autores: {
      sistema: 'Divoox',
      camila: 'Camila',
      soporte: 'Support',
      persona: 'This person',
      otro: 'The other party',
    },
    estados: {
      enviado: 'Sent',
      enviando: 'Sending',
      sent: 'Sent',
      entregado: 'Delivered',
      delivered: 'Delivered',
      read: 'Read',
      leido: 'Read',
      recibido: 'Received',
      fallido: 'Not sent',
      failed: 'Not sent',
      error: 'Not sent',
      rebotado: 'Bounced',
      aplazado: 'Goes out tomorrow (daily limit)',
      omitido: 'Not sent (daily limit)',
      bloqueado: 'Held',
      sin_destino: 'No destination',
      abierto: 'Open',
      respondido: 'Answered',
      cerrado: 'Closed',
    },
    asuntos: {
      codigo_telefono: 'Code to confirm the phone',
      codigo_recuperar: 'Code to recover the account',
      aviso_clave_cambiada: 'Password changed',
      registro_recordatorio: 'Sign-up reminder',
    },
    ref: 'Reference',
    verTodo: 'Show full text',
    verMenos: 'Show less',
    vacio: 'No messages on this channel.',
    vacioTodo: 'Nothing has been sent to this person yet.',
    cargando: 'Loading…',
    nota: 'Access codes and links with keys are hidden.',
  },
};

const TONOS = new Map<string, Tono>([
  ['entregado', 'hecho'],
  ['delivered', 'hecho'],
  ['read', 'hecho'],
  ['leido', 'hecho'],
  ['respondido', 'hecho'],
  ['cerrado', 'apagado'],
  ['fallido', 'problema'],
  ['failed', 'problema'],
  ['error', 'problema'],
  ['rebotado', 'problema'],
  ['omitido', 'problema'],
  ['bloqueado', 'problema'],
  ['sin_destino', 'problema'],
]);
export const tonoMensaje = (estado: string): Tono => TONOS.get(estado) ?? 'pendiente';

/** Un texto largo se corta en la lista y se ve entero al tocar «Ver el texto completo». */
export const LARGO_CORTO = 220;

function Fila({ m, idioma }: { m: MensajeCuenta; idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const h = useHora(idioma);
  const [abierto, setAbierto] = useState(false);
  const largo = m.texto.length > LARGO_CORTO;
  // Un código del servidor («codigo_telefono») se dice en palabras con su tabla; uno que la tabla no
  // conoce no se muestra (el texto ya lo dice, y nunca sale un código crudo ni en el otro idioma).
  // Un asunto escrito (el de un correo, un aviso o un ticket) va tal cual.
  const asunto = /^[a-z0-9_]+$/.test(m.asunto)
    ? (new Map(Object.entries(t.asuntos)).get(m.asunto) ?? '')
    : m.asunto;
  return (
    <li className="mensajes-fila" data-canal={m.canal} data-testid="mensaje-cuenta">
      <div className="mensajes-cabeza">
        <strong>{palabra(t.canales, m.canal)}</strong>
        <span>
          {m.direccion === 'recibido' ? t.recibido : t.enviado} · {palabra(t.autores, m.autor)}
        </span>
        <time dateTime={m.fecha}>{h.fecha(m.fecha, null)}</time>
        {m.estado ? (
          <Insignia tono={tonoMensaje(m.estado)}>{palabra(t.estados, m.estado)}</Insignia>
        ) : null}
      </div>
      {asunto ? <p className="mensajes-asunto">{asunto}</p> : null}
      {m.texto ? (
        <p className="mensajes-texto">
          {abierto || !largo ? m.texto : `${m.texto.slice(0, LARGO_CORTO).trimEnd()}…`}
        </p>
      ) : null}
      {largo ? (
        <button
          type="button"
          className="enlace"
          aria-expanded={abierto}
          onClick={() => setAbierto((x) => !x)}
        >
          {abierto ? t.verMenos : t.verTodo}
        </button>
      ) : null}
      {m.referencia ? (
        <p className="mensajes-ref">
          {t.ref}: <span className="super-id">{m.referencia}</span>
        </p>
      ) : null}
    </li>
  );
}

export function MensajesCuenta({ ruta, idioma }: { ruta: string; idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const [abierta, setAbierta] = useState(false);
  const [canal, setCanal] = useState<CanalMensaje | null>(null);
  const pedida = `${ruta}?idioma=${idioma}${canal ? `&canal=${canal}` : ''}`;
  // La respuesta se guarda con la consulta que la pidió: al cambiar de filtro no se ve la anterior.
  const [res, setRes] = useState<{ de: string; lista?: MensajeCuenta[]; error?: string } | null>(
    null,
  );
  useEffect(() => {
    if (!abierta) return;
    let vivo = true;
    pedir<{ mensajes: MensajeCuenta[] }>('GET', pedida)
      .then((r) => vivo && setRes({ de: pedida, lista: r.mensajes }))
      .catch(
        (e: unknown) =>
          vivo && setRes({ de: pedida, error: e instanceof ErrorApi ? e.message : String(e) }),
      );
    return () => {
      vivo = false;
    };
  }, [abierta, pedida]);
  const actual = res?.de === pedida ? res : null;
  return (
    <details
      className="tarjeta-form mensajes-cuenta"
      onToggle={(e) => setAbierta((e.currentTarget as HTMLDetailsElement).open)}
      data-testid="mensajes-cuenta"
    >
      <summary>
        <h2>{t.titulo}</h2>
        <span className="mensajes-resumen">{t.resumen}</span>
      </summary>
      <div className="mensajes-barra">
        <div className="super-filtros" role="group" aria-label={t.filtro}>
          {[null, ...CANALES_MENSAJES].map((c) => (
            <button
              key={c ?? 'todos'}
              type="button"
              aria-pressed={canal === c}
              className={canal === c ? 'activa' : undefined}
              onClick={() => setCanal(c)}
            >
              {c ? palabra(t.canales, c) : t.todos}
            </button>
          ))}
        </div>
        <AyudaAqui guia="user-messages-history" idioma={idioma} />
      </div>
      <p className="mensajes-nota">{t.nota}</p>
      {!abierta ? null : actual?.error ? (
        <p role="alert">{actual.error}</p>
      ) : !actual?.lista ? (
        <p role="status" aria-busy="true">
          {t.cargando}
        </p>
      ) : actual.lista.length === 0 ? (
        <p role="status">{canal ? t.vacio : t.vacioTodo}</p>
      ) : (
        <ul className="mensajes-lista">
          {actual.lista.map((m) => (
            <Fila key={m.id} m={m} idioma={idioma} />
          ))}
        </ul>
      )}
    </details>
  );
}
