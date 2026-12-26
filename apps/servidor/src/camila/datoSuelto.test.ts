import { afterEach, describe, expect, it } from 'vitest';
import { usarTransporteCorreo } from '../correo';
import { mundo } from '../pruebas/ayuda';
import { crearAlmacenPruebas } from '../pruebas/r2';
import { leerDatoSuelto } from './datoSuelto';
import { type LlamadaModelo, usarModeloCamila } from './modelo';

/**
 * C-CAMILA-DATO-SUELTO (1 dic 2026, Richard) — todos los países. Un conductor contestó el correo de
 * Camila («tu correo sigue sin confirmar») solo con su número, y Camila le dio la frase genérica.
 * Ahora un dato suelto se entiende sin IA: su cuenta, en qué va y lo que falte, otra vez.
 */
afterEach(() => {
  usarModeloCamila(null);
  usarTransporteCorreo(null);
});

describe('leerDatoSuelto', () => {
  it('reconoce un número, un correo y un código sueltos', () => {
    expect(leerDatoSuelto('04247568871')).toEqual({ tipo: 'telefono', valor: '04247568871' });
    expect(leerDatoSuelto('Mi número es +1 (305) 555-0199')).toEqual({
      tipo: 'telefono',
      valor: '13055550199',
    });
    expect(leerDatoSuelto('persona@ejemplo.com')).toEqual({
      tipo: 'correo',
      valor: 'persona@ejemplo.com',
    });
    expect(leerDatoSuelto('mi correo: Persona@Ejemplo.com')?.tipo).toBe('correo');
    expect(leerDatoSuelto('482913')).toEqual({ tipo: 'codigo', valor: '482913' });
  });
  it('una pregunta o una frase no es un dato suelto', () => {
    expect(leerDatoSuelto('¿Cómo cambio mi dirección de entrega?')).toBeNull();
    expect(leerDatoSuelto('Es para el pedido de hoy, mi correo es paula@ejemplo.com')).toBeNull();
    expect(leerDatoSuelto('Pedido 12')).toBeNull();
    expect(leerDatoSuelto('')).toBeNull();
  });
});

async function escenario() {
  const correos: string[] = [];
  usarTransporteCorreo(
    async (_url, init) => {
      correos.push(String(init?.body ?? ''));
      return new Response(JSON.stringify({ success: true, message_id: 'm' }));
    },
    { omitirDePrueba: false },
  );
  const llamadas: Parameters<LlamadaModelo>[1][] = [];
  usarModeloCamila(async (_env, p) => {
    llamadas.push(p);
    return { partes: [{ text: 'Respuesta del modelo de prueba.' }], entrada: 10, salida: 10 };
  });
  const m = mundo({
    BUCKET: crearAlmacenPruebas().bucket,
    ADMIN_CORREOS: 'equipo@windoce.com',
    DEEPSEEK_API_KEY: 'llave-de-prueba-de-gemini-1234',
    YAD_TOKEN: 'token-de-prueba',
  });
  const cuenta = await m.cuenta('repartidor', 'Luis Ejemplo');
  await m.DB.prepare(
    "UPDATE usuarios SET correo = 'luis.conductor@correo.dvx', correo_confirmado_en = NULL, telefono = '+13055550199', telefono_canonico = '13055550199', telefono_verificado_en = NULL WHERE id = ?",
  )
    .bind(cuenta.id)
    .run();
  // El correo del registro salió hace días (como el del conductor del 21 nov).
  await m.DB.prepare(
    "UPDATE confirmaciones SET creada_en = datetime('now', '-9 days') WHERE usuario_id = ?",
  )
    .bind(cuenta.id)
    .run();
  const decir = (texto: string) =>
    m.llamar('POST', '/datos/camila/mensaje', { texto, canal: 'app' }, cuenta.token);
  return { m, cuenta, decir, correos, llamadas };
}

