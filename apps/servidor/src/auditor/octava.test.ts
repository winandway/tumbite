import { describe, expect, it } from 'vitest';
import { escenario } from '../pruebas/auditor';

/**
 * C-CAMILA-AUDITOR (27 dic 2026) — todos los países. Contar un problema por primera vez no es decir que sigue.
 * Salió de leer la primera muestra real; las frases de aquí son inventadas.
 */
type Turno = readonly ['persona' | 'camila', string];
async function charla(turnos: readonly Turno[]) {
  const e = await escenario();
  const p = await e.persona({ rol: 'repartidor' });
  const ids: string[] = [];
  for (const [i, [quien, texto]] of turnos.entries())
    ids.push(await e.dice(p, quien, texto, 100 - i * 0.1));
  await e.vuelta();
  return e.asunto(ids[turnos.findIndex(([quien]) => quien === 'persona')] ?? '');
}
const SALUDA: Turno = ['camila', '¡Hola! ¿En qué te puedo ayudar?'];
const EXPLICA: Turno = ['camila', 'Te explico cómo se hace.'];

describe('C-CAMILA-AUDITOR · contarlo por primera vez no es «sigue igual»', () => {
  it.each<[string, readonly Turno[]]>([
    ['tras un saludo', [['persona', 'Hola'], SALUDA, ['persona', 'La app no me deja trabajar']]],
    [
      'tras avisar que tiene un problema',
      [
        ['persona', 'Amiga, soy conductor nuevo y tengo un problema'],
        ['camila', '¿Qué te está pasando?'],
        ['persona', 'La aplicación no me deja trabajar'],
      ],
    ],
    ['tras un saludo, «no pude»', [['persona', 'Hola'], SALUDA, ['persona', 'No pude entrar']]],
    [
      'tras una pregunta',
      [
        ['persona', '¿Cómo hago para ser conductor?'],
        EXPLICA,
        ['persona', 'Ya la bajé pero no me deja ingresar'],
      ],
    ],
    [
      'tras quejarse de otra cosa',
      [
        ['persona', 'No me aparece mi recarga'],
        EXPLICA,
        ['persona', 'La aplicación no está activa todavía'],
      ],
    ],
  ])('%s: no se sabe', async (_, turnos) => {
    expect(await charla(turnos)).toMatchObject({ estado: 'sin_evidencia', depende: '' });
  });

  it.each<[string, readonly Turno[]]>([
    [
      'ya se había quejado de lo mismo',
      [['persona', 'La app no abre'], EXPLICA, ['persona', 'No me deja abrir la app']],
    ],
    ['probó y no pudo', [['persona', '¿Cómo cambio la foto?'], EXPLICA, ['persona', 'No pude']]],
    [
      'preguntó cómo se hacía eso mismo',
      [['persona', '¿Cómo recargo mi saldo?'], EXPLICA, ['persona', 'No me deja recargar']],
    ],
    ['lo dice', [['persona', 'Hola'], SALUDA, ['persona', 'Sigo con el mismo problema']]],
    [
      'aunque antes conteste otra cosa',
      [
        ['persona', 'La app no abre'],
        EXPLICA,
        ['persona', 'Android'],
        EXPLICA,
        ['persona', 'La app no funciona'],
      ],
    ],
  ])('%s: «Fallido»', async (_, turnos) => {
    expect(await charla(turnos)).toMatchObject({ estado: 'fallido', razon: 'dice_que_sigue' });
  });
});
