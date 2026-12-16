## C-PRACTICA-SIN-ATAJOS · la entrega de práctica y la cuenta de revisión del Driver siguen los mismos pasos que una entrega de verdad (1 dic 2026, revisión de Apple 5.6, plan del asesor por Gerencia) — todos los países · servidor

> **REEMPLAZADO el 11 dic 2026 por C-REVISOR-SIN-TRATO-ESPECIAL.** Ya no rige; queda como historia.

- **Qué se rompió:** la práctica marcaba «llegué» con 0 m sin mirar el GPS, «verificado» sin código, «entregado» sin foto y aceptaba «no puedo confirmar» sin soporte; además, en pedidos de verdad la cuenta de revisión no tenía la regla de 200 m ni las dos lecturas en la puerta. Apple lo puede leer como funciones que se saltan en la revisión.
- **Causa:** la práctica (C-ENTREGA-PRACTICA, 3 nov) se armó para que el revisor la viera desde Cupertino con los puntos fijos en Novi; por eso necesitaba atajos.
- **Qué se hizo:** la práctica se ubica alrededor de donde está el repartidor al verla y aceptarla (tabla `practica_ancla`): recogida ≈70 m al norte, entrega ≈70 m al sur. «Llegué», el código, la foto de la bolsa, la foto de la entrega, la puerta con dos lecturas y el «no puedo confirmar» se comprueban como en una de verdad. Se quitaron las tres excepciones `esRevisor` de distancia y de GPS en `rutas/operacion.ts`.
- **Cómo se comprueba:** `entregaPractica.test.ts` (en rojo con la práctica vieja) y `rutas/operacion.test.ts` › «la cuenta del revisor de las tiendas NO recoge ni entrega desde lejos».
- **Qué NO tocar:** no volver a dar excepciones por cuenta en los pasos de la entrega; si la revisión necesita algo, se resuelve con datos (dónde se ubica la práctica), nunca saltando una regla.
