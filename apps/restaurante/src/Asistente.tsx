import { useCallback, useEffect, useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { SaveFormat, manipulateAsync } from 'expo-image-manipulator';
import {
  type Activacion,
  ErrorApi,
  type Restaurante,
  type Turno,
  conMenu,
  datosPais,
  enIdioma,
  formatearMonto,
  puntosActivacion,
  textoActivacion,
} from '@tumbite/compartido';
import {
  C,
  Campo,
  Text,
  e,
  fotoConOrigen,
  subirFotoLivianaApp,
  urlFoto,
  useSesion,
} from '@tumbite/movil';
import { BotonGrande, Pildora, Tarjeta } from './piezas/ui';
import { CargaRapida } from './CargaRapida';
import { ConfigAgua } from './ConfigAgua';
import { CAMARA, deGaleria } from './fotoComercio';
import { type ListaCat, fotoDeProducto, nombreDeProducto, rutaLista } from './catalogoLogica';
import {
  PASOS_ASISTENTE,
  type PasoAsistente,
  pasoDeFalta,
  turnosDeHorarioSimple,
} from './asistenteLogica';
import { CuentaCobroRestaurante } from './PagoComidaRest';

/**
 * C-ASISTENTE-COMERCIO (14 dic 2026, orden de Richard por Gerencia) — todos los países.
 * UN solo asistente, paso a paso y desde el celular, para todo tipo de comercio (restaurante, tienda,
 * agua en botellón): 1) el negocio (el alta, antes de esta pantalla), 2) los productos con foto,
 * nombre y precio, viendo cómo los ve el cliente mientras se llena, 3) la foto de portada, 4) el
 * horario y 5) «Encender mi negocio». El panel web queda para ver ventas, gastos y productos.
 */
const T = {
  es: {
    paso: (n: number, de: number) => `Paso ${n} de ${de}`,
    titulos: {
      productos: {
        menu: 'Sube tu carta',
        tienda: 'Sube tus productos',
        agua: 'El precio de tu botellón',
      },
      portada: 'Tu foto de portada',
      horario: '¿Cuándo abres?',
      encender: 'Enciende tu negocio',
    },
    siguiente: 'Siguiente',
    aguaTexto:
      'Elige si recargas botellones o los vendes, activa cada tamaño con su foto y su precio, y toca Guardar.',
    otrosProductos: '¿Vendes algo más? Agrégalo aquí',
    atras: 'Atrás',
    salir: 'Terminar después',
    asiTeVen: 'Así te ven tus clientes',
    vacioVista: 'Aquí vas a ver tus productos, tal como los ve el cliente.',
    masN: (n: number) => `y ${n} más`,
    portadaTexto:
      'Es lo primero que ve el cliente: el frente de tu local o tu mejor plato. Una foto clara y con buena luz.',
    tomar: 'Tomar foto',
    galeria: 'Elegir de la galería',
    subiendo: 'Subiendo la foto…',
    portadaLista: 'Portada guardada.',
    dias: ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'],
    diasTexto: 'Toca los días que abres.',
    abre: 'Abre',
    cierra: 'Cierra',
    horarioMal: 'Escribe la hora así: 09:00 o 21:30, y elige al menos un día.',
    horarioOtro: 'Si cada día tienes un horario distinto, lo cambias después en «Más» → «Horario».',
    guardarHorario: 'Guardar horario',
    revisa: 'Revisa que esté todo:',
    portadaItem: 'Foto de portada',
    encender: 'Encender mi negocio',
    encendido: '¡Listo! Tu negocio está encendido y ya puede recibir pedidos.',
    enRevision:
      'Tu negocio quedó completo. Nuestro equipo lo revisa y te avisamos apenas abramos en tu ciudad.',
    falta: 'Antes de encender te falta:',
    faltan: {
      foto: 'Foto de portada',
      horario: 'Horario',
      telefono: 'Teléfono del negocio',
      punto: 'Elegir tu dirección de la lista, para ubicarte en el mapa',
      nombre: 'Nombre del negocio',
      documento: 'Verificar tu identidad',
      platos: 'Al menos un producto con su precio',
      direccion: 'Dirección con el punto en el mapa',
      portada: 'Foto de portada',
      cobro: 'La cuenta donde recibes tu dinero',
    } as Record<string, string>,
    noActivo:
      'Tu negocio no está activo en este momento. Escríbenos a soporte y lo revisamos contigo.',
    tocar: 'Toca lo que falta para completarlo.',
    irInicio: 'Ir al inicio',
    telefono: 'Teléfono del negocio',
    guardarTelefono: 'Guardar teléfono',
    error: 'No pudimos guardar. Revisa tu señal e inténtalo otra vez.',
  },
  en: {
    paso: (n: number, de: number) => `Step ${n} of ${de}`,
    titulos: {
      productos: {
        menu: 'Upload your menu',
        tienda: 'Upload your products',
        agua: 'Your jug prices',
      },
      portada: 'Your cover photo',
      horario: 'When are you open?',
      encender: 'Turn on your business',
    },
    siguiente: 'Next',
    aguaTexto:
      'Choose whether you refill jugs or sell them, turn on each size with its photo and price, and tap Save.',
    otrosProductos: 'Sell anything else? Add it here',
    atras: 'Back',
    salir: 'Finish later',
    asiTeVen: 'What your customers see',
    vacioVista: 'Your items show up here, just like customers see them.',
    masN: (n: number) => `and ${n} more`,
    portadaTexto:
      'It is the first thing customers see: your storefront or your best dish. A clear photo with good light.',
    tomar: 'Take photo',
    galeria: 'Choose from gallery',
    subiendo: 'Uploading the photo…',
    portadaLista: 'Cover photo saved.',
    dias: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    diasTexto: 'Tap the days you are open.',
    abre: 'Opens',
    cierra: 'Closes',
    horarioMal: 'Type the time like 09:00 or 21:30, and pick at least one day.',
    horarioOtro: 'If each day has different hours, change them later in «More» → «Hours».',
    guardarHorario: 'Save hours',
    revisa: 'Make sure everything is set:',
    portadaItem: 'Cover photo',
    encender: 'Turn on my business',
    encendido: 'All set! Your business is on and can take orders.',
    enRevision:
      'Your business is complete. Our team reviews it and we let you know as soon as we open in your city.',
    falta: 'Before turning on, you still need:',
    faltan: {
      foto: 'Cover photo',
      horario: 'Hours',
      telefono: 'Business phone',
      punto: 'Pick your address from the list, to place you on the map',
      nombre: 'Business name',
      documento: 'Verify your identity',
      platos: 'At least one item with a price',
      direccion: 'Address with its pin on the map',
      portada: 'Cover photo',
      cobro: 'The account where you get paid',
    } as Record<string, string>,
    noActivo:
      'Your business is not active right now. Write to support and we will review it with you.',
    tocar: 'Tap what is missing to complete it.',
    irInicio: 'Go to home',
    telefono: 'Business phone',
    guardarTelefono: 'Save phone',
    error: 'We could not save. Check your signal and try again.',
  },
};

type RestConActivacion = Restaurante & { activacion?: Activacion };
type Api = ReturnType<typeof useSesion>['api'];

/** El alta guarda todo el negocio de una vez: se manda lo que ya tiene, con los cambios encima. */
function guardarNegocio(api: Api, rest: RestConActivacion, cambios: Record<string, unknown>) {
  return api.pedir('PUT', '/datos/mi-restaurante', {
    nombre: rest.nombre,
    direccion: rest.direccion,
    telefono: rest.telefono ?? '',
    lat: rest.lat ?? null,
    lng: rest.lng ?? null,
    descripcionEs: rest.descripcionEs ?? '',
    descripcionEn: rest.descripcionEn ?? '',
    categoria: rest.categoria ?? '',
    tiempoPrepMin: rest.tiempoPrepMin ?? 20,
    imagen: rest.imagen ?? '',
    ...cambios,
  });
}
/** `pendientes` es la lista de este servidor; `faltan`, la de uno anterior (mismas claves). */
type Resultado = {
  encendido: boolean;
  enRevision: boolean;
  faltan: string[];
  pendientes?: string[];
};

export function Asistente({
  cerrar,
  pasoInicial = 'productos',
}: {
  cerrar: () => void;
  /** C-COMERCIO-LISTA-UNICA: el inicio abre el asistente justo en lo que falta. */
  pasoInicial?: PasoAsistente;
}) {
  const { api, idioma } = useSesion();
  const t = enIdioma(T, idioma);
  const [paso, setPaso] = useState<PasoAsistente>(pasoInicial);
  const [rest, setRest] = useState<RestConActivacion | null>(null);
  const [cuenta, setCuenta] = useState(0);
  const recargar = useCallback(() => {
    api
      .pedir<{ restaurante: RestConActivacion | null }>('GET', '/datos/mi-restaurante')
      .then((r) => {
        setRest(r.restaurante);
        setCuenta((n) => n + 1);
      })
      .catch(() => undefined);
  }, [api]);
  useEffect(recargar, [recargar]);
  const tipo = conMenu(rest?.tipoComercio) ? 'menu' : 'tienda';
  // C-AGUA-RECARGA: la recargadora pone primero el precio de cada botellón (la recarga de ida y
  // vuelta sale de ahí); los demás productos son opcionales.
  const esAgua = rest?.tipoComercio === 'agua';
  const n = PASOS_ASISTENTE.indexOf(paso);
  // El paso 1 (el negocio) ya se hizo en el alta: aquí se cuenta desde el 2.
  const total = PASOS_ASISTENTE.length + 1;
  const ir = (d: number) => {
    const otro = PASOS_ASISTENTE[n + d];
    if (otro) setPaso(otro);
    else cerrar();
  };
  const titulo =
    paso === 'productos'
      ? esAgua
        ? t.titulos.productos.agua
        : tipo === 'menu'
          ? t.titulos.productos.menu
          : t.titulos.productos.tienda
      : paso === 'portada'
        ? t.titulos.portada
        : paso === 'horario'
          ? t.titulos.horario
          : t.titulos.encender;

  return (
    <View testID="asistente-comercio">
      <Text style={{ color: '#666B73', fontWeight: '700' }}>{t.paso(n + 2, total)}</Text>
      <View style={{ flexDirection: 'row', gap: 4, marginVertical: 8 }}>
        {Array.from({ length: total }, (_, i) => (
          <View
            key={i}
            style={{
              flex: 1,
              height: 6,
              borderRadius: 3,
              backgroundColor: i <= n + 1 ? C.exito : '#E3E5E8',
            }}
          />
        ))}
      </View>
      <Text
        accessibilityRole="header"
        style={{ fontSize: 22, fontWeight: '800', color: C.secundario, marginBottom: 6 }}
      >
        {titulo}
      </Text>
      {paso === 'productos' && rest ? (
        <>
          {esAgua ? (
            <>
              <Text style={{ color: '#666B73', marginBottom: 12 }}>{t.aguaTexto}</Text>
              <ConfigAgua alGuardar={recargar} />
              <Text style={{ fontWeight: '800', color: C.secundario, fontSize: 16, marginTop: 18 }}>
                {t.otrosProductos}
              </Text>
            </>
          ) : null}
          <CargaRapida
            sinAgua={esAgua}
            sinEncabezado
            tipo={tipo}
            moneda={rest.moneda ?? 'USD'}
            cerrar={() => ir(1)}
            recargar={recargar}
          />
          <VistaCliente rest={rest} tipo={tipo} cuenta={cuenta} />
        </>
      ) : null}
      {paso === 'portada' && rest ? <PasoPortada rest={rest} listo={recargar} /> : null}
      {paso === 'horario' ? (
        <PasoHorario
          listo={() => {
            recargar();
            ir(1);
          }}
        />
      ) : null}
      {paso === 'encender' && rest ? (
        <PasoEncender rest={rest} cerrar={cerrar} recargar={recargar} irA={setPaso} />
      ) : null}
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 16 }}>
        {n > 0 ? (
          <BotonGrande flex={1} texto={t.atras} tipo="borde" alTocar={() => ir(-1)} />
        ) : null}
        {paso !== 'encender' && paso !== 'horario' ? (
          <BotonGrande
            flex={1}
            testID="asistente-siguiente"
            texto={t.siguiente}
            alTocar={() => ir(1)}
          />
        ) : null}
      </View>
      <Pressable onPress={cerrar} accessibilityRole="button" style={{ padding: 14 }}>
        <Text style={{ color: '#666B73', fontWeight: '700', textAlign: 'center' }}>{t.salir}</Text>
      </Pressable>
    </View>
  );
}

