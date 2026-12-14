import { useState } from 'react';
import { Linking, Pressable, ScrollView, Share, View } from 'react-native';
import {
  type Api,
  ErrorApi,
  type Idioma,
  enIdioma,
  fichasDe,
  mensajeFaltas,
} from '@tumbite/compartido';
import { Boton, C, Campo, CodigoQR, Icono, Pildora, Text } from '@tumbite/movil';
import { celularVisible, type Falta, soloDigitos } from './equipoLiderTextos';
import {
  type FiltroEquipo,
  filtrarEquipo,
  haceCuanto,
  ordenEquipo,
  seccionesEquipo,
} from './seccionesEquipo';
import { MapaEquipo } from './MapaEquipo';
import { AcuerdoGerente, GananciasGerente, useGerenteZona } from './GerenteZonaDriver';
import { type ComercioEquipo, MisComercios } from './MisComercios';

/**
 * C-EQUIPO-LIDER-REYES (29 nov 2026, Richard: «que vean todo lo de su gente… como reyes») — todos los
 * países. Lo que ve el líder de un equipo en «Mi equipo» (Driver en el celular y en la web, el mismo
 * código):
 * - arriba, los contadores: conectados, trabajando, registrados y directos (C-FICHA-FALTA, 30 nov 2026),
 *   y debajo aprobados, activos de 7 días y carreras;
 * - «Pueden trabajar»: quien tiene la luz verde (la MISMA del superadmin y del reparto);
 * - «Le falta a mi equipo»: al tocarla, solo los pendientes, cada uno con la ficha ÚNICA de lo que le
 *   falta (`fichasDe` del paquete compartido: qué es, dónde se hace en Driver y la frase para decírsela;
 *   nunca «+5»), y WhatsApp con ese mensaje listo y llamar. Quien pasa a verde sube solo;
 * - C-EQUIPO-SIN-ACEPTAR (1 dic 2026, Richard): nadie acepta nada; quien entra con el código ya es del
 *   equipo (no hay lista ni botón para aprobar a nadie);
 * - el código, el QR y compartir, para sumar más gente.
 * C-ESTADO-MIEMBRO (2 dic 2026, Richard por Gerencia: Yusbaldo preguntó dónde ve lo que le falta a su
 * gente): arriba cuántos están listos, cuántos tienen pendientes y cuántos están conectados; UNA sola
 * lista con primero los pendientes y después los conectados; cada persona con chulito verde («Listo para
 * trabajar») o X roja, su bombillo (verde conectado, gris desconectado, con «hace X») y, al tocarla, su
 * ficha con lo que le falta, Llamar y WhatsApp.
 * C-CLIENTES-GERENTE-OFICIAL: el Gerente oficial de una ciudad ve además a los clientes que llegaron sin
 * código, para ayudarles con su primer viaje. Sin dinero ni contacto, y sin prometer ganancias.
 * C-CLIENTES-CIUDAD-SIN-NOMBRE: los ve con un número en lugar del nombre y les pide a Divoox que les
 * recuerde confirmar el celular o hacer su primer viaje (el aviso lo manda Divoox, nunca él).
 * Nada sensible: ni documentos, ni fotos, ni correo, ni saldo. Solo su propio equipo (lo decide el
 * servidor).
 */
