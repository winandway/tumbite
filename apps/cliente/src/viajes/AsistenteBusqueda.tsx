import { useState } from 'react';
import { View } from 'react-native';
import { ErrorApi, enIdioma, formatearMonto } from '@tumbite/compartido';
import { BotonReportar, Boton, C, Icono, Text, useSesion } from '@tumbite/movil';
import { PagoTarjeta } from '../PagoTarjeta';
import type { Cobro } from '../pagoTipos';

/**
 * C-ASISTENTE-BUSQUEDA (14 dic 2026, Richard por Gerencia) — todos los países. Mientras el viaje busca
 * conductor, Camila le cuenta al pasajero qué está pasando y le ofrece lo que el servidor permite:
 * pedir el otro servicio (precio y llegada del servidor), subir un poco la tarifa, o cancelar sin costo
 * y que le avisemos cuando haya uno. Ningún cambio se hace sin su toque. Cada mensaje lleva «Reportar
 * esta respuesta» (regla de las tiendas para textos que redacta un modelo).
 */

export type AccionAsistente = {
  accion: 'cambiar_servicio' | 'subir_tarifa' | 'avisame' | 'seguir_esperando';
  texto: string;
  cotizacionId?: string;
  servicio?: string;
  total?: number;
  moneda?: string;
};

export type Asistente = {
  id: string;
  mensaje: string;
  motivo: string;
  acciones: AccionAsistente[];
};

const T = {
  es: {
    firma: 'Camila, del equipo Divoox',
    esperando: 'Seguimos buscando. Te avisamos aquí si algo cambia.',
    avisame: 'Listo. Cancelamos sin costo y te avisamos apenas haya uno cerca.',
    pagar: 'Pagar',
    cargando: 'Cargando el formulario de pago…',
    sinFormulario: 'El pago con tarjeta no está disponible en este momento.',
    reintentar: 'Reintentar',
  },
  en: {
    firma: 'Camila, from the Divoox team',
    esperando: 'We’re still looking. We’ll let you know here if anything changes.',
    avisame: 'Done. We canceled at no cost and will let you know as soon as one is nearby.',
    pagar: 'Pay',
    cargando: 'Loading the payment form…',
    sinFormulario: 'Card payment isn’t available right now.',
    reintentar: 'Try again',
  },
};

/** Una clave de idempotencia nueva por toque (como la de «Cancelar el viaje»). */
function claveNueva() {
  return `a${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

export function AsistenteBusqueda({
  asistente,
  viaje,
  alNuevoViaje,
  alCambiar,
}: {
  asistente: Asistente;
  viaje: {
    id: string;
    servicio?: string;
    metodoPago: string;
    saldoDivoox?: number;
    origen: { lat: number; lng: number };
  };
  /** El pasajero tocó «Pedir moto» o «Subir la tarifa»: su viaje nuevo. */
  alNuevoViaje: (id: string) => void;
  /** Canceló para que le avisemos: la pantalla vuelve a cargar. */
  alCambiar: () => void;
}) {
  const { api, idioma } = useSesion();
  const t = enIdioma(T, idioma);
  // «Seguir esperando» oculta las opciones de ESTE mensaje; uno nuevo las vuelve a mostrar.
  const [cerradoEn, setCerradoEn] = useState('');
  const [trabajando, setTrabajando] = useState('');
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [cobro, setCobro] = useState<(Cobro & { viajeId: string; precio: string }) | null>(null);
  const cerrado = cerradoEn === asistente.id;
  const conBotones = asistente.acciones.length > 0 && !cerrado && !cobro;

  const precioDe = (a: AccionAsistente) =>
    a.total != null && a.moneda ? formatearMonto(a.total, a.moneda, idioma) : '';
  async function cancelarActual() {
    const clave = claveNueva();
    await api.pedir(
      'POST',
      `/datos/viajes/${viaje.id}/cancelar`,
      {},
      {
        cabeceras: { 'idempotency-key': clave },
      },
    );
  }

  async function tocar(a: AccionAsistente) {
    setError('');
    if (a.accion === 'seguir_esperando') {
      setCerradoEn(asistente.id);
      return;
    }
    setTrabajando(a.accion);
    try {
      if (a.accion === 'avisame') {
        await cancelarActual();
        await api.pedir('POST', '/datos/viajes/avisame', {
          servicio: viaje.servicio === 'carro' ? 'carro' : 'moto',
          lat: viaje.origen.lat,
          lng: viaje.origen.lng,
        });
        setAviso(t.avisame);
        alCambiar();
        return;
      }
      if (!a.cotizacionId) return;
      // Primero se cancela el viaje que busca (sin costo mientras busca); después se pide el nuevo
      // con la cotización que preparó el servidor: el precio que vio es el que paga.
      await cancelarActual();
      const r = await api.pedir<{ viaje: { id: string }; pago?: Omit<Cobro, 'pedidoId'> }>(
        'POST',
        '/datos/viajes',
        {
          cotizacionId: a.cotizacionId,
          metodoPago: viaje.metodoPago,
          usarSaldo: (viaje.saldoDivoox ?? 0) > 0,
          desdeAsistente: { anterior: viaje.id, accion: a.accion },
        },
      );
      if (r.pago?.clavePublica) {
        setCobro({ ...r.pago, pedidoId: r.viaje.id, viajeId: r.viaje.id, precio: precioDe(a) });
        return;
      }
      alNuevoViaje(r.viaje.id);
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
      alCambiar();
    } finally {
      setTrabajando('');
    }
  }

  return (
    <View
      testID="asistente-busqueda"
      accessibilityLiveRegion="polite"
      style={{
        marginTop: 16,
        padding: 14,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: '#E3E4E8',
        backgroundColor: '#FFFFFF',
        gap: 10,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Icono nombre="chatbubble-ellipses-outline" tamano={18} color={C.primario} />
        <Text style={{ fontWeight: '700', color: C.secundario, flexShrink: 1 }}>{t.firma}</Text>
      </View>
      <Text
        testID="asistente-busqueda-mensaje"
        style={{ fontSize: 16, lineHeight: 22, color: C.secundario }}
      >
        {aviso || (cerrado ? t.esperando : asistente.mensaje)}
      </Text>
      {conBotones ? (
        <View style={{ gap: 8 }}>
          {asistente.acciones.map((a, i) => (
            <Boton
              key={a.accion}
              testID={`asistente-${a.accion}`}
              texto={a.texto}
              secundario={i > 0}
              cargando={trabajando === a.accion}
              alTocar={() => void tocar(a)}
            />
          ))}
        </View>
      ) : null}
      {cobro?.clavePublica ? (
        <PagoTarjeta
          cobro={cobro}
          clavePublica={cobro.clavePublica}
          idioma={idioma}
          textos={{
            pagar: `${t.pagar} ${cobro.precio}`.trim(),
            cargando: t.cargando,
            sinFormulario: t.sinFormulario,
            reintentar: t.reintentar,
          }}
          alPagar={() => alNuevoViaje(cobro.viajeId)}
        />
      ) : null}
      {error ? (
        <Text accessibilityRole="alert" style={{ color: C.acento, fontWeight: '700' }}>
          {error}
        </Text>
      ) : null}
      <BotonReportar tipo="respuesta_asistente" id={asistente.id} />
    </View>
  );
}
