import { useEffect, useState } from 'react';
import { Linking, View } from 'react-native';
import { type Api, type Idioma, enIdioma } from '@tumbite/compartido';
import { Boton, C, Text } from '@tumbite/movil';

/**
 * C-AGENTES-CERCA (30 nov 2026, paquete E de Gerencia) y C-EQUIPO-CIUDAD-DRIVER (15 dic 2026: ahora
 * también los Gerentes de Operaciones de su ciudad y su vehículo) — todos los países con agentes;
 * arranca en Venezuela. «Equipo Divoox de tu ciudad» en la billetera de Driver: los Agentes Divoox de su ciudad, del más
 * cercano al más lejano, con su dirección, su horario y un botón de WhatsApp para escribirles antes de
 * ir. Solo aparece si la ciudad tiene agentes encendidos (C-SOLO-LO-TERMINADO). Solo lee.
 */
export const TEXTOS_AGENTES_CERCA = {
  es: {
    titulo: 'Equipo Divoox de tu ciudad',
    ayuda:
      'Recarga tu saldo o cobra tus ganancias en efectivo con el equipo de tu ciudad. Escríbeles antes de ir.',
    papel: {
      gerente: 'Gerente de Zona',
      operaciones: 'Gerente de Operaciones',
    } as Record<string, string>,
    vehiculo: { moto: 'motos', carro: 'carros', camion: 'camiones' } as Record<string, string>,
    atiende: (v: string) => `Atiende ${v}`,
    whatsapp: 'WhatsApp',
    km: (k: string) => `a ${k} km`,
    mensaje: 'Hola, soy conductor de Divoox. ¿Estás atendiendo ahora?',
  },
  en: {
    titulo: 'Divoox team in your city',
    ayuda:
      'Top up your balance or cash out your earnings with the team in your city. Message them before you go.',
    papel: {
      gerente: 'Zone Manager',
      operaciones: 'Operations Manager',
    } as Record<string, string>,
    vehiculo: { moto: 'motorcycles', carro: 'cars', camion: 'trucks' } as Record<string, string>,
    atiende: (v: string) => `Serves ${v}`,
    whatsapp: 'WhatsApp',
    km: (k: string) => `${k} km away`,
    mensaje: 'Hi, I am a Divoox driver. Are you open now?',
  },
};

export type AgenteCerca = {
  nombre: string;
  /** C-EQUIPO-CIUDAD-DRIVER: Gerente de Zona o Gerente de Operaciones (servidores viejos: sin papel). */
  papel?: 'gerente' | 'operaciones';
  vehiculo?: 'moto' | 'carro' | 'camion' | null;
  direccion: string;
  horario: string;
  whatsapp: string | null;
  distanciaKm: number | null;
};

/** El enlace de WhatsApp con el saludo ya escrito. */
export const enlaceWhatsApp = (base: string, idioma: Idioma) =>
  `${base}?text=${encodeURIComponent(enIdioma(TEXTOS_AGENTES_CERCA, idioma).mensaje)}`;

/** Los Agentes Divoox de su ciudad (vacío si la ciudad no tiene o el servidor no responde). */
export function useAgentesCerca(api: Api): AgenteCerca[] {
  const [agentes, setAgentes] = useState<AgenteCerca[]>([]);
  useEffect(() => {
    let vivo = true;
    api
      .pedir<{ disponible: boolean; agentes: AgenteCerca[] }>(
        'GET',
        '/datos/repartidor/agentes-cerca',
      )
      .then((d) => {
        if (vivo) setAgentes(d.disponible ? d.agentes : []);
      })
      // Un servidor sin esta función o una ciudad sin agentes: la tarjeta no aparece.
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [api]);
  return agentes;
}

/** «Agentes cerca de ti» en la billetera (pide la lista ella misma). */
export function AgentesCerca({ api, idioma }: { api: Api; idioma: Idioma }) {
  const agentes = useAgentesCerca(api);
  return <ListaAgentesCerca agentes={agentes} idioma={idioma} />;
}

/**
 * La tarjeta con los agentes: la usan la billetera y el bloque «Tu zona y soporte» de Cuenta
 * (C-WHATSAPP-EN-CUENTA). Sin agentes no pinta nada.
 */
export function ListaAgentesCerca({
  agentes,
  idioma,
  testID = 'agentes-cerca',
}: {
  agentes: AgenteCerca[];
  idioma: Idioma;
  testID?: string;
}) {
  const t = enIdioma(TEXTOS_AGENTES_CERCA, idioma);
  if (!agentes.length) return null;
  return (
    <View
      style={{
        borderWidth: 1,
        borderColor: '#2a2a2a',
        borderRadius: 12,
        padding: 12,
        gap: 10,
        backgroundColor: '#fff',
      }}
      testID={testID}
    >
      <Text style={{ fontWeight: '800', color: C.secundario }}>{t.titulo}</Text>
      <Text style={{ color: '#666B73', fontSize: 12 }}>{t.ayuda}</Text>
      {agentes.slice(0, 8).map((a, i) => (
        <View
          key={`${a.nombre}-${i}`}
          style={{
            gap: 4,
            borderTopWidth: i ? 1 : 0,
            borderTopColor: '#E5E7EB',
            paddingTop: i ? 10 : 0,
          }}
          testID={`agente-cerca-${i}`}
        >
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
            <Text style={{ color: C.secundario, fontWeight: '700', flexShrink: 1 }}>
              {a.nombre}
            </Text>
            {a.distanciaKm != null ? (
              <Text style={{ color: '#666B73' }}>
                {t.km(a.distanciaKm.toLocaleString(idioma === 'es' ? 'es' : 'en-US'))}
              </Text>
            ) : null}
          </View>
          <Text style={{ color: '#666B73', fontSize: 12 }} testID={`agente-cerca-papel-${i}`}>
            {[
              t.papel[a.papel ?? 'gerente'],
              a.vehiculo ? t.atiende(t.vehiculo[a.vehiculo] ?? a.vehiculo) : '',
            ]
              .filter(Boolean)
              .join(' · ')}
          </Text>
          {a.direccion ? <Text style={{ color: '#666B73' }}>{a.direccion}</Text> : null}
          {a.horario ? <Text style={{ color: '#666B73' }}>{a.horario}</Text> : null}
          {a.whatsapp ? (
            // C-BOTON-EN-FILA: la fila cede su ancho (minWidth: 0) y el botón no parte su palabra.
            <View style={{ flexDirection: 'row', minWidth: 0 }}>
              <Boton
                texto={t.whatsapp}
                exito
                enFila
                icono="logo-whatsapp"
                alTocar={() => {
                  // C-AGENTES-CERCA: una de las salidas permitidas de la app (WhatsApp).
                  const url = enlaceWhatsApp(a.whatsapp ?? '', idioma);
                  void Linking.openURL(url);
                }}
                testID={`agente-cerca-whatsapp-${i}`}
              />
            </View>
          ) : null}
        </View>
      ))}
    </View>
  );
}
