# Ficha de investigación: pago dividido (saldo de la app + efectivo o pago móvil)

Fecha: 30 nov 2026 · Puesto: investigador · Proyecto: Divoox (solo lectura, no se tocó código)
País al que aplica la decisión: **Venezuela primero** (VES y USD); el patrón sirve igual para Colombia, Perú y EE. UU. con su moneda y sus métodos.
Pedido: el cliente tiene saldo prepagado en la app y paga el resto en efectivo o por pago móvil, en cualquier combinación. Cubrir Yummy, Ridery, Rappi, DiDi, Uber, inDrive y PedidosYa.

Etiquetas: **[DOC]** documentación publicada por la propia empresa · **[OBS]** observación pública (ficha de tienda de apps, prensa, guías de terceros) · **[INF]** inferencia nuestra · **[NV]** no verificable con fuentes públicas. **[REA]**: no se usó REA con hash. Es una ficha de mercado hecha solo con páginas públicas; las apps de terceros no se analizan con REA (límite legal del proyecto) y no se usaron cuentas, capturas de tráfico ni se saltó ninguna protección.

---

## 1. Resumen y recomendación

1. **Hallazgo central: ninguna de las siete empresas publica una regla completa de «saldo + efectivo + pago móvil» en un mismo pedido.** La mejor evidencia oficial es de Uber, y es parcial. Para Yummy, Ridery, Rappi, DiDi, inDrive y PedidosYa no hay página oficial que lo confirme ni lo niegue [NV]. Esto no prueba que no lo tengan; las ayudas de varias están detrás de la app.
2. **Lo que sí está documentado** (Uber, único con texto oficial suficiente): el saldo se aplica automáticamente **primero**, antes que cualquier otro método, y se combina con cualquier otro método [DOC]. El conductor ve el monto a cobrar en efectivo, registra lo que recibió realmente y el sistema ajusta (cobra la diferencia después, o abona el exceso como saldo al cliente) [DOC].
3. **Lo que pasa en Venezuela** (Yummy, Ridery, Yango): el saldo/billetera existe y se usa, pero el efectivo y el pago móvil van **directo al conductor o repartidor**, fuera del sistema; la plataforma cobra su parte al conductor con saldo prepago o deuda [OBS].
4. **Recomendación (una sola):** copiar el patrón de Uber, que es el único documentado y además encaja con nuestra regla de prepago del conductor:
   - el saldo del cliente se **aplica primero y completo hasta donde alcance**, siempre;
   - lo que falta se llama **«resto a pagar en mano»**, se fija en el pedido en dólares (centavos enteros) y se muestra convertido a bolívares con la tasa del día y su fecha;
   - el conductor ve **un solo número grande: «Cobra en mano: X»**, con su equivalente en Bs y la tasa; si el cliente no debe nada en mano, la pantalla dice «Ya pagado con saldo, no cobres nada»;
   - el conductor **registra lo recibido**; si es menos, la diferencia queda como deuda del cliente en su siguiente pedido; si es más, la diferencia se abona como saldo al cliente (el «vuelto como saldo»);
   - el saldo se **reserva al pedir y se descuenta al terminar** [INF, ver 4.2].

---

## 2. Matriz por plataforma (con fuente)

Fuentes numeradas, enlaces completos al final.

### 2.1 Uber (Uber Cash y «pago en efectivo»)

| Pregunta                                                | Hallazgo                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ¿Combina saldo con otra forma de pago?                  | **Sí.** «Puedes usar Uber Cash junto con cualquier otro método de pago»; los fondos no vencen [DOC, 1, 2]. La versión de Perú dice «en combinación con cualquier otro método de pago» [DOC, 3].                                                                                                                                                                                                                                                                                   |
| ¿Y con efectivo en el mismo viaje?                      | **No lo dice.** Las páginas de Uber Cash no tratan el efectivo. Las de efectivo no tratan Uber Cash [NV]. En la página de Uber Money de México, Uber Money es un método que se elige en la app («tu pago será realizado con el saldo disponible») y no aclara si se puede dividir [DOC, 4].                                                                                                                                                                                       |
| ¿Cuándo se descuenta?                                   | Uber Cash «se aplica automáticamente a todos los viajes y pedidos, antes que otras formas de pago» [DOC, 1]. El momento exacto (al pedir o al terminar) **no se publica** [NV]; el recibo final indica si se aplicó bien [DOC, 1].                                                                                                                                                                                                                                                |
| Saldo justo, cero o precio final distinto               | Saldo cero: el pago va al otro método [INF, consecuencia de «antes que otras formas»]. Si el precio final cambia: no hay texto específico [NV]. En efectivo, el conductor registra el monto real recibido, aunque difiera del previsto [DOC, 5].                                                                                                                                                                                                                                  |
| ¿Cómo ve el conductor cuánto cobrar en mano?            | Viajes: la app muestra el monto exacto a cobrar al llegar a la recogida, junto con los detalles del viaje; el monto incluye peajes [DOC, 6]. EE. UU.: botón «Cobrar pago» al terminar [DOC, 5]. Reparto (Uber Eats): al entregar, una caja verde dice «cobrar en efectivo» y al tocarla muestra el monto; el consejo es llevar cambio [DOC, 7]. México (socios flotilleros): «la app muestra al final del viaje el monto que debe cobrar» [DOC, 8].                               |
| Si el cliente paga de menos                             | El conductor ingresa lo recibido; el pasajero confirma en unos 20 segundos; Uber ajusta el saldo del conductor para que reciba la diferencia [DOC, 6]. En EE. UU.: Uber contacta al pasajero para cobrar la diferencia [DOC, 5]. Colombia: «en tu siguiente viaje se te cobrará lo que quedó pendiente» [DOC, 9]. Reparto: opción «el cliente no pagó todo», se registra lo recibido, el conductor igual gana, y no se entrega el pedido si no entrega todo el efectivo [DOC, 7]. |
| Si el cliente paga de más (vuelto)                      | El conductor no está obligado a dar cambio; el excedente se descuenta del saldo del conductor y se abona al pasajero **como Uber Cash** [DOC, 5, 6]. Sin pantalla de confirmación en ese caso [DOC, 6].                                                                                                                                                                                                                                                                           |
| Si dice «no recibí el efectivo» / el pasajero cuestiona | El conductor puede reportar $0.00 y seguir el mismo proceso; si el pasajero no responde, botón «El usuario no puede responder» y sus ganancias quedan protegidas aunque el pasajero cuestione después [DOC, 6].                                                                                                                                                                                                                                                                   |
| Cancelación a mitad                                     | No hay texto específico para saldo + efectivo [NV]. Se puede cancelar antes de recoger si el conductor no se siente seguro [DOC, 5].                                                                                                                                                                                                                                                                                                                                              |
| Bolívares con tasa                                      | **No aplica**: Uber no opera en Venezuela [INF].                                                                                                                                                                                                                                                                                                                                                                                                                                  |