const T = {
  es: {
    equipo: 'Tu equipo',
    trabajandoAhora: 'Trabajando ahora',
    donde: 'Dónde:',
    dile: 'Dile:',
    loHaceDivoox: 'No tiene que hacer nada: lo revisa Divoox.',
    listos: 'Listos para trabajar',
    conectados: 'Conectados ahora',
    lesFalta: 'Les falta algo',
    aprobados: (n: number) => `Aprobados: ${n}`,
    activos: (n: number) => `Activos (7 días): ${n}`,
    carreras: (n: number) => `Carreras: ${n}`,
    filtros: {
      todos: 'Todos',
      falta: 'Les falta algo',
      listos: 'Listos',
      conectados: 'Conectados',
    } as Record<string, string>,
    sinGente: 'Todavía no hay nadie en tu equipo. Aquí verás a cada persona desde que se registra.',
    sinFiltro: 'Nadie en este grupo ahora.',
    conectado: 'Conectado ahora',
    desconectado: 'Desconectado',
    puede: 'Puede trabajar',
    leFalta: 'Le falta algo',
    enEspera: 'Su ciudad todavía no abre',
    paso: (h: number, t: number) => `Paso ${h} de ${t}`,
    desde: (f: string) => `Se registró el ${f}`,
    carrerasDe: (n: number) => (n === 1 ? '1 carrera' : `${n} carreras`),
    whatsapp: 'WhatsApp',
    llamar: 'Llamar',
    sinCelular: 'Sin celular en su cuenta',
    codigo: 'Tu código para sumar gente',
    compartir: 'Compartir mi enlace',
    mensaje: (enlace: string, codigo: string) =>
      `Trabaja conmigo en Divoox. Baja Divoox Driver y al registrarte escribe mi código ${codigo}: ${enlace}`,
    porCiudad: 'Todo el que se registra en tu ciudad queda en tu equipo.',
    compartirApp: 'Compartir la app',
    mensajeApp: (enlace: string) =>
      `Trabaja conmigo en Divoox. Baja Divoox Driver, regístrate y elige tu ciudad: ${enlace}`,
    // C-EQUIPO-CONTACTAR (6 dic 2026)
    filtrosEquipo: {
      todos: 'Todos',
      conectados: 'Conectados ahora',
      carros: 'Carros',
      motos: 'Motos',
    } as Record<FiltroEquipo, string>,
    buscar: 'Buscar por nombre o placa',
    mapaTitulo: 'Tu gente conectada ahora',
    mapaVacio: 'Nadie de tu equipo está conectado en tu ciudad en este momento.',
    sinCompartir: (n: number) =>
      n === 1
        ? '1 persona conectada todavía no te comparte su ubicación.'
        : `${n} personas conectadas todavía no te comparten su ubicación.`,
    enViajeAhora: (n: number) =>
      n === 1 ? '1 persona en viaje ahora' : `${n} personas en viaje ahora`,
    enViaje: 'En viaje',
    tipoVehiculo: { carro: 'Carro', moto: 'Moto' } as Record<string, string>,
    vehiculo: 'Vehículo',
    sinVehiculo: 'Sin vehículo registrado',
    pedirConexion: 'Pedirle que se conecte',
    pedido: 'Listo: le llegó el aviso para que se conecte.',
    sinResultados: 'Nadie de tu equipo coincide con ese filtro o esa búsqueda.',
    // C-ESTADO-MIEMBRO
    conPendientes: 'Con pendientes',
    gente: (n: number) => `Tu gente (${n})`,
    genteAyuda: 'Primero quien tiene algo pendiente. Toca a cada uno para ver su ficha.',
    listoTrabajar: 'Listo para trabajar',
    leFaltan: (n: number) => (n === 1 ? 'Le falta 1 cosa' : `Le faltan ${n} cosas`),
    desconectadoHace: (h: string) => `Desconectado · ${h}`,
    resumenEquipo: (r: number, t: number, d: number) =>
      `Registrados: ${r} · Trabajando: ${t} · Directos: ${d}`,
    // C-CLIENTES-GERENTE-OFICIAL
    clientes: (n: number) => `Clientes de tu ciudad (${n})`,
    clientesAyuda:
      'Se registraron en tu ciudad sin tu código. Para cuidar su privacidad ves un número en lugar de su nombre, y Divoox les avisa por ti.',
    // C-CLIENTES-CIUDAD-SIN-NOMBRE
    recordarCelular: 'Recordarles que confirmen su celular',
    invitarViaje: 'Invitarlos a su primer viaje',
    recordarAyuda:
      'El aviso lo manda Divoox por la app de cada cliente, como mucho uno cada 72 horas. Tú no recibes sus teléfonos.',
    enCola: (n: number) =>
      n === 1
        ? 'Listo. Divoox le avisa a 1 cliente por la app en los próximos minutos.'
        : `Listo. Divoox les avisa a ${n} clientes por la app en los próximos minutos.`,
    yaRecordado: (que: string) =>
      `${que}: Divoox ya les avisó hace poco. Podrás pedirlo otra vez 72 horas después del último aviso.`,
    invitadoPorTi: 'Lo invitaste tú',
    clienteAlias: (a: string) => `Cliente ${a}`,
    sinClientes: 'Todavía no llegó ningún cliente nuevo a tu ciudad.',
    registrados: (n: number) => `Registrados: ${n}`,
    confirmaron: (n: number) => `Confirmaron su celular: ${n}`,
    primerViaje: (n: number) => `Hicieron su primer viaje: ${n}`,
    celularOk: 'Celular confirmado',
    celularFalta: 'Sin confirmar su celular',
    viajeOk: 'Ya hizo su primer viaje',
    viajeFalta: 'Todavía sin primer viaje',
  },
  en: {
    equipo: 'Your team',
    trabajandoAhora: 'Working now',
    donde: 'Where:',
    dile: 'Tell them:',
    loHaceDivoox: 'Nothing to do: Divoox is reviewing it.',
    listos: 'Ready to work',
    conectados: 'Online now',
    lesFalta: 'Missing something',
    aprobados: (n: number) => `Approved: ${n}`,
    activos: (n: number) => `Active (7 days): ${n}`,
    carreras: (n: number) => `Trips: ${n}`,
    filtros: {
      todos: 'All',
      falta: 'Missing something',
      listos: 'Ready',
      conectados: 'Online',
    } as Record<string, string>,
    sinGente:
      'There’s no one on your team yet. Share your code and you’ll see each person here as soon as they sign up.',
    sinFiltro: 'No one in this group right now.',
    conectado: 'Online now',
    desconectado: 'Offline',
    puede: 'Can work',
    leFalta: 'Missing something',
    enEspera: 'Their city isn’t open yet',
    paso: (h: number, t: number) => `Step ${h} of ${t}`,
    desde: (f: string) => `Signed up on ${f}`,
    carrerasDe: (n: number) => (n === 1 ? '1 trip' : `${n} trips`),
    whatsapp: 'WhatsApp',
    llamar: 'Call',
    sinCelular: 'No phone on their account',
    codigo: 'Your code to add people',
    compartir: 'Share my link',
    mensaje: (enlace: string, codigo: string) =>
      `Work with me on Divoox. Get Divoox Driver and enter my code ${codigo} when you sign up: ${enlace}`,
    porCiudad: 'Everyone who signs up in your city is on your team.',
    compartirApp: 'Share the app',
    mensajeApp: (enlace: string) =>
      `Work with me on Divoox. Get Divoox Driver, sign up and choose your city: ${enlace}`,
    filtrosEquipo: {
      todos: 'All',
      conectados: 'Online now',
      carros: 'Cars',
      motos: 'Motorcycles',
    } as Record<FiltroEquipo, string>,
    buscar: 'Search by name or plate',
    mapaTitulo: 'Your people online now',
    mapaVacio: 'No one on your team is online in your city right now.',
    sinCompartir: (n: number) =>
      n === 1
        ? '1 online person hasn’t shared their location with you yet.'
        : `${n} online people haven’t shared their location with you yet.`,
    enViajeAhora: (n: number) => (n === 1 ? '1 person on a trip now' : `${n} people on a trip now`),
    enViaje: 'On a trip',
    tipoVehiculo: { carro: 'Car', moto: 'Motorcycle' } as Record<string, string>,
    vehiculo: 'Vehicle',
    sinVehiculo: 'No vehicle added',
    pedirConexion: 'Ask them to go online',
    pedido: 'Done: they got the notice to go online.',
    sinResultados: 'No one on your team matches that filter or search.',
    conPendientes: 'With pending steps',
    gente: (n: number) => `Your people (${n})`,
    genteAyuda: 'People with pending steps come first. Tap anyone to see their details.',
    listoTrabajar: 'Ready to work',
    leFaltan: (n: number) => (n === 1 ? '1 thing missing' : `${n} things missing`),
    desconectadoHace: (h: string) => `Offline · ${h}`,
    resumenEquipo: (r: number, t: number, d: number) =>
      `Signed up: ${r} · Working: ${t} · Direct: ${d}`,
    clientes: (n: number) => `Customers in your city (${n})`,
    clientesAyuda:
      'They joined Divoox in your city without your code. To protect their privacy you see a number instead of their name, and Divoox reminds them for you.',
    recordarCelular: 'Remind them to confirm their phone',
    invitarViaje: 'Invite them to their first trip',
    recordarAyuda:
      'Divoox sends the reminder through each customer’s app, at most one every 72 hours. You never get their phone numbers.',
    enCola: (n: number) =>
      n === 1
        ? 'Done. Divoox will notify 1 customer through the app in the next few minutes.'
        : `Done. Divoox will notify ${n} customers through the app in the next few minutes.`,
    yaRecordado: (que: string) =>
      `${que}: Divoox already reminded them recently. You can ask again 72 hours after the last reminder.`,
    invitadoPorTi: 'You invited them',
    clienteAlias: (a: string) => `Customer ${a}`,
    sinClientes: 'No new customers have joined in your city yet.',
    registrados: (n: number) => `Signed up: ${n}`,
    confirmaron: (n: number) => `Confirmed their phone: ${n}`,
    primerViaje: (n: number) => `Took their first trip: ${n}`,
    celularOk: 'Phone confirmed',
    celularFalta: 'Phone not confirmed',
    viajeOk: 'First trip done',
    viajeFalta: 'No first trip yet',
  },
};

