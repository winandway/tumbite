import { useState } from 'react';
import { Linking, Pressable, Share, View } from 'react-native';
import { type Api, ErrorApi, type Idioma, enIdioma } from '@tumbite/compartido';
import { Boton, C, CodigoQR, Text } from '@tumbite/movil';
import { type Falta, mensajeWhatsApp, queLeFalta, soloDigitos } from './equipoLiderTextos';
import { AcuerdoGerente, GananciasGerente, useGerenteZona } from './GerenteZonaDriver';

/**
 * C-EQUIPO-LIDER-REYES (29 nov 2026, Richard: «que vean todo lo de su gente… como reyes») — todos los
 * países. Lo que ve el líder de un equipo en «Mi equipo» (Driver en el celular y en la web, el mismo
 * código):
 * - arriba, los contadores: registrados, listos para trabajar, conectados ahora y les falta algo
 *   (y debajo aprobados, activos de 7 días y carreras);
 * - su gente, cada uno con su luz «Puede trabajar» / «Le falta…» (la MISMA del superadmin), si está
 *   conectado, en qué paso va, qué tiene que hacer él y qué revisa Divoox, y WhatsApp y llamar;
 * - quien se registró con el código de una línea espera que lo acepten: «Aceptar» o «Rechazar» ahí mismo;
 * - el código, el QR y compartir, para sumar más gente.
 * Nada sensible: ni documentos, ni fotos, ni correo, ni saldo. Solo su propio equipo (lo decide el
 * servidor).
 */
const T = {
  es: {
    equipo: 'Tu equipo',
    registrados: 'Registrados',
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
  const [filtro, setFiltro] = useState<Filtro>('todos');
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
  const visibles = personas.filter((p) => enFiltro(p, filtro));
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
      <Text style={{ color: GRIS, fontSize: 13 }}>{etiqueta}</Text>
    </View>
  );
  const filtros: Filtro[] = k.solicitudes
    ? ['todos', 'aceptar', 'falta', 'listos', 'conectados']
    : ['todos', 'falta', 'listos', 'conectados'];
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
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {cifra(t.registrados, k.registrados, C.secundario, 'equipo-registrados')}
        {cifra(t.listos, k.listos, C.exito, 'equipo-listos')}
        {cifra(t.conectados, k.conectados, C.exito, 'equipo-conectados')}
        {cifra(t.lesFalta, k.lesFalta, k.lesFalta ? C.primario : C.secundario, 'equipo-falta')}
      </View>
      <Text style={{ color: GRIS }} testID="equipo-resumen">
        {t.aprobados(k.aprobados)} · {t.activos(k.activos)} · {t.carreras(k.carreras)}
      </Text>
      <GananciasGerente estado={gerente} idioma={idioma} />
      {personas.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {filtros.map((f) => (
            <Pressable
              key={f}
              accessibilityRole="button"
              accessibilityState={{ selected: filtro === f }}
              onPress={() => setFiltro(f)}
              testID={`equipo-filtro-${f}`}
              style={{
                paddingVertical: 6,
                paddingHorizontal: 12,
                borderRadius: 999,
                borderWidth: 1,
                borderColor: filtro === f ? C.secundario : '#D0D2D6',
                backgroundColor: filtro === f ? C.secundario : '#fff',
              }}
            >
              <Text
                style={{ color: filtro === f ? '#fff' : C.secundario, fontWeight: '700' }}
                numberOfLines={1}
              >
                {new Map(Object.entries(t.filtros)).get(f)}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : (
        <Text style={{ color: GRIS }} testID="equipo-vacio">
          {t.sinGente}
        </Text>
      )}
      {personas.length && !visibles.length ? (
        <Text style={{ color: GRIS }}>{t.sinFiltro}</Text>
      ) : null}
      {error ? (
        <Text accessibilityRole="alert" style={{ color: C.primario, fontWeight: '700' }}>
          {error}
        </Text>
      ) : null}
      {visibles.map((p) => {
        const falta = queLeFalta(p.faltan, idioma);
        const digitos = p.telefono ? soloDigitos(p.telefono) : '';
        return (
          <View key={p.id} style={tarjeta} testID={`equipo-persona-${p.id}`}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <View
                style={{
                  width: 10,
                  height: 10,
                  borderRadius: 5,
                  backgroundColor: p.conectado ? C.exito : '#C4C7CC',
                }}
              />
              <Text style={{ flex: 1, fontWeight: '800', fontSize: 16, color: C.secundario }}>
                {p.nombre}
              </Text>
            </View>
            <Text style={{ color: p.conectado ? C.exito : GRIS, fontSize: 13 }}>
              {p.conectado ? t.conectado : t.desconectado} · {t.paso(p.hechos, p.total)} ·{' '}
              {t.carrerasDe(p.carreras)}
            </Text>
            {p.estado === 'solicitud' ? (
              <View style={{ gap: 6 }}>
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
            ) : null}
            <View
              style={{
                borderRadius: 8,
                padding: 8,
                gap: 2,
                backgroundColor: p.puede ? '#E8F4EC' : p.enEspera ? '#FFF6E0' : '#FDECEE',
              }}
              testID={`equipo-luz-${p.id}`}
            >
              <Text
                style={{
                  fontWeight: '800',
                  color: p.puede ? C.exito : p.enEspera ? '#8A5A00' : C.primario,
                }}
              >
                {p.puede ? t.puede : p.enEspera ? t.enEspera : t.leFalta}
              </Text>
              {!p.puede && falta.tieneQue ? (
                <Text style={{ color: C.secundario }}>{falta.tieneQue}</Text>
              ) : null}
              {!p.puede && falta.revisaDivoox ? (
                <Text style={{ color: GRIS }}>{falta.revisaDivoox}</Text>
              ) : null}
            </View>
            <Text style={{ color: GRIS, fontSize: 12 }}>
              {t.desde(fechaCorta(p.desde, idioma))}
            </Text>
            {digitos ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, minWidth: 0 }}>
                <Boton
                  texto={t.whatsapp}
                  exito
                  enFila
                  icono="logo-whatsapp"
                  alTocar={() =>
                    void Linking.openURL(
                      `https://wa.me/${digitos}?text=${encodeURIComponent(
                        mensajeWhatsApp(p.nombre, p.puede ? '' : falta.tieneQue, idioma),
                      )}`,
                    )
                  }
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
            ) : (
              <Text style={{ color: GRIS, fontSize: 12 }}>{t.sinCelular}</Text>
            )}
          </View>
        );
      })}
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
