import { createHmac } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mundo } from '../pruebas/ayuda';
import { olvidarErrorSmsMasivo } from '../smsMasivo';
import { olvidarNumeroOficial } from '../whatsapp';
import { codigoDelMensaje } from '../verificarWhatsapp';

/**
 * C-CODIGO-LLEGA (6 dic 2026, urgente de Richard) — todos los países.
 * «Verificar por WhatsApp»: la persona nos manda «Mi código Divoox: X» desde el número de su cuenta y
 * el celular queda confirmado, sin depender de que nuestro código le llegue. «Un número, una cuenta»
 * por los dos caminos. El error real del SMS queda guardado. Meta, Twilio y SMS Masivo van SIMULADOS.
 */
const SECRETO = 'secreto-de-la-app-de-prueba';
const OFICIAL = '13135550100';
const ENV = {
  TWILIO_ACCOUNT_SID: 'ACprueba0000000000000000000000000',
  TWILIO_AUTH_TOKEN: 'token-de-prueba-largo-123',
  TWILIO_FROM: '+13055550000',
  META_WHATSAPP_TOKEN: 'token-meta-de-prueba',
  META_WHATSAPP_PHONE_ID: '1000000000000001',
  META_APP_SECRET: SECRETO,
  WHATSAPP_NUMERO_OFICIAL: OFICIAL,
  WHATSAPP_HUELLA_SECRETO: 'huella-de-prueba-'.repeat(3),
  GEMINI_API_KEY: undefined,
};

type Salida = { para: string; texto: string };
function simular() {
  const wa: Salida[] = [];
  const sms: Salida[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const u = String(url);
    if (u.includes('graph.facebook.com') && init?.method === 'POST') {
      const b = JSON.parse(String(init.body)) as { to: string; text?: { body: string } };
      wa.push({ para: b.to, texto: b.text?.body ?? '' });
      return new Response(JSON.stringify({ messages: [{ id: `wamid.sale${wa.length}` }] }));
    }
    if (u.includes('api.twilio.com')) {
      const b = new URLSearchParams(String(init?.body));
      sms.push({ para: b.get('To') ?? '', texto: b.get('Body') ?? '' });
      return new Response(JSON.stringify({ sid: `SM${sms.length}` }));
    }
    return new Response('{}');
  });
  return { wa, sms };
}
afterEach(() => {
  vi.unstubAllGlobals();
  olvidarNumeroOficial();
  olvidarErrorSmsMasivo();
});

type Mundo = ReturnType<typeof mundo>;
async function registrar(m: Mundo, telefono: string, rol: 'cliente' | 'repartidor' = 'cliente') {
  const r = await m.llamar('POST', '/datos/cuentas/registro', {
    nombre: 'Persona Nueva',
    correo: `nueva-${Math.random().toString(36).slice(2)}@ejemplo.com`,
    clave: 'clave-segura-1',
    rol,
    idioma: 'es',
    telefono,
    verificaTelefono: true,
  });
  expect(r.estado).toBe(201);
  return { token: r.datos.token as string, id: r.datos.usuario.id as string };
}

let n = 0;
function entra(m: Mundo, desde: string, texto: string, id = `wamid.entra${++n}`) {
  const cuerpo = JSON.stringify({
    object: 'whatsapp_business_account',
    entry: [
      {
        changes: [
          {
            field: 'messages',
            value: {
              messaging_product: 'whatsapp',
              contacts: [{ profile: { name: 'Persona' }, wa_id: desde }],
              messages: [
                { id, from: desde, timestamp: '1764100000', type: 'text', text: { body: texto } },
              ],
            },
          },
        ],
      },
    ],
  });
  return m.crudo('/datos/whatsapp/aviso', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-hub-signature-256': `sha256=${createHmac('sha256', SECRETO).update(cuerpo).digest('hex')}`,
    },
    body: cuerpo,
  });
}

const verificado = async (m: Mundo, id: string) =>
  Boolean(
    (
      await m.DB.prepare('SELECT telefono_verificado_en AS v FROM usuarios WHERE id = ?')
        .bind(id)
        .first<{ v: string | null }>()
    )?.v,
  );

async function pedirWa(m: Mundo, token: string) {
  const r = await m.llamar('POST', '/datos/cuentas/telefono/whatsapp', {}, token);
  expect(r.estado).toBe(200);
  return r.datos as { codigo: string; numero: string; texto: string; enlace: string };
}

