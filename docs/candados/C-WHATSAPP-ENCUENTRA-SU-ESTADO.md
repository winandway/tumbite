## C-WHATSAPP-ENCUENTRA-SU-ESTADO · el WhatsApp se atiende en la base de quien escribe (1 ene 2027, antes de mudar Carabobo) — Venezuela · servidor

- **Qué se rompió:** Camila trataba como desconocida a una persona cuya cuenta ya vivía en su estado. No llegó a producción: los estados siguen apagados.
- **Causa real:** los mensajes de Meta entran sin sesión, por la central.
- **Qué se hizo:** `baseDelRemitente.ts`: el directorio dice la base de cada número y un aviso con varios números se parte por base. Si la base de un estado no está conectada, queda en el registro.
- **Cómo comprobar (vista en ROJO antes del arreglo):** `enlacesPublicos.test.ts`.
- **Qué NO tocar:** las plantillas y lo que no es de una persona se quedan en la central. El correo de soporte y las soluciones aprendidas de Camila NO están cubiertos: el módulo está congelado (punto 26 de `docs/DESPUES-DE-LA-1.0.md`).
