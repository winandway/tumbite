import { useCallback, useEffect, useState } from 'react';
import {
  type Idioma,
  PAISES_FLEX,
  almacenNavegador,
  enIdioma,
  numeroFiscalDe,
  paisFlex,
  useBorrador,
} from '@tumbite/compartido';
import { Enlace } from '../Enlace';
import { ir } from '../ruta';
import { CampoDireccion } from '../sitio/CampoDireccion';
import { AyudaAqui } from './AyudaAqui';
import { Campo } from './CampoClave';
import { ListaCasos, TarjetaCaso } from './armazon/Piezas';
import { crear, pedir } from './api';
import { mensajeDe } from '../../../flex/src/pantallas/PanelEmpresa';
import { Hora } from './horario';

/**
 * C-FLEX-ALTA-POR-EQUIPO (21 dic 2026, Richard: «para mañana tenemos que entregarle una cuenta a
 * una empresa …») — todos los países. El equipo crea la cuenta de Divoox Flex
 * de un tercero (empresa, primer centro y dueño) y le entrega la propiedad con una invitación por
 * correo: el dueño abre el enlace, crea su clave y queda como dueño. Nadie del equipo queda dentro
 * de la empresa. Desde la ficha se reenvía la invitación, se revoca o se pasa la propiedad a otra
 * persona. Cada paso queda en la auditoría.
 */

export const GUIA_EMPRESAS_FLEX = 'create-flex-business-account';

