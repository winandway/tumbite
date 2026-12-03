import { useEffect, useState } from 'react';
import { Text } from './diseno';
import { View } from 'react-native';
import {
  ErrorApi,
  correoEjemplo,
  type Idioma,
  type LugarCuenta,
  MARCA,
  enIdioma,
  estadoDelPais,
  lugarDeCoordenadas,
  soloLugar,
  useBorrador,
} from '@tumbite/compartido';
import { CATALOGO_LUGARES } from './SelectorLugar';
import { alSalirTelefono, almacenTelefono } from './almacen';
import { AvisoBorrador } from './AvisoBorrador';
import { useSesion } from './sesion';
import { Boton, Campo, e } from './ui';

/**
 * C-DISPONIBLE-MUNDO (10 nov 2026) — todos los países. «Avísame cuando llegue» (para el cliente). El registro nunca se limita por país.
 * C-SIN-LISTA-DE-CIUDADES (19 nov 2026, orden de Richard): aquí NO se enumeran las ciudades ni los
 * países donde Divoox funciona. La app es universal; solo se dice, por la ubicación de cada quien,
 * «aún no llegamos a tu zona» y se ofrece avisarle.
 */
const T = {
  es: {
    tituloCliente: 'Avísame cuando llegue',
    introCliente: 'Dinos tu ciudad. Te escribimos el día que Divoox llegue.',
    correo: 'Correo electrónico',
    avisamosA: 'Te avisamos a {correo}.',
    ciudad: 'Tu ciudad o pueblo',
    ciudadEjemplo: 'Por ejemplo, Caja Seca',
    tuCiudad: 'Tu ciudad, por tu ubicación',
    municipio: (m: string) => `Municipio ${m}`,
    enviar: 'Avísame cuando llegue',
    enviando: 'Enviando…',
    listo: 'Listo. Te avisamos por correo cuando Divoox llegue a {ciudad}.',
  },
  en: {
    tituloCliente: 'Notify me when it arrives',
    introCliente: 'Tell us your city. We’ll write to you the day Divoox arrives.',
    correo: 'Email',
    avisamosA: 'We’ll notify you at {correo}.',
    ciudad: 'Your city or town',
    ciudadEjemplo: 'For example, Novi',
    tuCiudad: 'Your city, from your location',
    municipio: (m: string) => m,
    enviar: 'Notify me when it arrives',
    enviando: 'Sending…',
    listo: 'Done. We’ll email you when Divoox arrives in {ciudad}.',
  },
};

const suave = { color: '#666B73', fontSize: 14 } as const;

/**
 * El formulario para quien todavía no tiene Divoox en su ciudad. Guarda correo y ciudad (y, del
 * restaurante, su nombre y su celular). Lo escrito no se pierde (regla de los formularios).
 */
