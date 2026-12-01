import { describe, expect, it } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { marcasDelTicket } from './rutas/tickets';

/**
 * C-CELULAR-VERIFICADO (1 dic 2026, orden de Richard) — todos los países. Las pantallas del panel que
 * muestran el celular o el correo de una persona reciben `telefonoVerificado` y `correoConfirmado`
 * (leídos de `usuarios` en la MISMA consulta que trae el dato) para pintar el chulito verde o la marca
 * gris «Sin verificar». Datos de ejemplo neutros.
 */
const ENV = { YAD_TOKEN: 'token-de-prueba-'.padEnd(40, 'x') };

async function escenario() {
  const m = mundo(ENV);
  const admin = await m.cuenta('admin', 'Soporte Total');
  const equipo = (ruta: string) => m.llamar('GET', ruta, undefined, admin.token);
  return { m, equipo };
}

async function marcar(m: ReturnType<typeof mundo>, id: string, celular: boolean, correo: boolean) {
  await m.DB.prepare(
    `UPDATE usuarios SET telefono = '+1 248 555 0100',
       telefono_verificado_en = CASE WHEN ? = 1 THEN datetime('now') END,
       correo_confirmado_en = CASE WHEN ? = 1 THEN datetime('now') END WHERE id = ?`,
  )
    .bind(celular ? 1 : 0, correo ? 1 : 0, id)
    .run();
}

describe('C-CELULAR-VERIFICADO: el servidor manda si el celular y el correo están verificados', () => {
  it('ficha de repartidor y de cliente', async () => {
    const { m, equipo } = await escenario();
    const rep = await m.cuenta('repartidor', 'Conductor Ejemplo');
    const cli = await m.cuenta('cliente', 'Cliente Ejemplo');
    await marcar(m, rep.id, true, false);
    await m.DB.prepare('INSERT OR IGNORE INTO repartidores (usuario_id, zona_id) VALUES (?, ?)')
      .bind(rep.id, 'US-FL-MIAMI')
      .run();
    await marcar(m, cli.id, false, true);

    const r = await equipo(`/datos/admin/repartidores/${rep.id}`);
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(r.datos.repartidor).toMatchObject({ telefonoVerificado: true, correoConfirmado: false });

    const c = await equipo(`/datos/admin/clientes/${cli.id}`);
    expect(c.estado, JSON.stringify(c.datos)).toBe(200);
    expect(c.datos.cliente).toMatchObject({ telefonoVerificado: false, correoConfirmado: true });

    const lista = await equipo('/datos/admin/clientes?cuentas=todas');
    const fila = (lista.datos.clientes as { id: string }[]).find((x) => x.id === cli.id);
    expect(fila).toMatchObject({ telefonoVerificado: false, correoConfirmado: true });
  });

  it('bandeja y ficha de Verificaciones (sin enviar y pendiente)', async () => {
    const { m, equipo } = await escenario();
    const sinEnviar = await m.cuenta('repartidor', 'Conductor Uno');
    const pendiente = await m.cuenta('repartidor', 'Conductor Dos');
    await marcar(m, sinEnviar.id, true, true);
    await marcar(m, pendiente.id, false, false);
    await m.DB.prepare(
      "INSERT INTO kyc (usuario_id, estado, doc_frente, selfie, enviado_en) VALUES (?, 'pendiente', 'kyc/doc', 'kyc/cara', datetime('now'))",
    )
      .bind(pendiente.id)
      .run();

    const a = await equipo('/datos/admin/kyc?estado=sin_enviar&cuentas=todas');
    expect(a.estado, JSON.stringify(a.datos)).toBe(200);
    const filaA = (a.datos.solicitudes as { id: string }[]).find((x) => x.id === sinEnviar.id);
    expect(filaA).toMatchObject({ telefonoVerificado: true, correoConfirmado: true });

    const b = await equipo('/datos/admin/kyc?estado=pendiente&cuentas=todas');
    const filaB = (b.datos.solicitudes as { id: string }[]).find((x) => x.id === pendiente.id);
    expect(filaB).toMatchObject({ telefonoVerificado: false, correoConfirmado: false });

    const f = await equipo(`/datos/admin/kyc/${pendiente.id}`);
    expect(f.estado, JSON.stringify(f.datos)).toBe(200);
    expect(f.datos.persona).toMatchObject({ telefonoVerificado: false, correoConfirmado: false });
    // Las columnas crudas no salen: solo los dos booleanos.
    expect(f.datos.persona).not.toHaveProperty('telefono_ok');
    expect(f.datos.persona).not.toHaveProperty('correo_ok');
  });

  it('ticket: sin cuenta no se sabe (null); con cuenta, solo si es el mismo dato y está verificado', () => {
    const base = { correo: 'persona@ejemplo.com', telefono: '+1 (248) 555-0100' };
    expect(marcasDelTicket({ ...base, usuario_id: null })).toEqual({
      telefonoVerificado: null,
      correoConfirmado: null,
    });
    const cuenta = {
      ...base,
      usuario_id: 'u1',
      cuenta_correo: 'Persona@Ejemplo.com',
      cuenta_telefono: '12485550100',
      cuenta_correo_ok: '2026-12-01 10:00:00',
      cuenta_telefono_ok: '2026-12-01 10:00:00',
    };
    expect(marcasDelTicket(cuenta)).toEqual({ telefonoVerificado: true, correoConfirmado: true });
    expect(marcasDelTicket({ ...cuenta, telefono: '+1 248 555 0199' })).toMatchObject({
      telefonoVerificado: false,
    });
    expect(marcasDelTicket({ ...cuenta, cuenta_correo_ok: null })).toMatchObject({
      correoConfirmado: false,
    });
  });

  it('soporte: la conversación de Camila trae el celular de su cuenta y sus marcas', async () => {
    const { m, equipo } = await escenario();
    const rep = await m.cuenta('repartidor', 'Conductor Ejemplo');
    await marcar(m, rep.id, false, false);
    // Al registrarse, Camila ya le abrió su conversación (la bienvenida).
    await m.DB.prepare(
      "INSERT INTO camila_personas (id, usuario_id, nombre, mensajes) SELECT 'p-ej', ?, 'Conductor Ejemplo', 1 WHERE NOT EXISTS (SELECT 1 FROM camila_personas WHERE usuario_id = ?)",
    )
      .bind(rep.id, rep.id)
      .run();
    const persona = await m.DB.prepare('SELECT id FROM camila_personas WHERE usuario_id = ?')
      .bind(rep.id)
      .first<{ id: string }>();
    const r = await equipo(`/datos/admin/camila/hilos/${persona?.id ?? ''}`);
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(r.datos.cuenta).toMatchObject({
      telefonoVerificado: false,
      correoConfirmado: false,
    });
    // El número va enmascarado: solo los últimos cuatro.
    expect(String(r.datos.cuenta.telefono)).toMatch(/0100$/);
    expect(String(r.datos.cuenta.telefono)).not.toContain('555');
  });
});
