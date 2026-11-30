import { useState } from 'react';
import { Linking, Pressable, Share, View } from 'react-native';
import {
  type Api,
  ErrorApi,
  type Idioma,
  enIdioma,
  fichasDe,
  mensajeFaltas,
} from '@tumbite/compartido';
import { Boton, C, CodigoQR, Icono, Text } from '@tumbite/movil';
import { celularVisible, type Falta, soloDigitos } from './equipoLiderTextos';
import { seccionesEquipo } from './seccionesEquipo';
import { AcuerdoGerente, GananciasGerente, useGerenteZona } from './GerenteZonaDriver';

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
 * - las solicitudes del modelo viejo, si quedara alguna: «Aceptar» o «Rechazar» ahí mismo;
 * - el código, el QR y compartir, para sumar más gente.
 * Nada sensible: ni documentos, ni fotos, ni correo, ni saldo. Solo su propio equipo (lo decide el
 * servidor).
 */
const T = {
  es: {
    equipo: 'Tu equipo',
    registrados: 'Registrados',
    trabajando: 'Trabajando',
    directos: 'Directos',
    pueden: (n: number) => `Pueden trabajar (${n})`,
    lesFaltaTitulo: (n: number) => `Le falta a mi equipo (${n})`,
    verLista: 'Toca para ver quién y qué le falta',
    ocultar: 'Ocultar la lista',
    nadiePendiente: 'Todo tu equipo puede trabajar.',
    nadieVerde: 'Todavía nadie de tu equipo puede trabajar.',
    porAceptar: 'Por aceptar',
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
      aceptar: 'Por aceptar',
    } as Record<string, string>,
    sinGente:
      'Todavía no hay nadie en tu equipo. Comparte tu código y aquí verás a cada persona desde que se registra.',
    sinFiltro: 'Nadie en este grupo ahora.',
    conectado: 'Conectado ahora',
    desconectado: 'Desconectado',
    puede: 'Puede trabajar',
    leFalta: 'Le falta algo',
    enEspera: 'Su ciudad todavía no abre',
    paso: (h: number, t: number) => `Paso ${h} de ${t}`,
    desde: (f: string) => `Se registró el ${f}`,
    carrerasDe: (n: number) => (n === 1 ? '1 carrera' : `${n} carreras`),
    solicitud: 'Quiere entrar a tu equipo. Acéptalo para que quede contigo.',
    aceptar: 'Aceptar',
    rechazar: 'Rechazar',
    whatsapp: 'WhatsApp',
    llamar: 'Llamar',
    sinCelular: 'Sin celular en su cuenta',
    codigo: 'Tu código para sumar gente',
    compartir: 'Compartir mi enlace',
    mensaje: (enlace: string, codigo: string) =>
      `Trabaja conmigo en Divoox. Baja Divoox Driver y al registrarte escribe mi código ${codigo}: ${enlace}`,
  },
  en: {
    equipo: 'Your team',
    registrados: 'Signed up',
    trabajando: 'Working',
    directos: 'Direct',
    pueden: (n: number) => `Can work (${n})`,
    lesFaltaTitulo: (n: number) => `What my team is missing (${n})`,
    verLista: 'Tap to see who and what they’re missing',
    ocultar: 'Hide the list',
    nadiePendiente: 'Your whole team can work.',
    nadieVerde: 'No one on your team can work yet.',
    porAceptar: 'To accept',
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
      aceptar: 'To accept',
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
    solicitud: 'Wants to join your team. Accept them so they stay with you.',
    aceptar: 'Accept',
    rechazar: 'Decline',
    whatsapp: 'WhatsApp',
    llamar: 'Call',
    sinCelular: 'No phone on their account',
    codigo: 'Your code to add people',
    compartir: 'Share my link',
    mensaje: (enlace: string, codigo: string) =>
      `Work with me on Divoox. Get Divoox Driver and enter my code ${codigo} when you sign up: ${enlace}`,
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

export type EquipoLider = {
  nombre: string;
  codigo: string;
  enlace: string;
  ciudad?: string;
  contadores?: ContadoresEquipo;
  personas?: PersonaEquipo[];
};

type Filtro = 'todos' | 'falta' | 'listos' | 'conectados' | 'aceptar';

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
  if (f === 'aceptar') return p.estado === 'solicitud';
  return true;
}

