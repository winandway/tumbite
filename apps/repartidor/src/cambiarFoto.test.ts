import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** C-CAMBIAR-FOTO-PERFIL (10 dic 2026): la foto nueva SOLO con la cámara, junto a la verificada. */
const leer = (f: string) => readFileSync(join(__dirname, f), 'utf8');

describe('C-CAMBIAR-FOTO-PERFIL · Divoox Driver', () => {
  it('se toma con la cámara de frente y nunca de la galería', () => {
    const s = leer('CambiarFotoPerfil.tsx');
    expect(s).toContain('launchCameraAsync');
    expect(s).toContain('CameraType.front');
    expect(s).not.toMatch(/launchImageLibraryAsync|DocumentPicker|fotoConOrigen/);
    expect(s).toContain('/datos/kyc/foto-perfil/cambio');
  });

  it('está en la verificación y en el perfil (donde el país usa el asistente de papeles)', () => {
    expect(leer('Verificacion.tsx')).toContain('<CambiarFotoPerfil');
    expect(leer('servicios/PerfilAcordeon.tsx')).toContain('<CambiarFotoPerfil');
  });

  it('ya no dice que la foto no se puede cambiar', () => {
    expect(leer('Verificacion.tsx')).not.toMatch(/no se puede cambiar|can’t be changed/);
  });

  it('en la web la foto aprobada no se cambia por las iniciales (no llegan las medidas)', () => {
    expect(leer('servicios/PerfilAcordeon.tsx')).toContain('if (f && !fotoSirveDeAvatar(');
  });
});
