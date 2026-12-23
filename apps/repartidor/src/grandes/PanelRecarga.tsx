import { useState } from 'react';
import { Alert, Platform, TextInput, View } from 'react-native';
import { type Api, ErrorApi, type Idioma, textosRecarga } from '@tumbite/compartido';
import { Boton, C, ParadasRecarga, Text } from '@tumbite/movil';

export type RecargaActiva = {
  botellones: number;
  etapa: string;
  llegoCliente: boolean;
};

function confirmar(mensaje: string, si: string, no: string): Promise<boolean> {
  if (Platform.OS === 'web') return Promise.resolve(window.confirm(mensaje));
  return new Promise((r) =>
    Alert.alert(
      '',
      mensaje,
      [
        { text: no, style: 'cancel', onPress: () => r(false) },
        { text: si, style: 'destructive', onPress: () => r(true) },
      ],
      {
        // C-PASO-GUARDADO-ANTES: en Android otro aviso puede cerrar este sin respuesta: es «no».
        onDismiss: () => r(false),
      },
    ),
  );
}

/**
 * C-AGUA-RECARGA (9 dic 2026) — todos los países; Venezuela primero. Lo que el repartidor hace en una
 * recarga de agua antes de la entrega de siempre: parada 1 (recoger los vacíos en la puerta del
 * cliente, con foto o con su código), parada 2 (dejarlos en la recargadora y esperar a que los llene)
 * y, si no se pudieron recargar, devolverlos con foto. La parada 3 es la entrega de siempre.
 */
