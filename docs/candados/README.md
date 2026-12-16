# Candados de Divoox: un archivo por candado

Cada cosa que funciona y no debe romperse. Escrito para que otra IA, sin memoria, lo repare sola.

- **Un candado = un archivo** en esta carpeta, con el nombre de su ID: `docs/candados/C-NOMBRE.md`.
- **CANDADOS.md (en la raíz) es un índice GENERADO.** No se edita a mano: el gancho del commit lo
  regenera solo cuando cambia algo aquí. A mano: `node scripts/devex/candados.mjs indice`.
- **Candado nuevo:** `node scripts/devex/candados.mjs nuevo C-NOMBRE` crea el archivo con la plantilla
  (qué se rompió, causa real, qué se hizo, cómo comprobar en rojo, qué NO tocar).
- **Buscar antes de un rollback o un arreglo:** `node scripts/devex/candados.mjs leer <palabra>`.
- **Un candado no se borra.** La lista `migrados.txt` guarda los 1.314 que vinieron del CANDADOS.md de
  siempre (16 dic 2026); la prueba `scripts/devex/candados.test.mjs` falla si falta uno.
- **Ramas viejas** que todavía escriben su candado arriba de CANDADOS.md: al unirlas, el controlador de
  unión de git y el gancho del commit lo pasan solo a su archivo (`ordenar`). Sin choques a mano.

Por qué (C-CANDADOS-UN-ARCHIVO): CANDADOS.md pesaba 2,9 MB y lo tocaba el 75 % de los commits de main;
todas las ramas escribían en la misma línea y cada tren se unía a mano.
