import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { type AcuerdoDeCamion, ErrorApi, type Idioma } from '@tumbite/compartido';
import {
  Boton,
  COLOR,
  Campo,
  Icono,
  LETRA,
  RADIO,
  Text,
  useFotoPrivada,
  useSesion,
} from '@tumbite/movil';
import { Image } from 'react-native';
import { FranjaPasos, ResumenAcuerdo } from './piezas';
import { nombreDePaso, textosCamiones } from './textos';

export type ContratoVivo = AcuerdoDeCamion & {
  conductorId: string;
  pagoMovil: { banco: string; titular: string; identificador: string } | null;
  calificado: boolean;
};

const MARCO = {
  backgroundColor: COLOR.blanco,
  borderWidth: 1,
  borderColor: COLOR.borde,
  borderRadius: RADIO.l,
  padding: 14,
  gap: 12,
} as const;

/**
 * C-CAMIONES-CLASIFICADOS (26 dic 2026, dictado por Richard): la tarjeta viva del flete. Desde que el
 * cliente acepta el precio corre la franja verde de cinco pasos. Al entregar salen los datos para
 * pagarle al conductor (el pago es entre ellos) y, al quedar pagado, la calificación. `compacta` es la
 * del inicio: la franja y a quién, y al tocarla abre el flete.
 */
