import type { ReactNode } from 'react';
import { View } from 'react-native';
import { type Idioma } from '@tumbite/compartido';
import {
  AnchoDriver,
  DK,
  EstadoPapelDriver,
  FilaDriver,
  ListaDriver,
  PerfilCabeceraDriver,
  SelectorIdioma,
  TarjetaRegalo,
  Text,
  useRegaloCuenta,
  useSesion,
  VersionArriba,
} from '@tumbite/movil';

export type DestinoCuenta =
  | 'datos'
  | 'pedidos'
  | 'miRuta'
  | 'turnos'
  | 'clientesFijos'
  | 'miEquipo'
  | 'invitaClientes'
  | 'miCodigo'
  | 'puntosPorMedir'
  | 'calificaciones'
  | 'asiTeVen'
  | 'seguridad'
  | 'ayuda'
  | 'inicio';

const T = {
  es: {
    papeles: 'Papeles',
    papelesDetalle: 'Tus documentos y su vencimiento',
    vehiculo: 'Mis datos y vehículo',
    vehiculoDetalle: 'Tu vehículo, tu perfil y los ajustes',
    ofertas: 'Qué ofertas recibo',
    ofertasDetalle: 'Conecta o desconecta cada servicio en el inicio',
    entregas: 'Mis entregas',
    entregasDetalle: 'Tu historial y calificar al cliente',
    ruta: 'Mi ruta',
    rutaDetalle: 'Rutas de paquetes de Divoox Flex',
    turnos: 'Mis turnos',
    turnosDetalle: 'Reserva tus horas',
    miCodigo: 'Mi código para pasajeros',
    miCodigoDetalle: 'Tu número y tu QR: el viaje te llega directo',
    fijos: 'Clientes fijos',
    fijosDetalle: 'Quién te eligió y tus viajes fijos',
    invitaClientes: 'Invita a tus clientes',
    invitaClientesDetalle: 'Gana con cada viaje de los pasajeros que traes',
    equipo: 'Mi equipo e invitaciones',
    equipoDetalle: 'Tu Gerente de Zona, tu código y tu gente',
    equipoGerente: 'Mi equipo',
    equipoGerenteDetalle: 'Tu gente: quién está conectado y qué le falta a cada uno',
    calificaciones: 'Mis calificaciones',
    calificacionesDetalle: 'Lo que dicen de ti',
    asiTeVen: 'Así te ven los pasajeros',
    asiTeVenDetalle: 'Tu perfil público',
    seguridad: 'Seguridad',
    seguridadDetalle: 'Contactos de confianza y emergencias',
    ayuda: 'Ayuda',
    ayudaDetalle: 'Habla con el equipo de soporte',
    timbre: 'Probar el timbre',
    timbreDetalle: 'Comprueba que te llegan las ofertas',
    timbreDesconectado: 'Conéctate para hacer la prueba',
    idioma: 'Idioma',
    salir: 'Cerrar sesión',
    nivel: 'Nivel',
    pendientes: (n: number) => (n === 1 ? 'Falta 1' : `Faltan ${n}`),
  },
  en: {
    papeles: 'Documents',
    papelesDetalle: 'Your documents and when they expire',
    vehiculo: 'My details and vehicle',
    vehiculoDetalle: 'Your vehicle, your profile and settings',
    ofertas: 'Offers I get',
    ofertasDetalle: 'Turn each service on or off from Home',
    entregas: 'My deliveries',
    entregasDetalle: 'Your history and rating the customer',
    ruta: 'My route',
    rutaDetalle: 'Divoox Flex package routes',
    turnos: 'My shifts',
    turnosDetalle: 'Book your hours',
    miCodigo: 'My rider code',
    miCodigoDetalle: 'Your number and QR: the ride comes straight to you',
    fijos: 'Regular riders',
    fijosDetalle: 'Who picked you and your regular rides',
    invitaClientes: 'Invite your riders',
    invitaClientesDetalle: 'Earn on every ride of the riders you bring',
    equipo: 'My team and invitations',
    equipoDetalle: 'Your Zone Manager, your code and your people',
    equipoGerente: 'My team',
    equipoGerenteDetalle: 'Your people: who’s online and what each one is missing',
    calificaciones: 'My ratings',
    calificacionesDetalle: 'What people say about you',
    asiTeVen: 'How riders see you',
    asiTeVenDetalle: 'Your public profile',
    seguridad: 'Safety',
    seguridadDetalle: 'Trusted contacts and emergencies',
    ayuda: 'Help',
    ayudaDetalle: 'Talk to our support team',
    timbre: 'Test the ring',
    timbreDetalle: 'Check that offers reach you',
    timbreDesconectado: 'Go online to do the test',
    idioma: 'Language',
    salir: 'Sign out',
    nivel: 'Level',
    pendientes: (n: number) => (n === 1 ? '1 missing' : `${n} missing`),
  },
};

