## C-COMIDA-VE-SIN-REGALO · El conductor «sin saldo» del guion de comida en Venezuela sigue en 0 en una base nueva (30 nov 2026) — Venezuela · herramientas de prueba

- **Qué se rompió:** el recorrido «Comida en Venezuela» de las vistas previas de rama falló con «el conductor sin saldo tiene 500». Frenaba la publicación de main.
- **Causa real:** no fue el robot de verificación, que en una base nueva nace apagado. Con C-CIUDAD-NACE-CON-REGALOS, El Vigía, que en una base nueva nace cuando el guion abre Comida, nacía con el regalo de arranque de conductor encendido. Al conectarse, la cuenta fija `zz-cmve-s`, recién creada, recibía los 5 $. En el sitio de pruebas compartido no pasaba, porque ahí la ciudad ya existía.
- **Qué se hizo:** el armado (`/interno/pruebas/comida-ve/armar`) deja creada y APAGADA la regla de regalo de conductor de El Vigía con `INSERT OR IGNORE`. La fábrica no pisa una regla que ya existe. Donde ya hay regla, no se toca nada.
- **Cómo comprobar:** prueba «C-COMIDA-VE-SIN-REGALO» en `pruebasComidaVe.test.ts`, comprobada en rojo: sin el arreglo, la regla queda encendida.
- **Qué NO tocar:** no se apaga el regalo para las cuentas con marca de prueba. El canario de regalos (`canarioRegalos.ts`) las usa a propósito para comprobar el regalo en producción sin gastar presupuesto.
