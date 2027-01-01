## C-CAMILA-ENCUENTRA-SU-ESTADO · el WhatsApp y el correo de soporte se atienden en la base de quien escribe (1 ene 2027, antes de mudar Carabobo) — Venezuela · servidor

- **Qué se rompió:** Camila trataba como desconocida a una persona cuya cuenta ya vivía en su estado. No llegó a producción: los estados siguen apagados.
- **Causa real:** Los mensajes entran sin sesión por la central.
- **Qué se hizo:** `baseDelRemitente.ts`: el directorio dice la base; un aviso de Meta con varios números se parte por base. Las soluciones aprobadas antes de la mudanza se leen también en la central.
- **Cómo comprobar (vista en ROJO antes del arreglo):** `enlacesPublicos.test.ts`.
- **Qué NO tocar:** Las plantillas y lo que no es de una persona se quedan en la central.
