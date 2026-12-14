import { useCallback, useEffect, useState } from 'react';
import { Modal, Pressable, View } from 'react-native';
import {
  type Api,
  type DiaSemanaRacha,
  type Idioma,
  enIdioma,
  relojRegresivo,
  textoMultiplicadorRacha,
} from '@tumbite/compartido';
import { Boton, COLOR, Icono, Tarjeta, Text, almacenTelefono } from '@tumbite/movil';
import { type RachaDriver, TEXTOS_RACHA, centavosConDecimal, horasYMinutos } from './textos';

/** La llave del último logro ya celebrado (una celebración por logro). */
const LLAVE_LOGRO = 'divoox.racha.logroVisto';
/** Cada cuánto se vuelve a leer la racha con la pantalla abierta. */
const CADA_MS = 60_000;

/** La racha del conductor, leída del servidor (se pone al día sola). */
export function useRacha(api: Api, activa = true) {
  const [racha, setRacha] = useState<RachaDriver | null>(null);
  const leer = useCallback(() => {
    api
      .pedir<RachaDriver | null>('GET', '/datos/repartidor/racha')
      .then((r) => setRacha(r ?? null))
      .catch((x: unknown) => console.error('racha: no se pudo leer', x));
  }, [api]);
  useEffect(() => {
    if (!activa) return;
    leer();
    const id = setInterval(leer, CADA_MS);
    return () => clearInterval(id);
  }, [activa, leer]);
  return { racha, leer };
}

/** El reloj de la cuenta regresiva (segundos que faltan), que avanza cada segundo. */
function useSegundosHasta(iso: string | null) {
  const [ahora, setAhora] = useState(() => Date.now());
  useEffect(() => {
    if (!iso) return;
    const id = setInterval(() => setAhora(Date.now()), 1000);
    return () => clearInterval(id);
  }, [iso]);
  return iso ? Math.max(0, Math.floor((Date.parse(iso) - ahora) / 1000)) : 0;
}

/** Un círculo de la semana. */
function CirculoDia({
  dia,
  letra,
  etiqueta,
}: {
  dia: DiaSemanaRacha;
  letra: string;
  etiqueta: string;
}) {
  const lleno = dia.estado === 'cumplido' || dia.estado === 'protegido';
  return (
    <View style={{ alignItems: 'center', gap: 4, flex: 1 }} accessibilityLabel={etiqueta}>
      <View
        testID={`racha-dia-${dia.estado}`}
        style={{
          width: 30,
          height: 30,
          borderRadius: 15,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: lleno ? COLOR.exito : COLOR.superficie,
          borderWidth: dia.estado === 'hoy' ? 2 : 1,
          borderColor: dia.estado === 'hoy' ? COLOR.marca : lleno ? COLOR.exito : COLOR.bordeFuerte,
        }}
      >
        {dia.estado === 'cumplido' ? (
          <Icono nombre="checkmark" tamano={18} color={COLOR.blanco} />
        ) : dia.estado === 'protegido' ? (
          <Icono nombre="shield-checkmark" tamano={16} color={COLOR.blanco} />
        ) : dia.estado === 'roto' ? (
          <Icono nombre="close" tamano={16} color={COLOR.textoTenue} />
        ) : dia.estado === 'hoy' ? (
          <Icono nombre="flame" tamano={16} color={COLOR.marca} />
        ) : null}
      </View>
      <Text style={{ fontSize: 12, color: COLOR.textoTenue }}>{letra}</Text>
    </View>
  );
}

/** La semana: los 7 círculos (de hace seis días a hoy). */
export function SemanaRacha({ semana, idioma }: { semana: DiaSemanaRacha[]; idioma: Idioma }) {
  const t = enIdioma(TEXTOS_RACHA, idioma);
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }} testID="racha-semana">
      {semana.map((d) => {
        const letra = t.letras[new Date(`${d.dia}T12:00:00Z`).getUTCDay()] ?? '';
        return (
          <CirculoDia
            key={d.dia}
            dia={d}
            letra={letra}
            etiqueta={`${d.dia}: ${t.estadoDia[d.estado]}`}
          />
        );
      })}
    </View>
  );
}

