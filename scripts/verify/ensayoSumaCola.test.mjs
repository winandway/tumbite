// Ensayo de la cola (16 dic 2026, fase 2): esta rama sola está en verde y la rama «suma-a» sola también,
// pero JUNTAS rompen esta prueba (dos archivos en docs/ensayo-suma). Es el «fallo real» del ensayo: la
// cola tiene que dejar fuera a la culpable sin dejar entrar nada en rojo. Se borra al terminar el ensayo.
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const CARPETA = fileURLToPath(new URL('../../docs/ensayo-suma/', import.meta.url));

describe('ensayo de la cola: fallo real al juntar dos ramas', () => {
  it('docs/ensayo-suma tiene un solo archivo', () => {
    // eslint-disable-next-line security/detect-non-literal-fs-filename -- carpeta fija del ensayo
    expect(readdirSync(CARPETA).filter((n) => n.endsWith('.md'))).toHaveLength(1);
  });
});
