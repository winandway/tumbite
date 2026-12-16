## C-FLEX-LUGAR y C-FLEX-DESLIZAR (30 oct 2026) — todos los países

- **Qué es:** como Amazon Flex: al entregar, el conductor elige dónde quedó el paquete (`LUGARES_ENTREGA`: destinatario, recepción, puerta, buzón, otro); el servidor lo valida y lo guarda en el evento de entrega (`metadatos_json.lugar`). La foto lleva el consejo «que se vea el lugar y sin personas». Se termina con `Deslizar` (piezas de Flex), no con un toque; con lector de pantalla, la acción «activar».
- **Candado:** `flexRutas.test.ts` («se guarda una de las cinco opciones; otra cosa se rechaza»).
