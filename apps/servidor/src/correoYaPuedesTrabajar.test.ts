import { afterEach, describe, expect, it } from 'vitest';
import { CIUDAD_PRUEBAS_VENEZUELA as CCS } from '@tumbite/compartido';
import { avisarSiQuedoActivo } from './activacion';
import { usarTransporteCorreo } from './correo';
import { correoYaPuedesTrabajar, fechaLimite } from './correoYaPuedesTrabajar';
import type { Env } from './env';
import { frasePlazo } from './rezagados';
import { abrirCaracas, conductorListoVe, escenarioVe } from './pruebas/motoVe';

/**
 * C-CORREO-YA-PUEDES-TRABAJAR (13 dic 2026, Richard): «Tienes 30 días para subir tus papeles.
 * Mientras tanto ya puedes conectarte» salía al REGISTRARSE, antes de aprobar nada (551 correos del 3
 * al 13 dic; 537 a personas que todavía no podían trabajar). Ahora «¡Ya puedes trabajar!» sale una
 * sola vez, al quedar activa la cuenta, con lo aprobado en verde, lo que falta en amarillo y la fecha
 * exacta. Todos los países con plazo de papeles.
 */
const TOKEN = 'token-de-prueba-'.padEnd(40, 'x');

function capturar() {
  const salieron: { asunto: string; html: string }[] = [];
  usarTransporteCorreo(
    async (_url, init) => {
      const c = JSON.parse(String(init.body)) as { subject: string; html: string };
      salieron.push({ asunto: c.subject, html: c.html });
      return new Response(
        JSON.stringify({ success: true, message_id: 'm', rebotados: [], enviados_hoy: 1 }),
        { status: 200 },
      );
    },
    { omitirDePrueba: false },
  );
  return salieron;
}

describe('C-CORREO-YA-PUEDES-TRABAJAR', () => {
  afterEach(() => usarTransporteCorreo(null));

  it('el correo: saludo, titular, aprobados en verde, pendientes en amarillo con la fecha exacta y el botón', () => {
    const datos = {
      nombre: 'Ana Pérez',
      documentos: [
        { clave: 'cedula' as const, estado: 'aprobado' as const, opcional: false },
        { clave: 'cara' as const, estado: 'aprobado' as const, opcional: false },
        { clave: 'licencia' as const, estado: 'falta' as const, opcional: false },
        { clave: 'seguro' as const, estado: 'revision' as const, opcional: false },
        { clave: 'foto_interior' as const, estado: 'falta' as const, opcional: true },
      ],
      venceEn: '2027-01-12 23:00:00',
    };
    const es = correoYaPuedesTrabajar({ ...datos, idioma: 'es' });
    expect(es.asunto).toBe('Ya puedes trabajar con Divoox');
    expect(es.texto).toContain('Hola, Ana:');
    expect(es.texto).toContain('¡Ya puedes trabajar!');
    expect(es.texto).toContain('Ya aprobados:\n· Documento de identidad\n· Foto de tu cara');
    expect(es.texto).toContain('Pendientes, antes del 12 de enero:');
    expect(es.texto).toContain('· Seguro del vehículo (en revisión)');
    expect(es.texto).not.toContain('interior');
    expect(es.texto).not.toMatch(/30 días/);
    expect(es.html).toContain('#EEF8F0');
    expect(es.html).toContain('#FFF8E6');
    expect(es.html).toContain('Subir mis documentos');
    expect(es.html).toContain('divoox-logo-correo.png');
    const en = correoYaPuedesTrabajar({ ...datos, idioma: 'en' });
    expect(en.texto).toContain('Hi Ana,');
    expect(en.texto).toContain('Still to upload, before January 12:');
    expect(en.html).toContain('Upload my documents');
    expect(fechaLimite('2027-01-13 02:00:00', 'es')).toBe('12 de enero');
  });

  it('al registrarse ya NO le llega «Ya puedes trabajar»: su plazo nace callado', async () => {
    const e = await escenarioVe();
    expect((await abrirCaracas(e)).estado).toBe(201);
    const rep = await e.m.cuenta('repartidor', 'Conductor Nuevo');
    const r = await e.m.llamar('PUT', '/datos/conductor/ciudad', { zonaId: CCS.id }, rep.token);
    expect(r.estado).toBe(200);
    const { results } = await e.m.DB.prepare(
      `SELECT titulo_es FROM avisos_enviados WHERE usuario_id = ? AND (titulo_es LIKE '%puedes trabajar%' OR cuerpo_es LIKE '%días para subir tus papeles%')`,
    )
      .bind(rep.id)
      .all();
    expect(results).toHaveLength(0);
  });

  it('al quedar activo: le llega el correo con lo aprobado, una sola vez', async () => {
    const e = await escenarioVe();
    await abrirCaracas(e);
    const c = await conductorListoVe(e, 1000);
    await e.m.DB.prepare(
      'UPDATE repartidores SET activacion_avisada_en = NULL WHERE usuario_id = ?',
    )
      .bind(c.rep.id)
      .run();
    const salieron = capturar();
    const env = { DB: e.m.DB, YAD_TOKEN: TOKEN } as unknown as Env;
    await avisarSiQuedoActivo(env, e.m.DB, c.rep.id);
    await avisarSiQuedoActivo(env, e.m.DB, c.rep.id);
    const activos = salieron.filter((s) =>
      /Ya puedes trabajar|You can start working/.test(s.asunto),
    );
    expect(activos).toHaveLength(1);
    expect(activos[0]!.html).toMatch(/Ya aprobados|Already approved/);
  });

  it('el recordatorio de un paso que falta nunca dice «ya puedes conectarte» a secas', () => {
    expect(frasePlazo('2027-01-12 00:00:00', 'es')).not.toMatch(/ya puedes conectarte/i);
    expect(frasePlazo('2027-01-12 00:00:00', 'es')).toContain('12 de enero');
    expect(frasePlazo('2027-01-12 00:00:00', 'en')).not.toMatch(/already go online/i);
  });
});
