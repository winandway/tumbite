import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import sitio, { MINUTOS_PASE, PASES_VIVOS_MAXIMO } from '../../progreso/_worker.js';

/**
 * C-PASE-DE-UN-USO (26 dic 2026, Richard) — página de progreso. Un código QR lleva la cuenta de
 * prueba a un teléfono. Va detrás de la clave del equipo, vence al primer uso y nunca deja una
 * clave a la vista: ni en el código, ni en la base.
 */
const fuente = readFileSync('progreso/_worker.js', 'utf8');
const HUELLA = /HUELLA_CLAVE = '([0-9a-f]{64})'/.exec(fuente)[1];
const CLAVE_EQUIPO = 'clave-del-equipo-de-la-prueba';
const SECRETA = 'contrasena-secreta-de-la-cuenta';

/** Una base como la del sitio, en memoria, con la forma que usa el servidor. */
function base() {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync('progreso/schema.sql', 'utf8'));
  const sentencia = (sql, args = []) => ({
    bind: (...a) => sentencia(sql, a),
    first: async () => db.prepare(sql).get(...args) ?? null,
    run: async () => db.prepare(sql).run(...args),
    all: async () => ({ results: db.prepare(sql).all(...args) }),
  });
  db.prepare('INSERT INTO cuentas_demo (id, contenido) VALUES (1, ?)').run(
    JSON.stringify({
      nota: '',
      cuentas: [
        { titulo: 'Cliente', para: 'App Divoox', usuario: 'uno@ejemplo.invalid', clave: 'otra' },
        { titulo: 'Conductor', para: 'App Driver', usuario: 'dos@ejemplo.invalid', clave: SECRETA },
      ],
    }),
  );
  return { db, DB: { prepare: (sql) => sentencia(sql) } };
}

// El servidor compara la huella de la clave del equipo: aquí se le pone la de la prueba.
const conClaveDePrueba = () => {
  const mio = createHash('sha256').update(CLAVE_EQUIPO).digest('hex');
  return import(`data:text/javascript,${encodeURIComponent(fuente.replace(HUELLA, mio))}`).then(
    (m) => m.default,
  );
};
const pedir = (s, env, ruta, cuerpo) =>
  s.fetch(
    new Request(`https://progreso.invalid${ruta}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(cuerpo),
    }),
    env,
  );

describe('C-PASE-DE-UN-USO', () => {
  it('sin la clave del equipo no se crea ningún pase', async () => {
    const env = base();
    const r = await pedir(sitio, env, '/datos/pase/crear', { clave: 'adivinada', cuenta: 1 });
    expect(r.status).toBe(401);
    expect(env.db.prepare('SELECT COUNT(*) n FROM pases').get().n).toBe(0);
  });

  it('el pase entrega la cuenta UNA vez; la segunda lectura ya no sirve', async () => {
    const s = await conClaveDePrueba();
    const env = base();
    const creado = await (
      await pedir(s, env, '/datos/pase/crear', { clave: CLAVE_EQUIPO, cuenta: 1 })
    ).json();
    expect(creado.pase).toMatch(/^[0-9a-f]{48}$/);
    expect(creado.minutos).toBe(MINUTOS_PASE);
    // Ni el pase ni la contraseña quedan escritos en la tabla: solo la huella.
    const guardado = JSON.stringify(env.db.prepare('SELECT * FROM pases').all());
    expect(guardado).not.toContain(creado.pase);
    expect(guardado).not.toContain(SECRETA);
    // El código nunca lleva la clave.
    expect(JSON.stringify(creado)).not.toContain(SECRETA);

    const primera = await pedir(s, env, '/datos/pase/usar', { pase: creado.pase });
    expect(primera.status).toBe(200);
    expect(await primera.json()).toMatchObject({ usuario: 'dos@ejemplo.invalid', clave: SECRETA });
    expect(primera.headers.get('cache-control')).toBe('no-store');

    const segunda = await pedir(s, env, '/datos/pase/usar', { pase: creado.pase });
    expect(segunda.status).toBe(410);
    expect(JSON.stringify(await segunda.json())).not.toContain(SECRETA);
  });

  it('un pase vencido no entrega nada, y uno inventado tampoco', async () => {
    const s = await conClaveDePrueba();
    const env = base();
    const { pase } = await (
      await pedir(s, env, '/datos/pase/crear', { clave: CLAVE_EQUIPO, cuenta: 0 })
    ).json();
    env.db.exec("UPDATE pases SET vence_en = datetime('now', '-1 minute')");
    expect((await pedir(s, env, '/datos/pase/usar', { pase })).status).toBe(410);
    expect((await pedir(s, env, '/datos/pase/usar', { pase: 'a'.repeat(48) })).status).toBe(410);
    expect((await pedir(s, env, '/datos/pase/usar', { pase: "' OR 1=1 --" })).status).toBe(410);
  });

  it('una cuenta que no existe no crea pase, y hay tope de pases sin usar', async () => {
    const s = await conClaveDePrueba();
    const env = base();
    expect(
      (await pedir(s, env, '/datos/pase/crear', { clave: CLAVE_EQUIPO, cuenta: 7 })).status,
    ).toBe(400);
    for (let i = 0; i < PASES_VIVOS_MAXIMO; i++)
      expect(
        (await pedir(s, env, '/datos/pase/crear', { clave: CLAVE_EQUIPO, cuenta: 0 })).status,
      ).toBe(200);
    expect(
      (await pedir(s, env, '/datos/pase/crear', { clave: CLAVE_EQUIPO, cuenta: 0 })).status,
    ).toBe(429);
  });

  it('la página del teléfono pide la cuenta con un toque y saca el pase de la dirección', () => {
    const pagina = readFileSync('progreso/pase.html', 'utf8');
    expect(pagina).toContain("history.replaceState(null, '', location.pathname)");
    expect(pagina).toMatch(/el\('ver'\)\?\.addEventListener\('click'/);
    expect(pagina).toContain('name="referrer" content="no-referrer"');
    // El código de la página de apps lleva el pase después de «#»: no viaja al servidor al abrirla.
    expect(readFileSync('progreso/apps.html', 'utf8')).toContain('/pase.html#${d.pase}');
  });
});
