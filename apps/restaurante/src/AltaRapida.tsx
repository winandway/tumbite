import { useEffect, useState } from 'react';
import { View } from 'react-native';
import {
  ErrorApi,
  TEXTOS_TIPO_COMERCIO_CERRADO,
  TIPOS_COMERCIO,
  enIdioma,
  nombreTipoComercio,
  useBorrador,
} from '@tumbite/compartido';
import {
  AvisoBorrador,
  C,
  Campo,
  CampoDireccion,
  Text,
  alSalirTelefono,
  almacenTelefono,
  e,
  useSesion,
} from '@tumbite/movil';
import { BotonGrande, Pildora } from './piezas/ui';
import { datosAltaRapida, faltaEnAlta, tiposDelAlta } from './altaRapidaLogica';

const TIPOS_COMERCIO_TOTAL = TIPOS_COMERCIO.length;

const T = {
  es: {
    titulo: 'Tu negocio en un minuto',
    sub: 'Solo tres datos. El horario, la foto de portada y lo demás los completas después, cuando quieras.',
    tipo: '¿Qué vendes?',
    nombre: 'Nombre del negocio',
    ejNombre: 'Ejemplo: Pizzería La Esquina',
    direccion: 'Dirección del negocio',
    telefono: 'Teléfono del negocio (opcional)',
    seguir: 'Guardar y subir mi carta',
    seguirTienda: 'Guardar y subir mis productos',
    guardando: 'Guardando…',
    faltaTipo: 'Toca lo que vendes.',
    faltaNombre: 'Escribe el nombre del negocio.',
    faltaDireccion: 'Escribe la dirección y elige una de la lista.',
    faltaPunto: 'Toca tu dirección en la lista que aparece debajo, para ubicarte en el mapa.',
    error:
      'No pudimos guardar ahora. Revisa tu conexión e inténtalo otra vez: lo escrito no se pierde.',
  },
  en: {
    titulo: 'Your business in a minute',
    sub: 'Just three details. You can add your hours, cover photo and the rest later, whenever you want.',
    tipo: 'What do you sell?',
    nombre: 'Business name',
    ejNombre: 'Example: Corner Pizza',
    direccion: 'Business address',
    telefono: 'Business phone (optional)',
    seguir: 'Save and upload my menu',
    seguirTienda: 'Save and upload my products',
    guardando: 'Saving…',
    faltaTipo: 'Tap what you sell.',
    faltaNombre: 'Type the business name.',
    faltaDireccion: 'Type the address and pick one from the list.',
    faltaPunto: 'Tap your address in the list below, to place you on the map.',
    error:
      'We couldn’t save right now. Check your connection and try again: nothing you typed is lost.',
  },
};

/**
 * C-ALTA-NATIVA (14 dic 2026, carta fácil) — todos los países. El alta del negocio se hace en la app,
 * con tres datos: qué vende, el nombre y la dirección (con sugerencias reales, C-DIRECCION-SUGERENCIAS).
 * Antes se abría el panel web dentro de la app, con el formulario largo de la computadora. Lo demás
 * (horario, portada, tiempo de preparación) se completa después desde «Más».
 */