describe('C-CAMILA-DATO-SUELTO: un dato suelto se entiende, sin IA y sin la frase genérica', () => {
  it('contesta con su número: ubica su cuenta, dice en qué va y reenvía la confirmación del correo', async () => {
    const e = await escenario();
    const antes = e.correos.length;
    const r = await e.decir('3055550199');
    expect(r.estado).toBe(200);
    const texto = String(r.datos.respuesta);
    expect(texto).toMatch(/Ya ubiqué tu cuenta/);
    expect(texto).toMatch(/Ese es el número de celular de tu cuenta/);
    expect(texto).toMatch(/Te acabo de reenviar el correo de confirmación/);
    expect(texto).toMatch(/Tu celular: sin confirmar/);
    expect(texto).toMatch(/Tus papeles/);
    expect(texto).not.toMatch(/una persona de nuestro equipo te responderá/i);
    // Sin permiso de IA: nada salió al modelo.
    expect(e.llamadas).toHaveLength(0);
    // El correo de confirmación salió otra vez, con un enlace nuevo.
    expect(e.correos.length).toBeGreaterThan(antes);
    const n = await e.m.DB.prepare('SELECT COUNT(*) AS n FROM confirmaciones WHERE usuario_id = ?')
      .bind(e.cuenta.id)
      .first<{ n: number }>();
    expect(Number(n?.n)).toBeGreaterThanOrEqual(1);
    // Un segundo dato enseguida no vuelve a mandar el correo (una vez cada 10 minutos).
    const enviados = e.correos.length;
    const r2 = await e.decir('3055550199');
    expect(String(r2.datos.respuesta)).toMatch(/hace unos minutos/);
    expect(e.correos.length).toBe(enviados);
  });

  it('C-ENLACE-CORREO-LIGADO: pedírselo a Camila gasta el mismo tope diario del reenvío; alcanzado, no sale otro correo y se dice claro', async () => {
    const e = await escenario();
    // La cuenta ya pidió hoy sus reenvíos (hace más de 10 minutos, para que Camila lo intente).
    for (let i = 0; i < 5; i += 1)
      await e.m.DB.prepare(
        "INSERT INTO confirmaciones (id, usuario_id, expira_en, correo, origen, creada_en) VALUES (?, ?, datetime('now', '+2 days'), 'luis.conductor@correo.dvx', 'reenvio', datetime('now', '-1 hour'))",
      )
        .bind(`tope-${i}`, e.cuenta.id)
        .run();
    const antes = e.correos.length;
    const r = await e.decir('3055550199');
    expect(String(r.datos.respuesta)).toMatch(/Hoy ya te mandé varios correos de confirmación/);
    expect(e.correos.length).toBe(antes);
  });

  it('un número que no es el suyo: no se revela de quién es, solo el final del suyo', async () => {
    const e = await escenario();
    const r = await e.decir('+1 305 555 0142');
    const texto = String(r.datos.respuesta);
    expect(texto).toMatch(/Ese número no es el de tu cuenta/);
    expect(texto).toMatch(/0199/);
    expect(texto).not.toMatch(/3055550199/);
  });

  it('un código suelto: se le dice que no lo comparta', async () => {
    const e = await escenario();
    const r = await e.decir('482913');
    expect(String(r.datos.respuesta)).toMatch(/No compartas un código con nadie/);
  });

  it('con un reporte de fallo a medias, un número es su respuesta: no se toca (revisor, 1 dic)', async () => {
    const e = await escenario();
    const persona = await e.m.DB.prepare('SELECT id FROM camila_personas WHERE usuario_id = ?')
      .bind(e.cuenta.id)
      .first<{ id: string }>();
    // La primera vez abre su conversación; el reporte se cuelga de ella.
    await e.decir('3055550199');
    const pid =
      persona?.id ??
      (
        await e.m.DB.prepare('SELECT id FROM camila_personas WHERE usuario_id = ?')
          .bind(e.cuenta.id)
          .first<{ id: string }>()
      )?.id;
    await e.m.DB.prepare(
      "INSERT INTO camila_reportes_fallo (id, persona_id, tipo, estado, inicial) VALUES ('rf-1', ?, 'app', 'preguntando', 'La app se cierra')",
    )
      .bind(pid)
      .run();
    await e.decir('48375');
    const ultimo = await e.m.DB.prepare(
      "SELECT herramienta FROM camila_mensajes WHERE persona_id = ? AND autor = 'camila' ORDER BY rowid DESC LIMIT 1",
    )
      .bind(pid)
      .first<{ herramienta: string | null }>();
    expect(String(ultimo?.herramienta ?? '')).not.toMatch(/^dato_suelto/);
  });

  it('su número es el suyo aunque la cuenta no tenga la forma normalizada guardada (cuentas de antes)', async () => {
    const e = await escenario();
    await e.m.DB.prepare('UPDATE usuarios SET telefono_canonico = NULL WHERE id = ?')
      .bind(e.cuenta.id)
      .run();
    const r = await e.decir('+1 305 555 0199');
    expect(String(r.datos.respuesta)).toMatch(/Ese es el número de celular de tu cuenta/);
  });
});
