import { useCallback, useEffect, useState } from 'react';
import { MessageCircle, RefreshCw } from 'lucide-react';
import {
  arregloTrabada,
  enIdioma,
  ErrorApi,
  type Idioma,
  mensajeConductorTrabado,
  textoMotivoTrabada,
} from '@tumbite/compartido';
import type { CuentaTrabada } from '../panel/CuentasTrabadas';
import { pedir } from '../panel/api';
import { haceCuanto } from '../panel/armazon/Campana';

/**
 * C-CUENTAS-TRABADAS-GERENTE (9 dic 2026, Richard: «es su herramienta de trabajo diario») — todos los
 * países. La pestaña «Cuentas trabadas» del panel del Gerente de Zona, con su número en el menú:
 * los conductores de SUS zonas que pueden trabajar y no trabajan, con el mismo motivo y el mismo
 * consejo que ve el superadmin, el WhatsApp con el mensaje ya escrito (sale de su propio WhatsApp) y
 * «Volver a revisar». La lista la llena el reloj cada hora (`GET /datos/agent/team/stuck`); mirarla no
 * escribe nada.
 */
export type CuentaTrabadaGerente = CuentaTrabada & { telefono?: string | null };

export const TEXTOS_TRABADAS = {
  es: {
    // Corta para la barra de siete pestañas del celular: nunca una palabra partida.
    pestana: 'Trabadas',
    porResolverN: (n: number) =>
      n === 1 ? 'Una cuenta por resolver' : `${n} cuentas por resolver`,
    titulo: 'Cuentas trabadas',
    detalle:
      'Conductores de tu equipo que pueden trabajar y no están trabajando, con el motivo y lo que lo arregla. Se revisa sola cada hora.',
    vacio: 'Ninguna cuenta trabada. Todos los que pueden trabajar están recibiendo viajes.',
    cargando: 'Cargando las cuentas trabadas…',
    error: 'No pudimos leer la lista. Vuelve a intentar en un momento.',
    desde: 'Desde',
    whatsapp: 'WhatsApp',
    whatsappA: (n: string) => `Escribir por WhatsApp a ${n}`,
    sinNumero: 'No tiene celular guardado.',
    revisar: 'Volver a revisar',
    revisando: 'Revisando…',
    resuelta: (n: string) => `${n} ya puede trabajar: salió de la lista.`,
    sigue: (n: string) => `${n} sigue trabado. Escríbele para resolverlo.`,
  },
  en: {
    pestana: 'Stuck',
    porResolverN: (n: number) => (n === 1 ? 'One account to fix' : `${n} accounts to fix`),
    titulo: 'Stuck accounts',
    detalle:
      'Drivers on your team who can work but aren’t working, with the reason and what fixes it. Checked automatically every hour.',
    vacio: 'No stuck accounts. Everyone who can work is getting trips.',
    cargando: 'Loading stuck accounts…',
    error: 'We couldn’t load the list. Try again in a moment.',
    desde: 'Since',
    whatsapp: 'WhatsApp',
    whatsappA: (n: string) => `WhatsApp ${n}`,
    sinNumero: 'No phone number on file.',
    revisar: 'Check again',
    revisando: 'Checking…',
    resuelta: (n: string) => `${n} can work now and left the list.`,
    sigue: (n: string) => `${n} is still stuck. Message them to fix it.`,
  },
};

/** La lista y su número para la pestaña: el número baja al resolverse (C-CAMPANA). */
export function useTrabadasGerente(activo: boolean) {
  const [lista, setLista] = useState<CuentaTrabadaGerente[] | null>(null);
  const [fallo, setFallo] = useState(false);
  const [vuelta, setVuelta] = useState(0);
  useEffect(() => {
    if (!activo) return;
    let vivo = true;
    pedir<{ cuentas: CuentaTrabadaGerente[] }>('GET', '/datos/agent/team/stuck')
      .then((r) => {
        if (!vivo) return;
        setLista(r.cuentas);
        setFallo(false);
      })
      .catch((x: unknown) => {
        console.warn('gerente: no se pudo leer las cuentas trabadas', x);
        if (vivo) setFallo(true);
      });
    return () => {
      vivo = false;
    };
  }, [activo, vuelta]);
  const releer = useCallback(() => setVuelta((v) => v + 1), []);
  return { lista, fallo, porResolver: lista?.length ?? 0, releer };
}

