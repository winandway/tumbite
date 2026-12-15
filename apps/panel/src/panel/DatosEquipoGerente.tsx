import { useCallback, useEffect, useState } from 'react';
import {
  BANCOS_VENEZUELA,
  ErrorApi,
  type Idioma,
  almacenNavegador,
  bancoVenezuela,
  enIdioma,
  normalizarGrupoWhatsapp,
  useBorrador,
} from '@tumbite/compartido';
import { api } from './api';
import { AvisoBorrador } from './AvisoBorrador';
import { CampoDireccion } from '../sitio/CampoDireccion';

/**
 * C-GERENTE-CONTACTO (6 dic 2026, Richard por Gerencia, borrador aprobado tal cual): «Datos para mi
 * equipo». El Gerente de Zona carga una vez su teléfono, su WhatsApp, el enlace del grupo del equipo,
 * dónde vende saldo y cómo se le paga. Se guarda solo mientras escribe (borrador) y a la derecha ve, en
 * vivo, cómo lo ve su equipo en Driver. El enlace del grupo se valida al escribir y en el servidor.
 * El pago sigue al país: en Venezuela, pago móvil con el banco de una lista; en los demás, lo que
 * acepta en persona.
 */
type Datos = {
  telefono: string | null;
  whatsapp: string | null;
  grupoUrl: string | null;
  venta: {
    direccion: string;
    lat: number | null;
    lng: number | null;
    horario: string | null;
  } | null;
  pagoMovil: { banco: string; telefono: string | null; documento: string | null } | null;
  formasPago: string[];
};
type Respuesta = {
  zona: { id: string; nombre: string; pais: string } | null;
  pagoMovilDelPais: boolean;
  conductores: number;
  datos: Datos;
  /** C-GRUPOS-POR-PUBLICO: los grupos de clientes y de comercios (null = no es el Gerente de la zona). */
  gruposPublico?: { clientes: string | null; comercios: string | null } | null;
  incompleto: boolean;
  /** C-CONTACTO-DE-ATENCION: quién puede atender en su lugar y a quién eligió. */
  operadores?: { id: string; nombre: string }[];
  atiendeOperadorId?: string | null;
};

const VACIO = {
  telefono: '',
  whatsapp: '',
  grupoUrl: '',
  grupoClientesUrl: '',
  grupoComerciosUrl: '',
  direccion: '',
  lat: '',
  lng: '',
  horario: '',
  banco: '',
  pmTelefono: '',
  documento: '',
  efectivo: false,
  tarjeta: false,
  transferencia: false,
};
type Valores = typeof VACIO;
const FORMAS = ['efectivo', 'tarjeta', 'transferencia'] as const;
const marcada = (v: Valores, f: (typeof FORMAS)[number]) =>
  f === 'efectivo' ? v.efectivo : f === 'tarjeta' ? v.tarjeta : v.transferencia;

const desdeServidor = (r: Respuesta): Valores => ({
  ...desdeDatos(r.datos),
  grupoClientesUrl: r.gruposPublico?.clientes ?? '',
  grupoComerciosUrl: r.gruposPublico?.comercios ?? '',
});

const desdeDatos = (d: Datos): Omit<Valores, 'grupoClientesUrl' | 'grupoComerciosUrl'> => ({
  telefono: d.telefono ?? '',
  whatsapp: d.whatsapp ?? '',
  grupoUrl: d.grupoUrl ?? '',
  direccion: d.venta?.direccion ?? '',
  lat: d.venta?.lat != null ? String(d.venta.lat) : '',
  lng: d.venta?.lng != null ? String(d.venta.lng) : '',
  horario: d.venta?.horario ?? '',
  banco: d.pagoMovil?.banco ?? '',
  pmTelefono: d.pagoMovil?.telefono ?? '',
  documento: d.pagoMovil?.documento ?? '',
  efectivo: d.formasPago.includes('efectivo'),
  tarjeta: d.formasPago.includes('tarjeta'),
  transferencia: d.formasPago.includes('transferencia'),
});