### 2.2 Yummy (Venezuela: Yummy Rides y Yummy Wallet / «Saldo»)

| Pregunta                                  | Hallazgo                                                                                                                                                                                                                                                                                                                                                              |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ¿Combina saldo con efectivo o pago móvil? | **[NV].** No hay página oficial. Guías de terceros listan los métodos: débito inmediato, pago móvil, Zelle, efectivo, tarjeta internacional y «saldo en el perfil», citando el centro de ayuda de julio de 2024, con la advertencia de que «la que vale es la que te muestra la app» [OBS, 10]. Ninguna describe una mezcla dentro de un mismo viaje.                 |
| ¿Cuándo se descuenta el saldo?            | [NV]. El saldo se carga antes (pago móvil o Zelle) y se usa para pagar el viaje [OBS, 10]. En 2021 la recarga con pago móvil se acreditaba tras reportar el pago en un formulario de la app [OBS, 11].                                                                                                                                                                |
| Saldo justo, cero o negativo              | [NV]. Una reseña en la tienda menciona un «wallet» en negativo tras un problema con un cupón [OBS, 12]. El saldo de Yummy también se usa como cuenta de deuda del conductor (ver abajo).                                                                                                                                                                              |
| ¿Cómo ve el conductor cuánto cobrar?      | [NV] (no hay descripción pública de su pantalla). Lo publicado: si el pasajero paga en efectivo o pago móvil directo, «ese dinero llega directo» al conductor; la comisión se le descuenta «por saldo en los próximos viajes», con tope de unos 10 dólares de deuda; pasado el tope se le bloquean los viajes de pago móvil y corporativos hasta que pague [OBS, 13]. |
| Cancelación / «no recibí el efectivo»     | [NV]. El texto de conductor no menciona cancelaciones [OBS, 13].                                                                                                                                                                                                                                                                                                      |
| Bolívares con tasa                        | [NV] para la app. Las guías de conductor hablan en dólares sin mencionar tasa [OBS, 13]. En la ficha previa del proyecto, para pedidos de comida, el pago móvil iba «directamente al repartidor» y la app no era quien movía el dinero [OBS, ficha 2026-10-18-pagos-venezuela].                                                                                       |
| Contexto legal                            | En 2022 SUDEBAN frenó a Yummy: la recarga del saldo quedó suspendida «hasta nuevo aviso» y se podía gastar pero no recargar, según prensa; luego regresó el pago móvil directo al conductor [OBS, ficha 2026-10-18-pagos-venezuela, citando prensa]. Esto afecta cómo se diseña un saldo en Venezuela y sube a Richard (sección 7).                                   |

### 2.3 Ridery (Venezuela)

