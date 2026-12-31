import { useCallback, useEffect, useState } from 'react';
import { Bike, Car, Phone, Radio, Share2, ShieldCheck, UserPlus, Users } from 'lucide-react';
import {
  type HallazgoEquipo,
  MAX_LETRAS_BUSQUEDA,
  type MotivoTrabada,
  DIAS_SIN_CONECTARSE,
  type Idioma,
  coincideEnEquipo,
  enIdioma,
  useBuscarEquipo,
} from '@tumbite/compartido';
import { CerrarViajeSinEmpezar } from '../panel/CerrarViajeSinEmpezar';
import { VehiculosSinFotos } from '../panel/VehiculosSinFotos';

import { type DineroConductor, DineroConductorLinea } from '../panel/DineroConductor';
import { pedir } from './zonaPanel';
import { HistorialDesconexiones } from '../panel/HistorialDesconexiones';
import { CiudadesGerente } from './CiudadesGerente';
import { type Luz, T_KYC, textoFalta } from '../panel/KycSimple';

/**
 * C-PANEL-GERENTE (7 dic 2026, Richard: «el panel de control que le vamos a entregar al Gerente de
 * Zona… cuántas personas están en vivo») — todos los países.
 *
 * «En vivo»: lo que pasa ahora con el equipo del Gerente, con la MISMA vista que «Mi equipo» de Driver
 * (`GET /datos/agent/team` → `equipoDelLider`). Se refresca sola cada minuto mientras la pestaña
 * está a la vista. Solo LEE: mirar no escribe nada. Sin documentos ni saldo de nadie.
 */

export type Falta = Luz['faltan'][number] & { falta?: string };
export type PersonaEquipo = {
  id: string;
  /** C-PROMO-PASADA-A-SALDO: un servidor de antes no lo manda. */
  dinero?: DineroConductor | null;
  nombre: string;
  telefono: string | null;
  conectado: boolean;
  trabajando: boolean;
  puede: boolean;
  enEspera: boolean;
  faltan: Falta[];
  vehiculo: { tipo: string; placa: string; marca: string; modelo: string } | null;
  carreras: number;
  activo: boolean;
};
export type Contadores = {
  registrados: number;
  listos: number;
  conectados: number;
  trabajando: number;
  lesFalta: number;
  activos: number;
  carreras: number;
};
export type ZonaGerente = {
  id: string;
  nombre: string;
  pais: string;
  tituloOpcional: boolean;
  recibeConductores: boolean;
};
export type VistaEquipo = {
  esGerente: boolean;
  /**
   * C-PALANCA-KYC: «Puede verificar conductores (KYC)». Con `false` no hay «Registrar conductor» ni
   * «Verificación» (el servidor también lo rechaza). Sin el dato (servidor de antes), se muestra.
   */
  puedeKyc?: boolean;
  zona: ZonaGerente | null;
  equipo: {
    flota?: Flota;
    codigo: string;
    contadores: Contadores;
    /** C-EQUIPO-GRANDE-SE-BUSCA: hay más gente en el equipo que en `personas`. */
    parcial?: boolean;
    personas: PersonaEquipo[];
  } | null;
};