/**
 * C-REDISENO-DRIVER (pantalla «Cuenta» del borrador): la cabecera con su nombre y su nivel, y todo lo
 * de la cuenta en filas (papeles, vehículo, qué ofertas recibe, seguridad, ayuda, idioma con el
 * selector estilo Amazon y cerrar sesión). Reúne lo que antes estaba en el menú de arriba y en el
 * perfil: nada se pierde, todo queda a uno o dos toques.
 */
export function CuentaDriver({
  idioma,
  cambiarIdioma,
  nombre,
  nivel,
  puntaje,
  papelesPendientes,
  alPapeles,
  alIr,
  puntosPorMedir = null,
  gerente = false,
  invitaClientes = false,
  camiones = null,
  zonaYSoporte = null,
  timbre = null,
}: {
  idioma: Idioma;
  cambiarIdioma: (i: Idioma) => void;
  nombre: string;
  nivel?: string | null;
  puntaje?: string | null;
  /** Cuántas cosas del registro le faltan (0 = nada). */
  papelesPendientes: number;
  alPapeles: () => void;
  alIr: (v: DestinoCuenta) => void;
  /** C-ESTOY-AQUI: con una tarea de medición asignada, cuántos lugares le faltan (null = sin tarea). */
  puntosPorMedir?: number | null;
  /**
   * C-MI-EQUIPO-A-LA-VISTA (2 dic 2026, Rubén y Elensi no lo encontraban: era la fila diez): si es
   * Gerente, «Mi equipo» va arriba de todo, en su propia lista, y no se repite abajo.
   */
  gerente?: boolean;
  /** C-REFERIDOS-CLIENTES-CONDUCTOR: el programa está encendido en su ciudad. */
  invitaClientes?: boolean;
  /** C-CAMIONES-CLASIFICADOS: la fila «Camiones»; `null` sin camión aprobado o con la ciudad cerrada. */
  camiones?: ReactNode;
  /**
   * C-WHATSAPP-EN-CUENTA (16 dic 2026): el bloque «Tu zona y soporte» (`ZonaYSoporteDriver`), con el
   * grupo de su zona, quien lo atiende y los agentes cerca. Lo arma el inicio, que tiene la sesión.
   */
  zonaYSoporte?: ReactNode;
  /**
   * C-TIMBRE-BIENVENIDA: la fila «Probar el timbre» (repetir la prueba cuando quiera). `null` = no hay
   * prueba en esta cuenta (todavía no está aprobada). Sin conexión, la fila lo dice y no hace nada.
   */
  timbre?: { conectado: boolean; alTocar: () => void } | null;
}) {
  const t = idioma === 'en' ? T.en : T.es;
  const { salir } = useSesion();
  // C-REGALO-TODAS: la tarjeta regalo también en Cuenta (Richard, 1 dic 2026).
  const regalo = useRegaloCuenta();
  const datos = [
    ...(puntaje ? [{ fuerte: puntaje }] : []),
    ...(nivel ? [{ fuerte: nivel, texto: '' }] : []),
  ].map((d) => (d.texto === '' ? { fuerte: `${t.nivel} ${d.fuerte}` } : d));
  return (
    <View testID="cuenta-driver" style={{ backgroundColor: DK.fondo, flexGrow: 1 }}>
      <PerfilCabeceraDriver nombre={nombre} datos={datos} />
      <AnchoDriver estilo={{ paddingHorizontal: 16, paddingTop: 14, gap: 12, paddingBottom: 24 }}>
        {/* C-VERSION-A-LA-VISTA: qué versión tiene, apenas abre «Cuenta». */}
        <VersionArriba />
        <TarjetaRegalo regalo={regalo} quien="conductor" />
        {gerente ? (
          <ListaDriver testID="cuenta-lista-gerente">
            <FilaDriver
              primera
              icono="people-outline"
              titulo={t.equipoGerente}
              detalle={t.equipoGerenteDetalle}
              alTocar={() => alIr('miEquipo')}
              testID="cuenta-mi-equipo"
            />
          </ListaDriver>
        ) : null}
        {/* C-WHATSAPP-EN-CUENTA: todo lo de WhatsApp (el grupo de la zona, quien lo atiende y los
            agentes cerca) vive aquí, arriba, y no en el inicio. Para el Gerente, «Mi equipo» sigue
            primero (C-MI-EQUIPO-A-LA-VISTA). El bloque lo arma el inicio, que tiene la sesión. */}
        {zonaYSoporte}
        {/* C-WHATSAPP-EN-CUENTA (precisión de Richard por Gerencia, 16 dic 2026): los datos de su
            Gerente de Zona quedan junto a «Mi equipo e invitaciones», que va justo debajo. */}
        {gerente ? null : (
          <ListaDriver testID="cuenta-lista-equipo">
            <FilaDriver
              primera
              icono="people-outline"
              titulo={t.equipo}
              detalle={t.equipoDetalle}
              alTocar={() => alIr('miEquipo')}
              testID="cuenta-mi-equipo"
            />
          </ListaDriver>
        )}
        <ListaDriver testID="cuenta-lista-trabajo">
          <FilaDriver
            primera
            icono="document-text-outline"
            titulo={t.papeles}
            detalle={t.papelesDetalle}
            alTocar={alPapeles}
            testID="cuenta-papeles"
            derecha={
              papelesPendientes > 0 ? (
                <EstadoPapelDriver texto={t.pendientes(papelesPendientes)} tono="ambar" />
              ) : undefined
            }
          />
          <FilaDriver
            icono="car-outline"
            titulo={t.vehiculo}
            detalle={t.vehiculoDetalle}
            alTocar={() => alIr('datos')}
            testID="cuenta-vehiculo"
          />
          <FilaDriver
            icono="options-outline"
            titulo={t.ofertas}
            detalle={t.ofertasDetalle}
            alTocar={() => alIr('inicio')}
            testID="cuenta-ofertas"
          />
        </ListaDriver>
        <ListaDriver testID="cuenta-lista-viajes">
          <FilaDriver
            primera
            icono="receipt-outline"
            titulo={t.entregas}
            detalle={t.entregasDetalle}
            alTocar={() => alIr('pedidos')}
            testID="cuenta-entregas"
          />
          <FilaDriver
            icono="cube-outline"
            colorIcono={DK.petroleo}
            titulo={t.ruta}
            detalle={t.rutaDetalle}
            alTocar={() => alIr('miRuta')}
            testID="cuenta-mi-ruta"
          />
          {camiones}
          {puntosPorMedir != null ? (
            <FilaDriver
              icono="locate-outline"
              titulo={idioma === 'en' ? 'Points to measure' : 'Puntos por medir'}
              detalle={
                idioma === 'en'
                  ? `${puntosPorMedir} ${puntosPorMedir === 1 ? 'place' : 'places'} to check on the street`
                  : `${puntosPorMedir} ${puntosPorMedir === 1 ? 'lugar' : 'lugares'} por confirmar en la calle`
              }
              alTocar={() => alIr('puntosPorMedir')}
              testID="cuenta-puntos-por-medir"
            />
          ) : null}
          <FilaDriver
            icono="calendar-outline"
            titulo={t.turnos}
            detalle={t.turnosDetalle}
            alTocar={() => alIr('turnos')}
            testID="cuenta-turnos"
          />
          {/* C-VIAJE-DIRECTO: el número que dicta y su QR (la fila de taxis). */}
          <FilaDriver
            icono="qr-code-outline"
            titulo={t.miCodigo}
            detalle={t.miCodigoDetalle}
            alTocar={() => alIr('miCodigo')}
            testID="cuenta-mi-codigo"
          />
          <FilaDriver
            icono="repeat-outline"
            titulo={t.fijos}
            detalle={t.fijosDetalle}
            alTocar={() => alIr('clientesFijos')}
            testID="cuenta-clientes-fijos"
          />
          <FilaDriver
            icono="star-outline"
            titulo={t.calificaciones}
            detalle={t.calificacionesDetalle}
            alTocar={() => alIr('calificaciones')}
            testID="cuenta-calificaciones"
          />
          <FilaDriver
            icono="person-circle-outline"
            titulo={t.asiTeVen}
            detalle={t.asiTeVenDetalle}
            alTocar={() => alIr('asiTeVen')}
            testID="cuenta-asi-te-ven"
          />
          {/* C-REFERIDOS-CLIENTES-CONDUCTOR: solo con el programa encendido en su ciudad. */}
          {invitaClientes ? (
            <FilaDriver
              icono="gift-outline"
              titulo={t.invitaClientes}
              detalle={t.invitaClientesDetalle}
              alTocar={() => alIr('invitaClientes')}
              testID="cuenta-invita-clientes"
            />
          ) : null}
        </ListaDriver>
        <ListaDriver testID="cuenta-lista-ayuda">
          {timbre ? (
            <FilaDriver
              primera
              icono="notifications-outline"
              titulo={t.timbre}
              detalle={timbre.conectado ? t.timbreDetalle : t.timbreDesconectado}
              alTocar={timbre.conectado ? timbre.alTocar : undefined}
              testID="cuenta-timbre"
            />
          ) : null}
          <FilaDriver
            primera={!timbre}
            icono="shield-outline"
            titulo={t.seguridad}
            detalle={t.seguridadDetalle}
            alTocar={() => alIr('seguridad')}
            testID="cuenta-seguridad"
          />
          <FilaDriver
            icono="help-circle-outline"
            titulo={t.ayuda}
            detalle={t.ayudaDetalle}
            alTocar={() => alIr('ayuda')}
            testID="cuenta-ayuda"
          />
          <FilaDriver
            icono="globe-outline"
            titulo={t.idioma}
            testID="cuenta-idioma"
            derecha={<SelectorIdioma idioma={idioma} cambiar={cambiarIdioma} sobreClaro />}
          />
        </ListaDriver>
        <ListaDriver>
          <FilaDriver
            primera
            icono="log-out-outline"
            titulo={t.salir}
            alTocar={() => void salir()}
            testID="cuenta-salir"
            derecha={<Text> </Text>}
          />
        </ListaDriver>
      </AnchoDriver>
    </View>
  );
}
