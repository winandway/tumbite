## C-CAMIONES-ENCARGADO · quién recibe al camión lo ve el conductor solo con el acuerdo aceptado (28 dic 2026, Richard en su mudanza) — Venezuela, visible desde cualquier país · app del cliente, Driver y servidor

- **Qué faltaba:** quien contrata desde otro país no está en la recogida ni en la entrega, y el camionero no tenía a quién llamar.
- **Qué se hizo:** nombre y teléfono, opcionales, en cada punta (`recibe_recoger_*` y `recibe_entregar_*` en `camiones_cargas`). En el formulario salen cerrados, para que no estorben. En «Mis fletes» el conductor ve el nombre y «Llamarle».
- **Quién los ve:** el dueño de la carga siempre. El conductor, solo si SU acuerdo está aceptado y el flete no ha terminado. Nunca en la lista, el chat, el acuerdo propuesto, los avisos ni los correos. `acuerdoPublico` es la única puerta.
- **Cambiarlos no retira el acuerdo ni avisa a nadie:** no cambia el viaje.
- **Al borrar la cuenta se borran** (`borrarCuenta.ts`).
- **Cómo comprobar:** `npx vitest run apps/servidor/src/camiones/horaYEncargado.test.ts`. ROJO visto quitando las dos condiciones de `acuerdoPublico`.
- **Qué NO tocar:** no agregarlos a `mudanza` ni a ninguna respuesta de la carga para conductores; no poner un teléfono en otra pantalla de Camiones (`camiones.test.ts` lo exige).