const T = {
  es: {
    titulo: 'Datos para mi equipo',
    detalle: 'Esto lo ve cada conductor de tu equipo en Driver, desde que se registra.',
    atiendeTitulo: '¿Quién atiende a tus conductores?',
    atiendeAyuda:
      'En la tarjeta que ven tus conductores aparece esta persona, con su cargo y su WhatsApp. Tú sigues siendo el Gerente de Zona.',
    atiendeYo: 'Yo mismo (Gerente de Zona)',
    atiendeGuardado: 'Listo. Tus conductores ya ven a quien elegiste.',
    atiendeError: 'No se pudo guardar. Inténtalo de nuevo.',
    nada: 'Todavía no eres Gerente de Zona. Cuando Divoox te nombre, aquí cargarás los datos para tu equipo.',
    contacto: 'Contacto',
    telefono: 'Tu teléfono para llamadas',
    whatsapp: 'Tu WhatsApp',
    grupo: 'Grupo de conductores',
    grupoClientes: 'Grupo de clientes',
    grupoClientesAyuda:
      'Solo lo ven los clientes de tu zona, en la app Divoox y en la web. Ahí respondes sus preguntas. Los conductores y los comercios no lo ven.',
    grupoComercios: 'Grupo de comercios',
    grupoComerciosAyuda:
      'Solo lo ven los restaurantes y comercios de tu zona, en Divoox Merchant y en su panel. Los clientes y los conductores no lo ven.',
    gruposTitulo: 'Grupos de WhatsApp de tu zona',
    gruposDetalle:
      'Son tres grupos separados. Cada enlace solo le llega a su público. Si dejas uno vacío, ese público no ve ningún grupo.',
    grupoAyuda:
      'Cada conductor que se registra en tu zona ve en Divoox Driver una bienvenida con este grupo. Ahí le explicas cómo empezar. Es un grupo de conductores: los clientes no lo ven.',
    grupoBien: 'Es un enlace de grupo de WhatsApp.',
    grupoMal:
      'Ese enlace abre un chat, no un grupo. Pega el enlace de invitación del grupo (empieza con chat.whatsapp.com).',
    donde: 'Dónde comprar saldo',
    direccion: 'Dirección o punto de referencia',
    direccionAyuda: 'Elige una sugerencia: así el mapa marca el punto exacto.',
    buscar: 'Busca la dirección de tu punto de venta',
    horario: 'Horario',
    horarioEjemplo: 'Lunes a sábado, 8:00 a. m. a 6:00 p. m.',
    pagoMovil: 'Pago móvil',
    banco: 'Banco',
    elegirBanco: 'Elige tu banco',
    pmTelefono: 'Teléfono',
    documento: 'Cédula o RIF',
    comoPagan: 'Cómo te paga tu equipo',
    comoPaganAyuda: 'Marca lo que aceptas en persona en tu punto de venta.',
    efectivo: 'Efectivo',
    tarjeta: 'Tarjeta',
    transferencia: 'Transferencia',
    publicar: 'Guardar y publicar',
    publicando: 'Publicando…',
    publicado: 'Listo: tu equipo ya ve estos datos en Driver.',
    error: 'No pudimos guardar. Revisa tu conexión e inténtalo de nuevo.',
    faltan: 'Te falta completar: WhatsApp, dónde vendes saldo y cómo te pagan.',
    previa: 'Así lo ve tu equipo',
    miEquipo: 'Mi equipo',
    tuGerente: 'Tu Gerente de Zona',
    llamar: 'Llamar',
    unirme: 'Unirme al grupo del equipo',
    recarga: 'Recarga tu saldo con tu Gerente: le pagas y te llega al instante.',
    conductores: (n: number) => (n === 1 ? '1 conductor' : `${n} conductores`),
  },
  en: {
    titulo: 'Details for my team',
    detalle: 'Every driver on your team sees this in Driver from the moment they sign up.',
    atiendeTitulo: 'Who helps your drivers?',
    atiendeAyuda:
      'Your drivers see this person on their card, with their role and WhatsApp. You stay the Zone Manager.',
    atiendeYo: 'Me (Zone Manager)',
    atiendeGuardado: 'Done. Your drivers now see who you chose.',
    atiendeError: 'Could not save. Try again.',
    nada: 'You are not a Zone Manager yet. Once Divoox names you, you will enter the details for your team here.',
    contacto: 'Contact',
    telefono: 'Your phone for calls',
    whatsapp: 'Your WhatsApp',
    grupo: 'Drivers group',
    grupoClientes: 'Customer group',
    grupoClientesAyuda:
      'Only customers in your zone see it, in the Divoox app and on the web. That is where you answer their questions. Drivers and businesses don’t see it.',
    grupoComercios: 'Merchants group',
    grupoComerciosAyuda:
      'Only restaurants and stores in your zone see it, in Divoox Merchant and in their panel. Customers and drivers don’t see it.',
    gruposTitulo: 'Your zone’s WhatsApp groups',
    gruposDetalle:
      'They are three separate groups. Each link only reaches its own audience. If you leave one empty, that audience sees no group.',
    grupoAyuda:
      'Every driver who signs up in your zone sees a welcome with this group in Divoox Driver. That is where you explain how to get started. It is a drivers’ group: customers don’t see it.',
    grupoBien: 'This is a WhatsApp group link.',
    grupoMal:
      'That link opens a chat, not a group. Paste the group invite link (it starts with chat.whatsapp.com).',
    donde: 'Where to buy balance',
    direccion: 'Address or landmark',
    direccionAyuda: 'Pick a suggestion so the map marks the exact spot.',
    buscar: 'Search for the address of your sales point',
    horario: 'Hours',
    horarioEjemplo: 'Monday to Saturday, 8:00 AM to 6:00 PM',
    pagoMovil: 'Pago Móvil',
    banco: 'Bank',
    elegirBanco: 'Choose your bank',
    pmTelefono: 'Phone',
    documento: 'ID or RIF',
    comoPagan: 'How your team pays you',
    comoPaganAyuda: 'Check what you accept in person at your sales point.',
    efectivo: 'Cash',
    tarjeta: 'Card',
    transferencia: 'Bank transfer',
    publicar: 'Save and publish',
    publicando: 'Publishing…',
    publicado: 'Done: your team now sees these details in Driver.',
    error: "We couldn't save. Check your connection and try again.",
    faltan: 'Still missing: WhatsApp, where you sell balance and how you get paid.',
    previa: 'How your team sees it',
    miEquipo: 'My team',
    tuGerente: 'Your Zone Manager',
    llamar: 'Call',
    unirme: 'Join the team group',
    recarga: 'Top up your balance with your Manager: you pay them and it arrives instantly.',
    conductores: (n: number) => (n === 1 ? '1 driver' : `${n} drivers`),
  },
};

