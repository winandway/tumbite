# Autorización para tocar un módulo congelado

Módulo: viajes
Tipo: normal
Autor: desarrollador (rama fase-llamada-que-suena-27dic)
Ordenó: Gerencia (sesión de control de Divoox)
Cita: «después prepárala en una sola versión: micrófono y colgar, «Contestar», el aviso de llamada que hoy abre «pedir Moto», el timbre largo y ofrecer su número o el chat también cuando cuelgas antes de que contesten.» (mensaje de Gerencia a la sesión de Driver, 27 dic 2026)
Commit: 40836020a870f470104ee774debd038aa680a95b y 9be359835f90adb9d19107e67d3286aec953a500
Firma: Gerencia, 27 dic 2026, para los commits 40836020a87 y 9be359835f9. Es firma de Gerencia, no palabras de Richard.

## Qué se cambia

apps/servidor/src/rutas/llamadaApp.ts: el aviso de la llamada pide el canal «llamada» y lleva su etiqueta; y al colgar quien llamaba antes de que le contesten, se avisa la perdida al otro. El mismo cambio va en apps/servidor/src/camiones/llamada.ts y apps/servidor/src/flexComprador/index.ts. No cambian los estados de la llamada, ni quién puede llamar, ni qué número se ve.

## Por qué

Contado en producción por la sesión de Driver, solo leyendo: 79 de 158 llamadas por la app las colgó quien llamaba sin respuesta. El aviso suena una vez, cerca de un segundo. Las apps nuevas traen un timbre de 42 segundos, y sin este cambio el servidor no lo usaría ni podría callarlo cuando quien llama cuelga.

## Riesgo y consecuencias

ALTO, porque «viajes» es un módulo de riesgo alto: firma Gerencia o Richard. Colgar no espera el aviso en producción (va después de responder) y un fallo del aviso no frena el colgar. A los teléfonos con las apps de hoy no les cambia nada: no declaran el canal. Si el reemplazo no callara el sonido, un teléfono con la app nueva podría timbrar hasta 42 segundos por una llamada ya colgada: no está medido. No toca dinero ni tablas.

## Cómo se vuelve atrás

Revertir el commit del servidor (git revert) y publicar: tarda lo que una publicación normal. Las apps nuevas siguen funcionando: reciben la llamada por el canal de siempre y timbran solo con la pantalla del viaje abierta.

## Respuesta del dueño

<!-- Copiada literal de la respuesta del dueño por el autor, por encargo de la coordinación. -->

**Contesta:** jefe-operaciones, dueño de «viajes», 27 de diciembre de 2026.

**¿Lo acepto?: Sí, con las condiciones de abajo.**

**Qué gana:** en las apps nuevas, la llamada entraría por su propio canal, con un timbre largo y no con un tono de un segundo. Si quien llama cuelga antes de que le contesten, el otro teléfono recibe «Llamada perdida», callada, que reemplaza a la que suena. No está demostrado que el timbre corto sea la causa de las 79 llamadas colgadas sin respuesta, de 158. Tampoco sirve a quien no tiene ningún teléfono con avisos.

**Qué puede romper:** a los teléfonos de hoy no les cambia nada. Lo comprobé leyendo el código: sin el canal declarado, la llamada sale como antes y la «perdida» no se manda. No cambian los estados de la llamada ni quién puede llamar, y no toca dinero ni tablas. El riesgo está en los teléfonos nuevos:

- **Timbre que no se calla.** Sería peor que hoy: hasta 42 segundos sonando por una llamada muerta. Que el reemplazo corte el sonido no está medido en ningún teléfono. La etiqueta que reemplaza en pantalla es, según Expo, solo de Android; en iPhone depende de otro campo y es más incierto.
- **Orden de llegada.** Si se cuelga muy rápido, la «perdida» podría llegar antes que el aviso que suena, y el teléfono sonaría después. Lo deduzco del código; no lo medí.
- **Carro.** La «perdida» tampoco lleva el servicio. Al tocarla en un viaje de Carro, saldría la cabecera de Moto, igual que hoy con el aviso de llamada.

**¿Puede esperar a la 1.0?: No.** La llamada ya está publicada y es la forma de encontrarse en un viaje. La mitad se cuelga sin respuesta y el aviso apenas suena. El cambio del servidor es chico y no toca a las apps instaladas. No es una emergencia: va por el camino normal.

**Condiciones, antes de mandar la app a la tienda:**

1. Medir en Android, con la app cerrada y la pantalla bloqueada, que suena y que se calla al colgar quien llama.
2. Probar también el colgado inmediato, a uno o dos segundos.
3. Si el timbre no se calla, no sale con el sonido largo.
4. En iPhone, si no se puede medir, el informe dice «construido, sin medir».
5. Después de publicar, volver a contar las colgadas sin respuesta. Si no bajan, la causa era otra.

## Cómo llega a main

Solo el servidor y lo que necesita de `packages/compartido` (`avisosCanal.ts` y su prueba), en un commit nuevo sobre main con el código idéntico al de los dos commits firmados. Condición 2 de Gerencia: «nunca la rama entera de Driver».
