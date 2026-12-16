## C-ROBOTS-TELEFONO-PROPIO (10 dic 2026) — todos los países

- **Qué se rompió:** main 535516a1dd en rojo: el modo juego no encendió la ciudad: «crear la cuenta de Moto Robot Cuatro: Ese teléfono ya tiene una cuenta».
- **Causa real:** los robots tenían celular en 248-555-0xxx, el mismo rango de las pruebas del recorrido, que arman celulares con los cuatro últimos dígitos del reloj (agenteDivoox). Esa vez salió 0204, el del conductor robot cuatro.
- **Qué se hizo:** `telefonoRobot` en `apps/servidor/src/ciudadJuego.ts` los pasa a 313-555-7xxx, que nadie más usa. Los robots que ya existen entran por correo y no cambian.
- **Cómo comprobar:** `ciudadJuego.test.ts` (C-ROBOTS-TELEFONO-PROPIO) falla si un robot vuelve a caer en 248-555 (comprobado en rojo).
- **Qué NO tocar:** no usar 313-555-7xxx en pruebas ni capturas.