const iniciales = (nombre: string) =>
  nombre
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');

export function DatosEquipoGerente({
  idioma,
  nombre = '',
}: {
  idioma: Idioma;
  /** El nombre del Gerente, para la vista previa. */
  nombre?: string;
}) {
  const t = enIdioma(T, idioma);
  const [r, setR] = useState<Respuesta | null>(null);
  const [sinCargo, setSinCargo] = useState(false);
  const [aviso, setAviso] = useState('');
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  const b = useBorrador({
    formulario: 'datos-equipo-gerente',
    inicial: VACIO,
    almacen: almacenNavegador,
    noBastan: ['banco'],
  });
  const v = b.valores;
  const { cargarBase, cargar: cargarGuardado } = b;

  const cargar = useCallback(
    () =>
      api
        .pedir<Respuesta>('GET', '/datos/gerente-zona/datos-equipo')
        .then((d) => {
          setR(d);
          cargarBase(desdeServidor(d));
        })
        .catch((e: unknown) => {
          if (e instanceof ErrorApi && e.estado === 403) setSinCargo(true);
          else setError(t.error);
        }),
    [cargarBase, t.error],
  );
  useEffect(() => {
    void cargar();
  }, [cargar]);

  if (sinCargo)
    return (
      <section className="super" data-testid="datos-equipo">
        <h1>{t.titulo}</h1>
        <p>{t.nada}</p>
      </section>
    );

  const pais = r?.zona?.pais ?? null;
  const pm = r?.pagoMovilDelPais ?? false;
  const grupoEscrito = v.grupoUrl.trim();
  const grupo = grupoEscrito ? normalizarGrupoWhatsapp(grupoEscrito) : null;
  const grupoMal = Boolean(grupoEscrito) && !grupo;
  const conGrupos = Boolean(r?.gruposPublico);
  const malEnlace = (x: string) => Boolean(x.trim()) && !normalizarGrupoWhatsapp(x.trim());
  const clientesMal = malEnlace(v.grupoClientesUrl);
  const comerciosMal = malEnlace(v.grupoComerciosUrl);

  async function publicar(e: React.FormEvent) {
    e.preventDefault();
    if (grupoMal || clientesMal || comerciosMal) return;
    setEnviando(true);
    setAviso('');
    setError('');
    const formas = FORMAS.filter((f) => marcada(v, f));
    try {
      const d = await api.pedir<Respuesta>('PUT', '/datos/gerente-zona/datos-equipo', {
        telefono: v.telefono.trim() || null,
        whatsapp: v.whatsapp.trim() || null,
        grupoUrl: grupoEscrito || null,
        // C-GRUPOS-POR-PUBLICO: solo el Gerente de la zona los manda (si no, no se tocan).
        ...(conGrupos
          ? {
              grupoClientesUrl: v.grupoClientesUrl.trim() || null,
              grupoComerciosUrl: v.grupoComerciosUrl.trim() || null,
            }
          : {}),
        venta: v.direccion.trim()
          ? {
              direccion: v.direccion.trim(),
              lat: v.lat ? Number(v.lat) : null,
              lng: v.lng ? Number(v.lng) : null,
              horario: v.horario.trim() || null,
            }
          : null,
        pagoMovil:
          pm && v.banco
            ? { banco: v.banco, telefono: v.pmTelefono.trim(), documento: v.documento.trim() }
            : null,
        formasPago: pm ? null : formas,
      });
      setR(d);
      cargarGuardado(desdeServidor(d));
      setAviso(t.publicado);
    } catch (x: unknown) {
      setError(x instanceof ErrorApi && x.message ? x.message : t.error);
    } finally {
      setEnviando(false);
    }
  }

  const banco = bancoVenezuela(v.banco);
  return (
    <section className="super datos-equipo" data-testid="datos-equipo">
      <h1>{t.titulo}</h1>
      <p className="detalle">{t.detalle}</p>
      {aviso ? (
        <p role="status" className="exito" data-testid="datos-equipo-aviso">
          {aviso}
        </p>
      ) : null}
      {error ? <p role="alert">{error}</p> : null}
      {r?.incompleto && !aviso ? <p className="aviso-suave">{t.faltan}</p> : null}
      {r?.operadores?.length ? (
        <div className="campo" data-testid="datos-equipo-atiende">
          <h2>{t.atiendeTitulo}</h2>
          <p className="detalle">{t.atiendeAyuda}</p>
          <select
            aria-label={t.atiendeTitulo}
            value={r.atiendeOperadorId ?? ''}
            data-testid="datos-equipo-atiende-elegir"
            onChange={(e) => {
              const operadorId = e.target.value || null;
              setError('');
              api
                .pedir<Respuesta>('PUT', '/datos/gerente-zona/contacto-atencion', { operadorId })
                .then((d) => {
                  setR(d);
                  setAviso(t.atiendeGuardado);
                })
                .catch(() => setError(t.atiendeError));
            }}
          >
            <option value="">{t.atiendeYo}</option>
            {r.operadores.map((o) => (
              <option key={o.id} value={o.id}>
                {o.nombre}
              </option>
            ))}
          </select>
        </div>
      ) : null}
      <div className="datos-equipo-columnas">
        <form className="flex-form" onSubmit={(e) => void publicar(e)} noValidate>
          <AvisoBorrador
            visible={b.recuperado}
            idioma={idioma}
            empezar={() => void b.empezarDeNuevo()}
          />
          <h2>{t.contacto}</h2>
          <label className="campo">
            <span>{t.telefono}</span>
            <input
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              value={v.telefono}
              onChange={(e) => b.cambiar('telefono', e.target.value)}
              data-testid="datos-equipo-telefono"
            />
          </label>
          <label className="campo">
            <span>{t.whatsapp}</span>
            <input
              type="tel"
              inputMode="tel"
              value={v.whatsapp}
              onChange={(e) => b.cambiar('whatsapp', e.target.value)}
              data-testid="datos-equipo-whatsapp"
            />
          </label>
          <label className="campo">
            <span>{t.grupo}</span>
            <small className="pista">{t.grupoAyuda}</small>
            <input
              type="url"
              inputMode="url"
              placeholder="https://chat.whatsapp.com/…"
              value={v.grupoUrl}
              aria-invalid={grupoMal}
              onChange={(e) => b.cambiar('grupoUrl', e.target.value)}
              data-testid="datos-equipo-grupo"
            />
            {grupo ? <small className="campo-bien">✓ {t.grupoBien}</small> : null}
            {grupoMal ? (
              <small className="campo-error" role="alert">
                {t.grupoMal}
              </small>
            ) : null}
          </label>
          {conGrupos ? (
            <>
              <h2>{t.gruposTitulo}</h2>
              <p className="pista">{t.gruposDetalle}</p>
              {(
                [
                  [
                    'grupoClientesUrl',
                    t.grupoClientes,
                    t.grupoClientesAyuda,
                    clientesMal,
                    'clientes',
                    v.grupoClientesUrl,
                  ],
                  [
                    'grupoComerciosUrl',
                    t.grupoComercios,
                    t.grupoComerciosAyuda,
                    comerciosMal,
                    'comercios',
                    v.grupoComerciosUrl,
                  ],
                ] as const
              ).map(([campo, titulo, ayuda, mal, id, valor]) => (
                <label className="campo" key={campo}>
                  <span>{titulo}</span>
                  <small className="pista">{ayuda}</small>
                  <input
                    type="url"
                    inputMode="url"
                    placeholder="https://chat.whatsapp.com/…"
                    value={valor}
                    aria-invalid={mal}
                    onChange={(e) => b.cambiar(campo, e.target.value)}
                    data-testid={`datos-equipo-grupo-${id}`}
                  />
                  {valor.trim() && !mal ? (
                    <small className="campo-bien">✓ {t.grupoBien}</small>
                  ) : null}
                  {mal ? (
                    <small className="campo-error" role="alert">
                      {t.grupoMal}
                    </small>
                  ) : null}
                </label>
              ))}
            </>
          ) : null}
          <h2>{t.donde}</h2>
          <CampoDireccion
            etiqueta={t.direccion}
            placeholder={t.buscar}
            valor={v.direccion}
            pais={pais}
            cambiar={(x) => b.setValores((o) => ({ ...o, direccion: x, lat: '', lng: '' }))}
            alElegir={(d) =>
              b.setValores((o) => ({
                ...o,
                direccion: d.direccion,
                lat: String(d.punto.lat),
                lng: String(d.punto.lng),
              }))
            }
          />
          <small className="campo-ayuda">{t.direccionAyuda}</small>
          <label className="campo">
            <span>{t.horario}</span>
            <input
              value={v.horario}
              placeholder={t.horarioEjemplo}
              maxLength={120}
              onChange={(e) => b.cambiar('horario', e.target.value)}
              data-testid="datos-equipo-horario"
            />
          </label>
          {pm ? (
            <>
              <h2>{t.pagoMovil}</h2>
              <label className="campo">
                <span>{t.banco}</span>
                <select
                  value={v.banco}
                  onChange={(e) => b.cambiar('banco', e.target.value)}
                  data-testid="datos-equipo-banco"
                >
                  <option value="">{t.elegirBanco}</option>
                  {BANCOS_VENEZUELA.map((x) => (
                    <option key={x.codigo} value={x.codigo}>
                      {x.nombre} ({x.codigo})
                    </option>
                  ))}
                </select>
              </label>
              <label className="campo">
                <span>{t.pmTelefono}</span>
                <input
                  type="tel"
                  inputMode="tel"
                  value={v.pmTelefono}
                  onChange={(e) => b.cambiar('pmTelefono', e.target.value)}
                  data-testid="datos-equipo-pm-telefono"
                />
              </label>
              <label className="campo">
                <span>{t.documento}</span>
                <input
                  value={v.documento}
                  placeholder="V-00.000.000"
                  onChange={(e) => b.cambiar('documento', e.target.value)}
                  data-testid="datos-equipo-documento"
                />
              </label>
            </>
          ) : (
            <>
              <h2>{t.comoPagan}</h2>
              <small className="campo-ayuda">{t.comoPaganAyuda}</small>
              {FORMAS.map((f) => (
                <label key={f} className="casilla-fila">
                  <input
                    type="checkbox"
                    checked={marcada(v, f)}
                    onChange={(e) => b.cambiar(f, e.target.checked)}
                  />
                  <span>
                    {f === 'efectivo' ? t.efectivo : f === 'tarjeta' ? t.tarjeta : t.transferencia}
                  </span>
                </label>
              ))}
            </>
          )}
          <button
            type="submit"
            className="boton"
            disabled={enviando || grupoMal || clientesMal || comerciosMal || !r}
            data-testid="datos-equipo-publicar"
          >
            {enviando ? t.publicando : t.publicar}
          </button>
        </form>

        <aside
          className="datos-equipo-previa"
          aria-label={t.previa}
          data-testid="datos-equipo-previa"
        >
          <p className="datos-equipo-previa-titulo">{t.previa}</p>
          <div className="telefono-previa">
            <p className="telefono-previa-barra">‹ {t.miEquipo}</p>
            <div className="tarjeta-gerente">
              <span className="avatar-gerente">{iniciales(nombre) || '·'}</span>
              <div>
                <strong>{nombre}</strong>
                <small>
                  {t.tuGerente}
                  {r ? ` · ${t.conductores(r.conductores)}` : ''}
                </small>
              </div>
            </div>
            <div className="fila-botones-previa">
              <span className={v.telefono ? 'bt' : 'bt apagado'}>{t.llamar}</span>
              <span className={v.whatsapp ? 'bt bt-verde' : 'bt apagado'}>WhatsApp</span>
            </div>
            {grupo ? <span className="bt bt-verde bt-ancho">{t.unirme}</span> : null}
            {v.direccion ? (
              <div className="previa-bloque">
                <strong>{t.donde}</strong>
                <p>{v.direccion}</p>
                {v.horario ? <small>{v.horario}</small> : null}
              </div>
            ) : null}
            {pm && v.banco ? (
              <div className="previa-bloque">
                <strong>{t.pagoMovil}</strong>
                <p>{banco ? `${banco.nombre} (${banco.codigo})` : v.banco}</p>
                {v.pmTelefono ? <small>{v.pmTelefono}</small> : null}
                {v.documento ? <small>{v.documento}</small> : null}
              </div>
            ) : null}
            <p className="previa-recarga">{t.recarga}</p>
          </div>
        </aside>
      </div>
    </section>
  );
}