const T = {
  es: {
    titulo: 'Empresas Flex',
    ayuda:
      'Aquí el equipo crea la cuenta de Divoox Flex de una empresa (por ejemplo, una importadora que manda paquetes desde China) y se la entrega a su dueño por correo.',
    buscar: 'Buscar por nombre, razón social o número fiscal',
    sinEmpresas: 'Todavía no hay empresas con ese nombre.',
    cargando: 'Cargando…',
    nueva: 'Crear la cuenta de una empresa',
    empresa: 'La empresa',
    nombre: 'Nombre comercial',
    razonSocial: 'Razón social',
    pais: 'País donde entrega',
    moneda: 'Moneda',
    fiscal: (n: string) => `${n} (opcional si la empresa es de otro país)`,
    direccionFiscal: 'Dirección fiscal',
    representante: 'Representante',
    telefono: 'Teléfono de la empresa (opcional)',
    centro: 'Su primer centro (donde recibe la carga)',
    centroNombre: 'Nombre del centro',
    centroDireccion: 'Dirección del centro',
    ciudad: 'Ciudad del centro',
    dueno: 'El dueño de la cuenta',
    duenoAyuda:
      'Le llega un correo con su enlace. Ahí crea su clave y entra como dueño. El enlace vence en 7 días y sirve una sola vez.',
    duenoNombre: 'Nombre del dueño',
    duenoCorreo: 'Correo del dueño',
    idiomaCorreo: 'Idioma del correo',
    idiomas: { es: 'Español', en: 'Inglés' } as Record<string, string>,
    modoCuenta: 'Ya tiene cuenta en Divoox',
    modoCorreo: 'Invitar por correo',
    cuentaAyuda:
      'Búscala por su correo, su celular o su nombre. Le llega la invitación al correo de su cuenta y la acepta con su sesión de siempre, sin clave nueva.',
    buscarCuenta: 'Correo, celular o nombre de su cuenta',
    buscarBoton: 'Buscar',
    buscando: 'Buscando…',
    sinCuentas: 'No encontramos una cuenta activa con eso. Prueba con su correo o su celular.',
    elegir: (n: string) => `Elegir a ${n}`,
    elegida: (n: string) => `Dueño: ${n} (su cuenta de Divoox)`,
    cambiar: 'Cambiar',
    correoEmpresa: 'Correo de la empresa (avisos y soporte)',
    correoEmpresaAyuda:
      'Es el correo de la empresa, no el de la cuenta del dueño: nunca sirve para entrar ni para recuperar la clave.',
    crear: (n: string) =>
      n ? `Crear ${n} y mandar la invitación` : 'Crear y mandar la invitación',
    creando: 'Creando…',
    falta:
      'Faltan datos: nombre de la empresa, centro con su ciudad y el dueño (su cuenta, o su nombre y correo).',
    recuperado: 'Recuperamos lo que estabas escribiendo.',
    empezarDeNuevo: 'Empezar de nuevo',
    duenoDe: (n: string, c: string) => `Dueño: ${n} · ${c}`,
    sinDueno: 'Todavía sin dueño',
    invitadoA: (c: string) => `Invitación de dueño enviada a ${c}`,
    vencida: 'venció',
    vence: 'vence',
    centros: (n: number) => (n === 1 ? '1 centro' : `${n} centros`),
    abrir: (n: string) => `Abrir la ficha de ${n}`,
    volver: 'Volver a Empresas Flex',
    datos: 'Datos de la empresa',
    centrosTitulo: 'Centros',
    miembros: 'Equipo de la empresa',
    sinMiembros: 'Nadie entró todavía. El dueño aparece aquí cuando acepta su invitación.',
    roles: {
      dueno: 'Dueño',
      operaciones: 'Operaciones',
      operador: 'Operador',
      finanzas: 'Finanzas',
      api: 'Integración',
    } as Record<string, string>,
    historial: 'Invitaciones de dueño',
    sinHistorial: 'Sin invitaciones de dueño.',
    estados: {
      pendiente: 'Pendiente',
      aceptada: 'Aceptada',
      revocada: 'Revocada',
      vencida: 'Vencida',
    } as Record<string, string>,
    // «alta» es la empresa que nace, no la cuenta de la persona (C-FLEX-DUENO-CUENTA-EXISTENTE).
    motivos: { alta: 'Empresa nueva', traspaso: 'Cambio de dueño' } as Record<string, string>,
    cuentaExiste: 'Ya tiene cuenta en Divoox',
    cuentaPorCrear: 'Crea su cuenta al aceptar',
    reenviar: (n: string) => `Mandar de nuevo la invitación a ${n}`,
    revocar: (n: string) => `Revocar la invitación a ${n}`,
    confirmarRevocar: (n: string, e: string) =>
      `¿Revocar la invitación de ${n} para ser dueño de ${e}? Su enlace deja de servir.`,
    pasar: (e: string) => `Pasar la propiedad de ${e}`,
    pasarAyuda:
      'La persona nueva recibe la invitación por correo. Cuando la acepta queda como dueño, y el dueño de hoy pasa a Operaciones.',
    pasarBoton: (n: string, e: string) =>
      n ? `Invitar a ${n} como dueño de ${e}` : `Invitar al nuevo dueño de ${e}`,
    confirmarPasar: (n: string, e: string) =>
      `¿Mandar a ${n} la invitación para ser el dueño de ${e}?`,
    enviada: (c: string) => `Listo: la invitación salió a ${c}.`,
    noSalio:
      'La cuenta quedó creada, pero el correo no salió. Toca «Mandar de nuevo la invitación» en un rato.',
    reenviada: 'Listo: le mandamos un enlace nuevo. El anterior ya no sirve.',
    revocada: 'Invitación revocada.',
    estadoEmpresa: { activa: 'Activa', pausada: 'Pausada', cerrada: 'Cerrada' } as Record<
      string,
      string
    >,
  },
  en: {
    titulo: 'Flex businesses',
    ayuda:
      'Here the team creates a company’s Divoox Flex account (for example, an importer that ships parcels from China) and hands it to its owner by email.',
    buscar: 'Search by name, legal name or tax ID',
    sinEmpresas: 'No companies with that name yet.',
    cargando: 'Loading…',
    nueva: 'Create a company account',
    empresa: 'The company',
    nombre: 'Business name',
    razonSocial: 'Legal name',
    pais: 'Delivery country',
    moneda: 'Currency',
    fiscal: (n: string) => `${n} (optional if the company is abroad)`,
    direccionFiscal: 'Registered address',
    representante: 'Representative',
    telefono: 'Company phone (optional)',
    centro: 'Its first hub (where the cargo arrives)',
    centroNombre: 'Hub name',
    centroDireccion: 'Hub address',
    ciudad: 'Hub city',
    dueno: 'Account owner',
    duenoAyuda:
      'They get an email with their link. There they set their password and sign in as owner. The link expires in 7 days and works once.',
    duenoNombre: 'Owner’s name',
    duenoCorreo: 'Owner’s email',
    idiomaCorreo: 'Email language',
    idiomas: { es: 'Spanish', en: 'English' } as Record<string, string>,
    modoCuenta: 'Already has a Divoox account',
    modoCorreo: 'Invite by email',
    cuentaAyuda:
      'Find it by email, phone or name. The invitation goes to the email on their account, and they accept it with their usual sign-in, no new password.',
    buscarCuenta: 'Account email, phone or name',
    buscarBoton: 'Search',
    buscando: 'Searching…',
    sinCuentas: 'We couldn’t find an active account with that. Try their email or phone.',
    elegir: (n: string) => `Choose ${n}`,
    elegida: (n: string) => `Owner: ${n} (their Divoox account)`,
    cambiar: 'Change',
    correoEmpresa: 'Business email (notices and support)',
    correoEmpresaAyuda:
      'This is the business’s email, not the owner’s account email: it never signs in or resets a password.',
    crear: (n: string) =>
      n ? `Create ${n} and send the invitation` : 'Create and send the invitation',
    creando: 'Creating…',
    falta:
      'Missing info: business name, a hub with its city, and the owner (their account, or their name and email).',
    recuperado: 'We recovered what you were typing.',
    empezarDeNuevo: 'Start over',
    duenoDe: (n: string, c: string) => `Owner: ${n} · ${c}`,
    sinDueno: 'No owner yet',
    invitadoA: (c: string) => `Owner invitation sent to ${c}`,
    vencida: 'expired',
    vence: 'expires',
    centros: (n: number) => (n === 1 ? '1 hub' : `${n} hubs`),
    abrir: (n: string) => `Open ${n}’s file`,
    volver: 'Back to Flex businesses',
    datos: 'Company details',
    centrosTitulo: 'Hubs',
    miembros: 'Company team',
    sinMiembros: 'Nobody has joined yet. The owner shows up here once they accept.',
    roles: {
      dueno: 'Owner',
      operaciones: 'Operations',
      operador: 'Operator',
      finanzas: 'Finance',
      api: 'Integration',
    } as Record<string, string>,
    historial: 'Owner invitations',
    sinHistorial: 'No owner invitations.',
    estados: {
      pendiente: 'Pending',
      aceptada: 'Accepted',
      revocada: 'Revoked',
      vencida: 'Expired',
    } as Record<string, string>,
    motivos: { alta: 'New business', traspaso: 'Change of owner' } as Record<string, string>,
    cuentaExiste: 'Already has a Divoox account',
    cuentaPorCrear: 'Creates an account when accepting',
    reenviar: (n: string) => `Send the invitation to ${n} again`,
    revocar: (n: string) => `Revoke ${n}’s invitation`,
    confirmarRevocar: (n: string, e: string) =>
      `Revoke ${n}’s invitation to own ${e}? Their link will stop working.`,
    pasar: (e: string) => `Transfer ownership of ${e}`,
    pasarAyuda:
      'The new person gets the invitation by email. Once they accept they become the owner, and today’s owner moves to Operations.',
    pasarBoton: (n: string, e: string) =>
      n ? `Invite ${n} as owner of ${e}` : `Invite the new owner of ${e}`,
    confirmarPasar: (n: string, e: string) => `Send ${n} the invitation to own ${e}?`,
    enviada: (c: string) => `Done: the invitation went out to ${c}.`,
    noSalio:
      'The account was created, but the email didn’t go out. Tap “Send the invitation again” in a moment.',
    reenviada: 'Done: we sent a new link. The old one no longer works.',
    revocada: 'Invitation revoked.',
    estadoEmpresa: { activa: 'Active', pausada: 'Paused', cerrada: 'Closed' } as Record<
      string,
      string
    >,
  },
};