describe('C-CODIGO-LLEGA · «Verificar por WhatsApp»', () => {
  it('reconoce el mensaje con o sin acentos y no confunde otros mensajes', () => {
    expect(codigoDelMensaje('Mi código Divoox: 48213')).toBe('48213');
    expect(codigoDelMensaje('mi codigo divoox 48213')).toBe('48213');
    expect(codigoDelMensaje('My Divoox code: 48213')).toBe('48213');
    expect(codigoDelMensaje('Hola, no me llega el código')).toBeNull();
    expect(codigoDelMensaje('Mi código Divoox: 48213 y 99999')).toBeNull();
    expect(codigoDelMensaje('Mi pedido 48213')).toBeNull();
  });

  it('entra «Mi código Divoox: X» desde el número de la cuenta: queda verificado, la puerta se cierra y el bot contesta', async () => {
    const s = simular();
    const m = mundo(ENV);
    const cli = await registrar(m, '+13055559876');
    const p = await m.llamar('GET', '/datos/cuentas/telefono', undefined, cli.token);
    expect(p.datos.puerta).toMatchObject({ motivo: 'registro', whatsappVerificar: true });
    const w = await pedirWa(m, cli.token);
    expect(w.numero).toBe(OFICIAL);
    expect(w.codigo).toMatch(/^\d{5}$/);
    expect(w.texto).toBe(`Mi código Divoox: ${w.codigo}`);
    expect(w.enlace).toBe(`https://wa.me/${OFICIAL}?text=${encodeURIComponent(w.texto)}`);
    const r = await entra(m, '13055559876', w.texto);
    expect(r.status).toBe(200);
    expect(await verificado(m, cli.id)).toBe(true);
    const despues = await m.llamar('GET', '/datos/cuentas/telefono', undefined, cli.token);
    expect(despues.datos.puerta).toBeNull();
    expect(s.wa.at(-1)).toEqual({
      para: '13055559876',
      texto: '¡Listo, tu celular quedó verificado! Ya puedes volver a la app de Divoox.',
    });
    // El código no queda escrito en el hilo de soporte.
    const hilo = await m.DB.prepare(
      "SELECT texto FROM camila_mensajes WHERE canal = 'whatsapp' AND texto LIKE '%Divoox:%'",
    ).all<{ texto: string }>();
    expect(hilo.results.map((x) => x.texto).join(' ')).not.toContain(w.codigo);
  });

  it('desde OTRO número no verifica, y la respuesta no dice de quién es la cuenta', async () => {
    const s = simular();
    const m = mundo(ENV);
    const cli = await registrar(m, '+13055559876');
    const w = await pedirWa(m, cli.token);
    await entra(m, '13055551111', w.texto);
    expect(await verificado(m, cli.id)).toBe(false);
    const respuesta = s.wa.at(-1)!;
    expect(respuesta.para).toBe('13055551111');
    expect(respuesta.texto).toMatch(/No pudimos verificar tu celular/);
    expect(respuesta.texto).not.toMatch(/9876|Persona/);
  });

  it('con el código vencido no verifica', async () => {
    simular();
    const m = mundo(ENV);
    const cli = await registrar(m, '+13055559876');
    const w = await pedirWa(m, cli.token);
    await m.DB.prepare(
      "UPDATE codigos_telefono SET wa_creado_en = datetime('now', '-31 minutes') WHERE usuario_id = ?",
    )
      .bind(cli.id)
      .run();
    await entra(m, '13055559876', w.texto);
    expect(await verificado(m, cli.id)).toBe(false);
  });

  it('el mismo mensaje dos veces no duplica: un solo «verificado» y la segunda vez también contesta que sí', async () => {
    const s = simular();
    const m = mundo(ENV);
    const cli = await registrar(m, '+13055559876');
    const w = await pedirWa(m, cli.token);
    await entra(m, '13055559876', w.texto, 'wamid.mismo');
    const primera = await m.DB.prepare(
      'SELECT telefono_verificado_en AS v FROM usuarios WHERE id = ?',
    )
      .bind(cli.id)
      .first<{ v: string }>();
    // El reintento de Meta (mismo id) no hace nada; el reenvío de la persona (otro id) contesta «listo».
    await entra(m, '13055559876', w.texto, 'wamid.mismo');
    await entra(m, '13055559876', w.texto);
    const segunda = await m.DB.prepare(
      'SELECT telefono_verificado_en AS v FROM usuarios WHERE id = ?',
    )
      .bind(cli.id)
      .first<{ v: string }>();
    expect(segunda?.v).toBe(primera?.v);
    const respuestas = s.wa.filter((x) => x.para === '13055559876');
    expect(respuestas).toHaveLength(2);
    expect(respuestas.every((x) => x.texto.startsWith('¡Listo'))).toBe(true);
  });

  it('una cuenta en inglés recibe la respuesta en inglés', async () => {
    const s = simular();
    const m = mundo(ENV);
    const cli = await registrar(m, '+13055559876');
    await m.DB.prepare("UPDATE usuarios SET idioma = 'en' WHERE id = ?").bind(cli.id).run();
    await m.DB.prepare("UPDATE camila_personas SET idioma = 'en' WHERE usuario_id = ?")
      .bind(cli.id)
      .run();
    const w = await pedirWa(m, cli.token);
    await entra(m, '13055559876', `My Divoox code: ${w.codigo}`);
    expect(await verificado(m, cli.id)).toBe(true);
    expect(s.wa.at(-1)!.texto).toBe(
      'Done, your phone number is verified! You can go back to the Divoox app.',
    );
  });

  it('topes: diez fallos del mismo número en el día y el resto se rechaza sin mirar códigos', async () => {
    const s = simular();
    const m = mundo(ENV);
    const cli = await registrar(m, '+13055559876');
    const w = await pedirWa(m, cli.token);
    for (let i = 0; i < 10; i++) await entra(m, '13055559876', 'Mi código Divoox: 11111');
    await entra(m, '13055559876', w.texto);
    expect(await verificado(m, cli.id)).toBe(false);
    expect(s.wa.at(-1)!.texto).toMatch(/demasiados intentos/);
  });
});

