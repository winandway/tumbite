// C-ALARMA-INSISTENTE (1 dic 2026, Richard: «necesitamos que sea una alarma insistente… que suene
// constantemente») — la alarma del panel del equipo cuando llega un mensaje a soporte, un documento o
// una verificación. ORIGINAL de Divoox: sale entero de esta síntesis (ninguna grabación ni sonido de
// otra app). No es un «plin»: tres pares de tonos alternados (la5 y mi6) con onda cuadrada suavizada,
// fuertes y claros, en poco más de un segundo. El panel lo toca UNA vez por evento (C-TIMBRE-UNA-VEZ, 6 dic 2026).
// Distinto de la sirena de pánico (subida continua) y del tono de ofertas de Driver.
// Uso: node scripts/sonidos/generar-alarma-panel.mjs
// Escribe apps/panel/public/sonidos/alarma-panel.wav (mono, 22 050 Hz, 16 bits).
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const MUESTREO = 22_050;
const ALTO = 1318.51; // mi6
const BAJO = 880; // la5
const PULSO = 0.13;
const HUECO = 0.04;
const NOTAS = [];
let t0 = 0;
for (let par = 0; par < 3; par++) {
  NOTAS.push([ALTO, t0, PULSO]);
  NOTAS.push([BAJO, t0 + PULSO + HUECO, PULSO]);
  t0 += 2 * (PULSO + HUECO);
}
// Un respiro al final antes de repetirse, para que se entienda como alarma y no como zumbido.
const TOTAL = t0 + 0.22;
const VOLUMEN = 0.55;

const n = Math.round(TOTAL * MUESTREO);
const muestras = new Float32Array(n);
for (const [f, inicio, dura] of NOTAS) {
  const desde = Math.round(inicio * MUESTREO);
  const largo = Math.round(dura * MUESTREO);
  for (let i = 0; i < largo && desde + i < n; i++) {
    const t = i / MUESTREO;
    // Ataque y salida de 5 ms (sin chasquidos).
    const borde = Math.min(1, t / 0.005, (dura - t) / 0.005);
    // Onda «cuadrada» con sus primeros armónicos impares: se oye clara y fuerte, sin ser áspera.
    const onda =
      Math.sin(2 * Math.PI * f * t) +
      Math.sin(2 * Math.PI * 3 * f * t) / 3 +
      Math.sin(2 * Math.PI * 5 * f * t) / 5;
    muestras[desde + i] += (onda / 1.53) * borde;
  }
}

const datos = Buffer.alloc(n * 2);
muestras.forEach((m, i) =>
  datos.writeInt16LE(Math.round(Math.max(-1, Math.min(1, m * VOLUMEN)) * 32_767), i * 2),
);
const cabecera = Buffer.alloc(44);
cabecera.write('RIFF', 0);
cabecera.writeUInt32LE(36 + datos.length, 4);
cabecera.write('WAVE', 8);
cabecera.write('fmt ', 12);
cabecera.writeUInt32LE(16, 16);
cabecera.writeUInt16LE(1, 20); // PCM
cabecera.writeUInt16LE(1, 22); // mono
cabecera.writeUInt32LE(MUESTREO, 24);
cabecera.writeUInt32LE(MUESTREO * 2, 28);
cabecera.writeUInt16LE(2, 32);
cabecera.writeUInt16LE(16, 34);
cabecera.write('data', 36);
cabecera.writeUInt32LE(datos.length, 40);

const carpeta = join(import.meta.dirname, '..', '..', 'apps', 'panel', 'public', 'sonidos');
mkdirSync(carpeta, { recursive: true });
writeFileSync(join(carpeta, 'alarma-panel.wav'), Buffer.concat([cabecera, datos]));
console.log(
  `sonido: apps/panel/public/sonidos/alarma-panel.wav (${n} muestras, ${TOTAL.toFixed(2)} s)`,
);