| Pregunta                                  | Hallazgo                                                                                                                                                                                                                                                            |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ¿Combina saldo con efectivo o pago móvil? | **[NV]** como regla oficial. La ficha de la tienda de apps sí confirma que **existe un saldo/billetera**: se ve el saldo y el historial en el módulo de recargas (5.10.0), recarga instantánea con débito inmediato (5.12.0), bonos en recargas (5.11.1) [OBS, 14]. |
| Cuándo se descuenta / saldo negativo      | **Dato valioso:** «puedes pedir un viaje con saldo negativo pagando el monto pendiente más el costo del servicio» (5.10.1) [OBS, 14]. Es decir, la deuda del cliente se cobra en el siguiente pedido, igual que en Uber Colombia.                                   |
| Efectivo                                  | «La validación de efectivo se hace antes de que comience el viaje» (5.17.0) [OBS, 14]: el sistema comprueba antes de empezar que el cliente puede pagar en efectivo (probablemente por saldo negativo o deuda) [INF].                                               |
| Pago móvil y reembolsos                   | Si se cancela un viaje pagado con pago móvil, **reembolso automático**; se muestran todos los bancos al elegir pago móvil; reembolso parcial del monto del viaje con métodos seleccionados (5.11.1) [OBS, 14].                                                      |
| ¿Cómo ve el conductor el monto en mano?   | [NV]. Prensa: el conductor recibe el 75 % y la plataforma el 25 % [OBS, ficha 2026-11-02-comision-prepago-conductores].                                                                                                                                             |
| Cancelación / «no recibí el efectivo»     | [NV] fuera del reembolso del pago móvil.                                                                                                                                                                                                                            |
| Bolívares con tasa                        | [NV] para Ridery; la página de la tienda no trae tasas ni precios en bolívares [OBS, 14].                                                                                                                                                                           |

### 2.4 Rappi (RappiCréditos, RappiCuenta, RappiPay)

| Pregunta                     | Hallazgo                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ¿Combina saldo con efectivo? | **[NV] oficial.** Reportes de usuarios (no confirmados por Rappi): al elegir créditos, a veces solo se permite tarjeta y no efectivo; en otros casos el efectivo aparece «no disponible» [OBS débil, 15]. Guía de usuarios de Argentina: se arma el pedido y en el pago el descuento depende de si los créditos son generales o solo de envío [OBS débil, 15]. En Brasil, los créditos de bienvenida solo pagan el envío y el pedido exige otro medio [OBS, 16]. |
| Cuándo se descuenta          | [NV]. Reclamos describen cancelaciones tras descontarse dinero por PSE sin reintegro automático [OBS débil, 15].                                                                                                                                                                                                                                                                                                                                                 |
| Qué pasa si se cancela       | **Colombia, prensa de oct 2026:** las devoluciones deben ir al medio de pago original, sin condicionarlas a aceptar saldo a favor (RappiCréditos) [OBS, 17]. Dato importante para nuestra regla de reembolso.                                                                                                                                                                                                                                                    |
| Recarga con efectivo         | En Colombia, la RappiCuenta se recarga en efectivo en puntos de recaudo (Puntored), con abono inmediato y sin comisión [OBS, 18].                                                                                                                                                                                                                                                                                                                                |
| Conductor / efectivo en mano | [NV]. No hay página pública que muestre la pantalla del repartidor.                                                                                                                                                                                                                                                                                                                                                                                              |
| Bolívares con tasa           | **No aplica**: Rappi no opera en Venezuela [INF].                                                                                                                                                                                                                                                                                                                                                                                                                |

### 2.5 DiDi (DiDi Pay / saldo)

| Pregunta                              | Hallazgo                                                                                                                                                                                                                                                                                                                                         |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| ¿Combina saldo con efectivo?          | **[NV].** Ni la ficha de la tienda ni las guías públicas lo confirman. La ficha de la tienda dice que se puede pagar con tarjeta, en la app o en efectivo (según ciudad) [OBS, 19]. Una guía de DiDi trata «saldo DiDi» y «efectivo» como **alternativas** si un método es rechazado, no como combinación [OBS, 20].                             |
| Cuándo se descuenta, saldo justo/cero | [NV].                                                                                                                                                                                                                                                                                                                                            |
| Monto en mano                         | [NV] para la pantalla del conductor de viajes. En DiDi Food Colombia, el repartidor que cobra en efectivo acumula **saldo negativo** con tope por ciudad, recibe un aviso al acercarse y recarga con código en Baloto o Efecty [DOC, 21]. La página no dice cómo se muestra el monto a cobrar ni cómo afectan cupones o saldos del cliente [NV]. |
| Cupones y efectivo                    | Términos de un programa de DiDi Food Colombia: el cupón solo vale en pedidos con un pago efectivo mínimo de COP 9.900, y un cupón por orden [OBS, 22].                                                                                                                                                                                           |
| «Pon tu precio» (México)              | Una vez acordado, el precio queda fijo y se puede pagar en efectivo o tarjeta [OBS, 23].                                                                                                                                                                                                                                                         |
| Si el conductor marca «no pagado»     | Un reportaje de México cuenta casos en que el conductor marcó el viaje como no pagado y el usuario tuvo que pagar otra vez, sin rastro en la plataforma [OBS débil, 24]. Es el riesgo que hay que cerrar con evidencia compartida (sección 5).                                                                                                   |
| Bolívares con tasa                    | **No aplica**: DiDi no opera en Venezuela [INF].                                                                                                                                                                                                                                                                                                 |

### 2.6 inDrive