describe('C-CODIGO-LLEGA · un número, una cuenta', () => {
  async function dosCuentas() {
    const s = simular();
    const m = mundo(ENV);
    const primera = await registrar(m, '+13055559876');
    const segunda = await registrar(m, '+13055554444');
    // La primera ya confirmó el número; la segunda quedó con el MISMO número (cuenta de antes, o un
    // cambio por soporte): no puede confirmarlo.
    await m.DB.prepare("UPDATE usuarios SET telefono_verificado_en = datetime('now') WHERE id = ?")
      .bind(primera.id)
      .run();
    await m.DB.prepare(
      "UPDATE usuarios SET telefono = '+13055559876', telefono_canonico = '13055559876' WHERE id = ?",
    )
      .bind(segunda.id)
      .run();
    return { s, m, primera, segunda };
  }

  it('por código: ni se manda ni se confirma, con el mensaje claro', async () => {
    const { s, m, segunda } = await dosCuentas();
    const envio = await m.llamar('POST', '/datos/cuentas/telefono/codigo', {}, segunda.token);
    expect(envio.estado).toBe(409);
    // (La prueba pide en inglés: el mismo mensaje, traducido.)
    expect(envio.datos.error).toBe(
      'This number is already confirmed on another Divoox account. Sign in with that account or contact Support.',
    );
    expect(s.sms).toHaveLength(0);
    // Aunque tuviera un código de antes (pedido antes de que la otra lo confirmara), no confirma.
    await m.DB.prepare(
      "UPDATE usuarios SET telefono_verificado_en = NULL WHERE telefono_canonico = '13055559876' AND id != ?",
    )
      .bind(segunda.id)
      .run();
    const ok = await m.llamar('POST', '/datos/cuentas/telefono/codigo', {}, segunda.token);
    expect(ok.estado).toBe(200);
    await m.DB.prepare(
      "UPDATE usuarios SET telefono_verificado_en = datetime('now') WHERE telefono_canonico = '13055559876' AND id != ?",
    )
      .bind(segunda.id)
      .run();
    const codigo = /(\d{6})/.exec(s.sms.at(-1)!.texto)![1]!;
    const v = await m.llamar(
      'POST',
      '/datos/cuentas/telefono/verificar',
      { codigo },
      segunda.token,
    );
    expect(v.estado).toBe(409);
    expect(v.datos.error).toMatch(/already confirmed on another Divoox account/);
    expect(await verificado(m, segunda.id)).toBe(false);
  });

  it('por «Verificar por WhatsApp»: el bot contesta lo mismo y no confirma', async () => {
    const { s, m, primera, segunda } = await dosCuentas();
    // Pedido el código antes de que la otra cuenta lo confirmara.
    await m.DB.prepare('UPDATE usuarios SET telefono_verificado_en = NULL WHERE id = ?')
      .bind(primera.id)
      .run();
    const w = await pedirWa(m, segunda.token);
    await m.DB.prepare("UPDATE usuarios SET telefono_verificado_en = datetime('now') WHERE id = ?")
      .bind(primera.id)
      .run();
    await entra(m, '13055559876', w.texto);
    expect(await verificado(m, segunda.id)).toBe(false);
    expect(s.wa.at(-1)!.texto).toBe(
      'Este número ya está confirmado en otra cuenta de Divoox. Entra con esa cuenta o escribe a Soporte.',
    );
    // Y pedir otro código por WhatsApp tampoco se puede.
    const otra = await m.llamar('POST', '/datos/cuentas/telefono/whatsapp', {}, segunda.token);
    expect(otra.estado).toBe(409);
  });
});