export type PersonaEquipo = {
  id: string;
  nombre: string;
  telefono: string | null;
  estado: 'miembro' | 'solicitud';
  desde: string;
  aprobado: boolean;
  conectado: boolean;
  /** C-ESTADO-MIEMBRO: la última vez que su app mandó la ubicación (UTC); un servidor viejo no la manda. */
  vistoEn?: string | null;
  /** C-EQUIPO-CONTACTAR: su vehículo (tipo y placa), nada de sus papeles. */
  vehiculo?: { tipo: string; placa: string; marca: string; modelo: string } | null;
  /** C-EQUIPO-CONTACTAR: dónde está, SOLO si está conectado y libre en su ciudad (lo decide el servidor). */
  ubicacion?: { lat: number; lng: number } | null;
  /** C-GERENTE-VE-CON-PERMISO: aceptó que su líder lo vea en el mapa. */
  comparteUbicacion?: boolean;
  /** C-FICHA-FALTA: en una carrera ahora mismo. */
  trabajando?: boolean;
  /** C-FICHA-FALTA: entró con el código del Gerente. */
  directo?: boolean;
  puede: boolean;
  enEspera: boolean;
  faltan: Falta[];
  hechos: number;
  total: number;
  carreras: number;
  activo: boolean;
};

export type ContadoresEquipo = {
  registrados: number;
  aprobados: number;
  listos: number;
  conectados: number;
  trabajando?: number;
  directos?: number;
  lesFalta: number;
  solicitudes: number;
  activos: number;
  carreras: number;
};

