## C-REGION-CAIDA-NO-PARA-A-LAS-DEMAS · la base caída de un estado no frena a los demás ni a la central (24 dic 2026, Richard: arquitectura internacional) — Venezuela · servidor, entrada por celdas

- **Qué se rompió:** nada: es el comportamiento que hoy funciona y que no se puede perder al repartir Venezuela en 25 bases.
- **Causa real:** no aplica. Se tranca porque es la razón de ser de las bases por estado.
- **Qué se hizo:** prueba en `apps/servidor/src/celdasFase2.test.ts`: con la base de Carabobo fallando en toda consulta, Aragua y la central leen y escriben, el equipo trabaja, el reloj atiende a los demás y la cuenta de Carabobo recibe un error del servidor, nunca datos de otra base ni una cuenta nueva en la central.
- **Cómo comprobar (vista en ROJO antes del arreglo):** no hubo rojo: el servidor ya lo cumplía. La prueba es el candado. Es una prueba local con bases en memoria; la prueba remota de caída regional sigue pendiente.
- **Qué NO tocar:** ninguna ruta de un estado puede caer en la central «por si acaso» cuando su base falla.
