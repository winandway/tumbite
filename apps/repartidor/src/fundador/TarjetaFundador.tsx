import { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { type Api, type Idioma, enIdioma, formatearMonto } from '@tumbite/compartido';
import { Boton, C, COLOR, Icono, Text } from '@tumbite/movil';
import { type EstadoFundador, TEXTOS_FUNDADOR, avanceBronce, fechaCorta } from './textos';

/**
 * C-PROMO-CONDUCTOR-FUNDADOR: «El Aguinaldo Divoox» en el Inicio de Driver.
 * - Invitado y sin responder: el aviso grande, abierto solo, con lo que gana, cómo funciona, las
 *   condiciones, la casilla «Quiero ser Conductor Fundador», «Aceptar» y «Ahora no» (12 dic 2026).
 * - Después de «Ahora no»: una tarjeta corta con «Ver la promoción» para aceptar cuando quiera.
 * - Aceptado: su nivel, sus carreras y sus puntos. No existe botón para salirse (se lo pide a su
 *   Gerente de Zona).
 * Va en el Inicio, no en una ventana: nunca se abre encima de una oferta.
 */
export function TarjetaFundador({ api, idioma }: { api: Api; idioma: Idioma }) {
  const t = enIdioma(TEXTOS_FUNDADOR, idioma);
  const idiomaCorto = idioma === 'en' ? 'en' : 'es';
  const [estado, setEstado] = useState<EstadoFundador | null>(null);
  const [abierto, setAbierto] = useState(false);
  const [condiciones, setCondiciones] = useState(false);
  const [marcada, setMarcada] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  const vistoMandado = useRef(false);

  useEffect(() => {
    let vivo = true;
    api
      .pedir<{ fundador: EstadoFundador | null }>('GET', '/datos/conductor/fundador')
      .then((r) => {
        if (vivo) setEstado(r.fundador ?? null);
      })
      .catch((x: unknown) => console.error('fundador: no se pudo leer el programa', x));
    return () => {
      vivo = false;
    };
  }, [api]);

  const invitado = !!estado?.invitacion && !estado.apuntado;
  const avisoVisible = invitado && (abierto || !!estado?.mostrarAviso);

  // Lo vio: se anota una sola vez para el contador del panel.
  useEffect(() => {
    if (!avisoVisible || estado?.visto || vistoMandado.current) return;
    vistoMandado.current = true;
    api
      .pedir('POST', '/datos/conductor/fundador/visto', {})
      .catch((x: unknown) => console.error('fundador: no se pudo anotar que lo vio', x));
  }, [api, avisoVisible, estado?.visto]);

  if (!estado) return null;
  const enPrograma = estado.apuntado || estado.nivel !== 'ninguno';
  if (!enPrograma && !invitado) return null;

  const datos = {
    monto: formatearMonto(estado.montoMax, 'USD', idioma),
    carrerasMax: estado.carrerasMax,
    topeDiario: estado.topeDiario,
    puntos: estado.puntosCarrera,
    dias: estado.diasSinCobro,
    premios: estado.premiosTope,
    fechaTope: estado.venceEn ? fechaCorta(estado.venceEn, idiomaCorto) : null,
  };

  const responder = async (ruta: 'apuntarme' | 'ahora-no') => {
    if (ocupado) return;
    if (ruta === 'apuntarme' && !marcada) {
      setError(t.falta);
      return;
    }
    setError('');
    setOcupado(true);
    try {
      const r = await api.pedir<{ fundador: EstadoFundador | null }>(
        'POST',
        `/datos/conductor/fundador/${ruta}`,
        ruta === 'apuntarme' ? { acepto: true } : {},
      );
      setEstado(r.fundador ?? null);
      setAbierto(false);
      setMarcada(false);
    } catch (x) {
      setError(x instanceof Error ? x.message : String(x));
    } finally {
      setOcupado(false);
    }
  };

  const lista = (lineas: string[], prueba: string) => (
    <View style={{ gap: 6 }} testID={prueba}>
      {lineas.map((linea) => (
        <Text key={linea} style={{ color: C.secundario, lineHeight: 21 }}>
          {`•  ${linea}`}
        </Text>
      ))}
    </View>
  );
  const subtitulo = (texto: string) => (
    <Text style={{ fontWeight: '800', color: C.secundario, marginTop: 4 }}>{texto}</Text>
  );
  const textoCondiciones = (
    <>
      {subtitulo(t.tituloGanas)}
      {lista(t.ganas(datos), 'fundador-ganas')}
      {subtitulo(t.tituloComo)}
      <Text style={{ color: C.secundario, lineHeight: 21 }} testID="fundador-como">
        {t.como(datos)}
      </Text>
      {subtitulo(t.tituloCondiciones)}
      {lista(t.condiciones(datos), 'fundador-condiciones')}
    </>
  );

  const bronce = estado.nivel === 'bronce';
  return (
    <View
      testID="fundador-tarjeta"
      style={{
        borderWidth: 1,
        borderColor: bronce ? '#C8874B' : '#2a2a2a',
        borderRadius: 12,
        padding: 14,
        gap: 10,
        backgroundColor: bronce ? '#FBF3EA' : '#fff',
      }}
    >
      {invitado ? (
        avisoVisible ? (
          <View style={{ gap: 10 }} testID="fundador-aviso">
            <Text style={{ fontWeight: '800', fontSize: 19, color: C.secundario }}>{t.promo}</Text>
            <Text style={{ fontWeight: '700', fontSize: 16, color: C.secundario }}>
              {t.pregunta}
            </Text>
            {textoCondiciones}
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: marcada }}
              onPress={() => {
                setMarcada((x) => !x);
                setError('');
              }}
              testID="fundador-casilla"
              style={{
                flexDirection: 'row',
                gap: 12,
                alignItems: 'center',
                borderWidth: 1,
                borderColor: COLOR.bordeFuerte,
                borderRadius: 12,
                padding: 14,
                marginTop: 4,
              }}
            >
              <View
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: 5,
                  borderWidth: 2,
                  borderColor: marcada ? COLOR.exito : '#6B7078',
                  backgroundColor: marcada ? COLOR.exito : '#FFFFFF',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {marcada ? <Icono nombre="checkmark" tamano={16} color="#FFFFFF" /> : null}
              </View>
              <Text style={{ flex: 1, fontSize: 16, fontWeight: '700', color: C.secundario }}>
                {t.casilla}
              </Text>
            </Pressable>
            <View
              // Apagado hasta marcar la casilla; si lo toca igual, se le dice qué falta.
              style={{ opacity: marcada ? 1 : 0.45 }}
              accessibilityState={{ disabled: !marcada }}
            >
              <Boton
                texto={t.aceptar}
                exito
                cargando={ocupado}
                testID="fundador-aceptar"
                alTocar={() => void responder('apuntarme')}
              />
            </View>
            <Boton
              texto={t.ahoraNo}
              secundario
              testID="fundador-ahora-no"
              alTocar={() => void responder('ahora-no')}
            />
          </View>
        ) : (
          <View style={{ gap: 8 }} testID="fundador-invitacion">
            <Text style={{ fontWeight: '800', fontSize: 17, color: C.secundario }}>{t.promo}</Text>
            <Text style={{ color: '#666B73' }}>{t.invitado}</Text>
            <Boton
              texto={t.verPromo}
              testID="fundador-ver-promo"
              alTocar={() => {
                setError('');
                setAbierto(true);
              }}
            />
          </View>
        )
      ) : (
        <View style={{ gap: 6 }} testID="fundador-apuntado">
          <Text style={{ fontWeight: '800', fontSize: 17, color: C.secundario }}>
            {estado.nivel === 'ninguno' ? t.eres : t.nivel[estado.nivel]}
          </Text>
          {estado.apuntado && !estado.activa ? (
            <Text style={{ color: '#666B73' }} testID="fundador-espera-clientes">
              {t.esperaClientes}
            </Text>
          ) : null}
          <Text style={{ fontWeight: '700', color: C.secundario }} testID="fundador-puntos">
            {bronce || !estado.apuntado
              ? t.puntos(estado.puntos)
              : `${t.avance(estado.carreras, estado.carrerasMax)} · ${t.puntos(estado.puntos)}`}
          </Text>
          {!bronce && estado.apuntado ? (
            <View style={{ height: 8, borderRadius: 4, backgroundColor: '#EDEDED' }}>
              <View
                style={{
                  height: 8,
                  borderRadius: 4,
                  width: `${Math.round(avanceBronce(estado) * 100)}%`,
                  backgroundColor: C.exito,
                }}
              />
            </View>
          ) : null}
          {estado.sinCobroHasta ? (
            <Text style={{ color: C.exito, fontWeight: '700' }} testID="fundador-sin-cobro">
              {t.sinCobro(fechaCorta(estado.sinCobroHasta, idiomaCorto))}
            </Text>
          ) : null}
          {estado.apuntado ? (
            <>
              {condiciones ? (
                <View style={{ gap: 6 }}>
                  {textoCondiciones}
                  <Text style={{ color: '#666B73' }}>{t.salir}</Text>
                </View>
              ) : null}
              <Boton
                texto={condiciones ? t.ocultarCondiciones : t.verCondiciones}
                secundario
                testID="fundador-ver-condiciones"
                alTocar={() => setCondiciones((x) => !x)}
              />
            </>
          ) : null}
        </View>
      )}
      {error ? (
        <Text accessibilityRole="alert" style={{ color: C.primario, fontWeight: '700' }}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}
