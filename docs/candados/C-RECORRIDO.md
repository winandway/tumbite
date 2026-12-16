## C-RECORRIDO: el recorrido completo en el navegador y «¿Cómo hago…?» (13 oct 2026)

- **Qué es:** `npm run recorrido` arma Tumbite como en producción en esta computadora y recorre un pedido completo en inglés y en español (detalle en `docs/RECORRIDO.md`). Corre en cada publicación (paso «Recorrido completo de un pedido» de la revisión de GitHub); si falla, no se publica y quedan los rastros para ver qué pasó.
- **Comprobado en rojo:** con la firma del aviso de Stripe rota, la prueba falla enseguida.
- **Lo que destapó y se arregló en el camino:** nada roto en el producto; sí en la prueba: la oferta se iba a un repartidor de una corrida anterior (ahora la base sale nueva y el repartidor se desconecta al terminar) y las fotos se tomaban antes de que la pantalla cambiara (ahora espera cada cambio).
- **Capturas de Docs:** `npm run recorrido:capturas` las rehace con datos limpios. Las guías de pedir, seguir, calificar, empezar como restaurante, menú, pedidos, empezar a repartir, ofertas, el pedido de punta a punta y la guía nueva «Crear tu cuenta» las usan.
- **«¿Cómo hago…?»:** cada guía lleva sus preguntas (`preguntas` en `guias.ts`), hay una página que las junta con su enlace (`/docs/how-to` y `/es/docs/how-to`), el buscador de Docs encuentra por pregunta, cada guía muestra al final las preguntas que responde y la burbuja de ayuda del panel lleva ahí. Candados en `guiasPublicas.test.tsx` y `Docs.test.tsx` (en rojo comprobado).
- **No tocar:** si se cambia el texto de un botón que usa el recorrido, se cambia también en `e2e/recorrido/textos.ts` en el mismo trabajo.