| Pregunta                     | Hallazgo                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| ¿Billetera del pasajero?     | **[NV].** No se encontró «billetera» de pasajero en fuentes oficiales; una guía de terceros dice que normalmente no hay recargas y que en algunos países hay opción de saldo desde «Cuenta» [OBS débil, 25].                                                                                                                                                                                                             |
| Efectivo vs. pagos digitales | Lo que sí hay: pago directo al conductor en efectivo, y en algunos países pagos en la app (por ejemplo tarjeta en Brasil desde 2023, con comisión distinta: 13,9 % con pago en la app frente a 9,9 % descontada del saldo del conductor si le pagan directo) [OBS, 26]. Esto confirma la lógica de **«el conductor tiene un saldo prepago que absorbe la comisión del efectivo»**, igual que nuestra decisión del 2 nov. |
| Resto de preguntas           | [NV].                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Bolívares                    | **No aplica** a Venezuela [INF].                                                                                                                                                                                                                                                                                                                                                                                         |

### 2.7 PedidosYa

| Pregunta                     | Hallazgo                                                                                                                                                                                                                                                                                                                                                                        |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ¿Combina saldo con efectivo? | **[NV].** No hay ayuda oficial legible; solo reclamos de usuarios sobre efectivo que desaparece como opción después de usar tarjeta [OBS débil, 27].                                                                                                                                                                                                                            |
| Venezuela                    | Prensa: flujo de pago móvil donde la app **muestra el monto en bolívares y los datos bancarios**, el usuario transfiere desde su banco y vuelve a la app; el método pasó de «Efectivo y otros» a «PedidosYa Pagos» [OBS, ficha 2026-10-18-pagos-venezuela, citando HispanoPost]. Lanzamiento: pago en línea, efectivo y pago móvil al momento de la entrega [OBS, misma ficha]. |
| Resto de preguntas           | [NV].                                                                                                                                                                                                                                                                                                                                                                           |

### 2.8 Referencias extra útiles (no pedidas, pero resuelven huecos)

- **Yango Ride Venezuela (ago y may 2026):** muestra el precio final **en bolívares y en dólares antes de iniciar el viaje**, con la tasa oficial del BCV del día («lo que ves es lo que pagas»); integró pago móvil y tarjetas dentro de la app [OBS, 28, 29]. Es la referencia más cercana a «cómo mostrar bolívares con la tasa del día» en Venezuela.
- **Wibo (billetera de comercios, fuera de nuestra lista):** «la orden debe pagarse en su totalidad con el saldo de la billetera»; si no alcanza y el comercio tiene otros métodos, se paga la diferencia con ellos; si no, se reduce el pedido [DOC, 30]. Ejemplo textual de regla «saldo primero, diferencia con otro método».
- **«Pago mixto» en Venezuela:** hay prensa que lo describe como fenómeno de comercios con pagos en parte efectivo y parte pago móvil, que ralentiza el cobro [OBS, ficha 2026-10-18-pagos-venezuela, citando NTN24]. Confirma que el cliente venezolano **ya paga así en la calle**.

---

## 3. Qué sale de la comparación: el estándar común

[INF] construido sobre lo documentado (Uber, Yango, Ridery, Rappi Colombia, Wibo) y sobre lo que es obvio en dinero:

1. **Saldo primero, siempre, hasta donde alcance.** Uber lo dice textual [DOC, 1]; Wibo igual [DOC, 30]. El cliente no elige «cuánto saldo usar» por defecto (la excepción es un interruptor «usar mi saldo», como Uber, que se puede quitar eligiendo otro método antes de pedir [DOC, 4]).
2. **El resto lo paga con un solo método**: efectivo o pago móvil, nunca tres. «En cualquier combinación» queda así: saldo + efectivo, saldo + pago móvil, saldo solo, efectivo solo, pago móvil solo. Mezclar efectivo y pago móvil en la misma entrega no lo trae ningún grande documentado [NV]; en la calle sí ocurre (pago mixto) [OBS]; ver casos raros.
3. **El conductor ve un solo número: lo que cobra en mano.** Uber: monto exacto al llegar o al terminar, y caja verde en reparto [DOC, 6, 7]. No ve el saldo del cliente ni cuánto se descontó (privacidad) [INF].
4. **El conductor registra lo realmente recibido.** Uber [DOC, 5, 6, 7]. Es la única fuente de verdad de lo que pasó en la mano.
5. **Menos de lo debido: deuda del cliente cobrada en su siguiente pedido; el conductor igual gana.** Uber Colombia, Uber reparto, Ridery (saldo negativo) [DOC/OBS, 7, 9, 14].
6. **Más de lo debido: se abona al cliente como saldo; el conductor no está obligado a dar vuelto.** Uber [DOC, 5, 6]. En Venezuela esto resuelve la escasez de billetes pequeños y de bolívares (prensa de julio de 2026 reporta escasez de billetes) [OBS, ficha 2026-10-18-pagos-venezuela]. La ficha previa ya cita el mismo patrón en una app venezolana de reparto: si no hay cambio, el monto a favor «se abona a tu Wallet» [OBS, misma ficha].
7. **La comisión del efectivo sale del saldo prepago del conductor** (Uber con saldo negativo, inDrive con saldo del conductor, Yummy con tope de deuda, DiDi Food con saldo negativo y tope) [DOC/OBS, 8, 13, 21, 26]. Coincide con la decisión de Divoox del 2 nov.
8. **Reembolso al método original, no a saldo obligatorio.** Rappi Colombia, oct 2026 [OBS, 17]; Ridery reembolsa pago móvil automáticamente al cancelar [OBS, 14]. Con pago dividido: cada parte vuelve a donde salió; lo que fue efectivo en mano no tiene reembolso en mano, se devuelve como saldo (Uber hace eso con el exceso [DOC, 5]) [INF].
9. **Bolívares: precio final en dólares y en bolívares antes de pedir, con la tasa BCV del día.** Yango [OBS, 28]. El pago móvil muestra monto en Bs y datos bancarios; el cliente transfiere y vuelve (PedidosYa) [OBS]. Nuestra pieza de tasa ya existe (ver «Qué hay hoy», sección 6).

