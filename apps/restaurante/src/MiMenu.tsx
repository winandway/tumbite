import { useEffect, useMemo, useState } from 'react';
import { Alert, Image, Platform, Pressable, Switch, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { SaveFormat, manipulateAsync } from 'expo-image-manipulator';
import {
  ErrorApi,
  type Plato,
  categoriaPlato,
  formatearMonto,
  montoATexto,
  montoEscrito,
  nombrePlato,
  useBorrador,
  ETIQUETAS_DIETA,
  nombreEtiquetaDieta,
  leerEtiquetasDieta,
  formularioAGrupos,
  gruposAFormulario,
  leerFormularioGrupos,
} from '@tumbite/compartido';
import {
  AvisoBorrador,
  C,
  Campo,
  alSalirTelefono,
  almacenTelefono,
  e,
  urlFoto,
  useSesion,
  subirFotoLivianaApp,
  fotoConCamara,
  Text,
} from '@tumbite/movil';
import { IMG } from './piezas/recursos';
import { EditorOpciones } from './EditorOpciones';
import { CargaRapida } from './CargaRapida';
import { BotonGrande, Insignia, Pildora, Tarjeta } from './piezas/ui';
import { textosRest } from './piezas/textos';

/** C-CAMARA-EN-TODA-SUBIDA: la cámara del teléfono, para la pieza común «Tomar foto». */
const CAMARA = {
  pedirPermiso: () => ImagePicker.requestCameraPermissionsAsync(),
  tomar: () =>
    ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      quality: 0.6,
      allowsEditing: true,
      aspect: [4, 3],
    }),
};

function confirmar(mensaje: string, si: string, no: string): Promise<boolean> {
  if (Platform.OS === 'web') return Promise.resolve(window.confirm(mensaje));
  return new Promise((r) =>
    Alert.alert('', mensaje, [
      { text: no, style: 'cancel', onPress: () => r(false) },
      { text: si, style: 'destructive', onPress: () => r(true) },
    ]),
  );
}

/**
 * Mi menú (diseño aprobado, pantallas 5 y 6). Usa las MISMAS rutas del panel web: leer, crear,
 * editar, disponible / agotado y borrar (dentro de los tres puntos, con confirmación). Los tamaños
 * y extras se siguen editando en el panel; al editar aquí no se tocan.
 */
