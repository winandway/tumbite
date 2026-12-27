## C-CAMIONES-CERCA-DE-LA-CIUDAD · Al publicar una carga, las direcciones se buscan en la ciudad del flete y no donde está la persona (27 dic 2026, orden de Gerencia por el primer flete real) — Venezuela, desde cualquier país · servidor, cliente

- **Qué faltaba:** quien contrata desde otro país escribía «12 de Octubre» y la lista podía traer uno de otra ciudad de Venezuela. Elegirlo cambiaba la ciudad de la carga. Los lugares propios de la ciudad tampoco salían.
- **Causa real:** «Publicar carga» mandaba el país, pero no de qué ciudad. Sin punto, el servidor usa la ciudad de la cuenta o la de la conexión.
- **Qué se hizo:** `/datos/camiones/ciudades` trae el centro de cada ciudad (`lat`, `lng`) y `PantallaPublicar.tsx` se lo pasa a las dos casillas (`cerca`). Con la recogida ya marcada, la entrega se busca cerca de ella, como antes. No cambia el buscador común ni las demás pantallas.
- **Cómo comprobar (visto en ROJO):** `apps/cliente/src/camiones/datosDelServidor.test.ts` (las dos casillas buscan cerca de la ciudad elegida) y `apps/servidor/src/camiones/simulacion.test.ts`, caso 13.
- **Qué NO tocar:** es una preferencia, no un límite: una entrega en otra ciudad se sigue encontrando.