export function AvisameCuandoLlegue({
  idioma,
  punto,
  ciudadInicial = '',
}: {
  idioma: Idioma;
  punto?: { lat: number; lng: number } | null;
  ciudadInicial?: string;
}) {
  // C-ESPERA-TIPO-CLARO: en la app solo se anota el cliente; el comercio se anota en la web o desde
  // su panel, donde deja su rubro, su dirección y su teléfono.
  const tipo = 'comensal' as const;
  const t = enIdioma(T, idioma);
  const { api, usuario } = useSesion();
  const b = useBorrador({
    formulario: `avisame-${tipo}`,
    cuenta: usuario?.id,
    inicial: { correo: usuario?.correo ?? '', ciudad: ciudadInicial },
    almacen: almacenTelefono,
    alSalir: alSalirTelefono,
  });
  const v = b.valores;
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<{ mensaje: string; campo?: string } | null>(null);
  const [hecho, setHecho] = useState('');
  const errorDe = (campo: string) => (error?.campo === campo ? error.mensaje : undefined);
  // C-ESPERA-LUGAR-REAL (2 dic 2026): con su ubicación, la ciudad real (ciudad, municipio y estado)
  // sale del catálogo y no se le pide escribirla. El servidor la vuelve a calcular con el mismo punto.
  const [lugar, setLugar] = useState<LugarCuenta | null>(null);
  const lat = punto?.lat;
  const lng = punto?.lng;
  useEffect(() => {
    if (lat == null || lng == null) return;
    let vivo = true;
    void lugarDeCoordenadas(CATALOGO_LUGARES, lat, lng)
      .catch(() => null)
      .then((l) => {
        if (vivo) setLugar(l ? soloLugar(l) : null);
      });
    return () => {
      vivo = false;
    };
  }, [lat, lng]);
  const estadoLugar = lugar ? estadoDelPais(lugar.pais, lugar.estado) : null;
  const ciudadLugar = lugar ? `${lugar.ciudad}${estadoLugar ? `, ${estadoLugar.nombre}` : ''}` : '';

  async function enviar() {
    setEnviando(true);
    setError(null);
    try {
      const r = await api.pedir<{ lugar?: { escrito?: string } | null }>(
        'POST',
        '/datos/lista-espera',
        {
          tipo,
          nombre: usuario?.nombre || v.correo.split('@')[0] || '',
          correo: usuario?.correo ?? v.correo,
          ciudad: lugar ? '' : v.ciudad,
          idioma,
          origen: 'app',
          lat: punto?.lat ?? null,
          lng: punto?.lng ?? null,
        },
      );
      // Solo con la confirmación del servidor se suelta el borrador.
      setHecho(r?.lugar?.escrito || ciudadLugar || v.ciudad);
      await b.limpiar();
    } catch (x) {
      setError(
        x instanceof ErrorApi ? { mensaje: x.message, campo: x.campo } : { mensaje: String(x) },
      );
    } finally {
      setEnviando(false);
    }
  }

  if (hecho)
    return (
      <View
        testID="avisame-listo"
        accessibilityRole="summary"
        style={{
          borderWidth: 1,
          borderColor: MARCA.colores.exito,
          borderRadius: 12,
          padding: 14,
        }}
      >
        <Text style={{ color: MARCA.colores.exito, fontSize: 15, fontWeight: '700' }}>
          {t.listo.replace('{ciudad}', hecho)}
        </Text>
      </View>
    );

  return (
    <View
      testID={`avisame-${tipo}`}
      style={{ borderWidth: 1, borderColor: '#2a2a2a', borderRadius: 12, padding: 14, gap: 4 }}
    >
      <Text style={{ fontSize: 17, fontWeight: '700' }} accessibilityRole="header">
        {t.tituloCliente}
      </Text>
      <Text style={[suave, { marginBottom: 8 }]}>{t.introCliente}</Text>
      <AvisoBorrador visible={b.recuperado} idioma={idioma} empezar={b.empezarDeNuevo} />
      {/* Con la cuenta abierta se avisa al correo de la cuenta (el servidor solo acepta ese sin
          el escudo web). Sin cuenta, la persona escribe el suyo. */}
      {usuario?.correo ? (
        <Text style={[suave, { marginBottom: 8 }]} testID="avisame-correo">
          {t.avisamosA.replace('{correo}', usuario.correo)}
        </Text>
      ) : (
        <Campo
          tipo="correo"
          etiqueta={t.correo}
          value={v.correo}
          onChangeText={(x) => b.cambiar('correo', x)}
          autoComplete="email"
          placeholder={correoEjemplo(idioma)}
          error={errorDe('correo')}
        />
      )}
      {lugar ? (
        <View testID="avisame-ciudad-real" style={{ marginBottom: 8 }}>
          <Text style={suave}>{t.tuCiudad}</Text>
          <Text style={{ fontSize: 16, fontWeight: '700' }}>{ciudadLugar}</Text>
          {lugar.municipio ? <Text style={suave}>{t.municipio(lugar.municipio)}</Text> : null}
        </View>
      ) : (
        <Campo
          etiqueta={t.ciudad}
          value={v.ciudad}
          onChangeText={(x) => b.cambiar('ciudad', x)}
          placeholder={t.ciudadEjemplo}
          error={errorDe('ciudad')}
        />
      )}
      {error && !error.campo ? <Text style={e.error}>{error.mensaje}</Text> : null}
      <Boton
        texto={enviando ? t.enviando : t.enviar}
        alTocar={() => void enviar()}
        cargando={enviando}
      />
    </View>
  );
}
