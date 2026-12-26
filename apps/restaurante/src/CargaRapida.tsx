import { useEffect, useRef, useState } from 'react';
import { Image, Pressable, Switch, View } from 'react-native';
import { SaveFormat, manipulateAsync } from 'expo-image-manipulator';
import { ErrorApi, enIdioma, montoATexto, useBorrador } from '@tumbite/compartido';
import {
  AvisoBorrador,
  C,
  Campo,
  Text,
  alSalirTelefono,
  almacenTelefono,
  e,
  fotoConOrigen,
  subirFotoLivianaApp,
  useSesion,
} from '@tumbite/movil';
import { IMG } from './piezas/recursos';
import { BotonGrande, Tarjeta } from './piezas/ui';
import { ConfigAgua } from './ConfigAgua';
import { LineaFotoIa, usePermisoIaFoto } from './permisoIaFoto';
import { CAMARA, deGaleria } from './fotoComercio';
import {
  type FilaRevision,
  type FormRapido,
  type Leido,
  RAPIDO_VACIO,
  type TipoCarga,
  cuerpoPlatoRapido,
  faltaEnRapido,
  filasDeLeidos,
  filasIncompletas,
  planillaDeRevision,
} from './cargaRapidaLogica';
import {
  FORM_VACIO,
  type ListaCat,
  type RespuestaImportacion,
  cuerpoProducto,
  rutaLista,
  skuNuevo,
} from './catalogoLogica';