---

## 4. Diagrama del flujo (texto)

### 4.1 Elegir cómo se paga

```
Cliente en carrito
  Total del pedido: T (USD, centavos)  → mostrado también en Bs con tasa BCV del día + fecha
  Saldo disponible: S (USD, centavos)
  Interruptor «Usar mi saldo» (activo por defecto si S > 0)

  si S >= T  → pago = saldo completo. Resto en mano = 0. No se pregunta nada más.
  si 0 < S < T → saldo cubre S. Resto R = T - S.
                 Pregunta única: «¿Cómo pagas los R restantes?»  [efectivo en mano] [pago móvil]
  si S = 0   → R = T. Mismo selector (efectivo / pago móvil / tarjeta si está habilitada).

  Se muestra en una línea: «Saldo −S · Resto R (Bs X a tasa Y del día Z)».
```

### 4.2 Reserva y cobro

```
Al pedir (confirmar):
  - Se RESERVA S en el saldo del cliente (queda apartado, no gastado) [INF]
  - Se fija R en el pedido: «resto_en_mano_centavos» y su moneda de cobro
  - Se guarda la tasa usada (valor + fecha + fuente) para auditoría

Durante el pedido:
  - Conductor ve: «Cobra en mano: R  (≈ Bs X, tasa Y)»  |  o «Ya pagado, no cobres»
  - Si el precio final cambia (artículo agotado, propina, recargo):
       delta se aplica PRIMERO al saldo si hay saldo libre; si no, sube o baja R
       el cliente ve el cambio antes de entregar (aviso), no en la puerta

Al entregar:
  - Conductor registra «Recibí: M» (efectivo) o confirma pago móvil con referencia
  - M = R         → se consume la reserva (saldo gastado), pedido cerrado
  - M < R         → saldo gastado; diferencia (R−M) queda como deuda del cliente
                     (se cobra en su siguiente pedido, como Uber Colombia / Ridery)
  - M > R         → exceso (M−R) se abona al saldo del cliente (vuelto como saldo)
  - Comisión de Divoox sobre el efectivo → se descuenta del saldo prepago del conductor
```

### 4.3 Cancelación

```
Cancela ANTES de que el conductor salga   → se libera la reserva completa. Nada cobrado.
Cancela con conductor en camino / ya compró → se cobra el cargo de cancelación del país;
                                              sale primero de la reserva de saldo;
                                              el resto queda como deuda del cliente.
Cancela el restaurante o el conductor       → se libera la reserva completa. El cliente no paga nada.
Pago móvil ya recibido y cancelado          → reembolso automático al mismo banco
                                              (Ridery lo hace automático [OBS]) o, si no es
                                              posible, como saldo con aviso claro.
```

---

## 5. Casos raros

