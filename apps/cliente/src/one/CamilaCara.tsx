import { useEffect, useState } from 'react';
import { AccessibilityInfo, View } from 'react-native';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';
import { cuadroCamila, type CuadroCamila, type EstadoCamila } from './camila';

/**
 * C-DIVOOX-ONE-CAMILA (13 dic 2026, Richard por Gerencia): Camila, la que atiende Divoox One. Cara «B,
 * suave»: las dos O del logo son los ojos, la v es la nariz y la X roja de puntas redondas es la sonrisa,
 * con casco y audífono. TODO el dibujo vive en este archivo: cuando lleguen los vectores finales del
 * diseñador se cambia aquí y nada más. Cuatro estados (reposo, escuchando, pensando, hablando); parpadea
 * en reposo y mueve la boca al hablar. Con «reducir movimiento» del celular se queda quieta.
 */
const R = '#F20D20';
const K = '#101010';

function Ojos({ cuadro }: { cuadro: CuadroCamila }) {
  return (
    <>
      {[90, 150].map((x) => {
        if (cuadro === 'parpadeo')
          return (
            <Path
              key={x}
              d={`M${x - 14} 108 Q${x} 116 ${x + 14} 108`}
              stroke={K}
              strokeWidth={6.5}
              fill="none"
              strokeLinecap="round"
            />
          );
        if (cuadro === 'habla' || cuadro === 'habla2')
          return (
            <Path
              key={x}
              d={`M${x - 15} 113 Q${x} 92 ${x + 15} 113`}
              stroke={K}
              strokeWidth={7.5}
              fill="none"
              strokeLinecap="round"
            />
          );
        const r = cuadro === 'escucha' ? 19 : 16;
        const [ox, oy] = cuadro === 'piensa' ? [5, -7] : [0, 0];
        return (
          <G key={x}>
            <Circle cx={x + ox} cy={108 + oy} r={r} fill={K} />
            <Circle cx={x + ox + 5} cy={108 + oy - 5.5} r={r * 0.3} fill="#fff" />
            {/* Pestañas: la diferencia que la hace Camila. */}
            <Path
              d={`M${x + ox + (x < 120 ? -r + 2 : r - 2)} ${108 + oy - r + 6} l${x < 120 ? -7 : 7} -6`}
              stroke={K}
              strokeWidth={4.5}
              strokeLinecap="round"
            />
          </G>
        );
      })}
    </>
  );
}

function Boca({ cuadro }: { cuadro: CuadroCamila }) {
  const [cx, cy] = cuadro === 'piensa' ? [125, 159] : [120, 158];
  if (cuadro === 'habla')
    return (
      <>
        <Path
          d={`M${cx - 24} ${cy - 12} Q${cx} ${cy - 5} ${cx + 24} ${cy - 12} L${cx} ${cy + 9}Z`}
          fill={K}
          stroke={K}
          strokeWidth={3}
          strokeLinejoin="round"
        />
        <Path
          d={`M${cx - 24} ${cy - 12} Q${cx - 10} ${cy + 1} ${cx + 9} ${cy + 17}`}
          stroke={R}
          strokeWidth={7}
          fill="none"
          strokeLinecap="round"
        />
        <Path
          d={`M${cx + 24} ${cy - 12} Q${cx + 10} ${cy + 1} ${cx - 9} ${cy + 17}`}
          stroke={R}
          strokeWidth={7}
          fill="none"
          strokeLinecap="round"
        />
      </>
    );
  const [a, b, c] = cuadro === 'escucha' ? [15, 7, 6] : [22, 9, 8];
  return (
    <>
      <Path
        d={`M${cx - a} ${cy - b} Q${cx - a * 0.45} ${cy + 1} ${cx + c} ${cy + c}`}
        stroke={R}
        strokeWidth={7}
        fill="none"
        strokeLinecap="round"
      />
      <Path
        d={`M${cx + a} ${cy - b} Q${cx + a * 0.45} ${cy + 1} ${cx - c} ${cy + c}`}
        stroke={R}
        strokeWidth={7}
        fill="none"
        strokeLinecap="round"
      />
    </>
  );
}

