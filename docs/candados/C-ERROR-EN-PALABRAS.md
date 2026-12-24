# C-ERROR-EN-PALABRAS — un dato mal escrito nunca sale como mensaje de fábrica en inglés

- **Alcance:** todos los países · servidor (todas las apps y paneles) y Driver.
- **Qué se rompió (24 dic 2026, Richard, prueba en un teléfono real):** en la billetera de Driver, al canjear un código de recarga corto o vacío, salió arriba «Too small: expected string to have >=6 characters». Era el mensaje de fábrica del validador del servidor, en inglés y sin decir qué casilla.
- **Causa:** `leerCuerpo` (`apps/servidor/src/validar.ts`) pasaba tal cual el mensaje del validador cuando la regla no tenía un aviso escrito por nosotros. Le podía pasar a cualquier persona en cualquier formulario con una regla sin aviso propio.
- **Qué se hizo:**
  - Servidor: `avisoParaPersonas` cambia todo mensaje de fábrica por «Falta un dato o está mal escrito. Revísalo e inténtalo de nuevo.» (y su versión en inglés). Los avisos escritos por nosotros pasan igual que antes.
  - Driver: el código de recarga incompleto se avisa en la app, con su texto, sin ir al servidor.
- **Cómo comprobar:** `npx vitest run apps/servidor/src/errorEnPalabras.test.ts`.
- **Qué NO tocar:** no devolver `issue.message` del validador directo a una pantalla.