/** C-MONEDA-RECORRIDO: los precios del menú se escriben y se muestran en la moneda del restaurante. */
export function MiMenu({
  platos,
  recargar,
  moneda = 'USD',
}: {
  platos: Plato[];
  recargar: () => Promise<unknown>;
  moneda?: string;
}) {
  const { api, idioma } = useSesion();
  const t = textosRest(idioma);
  const [categoria, setCategoria] = useState<string | null>(null);
  const [editando, setEditando] = useState<Plato | 'nuevo' | null>(null);
  // C-CARTA-FACIL: la carga rápida (foto, nombre, precio, siguiente) es la puerta principal.
  const [rapida, setRapida] = useState(false);
  const [menuDe, setMenuDe] = useState<string | null>(null);
  const [error, setError] = useState('');
  const categorias = useMemo(
    () => [...new Set(platos.map((p) => p.categoria).filter(Boolean))],
    [platos],
  );
  const visibles = platos.filter((p) => categoria === null || p.categoria === categoria);

  async function hacer(f: () => Promise<unknown>) {
    setError('');
    setMenuDe(null);
    try {
      await f();
      await recargar();
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    }
  }

  if (rapida)
    return (
      <CargaRapida
        tipo="menu"
        moneda={moneda}
        cerrar={() => setRapida(false)}
        recargar={recargar}
      />
    );

  if (editando) {
    return (
      <FormPlato
        key={editando === 'nuevo' ? 'nuevo' : editando.id}
        plato={editando === 'nuevo' ? null : editando}
        cerrar={() => setEditando(null)}
        recargar={recargar}
        moneda={moneda}
      />
    );
  }

  return (
    <View>
      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
        }}
      >
        {/* C-FILA-CABE: si el título y los dos botones no caben, los botones bajan; el título nunca
            se parte en dos renglones. */}
        <Text
          accessibilityRole="header"
          numberOfLines={1}
          style={{ fontSize: 22, fontWeight: '800', color: C.secundario }}
        >
          {t.miMenu}
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, flexShrink: 1 }}>
          <Pressable
            onPress={() => setEditando('nuevo')}
            accessibilityRole="button"
            accessibilityLabel={t.anadirProducto}
            style={{
              borderColor: '#D6D8DC',
              borderWidth: 1,
              borderRadius: 999,
              paddingHorizontal: 14,
              paddingVertical: 8,
            }}
          >
            <Text style={{ color: C.secundario, fontWeight: '800' }}>+ {t.anadir}</Text>
          </Pressable>
          <Pressable
            onPress={() => setRapida(true)}
            accessibilityRole="button"
            testID="abrir-carga-rapida"
            style={{
              backgroundColor: C.primario,
              borderRadius: 999,
              paddingHorizontal: 16,
              paddingVertical: 9,
            }}
          >
            <Text style={{ color: '#fff', fontWeight: '800' }}>{t.cargaRapida}</Text>
          </Pressable>
        </View>
      </View>
      {categorias.length > 1 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: 12 }}>
          <Pildora
            texto={t.filtros.todos}
            activa={categoria === null}
            alTocar={() => setCategoria(null)}
          />
          {categorias.map((c) => (
            <Pildora
              key={c}
              texto={categoriaPlato(
                platos.find((p) => p.categoria === c) ?? { categoria: c, categoriaEn: '' },
                idioma,
              )}
              activa={categoria === c}
              alTocar={() => setCategoria(c)}
            />
          ))}
        </View>
      ) : (
        <View style={{ height: 12 }} />
      )}
      {error ? <Text style={e.error}>{error}</Text> : null}
      {platos.length === 0 ? (
        <Tarjeta style={{ padding: 16 }}>
          <Text style={{ fontWeight: '800', fontSize: 17, color: C.secundario }}>
            {t.primerPlatoTitulo}
          </Text>
          <Text style={{ color: '#666B73', marginVertical: 8 }}>{t.primerPlatoTexto}</Text>
          <BotonGrande texto={t.primerPlatoBoton} alTocar={() => setRapida(true)} />
        </Tarjeta>
      ) : null}
      {visibles.map((p) => {
        const foto = urlFoto(p.imagen, 'miniatura');
        return (
          <Tarjeta
            key={p.id}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10 }}
          >
            <Pressable
              onPress={() => setEditando(p)}
              accessibilityRole="button"
              accessibilityLabel={`${t.editar}: ${nombrePlato(p, idioma)}`}
              style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 }}
            >
              {foto ? (
                <Image
                  source={{ uri: foto }}
                  style={{ width: 64, height: 64, borderRadius: 12, backgroundColor: '#EEEFF1' }}
                  accessibilityIgnoresInvertColors
                />
              ) : (
                <View
                  style={{ width: 64, height: 64, borderRadius: 12, backgroundColor: '#F6F6F6' }}
                />
              )}
              <View style={{ flex: 1 }}>
                <Text style={{ fontWeight: '800', fontSize: 16, color: C.secundario }}>
                  {nombrePlato(p, idioma)}
                </Text>
                <Text style={{ fontWeight: '700', color: C.secundario, marginTop: 2 }}>
                  {formatearMonto(p.precioCentavos, moneda, idioma)}
                </Text>
              </View>
              <Insignia
                estado={p.disponible ? 'activo' : 'agotado'}
                texto={p.disponible ? t.activo : p.agotadoHasta ? t.agotadoHastaManana : t.agotado}
              />
            </Pressable>
            <View>
              <Pressable
                onPress={() => setMenuDe(menuDe === p.id ? null : p.id)}
                accessibilityRole="button"
                accessibilityLabel={`${t.masOpciones}: ${nombrePlato(p, idioma)}`}
                hitSlop={8}
                style={{ padding: 6 }}
              >
                <Text style={{ fontSize: 22, color: C.secundario }}>⋮</Text>
              </Pressable>
            </View>
            {menuDe === p.id ? (
              <View
                style={{
                  position: 'absolute',
                  right: 40,
                  top: 8,
                  backgroundColor: '#fff',
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: '#E6E7EA',
                  paddingVertical: 4,
                  zIndex: 10,
                }}
              >
                {[
                  [t.editar, () => setEditando(p)],
                  // C-AGOTADO-HOY: «por hoy» vuelve solo a medianoche; «sin fecha», hasta reactivarlo.
                  ...(p.disponible
                    ? ([
                        [t.agotadoHoy, 'hoy'],
                        [t.marcarAgotado, 'reactivar'],
                      ] as const)
                    : ([[t.marcarDisponible, 'reactivar']] as const)
                  ).map(([texto, hasta]) => [
                    texto,
                    () =>
                      void hacer(() =>
                        api.pedir('PATCH', `/datos/mi-restaurante/platos/${p.id}/disponible`, {
                          disponible: !p.disponible,
                          hasta,
                        }),
                      ),
                  ]),
                  [
                    t.eliminar,
                    () =>
                      void (async () => {
                        setMenuDe(null);
                        if (
                          await confirmar(
                            t.confirmarEliminar.replace('{plato}', nombrePlato(p, idioma)),
                            t.siEliminar,
                            t.no,
                          )
                        )
                          await hacer(() =>
                            api.pedir('DELETE', `/datos/mi-restaurante/platos/${p.id}`),
                          );
                      })(),
                  ],
                ].map(([texto, accion]) => (
                  <Pressable
                    key={texto as string}
                    onPress={accion as () => void}
                    accessibilityRole="button"
                    style={{ paddingHorizontal: 16, paddingVertical: 10 }}
                  >
                    <Text
                      style={{
                        fontWeight: '700',
                        color: texto === t.eliminar ? '#B3261E' : C.secundario,
                      }}
                    >
                      {texto as string}
                    </Text>
                  </Pressable>
                ))}
              </View>
            ) : null}
          </Tarjeta>
        );
      })}
    </View>
  );
}

