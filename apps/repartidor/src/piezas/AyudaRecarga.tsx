import { useEffect, useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import type { Api, Idioma } from '@tumbite/compartido';
import { Boton, C, Text } from '@tumbite/movil';
import {
  type GerenteParaRecarga,
  type RecargaParaAyuda,
  TEXTOS_AYUDA_RECARGA,
  ayudaRecarga,
  whatsappParaRecargar,
} from './ayudaRecargaLogica';
import { type SaldoPrepagoInicio, tarjetaSaldoInicio } from './saldoInicioLogica';

const VERDE_WA = '#25D366';

/**
 * C-AYUDA-PARA-RECARGAR (26 dic 2026, Richard por Gerencia) — países con saldo prepago · Driver.
 * Debajo de la tarjeta roja del saldo, cuando se acaba: quién es su Gerente de Zona, si hoy hay pago
 * móvil, los pasos para comprar y los botones para recargar o escribirle. Con saldo de sobra no sale.
 * Lee una vez si hoy se puede recargar por pago móvil (solo lectura, solo cuando hace falta la ayuda).
 */
export function AyudaRecarga({
  api,
  saldo,
  miGerente,
  idioma,
  alRecargar,
  alEscribirSoporte,
}: {
  api: Api;
  saldo: SaldoPrepagoInicio | null;
  miGerente: GerenteParaRecarga;
  idioma: Idioma;
  alRecargar: () => void;
  alEscribirSoporte: () => void;
}) {
  const tarjeta = tarjetaSaldoInicio(saldo);
  const hace = Boolean(tarjeta && tarjeta.nivel !== 'ok');
  const [recarga, setRecarga] = useState<RecargaParaAyuda>(null);
  useEffect(() => {
    if (!hace) return;
    let vivo = true;
    api
      .pedir<NonNullable<RecargaParaAyuda>>('GET', '/datos/repartidor/recargas-pago-movil')
      .then((r) => {
        if (vivo) setRecarga(r);
      })
      // Sin respuesta, la ayuda sigue con lo que el Gerente tiene puesto en sus datos.
      .catch((e: unknown) => console.warn('ayuda para recargar: estado de la recarga', e));
    return () => {
      vivo = false;
    };
  }, [api, hace]);
  const a = ayudaRecarga(tarjeta, miGerente, recarga);
  if (!a) return null;
  const t = idioma === 'en' ? TEXTOS_AYUDA_RECARGA.en : TEXTOS_AYUDA_RECARGA.es;
  const textoPaso = new Map(Object.entries(t.pasos));
  const quien =
    a.quien === 'soporte'
      ? t.soporte
      : a.cargo === 'operaciones'
        ? t.tuGerenteOperaciones(a.nombre ?? '')
        : t.tuGerente(a.nombre ?? '');
  const estadoPm =
    a.pagoMovil === 'activo'
      ? a.receptor
        ? t.pmCobra(a.receptor)
        : t.pmActivo
      : a.pagoMovil === 'sin'
        ? t.pmSin
        : null;
  return (
    <View
      testID="ayuda-recarga"
      style={{
        backgroundColor: '#fff',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#E6E7EA',
        padding: 14,
        gap: 10,
        marginTop: 10,
      }}
    >
      <Text
        accessibilityRole="header"
        style={{ fontWeight: '800', fontSize: 16, color: C.secundario }}
      >
        {t.titulo}
      </Text>
      <Text testID="ayuda-recarga-quien" style={{ color: C.secundario, fontSize: 14 }}>
        {quien}
      </Text>
      {estadoPm ? (
        <Text
          testID="ayuda-recarga-pago-movil"
          style={{
            color: a.pagoMovil === 'activo' ? C.exito : '#666B73',
            fontWeight: '700',
            fontSize: 13,
          }}
        >
          {estadoPm}
        </Text>
      ) : null}
      <View style={{ gap: 6 }}>
        {a.pasos.map((p, i) => (
          <View key={p} style={{ flexDirection: 'row', gap: 8 }}>
            <Text style={{ width: 18, fontWeight: '800', color: C.secundario, fontSize: 13 }}>
              {i + 1}.
            </Text>
            <Text style={{ flex: 1, color: '#666B73', fontSize: 13 }}>{textoPaso.get(p)}</Text>
          </View>
        ))}
      </View>
      {a.pasos.includes('tocar') ? (
        <Boton texto={t.recargar} exito alTocar={alRecargar} testID="ayuda-recarga-recargar" />
      ) : null}
      {a.whatsappUrl || a.telefonoUrl ? (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {a.whatsappUrl ? (
            <BotonContacto
              texto={t.whatsapp}
              fondo={VERDE_WA}
              color="#0B3D20"
              alTocar={() =>
                void Linking.openURL(whatsappParaRecargar(a.whatsappUrl ?? '', idioma))
              }
              testID="ayuda-recarga-whatsapp"
            />
          ) : null}
          {a.telefonoUrl ? (
            <BotonContacto
              texto={t.llamar}
              fondo="#EEF0F2"
              color={C.secundario}
              alTocar={() => void Linking.openURL(a.telefonoUrl ?? '')}
              testID="ayuda-recarga-llamar"
            />
          ) : null}
        </View>
      ) : null}
      {a.quien === 'soporte' ? (
        <Boton
          texto={t.escribirSoporte}
          secundario
          alTocar={alEscribirSoporte}
          testID="ayuda-recarga-soporte"
        />
      ) : null}
    </View>
  );
}

function BotonContacto({
  texto,
  fondo,
  color,
  alTocar,
  testID,
}: {
  texto: string;
  fondo: string;
  color: string;
  alTocar: () => void;
  testID: string;
}) {
  return (
    <Pressable
      onPress={alTocar}
      accessibilityRole="button"
      testID={testID}
      style={{
        flex: 1,
        minHeight: 46,
        borderRadius: 12,
        backgroundColor: fondo,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text style={{ color, fontWeight: '800' }}>{texto}</Text>
    </Pressable>
  );
}