const T = {
  es: {
    titulo: 'Carga rápida',
    sub: 'Foto, nombre y precio. Guarda y sigue con el siguiente.',
    tomar: 'Tomar foto',
    galeria: 'Elegir de la galería',
    cambiar: 'Cambiar foto',
    subiendo: 'Subiendo la foto…',
    fotoMal: 'La foto no subió. Toca «Cambiar foto» para intentarlo otra vez, o guarda sin foto.',
    nombre: { menu: 'Nombre del plato', tienda: 'Nombre del producto' },
    ejNombre: {
      menu: 'Ejemplo: Pizza margarita',
      tienda: 'Ejemplo: Harina de maíz 1 kg',
      agua: 'Ejemplo: Botellón de 5 galones',
    },
    aguaPantalla: 'Agua en botellón',
    precio: (m: string) => (m === 'USD' ? 'Precio' : `Precio (${m})`),
    masDesc: '+ Agregar descripción (opcional)',
    desc: 'Descripción (opcional)',
    ejDesc: 'Ejemplo: tomate, queso y albahaca',
    otro: 'Guardar y agregar otro',
    terminar: 'Guardar y terminar',
    listo: 'Listo',
    guardando: 'Guardando…',
    guardado: (n: string, k: number) =>
      `«${n}» ya está publicado. Llevas ${k} ${k === 1 ? 'producto' : 'productos'} en esta tanda.`,
    faltaNombre: 'Escribe el nombre (dos letras o más).',
    faltaPrecio: (ej: string) => `Escribe el precio con números, por ejemplo ${ej}.`,
    cartaTitulo: { menu: '¿Tienes tu carta impresa?', tienda: '¿Tienes una lista de precios?' },
    cartaTexto: {
      menu: 'Sube una foto de tu carta y la llenamos por ti. Tú revisas antes de publicar.',
      tienda: 'Sube una foto de tu lista y la llenamos por ti. Tú revisas antes de publicar.',
    },
    cartaFoto: { menu: 'Tomar foto de la carta', tienda: 'Tomar foto de la lista' },
    cartaGaleria: 'Elegir foto de la galería',
    leyendo: 'Leyendo tu foto. Tarda unos segundos…',
    noLeida:
      'No encontramos productos en esa foto. Prueba con una foto más cerca y con buena luz, o agrégalos uno por uno.',
    revisar: 'Revisa antes de publicar',
    revisarSub: 'Corrige lo que haga falta. Quita la marca de lo que no quieras publicar.',
    incluir: 'Publicar este',
    sinPrecio: (n: number) =>
      n === 1 ? 'A uno le falta el precio.' : `A ${n} les falta el precio.`,
    publicar: (n: number) => (n === 1 ? 'Publicar 1' : `Publicar ${n}`),
    descartar: 'Descartar la lectura',
    publicados: (n: number) => (n === 1 ? 'Listo: se publicó 1.' : `Listo: se publicaron ${n}.`),
    conError: (n: number) => (n ? ` ${n} no se pudieron guardar; revísalos en tu lista.` : ''),
    aguaTitulo: '¿Vendes agua en botellón?',
    aguaTexto: 'Pon el precio de tu botellón y ya puedes recibir pedidos de recarga.',
    aguaBoton: 'Poner precio del botellón',
    volver: 'Volver',
    error:
      'No pudimos guardar ahora. Revisa tu conexión e inténtalo otra vez: lo escrito no se pierde.',
  },
  en: {
    titulo: 'Quick add',
    sub: 'Photo, name and price. Save and move on to the next one.',
    tomar: 'Take photo',
    galeria: 'Choose from gallery',
    cambiar: 'Change photo',
    subiendo: 'Uploading the photo…',
    fotoMal: 'The photo didn’t upload. Tap “Change photo” to try again, or save without a photo.',
    nombre: { menu: 'Item name', tienda: 'Product name' },
    ejNombre: {
      menu: 'Example: Margherita pizza',
      tienda: 'Example: Whole milk, 1 gal',
      agua: 'Example: 5-gallon water jug',
    },
    aguaPantalla: 'Bottled water',
    precio: (m: string) => (m === 'USD' ? 'Price' : `Price (${m})`),
    masDesc: '+ Add a description (optional)',
    desc: 'Description (optional)',
    ejDesc: 'Example: tomato, mozzarella and basil',
    otro: 'Save and add another',
    terminar: 'Save and finish',
    listo: 'Done',
    guardando: 'Saving…',
    guardado: (n: string, k: number) =>
      `“${n}” is live. You’ve added ${k} ${k === 1 ? 'item' : 'items'} in this round.`,
    faltaNombre: 'Type the name (two letters or more).',
    faltaPrecio: (ej: string) => `Type the price in numbers, for example ${ej}.`,
    cartaTitulo: { menu: 'Have a printed menu?', tienda: 'Have a price list?' },
    cartaTexto: {
      menu: 'Upload a photo of your menu and we’ll fill it in for you. You review it before it goes live.',
      tienda:
        'Upload a photo of your price list and we’ll fill it in for you. You review it before it goes live.',
    },
    cartaFoto: { menu: 'Take a photo of the menu', tienda: 'Take a photo of the list' },
    cartaGaleria: 'Choose a photo from the gallery',
    leyendo: 'Reading your photo. It takes a few seconds…',
    noLeida:
      'We couldn’t find items in that photo. Try a closer photo with good light, or add them one by one.',
    revisar: 'Review before publishing',
    revisarSub: 'Fix anything that needs it. Uncheck what you don’t want to publish.',
    incluir: 'Publish this one',
    sinPrecio: (n: number) => (n === 1 ? 'One is missing a price.' : `${n} are missing a price.`),
    publicar: (n: number) => `Publish ${n}`,
    descartar: 'Discard this reading',
    publicados: (n: number) =>
      n === 1 ? 'Done: 1 item published.' : `Done: ${n} items published.`,
    conError: (n: number) => (n ? ` ${n} couldn’t be saved; check them in your list.` : ''),
    aguaTitulo: 'Do you sell bottled water?',
    aguaTexto: 'Set the price of your water jug and you can start getting refill orders.',
    aguaBoton: 'Set the jug price',
    volver: 'Back',
    error:
      'We couldn’t save right now. Check your connection and try again: nothing you typed is lost.',
  },
};

/** C-CAMARA-EN-TODA-SUBIDA: la cámara, sin recorte obligatorio (un paso menos para el dueño). */

/**
 * C-CARTA-FACIL (14 dic 2026) — todos los países. La carga rápida de Divoox Merchant: foto → nombre →
 * precio → (descripción opcional) → guardar → el siguiente. La foto sube mientras se escribe; lo
 * escrito queda en borrador y vuelve si la app se cierra. Arriba, «Sube una foto de tu carta y la
 * llenamos por ti», que se revisa antes de publicar. Mismas rutas que el formulario completo.
 */