type Flota = Record<string, [number, number, number]>;
function cifras(e: VistaEquipo['equipo']) {
  if (!e?.flota) return e?.contadores;
  const filas = Object.values(e.flota);
  return {
    ...e.contadores,
    registrados: filas.reduce((n, f) => n + f[0], 0),
    conectados: filas.reduce((n, f) => n + f[1], 0),
    trabajando: filas.reduce((n, f) => n + f[2], 0),
  };
}
function PorVehiculo({ flota, idioma }: { flota: Flota; idioma: Idioma }) {
  const en = idioma === 'en';
  const nombres = new Map(
    Object.entries(
      en
        ? {
            moto: 'Motorcycles',
            carro: 'Cars',
            camion: 'Trucks',
            camioneta: 'SUV',
            van: 'Van',
            pickup: 'Pickup',
            pickup_doble: 'Crew cab',
            ambulancia: 'Ambulance',
            sin: 'Unspecified',
            bicicleta: 'Bikes',
            a_pie: 'On foot',
            scooter: 'Scooters',
          }
        : {
            moto: 'Motos',
            carro: 'Carros',
            camion: 'Camiones',
            camioneta: 'Camioneta',
            van: 'Van',
            pickup: 'Pickup',
            pickup_doble: 'Doble cabina',
            ambulancia: 'Ambulancia',
            sin: 'Sin vehículo',
            bicicleta: 'Bicicletas',
            a_pie: 'A pie',
            scooter: 'Scooters',
          },
    ),
  );
  return (
    <section className="flota-zona">
      <table>
        <caption>{en ? 'Drivers in your zone' : 'Conductores de tu zona'}</caption>
        <thead>
          <tr>
            {(en
              ? ['Vehicle', 'Total', 'Online', 'On trip']
              : ['Vehículo', 'Total', 'En línea', 'En viaje']
            ).map((t) => (
              <th key={t} scope="col">
                {t}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Object.entries(flota).map(([k, [total, vivos, viaje]]) => (
            <tr key={k}>
              <th scope="row">{nombres.get(k) ?? k}</th>
              <td>{total}</td>
              <td>
                <strong>{vivos}</strong>
              </td>
              <td>{viaje}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="pista">
        {en
          ? 'Online includes drivers with a recent signal, even on break or on a trip. Updates every minute.'
          : 'En línea incluye a quienes tienen señal reciente, incluso en pausa o en viaje. Se actualiza cada minuto.'}
      </p>
    </section>
  );
}
export const TEXTOS_EQUIPO = {
  es: {
    enVivo: 'En vivo',
    verificacion: 'Verificación',
    conectados: 'Conectados ahora',
    enCarrera: 'En carrera',
    listos: 'Pueden trabajar',
    lesFalta: 'Les falta algo',
    registrados: 'En tu equipo',
    carreras7: 'Activos esta semana',
    verEquipo: 'Ver mi equipo',
    registrar: 'Registrar conductor',
    registrarAyuda: 'Verifica su identidad y su moto, y queda listo para trabajar.',
    actualiza: 'Se actualiza solo cada minuto.',
    filtroTodos: 'Todos',
    filtroConectados: 'Conectados',
    filtroFalta: 'Les falta algo',
    buscar: 'Buscar por nombre o placa',
    vacio: 'Todavía no hay nadie en tu equipo. Quien se registre en tu ciudad aparece aquí.',
    nadie: 'Nadie coincide con ese filtro.',
    parcial:
      'Tu equipo es grande: aquí ves a los conectados y a los más recientes. Para encontrar a cualquier otra persona, escribe su nombre o su placa.',
    soloVistos: (n: number) =>
      `«Pueden trabajar» y «Les falta algo» cuentan solo a las ${n} personas de la lista, no a todo tu equipo.`,
    listosVistos: (n: number) => `Pueden trabajar, de ${n} revisados`,
    masLetras: 'Escribe al menos 3 letras para buscar en todo tu equipo.',
    hayMas: 'Hay más personas que coinciden. Escribe el apellido o la placa para encontrarla.',
    esperaBusca: 'Hiciste muchas búsquedas seguidas. Espera un minuto y vuelve a intentar.',
    buscando: 'Buscando en todo tu equipo…',
    errorBusca: 'No pudimos buscar en todo tu equipo. Revisa tu internet y vuelve a intentar.',
    reintentar: 'Volver a buscar',
    tuCiudad: 'Tu equipo se arma por tu ciudad',
    porCiudad: 'Todo el que se registra en tu ciudad queda contigo.',
    compartir: 'Compartir la app',
    copiado: 'Enlace copiado',
    estadoCarrera: 'En una carrera',
    estadoConectado: 'Conectado ahora',
    estadoPuede: 'Puede trabajar',
    estadoEspera: 'Su ciudad todavía no abre',
    leFalta: 'Le falta:',
    whatsapp: 'WhatsApp',
    llamar: 'Llamar',
    carreras: (n: number) => (n === 1 ? '1 carrera' : `${n} carreras`),
    sinEquipo:
      'Tu equipo aparece aquí en cuanto Divoox te nombra Gerente de Zona. Escríbenos si ya lo eres y no lo ves.',
    error: 'No pudimos cargar tu equipo. Revisa tu internet.',
    reintentando:
      'No pudimos actualizar ahora. Te mostramos lo último que vimos y reintentamos solos.',
    mensajeUnete:
      'Trabaja conmigo en Divoox con tu moto o tu carro. Baja la app, regístrate y elige tu ciudad: https://divoox.com/download',
  },
  en: {
    enVivo: 'Live',
    verificacion: 'Verification',
    conectados: 'Online now',
    enCarrera: 'On a trip',
    listos: 'Ready to work',
    lesFalta: 'Missing something',
    registrados: 'On your team',
    carreras7: 'Active this week',
    verEquipo: 'See my team',
    registrar: 'Register driver',
    registrarAyuda: 'Verify their identity and vehicle, and they are ready to work.',
    actualiza: 'Updates on its own every minute.',
    filtroTodos: 'Everyone',
    filtroConectados: 'Online',
    filtroFalta: 'Missing something',
    buscar: 'Search by name or plate',
    vacio: 'Nobody is on your team yet. Anyone who signs up in your city shows up here.',
    nadie: 'Nobody matches that filter.',
    parcial:
      'Your team is large: here you see who is online and who joined most recently. To find anyone else, type their name or plate.',
    soloVistos: (n: number) =>
      `“Ready to work” and “Missing something” only count the ${n} people on this list, not your whole team.`,
    listosVistos: (n: number) => `Ready to work, out of ${n} checked`,
    masLetras: 'Type at least 3 letters to search your whole team.',
    hayMas: 'More people match. Type their last name or plate to find them.',
    esperaBusca: 'That was a lot of searches in a row. Wait a minute and try again.',
    buscando: 'Searching your whole team…',
    errorBusca: 'We couldn’t search your whole team. Check your internet and try again.',
    reintentar: 'Search again',
    tuCiudad: 'Your team is built from your city',
    porCiudad: 'Everyone who signs up in your city is yours.',
    compartir: 'Share the app',
    copiado: 'Link copied',
    estadoCarrera: 'On a trip',
    estadoConectado: 'Online now',
    estadoPuede: 'Ready to work',
    estadoEspera: 'Their city is not open yet',
    leFalta: 'Missing:',
    whatsapp: 'WhatsApp',
    llamar: 'Call',
    carreras: (n: number) => (n === 1 ? '1 trip' : `${n} trips`),
    sinEquipo:
      'Your team shows up here as soon as Divoox names you Zone Manager. Write to us if you already are and don’t see it.',
    error: 'We couldn’t load your team. Check your internet.',
    reintentando:
      'We couldn’t refresh just now. Showing the latest we saw while we retry on our own.',
    mensajeUnete:
      'Work with me on Divoox with your motorcycle or car. Get the app, sign up and choose your city: https://divoox.com/download',
  },
};

/**
 * C-EQUIPO-SIN-N-MAS-1 (9 dic 2026, emergencia): cada cuánto se refresca el equipo. Nunca menos de un
 * minuto: el servidor guarda la vista un minuto, y pedir más seguido solo cargaba la base.
 */
export const MS_REFRESCO_EQUIPO = 60_000;

/**
 * C-EN-VIVO-NO-SE-ESCONDE (15 dic 2026, Loriana en Valencia: «En vivo aparece y desaparece»): la última
 * vista buena se guarda en la sesión del navegador. Si una lectura falla (red, base ocupada), la
 * pestaña NO se esconde ni se vacía: se queda la última vista y un aviso de «reintentando».
 */
export const CLAVE_VISTA_EQUIPO = 'divoox-gerente-equipo';
const claveVista = (zona: string | null | undefined) =>
  `${CLAVE_VISTA_EQUIPO}:${zona ?? 'principal'}`;

function vistaGuardada(zona?: string | null): VistaEquipo | null {
  try {
    const crudo = window.sessionStorage.getItem(claveVista(zona));
    return crudo ? (JSON.parse(crudo) as VistaEquipo) : null;
  } catch {
    return null; // un navegador sin almacenamiento empieza sin vista guardada (nada se rompe)
  }
}

/** Lee el equipo y lo refresca cada minuto mientras la pestaña está a la vista (nunca oculta). */
export function useEquipo(zona?: string | null) {
  const [vista, setVista] = useState<VistaEquipo | null>(() => vistaGuardada(zona));
  const [fallo, setFallo] = useState(false);
  const leer = useCallback(
    () =>
      pedir<VistaEquipo>('GET', '/datos/agent/team').then(
        (r) => ({ ok: true as const, r }),
        (x: unknown) => {
          console.warn('gerente: no se pudo leer el equipo', x);
          return { ok: false as const };
        },
      ),
    [],
  );
  const aplicar = useCallback(
    (x: Awaited<ReturnType<typeof leer>>) => {
      if (x.ok) {
        setVista(x.r);
        try {
          window.sessionStorage.setItem(claveVista(zona), JSON.stringify(x.r));
        } catch (e) {
          console.warn('gerente: no se pudo guardar la vista del equipo', e);
        }
      }
      setFallo(!x.ok);
    },
    [zona],
  );
  useEffect(() => {
    let vivo = true;
    const traer = () => leer().then((x) => vivo && aplicar(x));
    void traer();
    const reloj = window.setInterval(() => {
      if (document.visibilityState === 'visible') void traer();
    }, MS_REFRESCO_EQUIPO);
    return () => {
      vivo = false;
      window.clearInterval(reloj);
    };
  }, [leer, aplicar]);
  const recargar = useCallback(() => leer().then(aplicar), [leer, aplicar]);
  return { vista, fallo, recargar };
}

/** La franja «En vivo» del inicio: lo primero que ve el Gerente al entrar. */
export function TarjetaEnVivo({
  idioma,
  vista,
  alVer,
  alRegistrar,
}: {
  idioma: Idioma;
  vista: VistaEquipo | null;
  alVer: () => void;
  alRegistrar: () => void;
}) {
  const t = enIdioma(TEXTOS_EQUIPO, idioma);
  if (!vista?.esGerente) return null;
  const c = cifras(vista.equipo);
  return (
    <section className="gerente-vivo" data-testid="gerente-en-vivo" aria-label={t.enVivo}>
      <div className="gerente-vivo-cabeza">
        <span className="gerente-punto" aria-hidden="true" />
        <strong>{t.enVivo}</strong>
        <small>{t.actualiza}</small>
      </div>
      <div className="gerente-vivo-numeros">
        <div className="gerente-numero grande">
          <strong data-testid="gerente-conectados">{c?.conectados ?? 0}</strong>
          <span>{t.conectados}</span>
        </div>
        <div className="gerente-numero">
          <strong>{c?.trabajando ?? 0}</strong>
          <span>{t.enCarrera}</span>
        </div>
        <div className="gerente-numero">
          <strong>{c?.listos ?? 0}</strong>
          <span>
            {vista.equipo?.parcial ? t.listosVistos(vista.equipo.personas.length) : t.listos}
          </span>
        </div>
        <div className="gerente-numero">
          <strong>{c?.registrados ?? 0}</strong>
          <span>
            {vista.equipo?.flota
              ? idioma === 'en'
                ? 'In your zone'
                : 'En tu zona'
              : t.registrados}
          </span>
        </div>
      </div>
      <div className="gerente-vivo-botones">
        <button type="button" className="boton" onClick={alVer} data-testid="gerente-ver-equipo">
          <Users size={18} aria-hidden="true" />
          {t.verEquipo}
        </button>
        {vista.zona?.recibeConductores && vista.puedeKyc !== false ? (
          <button
            type="button"
            className="boton secundario"
            onClick={alRegistrar}
            data-testid="gerente-ir-registrar"
          >
            <UserPlus size={18} aria-hidden="true" />
            {t.registrar}
          </button>
        ) : null}
      </div>
    </section>
  );
}

type Filtro = 'todos' | 'conectados' | 'falta';

/** C-EQUIPO-GRANDE-SE-BUSCA: busca en todo el equipo, no solo en las personas de la vista. */
const buscarEnTodo = (texto: string) =>
  pedir<HallazgoEquipo<PersonaEquipo>>('POST', '/datos/agent/team/search', { texto });

/** «Mi equipo»: cada persona con su estado, lo que le falta y cómo hablarle. */
export function MiEquipo({
  ficha,
  idioma,
  vista,
  fallo,
  alVerificar,
}: {
  idioma: Idioma;
  vista: VistaEquipo | null;
  fallo: boolean;
  ficha?: boolean;
  /** C-GERENTE-COMPLETA-VERIFICACION: abrir la verificación de una persona. */
  alVerificar?: (id: string) => void;
}) {
  const t = enIdioma(TEXTOS_EQUIPO, idioma);
  const tk = enIdioma(T_KYC, idioma);
  const [filtro, setFiltro] = useState<Filtro>('todos');
  const [busca, setBusca] = useState('');
  const [copiado, setCopiado] = useState(false);
  const texto = busca.trim();
  // Se repite cuando la vista se refresca (cada minuto), como el resto de la lista.
  const enTodo = useBuscarEquipo(texto, Boolean(vista?.equipo?.parcial), buscarEnTodo, vista);
  if (!vista)
    return (
      <p className={fallo ? 'agente-aviso peligro' : 'pista'} role="status">
        {fallo ? t.error : '…'}
      </p>
    );
  if (ficha && vista.esGerente && !vista.equipo) return null;
  if (!vista.esGerente || !vista.equipo)
    return (
      <p className="agente-aviso" role="status">
        {t.sinEquipo}
      </p>
    );
  const { personas } = vista.equipo;
  const c = cifras(vista.equipo)!;
  const reintentando = fallo ? (
    <p className="agente-aviso" role="status" data-testid="gerente-reintentando">
      {t.reintentando}
    </p>
  ) : null;
  const yaEstan = new Set(personas.map((p) => p.id));
  const lista = [...personas, ...enTodo.personas.filter((p) => !yaEstan.has(p.id))]
    .filter((p) =>
      filtro === 'conectados' ? p.conectado : filtro === 'falta' ? !p.puede && !p.enEspera : true,
    )
    .filter(
      (p) =>
        // Lo que encontró el servidor ya coincide (puede ser por otra placa suya).
        !texto || !yaEstan.has(p.id) || coincideEnEquipo(texto, p.nombre, p.vehiculo?.placa ?? ''),
    )
    .sort((a, b) => Number(b.conectado) - Number(a.conectado) || Number(b.puede) - Number(a.puede));
  async function compartir() {
    const mensaje = t.mensajeUnete;
    if (navigator.share) {
      await navigator.share({ text: mensaje }).catch(() => undefined);
      return;
    }
    await navigator.clipboard?.writeText(mensaje);
    setCopiado(true);
  }
  return (
    <section className="gerente-equipo" data-testid="gerente-equipo">
      {reintentando}

      <div className="agente-tarjetas">
        <div className="agente-tarjeta">
          <span>
            <Radio size={16} aria-hidden="true" />
            {t.conectados}
          </span>
          <strong className="verde">{c.conectados}</strong>
        </div>
        <div className="agente-tarjeta">
          <span>{t.enCarrera}</span>
          <strong>{c.trabajando}</strong>
        </div>
        <div className="agente-tarjeta">
          <span>{t.listos}</span>
          <strong>{c.listos}</strong>
        </div>
        <div className="agente-tarjeta">
          <span>{t.lesFalta}</span>
          <strong>{c.lesFalta}</strong>
        </div>
        <div className="agente-tarjeta">
          <span>{t.carreras7}</span>
          <strong>{c.activos}</strong>
        </div>
      </div>
      {vista.equipo.parcial ? (
        <p className="pista" data-testid="gerente-solo-vistos">
          {t.soloVistos(personas.length)}
        </p>
      ) : null}
      {vista.equipo.flota && <PorVehiculo idioma={idioma} flota={vista.equipo.flota} />}
      <div className="gerente-codigo">
        <div>
          <small>{t.tuCiudad}</small>
          <span data-testid="gerente-por-ciudad">{t.porCiudad}</span>
        </div>
        <button type="button" className="boton secundario" onClick={() => void compartir()}>
          <Share2 size={16} aria-hidden="true" />
          {copiado ? t.copiado : t.compartir}
        </button>
      </div>
      <TrabadasGerente idioma={idioma} personas={personas} pais={vista.zona?.pais} />
      {/* C-VEHICULO-SIN-FOTOS: los de su ciudad que guardaron el vehículo sin la foto, para escribirles. */}
      <VehiculosSinFotos
        ruta="/datos/agent/team/no-photos"
        idioma={idioma}
        pedirLista={pedir}
        ocultarVacia
      />
      <HistorialDesconexiones ruta="/datos/agent/team/disconnections" idioma={idioma} />
      <div className="gerente-filtros" role="group">
        {(
          [
            ['todos', t.filtroTodos],
            ['conectados', t.filtroConectados],
            ['falta', t.filtroFalta],
          ] as const
        ).map(([clave, nombre]) => (
          <button
            key={clave}
            type="button"
            className={filtro === clave ? 'activa' : undefined}
            aria-pressed={filtro === clave}
            onClick={() => setFiltro(clave)}
          >
            {nombre}
          </button>
        ))}
        {!ficha && (
          <input
            type="search"
            value={busca}
            maxLength={MAX_LETRAS_BUSQUEDA}
            onChange={(e) => setBusca(e.target.value)}
            placeholder={t.buscar}
            aria-label={t.buscar}
          />
        )}
      </div>
      {vista.equipo.parcial && !ficha && !texto ? (
        <p className="pista" data-testid="gerente-equipo-parcial">
          {t.parcial}
        </p>
      ) : null}
      {enTodo.buscando ? (
        <p className="pista" role="status">
          {t.buscando}
        </p>
      ) : null}
      {enTodo.faltanLetras ? <p className="pista">{t.masLetras}</p> : null}
      {enTodo.hayMas ? (
        <p className="pista" role="status">
          {t.hayMas}
        </p>
      ) : null}
      {enTodo.fallo ? (
        <p role="alert">
          {enTodo.fallo === 'espera' ? t.esperaBusca : t.errorBusca}{' '}
          <button type="button" className="boton secundario" onClick={enTodo.reintentar}>
            {t.reintentar}
          </button>
        </p>
      ) : null}
      {personas.length === 0 ? (
        <p className="pista">{t.vacio}</p>
      ) : lista.length === 0 ? (
        enTodo.buscando || enTodo.fallo || enTodo.faltanLetras || enTodo.hayMas ? null : (
          <p className="pista">{t.nadie}</p>
        )
      ) : (
        <ul className="gerente-personas">
          {lista.map((p) => {
            const Vehiculo = p.vehiculo?.tipo === 'carro' ? Car : Bike;
            const estado = p.trabajando
              ? ['carrera', t.estadoCarrera]
              : p.conectado
                ? ['conectado', t.estadoConectado]
                : p.puede
                  ? ['puede', t.estadoPuede]
                  : p.enEspera
                    ? ['espera', t.estadoEspera]
                    : [
                        'falta',
                        `${t.leFalta} ${p.faltan.map((f) => textoFalta(tk, f)).join(', ')}`,
                      ];
            const numero = (p.telefono ?? '').replace(/\D/g, '');
            return (
              <li key={p.id} data-testid="gerente-persona">
                <div className="gerente-persona-datos">
                  <strong>{p.nombre}</strong>
                  {p.vehiculo ? (
                    <span className="suave">
                      <Vehiculo size={14} aria-hidden="true" />
                      {[p.vehiculo.marca, p.vehiculo.modelo, p.vehiculo.placa]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  ) : null}
                  <span className={`gerente-estado ${estado[0]}`}>{estado[1]}</span>
                  {p.carreras > 0 ? (
                    <small className="suave">{t.carreras(p.carreras)}</small>
                  ) : null}
                  {/* C-PROMO-PASADA-A-SALDO: lo que se le debe en efectivo, con su explicación. */}
                  {p.dinero ? (
                    <DineroConductorLinea dinero={p.dinero} idioma={idioma} compacto />
                  ) : null}
                </div>
                {numero || alVerificar ? (
                  <div className="gerente-persona-botones">
                    {alVerificar ? (
                      <button
                        type="button"
                        className="boton secundario"
                        onClick={() => alVerificar(p.id)}
                        data-testid="gerente-ver-verificacion"
                      >
                        <ShieldCheck size={16} aria-hidden="true" />
                        {t.verificacion}
                      </button>
                    ) : null}
                    {numero ? (
                      <>
                        <a className="boton secundario" href={`tel:+${numero}`}>
                          <Phone size={16} aria-hidden="true" />
                          {t.llamar}
                        </a>
                      </>
                    ) : null}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
      {/* C-CIUDADES-MUNICIPIOS: sus ciudades con la penetración por municipio. */}
      <CiudadesGerente idioma={idioma} />
    </section>
  );
}

const grupos = ['pendiente', 'contactado', 'resuelto'] as const;
type Grupo = (typeof grupos)[number];
type Seguimiento = {
  conductorId: string;
  nombre: string;
  motivos: { motivo: MotivoTrabada }[];
  incidentes: string[];
  estado: Grupo;
  avisos: number;
};
const mensajes = {
  es: {
    pendiente: 'Pendientes',
    contactado: 'Contactados',
    resuelto: 'Resueltos',
    titulo: (n: number) =>
      n === 1
        ? '1 conductor requiere seguimiento'
        : n
          ? n + ' conductores requieren seguimiento'
          : 'Seguimiento de conductores',
    ayuda: 'Si ya le escribiste, marca «Ya lo contacté». No hace falta repetir el mensaje.',
    esperando: 'Ya hubo contacto. El caso se resolverá cuando deje de aparecer el motivo.',
    resueltos: 'En los últimos 7 días dejaron de presentarse los motivos del seguimiento.',
    vacio: 'No hay conductores en este grupo.',
    aviso: (n: number) =>
      n === 1 ? 'Divoox envió un aviso automático.' : `Divoox envió ${n} avisos automáticos.`,
    marcar: 'Ya lo contacté',
    guardado: 'Contacto registrado. Puedes verlo en Contactados.',
    error:
      'No pudimos actualizar el seguimiento. Vuelve a cargar la lista antes de contactar a alguien.',
    recargar: 'Actualizar',
    cerrado: 'El viaje se cerró.',
    viaje_trabado:
      'Hay un viaje sin finalizar. Confirma con el conductor qué pasó antes de cerrarlo.',
    ofertas_sin_respuesta:
      'Varias solicitudes vencieron sin respuesta. Pregúntale si le llegan los avisos de viaje.',
    sin_avisos:
      'Su celular no está registrado para recibir avisos. Ayúdale a activar las notificaciones de Divoox Driver.',
    vehiculo_sin_fotos:
      'Guardó su vehículo y le falta la foto del frente para terminar su registro. Escríbele desde «Vehículo sin fotos».',
    nunca_conectado: 'Aún no se ha conectado. Pregúntale si necesita ayuda para comenzar.',
    sin_conectarse: `Lleva más de ${DIAS_SIN_CONECTARSE} días sin conectarse. Pregúntale si necesita ayuda para volver.`,
  },
  en: {
    pendiente: 'Pending',
    contactado: 'Contacted',
    resuelto: 'Resolved',
    titulo: (n: number) =>
      n === 1 ? '1 driver needs follow-up' : n ? n + ' drivers need follow-up' : 'Driver follow-up',
    ayuda:
      'If you already reached out, select “Already contacted”. You don’t need to send another message.',
    esperando: 'Already contacted. The case will close when the issue clears.',
    resueltos: 'These drivers no longer need follow-up as of the last 7 days.',
    vacio: 'No drivers in this group.',
    aviso: (n: number) =>
      n === 1 ? 'Divoox sent one automatic reminder.' : `Divoox sent ${n} automatic reminders.`,
    marcar: 'Already contacted',
    guardado: 'Contact recorded. Check the Contacted tab.',
    error: 'We couldn’t update follow-up. Refresh the list before contacting anyone.',
    recargar: 'Refresh',
    cerrado: 'Trip closed.',
    viaje_trabado: 'A trip is still open. Check with the driver before closing it.',
    ofertas_sin_respuesta:
      'Several requests expired without a reply. Ask if trip alerts are coming through.',
    sin_avisos:
      'No phone is registered for alerts. Help the driver enable Divoox Driver notifications.',
    vehiculo_sin_fotos:
      'Saved their vehicle but the front photo is missing to finish their sign-up. Message them from “Vehicle with no photos”.',
    nunca_conectado: 'This driver has never gone online. Ask if they need help getting started.',
    sin_conectarse: `Offline for more than ${DIAS_SIN_CONECTARSE} days. Ask if they need help going online.`,
  },
};
export function TrabadasGerente({
  idioma,
}: {
  idioma: Idioma;
  personas: PersonaEquipo[];
  pais?: string;
}) {
  const t = enIdioma(mensajes, idioma);
  const [lista, setLista] = useState<Seguimiento[]>([]);
  const [grupo, setGrupo] = useState<Grupo>('pendiente');
  const [aviso, setAviso] = useState('');
  const [fallo, setFallo] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [vuelta, setVuelta] = useState(0);
  useEffect(() => {
    let vivo = true;
    let leyendo = false;
    const leer = async () => {
      if (leyendo) return;
      leyendo = true;
      try {
        const r = await pedir<{ cuentas: Seguimiento[] }>('GET', '/datos/agent/team/stuck');
        if (vivo) {
          setLista(r.cuentas);
          setFallo(false);
        }
      } catch {
        if (vivo) setFallo(true);
      } finally {
        leyendo = false;
      }
    };
    if (!ocupado) void leer();
    const reloj = window.setInterval(() => {
      if (!ocupado && document.visibilityState === 'visible') void leer();
    }, MS_REFRESCO_EQUIPO);
    return () => {
      vivo = false;
      window.clearInterval(reloj);
    };
  }, [vuelta, ocupado]);
  async function registrar(c: Seguimiento, hecho?: boolean) {
    setOcupado(true);
    setAviso('');
    try {
      const ruta = '/datos/agent/team/stuck/' + encodeURIComponent(c.conductorId);
      if (hecho === undefined) {
        await pedir('POST', ruta + '/contact', { incidentes: c.incidentes });
        setLista((prev) => prev.map((x) => (x === c ? { ...x, estado: 'contactado' } : x)));
        setAviso(t.guardado);
      } else {
        await pedir('POST', ruta + '/close-trip', { hecho });
        setAviso(t.cerrado);
      }
    } catch {
      setAviso(
        idioma === 'es'
          ? 'No se pudo confirmar el cambio. Revisa el estado antes de volver a intentar.'
          : 'Could not confirm the change. Check the status before trying again.',
      );
      setFallo(true);
    } finally {
      setOcupado(false);
    }
  }
  if (!lista.length && !aviso && !fallo) return null;

  const visibles = lista.filter((c) => c.estado === grupo);
  const titulo = t.titulo(lista.filter((c) => c.estado === 'pendiente').length);
  return (
    <section className="gerente-trabadas" data-testid="gerente-trabadas" aria-label={titulo}>
      <strong>{titulo}</strong>
      <div className="gerente-filtros" role="group" aria-label={titulo}>
        {grupos.map((g) => (
          <button
            type="button"
            key={g}
            aria-pressed={grupo === g}
            className={grupo === g ? 'activa' : ''}
            onClick={() => {
              setGrupo(g);
              setAviso('');
            }}
          >
            {g === 'pendiente' ? t.pendiente : g === 'contactado' ? t.contactado : t.resuelto} (
            {lista.filter((c) => c.estado === g).length})
          </button>
        ))}
      </div>
      <small>
        {grupo === 'pendiente' ? t.ayuda : grupo === 'contactado' ? t.esperando : t.resueltos}
      </small>
      {aviso && (
        <p role="status" data-testid="gerente-trabada-aviso">
          {aviso}
        </p>
      )}
      {fallo && (
        <p role="alert">
          {t.error}{' '}
          <button
            className="boton secundario"
            type="button"
            onClick={() => setVuelta((v) => v + 1)}
          >
            {t.recargar}
          </button>
        </p>
      )}
      {!fallo && !visibles.length && <small>{t.vacio}</small>}
      <ul className="gerente-personas">
        {visibles.map((c) => {
          return (
            <li key={c.conductorId} className="gerente-persona" data-testid="gerente-trabada">
              <div className="gerente-persona-datos">
                <strong>{c.nombre}</strong>
                {c.motivos.map((m) => (
                  <span key={m.motivo}>{t[m.motivo]}</span>
                ))}
                {c.avisos > 0 && <small className="suave">{t.aviso(c.avisos)}</small>}
              </div>
              {c.motivos.some((m) => m.motivo === 'viaje_trabado') && (
                <div className="gerente-persona-botones">
                  <CerrarViajeSinEmpezar
                    idioma={idioma}
                    clase="boton"
                    testid="gerente-cerrar-viaje"
                    ocupado={ocupado || fallo}
                    enviar={(hecho) => registrar(c, hecho)}
                  />
                </div>
              )}
              {grupo === 'pendiente' && !fallo && (
                <div className="gerente-persona-botones">
                  <small>
                    {idioma === 'en'
                      ? 'Official support through Camila'
                      : 'Seguimiento oficial por Camila'}
                  </small>
                  <button
                    type="button"
                    className="boton"
                    disabled={ocupado}
                    onClick={() => void registrar(c)}
                  >
                    {t.marcar}
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
