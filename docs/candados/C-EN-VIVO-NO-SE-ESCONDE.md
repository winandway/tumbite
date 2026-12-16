## C-EN-VIVO-NO-SE-ESCONDE · «En vivo» no desaparece cuando una lectura falla (15 dic 2026) — todos los países · panel del gerente

- **Qué pasó:** con la base saturada, `/agent/team` fallaba y la pestaña «En vivo» aparecía y desaparecía.
- **Qué se hizo:** `useEquipo(zona)` guarda la última vista buena en el navegador (por zona) y, si una lectura falla, la conserva y muestra «reintentando».
- **Cómo comprobar:** `Equipo.test.tsx` (una lectura con 503 no borra la vista; al volver arranca de la guardada).