export function AltaRapida({
  listo,
  sinTitulo = false,
}: {
  listo: (tienda: boolean) => void;
  /** La pantalla que la contiene ya pone el título. */
  sinTitulo?: boolean;
}) {
  const { api, idioma, usuario } = useSesion();
  const t = enIdioma(T, idioma);
  const b = useBorrador({
    formulario: 'app-alta-rapida',
    cuenta: usuario?.id,
    inicial: { tipo: '', nombre: '', direccion: '', lat: '', lng: '', telefono: '' },
    almacen: almacenTelefono,
    alSalir: alSalirTelefono,
  });
  const v = b.valores;
  const [error, setError] = useState<{ campo: string; texto: string } | null>(null);
  const [guardando, setGuardando] = useState(false);
  // C-MERCHANT-SIN-DORMIDOS: los tipos que se pueden registrar hoy los dice el servidor (el mismo
  // interruptor que las tiendas para el cliente). Mientras llega, o si falla, el restaurante.
  const [abiertos, setAbiertos] = useState<readonly string[] | null>(null);
  useEffect(() => {
    let vivo = true;
    api
      .pedir<{ tipos: string[] }>('GET', '/datos/mi-restaurante/tipos')
      .then((r) => {
        if (vivo) setAbiertos(r.tipos);
      })
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [api]);
  const tipos = tiposDelAlta(abiertos);
  const cerrado = enIdioma(TEXTOS_TIPO_COMERCIO_CERRADO, idioma);

  async function guardar() {
    setError(null);
    const falta = faltaEnAlta(v, tipos);
    if (falta)
      return setError({
        campo: falta,
        texto:
          falta === 'tipo'
            ? t.faltaTipo
            : falta === 'tipoCerrado'
              ? cerrado.error
              : falta === 'nombre'
                ? t.faltaNombre
                : falta === 'punto'
                  ? t.faltaPunto
                  : t.faltaDireccion,
      });
    setGuardando(true);
    try {
      await api.pedir('PUT', '/datos/mi-restaurante', datosAltaRapida(v));
      await b.limpiar();
      listo(v.tipo !== 'restaurante');
    } catch (x) {
      setError({
        campo: 'general',
        texto: x instanceof ErrorApi && x.message ? x.message : t.error,
      });
    } finally {
      setGuardando(false);
    }
  }

  return (
    <View>
      {sinTitulo ? null : (
        <Text
          accessibilityRole="header"
          style={{ fontSize: 22, fontWeight: '800', color: C.secundario }}
        >
          {t.titulo}
        </Text>
      )}
      <Text style={{ color: '#666B73', marginTop: 4, marginBottom: 12 }}>{t.sub}</Text>
      <AvisoBorrador visible={b.recuperado} idioma={idioma} empezar={b.empezarDeNuevo} />
      <Text style={{ fontWeight: '800', color: C.secundario, marginBottom: 8 }}>{t.tipo}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 6 }}>
        {tiposDelAlta(abiertos).map((x) => (
          <Pildora
            key={x}
            texto={nombreTipoComercio(x, idioma)}
            activa={v.tipo === x}
            alTocar={() => b.cambiar('tipo', x)}
          />
        ))}
      </View>
      {tipos.length < TIPOS_COMERCIO_TOTAL ? (
        <Text testID="alta-tipos-nota" style={{ color: '#666B73', fontSize: 13, marginBottom: 6 }}>
          {cerrado.nota}
        </Text>
      ) : null}
      {error?.campo === 'tipo' || error?.campo === 'tipoCerrado' ? (
        <Text style={e.error}>{error.texto}</Text>
      ) : null}
      <View style={{ height: 10 }} />
      <Campo
        etiqueta={t.nombre}
        value={v.nombre}
        onChangeText={(x) => b.cambiar('nombre', x)}
        placeholder={t.ejNombre}
        error={error?.campo === 'nombre' ? error.texto : undefined}
        testID="alta-nombre"
      />
      <CampoDireccion
        etiqueta={t.direccion}
        valor={v.direccion}
        cambiar={(x) => {
          b.cambiar('direccion', x);
          // Lo escrito a mano no tiene punto: el punto vale solo al elegir una sugerencia.
          b.cambiar('lat', '');
          b.cambiar('lng', '');
        }}
        alElegir={(d) => {
          b.cambiar('direccion', d.direccion);
          b.cambiar('lat', String(d.punto.lat));
          b.cambiar('lng', String(d.punto.lng));
        }}
        error={error?.campo === 'direccion' || error?.campo === 'punto' ? error.texto : undefined}
        testID="alta-direccion"
      />
      <Campo
        tipo="celular"
        etiqueta={t.telefono}
        value={v.telefono}
        onChangeText={(x) => b.cambiar('telefono', x)}
      />
      {error?.campo === 'general' ? (
        <Text style={e.error} accessibilityRole="alert">
          {error.texto}
        </Text>
      ) : null}
      <BotonGrande
        texto={
          guardando ? t.guardando : v.tipo && v.tipo !== 'restaurante' ? t.seguirTienda : t.seguir
        }
        alTocar={() => void guardar()}
        desactivado={guardando}
        testID="alta-guardar"
      />
    </View>
  );
}
