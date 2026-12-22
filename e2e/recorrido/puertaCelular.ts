import { createHash } from 'node:crypto';
import { expect, type Page } from './fixtures';
import { sqlLocal } from './sqlLocal';

/**
 * C-TELEFONO-AL-REGISTRARSE (22 nov 2026): la cuenta nueva creada en la app confirma su celular por SMS.
 * En el recorrido LOCAL la prueba cruza la puerta de verdad: escribe el número si la cuenta no tiene,
 * espera el código y lo lee como lo leería el teléfono (aquí, del hash de la base: seis cifras), lo
 * escribe y sigue. Solo en esta computadora (usa la base local).
 */
export async function cruzarPuertaCelular(p: Page, correo: string, telefono?: string) {
  // La app muestra «confirma-tu-celular»; el panel web, «puerta-celular» (C-COMERCIO-CONTACTOS).
  const puerta = p.getByTestId('confirma-tu-celular').or(p.getByTestId('puerta-celular'));
  await expect(puerta.first()).toBeVisible({ timeout: 30_000 });
  if (telefono && (await p.getByTestId('celular-nuevo').isVisible())) {
    await p.getByTestId('celular-nuevo').fill(telefono);
    await p.getByTestId('celular-guardar').click();
  }
  // El primer código sale solo al abrir la puerta (app y panel web). Si en el panel no salió, se toca
  // «Mandar el código». No se toca antes: el botón se va al salir el código y el toque quedaría colgado.
  const casilla = p.getByTestId('codigo-celular');
  const salioSolo = await casilla.waitFor({ timeout: 15_000 }).then(
    () => true,
    () => false,
  );
  if (!salioSolo) await p.getByTestId('celular-mandar').click({ timeout: 10_000 });
  await expect(casilla).toBeVisible({ timeout: 30_000 });
  const id = String(
    sqlLocal(`SELECT id FROM usuarios WHERE correo = '${correo.replace(/'/g, "''")}'`)[0]?.id ?? '',
  );
  expect(id, 'la cuenta existe').not.toBe('');
  let hash = '';
  for (let i = 0; i < 30 && (!hash || hash === '-'); i++) {
    hash = String(
      sqlLocal(`SELECT codigo_hash FROM codigos_telefono WHERE usuario_id = '${id}'`)[0]
        ?.codigo_hash ?? '',
    );
    if (!hash || hash === '-') await p.waitForTimeout(500);
  }
  // Las huellas de las seis cifras posibles, buscadas de una vez (es una prueba local, no un secreto).
  const huellas = new Map<string, string>();
  for (let n = 0; n < 1_000_000; n++) {
    const c = String(n).padStart(6, '0');
    huellas.set(createHash('sha256').update(`${id}:${c}`).digest('hex'), c);
  }
  const codigo = huellas.get(hash) ?? '';
  expect(codigo, 'llegó un código').not.toBe('');
  await p.getByTestId('codigo-celular').fill(codigo);
  await expect(p.getByTestId('celular-confirmado')).toBeVisible({ timeout: 30_000 });
  await p.getByTestId('celular-continuar').click();
  await expect(puerta.first()).toBeHidden();
}

/**
 * C-COMERCIO-CONTACTOS (21 dic 2026): toda cuenta de comercio confirma su WhatsApp antes de entrar a
 * su app o a su panel. Las pruebas que NO tratan de esa puerta (la comanda, la foto del producto, la
 * pestaña Más…) crean el comercio por la API y le dejan el celular ya confirmado en la base local,
 * como si lo hubiera hecho el dueño. La puerta misma se prueba en sus propias pruebas.
 */
export function comercioConCelularConfirmado(correo: string, telefono = '+13135550142') {
  const c = correo.replace(/'/g, "''");
  sqlLocal(
    `UPDATE usuarios SET telefono = COALESCE(NULLIF(telefono, ''), '${telefono}'),
       telefono_verificado_en = datetime('now') WHERE correo = '${c}'`,
  );
}
