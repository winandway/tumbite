import { useEffect, useState } from 'react';
import { Image, Pressable, Switch, TextInput, View } from 'react-native';
import { SaveFormat, manipulateAsync } from 'expo-image-manipulator';
import { ErrorApi, montoATexto, textoAMonto, textosRecarga } from '@tumbite/compartido';
import {
  C,
  COLOR_TEXTO_DE_FONDO,
  e,
  subirFotoLivianaApp,
  Text,
  urlFoto,
  useSesion,
} from '@tumbite/movil';
import { fotoPreguntando } from './fotoComercio';
import { BotonGrande, Tarjeta } from './piezas/ui';

type Tamano = {
  id: string;
  nombreEs: string;
  nombreEn: string;
  precio: number | null;
  disponible: boolean;
  imagen?: string;
};
type Datos = {
  esAgua: boolean;
  modo: 'recarga' | 'venta';
  modos: ('recarga' | 'venta')[];
  moneda: string;
  maxBotellones: number;
  tamanos: Tamano[];
};

/**
 * C-AGUA-RECARGA (9 dic 2026) — todos los países; los modos y tamaños salen del país del comercio.
 * En Configuración de Merchant, la recargadora o distribuidora de agua elige cómo vende (recarga de
 * ida y vuelta o venta directa) y el precio de cada botellón. Solo se ve si el negocio es de agua.
 */