describe('C-CODIGO-LLEGA · el error real del SMS queda guardado', () => {
  const VE = {
    SMSMASIVO_API_KEY: 'llave-de-prueba-larga-0000',
    SMSMASIVO_ENCENDIDO: 'si',
  };
  async function fallaCon(respuesta: () => Response) {
    vi.stubGlobal('fetch', async (url: string) =>
      String(url).includes('smsmasivovenezuela.com') ? respuesta() : new Response('{}'),
    );
    const m = mundo(VE);
    const rep = await registrar(m, '+584121234567', 'repartidor');
    await m.llamar('POST', '/datos/cuentas/telefono/codigo', {}, rep.token);
    return (await m.DB.prepare(
      "SELECT estado, entrega_error FROM sms_enviados WHERE proveedor = 'smsmasivo' ORDER BY rowid DESC LIMIT 1",
    ).first<{ estado: string; entrega_error: string | null }>())!;
  }

  it('el mensaje del proveedor (no solo su código) queda en la fila, sin el número', async () => {
    const f = await fallaCon(
      () =>
        new Response(
          JSON.stringify({
            success: false,
            message: 'Saldo insuficiente para enviar a +584121234567',
          }),
          { status: 402 },
        ),
    );
    expect(f.estado).toBe('error');
    expect(f.entrega_error).toMatch(
      /smsmasivo: SMS Masivo Venezuela respondió 402: Saldo insuficiente/,
    );
    expect(f.entrega_error).not.toMatch(/4121234567/);
  });

  it('una lista de errores o una página que no es JSON también deja su causa', async () => {
    const lista = await fallaCon(
      () =>
        new Response(JSON.stringify({ errors: [{ message: 'El campo to no es válido' }] }), {
          status: 422,
        }),
    );
    expect(lista.entrega_error).toMatch(/El campo to no es válido/);
    olvidarErrorSmsMasivo();
    const pagina = await fallaCon(() => new Response('Bad Gateway', { status: 502 }));
    expect(pagina.entrega_error).toMatch(/502: Bad Gateway/);
  });
});

