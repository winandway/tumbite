## C-CAMILA-CONTESTADORES · al contestador automático de otro negocio no se le contesta; a la persona que saluda, sí (23 dic 2026, auditoría de Camila, Gerencia) — todos los países · servidor (Camila por WhatsApp)

- **Qué se rompió:** Camila les contestaba a contestadores automáticos de tiendas y oficinas («Gracias por comunicarte con…, ¿en qué podemos ayudarte?»), unos 45 mensajes en diez días.
- **Causa real:** `AUTOMATICO` (`camila/frecuentes.ts`) no cubría varias de sus frases, y las letras de adorno que usan muchos negocios no se leían como letras normales.
- **Qué se hizo:** once patrones nuevos y lectura de esas letras como normales (NFKC). Se guardan en el hilo sin contestar y sin abrir caso, como los demás. Medido sobre 1.832 mensajes de tres semanas: la regla vieja reconocía 78 y la nueva 94, sin perder ninguno y sin ninguna persona confundida entre los nuevos.
- **Cómo comprobar (vista en ROJO antes del arreglo):** `apps/servidor/src/camila/fotosYPromesas.test.ts`, tercer bloque: once negocios inventados que callan y diez mensajes de personas que sí se contestan.
- **Qué NO tocar:** un patrón nuevo entra con su ejemplo de negocio y con un mensaje parecido de una persona. «Gracias por…» solo no alcanza: tiene que venir con la oferta de ayuda o el aviso de que responden luego.
