# Camila · Ya no ofrece un código para subir al viaje

Módulo: camila
Tipo: normal
Autor: desarrollador, rama fase-inicio-sin-codigo-26dic
Ordenó: Gerencia
Cita: «Comprueba que no queda ningún interruptor ni texto que lo ofrezca, en cliente, Driver, panel, Docs y Camila»
Commit: a748fd4ba79511a5573d8aedd49d76e84dbbd3ae

## Qué se cambia

Dos textos de lo que Camila sabe, sin tocar su lógica. En `apps/servidor/src/camila/conocimiento.ts`, la respuesta de «viaje para otra persona» (español e inglés) deja de prometer «su código para subir» y dice que no hace falta ningún código. `apps/servidor/src/camila/docsPublicos.ts` se regeneró con `node scripts/camila/generar-docs.mjs` desde las guías públicas corregidas. Aplica a todos los países.

## Por qué

Richard ordenó quitar el código del pasajero. Desde este cambio solo lo lleva el viaje de un menor (C-INICIO-IMPOSIBLE-DE-OLVIDAR). Si Camila no se corrige, le diría a la gente que espere un código que ya no llega, y eso vuelve a generar los casos de soporte que se quieren evitar.

## Riesgo y consecuencias

Son textos: no cambia ninguna regla, ningún modelo ni ningún envío, y no toca dinero. Lo que puede salir mal es que Camila conteste algo que no coincide con la app si el texto llega antes que el servidor; van en el mismo cambio. Las pruebas de la carpeta de Camila pasan.

## Cómo se vuelve atrás

Revertir el commit citado por el tren y volver a correr el guion que genera las guías.

## Respuesta del dueño

Contesta: revisor-calidad

Qué gana: Camila deja de prometer un código que ya no llega en el viaje para otra persona, igual que la app y las guías. Todos los países.

Qué puede romper: nada de su lógica; son dos textos y las guías regeneradas. Si saliera sin el cambio del servidor, diría que no hay código cuando todavía lo hay. Van juntos y no se separan.

¿Puede esperar a la 1.0?: no

Revisado el 26 dic 2026 sobre el commit a748fd4ba79. La orden llegó por Gerencia, como dice el papel; no la leí de mano de Richard. El cambio de Camila está bien, pero NO se firma todavía: la rama está devuelta por el cobro del inicio tardío y por el crédito del conductor, en `apps/servidor`.