/**
 * C-CLIENTES-GERENTE-OFICIAL: un cliente que llegó sin código a su ciudad (sin dinero ni contacto).
 * C-CLIENTES-CIUDAD-SIN-NOMBRE: `id` y `nombre` ya no son los de la cuenta: el servidor manda un alias
 * («Cliente C-48213») salvo para el que el Gerente invitó con su código.
 */
export type ClienteDeGerente = {
  id: string;
  nombre: string;
  alias?: string;
  invitadoPorTi?: boolean;
  celularConfirmado: boolean;
  primerViaje: boolean;
  desde: string;
};

export type EquipoLider = {
  nombre: string;
  codigo: string;
  enlace: string;
  /** C-GERENTE-POR-CIUDAD: equipo de Gerente de Zona; se arma por la ciudad, sin código. */
  porCiudad?: boolean;
  ciudad?: string;
  contadores?: ContadoresEquipo;
  personas?: PersonaEquipo[];
  /** C-MIS-COMERCIOS: los comercios de su equipo (un servidor viejo no los manda). */
  comercios?: ComercioEquipo[];
  /** C-CLIENTES-GERENTE-OFICIAL: solo llega si es el Gerente oficial de su ciudad. */
  clientes?: {
    total: number;
    confirmaron: number;
    conPrimerViaje: number;
    /** C-CLIENTES-CIUDAD-SIN-NOMBRE: a cuántos se les puede recordar ahora (un servidor viejo no lo manda). */
    porRecordar?: { celular: number; viaje: number };
    lista: ClienteDeGerente[];
  };
};

type Filtro = 'todos' | 'falta' | 'listos' | 'conectados';

const tarjeta = {
  borderWidth: 1,
  borderColor: '#2a2a2a',
  borderRadius: 12,
  padding: 12,
  gap: 8,
  backgroundColor: '#fff',
} as const;

const GRIS = '#666B73';

/** «29 nov» con la fecha de la base (UTC, «2026-11-29 22:55:56»). */
function fechaCorta(f: string, idioma: Idioma) {
  const d = new Date(`${f.replace(' ', 'T')}Z`);
  if (Number.isNaN(d.getTime())) return f.slice(0, 10);
  return d.toLocaleDateString(idioma === 'en' ? 'en-US' : 'es', { day: 'numeric', month: 'short' });
}

/** Lo que entra en cada filtro (los mismos números de los contadores de arriba). */
export function enFiltro(p: PersonaEquipo, f: Filtro) {
  if (f === 'falta') return !p.puede;
  if (f === 'listos') return p.puede;
  if (f === 'conectados') return p.conectado;
  return true;
}