export function PanelRecarga({
  api,
  idioma,
  pedidoId,
  estadoPedido,
  recarga,
  comercio,
  ubicar,
  tomarFoto,
  comoLlegarCliente,
  comoLlegarComercio,
  alCambio,
  alError,
  subiendo,
}: {
  api: Api;
  idioma: Idioma;
  pedidoId: string;
  estadoPedido: string;
  recarga: RecargaActiva;
  comercio: string;
  /** La posición de ahora (la misma lectura con límite de tiempo de «Llegué»). */
  ubicar: () => Promise<{ lat: number; lng: number } | null>;
  tomarFoto: (ruta: string) => Promise<string | null>;
  comoLlegarCliente: () => void;
  comoLlegarComercio: () => void;
  alCambio: () => void;
  alError: (texto: string) => void;
  subiendo: boolean;
}) {
  const t = textosRecarga(idioma);
  const en = idioma === 'en';
  const [codigo, setCodigo] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState('');
  const ruta = (paso: string) => `/datos/repartidor/pedidos/${pedidoId}/recarga/${paso}`;

  async function conPosicion(paso: string, extra: Record<string, unknown> = {}) {
    setOcupado(true);
    setAviso('');
    try {
      const p = await ubicar();
      if (!p) {
        alError(
          en
            ? 'Your location is taking too long. Try again.'
            : 'Tu ubicación está tardando. Vuelve a intentar.',
        );
        return null;
      }
      const r = await api.pedir<{ llegue?: boolean; metros?: number | null }>('POST', ruta(paso), {
        ...p,
        ...extra,
      });
      alCambio();
      return r;
    } catch (x) {
      alError(x instanceof ErrorApi ? x.message : String(x));
      return null;
    } finally {
      setOcupado(false);
    }
  }

  const { etapa } = recarga;
  return (
    <View testID="panel-recarga" style={{ marginTop: 10, gap: 8 }}>
      <Text style={{ fontWeight: '800', fontSize: 17 }}>
        {t.titulo} · {t.etapa(etapa) || ''}
      </Text>
      <ParadasRecarga
        etapa={etapa}
        estadoPedido={estadoPedido}
        idioma={idioma}
        comercio={comercio}
        botellones={recarga.botellones}
      />
      {aviso ? <Text style={{ color: C.exito, fontWeight: '700' }}>{aviso}</Text> : null}

      {etapa === 'ir_cliente' ? (
        <>
          <Text style={{ fontWeight: '700', marginTop: 6 }}>{t.paso1}</Text>
          <Text style={{ color: '#666B73' }}>{t.paso1Ayuda(recarga.botellones)}</Text>
          <Boton texto={en ? 'Directions' : 'Cómo llegar'} alTocar={comoLlegarCliente} secundario />
          {!recarga.llegoCliente ? (
            <Boton
              testID="recarga-llegue"
              texto={t.llegueCliente}
              cargando={ocupado}
              alTocar={() =>
                void conPosicion('llegue').then((r) => {
                  if (r && r.llegue === false)
                    alError(
                      en
                        ? `You’re ${r.metros ?? '?'} m from the door. Get closer and try again.`
                        : `Estás a ${r.metros ?? '?'} m de la puerta. Acércate y vuelve a intentar.`,
                    );
                })
              }
            />
          ) : null}
          <Boton
            testID="recarga-foto-vacios"
            texto={subiendo ? (en ? 'Uploading…' : 'Subiendo…') : t.fotoDeVacios}
            cargando={subiendo}
            alTocar={() => void tomarFoto(ruta('vacios'))}
            exito
          />
          <Text style={{ fontWeight: '700', marginTop: 6 }}>{t.conCodigo}</Text>
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <TextInput
              testID="recarga-codigo"
              value={codigo}
              onChangeText={(x) => setCodigo(x.replace(/\D/g, '').slice(0, 4))}
              keyboardType="number-pad"
              maxLength={4}
              placeholder="0000"
              accessibilityLabel={t.codigo}
              placeholderTextColor="#8A8A8A"
              style={{
                flex: 1,
                borderWidth: 1,
                borderColor: '#2a2a2a',
                borderRadius: 10,
                paddingHorizontal: 12,
                paddingVertical: 10,
                fontSize: 20,
                letterSpacing: 6,
                color: C.secundario,
                backgroundColor: '#fff',
              }}
            />
          </View>
          <Boton
            texto={t.confirmarCodigo}
            cargando={ocupado}
            alTocar={() => {
              if (codigo.length !== 4) {
                alError(en ? 'The code has four digits.' : 'El código tiene cuatro números.');
                return;
              }
              void conPosicion('vacios-codigo', { codigo }).then((r) => r && setCodigo(''));
            }}
            secundario
          />
          {recarga.llegoCliente ? (
            <Boton
              texto={t.noEntrego}
              cargando={ocupado}
              alTocar={() =>
                void confirmar(
                  t.noEntregoSeguro,
                  en ? 'Yes, close it' : 'Sí, cerrar',
                  en ? 'No' : 'No',
                ).then((si) => si && void conPosicion('no-entrego'))
              }
              secundario
            />
          ) : null}
        </>
      ) : etapa === 'vacios_recogidos' ? (
        <>
          <Text style={{ fontWeight: '700', marginTop: 6 }}>{t.paso2}</Text>
          <Text style={{ color: '#666B73' }}>{t.paso2Ayuda(comercio)}</Text>
          <Boton
            texto={en ? 'Directions' : 'Cómo llegar'}
            alTocar={comoLlegarComercio}
            secundario
          />
          <Boton
            testID="recarga-entregue"
            texto={t.entregueRecargadora}
            cargando={ocupado}
            alTocar={() =>
              void conPosicion('entregue').then((r) => r && setAviso(t.esperandoLlenos))
            }
            exito
          />
        </>
      ) : etapa === 'en_recargadora' ? (
        <Text style={{ color: '#666B73', marginTop: 6 }}>{t.esperandoLlenos}</Text>
      ) : etapa === 'sin_recarga' ? (
        <>
          <Text style={{ fontWeight: '700', marginTop: 6 }}>{t.sinRecarga}</Text>
          <Text style={{ color: '#666B73' }}>{t.sinRecargaAyuda}</Text>
          <Boton texto={en ? 'Directions' : 'Cómo llegar'} alTocar={comoLlegarCliente} secundario />
          <Boton
            testID="recarga-devueltos"
            texto={subiendo ? (en ? 'Uploading…' : 'Subiendo…') : t.devolver}
            cargando={subiendo}
            alTocar={() => void tomarFoto(ruta('devueltos'))}
            exito
          />
        </>
      ) : null}
    </View>
  );
}