export function CargaRapida({
  tipo,
  moneda,
  cerrar,
  recargar,
  sinEncabezado = false,
  sinAgua = false,
}: {
  tipo: TipoCarga;
  moneda: string;
  cerrar: () => void;
  recargar: () => unknown;
  /** C-ASISTENTE-COMERCIO: dentro del asistente, el paso lleva su propio título y su «Siguiente». */
  sinEncabezado?: boolean;
  /** El asistente ya muestra los precios del botellón arriba: aquí no se repite la tarjeta. */
  sinAgua?: boolean;
}) {
  const { api, idioma, usuario } = useSesion();
  const t = enIdioma(T, idioma);
  const b = useBorrador({
    formulario: `app-carga-rapida-${tipo}`,
    cuenta: usuario?.id,
    inicial: RAPIDO_VACIO,
    almacen: almacenTelefono,
    alSalir: alSalirTelefono,
  });
  const v: FormRapido = b.valores;
  const rev = useBorrador({
    formulario: `app-carta-revision-${tipo}`,
    cuenta: usuario?.id,
    inicial: { filas: '' },
    almacen: almacenTelefono,
    alSalir: alSalirTelefono,
  });
  const filas: FilaRevision[] | null = rev.valores.filas
    ? (JSON.parse(rev.valores.filas) as FilaRevision[])
    : null;
  const ponerFilas = (f: FilaRevision[] | null) => rev.cambiar('filas', f ? JSON.stringify(f) : '');

  const [vista, setVista] = useState<string | null>(null);
  const [subiendo, setSubiendo] = useState(false);
  const [fotoMal, setFotoMal] = useState(false);
  const [conDesc, setConDesc] = useState(Boolean(v.descripcion));
  const [error, setError] = useState<{
    campo: 'nombre' | 'precio' | 'general';
    texto: string;
  } | null>(null);
  const [aviso, setAviso] = useState('');
  // C-PERMISO-IA-COMERCIO: la foto de la carta no va a la IA sin el «sí» del comercio.
  const ia = usePermisoIaFoto();
  const [guardando, setGuardando] = useState(false);
  const [leyendo, setLeyendo] = useState(false);
  const [hechos, setHechos] = useState(0);
  const [pais, setPais] = useState(idioma === 'en' ? 'US' : 'XX');
  const [esAgua, setEsAgua] = useState(false);
  const [verAgua, setVerAgua] = useState(false);
  const subida = useRef<Promise<string | null> | null>(null);

  // Tiendas: el país (idioma del nombre) y si es un comercio de agua salen de su lista.
  useEffect(() => {
    if (tipo !== 'tienda') return;
    let vivo = true;
    api
      .pedir<ListaCat>('GET', rutaLista('', 1))
      .then((r) => {
        if (!vivo) return;
        setPais(r.pais);
        setEsAgua(r.tipo === 'agua');
      })
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [api, tipo]);

  const ejemplo = montoATexto(moneda === 'USD' ? 250 : 35000, moneda);
  const mensaje = (x: unknown) => (x instanceof ErrorApi && x.message ? x.message : t.error);

  async function foto(origen: 'camara' | 'archivos') {
    setFotoMal(false);
    setAviso('');
    let elegida: Awaited<ReturnType<typeof deGaleria>>;
    try {
      elegida = await fotoConOrigen(idioma, CAMARA, deGaleria, origen);
    } catch (x) {
      setError({ campo: 'general', texto: mensaje(x) });
      return;
    }
    if (!elegida) return;
    const f = elegida;
    setVista(f.uri);
    setSubiendo(true);
    b.cambiar('imagen', '');
    // La foto sube mientras la persona escribe el nombre y el precio.
    const p = subirFotoLivianaApp(api.subirFoto, f, manipulateAsync, SaveFormat.WEBP)
      .then((url) => {
        b.cambiar('imagen', url);
        return url;
      })
      .catch((x: unknown) => {
        console.warn('carga rápida: la foto no subió', x);
        setFotoMal(true);
        return null;
      })
      .finally(() => setSubiendo(false));
    subida.current = p;
  }

  async function guardar(seguir: boolean) {
    setError(null);
    setAviso('');
    const falta = faltaEnRapido(v, moneda);
    if (falta === 'nombre') return setError({ campo: 'nombre', texto: t.faltaNombre });
    if (falta === 'precio') return setError({ campo: 'precio', texto: t.faltaPrecio(ejemplo) });
    setGuardando(true);
    try {
      const imagen = subida.current ? ((await subida.current) ?? '') : v.imagen;
      const listo = { ...v, imagen };
      if (tipo === 'menu') {
        await api.pedir(
          'POST',
          '/datos/mi-restaurante/platos',
          cuerpoPlatoRapido(listo, moneda, idioma === 'en' ? 'en' : 'es'),
        );
      } else {
        const r = cuerpoProducto(
          {
            ...FORM_VACIO,
            nombre: listo.nombre,
            precio: listo.precio,
            categoria: 'General',
            imagen,
          },
          null,
          { pais, moneda, sku: skuNuevo('') },
        );
        if ('error' in r) return setError({ campo: 'general', texto: t.error });
        await api.pedir('PUT', '/datos/mi-restaurante/productos', {
          ...r.cuerpo,
          descripcion: listo.descripcion.trim(),
        });
      }
      const k = hechos + 1;
      setHechos(k);
      await b.limpiar();
      subida.current = null;
      setVista(null);
      setFotoMal(false);
      setConDesc(false);
      void recargar();
      if (!seguir) return cerrar();
      setAviso(t.guardado(listo.nombre.trim(), k));
    } catch (x) {
      setError({ campo: 'general', texto: mensaje(x) });
    } finally {
      setGuardando(false);
    }
  }

  async function leerCarta(origen: 'camara' | 'archivos') {
    setError(null);
    setAviso('');
    if (!(await ia.asegurar())) return setAviso(ia.aMano);
    try {
      const f = await fotoConOrigen(idioma, CAMARA, deGaleria, origen);
      if (!f) return;
      setLeyendo(true);
      const imagen = await subirFotoLivianaApp(api.subirFoto, f, manipulateAsync, SaveFormat.WEBP);
      const r = await api.pedir<{ productos: Leido[] }>(
        'POST',
        '/datos/mi-restaurante/productos/leer-foto',
        { imagen, modo: tipo === 'menu' ? 'carta' : 'lista' },
      );
      if (!r.productos.length) return setAviso(t.noLeida);
      ponerFilas(filasDeLeidos(r.productos, moneda));
    } catch (x) {
      setError({ campo: 'general', texto: mensaje(x) });
    } finally {
      setLeyendo(false);
    }
  }

  async function publicar() {
    if (!filas) return;
    setError(null);
    const { csv, cuantos } = planillaDeRevision(filas, tipo, moneda);
    if (!cuantos) return;
    setGuardando(true);
    try {
      const r = await api.pedir<RespuestaImportacion>(
        'POST',
        tipo === 'menu'
          ? '/datos/mi-restaurante/platos/importar'
          : '/datos/mi-restaurante/productos/importar',
        { csv, confirmar: true },
      );
      const n = r.nuevos + r.actualizados;
      setHechos((h) => h + n);
      await rev.limpiar();
      void recargar();
      setAviso(t.publicados(n) + t.conError(r.totalErrores));
    } catch (x) {
      setError({ campo: 'general', texto: mensaje(x) });
    } finally {
      setGuardando(false);
    }
  }

  const cambiarFila = (i: number, cambio: Partial<FilaRevision>) => {
    if (filas) ponerFilas(filas.map((f, j) => (j === i ? { ...f, ...cambio } : f)));
  };

  const encabezado = (
    <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 6 }}>
      <Pressable
        onPress={verAgua ? () => setVerAgua(false) : cerrar}
        accessibilityRole="button"
        accessibilityLabel={t.volver}
        hitSlop={8}
        style={{ width: 36 }}
      >
        <Text style={{ fontSize: 28, lineHeight: 30, color: C.secundario }}>‹</Text>
      </Pressable>
      <Text
        accessibilityRole="header"
        style={{ flex: 1, fontSize: 20, fontWeight: '800', color: C.secundario }}
      >
        {filas ? t.revisar : verAgua ? t.aguaPantalla : t.titulo}
      </Text>
      {!filas && !verAgua ? (
        <Pressable onPress={cerrar} accessibilityRole="button" hitSlop={8}>
          <Text style={{ fontWeight: '800', color: C.primario }}>{t.listo}</Text>
        </Pressable>
      ) : null}
    </View>
  );

  if (verAgua)
    return (
      <View>
        {encabezado}
        <ConfigAgua />
      </View>
    );

  if (filas) {
    const listas = planillaDeRevision(filas, tipo, moneda).cuantos;
    const incompletas = filasIncompletas(filas, moneda);
    return (
      <View>
        {encabezado}
        <Text style={{ color: '#666B73', marginBottom: 12 }}>{t.revisarSub}</Text>
        {filas.map((f, i) => (
          <Tarjeta key={i} style={{ padding: 12, opacity: f.incluir ? 1 : 0.55 }}>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <Text style={{ fontWeight: '700', color: C.secundario, flexShrink: 1 }}>
                {f.categoria || t.incluir}
              </Text>
              <Switch
                value={f.incluir}
                onValueChange={(x) => cambiarFila(i, { incluir: x })}
                accessibilityLabel={`${t.incluir}: ${f.nombre}`}
                trackColor={{ true: C.exito, false: '#D6D8DC' }}
              />
            </View>
            <Campo
              etiqueta={tipo === 'menu' ? t.nombre.menu : t.nombre.tienda}
              value={f.nombre}
              onChangeText={(x) => cambiarFila(i, { nombre: x })}
            />
            <Campo
              tipo="monto"
              etiqueta={t.precio(moneda)}
              value={f.precio}
              onChangeText={(x) => cambiarFila(i, { precio: x })}
              placeholder={ejemplo}
            />
            {f.descripcion ? (
              <Campo
                etiqueta={t.desc}
                value={f.descripcion}
                onChangeText={(x) => cambiarFila(i, { descripcion: x })}
                multiline
              />
            ) : null}
          </Tarjeta>
        ))}
        {incompletas ? (
          <Text style={{ color: '#8A5A00', fontWeight: '700', marginVertical: 8 }}>
            {t.sinPrecio(incompletas)}
          </Text>
        ) : null}
        {error ? (
          <Text style={e.error} accessibilityRole="alert">
            {error.texto}
          </Text>
        ) : null}
        <BotonGrande
          texto={guardando ? t.guardando : t.publicar(listas)}
          alTocar={() => void publicar()}
          desactivado={guardando || listas === 0}
          tipo="verde"
          testID="publicar-carta"
        />
        <Pressable
          onPress={() => void rev.limpiar()}
          accessibilityRole="button"
          style={{ alignItems: 'center', paddingVertical: 14 }}
        >
          <Text style={{ fontWeight: '700', color: '#666B73' }}>{t.descartar}</Text>
        </Pressable>
      </View>
    );
  }

  const fotoVista = vista;
  return (
    <View>
      {ia.aviso}
      {sinEncabezado ? null : encabezado}
      <Text style={{ color: '#666B73', marginBottom: 12 }}>{t.sub}</Text>
      <AvisoBorrador visible={b.recuperado} idioma={idioma} empezar={b.empezarDeNuevo} />
      {esAgua && !sinAgua ? (
        <Tarjeta style={{ padding: 14 }}>
          <Text style={{ fontWeight: '800', color: C.secundario, fontSize: 16 }}>
            {t.aguaTitulo}
          </Text>
          <Text style={{ color: '#666B73', marginVertical: 6 }}>{t.aguaTexto}</Text>
          <BotonGrande texto={t.aguaBoton} tipo="borde" alTocar={() => setVerAgua(true)} />
        </Tarjeta>
      ) : null}
      {aviso ? (
        <View
          accessibilityRole="alert"
          style={{ backgroundColor: '#E8F5EC', borderRadius: 12, padding: 12, marginBottom: 12 }}
        >
          <Text style={{ color: '#145C2E', fontWeight: '700' }}>{aviso}</Text>
        </View>
      ) : null}
      {fotoVista || v.imagen ? (
        <View style={{ marginBottom: 12 }}>
          <Image
            source={{ uri: fotoVista ?? v.imagen }}
            style={{ width: '100%', height: 190, borderRadius: 14, backgroundColor: '#EEEFF1' }}
            resizeMode="cover"
            accessibilityIgnoresInvertColors
          />
          <View
            style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 6, gap: 8 }}
          >
            <Text style={{ color: fotoMal ? '#B3261E' : '#666B73', flexShrink: 1 }}>
              {subiendo ? t.subiendo : fotoMal ? t.fotoMal : ''}
            </Text>
            <Pressable onPress={() => void foto('camara')} accessibilityRole="button" hitSlop={8}>
              <Text style={{ fontWeight: '800', color: C.primario }}>{t.cambiar}</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <View style={{ flexDirection: 'row', gap: 10, marginBottom: 12 }}>
          {(['camara', 'archivos'] as const).map((o) => (
            <Pressable
              key={o}
              onPress={() => void foto(o)}
              accessibilityRole="button"
              testID={`rapido-foto-${o}`}
              style={{
                flex: 1,
                height: 120,
                borderRadius: 14,
                borderWidth: 1.5,
                borderStyle: 'dashed',
                borderColor: '#C9C9C9',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                paddingHorizontal: 8,
              }}
            >
              <Image
                source={IMG.iconoCamara}
                style={{
                  width: 30,
                  height: 30,
                  tintColor: o === 'camara' ? C.primario : '#666B73',
                }}
                accessibilityIgnoresInvertColors
              />
              <Text
                style={{ color: C.secundario, fontWeight: '700', textAlign: 'center' }}
                numberOfLines={2}
              >
                {o === 'camara' ? t.tomar : t.galeria}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
      <Campo
        etiqueta={tipo === 'menu' ? t.nombre.menu : t.nombre.tienda}
        value={v.nombre}
        onChangeText={(x) => b.cambiar('nombre', x)}
        placeholder={
          tipo === 'menu' ? t.ejNombre.menu : esAgua ? t.ejNombre.agua : t.ejNombre.tienda
        }
        error={error?.campo === 'nombre' ? error.texto : undefined}
        returnKeyType="next"
        testID="rapido-nombre"
      />
      <Campo
        tipo="monto"
        etiqueta={t.precio(moneda)}
        value={v.precio}
        onChangeText={(x) => b.cambiar('precio', x)}
        placeholder={ejemplo}
        error={error?.campo === 'precio' ? error.texto : undefined}
        testID="rapido-precio"
      />
      {conDesc ? (
        <Campo
          etiqueta={t.desc}
          value={v.descripcion}
          onChangeText={(x) => b.cambiar('descripcion', x)}
          placeholder={t.ejDesc}
          multiline
        />
      ) : (
        <Pressable
          onPress={() => setConDesc(true)}
          accessibilityRole="button"
          style={{ paddingVertical: 8, marginBottom: 4 }}
        >
          <Text style={{ fontWeight: '700', color: C.primario }}>{t.masDesc}</Text>
        </Pressable>
      )}
      {error?.campo === 'general' ? (
        <Text style={e.error} accessibilityRole="alert">
          {error.texto}
        </Text>
      ) : null}
      <BotonGrande
        texto={guardando ? t.guardando : t.otro}
        alTocar={() => void guardar(true)}
        desactivado={guardando}
        testID="rapido-otro"
      />
      <Pressable
        onPress={() => void guardar(false)}
        disabled={guardando}
        accessibilityRole="button"
        style={{ alignItems: 'center', paddingVertical: 14 }}
      >
        <Text style={{ fontWeight: '800', color: C.secundario }}>{t.terminar}</Text>
      </Pressable>

      <Tarjeta style={{ padding: 14, marginTop: 8 }}>
        <Text style={{ fontWeight: '800', color: C.secundario, fontSize: 16 }}>
          {tipo === 'menu' ? t.cartaTitulo.menu : t.cartaTitulo.tienda}
        </Text>
        <Text style={{ color: '#666B73', marginVertical: 6 }}>
          {tipo === 'menu' ? t.cartaTexto.menu : t.cartaTexto.tienda}
        </Text>
        {leyendo ? (
          <Text style={{ fontWeight: '700', color: C.secundario, paddingVertical: 10 }}>
            {t.leyendo}
          </Text>
        ) : (
          <View style={{ gap: 8 }}>
            <BotonGrande
              texto={tipo === 'menu' ? t.cartaFoto.menu : t.cartaFoto.tienda}
              tipo="borde"
              alTocar={() => void leerCarta('camara')}
              testID="carta-foto"
            />
            <BotonGrande
              texto={t.cartaGaleria}
              tipo="claro"
              alTocar={() => void leerCarta('archivos')}
              testID="carta-galeria"
            />
            <LineaFotoIa />
          </View>
        )}
      </Tarjeta>
    </View>
  );
}