export function EquipoDelLider({
  api,
  idioma,
  equipo,
}: {
  api: Api;
  idioma: Idioma;
  equipo: EquipoLider;
}) {
  const t = enIdioma(T, idioma);
  // C-ESTADO-MIEMBRO: la ficha abierta (una a la vez).
  const [abierto, setAbierto] = useState<string | null>(null);
  const personas = equipo.personas ?? [];
  const k: ContadoresEquipo = equipo.contadores ?? {
    registrados: personas.length,
    aprobados: 0,
    listos: 0,
    conectados: 0,
    lesFalta: 0,
    solicitudes: 0,
    activos: 0,
    carreras: 0,
  };
  // Los mismos grupos de la luz (C-FICHA-FALTA): los números de arriba salen de aquí.
  const { pueden, pendientes } = seccionesEquipo(personas);
  // C-EQUIPO-CONTACTAR: filtros, búsqueda, la persona elegida en el mapa y los avisos ya pedidos.
  const [filtro, setFiltro] = useState<FiltroEquipo>('todos');
  const [busqueda, setBusqueda] = useState('');
  const [enMapa, setEnMapa] = useState<string | null>(null);
  const [pedidos, setPedidos] = useState<Record<string, string>>({});
  // C-ESTADO-MIEMBRO: una sola lista, primero los pendientes y después los conectados.
  const lista = ordenEquipo(filtrarEquipo(personas, filtro, busqueda));
  const puntosMapa = personas
    .filter((p) => p.ubicacion)
    .map((p) => ({ id: p.id, nombre: p.nombre, lat: p.ubicacion!.lat, lng: p.ubicacion!.lng }));
  const enViajeAhora = personas.filter((p) => p.trabajando).length;
  const sinCompartir = personas.filter(
    (p) => p.conectado && !p.trabajando && p.comparteUbicacion === false,
  ).length;
  const elegidoMapa = personas.find((p) => p.id === enMapa && p.ubicacion) ?? null;
  async function pedirConexion(p: PersonaEquipo) {
    try {
      await api.pedir('POST', `/datos/repartidor/mi-equipo/${p.id}/pedir-conexion`, {});
      setPedidos((x) => ({ ...x, [p.id]: t.pedido }));
    } catch (e) {
      setPedidos((x) => ({ ...x, [p.id]: e instanceof ErrorApi ? e.message : String(e) }));
    }
  }
  const avisoPedido = (id: string) => new Map(Object.entries(pedidos)).get(id);
  // C-CLIENTES-CIUDAD-SIN-NOMBRE: el recordatorio lo manda Divoox; aquí solo se pide y se dice cómo quedó.
  const [recordando, setRecordando] = useState<'celular' | 'viaje' | null>(null);
  const [recordados, setRecordados] = useState<Partial<Record<'celular' | 'viaje', string>>>({});
  async function recordar(tipo: 'celular' | 'viaje') {
    setRecordando(tipo);
    try {
      const r = await api.pedir<{ encolados: number }>(
        'POST',
        '/datos/repartidor/mi-equipo/clientes/recordar',
        { tipo },
      );
      setRecordados((x) => ({ ...x, [tipo]: t.enCola(r.encolados) }));
    } catch (e) {
      setRecordados((x) => ({ ...x, [tipo]: e instanceof ErrorApi ? e.message : String(e) }));
    } finally {
      setRecordando(null);
    }
  }
  /** «Carro · AB123CD · Toyota Corolla», o «Sin vehículo registrado». */
  const vehiculoDe = (p: PersonaEquipo) => {
    const v = p.vehiculo;
    if (!v) return t.sinVehiculo;
    const tipo = new Map(Object.entries(t.tipoVehiculo)).get(v.tipo) ?? t.vehiculo;
    return [tipo, v.placa, `${v.marca} ${v.modelo}`.trim()].filter(Boolean).join(' · ');
  };
  const lineaVehiculo = (p: PersonaEquipo) => (
    <View
      style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
      testID={`equipo-vehiculo-${p.id}`}
    >
      <Icono
        nombre={p.vehiculo?.tipo === 'moto' ? 'bicycle-outline' : 'car-outline'}
        tamano={16}
        color={GRIS}
      />
      <Text style={{ color: C.secundario, fontSize: 13, flex: 1 }} numberOfLines={1}>
        {vehiculoDe(p)}
      </Text>
    </View>
  );
  // C-GERENTE-ZONA: su cargo, su acuerdo y sus ganancias (null si no es Gerente de Zona).
  const gerente = useGerenteZona(api);
  const cifra = (etiqueta: string, n: number, color: string, testID: string) => (
    <View style={{ flexBasis: '30%', flexGrow: 1, ...tarjeta, gap: 2 }} testID={testID}>
      <Text style={{ fontSize: 26, fontWeight: '800', color }}>{n}</Text>
      <Text style={{ color: GRIS, fontSize: 13 }} numberOfLines={2}>
        {etiqueta}
      </Text>
    </View>
  );
  /** Llamar y WhatsApp (con el mensaje listo), o «sin celular». */
  const contacto = (p: PersonaEquipo, mensaje: string) => {
    const digitos = p.telefono ? soloDigitos(p.telefono) : '';
    if (!digitos) return <Text style={{ color: GRIS, fontSize: 12 }}>{t.sinCelular}</Text>;
    return (
      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          gap: 8,
          minWidth: 0,
          alignItems: 'center',
        }}
      >
        <Text
          style={{ flexBasis: '100%', color: C.secundario, fontSize: 15, fontWeight: '700' }}
          selectable
          testID={`equipo-celular-${p.id}`}
        >
          {celularVisible(digitos)}
        </Text>
        <Boton
          texto={t.llamar}
          secundario
          enFila
          icono="call-outline"
          alTocar={() => void Linking.openURL(`tel:+${digitos}`)}
          testID={`equipo-llamar-${p.id}`}
        />
        <Boton
          texto={t.whatsapp}
          exito
          enFila
          icono="logo-whatsapp"
          alTocar={() => {
            const url = `https://wa.me/${digitos}?text=${encodeURIComponent(mensaje)}`;
            void Linking.openURL(url);
          }}
          testID={`equipo-whatsapp-${p.id}`}
        />
      </View>
    );
  };
  const enLinea = (p: PersonaEquipo) => p.conectado || Boolean(p.trabajando);
  /** El bombillo: verde conectado (o en una carrera), gris desconectado. */
  const punto = (p: PersonaEquipo) => (
    <View
      testID={`equipo-bombillo-${p.id}`}
      style={{
        width: 10,
        height: 10,
        borderRadius: 5,
        backgroundColor: enLinea(p) ? C.exito : '#C4C7CC',
      }}
    />
  );
  /** «Conectado ahora», «Trabajando ahora» o «Desconectado · hace 2 h». */
  const estadoDe = (p: PersonaEquipo) => {
    if (p.trabajando) return t.trabajandoAhora;
    if (p.conectado) return t.conectado;
    const hace = haceCuanto(p.vistoEn, idioma);
    return hace ? t.desconectadoHace(hace) : t.desconectado;
  };
  const clientes = equipo.clientes;
  return (
    <View style={{ gap: 12 }} testID="mi-equipo-lider">
      {/* C-GERENTE-ZONA: el acuerdo que falta aceptar va arriba de todo. */}
      <AcuerdoGerente estado={gerente} idioma={idioma} />
      <View style={{ gap: 2 }}>
        <Text style={{ color: GRIS }}>{t.equipo}</Text>
        <Text style={{ fontSize: 20, fontWeight: '800', color: C.secundario }}>
          {equipo.nombre}
        </Text>
        {equipo.ciudad ? <Text style={{ color: GRIS }}>{equipo.ciudad}</Text> : null}
      </View>
      {/* C-ESTADO-MIEMBRO: listos, con pendientes y conectados. */}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {cifra(t.listos, pueden.length, C.exito, 'equipo-listos')}
        {cifra(
          t.conPendientes,
          pendientes.length,
          pendientes.length ? C.primario : C.secundario,
          'equipo-con-pendientes',
        )}
        {cifra(t.conectados, k.conectados, C.exito, 'equipo-conectados')}
      </View>
      <Text style={{ color: GRIS }} testID="equipo-resumen">
        {t.resumenEquipo(k.registrados, k.trabajando ?? 0, k.directos ?? 0)} ·{' '}
        {t.aprobados(k.aprobados)} · {t.activos(k.activos)} · {t.carreras(k.carreras)}
      </Text>
      <GananciasGerente estado={gerente} idioma={idioma} />
      {/* C-EQUIPO-CONTACTAR: el mapa con la gente conectada y libre de su ciudad. */}
      {personas.length ? (
        <View style={{ gap: 8 }} testID="equipo-mapa">
          <Text style={{ fontWeight: '800', fontSize: 16, color: C.secundario }}>
            {t.mapaTitulo}
          </Text>
          {puntosMapa.length ? (
            <MapaEquipo puntos={puntosMapa} alElegir={setEnMapa} />
          ) : sinCompartir ? null : (
            <Text style={{ color: GRIS }}>{t.mapaVacio}</Text>
          )}
          {sinCompartir ? (
            <Text style={{ color: GRIS }} testID="equipo-sin-compartir">
              {t.sinCompartir(sinCompartir)}
            </Text>
          ) : null}
          {enViajeAhora ? (
            <Text style={{ color: C.exito, fontWeight: '700' }} testID="equipo-en-viaje">
              {t.enViajeAhora(enViajeAhora)}
            </Text>
          ) : null}
          {elegidoMapa ? (
            <View style={tarjeta} testID="equipo-mapa-ficha">
              <Text style={{ fontWeight: '800', fontSize: 16, color: C.secundario }}>
                {elegidoMapa.nombre}
              </Text>
              {lineaVehiculo(elegidoMapa)}
              {contacto(elegidoMapa, mensajeFaltas(elegidoMapa.nombre, [], idioma))}
            </View>
          ) : null}
        </View>
      ) : null}
      {!personas.length ? (
        <Text style={{ color: GRIS }} testID="equipo-vacio">
          {t.sinGente}
        </Text>
      ) : (
        <View style={{ gap: 8 }} testID="equipo-gente">
          <View style={{ gap: 2 }}>
            <Text style={{ fontWeight: '800', fontSize: 16, color: C.secundario }}>
              {t.gente(personas.length)}
            </Text>
            <Text style={{ color: GRIS, fontSize: 13 }}>{t.genteAyuda}</Text>
          </View>
          {/* C-EQUIPO-CONTACTAR: filtros y buscador por nombre o placa. */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 8 }}
            testID="equipo-filtros"
          >
            {(['todos', 'conectados', 'carros', 'motos'] as const).map((f) => (
              <Pildora
                key={f}
                texto={new Map(Object.entries(t.filtrosEquipo)).get(f) ?? f}
                activa={filtro === f}
                alTocar={() => setFiltro(f)}
                testID={`equipo-filtro-${f}`}
              />
            ))}
          </ScrollView>
          <Campo
            etiqueta={t.buscar}
            value={busqueda}
            onChangeText={setBusqueda}
            autoCorrect={false}
            testID="equipo-buscar"
          />
          {!lista.length ? (
            <Text style={{ color: GRIS }} testID="equipo-sin-resultados">
              {t.sinResultados}
            </Text>
          ) : null}
          {lista.map((p) => {
            const fichas = p.puede ? [] : fichasDe(p.faltan, idioma);
            const abierta = abierto === p.id;
            return (
              <View key={p.id} style={tarjeta} testID={`equipo-persona-${p.id}`}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded: abierta }}
                  onPress={() => setAbierto((a) => (a === p.id ? null : p.id))}
                  testID={`equipo-abrir-${p.id}`}
                  style={{ gap: 4 }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Icono
                      nombre={p.puede ? 'checkmark-circle' : 'close-circle'}
                      tamano={24}
                      color={p.puede ? C.exito : C.primario}
                      testID={`equipo-estado-${p.id}`}
                    />
                    <Text
                      style={{ flex: 1, fontWeight: '800', fontSize: 16, color: C.secundario }}
                      numberOfLines={2}
                    >
                      {p.nombre}
                    </Text>
                    <Icono
                      nombre={abierta ? 'chevron-up' : 'chevron-down'}
                      tamano={20}
                      color={C.secundario}
                    />
                  </View>
                  <Text
                    style={{
                      color: p.puede ? C.exito : C.primario,
                      fontWeight: '700',
                      fontSize: 13,
                    }}
                  >
                    {p.puede ? t.listoTrabajar : t.leFaltan(Math.max(fichas.length, 1))}
                  </Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    {punto(p)}
                    <Text style={{ color: enLinea(p) ? C.exito : GRIS, fontSize: 13, flex: 1 }}>
                      {estadoDe(p)}
                    </Text>
                  </View>
                </Pressable>
                {/* C-EQUIPO-CONTACTAR: su vehículo y su teléfono a un toque, sin abrir la ficha. */}
                {lineaVehiculo(p)}
                {contacto(p, mensajeFaltas(p.nombre, fichas, idioma))}
                {!enLinea(p) ? (
                  <View style={{ gap: 4 }}>
                    <Boton
                      texto={t.pedirConexion}
                      secundario
                      icono="notifications-outline"
                      alTocar={() => void pedirConexion(p)}
                      testID={`equipo-pedir-conexion-${p.id}`}
                    />
                    {avisoPedido(p.id) ? (
                      <Text
                        style={{ color: avisoPedido(p.id) === t.pedido ? C.exito : C.primario }}
                        testID={`equipo-pedido-${p.id}`}
                      >
                        {avisoPedido(p.id)}
                      </Text>
                    ) : null}
                  </View>
                ) : null}
                {abierta ? (
                  <View style={{ gap: 8 }} testID={`equipo-ficha-${p.id}`}>
                    <Text style={{ color: GRIS, fontSize: 13 }}>
                      {p.puede ? t.puede : t.paso(p.hechos, p.total)} · {t.carrerasDe(p.carreras)} ·{' '}
                      {t.desde(fechaCorta(p.desde, idioma))}
                    </Text>
                    {p.enEspera ? (
                      <Text style={{ color: '#8A5A00', fontWeight: '700' }}>{t.enEspera}</Text>
                    ) : null}
                    {fichas.map((f, n) => (
                      <View
                        key={`${f.clave}-${n}`}
                        style={{
                          borderRadius: 8,
                          padding: 8,
                          gap: 2,
                          backgroundColor: f.loHaceDivoox ? '#F2F3F5' : '#FDECEE',
                        }}
                      >
                        <Text style={{ fontWeight: '800', color: C.secundario }}>
                          {n + 1}. {f.que}
                        </Text>
                        {f.loHaceDivoox ? (
                          <Text style={{ color: GRIS }}>{t.loHaceDivoox}</Text>
                        ) : (
                          <>
                            <Text style={{ color: C.secundario }}>
                              <Text style={{ fontWeight: '700' }}>{t.donde}</Text> {f.donde}
                            </Text>
                            <Text style={{ color: GRIS }}>
                              <Text style={{ fontWeight: '700', color: C.secundario }}>
                                {t.dile}
                              </Text>{' '}
                              {f.frase}
                            </Text>
                          </>
                        )}
                      </View>
                    ))}
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      )}
      {/* C-CLIENTES-GERENTE-OFICIAL: los clientes que llegaron sin código a su ciudad. */}
      {clientes ? (
        <View style={{ gap: 8 }} testID="equipo-clientes">
          <View style={{ gap: 2 }}>
            <Text style={{ fontWeight: '800', fontSize: 16, color: C.secundario }}>
              {t.clientes(clientes.total)}
            </Text>
            <Text style={{ color: GRIS, fontSize: 13 }}>{t.clientesAyuda}</Text>
          </View>
          {clientes.total ? (
            <Text style={{ color: GRIS }} testID="equipo-clientes-resumen">
              {t.registrados(clientes.total)} · {t.confirmaron(clientes.confirmaron)} ·{' '}
              {t.primerViaje(clientes.conPrimerViaje)}
            </Text>
          ) : (
            <Text style={{ color: GRIS }}>{t.sinClientes}</Text>
          )}
          {/* C-CLIENTES-CIUDAD-SIN-NOMBRE: los dos recordatorios, que manda Divoox (nunca el Gerente). */}
          {clientes.total && clientes.porRecordar ? (
            <View style={[tarjeta, { gap: 10 }]} testID="equipo-clientes-recordar">
              <Text style={{ color: GRIS, fontSize: 13 }}>{t.recordarAyuda}</Text>
              {(
                [
                  ['celular', t.recordarCelular, clientes.total - clientes.confirmaron],
                  ['viaje', t.invitarViaje, clientes.total - clientes.conPrimerViaje],
                ] as const
              ).map(([tipo, texto, faltan]) => {
                if (!faltan) return null;
                const hecho = tipo === 'celular' ? recordados.celular : recordados.viaje;
                if (hecho)
                  return (
                    <Text
                      key={tipo}
                      style={{ color: C.secundario, fontSize: 13 }}
                      testID={`equipo-recordar-${tipo}-hecho`}
                    >
                      {hecho}
                    </Text>
                  );
                if (
                  !(tipo === 'celular'
                    ? clientes.porRecordar?.celular
                    : clientes.porRecordar?.viaje)
                )
                  return (
                    <Text
                      key={tipo}
                      style={{ color: GRIS, fontSize: 13 }}
                      testID={`equipo-recordar-${tipo}-espera`}
                    >
                      {t.yaRecordado(texto)}
                    </Text>
                  );
                return (
                  <Boton
                    key={tipo}
                    texto={texto}
                    secundario
                    icono={tipo === 'celular' ? 'call-outline' : 'car-outline'}
                    cargando={recordando === tipo}
                    alTocar={() => void recordar(tipo)}
                    testID={`equipo-recordar-${tipo}`}
                  />
                );
              })}
            </View>
          ) : null}
          {clientes.lista.map((cl) => (
            <View key={cl.id} style={[tarjeta, { gap: 4 }]} testID={`equipo-cliente-${cl.id}`}>
              <Text style={{ fontWeight: '800', fontSize: 15, color: C.secundario }}>
                {cl.alias && !cl.invitadoPorTi ? t.clienteAlias(cl.alias) : cl.nombre}
              </Text>
              {cl.invitadoPorTi ? (
                <Text style={{ color: GRIS, fontSize: 12 }}>{t.invitadoPorTi}</Text>
              ) : null}
              {[
                [cl.celularConfirmado, t.celularOk, t.celularFalta],
                [cl.primerViaje, t.viajeOk, t.viajeFalta],
              ].map(([ok, si, no]) => (
                <View
                  key={String(si)}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
                >
                  <Icono
                    nombre={ok ? 'checkmark-circle' : 'ellipse-outline'}
                    tamano={18}
                    color={ok ? C.exito : GRIS}
                  />
                  <Text style={{ color: ok ? C.secundario : GRIS, fontSize: 13, flex: 1 }}>
                    {ok ? si : no}
                  </Text>
                </View>
              ))}
            </View>
          ))}
        </View>
      ) : null}
      {/* C-MIS-COMERCIOS: los comercios de su equipo, con su estado y lo que les falta. */}
      {equipo.comercios ? <MisComercios comercios={equipo.comercios} idioma={idioma} /> : null}
      <View style={[tarjeta, { alignItems: 'center' }]} testID="equipo-invitar">
        <Text style={{ color: GRIS, textAlign: 'center' }}>
          {equipo.porCiudad ? t.porCiudad : t.codigo}
        </Text>
        <CodigoQR
          texto={equipo.enlace}
          numero={equipo.porCiudad ? 'divoox.com/download' : equipo.codigo}
          tamano={180}
        />
        <Boton
          texto={equipo.porCiudad ? t.compartirApp : t.compartir}
          alTocar={() =>
            void Share.share({
              message: equipo.porCiudad
                ? t.mensajeApp(equipo.enlace)
                : t.mensaje(equipo.enlace, equipo.codigo),
            })
          }
        />
      </View>
    </View>
  );
}
