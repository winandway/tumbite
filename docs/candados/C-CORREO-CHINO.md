## C-CORREO-CHINO · un correo en chino sale entero, con su botón sano y en chino (22 dic 2026, prueba en producción de Camila para Somos China pedida por Gerencia) — todos los países · plantilla de correos del servidor

- **Qué se rompió:** Camila contestó bien en chino cómo imprimir las etiquetas, pero en el correo la dirección del panel venía pegada a la puntuación china («企业面板（https://divoox.com/panel/business）中标签的打印方式…»). El detector de enlaces se tragó el texto hasta el primer espacio: el botón llevaba a una dirección rota, la primera frase salió cortada («企业面板（ 4×6 英寸…»), y el botón («Open my panel») y el pie («Need help?») salieron en inglés.
- **Causa real:** en `aHtml` (`apps/servidor/src/correo.ts`) el enlace se buscaba con `https?://\S+`, que no se detiene en la puntuación china porque no deja espacios. Además, Camila manda los correos en chino marcados como inglés (en su módulo, `canales.ts`), y la plantilla solo conocía español e inglés.
- **Qué se hizo:**
  - Un enlace termina en el primer carácter que no es ASCII (`ENLACE`). Sin el enlace no quedan paréntesis vacíos.
  - La plantilla reconoce un correo en chino por su texto (`esCorreoEnChino`: al menos 20 caracteres chinos y más que letras latinas) y pone el botón, el aviso de baja y el pie en chino. Solo lo mira cuando el correo llega marcado como inglés, que es como Camila manda los suyos en chino. Un aviso interno en español que cita un mensaje en chino (ticket o caso de Camila) sigue en español (revisor-calidad, 22 dic).
  - Un enlace entre paréntesis se va con sus paréntesis.
  - `envolverCorreo` recibe un tercer dato, `zh`.
  - Un correo en español o en inglés con un nombre chino sigue en su idioma.
- **Cómo comprobar (vista en ROJO antes del arreglo):** `apps/servidor/src/correoChino.test.ts`, con el texto real del correo del 22 dic. Con el código de antes fallan tres pruebas: la del enlace, la del botón y el pie, y la de los paréntesis. Con la primera versión del arreglo falla la del aviso interno que cita un mensaje en chino.
- **Qué NO tocar:**
  - No volver a `\S+` para buscar enlaces.
  - No decidir el idioma del correo solo por el `idioma` que llega: un correo en chino llega marcado como inglés.
  - No mirar el chino en correos marcados en español o sin idioma: son avisos internos que citan al cliente.
