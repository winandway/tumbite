import { useCallback, useEffect, useState } from 'react';
import { Image, ScrollView, Switch, View } from 'react-native';
import { type Idioma, useBorrador } from '@tumbite/compartido';
import {
  AnchoDriver,
  AvisoBorrador,
  BloqueDriver,
  BotonDriver,
  COLOR,
  Campo,
  EstadoPapelDriver,
  EstadoVacio,
  LETRA,
  Text,
  alSalirTelefono,
  almacenTelefono,
  useFotoPrivada,
  useSesion,
} from '@tumbite/movil';
import { subirFotoDeCamion } from './foto';
import { CAPACIDAD_MAXIMA_KG, type FichaDeCamion, LARGO_NOTA, type RespuestaFicha } from './logica';
import { type Fallo, LineaFallo, falloDe, useTextos } from './piezas';

/**
 * C-CAMIONES-CLASIFICADOS — Venezuela. Su aviso en el directorio: la foto, los kilos, una nota corta y
 * el interruptor que lo muestra o lo oculta (se guarda al tocarlo).
 */
export function MiAviso({ alCambiar }: { alCambiar: () => void }) {
  const { api, idioma } = useSesion();
  const t = useTextos(idioma);
  const [ficha, setFicha] = useState<RespuestaFicha | null>(null);
  const [fallo, setFallo] = useState<Fallo | null>(null);
  const cargar = useCallback(async () => {
    try {
      setFicha(await api.pedir<RespuestaFicha>('GET', '/datos/conductor/camiones/ficha'));
      setFallo(null);
    } catch (x) {
      setFallo(falloDe(x, idioma));
    }
  }, [api, idioma]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- la lectura llega del servidor
    void cargar();
  }, [cargar]);
  return (
    <ScrollView
      testID="camiones-mi-aviso"
      automaticallyAdjustKeyboardInsets
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
    >
      <AnchoDriver estilo={{ padding: 16, gap: 12, paddingBottom: 32 }}>
        <Text style={LETRA.secundario}>{t.avisoTexto}</Text>
        {fallo ? (
          <>
            <LineaFallo fallo={fallo} idioma={idioma} />
            <BotonDriver
              variante="borde"
              texto={t.reintentar}
              alTocar={() => void cargar()}
              testID="camiones-aviso-reintentar"
            />
          </>
        ) : null}
        {!ficha ? (
          fallo ? null : (
            <Text style={LETRA.secundario}>{t.cargando}</Text>
          )
        ) : !ficha.camiones.length ? (
          <EstadoVacio icono="bus-outline" titulo={t.sinCamion} texto={t.sinCamionTexto} />
        ) : (
          ficha.camiones.map((c) => (
            <FichaCamion
              key={c.vehiculoId}
              c={c}
              idioma={idioma}
              recargar={async () => {
                await cargar();
                alCambiar();
              }}
            />
          ))
        )}
      </AnchoDriver>
    </ScrollView>
  );
}

