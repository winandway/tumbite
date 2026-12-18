## C-ESQUEMA-POR-BASE · cada base de estado recibe la estructura exacta de la central (16 dic 2026, plan territorial V4.1: «automatizar esquema… de todas las bases») — todos los países · servidor

- **Qué se rompía:** YaDominios Cloud corre `schema.sql` solo en la base principal. Las 25 bases de los territorios, creadas el 16 dic en el sitio de pruebas con `crear_base`, llegaron con cero tablas. La mudanza solo ponía columnas (`asegurarEsquema`), que necesita las tablas ya creadas. El primer ensayo habría fallado al escribir.
- **Causa real:** nada copiaba la estructura de la central a una base nueva.
- **Qué se hizo:**
  - `copiarEsquemaDeLaCentral` (`apps/servidor/src/esquemaCelda.ts`) lee la estructura de la central y crea en la base del estado lo que le falte, siempre con «IF NOT EXISTS». No borra ni cambia nada ni copia datos, y se puede repetir.
  - La mudanza la llama en orden, porque índices y disparadores pueden nombrar columnas nuevas:
    1. tablas;
    2. columnas que falten;
    3. índices y disparadores.
- **Cómo comprobar (vista en ROJO antes del arreglo):**
  - `npx vitest run apps/servidor/src/esquemaCelda.test.ts`. De una base vacía, la del estado queda con las mismas tablas, índices y disparadores que la central; repetirlo no crea nada.
  - En ROJO: sin copiar las tablas, la prueba falla.
- **Qué NO tocar:**
  - Una base de estado nunca recibe la estructura de otro lugar que no sea la central.
  - No se quita «IF NOT EXISTS».
  - No se cambia el orden tablas → columnas → índices.