export function EquipoDelLider({
  api,
  idioma,
  equipo,
  alCambiar,
}: {
  api: Api;
  idioma: Idioma;
  equipo: EquipoLider;
  /** Después de aceptar o rechazar, se vuelve a leer el equipo. */
  alCambiar: () => void;
}) {
  const t = enIdioma(T, idioma);
  const [abierta, setAbierta] = useState(false);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [error, setError] = useState('');
  const personas = equipo.personas ?? [];
  const k = equipo.contadores ?? {
    registrados: personas.length,
    aprobados: 0,
    listos: 0,
    conectados: 0,
    lesFalta: 0,
    solicitudes: 0,
    activos: 0,
    carreras: 0,
  };
  // C-FICHA-FALTA: arriba «Pueden trabajar», abajo solo los pendientes (el mismo cálculo de la luz).
  const { solicitudes, pueden, pendientes } = seccionesEquipo(personas);
  // C-GERENTE-ZONA: su cargo, su acuerdo y sus ganancias (null si no es Gerente de Zona).
  const gerente = useGerenteZona(api);
  async function resolver(id: string, aceptar: boolean) {
    setError('');
    setOcupado(id);
    try {
      await api.pedir('POST', `/datos/repartidor/linea/solicitudes/${id}`, { aceptar });
      alCambiar();
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    } finally {
      setOcupado(null);
    }
  }
  const cifra = (etiqueta: string, n: number, color: string, testID: string) => (
    <View style={{ flexBasis: '47%', flexGrow: 1, ...tarjeta, gap: 2 }} testID={testID}>
      <Text style={{ fontSize: 26, fontWeight: '800', color }}>{n}</Text>
      <Text style={{ color: GRIS, fontSize: 13 }} numberOfLines={1}>
        {etiqueta}
      </Text>
    </View>
  );
  /** WhatsApp y llamar (con el mensaje listo), o «sin celular». */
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
        <Boton
          texto={t.llamar}
          secundario
          enFila
          icono="call-outline"
          alTocar={() => void Linking.openURL(`tel:+${digitos}`)}
          testID={`equipo-llamar-${p.id}`}
        />
      </View>
    );
  };
  const punto = (p: PersonaEquipo) => (
    <View
      style={{
        width: 10,
        height: 10,
        borderRadius: 5,
        backgroundColor: p.conectado || p.trabajando ? C.exito : '#C4C7CC',
      }}
    />
  );
  const estadoDe = (p: PersonaEquipo) =>
    p.trabajando ? t.trabajandoAhora : p.conectado ? t.conectado : t.desconectado;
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
      {/* C-FICHA-FALTA: conectados, trabajando, registrados y directos. */}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {cifra(t.conectados, k.conectados, C.exito, 'equipo-conectados')}
        {cifra(t.trabajando, k.trabajando ?? 0, C.exito, 'equipo-trabajando')}
        {cifra(t.registrados, k.registrados, C.secundario, 'equipo-registrados')}
        {cifra(t.directos, k.directos ?? 0, C.secundario, 'equipo-directos')}
      </View>
      <Text style={{ color: GRIS }} testID="equipo-resumen">
        {t.aprobados(k.aprobados)} · {t.activos(k.activos)} · {t.carreras(k.carreras)}
      </Text>
      <GananciasGerente estado={gerente} idioma={idioma} />
      {!personas.length ? (
        <Text style={{ color: GRIS }} testID="equipo-vacio">
          {t.sinGente}
        </Text>
      ) : null}
      {error ? (
        <Text accessibilityRole="alert" style={{ color: C.primario, fontWeight: '700' }}>
          {error}
        </Text>
      ) : null}
      {solicitudes.length ? (
        <View style={{ gap: 8 }} testID="equipo-por-aceptar">
          <Text style={{ fontWeight: '800', fontSize: 16, color: C.secundario }}>
            {t.porAceptar}
          </Text>
          {solicitudes.map((p) => (
            <View key={p.id} style={tarjeta} testID={`equipo-persona-${p.id}`}>
              <Text style={{ fontWeight: '800', fontSize: 16, color: C.secundario }}>
                {p.nombre}
              </Text>
              <Text style={{ color: C.secundario }}>{t.solicitud}</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, minWidth: 0 }}>
                <Boton
                  texto={t.aceptar}
                  exito
                  enFila
                  cargando={ocupado === p.id}
                  alTocar={() => void resolver(p.id, true)}
                  testID={`equipo-aceptar-${p.id}`}
                />
                <Boton
                  texto={t.rechazar}
                  secundario
                  enFila
                  alTocar={() => void resolver(p.id, false)}
                  testID={`equipo-rechazar-${p.id}`}
                />
              </View>
            </View>
          ))}
        </View>
      ) : null}
      {personas.length ? (
        <View style={{ gap: 8 }} testID="equipo-pueden">
          <Text style={{ fontWeight: '800', fontSize: 16, color: C.exito }}>
            {t.pueden(pueden.length)}
          </Text>
          {!pueden.length ? <Text style={{ color: GRIS }}>{t.nadieVerde}</Text> : null}
          {pueden.map((p) => (
            <View key={p.id} style={tarjeta} testID={`equipo-persona-${p.id}`}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                {punto(p)}
                <Text style={{ flex: 1, fontWeight: '800', fontSize: 16, color: C.secundario }}>
                  {p.nombre}
                </Text>
              </View>
              <Text style={{ color: p.conectado || p.trabajando ? C.exito : GRIS, fontSize: 13 }}>
                {estadoDe(p)} · {t.puede} · {t.carrerasDe(p.carreras)}
              </Text>
              {contacto(p, mensajeFaltas(p.nombre, [], idioma))}
            </View>
          ))}
        </View>
      ) : null}
      {personas.length ? (
        <View style={{ gap: 8 }} testID="equipo-le-falta">
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: abierta }}
            onPress={() => setAbierta((a) => !a)}
            testID="equipo-le-falta-abrir"
            style={[tarjeta, { flexDirection: 'row', alignItems: 'center', gap: 8 }]}
          >
            <View style={{ flex: 1, gap: 2 }}>
              <Text
                style={{
                  fontWeight: '800',
                  fontSize: 16,
                  color: pendientes.length ? C.primario : C.secundario,
                }}
              >
                {t.lesFaltaTitulo(pendientes.length)}
              </Text>
              <Text style={{ color: GRIS, fontSize: 13 }}>
                {!pendientes.length ? t.nadiePendiente : abierta ? t.ocultar : t.verLista}
              </Text>
            </View>
            {pendientes.length ? (
              <Icono
                nombre={abierta ? 'chevron-up' : 'chevron-down'}
                tamano={20}
                color={C.secundario}
              />
            ) : null}
          </Pressable>
          {abierta
            ? pendientes.map((p) => {
                const fichas = fichasDe(p.faltan, idioma);
                return (
                  <View key={p.id} style={tarjeta} testID={`equipo-persona-${p.id}`}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      {punto(p)}
                      <Text
                        style={{ flex: 1, fontWeight: '800', fontSize: 16, color: C.secundario }}
                      >
                        {p.nombre}
                      </Text>
                    </View>
                    <Text style={{ color: GRIS, fontSize: 13 }}>
                      {estadoDe(p)} · {t.paso(p.hechos, p.total)} ·{' '}
                      {t.desde(fechaCorta(p.desde, idioma))}
                    </Text>
                    {p.enEspera ? (
                      <Text style={{ color: '#8A5A00', fontWeight: '700' }}>{t.enEspera}</Text>
                    ) : null}
                    <View style={{ gap: 8 }} testID={`equipo-ficha-${p.id}`}>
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
                    {contacto(p, mensajeFaltas(p.nombre, fichas, idioma))}
                  </View>
                );
              })
            : null}
        </View>
      ) : null}
      <View style={[tarjeta, { alignItems: 'center' }]} testID="equipo-invitar">
        <Text style={{ color: GRIS }}>{t.codigo}</Text>
        <CodigoQR texto={equipo.enlace} numero={equipo.codigo} tamano={180} />
        <Boton
          texto={t.compartir}
          alTocar={() => void Share.share({ message: t.mensaje(equipo.enlace, equipo.codigo) })}
        />
      </View>
    </View>
  );
}
