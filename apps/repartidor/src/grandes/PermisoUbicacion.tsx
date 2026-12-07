import { useState } from 'react';
import { Switch, View } from 'react-native';
import { type Api, type Idioma, enIdioma } from '@tumbite/compartido';
import { Boton, C, Modal, Text } from '@tumbite/movil';
import { TEXTOS_PERMISO_UBICACION } from './permisoUbicacionTextos';

/**
 * C-GERENTE-VE-CON-PERMISO (7 dic 2026) — todos los países. Antes de que su líder (el Gerente de Zona)
 * lo vea en el mapa, el miembro lo lee en una pantalla propia y toca «Permitir» o «Ahora no». Después
 * lo apaga y lo enciende en «Mi equipo». El servidor no manda la ubicación de quien no aceptó.
 */
export type UbicacionLider = { nombre: string; permitido: boolean | null };

export function useUbicacionLider(api: Api, inicial: UbicacionLider | null | undefined) {
  const [decidido, setDecidido] = useState<boolean | null>(null);
  const [despues, setDespues] = useState(false);
  const [fallo, setFallo] = useState(false);
  const datos = inicial ? { ...inicial, permitido: decidido ?? inicial.permitido } : null;
  async function decidir(permitir: boolean) {
    setFallo(false);
    try {
      await api.pedir('PUT', '/datos/repartidor/mi-gerente/ubicacion', { permitir });
      setDecidido(permitir);
    } catch {
      setFallo(true);
      // «Ahora no» nunca encierra a nadie: sin red se cierra y se pregunta otro día.
      if (!permitir) setDespues(true);
    }
  }
  return { datos, preguntar: datos?.permitido === null && !despues, fallo, decidir };
}

type Estado = ReturnType<typeof useUbicacionLider>;

export function PreguntaUbicacionLider({
  estado,
  idioma,
  visible,
}: {
  estado: Estado;
  idioma: Idioma;
  visible: boolean;
}) {
  const t = enIdioma(TEXTOS_PERMISO_UBICACION, idioma);
  if (!visible || !estado.preguntar || !estado.datos) return null;
  return (
    <Modal
      visible
      transparent
      animationType="slide"
      onRequestClose={() => void estado.decidir(false)}
    >
      <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.5)' }}>
        <View
          testID="permiso-ubicacion-lider"
          style={{
            backgroundColor: '#fff',
            borderTopLeftRadius: 20,
            borderTopRightRadius: 20,
            padding: 20,
            paddingBottom: 32,
            gap: 12,
          }}
        >
          <Text style={{ fontWeight: '800', fontSize: 20, color: C.secundario }}>{t.titulo}</Text>
          <Text style={{ color: C.secundario, fontSize: 16 }}>{t.texto(estado.datos.nombre)}</Text>
          <Text style={{ color: '#666B73' }}>{t.yaVe}</Text>
          <Text style={{ color: C.secundario, fontWeight: '700' }}>{t.sinBloqueo}</Text>
          {estado.fallo ? <Text style={{ color: C.primario }}>{t.fallo}</Text> : null}
          <Boton
            texto={t.permitir}
            exito
            alTocar={() => void estado.decidir(true)}
            testID="permiso-ubicacion-permitir"
          />
          <Boton
            texto={t.ahoraNo}
            secundario
            alTocar={() => void estado.decidir(false)}
            testID="permiso-ubicacion-ahora-no"
          />
        </View>
      </View>
    </Modal>
  );
}

export function InterruptorUbicacionLider({ estado, idioma }: { estado: Estado; idioma: Idioma }) {
  const t = enIdioma(TEXTOS_PERMISO_UBICACION, idioma);
  if (!estado.datos) return null;
  return (
    <View
      testID="permiso-ubicacion-interruptor"
      style={{
        borderWidth: 1,
        borderColor: '#2a2a2a',
        borderRadius: 14,
        padding: 14,
        gap: 6,
        backgroundColor: '#fff',
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Text style={{ flex: 1, fontWeight: '800', color: C.secundario }}>{t.interruptor}</Text>
        <Switch
          value={estado.datos.permitido === true}
          onValueChange={(v) => void estado.decidir(v)}
          accessibilityLabel={t.interruptor}
          trackColor={{ true: C.exito, false: '#C7CAD0' }}
          thumbColor="#FFFFFF"
          // En la web, React Native pinta el botón encendido con su propio color si no se le dice.
          {...({ activeThumbColor: '#FFFFFF' } as object)}
        />
      </View>
      <Text style={{ color: '#666B73' }}>{t.nota(estado.datos.nombre)}</Text>
      {estado.fallo ? <Text style={{ color: C.primario }}>{t.fallo}</Text> : null}
    </View>
  );
}
