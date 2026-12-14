import { useEffect, useState } from 'react';
import {
  ErrorApi,
  type Idioma,
  almacenNavegador,
  enIdioma,
  normalizarGrupoWhatsapp,
  useBorrador,
} from '@tumbite/compartido';
import { pedir } from './api';
import { AyudaAqui } from './AyudaAqui';

/**
 * C-BIENVENIDA-GRUPO-ZONA (9 dic 2026) — todos los países. El grupo de WhatsApp de la zona, desde la
 * ficha de la zona. Es el mismo que el Gerente de Zona carga en «Datos para mi equipo»: gana el último
 * que se guardó. Con enlace, quien se registra en la zona ve la bienvenida con «Entrar al grupo»; sin
 * enlace, la bienvenida no sale.
 *
 * C-GRUPOS-POR-PUBLICO (14 dic 2026): la ficha muestra los TRES grupos de la zona, cada uno aparte
 * (conductores, clientes, comercios). Cada enlace solo le llega a su público.
 */
export type PublicoGrupo = 'conductores' | 'clientes' | 'comercios';
const POR_PUBLICO = {
  es: {
    clientes: {
      titulo: 'Grupo de clientes',
      ayuda:
        'Solo lo ven los clientes de esta zona, en la app Divoox y en la web: una sola vez la bienvenida con «Entrar al grupo», y después en «Mi cuenta». Conductores y comercios nunca lo ven. Sin enlace, los clientes no ven ningún grupo.',
    },
    comercios: {
      titulo: 'Grupo de restaurantes y comercios',
      ayuda:
        'Solo lo ven los restaurantes y comercios de esta zona, en Divoox Merchant y en su panel. Clientes y conductores nunca lo ven. Sin enlace, los comercios no ven ningún grupo.',
    },
  },
  en: {
    clientes: {
      titulo: 'Customer group',
      ayuda:
        'Only customers in this zone see it, in the Divoox app and on the web: the welcome with "Join the group" once, and then under "My account". Drivers and businesses never see it. Without a link, customers see no group.',
    },
    comercios: {
      titulo: 'Restaurants and stores group',
      ayuda:
        'Only restaurants and stores in this zone see it, in Divoox Merchant and in their panel. Customers and drivers never see it. Without a link, businesses see no group.',
    },
  },
};
const T = {
  es: {
    titulo: 'Grupo de conductores',
    ayuda:
      'Es un grupo de conductores y gerentes: cada conductor que se registra en esta zona ve una sola vez, en Divoox Driver, la bienvenida con «Entrar al grupo». Los clientes nunca lo ven. Sin enlace, la bienvenida no sale.',
    hoy: 'Hoy:',
    nadie: 'sin grupo. La bienvenida no sale en esta zona.',
    deGerente: (n: string) => `lo cargó el Gerente de Zona${n ? ` (${n})` : ''}`,
    deEquipo: 'lo cargó el equipo de Divoox',
    gerente: (n: string) =>
      `El Gerente de Zona (${n}) también puede cambiarlo en su panel. Gana el último que se guarda.`,
    casilla: 'Enlace de invitación del grupo',
    bien: 'Es un enlace de grupo de WhatsApp.',
    mal: 'Ese enlace abre un chat, no un grupo. Pega el enlace de invitación del grupo (empieza con chat.whatsapp.com).',
    guardar: 'Guardar grupo',
    quitar: 'Quitar grupo',
    guardado: 'Grupo guardado',
    quitado: 'Grupo quitado: la bienvenida ya no sale en esta zona.',
    confirmarQuitar:
      '¿Quitar el grupo de esta zona? Quien se registre aquí dejará de ver la bienvenida hasta que cargues otro.',
    nombre: 'Nombre del grupo (lo ven en su cuenta)',
    nombreEn: 'Nombre del grupo en inglés',
    nombrePista:
      'Ej.: «Grupo de soporte de Valencia · Gerente de Operaciones». Vacío = «Grupo de tu zona».',
  },
  en: {
    titulo: 'Drivers group',
    ayuda:
      'It is a group for drivers and managers: every driver who signs up in this zone sees the welcome with "Join the group" once, in Divoox Driver. Customers never see it. Without a link, the welcome does not show.',
    hoy: 'Now:',
    nadie: 'no group. The welcome does not show in this zone.',
    deGerente: (n: string) => `added by the Zone Manager${n ? ` (${n})` : ''}`,
    deEquipo: 'added by the Divoox team',
    gerente: (n: string) =>
      `The Zone Manager (${n}) can also change it in their panel. The last one saved wins.`,
    casilla: 'Group invite link',
    bien: 'This is a WhatsApp group link.',
    mal: 'That link opens a chat, not a group. Paste the group invite link (it starts with chat.whatsapp.com).',
    guardar: 'Save group',
    quitar: 'Remove group',
    guardado: 'Group saved',
    quitado: 'Group removed: the welcome no longer shows in this zone.',
    confirmarQuitar:
      'Remove this zone group? People who sign up here will stop seeing the welcome until you add another one.',
    nombre: 'Group name (shown in their account)',
    nombreEn: 'Group name in English',
    nombrePista: 'E.g. "Valencia support group · Operations Manager". Empty = "Your zone group".',
  },
};

