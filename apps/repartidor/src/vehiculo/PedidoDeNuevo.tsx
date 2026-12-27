import { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { ErrorApi } from '@tumbite/compartido';
import {
  Boton,
  COLOR,
  FUENTE,
  LETRA,
  RADIO,
  Text,
  estadoPapel,
  fotoConOrigen,
  useSesion,
} from '@tumbite/movil';
import { FilaPapel } from '../servicios/FilaPapel';
import { detallePapelVehiculo } from '../servicios/papelesVehiculo';
import { CAMARA, POR_SERVICIO, deArchivos } from '../viajes/AltaPasajeros';
import { type PedidoAbierto, nombreDeLoPedido, tipoDelPedido } from './pedidoDeNuevoLogica';

type Vehiculo = {
  id: string;
  tipo: string;
  carroceria?: string;
  estado: string;
  documentos: { tipo: string; estado: string; motivo: string }[];
};

const T = {
  es: {
    titulo: 'Necesitamos esto otra vez',
    listo: 'Recibido',
    listoDetalle: 'Ya lo tenemos. Nuestro equipo lo revisa y te avisa si hace falta algo más.',
    cargando: 'Cargando lo que te pedimos…',
    otraVez: 'Intentar de nuevo',
    inicio: 'Volver al inicio',
  },
  en: {
    titulo: 'We need this again',
    listo: 'Received',
    listoDetalle:
      'We have it. Our team will review it and let you know if anything else is needed.',
    cargando: 'Loading what we asked for…',
    otraVez: 'Try again',
    inicio: 'Back to home',
  },
};

/**
 * C-PEDIDO-SE-SUBE (26 dic 2026, Richard: «hacer un reset donde le quede faltando un documento y que lo
 * suba») — todos los países y todos los vehículos. Solo lo que el equipo pidió otra vez, con su motivo
 * y «Tomar foto». Sin pasos ni nada más en medio: al subirlo, listo.
 */
export function PedidoDeNuevo({ pedido, alSalir }: { pedido: PedidoAbierto; alSalir: () => void }) {
  const { api, idioma } = useSesion();
  const t = idioma === 'en' ? T.en : T.es;
  const [vehiculo, setVehiculo] = useState<Vehiculo | null>(null);
  const [pais, setPais] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [subiendo, setSubiendo] = useState('');
  const [enviados, setEnviados] = useState<string[]>([]);

  // La salida cambia en cada pintada del inicio: por aquí no vuelve a pedir los datos cada vez.
  const salir = useRef(alSalir);
  useEffect(() => {
    salir.current = alSalir;
  }, [alSalir]);

  const cargar = useCallback(async () => {
    setError('');
    try {
      const [lista, papeles] = await Promise.all([
        api.pedir<{ vehiculos: Vehiculo[] }>('GET', '/datos/conductor/vehiculos'),
        api
          .pedir<{ ciudad: { pais: string } }>('GET', '/datos/conductor/papeles')
          .catch(() => null),
      ]);
      const v = lista.vehiculos.find((x) => x.id === pedido.vehiculoId);
      // Ese vehículo ya no está (lo retiró): no queda nada que mandar aquí.
      if (!v) return salir.current();
      setPais(papeles?.ciudad.pais ?? null);
      setVehiculo(v);
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    }
  }, [api, pedido.vehiculoId]);
  useEffect(() => {
    const primero = setTimeout(() => void cargar(), 0);
    return () => clearTimeout(primero);
  }, [cargar]);

  async function subir(tipo: string, origen: 'camara' | 'archivos') {
    setError('');
    try {
      const foto = await fotoConOrigen(idioma, CAMARA, deArchivos, origen);
      if (!foto) return;
      setSubiendo(tipo);
      const blob = await (await fetch(foto.uri)).blob();
      await api.subirFoto(
        blob,
        `/datos/conductor/vehiculos/${pedido.vehiculoId}/documentos?tipo=${tipo}`,
      );
      setEnviados((x) => [...x, tipo]);
      await cargar();
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    } finally {
      setSubiendo('');
    }
  }

  const tipos = [...new Set(pedido.claves.map(tipoDelPedido))];
  const servicio = vehiculo?.tipo === 'carro' ? POR_SERVICIO.carro : POR_SERVICIO.moto;
  const textos = (idioma === 'en' ? servicio.en : servicio.es).docs;
  const todo = tipos.every((x) => enviados.includes(x));
  return (
    <View testID="pedido-de-nuevo" style={{ gap: 12 }}>
      <Text
        accessibilityRole="header"
        style={{ fontFamily: FUENTE.titulo, fontSize: 22, lineHeight: 28, color: COLOR.texto }}
      >
        {todo ? t.listo : t.titulo}
      </Text>
      {todo ? <Text style={LETRA.cuerpo}>{t.listoDetalle}</Text> : null}
      {error ? (
        <Text accessibilityRole="alert" style={{ color: COLOR.error }}>
          {error}
        </Text>
      ) : null}
      {vehiculo ? (
        <View style={{ borderWidth: 1, borderColor: COLOR.borde, borderRadius: RADIO.l }}>
          {tipos.map((tipo, i) => {
            const d = vehiculo.documentos.find((x) => x.tipo === tipo);
            const dice = detallePapelVehiculo(
              {
                docEstado: d?.estado,
                vehiculoEstado: vehiculo.estado,
                vehiculoTipo: vehiculo.tipo,
              },
              idioma,
            );
            return (
              <FilaPapel
                key={tipo}
                testID={`pedido-${tipo}`}
                foto={{
                  tipo,
                  vehiculo: { tipo: vehiculo.tipo, carroceria: vehiculo.carroceria },
                }}
                primera={i === 0}
                nombre={nombreDeLoPedido(tipo, vehiculo, pais, textos, idioma)}
                estado={estadoPapel(d?.estado ?? 'sin_subir')}
                textoEstado={dice.pildora ?? undefined}
                detalle={dice.texto || undefined}
                motivo={d?.motivo}
                idioma={idioma}
                subiendo={subiendo === tipo}
                alSubir={(origen) => void subir(tipo, origen)}
              />
            );
          })}
        </View>
      ) : error ? (
        <Boton texto={t.otraVez} secundario alTocar={() => void cargar()} />
      ) : (
        <Text style={LETRA.secundario}>{t.cargando}</Text>
      )}
      <Boton
        texto={t.inicio}
        secundario={!todo}
        alTocar={alSalir}
        testID="pedido-de-nuevo-inicio"
      />
    </View>
  );
}
