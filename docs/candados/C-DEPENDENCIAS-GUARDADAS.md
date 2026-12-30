## C-DEPENDENCIAS-GUARDADAS · las dependencias se instalan una vez por archivo de candados (12 dic 2026) — todos los países · flujos de GitHub

- **Qué pasaba:** cada verify usa 18 máquinas y cada una corría `npm ci` entero: de 48 a 81 segundos medidos en la corrida 48951838612.
- **Qué se hizo:** la pieza `.github/actions/dependencias` guarda la carpeta de dependencias ya instalada con la llave del `package-lock.json` exacto y las demás máquinas la bajan. Sin llaves parecidas de respaldo: si el archivo de candados cambia, se instala desde cero. La usan `compuerta`, `verify`, `vista-previa-rama` y `candado-visual`. «publicar» lleva la misma llave escrita en el flujo y solo lee (baja versiones que pueden ser anteriores a la pieza).
- **Prueba (vista en rojo):** `scripts/verify/cicd.test.mjs`, describe C-DEPENDENCIAS-GUARDADAS.
- **Qué NO tocar:** no agregar `restore-keys`; no volver a poner `npm ci` suelto en esos flujos; en «publicar», no cambiar a la pieza local.

## La llave también mira nuestros parches (28 dic 2026)

- **Qué se rompió:** un parche nuevo en `scripts/parches/` no llegaba a la nube. El archivo de candados no
  había cambiado, así que se bajaba la carpeta guardada antes del parche y nadie volvía a instalar.
- **Qué se hizo:** la llave suma `scripts/parches/**` en las tres partes que la usan (verify, publicar y Flex).
- **Cómo comprobar:** `npx vitest run scripts/verify/cicd.test.mjs`.
- **Qué NO tocar:** no volver a la llave de solo `package-lock.json`.
