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

  it('si le acaban de preguntar si se resolvió, un «no» con el problema nombrado cuenta siempre', async () => {
    const conDuda = (texto: string) =>
      charla([
        ['persona', 'Tengo un problema para conectarme'],
        ['camila', 'Cierra la app y vuelve a abrirla. ¿Te funcionó?'],
        ['persona', texto],
      ]);
    for (const texto of [
      'No',
      'No, no pude',
      'No, no funciona',
      'No, no me deja',
      'Todavía no me puedo conectar',
    ])
      expect(await conDuda(texto), texto).toMatchObject({
        estado: 'fallido',
        razon: 'dice_que_sigue',
      });
    expect(await conDuda('¿Y si no me deja?')).toMatchObject({ estado: 'sin_evidencia' });
  });

  it('pedir que quiere hacer algo es como preguntarlo; pedir ayuda, no', async () => {
    const luego = (antes: string) =>
      charla([['persona', antes], EXPLICA, ['persona', 'No me deja']]);
    for (const antes of ['Quiero conectarme', 'Necesito cambiar la foto'])
      expect(await luego(antes), antes).toMatchObject({ estado: 'fallido' });
    expect(await luego('Necesito ayuda')).toMatchObject({ estado: 'sin_evidencia' });
  });
});

describe('C-CAMILA-AUDITOR · ni anunciar un problema ni decir que sí funcionó es «sigue igual»', () => {
  it.each([
    'Quiero reportar un problema',
    'Necesito poner una queja',
    'Quiero comentarles algo',
    'Necesito una respuesta',
    'Quiero contactar a alguien',
    'I want to report a problem',
    '¿Me pueden ayudar?',
    'Hola, ¿cómo están? Les escribo por la app',
    'Tengo un problema cuando abro la app',
    'Tengo un problema con la recarga, ¿me ayudan?',
  ])('anuncia y después lo cuenta por primera vez: %s', async (antes) => {
    expect(
      await charla([
        ['persona', antes],
        ['camila', '¿Qué te pasa?'],
        ['persona', 'La aplicación no me deja trabajar'],
      ]),
    ).toMatchObject({ estado: 'sin_evidencia' });
  });

  it.each([
    'Sí funcionó, pero ahora no me deja cambiar la foto',
    'Ya me funcionó, pero no me deja cambiar la foto',
    'No, ya pude, pero no me deja cambiar la foto',
    'Sí, ya funcionó, antes no me dejaba',
    'Aún no he revisado, ahorita veo si me puedo conectar',
  ])('le preguntan si le funcionó y contesta otra cosa: %s', async (texto) => {
    const a = await charla([
      ['persona', 'No me puedo conectar'],
      ['camila', 'Cierra la app y vuelve a abrirla. ¿Te funcionó?'],
      ['persona', texto],
    ]);
    expect(a?.razon).not.toBe('dice_que_sigue');
  });

  it.each(['Como recargo mi saldo', '¿Puedo subir la licencia aquí?', 'Quiero recargar'])(
    'preguntar por algo de la app y volver con que no le deja sí cuenta: %s',
    async (antes) => {
      expect(await charla([['persona', antes], EXPLICA, ['persona', 'No me deja']])).toMatchObject({
        estado: 'fallido',
      });
    },
  );
});

// Los cinco que Gerencia leyó y decidió en la primera muestra real (27 dic 2026), con otras palabras.
describe('C-CAMILA-AUDITOR · los cinco que decidió Gerencia', () => {
  it.each<[string, string, readonly Turno[]]>([
    [
      '4 · lo dice con esas palabras, aunque la queja anterior no se vea',
      'fallido',
      [
        ['persona', '(mandó una foto)'],
        ['camila', 'Ya tengo tus documentos.'],
        ['persona', 'Buenos días, sigo con el mismo problema del mapa'],
        ['camila', 'Eso ya lo tiene el equipo.'],
        ['persona', 'Ok gracias'],
      ],
    ],
    [
      '5 · pregunta si la app ya está activa',
      'sin_evidencia',
      [
        ['persona', 'Me falta mandar el título de la moto, ¿me ayudan?'],
        ['camila', 'Está en «Mis datos y vehículo».'],
        ['persona', 'Ya estoy activo pero la aplicación no está activa todavía, ¿o sí?'],
      ],
    ],
    [
      '9 · anuncia un problema y después lo cuenta',
      'sin_evidencia',
      [
        ['persona', 'Hola'],
        SALUDA,
        ['persona', 'Soy conductor nuevo y tengo un problema'],
        ['camila', '¿Qué te está pasando?'],
        ['persona', 'Hice una carrera y ahora la aplicación no me deja trabajar'],
      ],
    ],
    [
      '10 · lo cuenta tras un saludo',
      'sin_evidencia',
      [['persona', 'Buenas'], SALUDA, ['persona', 'No me deja recargar sin código']],
    ],
    [
      '11 · pregunta por una cosa y falla otra',
      'sin_evidencia',
      [
        ['persona', 'Buenos días, ¿cómo hago para ser conductor?'],
        EXPLICA,
        ['persona', 'Ya la tengo pero no me deja ingresar'],
      ],
    ],
  ])('%s: %s', async (_, estado, turnos) => {
    expect(await charla(turnos)).toMatchObject({ estado });
  });
});