function FichaCamion({
  c,
  idioma,
  recargar,
}: {
  c: FichaDeCamion;
  idioma: Idioma;
  recargar: () => Promise<void>;
}) {
  const { api, usuario } = useSesion();
  const t = useTextos(idioma);
  const guardada = { capacidad: c.capacidadKg ? String(c.capacidadKg) : '', nota: c.nota };
  const b = useBorrador({
    formulario: `camiones-aviso-${c.vehiculoId}`,
    cuenta: usuario?.id,
    inicial: guardada,
    almacen: almacenTelefono,
    alSalir: alSalirTelefono,
  });
  const [visible, setVisible] = useState(c.visible);
  const [ocupado, setOcupado] = useState<'' | 'foto' | 'guardar' | 'visible'>('');
  const [malo, setMalo] = useState(false);
  const [listo, setListo] = useState(false);
  const [fallo, setFallo] = useState<Fallo | null>(null);
  const foto = useFotoPrivada(c.foto || null);
  const kilos = Number(b.valores.capacidad.replace(/\D/g, '') || 0);

  async function hacer(que: 'foto' | 'guardar' | 'visible', orden: () => Promise<unknown>) {
    if (ocupado) return false;
    setOcupado(que);
    setFallo(null);
    setListo(false);
    try {
      await orden();
      await recargar();
      return true;
    } catch (x) {
      setFallo(falloDe(x, idioma));
      return false;
    } finally {
      setOcupado('');
    }
  }
  const poner = (cuerpo: { capacidadKg: number; nota: string; visible: boolean }) =>
    api.pedir('PUT', '/datos/conductor/camiones/ficha', { vehiculoId: c.vehiculoId, ...cuerpo });
  const guardar = async () => {
    if (kilos > CAPACIDAD_MAXIMA_KG) {
      setMalo(true);
      return;
    }
    const nota = b.valores.nota.trim();
    if (await hacer('guardar', () => poner({ capacidadKg: kilos, nota, visible }))) {
      b.cargar({ capacidad: kilos ? String(kilos) : '', nota });
      setListo(true);
    }
  };
  // El interruptor manda lo ya guardado: lo que esté a medio escribir no se publica con él.
  const alternar = async (v: boolean) => {
    if (ocupado) return;
    setVisible(v);
    if (
      !(await hacer('visible', () =>
        poner({ capacidadKg: c.capacidadKg, nota: c.nota, visible: v }),
      ))
    )
      setVisible(!v);
  };
  const ponerFoto = (origen: 'camara' | 'archivos') =>
    void hacer('foto', () =>
      subirFotoDeCamion(
        api,
        idioma,
        origen,
        `/datos/conductor/camiones/ficha/foto?vehiculo=${encodeURIComponent(c.vehiculoId)}`,
      ),
    );

  return (
    <BloqueDriver testID={`camiones-ficha-${c.vehiculoId}`} estilo={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={LETRA.subtitulo}>{c.nombre}</Text>
          <Text style={LETRA.secundario}>
            {[c.vehiculo, c.placa, c.capacidad].filter(Boolean).join(' · ')}
          </Text>
        </View>
        {c.estado === 'aprobado' ? null : <EstadoPapelDriver texto={t.enRevision} tono="ambar" />}
      </View>
      {c.estado === 'aprobado' ? null : <Text style={LETRA.secundario}>{t.enRevisionTexto}</Text>}
      {typeof foto === 'string' ? (
        <Image
          source={{ uri: foto }}
          accessibilityLabel={c.nombre}
          resizeMode="cover"
          style={{ width: '100%', aspectRatio: 16 / 9, borderRadius: 12 }}
          testID="camiones-foto"
        />
      ) : (
        <Text style={LETRA.secundario} testID="camiones-sin-foto">
          {!c.foto ? t.sinFoto : foto === null ? t.cargando : visible ? t.fotoMal : t.mostrarNo}
        </Text>
      )}
      <BotonDriver
        variante="negro"
        icono="camera-outline"
        texto={ocupado === 'foto' ? t.subiendo : t.tomarFoto}
        cargando={ocupado === 'foto'}
        alTocar={() => ponerFoto('camara')}
        testID={`camiones-tomar-foto-${c.vehiculoId}`}
      />
      <BotonDriver
        variante="borde"
        icono="images-outline"
        texto={t.elegirFoto}
        alTocar={() => ponerFoto('archivos')}
        testID={`camiones-elegir-foto-${c.vehiculoId}`}
      />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={LETRA.cuerpoFuerte}>{t.mostrar}</Text>
          <Text style={LETRA.secundario}>{visible ? t.mostrarSi : t.mostrarNo}</Text>
        </View>
        <Switch
          value={visible}
          onValueChange={(v) => void alternar(v)}
          trackColor={{ true: COLOR.exito }}
          accessibilityLabel={t.mostrar}
          testID={`camiones-mostrar-${c.vehiculoId}`}
        />
      </View>
      <AvisoBorrador visible={b.recuperado} idioma={idioma} empezar={() => b.empezarDeNuevo()} />
      <Campo
        etiqueta={t.capacidad}
        value={b.valores.capacidad}
        onChangeText={(x) => {
          setMalo(false);
          setListo(false);
          b.cambiar('capacidad', x.replace(/\D/g, ''));
        }}
        keyboardType="number-pad"
        maxLength={5}
        error={malo ? t.capacidadMala : undefined}
        testID={`camiones-capacidad-${c.vehiculoId}`}
      />
      <Campo
        etiqueta={t.nota}
        value={b.valores.nota}
        onChangeText={(x) => {
          setListo(false);
          b.cambiar('nota', x);
        }}
        placeholder={t.notaEjemplo}
        maxLength={LARGO_NOTA}
        multiline
        testID={`camiones-nota-${c.vehiculoId}`}
      />
      <LineaFallo fallo={fallo} idioma={idioma} />
      <BotonDriver
        variante="rojo"
        texto={t.guardar}
        alTocar={() => void guardar()}
        cargando={ocupado === 'guardar'}
        testID={`camiones-guardar-${c.vehiculoId}`}
      />
      {listo ? (
        <Text
          accessibilityLiveRegion="polite"
          style={[LETRA.secundario, { color: COLOR.exito, fontWeight: '700' }]}
          testID="camiones-guardado"
        >
          {t.guardado}
        </Text>
      ) : null}
    </BloqueDriver>
  );
}