type Grupo = {
  url: string;
  /** C-GRUPO-SOPORTE-ZONA: el nombre que ven en su cuenta (es / en). */
  nombre?: string;
  nombreEn?: string;
  fuente: 'gerente' | 'equipo';
  actualizadoEn: string | null;
} | null;
type Respuesta = {
  grupo: Grupo;
  grupos?: Record<PublicoGrupo, Grupo>;
  gerente: string | null;
};

export function GrupoZona({
  zonaId,
  idioma,
  publico = 'conductores',
}: {
  zonaId: string;
  idioma: Idioma;
  publico?: PublicoGrupo;
}) {
  const base = enIdioma(T, idioma);
  const t =
    publico === 'conductores'
      ? base
      : {
          ...base,
          ...(publico === 'clientes'
            ? enIdioma(POR_PUBLICO, idioma).clientes
            : enIdioma(POR_PUBLICO, idioma).comercios),
        };
  const sufijo = publico === 'conductores' ? '' : `-${publico}`;
  const [datos, setDatos] = useState<Respuesta | null>(null);
  // C-BORRADOR-TODOS: el enlace pegado no se pierde si la página se cierra antes de guardar.
  const b = useBorrador({
    formulario: `grupo-zona-${zonaId}${sufijo}`,
    inicial: { enlace: '', nombre: '', nombreEn: '', tocado: '' },
    almacen: almacenNavegador,
  });
  const texto = b.valores.enlace;
  const setTexto = (x: string) => b.cambiar('enlace', x);
  // C-GRUPO-SOPORTE-ZONA: el nombre del grupo; hasta que se toca, muestra el guardado.
  const actual: Grupo =
    publico === 'conductores'
      ? (datos?.grupo ?? null)
      : publico === 'clientes'
        ? (datos?.grupos?.clientes ?? null)
        : (datos?.grupos?.comercios ?? null);
  const nombreGuardado = { es: actual?.nombre ?? '', en: actual?.nombreEn ?? '' };
  const tocado = b.valores.tocado === '1';
  const nombre = tocado ? b.valores.nombre : nombreGuardado.es;
  const nombreEn = tocado ? b.valores.nombreEn : nombreGuardado.en;
  const cambiarNombre = (campo: 'nombre' | 'nombreEn', x: string) => {
    if (!tocado) {
      b.cambiar('nombre', nombreGuardado.es);
      b.cambiar('nombreEn', nombreGuardado.en);
      b.cambiar('tocado', '1');
    }
    b.cambiar(campo, x);
  };
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');

  useEffect(() => {
    let vivo = true;
    pedir<Respuesta>('GET', `/datos/admin/zonas/${zonaId}/grupo-whatsapp`)
      .then((r) => {
        if (vivo) setDatos(r);
      })
      .catch((x: unknown) => {
        if (vivo) setError(x instanceof ErrorApi ? x.message : String(x));
      });
    return () => {
      vivo = false;
    };
  }, [zonaId]);

  const escrito = texto.trim();
  const valido = escrito ? normalizarGrupoWhatsapp(escrito) : null;
  const mal = Boolean(escrito) && !valido;

  async function guardar(url: string | null) {
    setError('');
    setAviso('');
    try {
      const r = await pedir<Respuesta>('PUT', `/datos/admin/zonas/${zonaId}/grupo-whatsapp`, {
        grupoUrl: url,
        publico,
        ...(url ? { nombre: nombre.trim(), nombreEn: nombreEn.trim() } : {}),
      });
      setDatos(r);
      void b.limpiar();
      setAviso(url ? t.guardado : t.quitado);
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    }
  }

  const g = actual;
  // Se guarda con el enlace nuevo o, sin escribir otro, con el que ya está (para cambiar solo el nombre).
  const aGuardar = valido ?? (escrito ? null : (g?.url ?? null));
  return (
    <form
      className="formulario"
      style={{ flexBasis: '100%' }}
      data-testid={`grupo-zona-${zonaId}${sufijo}`}
      onSubmit={(e) => {
        e.preventDefault();
        if (aGuardar) void guardar(aGuardar);
      }}
    >
      <strong>
        {t.titulo} <AyudaAqui guia="zone-whatsapp-group" parrafo={0} idioma={idioma} />
      </strong>
      <span className="pista">{t.ayuda}</span>
      <span>
        {t.hoy}{' '}
        {g ? (
          <>
            <a href={g.url} target="_blank" rel="noreferrer">
              {g.url}
            </a>{' '}
            · {g.fuente === 'gerente' ? t.deGerente(datos?.gerente ?? '') : t.deEquipo}
          </>
        ) : (
          t.nadie
        )}
      </span>
      {datos?.gerente ? <span className="pista">{t.gerente(datos.gerente)}</span> : null}
      <label className="campo">
        <span>{t.casilla}</span>
        <input
          type="url"
          inputMode="url"
          placeholder="https://chat.whatsapp.com/…"
          value={texto}
          aria-invalid={mal}
          onChange={(e) => setTexto(e.target.value)}
          data-testid={`grupo-zona-casilla-${zonaId}${sufijo}`}
        />
        {valido ? <small className="campo-bien">✓ {t.bien}</small> : null}
        {mal ? (
          <small className="campo-error" role="alert">
            {t.mal}
          </small>
        ) : null}
      </label>
      <label className="campo">
        <span>{t.nombre}</span>
        <input
          type="text"
          maxLength={80}
          value={nombre}
          onChange={(e) => cambiarNombre('nombre', e.target.value)}
          data-testid={`grupo-zona-nombre-${zonaId}${sufijo}`}
        />
        <small className="pista">{t.nombrePista}</small>
      </label>
      <label className="campo">
        <span>{t.nombreEn}</span>
        <input
          type="text"
          maxLength={80}
          value={nombreEn}
          onChange={(e) => cambiarNombre('nombreEn', e.target.value)}
          data-testid={`grupo-zona-nombre-en-${zonaId}${sufijo}`}
        />
      </label>
      {error && <p className="error">{error}</p>}
      {aviso && <p className="exito">{aviso}</p>}
      <span style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button type="submit" className="boton secundario chico" disabled={!aGuardar}>
          {t.guardar}
        </button>
        {g ? (
          <button
            type="button"
            className="boton terciario chico"
            onClick={() => {
              if (window.confirm(t.confirmarQuitar)) void guardar(null);
            }}
          >
            {t.quitar}
          </button>
        ) : null}
      </span>
    </form>
  );
}