type FilaEmpresa = {
  id: string;
  nombre: string;
  razonSocial: string;
  pais: string;
  estado: string;
  numeroFiscal: string;
  creadoEn: string;
  dueno: { nombre: string; correo: string } | null;
  invitacion: { correo: string; venceEn: string; vencida: boolean } | null;
  centros: number;
  ciudad: string | null;
};

const VACIO = {
  nombre: '',
  razonSocial: '',
  pais: 'US',
  moneda: 'USD',
  numeroFiscal: '',
  direccionFiscal: '',
  representante: '',
  telefono: '',
  centroNombre: '',
  centroDireccion: '',
  centroLat: '',
  centroLng: '',
  ciudad: '',
  duenoNombre: '',
  duenoCorreo: '',
  // C-FLEX-DUENO-CUENTA-EXISTENTE: el dueño puede ser una cuenta que ya existe (solo se guarda su id).
  duenoModo: 'cuenta',
  duenoCuentaId: '',
  duenoCuentaNombre: '',
  correoEmpresa: '',
  idioma: 'es',
};

type CuentaHallada = { id: string; nombre: string; correo: string; telefono: string; rol: string };

/** Buscar y elegir la cuenta de Divoox que será dueña (sus datos llegan enmascarados). */
function ElegirCuenta({ idioma, elegir }: { idioma: Idioma; elegir: (c: CuentaHallada) => void }) {
  const t = enIdioma(T, idioma);
  const [q, setQ] = useState('');
  const [cuentas, setCuentas] = useState<CuentaHallada[] | null>(null);
  const [buscando, setBuscando] = useState(false);
  const [error, setError] = useState('');
  async function buscar() {
    if (q.trim().length < 3) return;
    setBuscando(true);
    setError('');
    try {
      const r = await pedir<{ cuentas: CuentaHallada[] }>(
        'GET',
        `${RUTA}/cuentas?q=${encodeURIComponent(q.trim())}`,
      );
      setCuentas(r.cuentas);
    } catch (x) {
      setError(mensajeDe(x));
    } finally {
      setBuscando(false);
    }
  }
  return (
    <div data-testid="elegir-cuenta-dueno">
      <Campo etiqueta={t.buscarCuenta} valor={q} cambiar={setQ} />
      <button
        type="button"
        className="boton secundario"
        disabled={buscando || q.trim().length < 3}
        onClick={() => void buscar()}
      >
        {buscando ? t.buscando : t.buscarBoton}
      </button>
      {error && (
        <p className="error-general" role="alert">
          {error}
        </p>
      )}
      {cuentas && !cuentas.length && <p className="pista">{t.sinCuentas}</p>}
      {cuentas && cuentas.length > 0 && (
        <ul className="lista-simple">
          {cuentas.map((c) => (
            <li key={c.id}>
              <strong>{c.nombre}</strong> · {[c.correo, c.telefono].filter(Boolean).join(' · ')}{' '}
              <button type="button" className="boton secundario" onClick={() => elegir(c)}>
                {t.elegir(c.nombre)}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const RUTA = '/datos/admin/flex/empresas';
const nombrePais = (id: string, idioma: Idioma) => {
  const p = PAISES_FLEX.find((x) => x.id === id);
  return p ? (idioma === 'en' ? p.en : p.es) : id;
};

/** «Empresas Flex» del superadmin: la lista con el buscador y, abajo, crear la cuenta de una empresa. */
export function SuperEmpresasFlex({ base, idioma }: { base: string; idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const [q, setQ] = useState('');
  const [lista, setLista] = useState<FilaEmpresa[] | null>(null);
  const [error, setError] = useState('');
  const cargar = useCallback(() => {
    const consulta = q.trim() ? `?q=${encodeURIComponent(q.trim())}` : '';
    pedir<{ empresas: FilaEmpresa[] }>('GET', `${RUTA}${consulta}`)
      .then((r) => setLista(r.empresas))
      .catch((x: unknown) => setError(mensajeDe(x)));
  }, [q]);
  useEffect(() => {
    const reloj = setTimeout(cargar, 250);
    return () => clearTimeout(reloj);
  }, [cargar]);
  return (
    <section className="super" data-testid="super-empresas-flex">
      <h1>
        {t.titulo} <AyudaAqui guia={GUIA_EMPRESAS_FLEX} idioma={idioma} />
      </h1>
      <p className="pista">{t.ayuda}</p>
      {error && (
        <p className="error-general" role="alert">
          {error}
        </p>
      )}
      <div className="campo">
        <input
          type="search"
          aria-label={t.buscar}
          placeholder={t.buscar}
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>
      {lista === null ? (
        <p>{t.cargando}</p>
      ) : lista.length === 0 ? (
        <p className="pista">{t.sinEmpresas}</p>
      ) : (
        <ListaCasos testId="lista-empresas-flex">
          {lista.map((e) => (
            <TarjetaCaso
              key={e.id}
              testId={`empresa-flex-${e.id}`}
              quien={e.nombre}
              ciudad={e.ciudad}
              detalle={
                <>
                  {nombrePais(e.pais, idioma)} · {t.estadoEmpresa[e.estado] ?? e.estado} ·{' '}
                  {t.centros(e.centros)}
                </>
              }
              acciones={
                <Enlace a={`${base}/flex-businesses/${e.id}`} className="boton">
                  {t.abrir(e.nombre)}
                </Enlace>
              }
            >
              <p>{e.razonSocial}</p>
              <p>
                {e.dueno
                  ? t.duenoDe(e.dueno.nombre, e.dueno.correo)
                  : e.invitacion
                    ? `${t.invitadoA(e.invitacion.correo)} · ${
                        e.invitacion.vencida ? t.vencida : t.vence
                      } `
                    : t.sinDueno}
                {!e.dueno && e.invitacion ? (
                  <Hora fecha={e.invitacion.venceEn} idioma={idioma} />
                ) : null}
              </p>
            </TarjetaCaso>
          ))}
        </ListaCasos>
      )}
      <NuevaEmpresa base={base} idioma={idioma} />
    </section>
  );
}

function NuevaEmpresa({ base, idioma }: { base: string; idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const b = useBorrador({
    formulario: 'super-flex-empresa',
    inicial: VACIO,
    almacen: almacenNavegador,
  });
  const v = b.valores;
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  const fiscal = numeroFiscalDe(v.pais);
  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    const conCuenta = v.duenoModo === 'cuenta';
    const obligatorios = [
      v.nombre,
      v.centroNombre,
      v.centroDireccion,
      v.ciudad,
      ...(conCuenta ? [v.duenoCuentaId] : [v.duenoNombre, v.duenoCorreo]),
    ];
    if (obligatorios.some((x) => !x.trim())) return setError(t.falta);
    setEnviando(true);
    try {
      const r = await crear<{ empresa: { id: string }; correoEnviado: boolean }>(RUTA, {
        empresa: {
          nombre: v.nombre.trim(),
          razonSocial: v.razonSocial.trim(),
          pais: v.pais,
          moneda: v.moneda,
          numeroFiscal: v.numeroFiscal.trim(),
          direccionFiscal: v.direccionFiscal.trim(),
          representante: v.representante.trim(),
          telefono: v.telefono.trim(),
        },
        centro: {
          nombre: v.centroNombre.trim(),
          direccion: v.centroDireccion.trim(),
          ciudad: v.ciudad.trim(),
          ...(v.centroLat && v.centroLng
            ? { lat: Number(v.centroLat), lng: Number(v.centroLng) }
            : {}),
          zonaHoraria: paisFlex(v.pais).zona,
        },
        dueno: conCuenta
          ? { cuentaId: v.duenoCuentaId }
          : { nombre: v.duenoNombre.trim(), correo: v.duenoCorreo.trim() },
        correoEmpresa: v.correoEmpresa.trim(),
        idioma: v.idioma === 'en' ? 'en' : 'es',
      });
      // Con una cuenta elegida, el aviso dice su nombre (su correo nunca pasa por el panel).
      const correo = conCuenta ? v.duenoCuentaNombre : v.duenoCorreo.trim();
      await b.limpiar();
      ir(
        `${base}/flex-businesses/${r.empresa.id}?${r.correoEnviado ? `enviada=${encodeURIComponent(correo)}` : 'nosalio=1'}`,
      );
    } catch (x) {
      setError(mensajeDe(x));
    } finally {
      setEnviando(false);
    }
  }
  return (
    <>
      <h2>{t.nueva}</h2>
      {b.recuperado && (
        <p className="aviso-borrador">
          {t.recuperado}{' '}
          <button type="button" className="enlace" onClick={() => void b.empezarDeNuevo()}>
            {t.empezarDeNuevo}
          </button>
        </p>
      )}
      <form onSubmit={guardar} noValidate className="flex-form" data-testid="alta-empresa-flex">
        <h3>{t.empresa}</h3>
        <Campo etiqueta={t.nombre} valor={v.nombre} cambiar={(x) => b.cambiar('nombre', x)} />
        <Campo
          etiqueta={t.razonSocial}
          valor={v.razonSocial}
          cambiar={(x) => b.cambiar('razonSocial', x)}
        />
        <div className="campo">
          <label htmlFor="sef-pais">{t.pais}</label>
          <select
            id="sef-pais"
            value={v.pais}
            onChange={(e) => {
              b.cambiar('pais', e.target.value);
              b.cambiar('moneda', paisFlex(e.target.value).monedas[0]);
            }}
          >
            {PAISES_FLEX.map((p) => (
              <option key={p.id} value={p.id}>
                {idioma === 'en' ? p.en : p.es}
              </option>
            ))}
          </select>
        </div>
        <div className="campo">
          <label htmlFor="sef-moneda">{t.moneda}</label>
          <select
            id="sef-moneda"
            value={v.moneda}
            onChange={(e) => b.cambiar('moneda', e.target.value)}
          >
            {paisFlex(v.pais).monedas.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>
        <Campo
          etiqueta={t.fiscal(fiscal.nombre)}
          valor={v.numeroFiscal}
          cambiar={(x) => b.cambiar('numeroFiscal', x)}
          placeholder={fiscal.ejemplo}
        />
        <div className="campo">
          <label htmlFor="sef-direccion-fiscal">{t.direccionFiscal}</label>
          <CampoDireccion
            id="sef-direccion-fiscal"
            valor={v.direccionFiscal}
            cambiar={(x) => b.cambiar('direccionFiscal', x)}
            alElegir={(d) => b.cambiar('direccionFiscal', d.direccion)}
            pais={v.pais}
            placeholder={t.direccionFiscal}
          />
        </div>
        <Campo
          casilla="nombreCompleto"
          etiqueta={t.representante}
          valor={v.representante}
          cambiar={(x) => b.cambiar('representante', x)}
        />
        <Campo
          casilla="celular"
          tipo="tel"
          etiqueta={t.telefono}
          valor={v.telefono}
          cambiar={(x) => b.cambiar('telefono', x)}
        />
        <h3>{t.centro}</h3>
        <Campo
          etiqueta={t.centroNombre}
          valor={v.centroNombre}
          cambiar={(x) => b.cambiar('centroNombre', x)}
        />
        <div className="campo">
          <label htmlFor="sef-centro">{t.centroDireccion}</label>
          <CampoDireccion
            id="sef-centro"
            valor={v.centroDireccion}
            cambiar={(x) => {
              b.cambiar('centroDireccion', x);
              b.cambiar('centroLat', '');
              b.cambiar('centroLng', '');
            }}
            alElegir={(d) => {
              b.cambiar('centroDireccion', d.direccion);
              b.cambiar('centroLat', String(d.punto.lat));
              b.cambiar('centroLng', String(d.punto.lng));
            }}
            pais={v.pais}
            placeholder={t.centroDireccion}
          />
        </div>
        <Campo etiqueta={t.ciudad} valor={v.ciudad} cambiar={(x) => b.cambiar('ciudad', x)} />
        <Campo
          tipo="email"
          modoTeclado="email"
          etiqueta={t.correoEmpresa}
          valor={v.correoEmpresa}
          cambiar={(x) => b.cambiar('correoEmpresa', x)}
        />
        <p className="pista">{t.correoEmpresaAyuda}</p>
        <h3>{t.dueno}</h3>
        <div className="campo" role="radiogroup" aria-label={t.dueno}>
          {(['cuenta', 'correo'] as const).map((m) => (
            <label key={m} className="opcion">
              <input
                type="radio"
                name="sef-dueno-modo"
                checked={v.duenoModo === m}
                onChange={() => b.cambiar('duenoModo', m)}
              />{' '}
              {m === 'cuenta' ? t.modoCuenta : t.modoCorreo}
            </label>
          ))}
        </div>
        {v.duenoModo === 'cuenta' ? (
          <>
            <p className="pista">{t.cuentaAyuda}</p>
            {v.duenoCuentaId ? (
              <p data-testid="cuenta-dueno-elegida">
                {t.elegida(v.duenoCuentaNombre)}{' '}
                <button
                  type="button"
                  className="enlace"
                  onClick={() => {
                    b.cambiar('duenoCuentaId', '');
                    b.cambiar('duenoCuentaNombre', '');
                  }}
                >
                  {t.cambiar}
                </button>
              </p>
            ) : (
              <ElegirCuenta
                idioma={idioma}
                elegir={(c) => {
                  b.cambiar('duenoCuentaId', c.id);
                  b.cambiar('duenoCuentaNombre', c.nombre);
                }}
              />
            )}
          </>
        ) : (
          <>
            <p className="pista">{t.duenoAyuda}</p>
            <Campo
              casilla="nombreCompleto"
              etiqueta={t.duenoNombre}
              valor={v.duenoNombre}
              cambiar={(x) => b.cambiar('duenoNombre', x)}
            />
            <Campo
              tipo="email"
              modoTeclado="email"
              etiqueta={t.duenoCorreo}
              valor={v.duenoCorreo}
              cambiar={(x) => b.cambiar('duenoCorreo', x)}
            />
          </>
        )}
        <div className="campo">
          <label htmlFor="sef-idioma">{t.idiomaCorreo}</label>
          <select
            id="sef-idioma"
            value={v.idioma}
            onChange={(e) => b.cambiar('idioma', e.target.value)}
          >
            <option value="es">{t.idiomas.es}</option>
            <option value="en">{t.idiomas.en}</option>
          </select>
        </div>
        {error && (
          <p className="error-general" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="boton" disabled={enviando}>
          {enviando ? t.creando : t.crear(v.nombre.trim())}
        </button>
      </form>
    </>
  );
}

type FichaEmpresa = {
  empresa: {
    id: string;
    nombre: string;
    razonSocial: string;
    pais: string;
    moneda: string;
    estado: string;
    numeroFiscal?: string | null;
    representante?: string | null;
    correoEmpresa?: string | null;
  };
  centros: { id: string; nombre: string; direccion: string; ciudad: string; estado: string }[];
  miembros: { usuarioId: string; nombre: string; correo: string; rol: string; estado: string }[];
  invitaciones: {
    id: string;
    correo: string;
    nombre: string;
    motivo: string;
    /** Si el correo invitado ya tiene cuenta en Divoox. */
    cuentaExiste?: boolean;
    estado: string;
    venceEn: string;
    aceptadaEn: string | null;
    creadoEn: string;
  }[];
};

/** La ficha de una empresa Flex para el equipo: datos, centros, equipo e invitaciones de dueño. */
export function FichaEmpresaFlex({
  base,
  id,
  idioma,
}: {
  base: string;
  id: string;
  idioma: Idioma;
}) {
  const t = enIdioma(T, idioma);
  const [ficha, setFicha] = useState<FichaEmpresa | null>(null);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState(() => {
    const p = new URLSearchParams(window.location.search);
    const enviada = p.get('enviada');
    return enviada ? t.enviada(enviada) : p.get('nosalio') ? t.noSalio : '';
  });
  const [nuevo, setNuevo] = useState({ nombre: '', correo: '' });
  const [trabajando, setTrabajando] = useState(false);
  const cargar = useCallback(() => {
    pedir<FichaEmpresa>('GET', `${RUTA}/${id}`)
      .then(setFicha)
      .catch((x: unknown) => setError(mensajeDe(x)));
  }, [id]);
  useEffect(cargar, [cargar]);
  async function hacer(accion: () => Promise<unknown>, listo: string) {
    setError('');
    setAviso('');
    setTrabajando(true);
    try {
      await accion();
      setAviso(listo);
      cargar();
    } catch (x) {
      setError(mensajeDe(x));
    } finally {
      setTrabajando(false);
    }
  }
  if (!ficha)
    return (
      <section className="super">
        {error ? (
          <p className="error-general" role="alert">
            {error}
          </p>
        ) : (
          <p>{t.cargando}</p>
        )}
      </section>
    );
  const e = ficha.empresa;
  const pendiente = ficha.invitaciones.find(
    (i) => i.estado === 'pendiente' || i.estado === 'vencida',
  );
  const ciudad = ficha.centros[0]?.ciudad ?? null;
  return (
    <section className="super" data-testid="ficha-empresa-flex">
      <p>
        <Enlace a={`${base}/flex-businesses`}>{t.volver}</Enlace>
      </p>
      <h1>
        {e.nombre} <AyudaAqui guia={GUIA_EMPRESAS_FLEX} parrafo={2} idioma={idioma} />
      </h1>
      {aviso && (
        <p className="texto-exito" role="status">
          {aviso}
        </p>
      )}
      {error && (
        <p className="error-general" role="alert">
          {error}
        </p>
      )}
      <h2>{t.datos}</h2>
      <p>
        {e.razonSocial ? `${e.razonSocial} · ` : ''}
        {nombrePais(e.pais, idioma)} · {e.moneda} · {t.estadoEmpresa[e.estado] ?? e.estado}
        {e.numeroFiscal ? ` · ${e.numeroFiscal}` : ''}
        {e.representante ? ` · ${e.representante}` : ''}
        {e.correoEmpresa ? ` · ${e.correoEmpresa}` : ''}
      </p>
      <h2>{t.centrosTitulo}</h2>
      <ul className="super-lista">
        {ficha.centros.map((c) => (
          <li key={c.id}>
            <strong>{c.nombre}</strong> · {c.direccion} · {c.ciudad}
          </li>
        ))}
      </ul>
      <h2>{t.miembros}</h2>
      {ficha.miembros.length === 0 ? (
        <p className="pista">{t.sinMiembros}</p>
      ) : (
        <ul className="super-lista">
          {ficha.miembros.map((m) => (
            <li key={m.usuarioId}>
              <strong>{m.nombre}</strong> · {m.correo} · {t.roles[m.rol] ?? m.rol}
            </li>
          ))}
        </ul>
      )}
      {pendiente && (
        <ListaCasos testId="invitacion-pendiente">
          <TarjetaCaso
            quien={pendiente.nombre}
            ciudad={ciudad}
            detalle={`${t.motivos[pendiente.motivo] ?? pendiente.motivo} · ${pendiente.cuentaExiste ? t.cuentaExiste : t.cuentaPorCrear} · ${t.estados[pendiente.estado] ?? pendiente.estado}`}
            acciones={
              <>
                <button
                  type="button"
                  className="boton"
                  disabled={trabajando}
                  onClick={() =>
                    void hacer(() => crear(`${RUTA}/${id}/dueno/reenviar`, { idioma }), t.reenviada)
                  }
                >
                  {t.reenviar(pendiente.nombre)}
                </button>
                <button
                  type="button"
                  className="boton secundario"
                  disabled={trabajando}
                  onClick={() => {
                    if (!window.confirm(t.confirmarRevocar(pendiente.nombre, e.nombre))) return;
                    void hacer(() => pedir('DELETE', `${RUTA}/${id}/dueno`), t.revocada);
                  }}
                >
                  {t.revocar(pendiente.nombre)}
                </button>
              </>
            }
          >
            <p>
              {pendiente.correo} · {t.vence} <Hora fecha={pendiente.venceEn} idioma={idioma} />
            </p>
          </TarjetaCaso>
        </ListaCasos>
      )}
      <h2>{t.pasar(e.nombre)}</h2>
      <p className="pista">{t.pasarAyuda}</p>
      <form
        className="flex-form"
        noValidate
        data-testid="pasar-propiedad"
        onSubmit={(ev) => {
          ev.preventDefault();
          const nombre = nuevo.nombre.trim();
          const correo = nuevo.correo.trim();
          if (!nombre || !correo) return setError(t.falta);
          if (!window.confirm(t.confirmarPasar(nombre, e.nombre))) return;
          void hacer(
            () => crear(`${RUTA}/${id}/dueno`, { nombre, correo, idioma }),
            t.enviada(correo),
          ).then(() => setNuevo({ nombre: '', correo: '' }));
        }}
      >
        <Campo
          casilla="nombreCompleto"
          etiqueta={t.duenoNombre}
          valor={nuevo.nombre}
          cambiar={(x) => setNuevo((n) => ({ ...n, nombre: x }))}
        />
        <Campo
          tipo="email"
          modoTeclado="email"
          etiqueta={t.duenoCorreo}
          valor={nuevo.correo}
          cambiar={(x) => setNuevo((n) => ({ ...n, correo: x }))}
        />
        <button type="submit" className="boton" disabled={trabajando}>
          {t.pasarBoton(nuevo.nombre.trim(), e.nombre)}
        </button>
      </form>
      <h2>{t.historial}</h2>
      {ficha.invitaciones.length === 0 ? (
        <p className="pista">{t.sinHistorial}</p>
      ) : (
        <ul className="super-lista">
          {ficha.invitaciones.map((i) => (
            <li key={i.id}>
              <strong>{i.nombre}</strong> · {i.correo} · {t.motivos[i.motivo] ?? i.motivo} ·{' '}
              {t.estados[i.estado] ?? i.estado} · <Hora fecha={i.creadoEn} idioma={idioma} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