| Caso                                                                        | Qué hace el sistema [INF salvo que se indique]                                                                                                                                                                                                                                                                                                                                                                 |
| --------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Saldo justo** (S = T)                                                     | Todo con saldo, sin cobrar nada en mano. El conductor ve «Ya pagado». Es la entrega más simple y la que más conviene empujar.                                                                                                                                                                                                                                                                                  |
| **Saldo cero**                                                              | Sin interruptor de saldo; solo el selector de efectivo/pago móvil.                                                                                                                                                                                                                                                                                                                                             |
| **Saldo mayor que el total**                                                | Se usa solo T. El resto del saldo queda intacto.                                                                                                                                                                                                                                                                                                                                                               |
| **El precio final cambia después de pedir**                                 | El cambio se aplica primero a saldo libre; si no hay, a R. Se avisa al cliente antes de la entrega y se actualiza la pantalla del conductor. Si R sube por encima de un tope razonable (propuesta: 20 %), el cliente confirma o cancela sin cargo [INF].                                                                                                                                                       |
| **El cliente paga de menos en mano**                                        | El conductor registra lo recibido; lo que falta se vuelve deuda del cliente, cobrada en su siguiente pedido [DOC, 7, 9]; el conductor igual gana [DOC, 7]. El cliente no puede pedir efectivo de nuevo mientras tenga deuda, como la validación previa de Ridery [OBS, 14].                                                                                                                                    |
| **El cliente paga de más en mano**                                          | Excedente a saldo del cliente (vuelto como saldo) [DOC, 5, 6].                                                                                                                                                                                                                                                                                                                                                 |
| **El conductor dice «no recibí el efectivo» y el cliente dice «sí pagué»**  | Uber da dos salidas: el conductor registra lo recibido (incluso 0) y sus ganancias quedan protegidas; el cliente confirma o disputa en la app [DOC, 6]. Propuesta: el caso abre una revisión del equipo con los dos registros; mientras tanto el conductor cobra su pago garantizado y la diferencia queda «en revisión» (no deuda) [INF]. Es el hueco que Uber México deja abierto en prensa [OBS débil, 24]. |
| **Cliente dice que ya pagó el resto por pago móvil, el conductor no lo ve** | No existe consulta abierta que diga si le llegó un pago móvil a una cuenta personal; solo se verifica en cuentas con acceso autorizado o por confirmación del receptor [OBS, ficha 2026-10-18-pagos-venezuela]. Por eso: el conductor confirma «Recibí» con la referencia o toca «No me llegó»; sin confirmación del conductor, no se da por pagado.                                                           |
| **Cancelación a mitad con pago móvil ya enviado**                           | Reembolso automático al banco de origen si Divoox cobró; si el pago móvil fue directo al conductor, el conductor lo devuelve o Divoox lo compensa de su saldo prepago y lo registra [INF, a decidir con Richard si interviene dinero].                                                                                                                                                                         |
| **Efectivo y pago móvil juntos para el resto**                              | No es un caso soportado por ningún grande [NV]. Propuesta: un solo método para el resto en la primera versión; el «pago mixto» de la calle se resuelve con el interruptor de saldo (parte digital) y un solo medio en mano.                                                                                                                                                                                    |
| **Saldo de otro país o moneda**                                             | No se mezcla. El saldo vive en la moneda del país del cliente (Uber: solo se usa en el país donde se compró [DOC, 3]).                                                                                                                                                                                                                                                                                         |
| **Sin conectividad del conductor al cobrar**                                | Registro local y sincronización después; el conductor no pierde el pago. Se aplica la misma regla que la pausa sin señal del proyecto.                                                                                                                                                                                                                                                                         |
| **Tasa del día cambia entre pedir y entregar**                              | El monto en Bs se fija al pedir y se guarda con su tasa; si el cliente paga por pago móvil, el monto en Bs es el de esa tasa fija (se acepta una pequeña variación a favor o en contra, a decidir). Yango muestra «lo que ves es lo que pagas» antes de iniciar [OBS, 28].                                                                                                                                     |
| **Cliente con saldo pero Moto o servicio sin pago en mano**                 | Solo saldo; el selector de efectivo no aparece.                                                                                                                                                                                                                                                                                                                                                                |
| **Cliente que borra la cuenta con saldo**                                   | Saldo devuelto por el canal original o conservado según la ley del país; **sube a Richard** (dinero y legal).                                                                                                                                                                                                                                                                                                  |

---

## 6. Qué hay hoy en Divoox (solo lectura, no verificado a fondo)

- La pieza de tasa BCV existe desde el 28 oct (`docs/investigaciones-rea/2026-10-28-tasa-bcv.md`): lee la tasa una vez al día, la guarda con fecha y fuente, usa la última guardada si el BCV falla, y deja que la empresa fije su propia tasa. La caja de Flex ya muestra el total convertido con la tasa y su fecha [OBS, ficha propia].
- Prepago de conductores: comisión del 10 % descontada del saldo del conductor en Venezuela y Colombia (ficha 2026-11-02-comision-prepago-conductores) [OBS, ficha propia].
- Una búsqueda de términos de saldo del cliente en `apps/servidor/src`, `packages/compartido/src` y `docs` (saldo_cliente, billetera_cliente, pago_mixto, pagoMixto, saldo_prepago, cliente_saldo) **no encontró coincidencias**; la búsqueda fue corta y no equivale a una auditoría [NV].
- **Aviso para el desarrollador:** la bitácora (`BITACORA-AGENTES.md`, 26 nov 2026) menciona un trabajo «Saldo Divoox por lotes + regalos automáticos» en la rama `fase-saldo-regalos-auto`, con libro de movimientos, liberar por lotes y mezclas de prepago. Esa rama no está en `main`, no se leyó y no se sabe si el saldo es del cliente o del conductor [NV]. Antes de crear un saldo nuevo, revisar esa rama y reutilizar su libro de movimientos.
- Cobro al entregar ya existe (`apps/servidor/src/cobroAlEntregar.test.ts`, ficha 2026-10-16-cobro-al-entregar): registrar la entrega primero y cobrar después [OBS, ficha propia]. El pago dividido debe colgarse de ese mismo punto.

---

## 7. Lo que sube a Richard (👤)

Ningún puesto lo decide; va a `PENDIENTES.md` con 👤 cuando se construya:

1. **Que el cliente tenga saldo prepagado en Venezuela.** SUDEBAN le suspendió a Yummy la recarga de su saldo en 2022 [OBS, prensa citada en la ficha de pagos de Venezuela]. Custodiar fondos de clientes puede exigir licencia o empresa venezolana. Es tema legal y de dinero.
2. **Qué pasa con el saldo de una cuenta cerrada** y con los reembolsos en dinero real.
3. **Si Divoox compensa o no al conductor** cuando el pago móvil directo falla y el cliente reclama.
4. **Cualquier prueba con dinero real**: solo en el sitio de pruebas y con Stripe en modo prueba, como siempre.

