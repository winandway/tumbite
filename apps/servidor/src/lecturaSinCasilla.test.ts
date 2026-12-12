import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { Env } from './env';
import { mundo } from './pruebas/ayuda';
import { CLAVE_RELECTURA, releerAtrasadas } from './relecturaAtrasadas';
import { revisarPendientesConIa } from './rutas/verificacionConductor';
import { type RespuestaIa, usarModeloVerificacion } from './verificacionIa';

/**
 * C-LECTURA-SIN-CASILLA (12 dic 2026, decisión de negocio de Richard por Gerencia) — todos los países.
 * «Yo no quiero estar colocando el número de forma manual… la mejor manera para hacerlo es con la IA».
 * La lectura automática de lo que el conductor sube para verificarse ya no depende de la casilla del
 * aviso. Lo atrasado se vuelve a leer de a poco, y una fecha guardada que no coincide con la cédula se
 * marca y se corrige con un toque. Solo queda fuera quien eligió revisión solo por una persona.
 */
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1]);
const BUENA: RespuestaIa = {
  texto: JSON.stringify({
    clase: 'identidad_frente',
    legible: true,
    vencido: 'no',
    confianza: 95,
    numero: 'V-00000001',
    nacimiento: '1990-04-12',
    confianzaNacimiento: 96,
  }),
  entrada: 1300,
  salida: 150,
};
afterEach(() => usarModeloVerificacion(null));

async function escenario(env: Record<string, string> = {}) {
  const llamadas = { n: 0 };
  usarModeloVerificacion(async () => {
    llamadas.n++;
    return BUENA;
  });
  const m = mundo(
    { DEEPSEEK_API_KEY: 'llave-de-mentira-para-pruebas-000000', ...env },
    { host: 'staging.tumbite.com' },
  );
  const entorno = { DB: m.DB, ...m.extra } as unknown as Env;
  /** Un conductor con su cédula subida y guardada SIN lectura, como quedaban antes. */
  const atrasado = async (nombre: string, motivo: string, soloPersona = false) => {
    const c = await m.cuenta('repartidor', nombre);
    const r = await m.crudo('/datos/conductor/verificacion/foto/doc_frente?origen=camara', {
      method: 'POST',
      headers: { authorization: `Bearer ${c.token}`, 'content-type': 'image/jpeg' },
      body: JPEG,
    });
    expect(r.status).toBe(201);
    await m.DB.prepare(
      "UPDATE verificacion_fotos SET ia_color = 'sin_ia', ia_clase = '', ia_confianza = NULL, ia_json = '', ia_motivo = ? WHERE conductor_id = ?",
    )
      .bind(motivo, c.id)
      .run();
    await m.DB.prepare('DELETE FROM datos_documento WHERE usuario_id = ?').bind(c.id).run();
    await m.DB.prepare('UPDATE usuarios SET fecha_nacimiento = NULL WHERE id = ?').bind(c.id).run();
    if (soloPersona)
      await m.DB.prepare(
        "INSERT INTO verificacion_permiso_ia (conductor_id, acepto, texto_version) VALUES (?, 0, 'aviso-2026-12-01/android/perfil')",
      )
        .bind(c.id)
        .run();
    return c;
  };
  const foto = async (id: string) =>
    (await m.DB.prepare(
      "SELECT ia_color AS color, ia_motivo AS motivo FROM verificacion_fotos WHERE conductor_id = ? AND estado = 'vigente'",
    )
      .bind(id)
      .first<{ color: string; motivo: string }>())!;
  const vuelta = () => releerAtrasadas(entorno, m.DB, revisarPendientesConIa);
  return { m, llamadas, atrasado, foto, vuelta };
}