/** La celebración al subir de nivel (multiplicador, bono o protector), una vez por logro. */
function Celebracion({ racha, idioma }: { racha: RachaDriver; idioma: Idioma }) {
  const t = enIdioma(TEXTOS_RACHA, idioma);
  const corto = idioma === 'en' ? 'en' : 'es';
  const [ver, setVer] = useState(false);
  const logro = racha.logro;
  useEffect(() => {
    if (!logro) return;
    let vivo = true;
    void Promise.resolve(almacenTelefono.leer(LLAVE_LOGRO)).then((visto: string | null) => {
      if (vivo && visto !== logro.en) setVer(true);
    });
    return () => {
      vivo = false;
    };
  }, [logro]);
  if (!logro || !ver) return null;
  const texto = t.logro[logro.clave](textoMultiplicadorRacha(racha.multiplicador, corto));
  const cerrar = () => {
    setVer(false);
    void almacenTelefono.guardar(LLAVE_LOGRO, logro.en);
  };
  return (
    <Modal visible transparent animationType="fade" onRequestClose={cerrar}>
      <View
        style={{
          flex: 1,
          backgroundColor: 'rgba(16,16,16,0.45)',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 24,
        }}
      >
        <View
          testID="racha-celebracion"
          style={{
            backgroundColor: COLOR.blanco,
            borderRadius: 16,
            padding: 24,
            alignItems: 'center',
            gap: 10,
            width: '100%',
            maxWidth: 360,
          }}
        >
          <View
            style={{
              width: 72,
              height: 72,
              borderRadius: 36,
              backgroundColor: COLOR.marcaSuave,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icono
              nombre={logro.clave === 'protector' ? 'shield-checkmark' : 'flame'}
              tamano={40}
              color={COLOR.marca}
            />
          </View>
          <Text style={{ fontSize: 34, fontWeight: '800' }}>{racha.dias}</Text>
          <Text
            accessibilityRole="header"
            style={{ fontSize: 20, fontWeight: '700', textAlign: 'center' }}
          >
            {texto.titulo}
          </Text>
          <Text style={{ color: COLOR.textoSuave, textAlign: 'center' }}>{texto.cuerpo}</Text>
          <View style={{ alignSelf: 'stretch', marginTop: 6 }}>
            <Boton texto={t.sigue} alTocar={cerrar} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

/**
 * C-RACHA-DIVOOX: la tarjeta del inicio de Driver. La llamita con los días, los 7 círculos de la
 * semana, «Hoy llevas X centavos de descuento» en grande, las horas de hoy hacia la meta y el
 * multiplicador. Si se desconectó él y tiene algo en juego, la cuenta regresiva roja. Tocarla abre el
 * historial y las reglas.
 */
export function TarjetaRacha({
  api,
  idioma,
  alAbrir,
}: {
  api: Api;
  idioma: Idioma;
  alAbrir: () => void;
}) {
  const { racha } = useRacha(api);
  const segundos = useSegundosHasta(racha?.enJuegoHasta ?? null);
  if (!racha?.activa) return null;
  return <TarjetaRachaVista racha={racha} idioma={idioma} alAbrir={alAbrir} segundos={segundos} />;
}

/** La tarjeta sin leer nada (la usan la pantalla y las capturas). */
export function TarjetaRachaVista({
  racha,
  idioma,
  alAbrir,
  segundos,
}: {
  racha: RachaDriver;
  idioma: Idioma;
  alAbrir: () => void;
  segundos: number;
}) {
  const t = enIdioma(TEXTOS_RACHA, idioma);
  const corto = idioma === 'en' ? 'en' : 'es';
  const c = centavosConDecimal(racha.hoy.milicentavos, corto);
  const meta = racha.hoy.horasMeta * 60;
  const avance = meta ? Math.min(1, racha.hoy.minutosValidos / meta) : 0;
  const enJuego = Boolean(racha.enJuegoHasta) && segundos > 0;
  return (
    <>
      {enJuego ? (
        <View
          testID="racha-cuenta-regresiva"
          accessibilityRole="alert"
          style={{
            backgroundColor: COLOR.marca,
            borderRadius: 12,
            padding: 14,
            gap: 2,
          }}
        >
          <Text style={{ color: COLOR.blanco, fontWeight: '800', fontSize: 17 }}>
            {t.vuelve(relojRegresivo(segundos))}
          </Text>
          <Text style={{ color: COLOR.blanco }}>{t.vuelveDetalle}</Text>
        </View>
      ) : null}
      <Tarjeta alTocar={alAbrir} etiqueta={t.verHistorial} testID="tarjeta-racha">
        <View style={{ gap: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Icono
              nombre="flame"
              tamano={36}
              color={racha.dias > 0 ? COLOR.marca : COLOR.iconoApagado}
            />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ fontWeight: '800', fontSize: 26 }} testID="racha-dias">
                {racha.dias}{' '}
                <Text style={{ fontWeight: '600', fontSize: 15, color: COLOR.textoSuave }}>
                  {t.dias(racha.dias)}
                </Text>
              </Text>
              <Text style={{ color: COLOR.textoSuave, fontSize: 13 }}>{t.titulo}</Text>
            </View>
            <View
              accessibilityLabel={`${t.multiplicador}: ${textoMultiplicadorRacha(racha.multiplicador, corto)}`}
              style={{
                backgroundColor: COLOR.marcaSuave,
                borderRadius: 999,
                paddingHorizontal: 12,
                paddingVertical: 6,
              }}
            >
              <Text
                style={{ color: COLOR.marcaOscuro, fontWeight: '800' }}
                testID="racha-multiplicador"
              >
                {textoMultiplicadorRacha(racha.multiplicador, corto)}
              </Text>
            </View>
          </View>
          <SemanaRacha semana={racha.semana} idioma={idioma} />
          <View>
            <Text style={{ color: COLOR.textoSuave }}>{t.hoyLlevas}</Text>
            <Text style={{ fontSize: 30, fontWeight: '800' }} testID="racha-hoy">
              {corto === 'en' ? `${c}¢ ` : `${c} ${t.centavosPalabra(c)} `}
              <Text style={{ fontSize: 17, fontWeight: '700' }}>{t.deDescuento}</Text>
            </Text>
          </View>
          <View style={{ gap: 6 }}>
            <Text style={{ fontWeight: '600' }}>
              {t.horasHoy(horasYMinutos(racha.hoy.minutosValidos), racha.hoy.horasMeta)}
            </Text>
            <View
              accessibilityRole="progressbar"
              accessibilityValue={{ min: 0, max: 100, now: Math.round(avance * 100) }}
              style={{
                height: 8,
                borderRadius: 4,
                backgroundColor: COLOR.borde,
                overflow: 'hidden',
              }}
            >
              <View
                style={{
                  width: `${Math.max(2, Math.round(avance * 100))}%`,
                  height: 8,
                  borderRadius: 4,
                  backgroundColor: COLOR.exito,
                }}
              />
            </View>
            {racha.hoy.asegurado ? (
              <Text style={{ color: COLOR.exito, fontWeight: '600' }}>{t.asegurado}</Text>
            ) : racha.hoy.perdidoHoy ? (
              <Text style={{ color: COLOR.marcaOscuro }}>{t.perdido}</Text>
            ) : null}
          </View>
          {racha.saldo.centavos > 0 || racha.protectores > 0 ? (
            <View style={{ gap: 2 }}>
              {racha.saldo.centavos > 0 ? (
                <Text style={{ color: COLOR.textoSuave }}>{t.saldo(racha.saldo.centavos)}</Text>
              ) : null}
              {racha.protectores > 0 ? (
                <Text style={{ color: COLOR.textoSuave }}>{t.protector}</Text>
              ) : null}
            </View>
          ) : null}
          <Pressable onPress={alAbrir} accessibilityRole="link">
            <Text style={{ color: COLOR.marcaOscuro, fontWeight: '700' }}>{t.verHistorial} ›</Text>
          </Pressable>
        </View>
      </Tarjeta>
      <Celebracion racha={racha} idioma={idioma} />
    </>
  );
}