function Arcos({ x, y, color }: { x: number; y: number; color: string }) {
  return (
    <>
      {[0, 1, 2].map((i) => (
        <Path
          key={i}
          d={`M${x + i * 11} ${y - 8 - i * 6} Q${x + i * 11 + 9 + i * 3} ${y} ${x + i * 11} ${y + 8 + i * 6}`}
          stroke={color}
          strokeWidth={4.5}
          fill="none"
          strokeLinecap="round"
          opacity={0.95 - i * 0.28}
        />
      ))}
    </>
  );
}

function Puntos({ fase }: { fase: number }) {
  return (
    <>
      {[0, 1, 2].map((i) => (
        <Circle
          key={i}
          cx={96 + i * 16}
          cy={2 - (i === 1 ? 6 : 0)}
          r={5.5}
          fill={R}
          opacity={i === fase % 3 ? 1 : 0.35}
        />
      ))}
    </>
  );
}

export function CamilaCara({
  estado = 'reposo',
  tamano = 170,
  mini = false,
  quieta: fija = false,
  testID,
}: {
  estado?: EstadoCamila;
  tamano?: number;
  /** Para el lado de los mensajes: sin el micrófono del audífono. */
  mini?: boolean;
  /** Sin animación (las caritas viejas de la conversación: solo la última se mueve). */
  quieta?: boolean;
  testID?: string;
}) {
  const [tic, setTic] = useState(0);
  const [quieta, setQuieta] = useState(false);
  useEffect(() => {
    let vivo = true;
    void AccessibilityInfo.isReduceMotionEnabled?.()
      .then((r) => vivo && setQuieta(!!r))
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, []);
  const sinMovimiento = quieta || fija;
  useEffect(() => {
    if (sinMovimiento) return;
    const id = setInterval(() => setTic((n) => n + 1), estado === 'hablando' ? 180 : 350);
    return () => clearInterval(id);
  }, [estado, sinMovimiento]);
  const cuadro = cuadroCamila(estado, sinMovimiento ? 0 : tic);
  const inclinacion = estado === 'escuchando' ? 8 : estado === 'pensando' ? -5 : 0;
  return (
    <View testID={testID} accessible={false} style={{ width: tamano, height: tamano }}>
      <Svg width={tamano} height={tamano} viewBox="0 -12 252 252">
        <G rotation={inclinacion} origin="120, 125">
          <Circle cx={120} cy={124} r={98} fill={K} />
          <Path d="M91 31 A98 98 0 0 1 149 31 L143 60 H97 Z" fill={R} />
          <Rect x={4} y={102} width={30} height={52} rx={13} fill={R} />
          <Rect x={206} y={102} width={30} height={52} rx={13} fill={R} />
          <Rect x={40} y={68} width={160} height={120} rx={54} fill="#fff" />
          <Ojos cuadro={cuadro} />
          <Path
            d="M113.5 133 L120 141 L126.5 133"
            stroke={K}
            strokeWidth={5}
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Boca cuadro={cuadro} />
          <Circle cx={66} cy={140} r={8.5} fill={R} opacity={0.2} />
          <Circle cx={174} cy={140} r={8.5} fill={R} opacity={0.2} />
          {!mini && (
            <>
              <Path
                d="M24 150 Q24 200 74 198"
                stroke={K}
                strokeWidth={7}
                fill="none"
                strokeLinecap="round"
              />
              <Path
                d="M24 150 Q24 200 74 198"
                stroke="#fff"
                strokeWidth={2.5}
                fill="none"
                strokeLinecap="round"
              />
              <Circle cx={78} cy={198} r={9} fill={R} stroke="#fff" strokeWidth={3} />
            </>
          )}
        </G>
        {estado === 'escuchando' && <Arcos x={232} y={120} color={K} />}
        {estado === 'hablando' && <Arcos x={236} y={124} color={R} />}
        {estado === 'pensando' && <Puntos fase={sinMovimiento ? 2 : tic} />}
      </Svg>
    </View>
  );
}
