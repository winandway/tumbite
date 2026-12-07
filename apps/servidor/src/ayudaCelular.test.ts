import { afterEach, describe, expect, it } from 'vitest';
import { avisarSaldoSmsAgotado } from './alarmaSaldoSms';
import { pideAyudaCelular } from './ayudaCelular';
import { usarTransporteCorreo } from './correo';
import type { Env } from './env';
import { limpiarRedaccion } from './mejorarRedaccion';
import { mundo } from './pruebas/ayuda';

type Enviado = { to: { address: string }[]; subject: string; text: string };
function buzon() {
  const enviados: Enviado[] = [];
  usarTransporteCorreo(async (_url, init) => {
    enviados.push(JSON.parse(String(init.body)) as Enviado);
    return new Response(JSON.stringify({ success: true, message_id: 'm', rebotados: [] }), {
      status: 200,
    });
  });
  return enviados;
}
const ENV = {
  YAD_TOKEN: 'token-de-prueba-'.padEnd(40, 'x'),
  ADMIN_CORREOS: 'jefe@ejemplo.com',
};
const para = (xs: Enviado[], correo: string) =>
  xs.filter((x) => x.to.some((t) => t.address === correo));
afterEach(() => usarTransporteCorreo(null));

describe('C-CELULAR-RESPUESTA-SOLA', () => {
  it('reconoce lo que la gente escribió de verdad y deja pasar lo demás', () => {
    for (const t of [
      'No puedo confirmar mi celular',
      'No puedo verificar mi nro de teléfono',
      'Certificar mi celular',
      'No me ha llegado el código de invitación',
      'Para poder colocar el código por mensaje pero no llega',
      'I can’t verify my phone number',
    ])
      expect(pideAyudaCelular(t), t).toBe(true);
    for (const t of [
      'No me llega el código de entrega',
      'No me llega el código para cambiar mi contraseña',
      'No me llegan los 5$ de regalo',
      'Quiero confirmar mi pedido',
      '¿Cómo hago para que me llamen para hacer la carrera?',
    ])
      expect(pideAyudaCelular(t), t).toBe(false);
  });

  it('quien escribe con sesión recibe los pasos al momento y el caso queda respondido', async () => {
    const enviados = buzon();
    const m = mundo(ENV);
    const cliente = await m.cuenta('cliente', 'Ana Celular');
    const r = await m.llamar(
      'POST',
      '/datos/quejas',
      { texto: 'No puedo confirmar mi celular' },
      cliente.token,
      { 'x-idioma': 'es' },
    );
    expect(r.estado).toBe(201);
    const caso = (await m.llamar('GET', `/datos/tickets/${String(r.datos.enlace).slice(3)}`)).datos
      .ticket as { estado: string; mensajes: { autor: string; texto: string }[] };
    expect(caso.estado).toBe('respondido');
    expect(caso.mensajes).toHaveLength(2);
    expect(caso.mensajes[1]?.texto).toContain('Verificar por WhatsApp');
    const yo = await m.DB.prepare('SELECT correo FROM usuarios WHERE id = ?')
      .bind(cliente.id)
      .first<{ correo: string }>();
    expect(para(enviados, yo!.correo).at(-1)?.text).toContain('Verificar por WhatsApp');
    expect(para(enviados, 'jefe@ejemplo.com').at(-1)?.text).toContain('Ya se le contestó');
  });

  it('otro problema queda abierto para una persona del equipo', async () => {
    buzon();
    const m = mundo(ENV);
    const cliente = await m.cuenta('cliente');
    const r = await m.llamar(
      'POST',
      '/datos/quejas',
      { texto: 'La app no me deja entrar.' },
      cliente.token,
    );
    const caso = (await m.llamar('GET', `/datos/tickets/${String(r.datos.enlace).slice(3)}`)).datos
      .ticket as { estado: string; mensajes: unknown[] };
    expect(caso.estado).toBe('abierto');
    expect(caso.mensajes).toHaveLength(1);
  });
});

describe('C-ALARMA-SALDO-SMS', () => {
  it('avisa al equipo una sola vez al día, y solo cuando es falta de saldo', async () => {
    const enviados = buzon();
    const m = mundo(ENV);
    const sinSaldo = 'smsmasivo: respondió 422: INSUFFICIENT_BALANCE Saldo insuficiente';
    await avisarSaldoSmsAgotado({ ...m.extra, DB: m.DB } as Env, m.DB, 'smsmasivo: respondió 500');
    expect(enviados).toHaveLength(0);
    await avisarSaldoSmsAgotado({ ...m.extra, DB: m.DB } as Env, m.DB, sinSaldo);
    await avisarSaldoSmsAgotado({ ...m.extra, DB: m.DB } as Env, m.DB, sinSaldo);
    expect(para(enviados, 'jefe@ejemplo.com')).toHaveLength(1);
    expect(enviados[0]?.subject).toContain('saldo');
  });
});

describe('C-MEJORAR-REDACCION', () => {
  it('las notas de la herramienta nunca viajan a la persona', () => {
    const salida = limpiarRedaccion(
      'Hola, la app suena cuando piden un viaje.\n\nSi quieres, puedo adaptar el mensaje según:\n• El tono\nDime cómo te gustaría ajustarlo.',
    );
    expect(salida).toBe('Hola, la app suena cuando piden un viaje.');
    expect(limpiarRedaccion('Si quieres, escríbenos de nuevo.')).toBe(
      'Si quieres, escríbenos de nuevo.',
    );
  });
});