describe('C-CODIGO-LLEGA · el enlace para verificar y el envío a todos', () => {
  type Llamada = { para: string; plantilla: string; boton: string | null };
  function simularMetaPlantillas(responder: () => Response) {
    const llamadas: Llamada[] = [];
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      if (String(url).includes('graph.facebook.com') && init?.method === 'POST') {
        const b = JSON.parse(String(init.body)) as {
          to: string;
          template?: {
            name: string;
            components: { type: string; parameters: { text?: string }[] }[];
          };
        };
        llamadas.push({
          para: b.to,
          plantilla: b.template?.name ?? '',
          boton:
            b.template?.components.find((x) => x.type === 'button')?.parameters[0]?.text ?? null,
        });
        return responder();
      }
      return new Response('{}');
    });
    return llamadas;
  }
  const aprobada = async (m: Mundo) => {
    const { guardarEstadoPlantilla } = await import('../whatsappFalta');
    for (const idioma of ['es', 'en_US'])
      await guardarEstadoPlantilla(m.DB, 'divoox_verificar_celular', idioma, {
        estado: 'APPROVED',
        categoria: 'UTILITY',
        motivo: null,
        fuente: 'equipo',
      });
  };
  async function conGente(cuantos: number) {
    const m = mundo(ENV);
    const admin = await m.cuenta('admin', 'Equipo Ejemplo');
    const ids: string[] = [];
    for (let i = 0; i < cuantos; i++)
      ids.push((await registrar(m, `+1305555${String(1000 + i)}`)).id);
    await aprobada(m);
    return { m, admin, ids };
  }

  it('a una persona: sale la plantilla con el botón a la app del cliente y queda en su registro', async () => {
    const llamadas = simularMetaPlantillas(
      () => new Response(JSON.stringify({ messages: [{ id: 'wamid.enlace1' }] })),
    );
    const { m, admin, ids } = await conGente(1);
    const r = await m.llamar(
      'POST',
      `/datos/admin/usuarios/${ids[0]}/telefono/enlace`,
      {},
      admin.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(llamadas).toEqual([
      { para: '13055551000', plantilla: 'divoox_verificar_celular', boton: 'app' },
    ]);
    // Dos veces en 24 horas, no.
    const otra = await m.llamar(
      'POST',
      `/datos/admin/usuarios/${ids[0]}/telefono/enlace`,
      {},
      admin.token,
    );
    expect(otra.estado).toBe(429);
    expect(llamadas).toHaveLength(1);
  });

  it('C-PLANTILLA-UTILITY: si Meta pasó verificar_celular a MARKETING, sale confirmar_cuenta (UTILIDAD); si ninguna sirve, nada', async () => {
    const llamadas = simularMetaPlantillas(
      () => new Response(JSON.stringify({ messages: [{ id: 'wamid.enlace2' }] })),
    );
    const { m, admin, ids } = await conGente(2);
    const { guardarEstadoPlantilla } = await import('../whatsappFalta');
    const poner = (nombre: string, categoria: string) =>
      guardarEstadoPlantilla(m.DB, nombre, 'es', {
        estado: 'APPROVED',
        categoria,
        motivo: null,
        fuente: 'equipo',
      });
    await poner('divoox_verificar_celular', 'MARKETING');
    // Sin el reemplazo aprobado, no sale nada como marketing.
    const sin = await m.llamar(
      'POST',
      `/datos/admin/usuarios/${ids[0]}/telefono/enlace`,
      {},
      admin.token,
    );
    expect(sin.estado).not.toBe(200);
    expect(llamadas).toEqual([]);
    await poner('divoox_confirmar_cuenta', 'UTILITY');
    const r = await m.llamar(
      'POST',
      `/datos/admin/usuarios/${ids[1]}/telefono/enlace`,
      {},
      admin.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(llamadas).toEqual([
      { para: '13055551001', plantilla: 'divoox_confirmar_cuenta', boton: 'app' },
    ]);
  });

  it('«Celular sin verificar» en Clientes deja solo a esos, con el mismo número que el contador', async () => {
    simularMetaPlantillas(() => new Response('{}'));
    const { m, admin, ids } = await conGente(2);
    await m.DB.prepare("UPDATE usuarios SET telefono_verificado_en = datetime('now') WHERE id = ?")
      .bind(ids[0])
      .run();
    const lista = await m.llamar(
      'GET',
      '/datos/admin/clientes?cuentas=todas&celular=sin_verificar',
      undefined,
      admin.token,
    );
    expect(lista.estado).toBe(200);
    const vistos = (lista.datos.clientes as { id: string }[]).map((c) => c.id);
    expect(vistos).toContain(ids[1]);
    expect(vistos).not.toContain(ids[0]);
    const estado = await m.llamar('GET', '/datos/admin/verificar-celular', undefined, admin.token);
    expect(estado.datos.sinVerificar.cliente).toBe(vistos.length);
  });

  it('el interruptor APAGADO (de fábrica) impide el envío a todos, aunque se confirme', async () => {
    const llamadas = simularMetaPlantillas(
      () => new Response(JSON.stringify({ messages: [{ id: 'wamid.x' }] })),
    );
    const { m, admin } = await conGente(3);
    const estado = await m.llamar('GET', '/datos/admin/verificar-celular', undefined, admin.token);
    expect(estado.datos.ajustes.encendido).toBe(false);
    expect(estado.datos.sinVerificar.cliente).toBeGreaterThanOrEqual(3);
    const r = await m.llamar(
      'POST',
      '/datos/admin/verificar-celular/tanda',
      { rol: 'cliente', confirmar: true },
      admin.token,
    );
    expect(r.estado).toBe(409);
    const { vueltaTandaVerificar } = await import('../verificarCelularEnlace');
    await vueltaTandaVerificar({ DB: m.DB, ...ENV } as never, m.DB);
    expect(llamadas).toHaveLength(0);
  });

  it('la tanda manda poco a poco, se frena sola con muchos fallidos y se apaga si apagan el interruptor', async () => {
    let falla = false;
    const llamadas = simularMetaPlantillas(() =>
      falla
        ? new Response(JSON.stringify({ error: { code: 131026, message: 'undeliverable' } }), {
            status: 400,
          })
        : new Response(JSON.stringify({ messages: [{ id: `wamid.t${Math.random()}` }] })),
    );
    const { m, admin } = await conGente(12);
    const ajustes = {
      encendido: true,
      porMinuto: 3,
      topeDia: 100,
      maxFallidosPct: 15,
      minMuestra: 5,
    };
    expect(
      (await m.llamar('PUT', '/datos/admin/verificar-celular/ajustes', ajustes, admin.token))
        .estado,
    ).toBe(200);
    // Sin la confirmación explícita, no empieza.
    const sin = await m.llamar(
      'POST',
      '/datos/admin/verificar-celular/tanda',
      { rol: 'cliente', confirmar: false },
      admin.token,
    );
    expect(sin.estado).toBe(422);
    const t = await m.llamar(
      'POST',
      '/datos/admin/verificar-celular/tanda',
      { rol: 'cliente', confirmar: true },
      admin.token,
    );
    expect(t.estado).toBe(201);
    const { vueltaTandaVerificar } = await import('../verificarCelularEnlace');
    const env = { DB: m.DB, ...ENV } as never;
    await vueltaTandaVerificar(env, m.DB);
    expect(llamadas).toHaveLength(3); // El tope por minuto.
    falla = true;
    await vueltaTandaVerificar(env, m.DB);
    await vueltaTandaVerificar(env, m.DB);
    // 3 bien y 6 fallidos: más del 15 %. La vuelta siguiente la frena sin mandar nada.
    const antes = llamadas.length;
    await vueltaTandaVerificar(env, m.DB);
    expect(llamadas.length).toBe(antes);
    const e = await m.llamar('GET', '/datos/admin/verificar-celular', undefined, admin.token);
    expect(e.datos.tanda).toMatchObject({ estado: 'frenada', motivo: 'muchos_fallidos' });
    expect(e.datos.registro.length).toBeGreaterThan(0);
  });

  it('el aviso de Meta de calidad baja frena la tanda', async () => {
    const llamadas = simularMetaPlantillas(
      () => new Response(JSON.stringify({ messages: [{ id: `wamid.q${Math.random()}` }] })),
    );
    const { m, admin } = await conGente(4);
    await m.llamar(
      'PUT',
      '/datos/admin/verificar-celular/ajustes',
      { encendido: true, porMinuto: 2, topeDia: 100, maxFallidosPct: 15, minMuestra: 5 },
      admin.token,
    );
    await m.llamar(
      'POST',
      '/datos/admin/verificar-celular/tanda',
      { rol: 'cliente', confirmar: true },
      admin.token,
    );
    const cuerpo = JSON.stringify({
      entry: [
        {
          changes: [
            {
              field: 'phone_number_quality_update',
              value: { event: 'FLAGGED', current_limit: 'TIER_250' },
            },
          ],
        },
      ],
    });
    await m.crudo('/datos/whatsapp/aviso', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-hub-signature-256': `sha256=${createHmac('sha256', SECRETO).update(cuerpo).digest('hex')}`,
      },
      body: cuerpo,
    });
    const { vueltaTandaVerificar } = await import('../verificarCelularEnlace');
    await vueltaTandaVerificar({ DB: m.DB, ...ENV } as never, m.DB);
    expect(llamadas).toHaveLength(0);
    const e = await m.llamar('GET', '/datos/admin/verificar-celular', undefined, admin.token);
    expect(e.datos.tanda).toMatchObject({ estado: 'frenada', motivo: 'calidad_baja' });
  });
});
