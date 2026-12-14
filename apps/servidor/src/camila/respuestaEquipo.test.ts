import { afterEach, describe, expect, it, vi } from 'vitest';
import { usarTransporteCorreo } from '../correo';
import { mundo } from '../pruebas/ayuda';
import { textoParaPlantilla } from './respuestaEquipo';

/**
 * C-RESPUESTA-FUERA-DE-VENTANA y C-GERENTE-CAMILA (13 dic 2026, Richard por Gerencia) — todos los
 * países. Comprobado en ROJO: con la persona escribiendo por WhatsApp hace más de 24 horas, la
 * respuesta del equipo quedaba guardada y no salía por ningún lado («fuera_de_ventana»). Ahora sale
 * por el correo de su cuenta (y por la plantilla de WhatsApp cuando Meta la aprueba), y la puerta del
 * gerente lee, contesta y cierra esos hilos.
 */
const SECRETO = 'g'.repeat(48);
afterEach(() => {
  vi.unstubAllGlobals();
  usarTransporteCorreo(null);
});

async function escenario() {
  const m = mundo({ GERENTE_SECRETO: SECRETO, YAD_TOKEN: 'x'.repeat(40) });
  const rep = await m.cuenta('repartidor', 'Rafael Prueba');
  const correo = await m.DB.prepare('SELECT correo FROM usuarios WHERE id = ?')
    .bind(rep.id)
    .first<{ correo: string }>();
  await m.DB.batch([
    // La cuenta nueva ya trae su conversación con Camila: se usa esa, ahora por WhatsApp.
    m.DB.prepare('DELETE FROM camila_personas WHERE usuario_id = ?').bind(rep.id),
    m.DB.prepare(
      `INSERT INTO camila_personas (id, usuario_id, nombre, idioma, canal_ultimo, mensajes, telefono, actualizado_en)
       VALUES ('p-poliza', ?, 'Rafael Prueba', 'es', 'whatsapp', 3, '+584140000001', datetime('now', '-30 hours'))`,
    ).bind(rep.id),
    m.DB.prepare(
      `INSERT INTO camila_mensajes (id, persona_id, canal, autor, texto, creado_en)
       VALUES ('mm1', 'p-poliza', 'whatsapp', 'persona', '¿Qué plan de póliza escojo?', datetime('now', '-30 hours'))`,
    ),
    m.DB.prepare(
      "INSERT INTO camila_casos (id, persona_id, resumen, creado_en) VALUES ('k-poliza', 'p-poliza', 'Póliza', datetime('now', '-30 hours'))",
    ),
  ]);
  const correos: { para: string; texto: string }[] = [];
  usarTransporteCorreo(async (_u, init) => {
    const b = JSON.parse(String(init.body)) as { to: unknown; text?: string };
    correos.push({ para: JSON.stringify(b.to), texto: b.text ?? '' });
    return new Response('{"success":true,"message_id":"m1"}', { status: 200 });
  });
  const puerta = (ruta: string, metodo = 'GET', cuerpo?: unknown) =>
    m.crudo(`/datos/gerente/${ruta}`, {
      method: metodo,
      headers: {
        authorization: `Bearer ${SECRETO}`,
        'content-type': 'application/json',
        'x-quien': 'gerencia',
      },
      ...(cuerpo ? { body: JSON.stringify(cuerpo) } : {}),
    });
  return { m, correos, correo: correo?.correo ?? '', puerta };
}