function Fila({
  c,
  idioma,
  verZona,
  alRevisado,
}: {
  c: CuentaTrabadaGerente;
  idioma: Idioma;
  verZona: boolean;
  alRevisado: (aviso: string) => void;
}) {
  const t = enIdioma(TEXTOS_TRABADAS, idioma);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  const motivo = c.motivos[0]?.motivo ?? 'nunca_conectado';
  // El conductor lee en el idioma de su país: Estados Unidos en inglés, los demás en español.
  const suIdioma = c.zonaId?.startsWith('US-') ? 'en' : 'es';
  const numero = (c.telefono ?? '').replace(/\D/g, '');
  async function revisar() {
    setOcupado(true);
    setError('');
    try {
      const r = await pedir<{ motivos: string[] }>(
        'POST',
        `/datos/agent/team/stuck/${encodeURIComponent(c.conductorId)}/check`,
      );
      alRevisado(r.motivos.length ? t.sigue(c.nombre) : t.resuelta(c.nombre));
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    } finally {
      setOcupado(false);
    }
  }
  return (
    <li className="gerente-trabada" data-testid="gerente-trabada">
      <div className="gerente-persona-datos">
        <strong>{c.nombre}</strong>
        <small className="suave">
          {[c.codigo, verZona ? c.zona : null].filter(Boolean).join(' · ')}
        </small>
        <small className="suave">
          {t.desde}: {haceCuanto(c.desde, idioma)}
        </small>
        {c.motivos.map((m) => (
          <span key={m.motivo} className="gerente-trabada-motivo">
            <span className="gerente-estado falta">{textoMotivoTrabada(m.motivo, idioma)}</span>
            <small>{arregloTrabada(m.motivo, idioma, 'gerente')}</small>
          </span>
        ))}
      </div>
      <div className="gerente-persona-botones">
        {numero ? (
          <a
            className="boton"
            aria-label={t.whatsappA(c.nombre)}
            href={`https://wa.me/${numero}?text=${encodeURIComponent(mensajeConductorTrabado(motivo, c.nombre, suIdioma, 'gerente'))}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            <MessageCircle size={16} aria-hidden="true" />
            {t.whatsapp}
          </a>
        ) : (
          <small className="suave">{t.sinNumero}</small>
        )}
        <button
          type="button"
          className="boton secundario"
          disabled={ocupado}
          onClick={() => void revisar()}
        >
          <RefreshCw size={16} aria-hidden="true" />
          {ocupado ? t.revisando : t.revisar}
        </button>
        {error ? (
          <span className="error-campo" role="alert">
            {error}
          </span>
        ) : null}
      </div>
    </li>
  );
}

export function TrabadasGerente({
  idioma,
  lista,
  fallo,
  releer,
}: {
  idioma: Idioma;
  lista: CuentaTrabadaGerente[] | null;
  fallo: boolean;
  releer: () => void;
}) {
  const t = enIdioma(TEXTOS_TRABADAS, idioma);
  const [aviso, setAviso] = useState('');
  // Con varias zonas (C-GERENTE-DOS-ZONAS) cada fila dice de cuál es.
  const verZona = new Set((lista ?? []).map((c) => c.zonaId)).size > 1;
  return (
    <section className="agente-flujo gerente-trabadas" data-testid="agente-trabadas">
      <h1>{t.titulo}</h1>
      <p className="pista">{t.detalle}</p>
      {aviso ? (
        <p className="agente-aviso exito" role="status">
          {aviso}
        </p>
      ) : null}
      {fallo ? (
        <p className="error-general" role="alert">
          {t.error}
        </p>
      ) : null}
      {lista === null ? (
        fallo ? null : (
          <p className="pista">{t.cargando}</p>
        )
      ) : lista.length === 0 ? (
        <p className="pista" data-testid="agente-trabadas-vacio">
          {t.vacio}
        </p>
      ) : (
        <ul className="gerente-personas">
          {lista.map((c) => (
            <Fila
              key={c.conductorId}
              c={c}
              idioma={idioma}
              verZona={verZona}
              alRevisado={(a) => {
                setAviso(a);
                releer();
              }}
            />
          ))}
        </ul>
      )}
    </section>
  );
}