---

## 8. Decisión recomendada (para el desarrollador)

1. **Una sola regla de aplicación:** saldo primero hasta donde alcance, resto con un solo método (efectivo en mano o pago móvil). Servidor es la fuente de verdad; las apps solo muestran.
2. **Datos en el pedido** (centavos enteros, USD como moneda base): `saldo_aplicado`, `resto_en_mano`, `metodo_resto`, `tasa_usada` (valor, fecha, fuente), `recibido_en_mano` (lo registra el conductor), `diferencia` (deuda o abono). Una columna nueva en tabla existente va en la lista de columnas del esquema (regla del proyecto), no suelta.
3. **Reserva al pedir, gasto al entregar.** La reserva no puede dejar el saldo del cliente en negativo; ante falla de red, el saldo se libera al cancelar o vence, nunca queda apartado para siempre.
4. **Pantalla del conductor:** un número grande «Cobra en mano», su equivalente en Bs con la tasa, y dos botones: «Recibí exacto» y «Recibí otro monto». Nada más. Sin ver el saldo del cliente.
5. **Pantalla del cliente:** una sola línea de resumen en el carrito («Saldo −X · Resto Y»), con el equivalente en bolívares y la tasa del día con fecha; el interruptor «Usar mi saldo»; el aviso si el precio cambia.
6. **Docs públicos:** guía en español e inglés con capturas, sin datos reales (ver reglas del proyecto). Antes de lanzar, país a país: solo Venezuela y Colombia si Richard autoriza el saldo del cliente.
7. **Pruebas de aceptación sugeridas** (cada una empieza en rojo):
   1. Saldo ≥ total: el resto en mano es 0 y la pantalla del conductor dice «Ya pagado».
   2. Saldo parcial + efectivo: el conductor ve exactamente R en centavos, y su equivalente en Bs calculado con la tasa guardada (no la de ese momento).
   3. Saldo cero + pago móvil: no se reserva nada; el monto en Bs coincide con el total en dólares por la tasa.
   4. El precio sube después de pedir: primero se consume saldo libre; si no hay, sube R; el cliente recibe aviso antes de la entrega.
   5. El conductor registra menos de R: queda deuda del cliente, el conductor igual recibe su pago, y el siguiente pedido cobra la deuda.
   6. El conductor registra más de R: el exceso aparece como saldo del cliente y no como ganancia del conductor.
   7. Cancelación antes de salir el conductor: reserva liberada al 100 %. Cancelación tarde: cargo del país tomado primero de la reserva.
   8. Reembolso con pago móvil: vuelve al método original; el saldo no se usa para reembolsar sin consentimiento.
   9. «El conductor dice que no recibió el efectivo»: abre revisión, conserva el pago del conductor y no convierte la diferencia en deuda del cliente hasta resolver.
   10. Dos pedidos al mismo tiempo con el mismo saldo: el segundo ve solo el saldo libre (concurrencia: no se gasta dos veces).
   11. Cambio de la tasa BCV entre pedir y entregar: el pedido conserva la tasa original y la muestra.
   12. Reintroducir el fallo (aplicar el saldo después del efectivo, o restarlo dos veces) hace fallar la prueba (regla de la prueba en rojo).
   13. Moneda y país: un saldo en una moneda no se aplica a un pedido de otro país.
   14. La ruta que lee la pantalla del conductor no escribe en la base (presupuesto de escrituras).

---

## 9. Límites de esta investigación

- No se pudo leer ninguna ayuda oficial de Yummy, Ridery, Rappi, DiDi, inDrive ni PedidosYa sobre pago dividido. Lo que se afirma de ellas sale de fichas de tiendas de apps, prensa o guías de terceros y está marcado [OBS] u [OBS débil]. Cualquier afirmación de «no lo permiten» sería [NV].
- Uber, Rappi y DiDi no operan en Venezuela [INF]; sirven por su lógica de pago, no por su monto en bolívares.
- Las reseñas y reclamos de usuarios (tuQuejaSuma, tiendas) se usaron solo como señales débiles.
- No se usó REA, no se tocaron cuentas ni apps de terceros, no se leyó tráfico ajeno.
- Lo que cambia por país (Venezuela, Colombia, EE. UU.) queda como configuración por país en el perfil del país del proyecto, no como condiciones sueltas.

---

## 10. Fuentes (enlaces)

Uber

1. Uber Cash, España: https://www.uber.com/es/es-es/ride/how-it-works/uber-cash/
2. Uber Cash, México: https://www.uber.com/mx/es/ride/how-it-works/uber-cash/
3. Uber Cash, Perú: https://www.uber.com/pe/es/ride/how-it-works/uber-cash
4. Uber Money, México (blog): https://www.uber.com/mx/en/blog/uber-money
5. Pago en efectivo para conductores, EE. UU. (lanzamiento): https://www.uber.com/us/es/blog/us-cash-launch
6. Viajes con pago en efectivo, México (conductor): https://www.uber.com/mx/es/drive/basics/cash-trips/
7. Entrega con efectivo (Uber Eats), México: https://www.uber.com/mx/en/drive/delivery/cash-delivery/
8. Viajes en efectivo y adeudos, México: https://www.uber.com/es-MX/blog/gestion-de-adeudos-socios-flotilleros
9. Preguntas sobre el pago en efectivo, Colombia: https://uber.com/es-CO/blog/preguntas-sobre-el-pago-en-efectivo