describe('C-LECTURA-SIN-CASILLA: lo atrasado se lee solo, de a poco', () => {
  it('lee un conductor por vuelta, tenga o no la casilla, nunca a quien eligió a una persona, y se apaga sola', async () => {
    const e = await escenario();
    const sinCasilla = await e.atrasado('Sin Casilla', '');
    const avisoViejo = await e.atrasado('Aviso Viejo', 'aviso_anterior');
    const persona = await e.atrasado('Prefiere Persona', 'sin_permiso', true);
    e.llamadas.n = 0;

    expect(await e.vuelta()).toMatchObject({ conductores: 1, estado: 'sigue' });
    expect(await e.vuelta()).toMatchObject({ conductores: 1, estado: 'sigue' });
    for (const c of [sinCasilla, avisoViejo]) {
      const f = await e.foto(c.id);
      expect(f.color).not.toBe('sin_ia');
      expect(f.motivo).toBe('');
      // Lo leído pasa a su cuenta: nadie teclea el número ni la fecha.
      const d = await e.m.DB.prepare(
        'SELECT d.numero, u.fecha_nacimiento AS fecha FROM datos_documento d JOIN usuarios u ON u.id = d.usuario_id WHERE d.usuario_id = ?',
      )
        .bind(c.id)
        .first<{ numero: string; fecha: string }>();
      expect(d).toEqual({ numero: 'V-00000001', fecha: '1990-04-12' });
    }
    expect(e.llamadas.n).toBe(2);
    // No queda nadie: se apaga. Quien eligió a una persona sigue sin lectura.
    expect((await e.vuelta()).estado).toBe('fin');
    expect(await e.foto(persona.id)).toEqual({ color: 'sin_ia', motivo: 'sin_permiso' });
    expect(e.llamadas.n).toBe(2);
    // Apagada, no vuelve a buscar (una lectura de la marca y nada más).
    await e.atrasado('Llegó Después', '');
    e.llamadas.n = 0;
    expect(await e.vuelta()).toEqual({ conductores: 0, fotos: 0, estado: 'fin' });
    expect(e.llamadas.n).toBe(0);
  });

  it('con el tope de gasto del día lleno se pausa hasta mañana, sin insistir', async () => {
    const e = await escenario({ TOPE_VERIFICACION_IA_CENTAVOS: '0' });
    const c = await e.atrasado('Sin Casilla', '');
    e.llamadas.n = 0;
    expect((await e.vuelta()).estado).toBe('pausa');
    expect((await e.foto(c.id)).motivo).toBe('tope_dia');
    const marca = await e.m.DB.prepare('SELECT valor FROM config WHERE clave = ?')
      .bind(CLAVE_RELECTURA)
      .first<{ valor: string }>();
    expect(marca?.valor).toMatch(/^pausa:\d{4}-\d{2}-\d{2}$/);
    expect(await e.vuelta()).toEqual({ conductores: 0, fotos: 0, estado: 'pausa' });
    expect(e.llamadas.n).toBe(0);
  });
});

describe('C-LECTURA-SIN-CASILLA: la fecha tecleada que no coincide con la cédula se corrige con un toque', () => {
  it('«Usar la fecha leída» reemplaza la guardada por la del documento y queda en el registro', async () => {
    const e = await escenario();
    const admin = await e.m.cuenta('admin', 'Soporte Divoox');
    const c = await e.atrasado('Fecha A Mano', '');
    // El equipo la había tecleado mirando la foto, y se equivocó en un número.
    await e.m.DB.prepare("UPDATE usuarios SET fecha_nacimiento = '1990-04-21' WHERE id = ?")
      .bind(c.id)
      .run();
    await e.vuelta();
    const guardada = () =>
      e.m.DB.prepare('SELECT fecha_nacimiento AS f FROM usuarios WHERE id = ?')
        .bind(c.id)
        .first<{ f: string }>();
    // La lectura nunca pisa sola una fecha escrita: la deja marcada para que una persona la confirme.
    expect((await guardada())?.f).toBe('1990-04-21');
    const ruta = `/datos/admin/conductores/${c.id}/fecha-nacimiento`;
    expect((await e.m.llamar('PUT', ruta, { usarLeida: true }, admin.token)).estado).toBe(409);
    const r = await e.m.llamar('PUT', ruta, { corregirConLeida: true }, admin.token);
    expect(r.estado).toBe(200);
    expect(r.datos.fechaNacimiento).toBe('1990-04-12');
    expect((await guardada())?.f).toBe('1990-04-12');
    const a = await e.m.DB.prepare(
      "SELECT antes_json AS antes, despues_json AS despues FROM auditoria_admin WHERE accion = 'conductor.fecha_nacimiento' AND objeto = ?",
    )
      .bind(`usuario:${c.id}`)
      .first<{ antes: string; despues: string }>();
    expect(JSON.parse(a!.antes)).toEqual({ fecha_nacimiento: '1990-04-21' });
    expect(JSON.parse(a!.despues)).toMatchObject({
      fecha_nacimiento: '1990-04-12',
      fuente: 'documento_corrige',
    });
  });
});

describe('C-LECTURA-SIN-CASILLA: ningún texto dice que la lectura espera una casilla', () => {
  const RAIZ = join(__dirname, '..', '..', '..');
  const leer = (ruta: string) => readFileSync(join(RAIZ, ruta), 'utf8');

  it('el panel de Verificaciones ya no manda a esperar el permiso del conductor', () => {
    for (const ruta of [
      'apps/panel/src/panel/KycSimple.tsx',
      'apps/panel/src/panel/SuperKycFicha.tsx',
    ])
      expect(leer(ruta)).not.toMatch(
        /no ha dado su permiso|sin permiso del conductor|cuando acepte el aviso de hoy|have not given permission|no permission from the driver|once they accept today/i,
      );
  });

  it('la política y los términos del conductor dicen la revisión automática, sin nombrar al proveedor', () => {
    const legales = leer('apps/panel/src/sitio/legales.ts');
    for (const frase of [
      'proveedores de servicios que actúan por cuenta de Divoox',
      'Esta revisión automática forma parte de la verificación',
      'service providers acting on behalf of Divoox',
      'This automated review is part of verification',
    ])
      expect(legales).toContain(frase);
    expect(legales).not.toMatch(
      /Sin ese permiso, tus fotos no se envían|Without that permission, your photos are not sent/,
    );
    expect(legales).not.toMatch(/DeepSeek|Gemini/);
  });
});