/** Lo que verá el cliente: la portada, el nombre y los productos con su foto y su precio. */
function VistaCliente({
  rest,
  tipo,
  cuenta,
}: {
  rest: RestConActivacion;
  tipo: 'menu' | 'tienda';
  cuenta: number;
}) {
  const { api, idioma } = useSesion();
  const t = enIdioma(T, idioma);
  const [items, setItems] = useState<
    { id: string; nombre: string; precio: number | null; foto: string | null }[]
  >([]);
  const [total, setTotal] = useState(0);
  useEffect(() => {
    let vivo = true;
    const carga =
      tipo === 'menu'
        ? api
            .pedir<{
              platos: {
                id: string;
                nombreEs: string;
                precioCentavos: number;
                imagen: string | null;
                disponible: boolean;
              }[];
            }>('GET', '/datos/mi-restaurante')
            .then((r) => ({
              total: r.platos.filter((p) => p.disponible).length,
              items: r.platos
                .filter((p) => p.disponible)
                .map((p) => ({
                  id: p.id,
                  nombre: p.nombreEs,
                  precio: p.precioCentavos,
                  foto: urlFoto(p.imagen, 'miniatura'),
                })),
            }))
        : api.pedir<ListaCat>('GET', rutaLista('', 1)).then((r) => ({
            // Solo lo que el cliente puede comprar: disponible y con precio.
            total: r.totales.disponibles,
            items: r.productos
              .filter((p) => p.disponible && (p.precio ?? 0) > 0)
              .map((p) => ({
                id: p.id,
                nombre: nombreDeProducto(p, idioma),
                precio: p.precio,
                foto: fotoDeProducto(p.imagen, (x) => urlFoto(x, 'miniatura')),
              })),
          }));
    carga
      .then((r) => {
        if (!vivo) return;
        setItems(r.items.slice(0, 6));
        setTotal(r.total);
      })
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [api, tipo, cuenta, idioma]);
  const portada = urlFoto(rest.imagen ?? null, 'tarjeta');
  return (
    <Tarjeta style={{ padding: 0, overflow: 'hidden', marginTop: 16 }}>
      <View testID="vista-cliente">
        {portada ? (
          <Image
            source={{ uri: portada }}
            style={{ width: '100%', height: 110 }}
            accessibilityIgnoresInvertColors
          />
        ) : (
          <View style={{ height: 70, backgroundColor: '#EEEFF1' }} />
        )}
        <View style={{ padding: 14, gap: 10 }}>
          <Text style={{ color: '#666B73', fontWeight: '700', fontSize: 12 }}>{t.asiTeVen}</Text>
          <Text style={{ fontSize: 18, fontWeight: '800', color: C.secundario }}>
            {rest.nombre}
          </Text>
          {items.length === 0 ? <Text style={{ color: '#666B73' }}>{t.vacioVista}</Text> : null}
          {items.map((p) => (
            <View key={p.id} style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
              <View style={{ flex: 1 }}>
                <Text numberOfLines={2} style={{ fontWeight: '700', color: C.secundario }}>
                  {p.nombre}
                </Text>
                <Text style={{ color: C.secundario }}>
                  {p.precio != null ? formatearMonto(p.precio, rest.moneda ?? 'USD', idioma) : ''}
                </Text>
              </View>
              {p.foto ? (
                <Image
                  source={{ uri: p.foto }}
                  style={{ width: 64, height: 64, borderRadius: 10, backgroundColor: '#EEEFF1' }}
                  accessibilityIgnoresInvertColors
                />
              ) : (
                <View
                  style={{ width: 64, height: 64, borderRadius: 10, backgroundColor: '#EEEFF1' }}
                />
              )}
            </View>
          ))}
          {total > items.length ? (
            <Text style={{ color: '#666B73' }}>{t.masN(total - items.length)}</Text>
          ) : null}
        </View>
      </View>
    </Tarjeta>
  );
}

function PasoPortada({ rest, listo }: { rest: RestConActivacion; listo: () => void }) {
  const { api, idioma } = useSesion();
  const t = enIdioma(T, idioma);
  const [subiendo, setSubiendo] = useState(false);
  const [aviso, setAviso] = useState('');
  const [error, setError] = useState('');
  const portada = urlFoto(rest.imagen ?? null, 'tarjeta');
  async function elegir(origen: 'camara' | 'archivos') {
    setError('');
    setAviso('');
    try {
      const f = await fotoConOrigen(idioma, CAMARA, deGaleria, origen);
      if (!f) return;
      setSubiendo(true);
      const imagen = await subirFotoLivianaApp(api.subirFoto, f, manipulateAsync, SaveFormat.WEBP);
      await guardarNegocio(api, rest, { imagen });
      setAviso(t.portadaLista);
      listo();
    } catch (x) {
      setError(x instanceof ErrorApi && x.message ? x.message : t.error);
    } finally {
      setSubiendo(false);
    }
  }
  return (
    <View>
      <Text style={{ color: '#666B73', marginBottom: 12 }}>{t.portadaTexto}</Text>
      {portada ? (
        <Image
          source={{ uri: portada }}
          style={{
            width: '100%',
            height: 180,
            borderRadius: 14,
            backgroundColor: '#EEEFF1',
            marginBottom: 12,
          }}
          accessibilityIgnoresInvertColors
        />
      ) : null}
      {error ? (
        <Text style={e.error} accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
      {aviso ? (
        <Text style={{ color: C.exito, fontWeight: '700', marginBottom: 8 }}>{aviso}</Text>
      ) : null}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <BotonGrande
          flex={1}
          testID="portada-camara"
          texto={subiendo ? t.subiendo : t.tomar}
          desactivado={subiendo}
          alTocar={() => void elegir('camara')}
        />
        <BotonGrande
          flex={1}
          tipo="borde"
          testID="portada-archivos"
          texto={t.galeria}
          desactivado={subiendo}
          alTocar={() => void elegir('archivos')}
        />
      </View>
    </View>
  );
}

function PasoHorario({ listo }: { listo: () => void }) {
  const { api, idioma } = useSesion();
  const t = enIdioma(T, idioma);
  const [dias, setDias] = useState<number[]>([1, 2, 3, 4, 5, 6]);
  const [abre, setAbre] = useState('09:00');
  const [cierra, setCierra] = useState('21:00');
  const [error, setError] = useState('');
  useEffect(() => {
    // Si ya tiene horario, se parte de él (el primer turno manda la hora).
    api
      .pedir<{ restaurante: { horarios?: Turno[] } | null }>('GET', '/datos/mi-restaurante')
      .then((r) => {
        const h = r.restaurante?.horarios ?? [];
        if (!h.length) return;
        setDias([...new Set(h.map((x) => x.dia))].sort());
        setAbre(h[0]!.abre);
        setCierra(h[0]!.cierra);
      })
      .catch(() => undefined);
  }, [api]);
  async function guardar() {
    setError('');
    const turnos = turnosDeHorarioSimple(dias, abre, cierra);
    if (!turnos) return setError(t.horarioMal);
    try {
      await api.pedir('PUT', '/datos/mi-restaurante/horarios', { turnos });
      listo();
    } catch (x) {
      setError(x instanceof ErrorApi && x.message ? x.message : t.error);
    }
  }
  return (
    <View>
      <Text style={{ color: '#666B73', marginBottom: 8 }}>{t.diasTexto}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
        {t.dias.map((d, i) => {
          const activo = dias.includes(i);
          return (
            <Pildora
              key={d}
              texto={d}
              activa={activo}
              alTocar={() => setDias((x) => (activo ? x.filter((y) => y !== i) : [...x, i].sort()))}
            />
          );
        })}
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Campo
            etiqueta={t.abre}
            value={abre}
            onChangeText={setAbre}
            placeholder="09:00"
            maxLength={5}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Campo
            etiqueta={t.cierra}
            value={cierra}
            onChangeText={setCierra}
            placeholder="21:00"
            maxLength={5}
          />
        </View>
      </View>
      <Text style={{ color: '#666B73', marginVertical: 8 }}>{t.horarioOtro}</Text>
      {error ? (
        <Text style={e.error} accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
      <BotonGrande
        testID="horario-guardar"
        texto={t.guardarHorario}
        alTocar={() => void guardar()}
      />
    </View>
  );
}

/**
 * C-COMERCIO-LISTA-UNICA: una cosa que falta. Si tiene su paso, se toca y lleva allí. El teléfono y
 * la cuenta de cobro se resuelven en esta misma pantalla (su casilla está abajo). La dirección, el
 * nombre y la identidad todavía no tienen casilla en el asistente: solo se nombran.
 */
function FilaFalta({
  clave,
  texto,
  listo,
  irA,
}: {
  clave: string;
  texto: string;
  listo: boolean;
  irA: (p: PasoAsistente) => void;
}) {
  const destino = pasoDeFalta(clave);
  if (listo || destino === 'encender')
    return (
      <Text style={{ color: listo ? C.exito : C.secundario, marginBottom: 4 }}>
        {listo ? '✓' : '○'} {texto}
      </Text>
    );
  return (
    <Pressable
      testID={`falta-${clave}`}
      accessibilityRole="button"
      onPress={() => irA(destino)}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        minHeight: 44,
        paddingHorizontal: 12,
        marginBottom: 6,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#D5D8DC',
      }}
    >
      <Text style={{ color: C.secundario, fontWeight: '700', flex: 1 }}>○ {texto}</Text>
      <Text style={{ color: C.secundario, fontSize: 18 }}>›</Text>
    </Pressable>
  );
}

function PasoEncender({
  rest,
  cerrar,
  recargar,
  irA,
}: {
  rest: RestConActivacion;
  cerrar: () => void;
  recargar: () => void;
  irA: (p: PasoAsistente) => void;
}) {
  const { api, idioma } = useSesion();
  const t = enIdioma(T, idioma);
  const [r, setR] = useState<Resultado | null>(null);
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [telefono, setTelefono] = useState('');
  const nombres = new Map(Object.entries(t.faltan));
  // La lista de activación ya trae la portada y, donde se exige, la cuenta de cobro: una sola lista.
  const puntos = puntosActivacion(rest.activacion);
  const items = puntos
    .filter((i) => i.obligatorio)
    .map((i) => ({
      clave: i.clave as string,
      texto: nombres.get(i.clave) ?? textoActivacion(i.clave, idioma),
      listo: i.listo,
    }));
  const sinCobro = puntos.some((i) => i.clave === 'cobro' && i.obligatorio && !i.listo);
  const quedan = r ? (r.pendientes ?? r.faltan) : [];
  const sinTelefono = puntos.some((i) => i.clave === 'telefono' && !i.listo);
  async function guardarTelefono() {
    setError('');
    try {
      await guardarNegocio(api, rest, { telefono: telefono.trim() });
      recargar();
    } catch (x) {
      setError(x instanceof ErrorApi && x.message ? x.message : t.error);
    }
  }
  async function encender() {
    setError('');
    setEnviando(true);
    try {
      setR(await api.pedir<Resultado>('POST', '/datos/mi-restaurante/encender', {}));
      recargar();
    } catch (x) {
      setError(x instanceof ErrorApi && x.message ? x.message : t.error);
    } finally {
      setEnviando(false);
    }
  }
  return (
    <View>
      <Text style={{ fontWeight: '800', color: C.secundario, marginBottom: 8 }}>{t.revisa}</Text>
      {items.map((i) => (
        <FilaFalta key={i.clave} {...i} irA={irA} />
      ))}
      {sinCobro ? (
        <View style={{ marginTop: 8 }}>
          <CuentaCobroRestaurante alGuardar={recargar} tienda={!conMenu(rest.tipoComercio)} />
        </View>
      ) : null}
      {sinTelefono ? (
        <View style={{ marginTop: 8 }}>
          <Campo
            etiqueta={t.telefono}
            value={telefono}
            onChangeText={setTelefono}
            keyboardType="phone-pad"
            // C-CAPTURAS-POR-IDIOMA: el ejemplo es del país del comercio, nunca uno fijo de Venezuela.
            placeholder={datosPais(rest.pais)?.ejemploCelular ?? t.telefono}
            testID="asistente-telefono"
          />
          <BotonGrande
            tipo="borde"
            texto={t.guardarTelefono}
            desactivado={telefono.replace(/\D/g, '').length < 7}
            alTocar={() => void guardarTelefono()}
          />
        </View>
      ) : null}
      {error ? (
        <Text style={e.error} accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
      {r?.encendido ? (
        <Tarjeta style={{ backgroundColor: '#E8F5EC', marginTop: 12 }}>
          <Text style={{ color: C.exito, fontWeight: '800' }}>{t.encendido}</Text>
        </Tarjeta>
      ) : r?.enRevision && !quedan.length ? (
        <Tarjeta style={{ marginTop: 12 }}>
          <Text style={{ fontWeight: '700', color: C.secundario }}>{t.enRevision}</Text>
        </Tarjeta>
      ) : quedan.length ? (
        <Tarjeta style={{ marginTop: 12 }}>
          <Text style={{ fontWeight: '800', color: C.secundario, marginBottom: 8 }}>{t.falta}</Text>
          {quedan.some((f) => pasoDeFalta(f) !== 'encender') ? (
            <Text style={{ color: '#666B73', fontSize: 13, marginBottom: 8 }}>{t.tocar}</Text>
          ) : null}
          {quedan.map((f) => (
            <FilaFalta key={f} clave={f} texto={nombres.get(f) ?? f} listo={false} irA={irA} />
          ))}
        </Tarjeta>
      ) : r ? (
        // No falta nada de su lado y aun así no encendió (en pausa o no aprobado): nunca un título
        // «te falta» con la lista vacía.
        <Tarjeta style={{ marginTop: 12 }}>
          <Text testID="asistente-no-activo" style={{ fontWeight: '700', color: C.secundario }}>
            {t.noActivo}
          </Text>
        </Tarjeta>
      ) : null}
      <View style={{ marginTop: 16 }}>
        {r?.encendido || (r?.enRevision && !quedan.length) ? (
          <BotonGrande texto={t.irInicio} alTocar={cerrar} />
        ) : (
          <BotonGrande
            testID="asistente-encender"
            tipo="verde"
            texto={t.encender}
            desactivado={enviando}
            alTocar={() => void encender()}
          />
        )}
      </View>
    </View>
  );
}
