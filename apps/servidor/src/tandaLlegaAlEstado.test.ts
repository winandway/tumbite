import { expect, it } from 'vitest';
import type { Env } from './env';
import { asegurarEsquema } from './esquema';
import { esConfigGlobal } from './mudanza';
import { mundo } from './pruebas/ayuda';
import {
  CLAVE_AJUSTES_VERIFICAR,
  guardarAjustesVerificar,
  leerAjustesVerificar,
  vueltaTandaVerificar,
} from './verificarCelularEnlace';

/**
 * C-TANDA-LLEGA-AL-ESTADO (25 dic 2026) — Venezuela. El equipo lanza la tanda de «confirma tu celular»
 * en la central. Con un estado en su propia base, el reloj de ese estado no veía ninguna tanda: sus
 * cuentas nunca recibían el mensaje, y parar la tanda en la central tampoco la paraba allí.
 */
it('la tanda lanzada en la central corre también en el estado y se para cuando el equipo la para', async () => {
  const central = mundo().DB;
  const estado = mundo().DB;
  await asegurarEsquema(central);
  await asegurarEsquema(estado, null, 'VE-CAR');
  // El interruptor es una decisión del equipo para todo el país: viaja con la réplica de lo global.
  expect(esConfigGlobal(CLAVE_AJUSTES_VERIFICAR)).toBe(true);
  for (const db of [central, estado])
    await guardarAjustesVerificar(db, { ...(await leerAjustesVerificar(db)), encendido: true });
  await central
    .prepare(
      "INSERT INTO tandas_verificar_celular (id, rol, estado, total, creado_por) VALUES ('t-ensayo', 'cliente', 'corriendo', 0, 'equipo')",
    )
    .run();
  const env = { DB: estado, DB_CENTRAL: central } as unknown as Env;
  const fila = () =>
    estado
      .prepare("SELECT rol, estado, motivo FROM tandas_verificar_celular WHERE id = 't-ensayo'")
      .first<{ rol: string; estado: string; motivo: string | null }>();

  await vueltaTandaVerificar(env, estado);
  // Sin nadie pendiente en este estado, su parte termina sola; lo importante es que la vio y la corrió.
  expect(await fila()).toMatchObject({ rol: 'cliente', estado: 'terminada' });

  // El equipo la para en la central mientras el estado todavía la tiene corriendo: el estado la para.
  await estado
    .prepare("UPDATE tandas_verificar_celular SET estado = 'corriendo' WHERE id = 't-ensayo'")
    .run();
  await central
    .prepare(
      "UPDATE tandas_verificar_celular SET estado = 'parada', motivo = 'parada_a_mano' WHERE id = 't-ensayo'",
    )
    .run();
  await vueltaTandaVerificar(env, estado);
  expect(await fila()).toMatchObject({ estado: 'parada', motivo: 'parada_en_la_central' });
});
