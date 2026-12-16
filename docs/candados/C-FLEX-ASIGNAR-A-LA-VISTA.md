## C-FLEX-ASIGNAR-A-LA-VISTA — en la página de la ruta, «Asignar» se ve de entrada (1 nov 2026, todos los países)

- **Qué confundía (visto en las capturas reales de producción):** la lista de conductores empezaba vacía y los botones «Asignar» u «Ofrecer» solo aparecían al elegir uno: parecía que no había cómo asignar la ruta.
- **Qué hay:** el primer conductor queda elegido (valor derivado `conductorId`, sin efecto), título «Asignar la ruta», bloque desde y hasta marcados «(opcional)». Cancelar y retirar siguen en los tres puntos.
- **Prueba:** `PantallasRutas.test.tsx` → «asigna la ruta a un conductor propio…» sin tocar la lista, comprobada en rojo.