export function TarjetaViva({
  contrato,
  idioma,
  compacta,
  alCambiar,
}: {
  contrato: ContratoVivo;
  idioma: Idioma;
  compacta?: boolean;
  alCambiar?: () => void;
}) {
  const t = textosCamiones(idioma);
  const { api } = useSesion();
  const [ocupado, setOcupado] = useState('');
  const [error, setError] = useState('');
  const [cancelando, setCancelando] = useState(false);
  const paso = contrato.paso ?? 'contratado';

  if (compacta)
    return (
      <Pressable
        onPress={() => router.push(`/haul/${contrato.cargaId}`)}
        accessibilityRole="button"
        accessibilityLabel={`${t.fleteCon(contrato.conductor)}. ${nombreDePaso(idioma, paso)}`}
        testID={`camiones-viva-${contrato.id}`}
        style={MARCO}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Icono nombre="bus-outline" tamano={18} color={COLOR.texto} />
          <Text style={[LETRA.tarjeta, { flex: 1 }]}>{t.fleteCon(contrato.conductor)}</Text>
          <Icono nombre="chevron-forward" tamano={18} color={COLOR.textoSuave} />
        </View>
        <FranjaPasos paso={paso} dia={contrato.dia} idioma={idioma} />
      </Pressable>
    );

  const hacer = async (clave: string, ruta: string, cuerpo: object = {}) => {
    if (ocupado) return;
    setOcupado(clave);
    setError('');
    try {
      await api.pedir('POST', `/datos/camiones/acuerdos/${contrato.id}/${ruta}`, cuerpo);
      alCambiar?.();
    } catch (e) {
      setError(e instanceof ErrorApi ? e.message : t.sinRed);
    } finally {
      setOcupado('');
    }
  };

  return (
    <View style={MARCO} testID={`camiones-viva-${contrato.id}`}>
      <Text style={LETRA.subtitulo} accessibilityRole="header">
        {t.fleteCon(contrato.conductor)}
      </Text>
      <FranjaPasos paso={paso} dia={contrato.dia} idioma={idioma} />
      <ResumenAcuerdo acuerdo={contrato} idioma={idioma} />
      {contrato.fotoRecogida ? <FotoRecogida ruta={contrato.fotoRecogida} idioma={idioma} /> : null}

      {paso === 'entregado' ? (
        <View
          testID="camiones-pago"
          style={{ backgroundColor: COLOR.superficie, borderRadius: RADIO.m, padding: 12, gap: 6 }}
        >
          <Text style={LETRA.tarjeta}>{t.pagaA(contrato.conductor)}</Text>
          <Text style={LETRA.secundario}>{t.pagaSub}</Text>
          {contrato.pagoMovil ? (
            <View style={{ gap: 2, marginTop: 4 }}>
              <Dato nombre={t.banco} valor={contrato.pagoMovil.banco} />
              <Dato nombre={t.titular} valor={contrato.pagoMovil.titular} />
              <Dato nombre={t.pagoMovil} valor={contrato.pagoMovil.identificador} />
            </View>
          ) : (
            <Text style={LETRA.cuerpo}>{t.sinPagoMovil(contrato.conductor)}</Text>
          )}
          {contrato.pagoAvisado ? (
            <Text style={[LETRA.cuerpo, { marginTop: 4 }]} testID="camiones-pago-avisado">
              {t.esperandoConfirme(contrato.conductor)}
            </Text>
          ) : (
            <Boton
              exito
              texto={t.yaPague(contrato.conductor)}
              cargando={ocupado === 'pague'}
              alTocar={() => void hacer('pague', 'pague')}
              testID="camiones-ya-pague"
            />
          )}
        </View>
      ) : null}

      {(paso === 'entregado' || paso === 'pagado') && !contrato.calificado ? (
        <Calificar
          nombre={contrato.conductor}
          idioma={idioma}
          enviando={ocupado === 'calificar'}
          enviar={(estrellas, comentario) =>
            void hacer('calificar', 'calificar', { estrellas, comentario })
          }
        />
      ) : null}
      {paso === 'pagado' && contrato.calificado ? (
        <Text style={[LETRA.cuerpo, { color: COLOR.exito }]} testID="camiones-gracias">
          {t.gracias}
        </Text>
      ) : null}

      <Boton
        secundario
        icono="chatbubble-ellipses-outline"
        texto={t.abrirChat(contrato.conductor)}
        alTocar={() =>
          router.push({
            pathname: '/haul/chat',
            params: {
              carga: contrato.cargaId,
              conductor: contrato.conductorId,
              nombre: contrato.conductor,
            },
          })
        }
        testID="camiones-viva-chat"
      />

      {paso === 'contratado' ? (
        cancelando ? (
          <View style={{ gap: 8 }}>
            <Text style={LETRA.cuerpo}>{t.cancelarSeguro(contrato.conductor)}</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Boton
                  secundario
                  texto={t.no}
                  alTocar={() => setCancelando(false)}
                  testID="camiones-cancelar-no"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Boton
                  secundario
                  texto={t.siCancelar}
                  cargando={ocupado === 'cancelar'}
                  alTocar={() => void hacer('cancelar', 'cancelar')}
                  testID="camiones-cancelar-si"
                />
              </View>
            </View>
          </View>
        ) : (
          <Pressable
            onPress={() => setCancelando(true)}
            accessibilityRole="button"
            testID="camiones-cancelar"
            style={{ alignSelf: 'center', paddingVertical: 8, paddingHorizontal: 12 }}
          >
            <Text style={[LETRA.secundario, { textDecorationLine: 'underline' }]}>
              {t.cancelarFlete}
            </Text>
          </Pressable>
        )
      ) : null}
      {error ? (
        <Text style={[LETRA.secundario, { color: COLOR.error }]} accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

function Dato({ nombre, valor }: { nombre: string; valor: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      <Text style={[LETRA.secundario, { width: 96 }]}>{nombre}</Text>
      <Text style={[LETRA.cuerpoFuerte, { flex: 1 }]} selectable>
        {valor}
      </Text>
    </View>
  );
}

/** La foto que tomó el conductor al recoger la carga (privada: solo la ven ellos dos). */
function FotoRecogida({ ruta, idioma }: { ruta: string; idioma: Idioma }) {
  const foto = useFotoPrivada(ruta);
  if (!foto) return null;
  return (
    <Image
      source={{ uri: foto }}
      accessibilityLabel={textosCamiones(idioma).fotoRecogida}
      style={{ width: '100%', height: 180, borderRadius: RADIO.m }}
      resizeMode="cover"
      testID="camiones-foto-recogida"
    />
  );
}

/** Cinco estrellas y un comentario opcional. Se califica una vez. */
function Calificar({
  nombre,
  idioma,
  enviando,
  enviar,
}: {
  nombre: string;
  idioma: Idioma;
  enviando: boolean;
  enviar: (estrellas: number, comentario: string) => void;
}) {
  const t = textosCamiones(idioma);
  const [estrellas, setEstrellas] = useState(0);
  const [comentario, setComentario] = useState('');
  return (
    <View style={{ gap: 8 }} testID="camiones-calificar">
      <Text style={LETRA.tarjeta}>{t.califica(nombre)}</Text>
      <View style={{ flexDirection: 'row', gap: 4 }}>
        {[1, 2, 3, 4, 5].map((n) => (
          <Pressable
            key={n}
            onPress={() => setEstrellas(n)}
            accessibilityRole="button"
            accessibilityLabel={t.estrellas(n)}
            accessibilityState={{ selected: estrellas >= n }}
            testID={`camiones-estrella-${n}`}
            style={{ padding: 6 }}
          >
            <Icono
              nombre={estrellas >= n ? 'star' : 'star-outline'}
              tamano={30}
              color={estrellas >= n ? COLOR.texto : COLOR.iconoApagado}
            />
          </Pressable>
        ))}
      </View>
      {estrellas > 0 ? (
        <>
          <Campo
            etiqueta={t.comentario}
            value={comentario}
            onChangeText={setComentario}
            maxLength={300}
            testID="camiones-calificar-comentario"
          />
          <Boton
            texto={t.calificar(nombre)}
            cargando={enviando}
            alTocar={() => enviar(estrellas, comentario.trim())}
            testID="camiones-calificar-enviar"
          />
        </>
      ) : null}
    </View>
  );
}
