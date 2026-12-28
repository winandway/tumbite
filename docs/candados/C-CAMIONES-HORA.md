## C-CAMIONES-HORA · la hora de recogida va en todo el camino del flete (28 dic 2026, Richard en su mudanza) — Venezuela, visible desde cualquier país · app del cliente, Driver, panel y servidor

- **Qué faltaba:** no había dónde poner a qué hora se recoge. Richard, que quería su camión a las 8 de la mañana, lo llamó grave.
- **Qué se hizo:** `camiones_cargas.hora` («HH:MM», opcional, en la hora de la ciudad de recogida) y la casilla `CampoHora` junto al día. Se ve en la carga, la lista y el chat del camionero, el aviso y el correo, el acuerdo, el flete, el recibo y el panel. Cambiarla retira el acuerdo que no se ha aceptado y avisa a los que ya contestaron, igual que cambiar el día.
- **Un solo dato:** el acuerdo lee la hora de la carga; no tiene copia propia. Si después de contratar se mueve el día, la hora queda igual.
- **Lo escrito a medias no se pierde en silencio:** `aMedias` (en `CampoHora` y `CampoFecha`) impide guardar «8:3» como si no hubiera hora.
- **Sin tocar a. m. o p. m.:** de 6 a 11 es la mañana; las 12 y de 1 a 5, la tarde. Se ve marcado y se cambia con un toque.
- **Cómo comprobar:** `npx vitest run apps/servidor/src/camiones/horaYEncargado.test.ts packages/compartido/src/horaDeRecogida.test.ts apps/cliente/src/camiones/seguirLaCarga.test.ts`. ROJO visto quitando la hora de lo que cuenta como cambio.
- **Qué NO tocar:** no volverla obligatoria; una app de antes no manda `hora` y eso significa «no la cambies», no «bórrala».