Yummy 10. Guía de métodos de pago de Yummy (tercero, cita el centro de ayuda de jul 2024): https://chofervenezuela.com/como-trabajar-en-yummy-rides/ y búsqueda: https://chofervenezuela.com/yummy-rides-pasajero-primer-viaje-gratis/ 11. Recarga con pago móvil, 2021 (publicación en X de un usuario): https://x.com/itcarrillob/status/1435227547353206789 12. Yummy Rides en la App Store: https://apps.apple.com/us/app/id1577004455 13. Guía de conductor, saldo y deuda (tercero): https://chofervenezuela.com/como-trabajar-en-yummy-rides/

- Prensa sobre SUDEBAN y Yummy: https://www.bloomberglinea.com/2022/09/28/sudeban-prohibe-a-entidades-bancarias-venezolanas-la-apertura-de-cuentas-o-transacciones-de-yummy/ y https://elsoldemargarita.com.ve/posts/post/id:246400/Empresa-de-delivery-reestructura-forma-de-pago-por-prohibici%C3%B3n-de-Sudeban

Ridery 14. Ridery en la App Store (notas de versiones): https://apps.apple.com/us/app/ridery/id1553877900

Rappi 15. Reclamos de usuarios (señal débil): https://tuquejasuma.com/rappi/reclamos/saber-como-usar-los-rappicreditos y https://tuquejasuma.com/rappi/reclamos/error-con-rappicreditos 16. RappiCréditos, Brasil (Tecnoblog): https://tecnoblog.net/responde/como-usar-rappicreditos-para-pagar-pedidos-e-fretes/ 17. Devoluciones al medio original, Colombia (Noticias RCN): https://www.noticiasrcn.com/economia/usuarios-de-rappi-tendran-cambio-clave-ya-no-podran-obligarte-a-aceptar-rappicreditos-1072971 y https://www.asuntoslegales.com.co/consumidor/rappi-no-puede-imponer-rappicreditos-para-devoluciones-4505152 18. RappiPay, recargas en efectivo (La República): https://www.larepublica.co/finanzas/rappipay-lanza-recargas-en-efectivo-con-puntored-para-impulsar-inclusion-financiera-4117078

DiDi 19. DiDi en la App Store: https://apps.apple.com/ar/app/didi-viajes-comida-y-pagos/id1362398401 20. Guía de fallas de DiDi (tercero): https://www.infozona.com.ar/?p=367160 21. DiDi Food Colombia, saldo negativo del repartidor: https://web.didiglobal.com/co/food/blog/evita-acumular-saldo-negativo/ 22. DiDi Club Colombia, términos: https://web.didiglobal.com/co/legal/co-club-didi.pdf 23. DiDi «Pon tu precio» (Xataka México): https://www.xataka.com.mx/aplicaciones/didi-sabor-a-mexico-app-permite-regatear-pagar-precio-viajes-para-tener-conductor-rapido/amp 24. Quejas por pagos en efectivo, México (Emprendedor): https://emprendedor.com/usuarios-uber-didi-denuncian-irregularidades-pagos/

inDrive 25. Guía de recarga (tercero): https://www.numeroservicioalcliente.com/ufaq/como-recargar-indriver 26. inDrive Brasil, pago con tarjeta y comisiones (Mobile Time, 2023): https://www.mobiletime.com.br/noticias/28/08/2023/indrive-adiciona-pagamento-por-cartao-de-credito-no-app-em-19-cidades-brasileiras/

PedidosYa y Venezuela 27. Reclamos de usuarios (señal débil): https://tuquejasuma.com/pedidos-ya/reclamos/no-me-deja-pagar-con-efectivo-3160854 28. Yango Ride Venezuela, precios en bolívares y dólares con tasa BCV (27 ago 2026): https://www.descubre.vc/noticia/yango-ride-implementa-precios-en-bol-vares-para-viajes-en-venezuela-2026-08-27 29. Yango Ride Venezuela, pago móvil y tarjetas dentro de la app (27 may 2026): https://www.descubre.vc/noticia/yango-ride-integra-pagos-digitales-y-lanza-la-funci-n-mizona-en-venezuela-2026-05-27 30. Wibo, preguntas frecuentes (saldo y diferencia con otros métodos): https://intercom.help/wibo/es/articles/11085944-preguntas-frecuentes

- Pago mixto en Venezuela (NTN24): https://www.ntn24.com/noticias-economia/pago-mixto-el-fenomeno-unico-en-venezuela-que-ralentiza-el-proceso-de-pago-407874
- Fichas previas del proyecto: `docs/investigaciones-rea/2026-10-18-pagos-venezuela.md`, `2026-10-28-tasa-bcv.md`, `2026-11-02-comision-prepago-conductores.md`, `2026-10-16-cobro-al-entregar.md`.