export function ConfigAgua({ alGuardar }: { alGuardar?: () => void } = {}) {
  const { api, idioma } = useSesion();
  const t = textosRecarga(idioma);
  const [datos, setDatos] = useState<Datos | null>(null);
  const [modo, setModo] = useState<'recarga' | 'venta'>('recarga');
  const [precios, setPrecios] = useState<Record<string, string>>({});
  const [activos, setActivos] = useState<Record<string, boolean>>({});
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [guardando, setGuardando] = useState(false);
  // C-AGUA-FOTO: la foto de cada botellón (la ruta subida) y cuál se está subiendo.
  const [fotos, setFotos] = useState<Record<string, string>>({});
  const [subiendo, setSubiendo] = useState('');

  useEffect(() => {
    api
      .pedir<Datos>('GET', '/datos/mi-restaurante/agua')
      .then((r) => {
        setDatos(r);
        setModo(r.modo);
        setPrecios(
          Object.fromEntries(
            r.tamanos.map((x) => [x.id, x.precio ? montoATexto(x.precio, r.moneda) : '']),
          ),
        );
        setActivos(Object.fromEntries(r.tamanos.map((x) => [x.id, x.disponible])));
        setFotos(Object.fromEntries(r.tamanos.map((x) => [x.id, x.imagen ?? ''])));
      })
      // Un comercio que no es de agua (o sin ficha todavía) no ve esta tarjeta: el fallo se anota.
      .catch((x: unknown) => console.warn('agua: no se pudo leer la configuración', x));
  }, [api]);

  if (!datos?.esAgua) return null;

  async function guardar() {
    if (!datos) return;
    setError('');
    setAviso('');
    setGuardando(true);
    try {
      await api.pedir('PUT', '/datos/mi-restaurante/agua', {
        modo,
        tamanos: datos.tamanos.map((x) => {
          const precio = textoAMonto(precios[x.id] ?? '', datos.moneda);
          return {
            id: x.id,
            precio: Number.isFinite(precio) && precio > 0 ? precio : 0,
            disponible: Boolean(activos[x.id]),
            imagen: fotos[x.id] ?? '',
          };
        }),
      });
      setAviso(t.guardado);
      alGuardar?.();
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    } finally {
      setGuardando(false);
    }
  }

  async function foto(id: string) {
    setError('');
    try {
      const f = await fotoPreguntando(idioma);
      if (!f) return;
      setSubiendo(id);
      const ruta = await subirFotoLivianaApp(api.subirFoto, f, manipulateAsync, SaveFormat.WEBP);
      setFotos((x) => ({ ...x, [id]: ruta }));
      setActivos((a) => ({ ...a, [id]: true }));
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    } finally {
      setSubiendo('');
    }
  }

  return (
    <Tarjeta>
      <View testID="config-agua" style={{ gap: 10 }}>
        <Text style={{ fontWeight: '800', fontSize: 17, color: C.secundario }}>{t.modo}</Text>
        {datos.modos.map((m) => {
          const activo = modo === m;
          return (
            <Pressable
              key={m}
              testID={`agua-modo-${m}`}
              accessibilityRole="radio"
              accessibilityState={{ checked: activo }}
              onPress={() => setModo(m)}
              style={{
                borderWidth: activo ? 2 : 1,
                borderColor: activo ? C.secundario : '#2a2a2a',
                borderRadius: 12,
                padding: 12,
                backgroundColor: '#fff',
              }}
            >
              <Text style={{ fontWeight: '700' }}>
                {m === 'recarga' ? t.modoRecarga : t.modoVenta}
              </Text>
              <Text style={{ color: '#666B73', fontSize: 13, marginTop: 2 }}>
                {m === 'recarga' ? t.modoRecargaAyuda : t.modoVentaAyuda}
              </Text>
            </Pressable>
          );
        })}
        <Text style={{ fontWeight: '800', fontSize: 17, color: C.secundario, marginTop: 6 }}>
          {t.tamanos}
        </Text>
        {datos.tamanos.map((x) => {
          const nombre = idioma === 'en' ? x.nombreEn : x.nombreEs;
          return (
            <View key={x.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Switch
                value={Boolean(activos[x.id])}
                onValueChange={(v) => setActivos((a) => ({ ...a, [x.id]: v }))}
                accessibilityLabel={nombre}
              />
              <Pressable
                testID={`agua-foto-${x.id}`}
                accessibilityRole="button"
                accessibilityLabel={t.fotoDe(nombre)}
                disabled={Boolean(subiendo)}
                onPress={() => void foto(x.id)}
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: 10,
                  borderWidth: 1,
                  borderColor: '#2a2a2a',
                  alignItems: 'center',
                  justifyContent: 'center',
                  overflow: 'hidden',
                  backgroundColor: '#EEEFF1',
                }}
              >
                {fotos[x.id] ? (
                  <Image
                    source={{ uri: urlFoto(fotos[x.id] ?? null, 'miniatura') ?? '' }}
                    style={{ width: 48, height: 48 }}
                    accessibilityIgnoresInvertColors
                  />
                ) : (
                  <Text style={{ fontSize: 12, fontWeight: '700', color: C.secundario }}>
                    {subiendo === x.id ? '…' : `+ ${t.foto}`}
                  </Text>
                )}
              </Pressable>
              <Text style={{ flex: 1 }}>{nombre}</Text>
              <TextInput
                testID={`agua-precio-${x.id}`}
                value={precios[x.id] ?? ''}
                onChangeText={(v) =>
                  setPrecios((p) => ({ ...p, [x.id]: v.replace(/[^\d.,]/g, '') }))
                }
                keyboardType="decimal-pad"
                placeholder={montoATexto(0, datos.moneda)}
                placeholderTextColor={COLOR_TEXTO_DE_FONDO}
                accessibilityLabel={`${nombre} · ${datos.moneda}`}
                style={[e.input, { width: 110, marginBottom: 0 }]}
              />
            </View>
          );
        })}
        {error ? (
          <Text style={e.error} accessibilityRole="alert">
            {error}
          </Text>
        ) : null}
        {aviso ? <Text style={{ color: C.exito, fontWeight: '700' }}>{aviso}</Text> : null}
        <BotonGrande
          testID="agua-guardar"
          texto={t.guardar}
          desactivado={guardando}
          alTocar={() => void guardar()}
        />
      </View>
    </Tarjeta>
  );
}