const VACIO = {
  nombreEs: '',
  nombreEn: '',
  descripcionEs: '',
  descripcionEn: '',
  categoria: '',
  categoriaEn: '',
  precio: '',
  imagen: '',
  disponible: 'si',
  /** C-FILTROS-DIETA: marcas separadas por coma («vegano,halal»). */
  etiquetas: '',
  /** C-CALORIAS: calorías del plato como texto (vacío = sin calorías). */
  calorias: '',
  /** C-APP-OPCIONES: los grupos de opciones como texto (formulario), para el borrador. */
  grupos: '[]',
};

/** Añadir / Editar producto. Lo escrito se guarda solo y vuelve si la app se cierra. */
function FormPlato({
  plato,
  cerrar,
  recargar,
  moneda,
}: {
  plato: Plato | null;
  cerrar: () => void;
  recargar: () => Promise<unknown>;
  moneda: string;
}) {
  const { api, idioma, usuario } = useSesion();
  const t = textosRest(idioma);
  // En dólares, los textos de siempre; con otra moneda, su código y un ejemplo en su unidad.
  const etiquetaPrecio = moneda === 'USD' ? t.precio : t.precioMoneda.replace('{m}', moneda);
  const precioMal =
    moneda === 'USD'
      ? t.precioMal
      : t.precioMalMoneda.replace('{m}', moneda).replace('{ej}', montoATexto(35000, moneda));
  const b = useBorrador({
    formulario: `app-plato-${plato?.id ?? 'nuevo'}`,
    cuenta: usuario?.id,
    inicial: VACIO,
    almacen: almacenTelefono,
    alSalir: alSalirTelefono,
  });
  const v = b.valores;
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [subiendo, setSubiendo] = useState(false);
  // Abierto de entrada solo si el plato ya usa algo de lo opcional (para que no parezca perdido).
  const [verDetalles, setDetalles] = useState(
    Boolean(
      plato &&
      ((plato.grupos?.length ?? 0) > 0 ||
        (plato.etiquetas?.length ?? 0) > 0 ||
        plato.calorias != null),
    ),
  );
  const { cargarBase } = b;
  useEffect(() => {
    if (!plato) return;
    cargarBase({
      nombreEs: plato.nombreEs,
      nombreEn: plato.nombreEn,
      descripcionEs: plato.descripcionEs,
      descripcionEn: plato.descripcionEn,
      categoria: plato.categoria,
      categoriaEn: plato.categoriaEn,
      precio: montoATexto(plato.precioCentavos, moneda),
      imagen: plato.imagen ?? '',
      disponible: plato.disponible ? 'si' : 'no',
      etiquetas: (plato.etiquetas ?? []).join(','),
      calorias: plato.calorias == null ? '' : String(plato.calorias),
      grupos: JSON.stringify(gruposAFormulario(plato.grupos, moneda)),
    });
  }, [plato, cargarBase, moneda]);

  async function elegirFoto() {
    setError('');
    try {
      // C-CAMARA-EN-TODA-SUBIDA: «Tomar foto» o «Subir desde archivos».
      const foto = await fotoConCamara(idioma, CAMARA, async () => {
        const r = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ['images'],
          // NXT-4z: en el iPhone, la versión «compatible» (JPEG): el servidor no guarda HEIC.
          preferredAssetRepresentationMode:
            ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
          quality: 0.6,
          allowsEditing: true,
          aspect: [4, 3],
        });
        return r.canceled ? null : (r.assets[0] ?? null);
      });
      if (!foto) return;
      setSubiendo(true);
      // C-FOTOS-LIVIANAS (NXT-7): WebP en tres tamaños, convertido aquí en el teléfono.
      const url = await subirFotoLivianaApp(api.subirFoto, foto, manipulateAsync, SaveFormat.WEBP);
      b.cambiar('imagen', url);
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    } finally {
      setSubiendo(false);
    }
  }

  async function guardar() {
    setError('');
    // C-INGLES-SOLO: guardar mientras la foto sube dejaba el plato sin foto, sin decir nada.
    if (subiendo) return setError(t.esperaFoto);
    const precioCentavos = montoEscrito(v.precio, moneda);
    if (precioCentavos === null) return setError(precioMal);
    const caloriasTexto = v.calorias.trim();
    if (caloriasTexto && !/^\d{1,5}$/.test(caloriasTexto)) return setError(t.caloriasMal);
    const cuerpo = {
      nombreEs: v.nombreEs,
      nombreEn: v.nombreEn,
      descripcionEs: v.descripcionEs,
      descripcionEn: v.descripcionEn,
      categoria: v.categoria,
      categoriaEn: v.categoriaEn,
      precioCentavos,
      imagen: v.imagen || null,
      requiereEdad: plato?.requiereEdad ?? false,
      etiquetas: leerEtiquetasDieta(v.etiquetas),
      calorias: caloriasTexto ? Number(caloriasTexto) : null,
    };
    setGuardando(true);
    try {
      const r = plato
        ? await api.pedir<{ plato: Plato }>(
            'PUT',
            `/datos/mi-restaurante/platos/${plato.id}`,
            cuerpo,
          )
        : await api.pedir<{ plato: Plato }>('POST', '/datos/mi-restaurante/platos', cuerpo);
      // C-APP-OPCIONES: las opciones van aparte, todas de una vez (si ya tenía, se reemplazan).
      const grupos = formularioAGrupos(leerFormularioGrupos(v.grupos), moneda);
      if (grupos.length || (plato?.grupos?.length ?? 0) > 0)
        await api.pedir('PUT', `/datos/mi-restaurante/platos/${r.plato.id}/opciones`, { grupos });
      const quiere = v.disponible !== 'no';
      if (r.plato.disponible !== quiere)
        await api.pedir('PATCH', `/datos/mi-restaurante/platos/${r.plato.id}/disponible`, {
          disponible: quiere,
        });
      // Guardado con éxito: el borrador ya no hace falta.
      await b.limpiar();
      await recargar();
      cerrar();
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    } finally {
      setGuardando(false);
    }
  }

  const foto = urlFoto(v.imagen || null);
  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
        <Pressable
          onPress={cerrar}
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
          {plato ? t.editarProducto : t.anadirProducto}
        </Text>
        <Pressable
          onPress={() => void guardar()}
          disabled={guardando}
          accessibilityRole="button"
          accessibilityLabel={t.guardar}
          style={{
            backgroundColor: C.primario,
            borderRadius: 999,
            paddingHorizontal: 16,
            paddingVertical: 9,
          }}
        >
          <Text style={{ color: '#fff', fontWeight: '800' }}>{t.guardar}</Text>
        </Pressable>
      </View>
      <AvisoBorrador visible={b.recuperado} idioma={idioma} empezar={b.empezarDeNuevo} />
      {/* C-INGLES-SOLO: el error se ve arriba, donde está el botón «Guardar» que se tocó. */}
      {error ? (
        <Text style={e.error} accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
      <View style={{ flexDirection: 'row', gap: 12, marginBottom: 14 }}>
        {foto ? (
          <Image
            source={{ uri: foto }}
            style={{ width: 130, height: 100, borderRadius: 14, backgroundColor: '#EEEFF1' }}
            accessibilityIgnoresInvertColors
          />
        ) : null}
        <Pressable
          onPress={() => void elegirFoto()}
          disabled={subiendo}
          accessibilityRole="button"
          accessibilityLabel={foto ? t.cambiarFoto : t.anadirFoto}
          style={{
            flex: 1,
            height: 100,
            borderRadius: 14,
            borderWidth: 1.5,
            borderStyle: 'dashed',
            borderColor: '#C9C9C9',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
          }}
        >
          <Image
            source={IMG.iconoCamara}
            style={{ width: 28, height: 28, tintColor: '#666B73' }}
            accessibilityIgnoresInvertColors
          />
          <Text style={{ color: '#666B73', fontWeight: '700' }}>
            {subiendo ? t.subiendo : foto ? t.cambiarFoto : t.anadirFoto}
          </Text>
        </Pressable>
      </View>
      <Campo
        etiqueta={t.nombreEs}
        value={v.nombreEs}
        onChangeText={(x) => b.cambiar('nombreEs', x)}
        placeholder={t.nombreEs}
      />
      <Campo
        tipo="monto"
        etiqueta={etiquetaPrecio}
        value={v.precio}
        onChangeText={(x) => b.cambiar('precio', x)}
        placeholder={montoATexto(0, moneda)}
      />
      <Campo
        etiqueta={t.descEs}
        value={v.descripcionEs}
        onChangeText={(x) => b.cambiar('descripcionEs', x)}
        placeholder={t.descEs}
        multiline
      />
      <Campo
        etiqueta={t.categoria}
        value={v.categoria}
        onChangeText={(x) => b.cambiar('categoria', x)}
        placeholder={t.categoria}
      />
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginVertical: 8,
          gap: 8,
        }}
      >
        <Text style={{ fontWeight: '800', color: C.secundario, flexShrink: 1 }}>
          {t.disponible}
        </Text>
        <Switch
          value={v.disponible !== 'no'}
          onValueChange={(x) => b.cambiar('disponible', x ? 'si' : 'no')}
          accessibilityLabel={t.disponible}
          trackColor={{ true: C.exito, false: '#D6D8DC' }}
        />
      </View>
      {/* C-INGLES-SOLO: lo opcional va plegado; el inglés lo pone el servidor si queda vacío. */}
      <Pressable
        onPress={() => setDetalles((x) => !x)}
        accessibilityRole="button"
        accessibilityState={{ expanded: verDetalles }}
        testID="plato-mas-detalles"
        style={{ paddingVertical: 12 }}
      >
        <Text style={{ color: C.primario, fontWeight: '800' }}>
          {verDetalles ? t.menosDetalles : `+ ${t.masDetalles}`}
        </Text>
      </Pressable>
      {verDetalles ? (
        <View>
          <Text style={{ color: '#666B73', marginBottom: 8 }}>{t.inglesSolo}</Text>
          <Campo
            etiqueta={t.nombreEn}
            value={v.nombreEn}
            onChangeText={(x) => b.cambiar('nombreEn', x)}
            placeholder={t.nombreEn}
          />
          <Campo
            etiqueta={t.descEn}
            value={v.descripcionEn}
            onChangeText={(x) => b.cambiar('descripcionEn', x)}
            placeholder={t.descEn}
            multiline
          />
          <Campo
            etiqueta={t.categoriaEn}
            value={v.categoriaEn}
            onChangeText={(x) => b.cambiar('categoriaEn', x)}
            placeholder={t.categoriaEn}
          />
          <Campo
            etiqueta={t.calorias}
            value={v.calorias}
            onChangeText={(x) => b.cambiar('calorias', x)}
            keyboardType="number-pad"
            placeholder="520"
          />
          <Text style={{ fontWeight: '800', color: C.secundario, marginTop: 4 }}>
            {t.marcasDieta}
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: 8 }}>
            {ETIQUETAS_DIETA.map((m) => {
              const marcadas = leerEtiquetasDieta(v.etiquetas);
              const activa = marcadas.includes(m);
              return (
                <Pildora
                  key={m}
                  texto={nombreEtiquetaDieta(m, idioma)}
                  activa={activa}
                  alTocar={() =>
                    b.cambiar(
                      'etiquetas',
                      (activa ? marcadas.filter((x) => x !== m) : [...marcadas, m]).join(','),
                    )
                  }
                />
              );
            })}
          </View>
          <EditorOpciones
            valor={v.grupos}
            cambiar={(x) => b.cambiar('grupos', x)}
            moneda={moneda}
            idioma={idioma}
          />
        </View>
      ) : null}
      {error ? (
        <Text style={e.error} accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
      <BotonGrande texto={t.guardar} alTocar={() => void guardar()} desactivado={guardando} />
    </View>
  );
}