describe('C-RESPUESTA-FUERA-DE-VENTANA · la respuesta del equipo siempre llega', () => {
  it('la puerta ve el hilo que espera, lo contesta fuera de la ventana por el correo de la cuenta y cierra el caso', async () => {
    const { m, correos, correo, puerta } = await escenario();
    const lista = (await (await puerta('camila/hilos')).json()) as {
      hilos: { id: string; caso: string | null; mensajes: { texto: string }[] }[];
    };
    const h = lista.hilos.find((x) => x.id === 'p-poliza');
    expect(h?.caso).toBe('k-poliza');
    expect(h?.mensajes.at(-1)?.texto).toContain('póliza');

    const r = await puerta('camila/hilos/p-poliza/responder', 'POST', {
      texto: 'Qué plan elegir lo decides tú con tu asesor de seguros.',
      cerrar: true,
    });
    expect(r.status).toBe(200);
    const d = (await r.json()) as { enviado: boolean; por: string[]; plantilla?: string };
    expect(d.enviado).toBe(true);
    expect(d.por).toContain('correo');
    // C-RESPUESTA-MOTIVO-PLANTILLA: escribió por WhatsApp y la plantilla no salió: se dice por qué.
    expect(d.por).not.toContain('plantilla');
    expect(d.plantilla).toBe('sin_meta');
    expect(correos.find((c) => c.para.includes(correo))?.texto).toContain('asesor de seguros');
    // Queda en su conversación como mensaje del equipo, y el caso cerrado.
    const ultimo = await m.DB.prepare(
      "SELECT autor FROM camila_mensajes WHERE persona_id = 'p-poliza' ORDER BY creado_en DESC, rowid DESC LIMIT 1",
    ).first<{ autor: string }>();
    expect(ultimo?.autor).toBe('equipo');
    const quien = await m.DB.prepare(
      "SELECT autor_id FROM camila_mensajes WHERE persona_id = 'p-poliza' AND autor = 'equipo'",
    ).first<{ autor_id: string }>();
    expect(quien?.autor_id).toBe('puerta:gerencia');
    const k = await m.DB.prepare("SELECT estado FROM camila_casos WHERE id = 'k-poliza'").first<{
      estado: string;
    }>();
    expect(k?.estado).toBe('cerrado');
    // Ya no espera a nadie.
    const otra = (await (await puerta('camila/hilos')).json()) as { hilos: { id: string }[] };
    expect(otra.hilos.some((x) => x.id === 'p-poliza')).toBe(false);
  });

  it('sin el secreto la puerta no abre; cerrar un caso cerrado da 404', async () => {
    const { m, puerta } = await escenario();
    expect((await m.crudo('/datos/gerente/camila/hilos', {})).status).toBe(401);
    // Sin decir quién contesta, no contesta.
    const sinQuien = await m.crudo('/datos/gerente/camila/hilos/p-poliza/responder', {
      method: 'POST',
      headers: { authorization: `Bearer ${SECRETO}`, 'content-type': 'application/json' },
      body: JSON.stringify({ texto: 'Hola' }),
    });
    expect(sinQuien.status).toBe(400);
    expect((await puerta('camila/casos/k-poliza/cerrar', 'POST', {})).status).toBe(200);
    expect((await puerta('camila/casos/k-poliza/cerrar', 'POST', {})).status).toBe(404);
  });

  it('con su llave propia puesta, la puerta de Camila solo abre con ella; sin la variable, con la del gerente', async () => {
    const propia = 'c'.repeat(48);
    const m = mundo({ GERENTE_SECRETO: SECRETO, GERENCIA_CAMILA_SECRETO: propia });
    const con = (llave: string) =>
      m.crudo('/datos/gerente/camila/hilos', { headers: { authorization: `Bearer ${llave}` } });
    expect((await con(SECRETO)).status).toBe(401);
    expect((await con(propia)).status).toBe(200);
    // El resto de la puerta sigue con su llave de siempre.
    expect(
      (
        await m.crudo('/datos/gerente/tickets?estado=abiertos', {
          headers: { authorization: `Bearer ${SECRETO}` },
        })
      ).status,
    ).toBe(200);
  });

  it('el texto para la plantilla no lleva saltos de línea ni pasa del tope', () => {
    expect(textoParaPlantilla('Hola\n\nmundo\t ok')).toBe('Hola mundo ok');
    expect(textoParaPlantilla('x'.repeat(2000)).length).toBe(900);
  });
});
