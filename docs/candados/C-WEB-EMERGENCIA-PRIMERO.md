## C-WEB-EMERGENCIA-PRIMERO — en peligro, primero el número de emergencias del país; el aviso a Divoox va después (27 dic 2026, autorizado por Richard) — todos los países · web

- **Qué se rompía:** en el enlace del viaje para otra persona (`/ride/<código>`), «Seguridad» esperaba la ubicación (hasta 4 segundos, o para siempre si la persona no contestaba el permiso) y después la respuesta del servidor. Solo entonces marcaba. Sin red marcaba siempre el 911, también en Colombia (123) y Perú (105), y la página decía «Avisamos al equipo» aunque el aviso no hubiera salido. Los términos no decían a quién llamar primero.
- **Causa real:** la llamada colgaba del final de la cadena ubicación → servidor, porque el número venía en la respuesta del aviso.
- **Qué se hizo:**
  - `seguridad` en `apps/panel/src/sitio/ViajeCompartido.tsx` marca en el mismo toque con `numeroEmergencia` (compartido) y el país del viaje. El aviso sale enseguida, sin ubicación y con `keepalive`, para que sobreviva al paso a la llamada. La ubicación, si llega, va al mismo caso con su edad (`edadS`). Si el primer aviso falla se manda otra vez a los 10 segundos como mucho. Una ubicación que llega pasados 4 minutos no se manda: abriría un caso nuevo.
  - «Avisamos al equipo» solo se muestra si el servidor contestó que sí.
  - `legales.ts`: sección 13 de los Términos de uso y sección 6 de los Términos para repartidores.
- **Falta en el servidor (sin esto NO se publica):** `GET /datos/publico/viaje/:codigo` todavía no entrega `pais`; sin él la página marca 911 en todos los países. Va en `apps/servidor/src/rutas/viajesPasajero.ts`, que lleva `fase-emergencia-ubicacion-fresca-26dic`.
- **Números:** Perú 105, línea de emergencia de la Policía Nacional (diario oficial El Peruano, 8 dic 2026). El 911 de Perú está en pruebas en cinco distritos de Lima (agencia Andina, 21 may 2026): revisar cuando abra en todo el país.
- **Volver a aceptar los términos:** no se pide. Eso lo decide `VERSION_TERMINOS` (`packages/compartido/src/terminos.ts`), que no cambió; aquí solo cambia la fecha a la vista.
- **Cómo comprobar:** `npx vitest run apps/panel/src/sitio/ViajeCompartido.test.tsx apps/panel/src/sitio/legales.test.tsx --coverage.enabled=false`. ROJO visto en la Mac el 26 dic con el código de antes: 10 del viaje y 2 de los términos.
- **Qué NO tocar:** nada puede ir antes de la llamada, ni una espera, ni una pregunta, ni un permiso. No quitar `keepalive`. No prometer tiempos ni ayuda en los textos. No escribir «911» en los términos: el número cambia por país.
