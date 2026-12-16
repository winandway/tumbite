## C-SOPORTE-RESUELTO-QUEDA · un chat resuelto no vuelve a pendientes si la persona solo dice «gracias» antes (15 dic 2026) — todos los países · servidor

- **Qué pasó:** en Soporte del Gerente quedaban como pendientes cuatro chats ya resueltos (Franklin Moreno, daniel donatone y otros): «resolver» no dejaba marca si no había caso abierto, y el último mensaje era de la persona.
- **Qué se hizo:** resolver deja un caso marcador ya cerrado; las tres bandejas (Gerente, superadmin y `/gerente/camila/hilos`) usan `PERSONA_HABLO_SIN_RESOLVER_SQL`: solo vuelve si la persona escribe DESPUÉS de lo resuelto. Índice `camila_casos_persona_estado`.
- **Cómo comprobar:** `soporteGerente.test.ts` (visto en ROJO antes del arreglo).
