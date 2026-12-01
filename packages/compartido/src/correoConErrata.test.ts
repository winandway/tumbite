import { describe, expect, it } from 'vitest';
import { correoConErrata } from './sugerirCorreo';
import { errorCorreo } from './revisarRegistro';
import { esquemaRegistro } from './esquemas';

/**
 * C-CORREO-ERRATA (30 nov 2026, todos los países): una cuenta real quedó con «gmsil.com» y nunca le
 * llegó un correo. Ninguna casilla ni el servidor aceptan una errata segura de un proveedor grande.
 */
describe('C-CORREO-ERRATA: los dominios con errata no se aceptan', () => {
  it('ataja las erratas de los proveedores grandes, también las que tienen dueño y reciben correo', () => {
    expect(correoConErrata('pedro+conductor@gmsil.com')).toBe('pedro+conductor@gmail.com');
    expect(correoConErrata('ana@gmial.com')).toBe('ana@gmail.com');
    expect(correoConErrata('ana@gmai.com')).toBe('ana@gmail.com');
    expect(correoConErrata('ana@gnail.com')).toBe('ana@gmail.com');
    expect(correoConErrata('ana@gmail.con')).toBe('ana@gmail.com');
    expect(correoConErrata('ana@gmial.con')).toBe('ana@gmail.com');
    expect(correoConErrata('Ana@Hotmial.com')).toBe('ana@hotmail.com');
    expect(correoConErrata('ana@yahooo.com')).toBe('ana@yahoo.com');
    expect(correoConErrata('ana@outlok.com')).toBe('ana@outlook.com');
    expect(correoConErrata('ana@iclod.com')).toBe('ana@icloud.com');
    expect(correoConErrata('ana@miempresa.con')).toBe('ana@miempresa.com');
  });
  it('nunca toca un dominio real, aunque se parezca a uno grande', () => {
    for (const bueno of [
      'gmail.com',
      'googlemail.com',
      'hotmail.com',
      'outlook.com',
      'yahoo.com',
      'icloud.com',
      'protonmail.com',
      'yahoo.com.mx',
      'hotmail.com.ar',
      'mail.com',
      'ymail.com',
      'email.com',
      'gmx.com',
      'yahoo.fr',
      'hotmail.it',
      'live.ca',
      'live.com',
      'aol.com',
      'me.com',
      'proton.me',
      'miempresa.com',
      'universidad.edu.co',
      'miempresa.co',
      'ejemplo.com',
      'agentes.divoox.invalid',
    ])
      expect(correoConErrata(`ana@${bueno}`), bueno).toBeNull();
  });
  it('la revisión de las casillas lo marca y el registro del servidor lo rechaza', () => {
    expect(errorCorreo('ana@gmsil.com', 'es')).toMatch(/gmail\.com/);
    expect(errorCorreo('ana@gmsil.com', 'en')).toMatch(/gmail\.com/);
    expect(errorCorreo('ana@gmail.com', 'es')).toBeNull();
    const base = { nombre: 'Ana Pérez', clave: '12345678', rol: 'cliente' } as const;
    expect(esquemaRegistro.safeParse({ ...base, correo: 'ana@gmsil.com' }).success).toBe(false);
    expect(esquemaRegistro.safeParse({ ...base, correo: 'ana@gmail.com' }).success).toBe(true);
  });
});
