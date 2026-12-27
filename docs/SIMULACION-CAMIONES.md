# Camiones: simulación de punta a punta antes de lanzar

Venezuela, se puede pedir desde cualquier país. Lectura del árbol de trabajo el 26 de diciembre de 2026.
No se corrió ninguna prueba ni compilación. Nada se probó en un teléfono ni en producción.
Otra persona editaba el servidor y la moderación mientras se leía.

Regla de Richard (26 dic 2026): sin esta simulación escrita no hay visto bueno del revisor ni tren.
Cada hueco se cierra aquí mismo: al arreglarlo, su veredicto pasa a «Resuelto» con el commit y la prueba.

**Cerrado después de la lectura:** el caso 21 (reportar y bloquear ya están en los dos chats y en la
ficha del camión, commit eaf3daeeae6, prueba `packages/movil/src/chatCamionesModeracion.test.ts`).
Sin ver en un teléfono.

**Servidor, segunda vuelta (26 dic 2026):** cada caso lleva abajo su línea «Servidor», con lo que quedó
construido y lo que no. Las pruebas están en `apps/servidor/src/camiones/simulacion.test.ts`, vistas en
rojo antes de construir. Los veredictos de arriba de esa línea son los de la primera lectura. Falta el
commit, conectar las pantallas y verlo en un teléfono.

**Cuenta de la primera lectura:** 0 casos resueltos del todo. 23 con hueco. 2 decididos sin construir
(5 y 6). 1 sin verificar (26). Sin tocar en el servidor: 7, 10, 20 y 23.

## Estado por caso, tercera vuelta (26 dic 2026)

Manda sobre los veredictos de abajo. «Construido» quiere decir con pruebas automáticas y **sin ver en un
teléfono**; «Medido» quiere decir visto en el emulador de Android 16. Nada está en producción.

| Caso | Estado          | Lo que queda abierto                                                                                                                   |
| ---- | --------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | Construido      | Marcar en «Tus cargas» que hay un acuerdo esperando                                                                                    |
| 2    | Construido      | Centrar la casilla de recogida en la ciudad escogida                                                                                   |
| 3    | Construido      | Cifra en bolívares y correo                                                                                                            |
| 4    | Construido      | «¿No ves tu ciudad?»                                                                                                                   |
| 5    | Medido          | **Sin probar:** el tramo del servidor al servicio de avisos de Expo                                                                    |
| 6    | Medido en parte | Suena si no hay otro aviso de Driver sin atender. **Sin probar:** la vencida en pantalla                                               |
| 7    | En parte        | La hoja con avisos apagados está medida; falta el correo de respaldo                                                                   |
| 8    | Construido      | –                                                                                                                                      |
| 9    | Construido      | –                                                                                                                                      |
| 10   | En parte        | **Sin probar:** una carga que llega en medio de un viaje (la regla tiene pruebas, no se vio). Dos fletes el mismo día solo se advierte |
| 11   | Construido      | La comisión se aparta al aceptar; ya no existe la comisión pendiente                                                                   |
| 12   | Construido      | Recordatorio a las pocas horas                                                                                                         |
| 13   | En parte        | «Cambió su precio» y la tarjeta gris del camión que ya no está                                                                         |
| 14   | En parte        | Precio en «Pedir un cambio» y aviso al cerrar la carga                                                                                 |
| 15   | Construido      | Cancelaciones a la vista en la ficha                                                                                                   |
| 16   | Construido      | Una carga a tres semanas vence a los siete días                                                                                        |
| 17   | Construido      | Recordatorio del día anterior. Sin recoger a los siete días, avisa a los dos la víspera y se cierra solo; el equipo lo ve señalado     |
| 18   | Construido      | Comprobante del cliente y recordatorio                                                                                                 |
| 19   | En parte        | Resuelto el problema, la comisión se cobra en ese momento o vuelve. Camila no lee los fletes y no hay foto de entrega                  |
| 20   | Abierto         | Las rendijas del detector que dice su tabla                                                                                            |
| 21   | Construido      | Filtro de palabras en la nota y en el texto de la carga                                                                                |
| 22   | Construido      | Los comentarios no se muestran a nadie                                                                                                 |
| 23   | Construido      | Decir en el panel cuántos fletes hay al apagar                                                                                         |
| 24   | Construido      | Avisar al suspender un camión con un flete vivo                                                                                        |
| 25   | En parte        | Peso falso y tope de correos por día                                                                                                   |
| 26   | Construido      | Probar 15 % y 10 % con un flete de prueba antes de encender cada ciudad                                                                |

### Sin probar, y dónde se puede cubrir

| Qué                                      | ¿Se cubre en la nube?                                                                      |
| ---------------------------------------- | ------------------------------------------------------------------------------------------ |
| La carga vencida en pantalla             | Sí, en la versión web de Driver. En el teléfono espera otro turno de emulador              |
| Una carga que llega en medio de un viaje | Solo que no tapa el viaje. Que suene y se vea encima necesita el emulador                  |
| El tramo del servidor a Expo             | No: la vista previa no tiene la llave de Expo, a propósito. Se comprueba con un envío real |

### Límite de esta versión: el aviso de una carga puede llegar mudo

En Android 16, si Driver ya tiene un aviso normal sin atender, el siguiente puede llegar sin sonido; a la
carga le pasa. El aviso queda en la bandeja y la carga sale en «Mientras estabas desconectado». La oferta de
viaje se salva porque va por datos, pero esa pieza (C-OFERTA-MUDA) no sirve para una carga: sonaría como un
viaje, podría abrirse encima del bloqueo y borraría una oferta de viaje viva (respuesta de la sesión de
Driver, 27 dic 2026 UTC). Para una Driver posterior haría falta un aviso propio de la carga en el canal
«pedidos», con grupo propio y solo para las versiones que lo traigan; que eso suene no está probado.

### La comisión, paso a paso (26 dic 2026, orden de Richard)

Construido con pruebas (`srv/reserva.test.ts`, veinticinco casos, y `srv/dineroPuntaAPunta.test.ts`), **sin ver en un teléfono ni en producción.**

| Qué pasa                                             | Qué le pasa a la comisión                                                                   |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| El conductor arma el acuerdo                         | Nada: solo se comprueba que le alcance                                                      |
| El cliente acepta                                    | Se aparta de su saldo, una vez aunque toque dos veces                                       |
| Dos clientes aceptan a la vez y el saldo cubre uno   | Se firma uno solo; al conductor se le dice cuánto le falta y que recargue                   |
| Marca «Entregado»                                    | Se cobra la que se apartó                                                                   |
| Se cancela antes de recoger                          | Vuelve entera a su saldo                                                                    |
| Problema abierto o disputa                           | Sigue apartada; al resolver se cobra, o el equipo decide que no y vuelve                    |
| Nadie marca la recogida siete días después de su día | Se avisa a los dos la víspera; se cierra solo, vuelve a su saldo y el equipo lo ve señalado |
| Se cobró                                             | El Gerente de Zona recibe su parte y el conductor suma puntos, como en los viajes           |
| La base falla a mitad de camino                      | La pasada del reloj lo termina pasados diez minutos                                         |
| Recogió y nunca marcó la entrega                     | Sigue apartada: el equipo lo ve arriba en su lista y decide                                 |

### Cómo paga quien está fuera de Venezuela (cerrado, lo decidió Richard)

«El pago se hace en Venezuela, por pago móvil, directo al conductor. Puede hacerlo un familiar allá.» Sale
al publicar (una línea, sin nada que aceptar), en el aviso de carga entregada y al ir a pagar, solo si la
persona pide desde fuera de Venezuela, según su red. Quien está en Venezuela, o no se sabe, ve la frase de
siempre. Prueba «E» de `srv/simulacion.test.ts`. Límite: con una VPN la red puede decir otro país.

Rutas abreviadas:

- `srv/` = `apps/servidor/src/camiones/`
- `cli/` = `apps/cliente/src/camiones/`
- `drv/` = `apps/repartidor/src/camiones/`

---

## A. Cliente

### 1. Cliente en la misma ciudad que el camión

**Qué ve cada quien**

1. Cliente: abre Camiones, ve «Publica tu carga una sola vez» y los camiones de su ciudad.
2. Publica qué lleva, peso opcional, recogida, entrega y día.
3. Ve «Listo, les avisamos a N camiones».
4. Camionero: recibe aviso y correo. Pone su precio.
5. Cliente: recibe aviso. Ve los precios. Entra al chat.
6. Camionero manda el acuerdo. Cliente toca «Aceptar precio» en el chat.
7. Los dos ven la franja de cinco pasos.

**Qué pasa hoy en el código**

- `cli/PantallaCamiones.tsx`, `cli/PantallaPublicar.tsx`, `srv/cliente.ts` `POST /camiones/cargas`.
- `srv/avisos.ts` `avisarCarga`. `srv/conductor.ts` respuesta y acuerdo. `srv/cliente.ts` aceptar.
- `srv/cliente.ts` `GET /camiones/cargas/:id` devuelve el acuerdo propuesto.
- `cli/PantallaCarga.tsx` solo pinta el acuerdo si está `aceptado`. El propuesto no sale.

**Veredicto: Resuelto en servidor y cliente, sin ver en un teléfono.**

**Primera lectura: Hueco de pantalla.** El recorrido existe. Si el cliente pierde el aviso, la pantalla de su carga no le dice que hay un acuerdo esperando. Tiene que abrir chat por chat.

**Servidor (26 dic 2026):** el acuerdo propuesto ya viene en la respuesta de la carga. Falta pantalla.

**Cliente (26 dic 2026):** arriba de la carga sale «Andrés te mandó el acuerdo» y lleva a su chat. Si dos respuestas son iguales y no se sabe de quién es, lo dice y no abre ningún chat. Sin marcar en «Tus cargas» que hay un acuerdo. Prueba `cli/logica.test.ts`.

**Arreglo propuesto:** en `PantallaCarga`, tarjeta arriba «Andrés te mandó el acuerdo por X» con botón que abre ese chat. Marcar esa respuesta en la lista y en «Tus cargas».

### 2. Cliente en otra ciudad de Venezuela

**Qué ve cada quien**

1. Cliente: entra a Camiones. La app le abre la última ciudad que usó, la única que hay o la de donde está.
2. El botón «Publicar mi carga» sale con esa ciudad.
3. Los botones para cambiar de ciudad están debajo, bajo «O elige tú un camión».
4. Escoge la otra ciudad y publica.

**Qué pasa hoy en el código**

- `cli/PantallaCamiones.tsx` `cargarCiudades` elige sola la ciudad.
- `cli/PantallaPublicar.tsx` manda `zonaId` del parámetro. `CampoDireccion` de recogida no se centra en esa ciudad.
- `srv/cliente.ts` no comprueba que el punto de recogida caiga en la ciudad escogida.

**Veredicto: Resuelto en servidor y cliente, sin ver en un teléfono.**

**Primera lectura: Hueco.** Puede publicar en su ciudad una carga que se recoge en otra. Los camiones avisados serían los equivocados. La comisión también saldría de la ciudad equivocada.

**Servidor (26 dic 2026):** **servidor resuelto, falta pantalla.** La carga queda en la ciudad donde de verdad cae la recogida y la respuesta trae `ciudadCorregida`. Prueba «15».

**Cliente (26 dic 2026):** «La publicamos en …, donde se recoge». La casilla de recogida sigue sin centrarse en la ciudad escogida. Prueba `cli/logica.test.ts`.

**Arreglo propuesto:** poner «¿Dónde se recoge? Ciudad» como primer dato de publicar. Sugerir direcciones cerca de esa ciudad. Si el punto elegido está lejos, cambiar la ciudad a la que corresponde y decirlo en una línea.

### 3. Cliente en el extranjero (ejemplo: Novi, Michigan)

**Qué ve cada quien**

1. Cuadro «Camiones» en el inicio.
2. Si hay varias ciudades y no tiene ninguna guardada, escoge de la lista «¿En qué ciudad necesitas el camión?». Si hay una sola, entra directo.
3. La app en inglés muestra textos en inglés.
4. Ve precios en la moneda de la zona (dólares en Venezuela).
5. Al entregar ve banco, titular y pago móvil. Divoox no toca el dinero.

**Qué pasa hoy en el código**

- Ciudad: `srv/cliente.ts` `GET /camiones/ciudades` sirve desde cualquier país. Resuelto.
- Moneda: `moneda: zona.moneda` en `srv/conductor.ts`. Resuelto.
- Idioma: `cli/textos.ts` en inglés, `srv/avisos.ts` `avisarA` manda el aviso en el idioma del aparato, errores en `mensajesEnCamiones.ts`. Resuelto.
- Correos al cliente: no hay ninguno. `avisarA` solo usa `notificar`.
- Pago: `cli/TarjetaViva.tsx` solo conoce pago móvil. `pagaSub` dice «el equivalente en bolívares a la tasa oficial del día», sin cifra.
- Día: es un texto `AAAA-MM-DD` sin zona. El servidor lo compara con el hoy de Venezuela (`relojDe(zona.zonaHoraria)`). La pantalla lo compara con el hoy del teléfono (`hoyDelTelefono`).
- Horas guardadas: en UTC (`datetime('now')`). Las pantallas del cliente no muestran la hora de cada paso.

**Qué pasa con «hoy» a las 11 de la noche en Michigan:** en Venezuela ya es mañana. El botón «Hoy» manda el día 26 y el servidor responde «Elige el día del viaje: hoy o más adelante». El botón «Mañana» es en realidad hoy en Venezuela. Desde España pasa al revés: «Hoy» puede ser mañana allá. «Faltan N días» también usa el reloj del teléfono.

**Veredicto: Resuelto en parte en servidor y cliente, sin ver en un teléfono.**

**Primera lectura: Hueco.** Tres cosas: el día, el pago desde fuera y la cifra en bolívares.

**Servidor (26 dic 2026):** **resuelto en parte.** La carga trae `zonaHoraria` (prueba «16») y ningún texto del servidor promete cómo paga quien está fuera (prueba «E»): «El pago se hace en Venezuela, por pago móvil, directo al conductor». Falta la pantalla del día. La cifra en bolívares y el correo al cliente siguen sin construir. La línea propuesta «¿No tienes banco en Venezuela?…» queda descartada por esa misma decisión.

**Cliente (26 dic 2026):** «Día en la hora de …» bajo el día; ya no se compara con el teléfono y, si no se sabe la hora de la ciudad, decide el servidor. Una sola frase dice cómo se paga. En la tarjeta del inicio «Faltan N días» sigue con la hora del teléfono (falta `zonaHoraria` en los contratos vivos). Sin construir: cifra en bolívares y correo al cliente. Prueba `cli/logica.test.ts`.

**Arreglo propuesto:**

- Calcular «Hoy», «Mañana», la validación y «Faltan N días» con la hora de la ciudad de recogida. Decir «Hora de Venezuela» bajo el día.
- Mostrar el monto en bolívares con la tasa del día junto a los datos de pago, y guardarlo en el recibo.
- Mostrar también las otras cuentas de cobro que el conductor tenga. Si no hay, una línea: «¿No tienes banco en Venezuela? Acuérdalo por el chat».
- Mandar correo al cliente con correo confirmado cuando le contestan y cuando le mandan el acuerdo.

### 4. Ciudad sin ningún camión registrado

Dato del dueño: hay 23 camiones aprobados en todo el país.

**Qué ve cada quien**

1. Ciudad encendida sin camiones: «Todavía no hay camiones publicados en esta ciudad. Publica tu carga y te avisamos».
2. Publica. Ve «Listo, tu carga quedó publicada» y «Te avisamos cuando contesten».
3. Nadie va a contestar.
4. Ciudad no encendida: no sale en la lista. No puede hacer nada.

**Qué pasa hoy en el código**

- `srv/cliente.ts` `/camiones/ciudades` lista ciudades encendidas, tengan camiones o no.
- `srv/avisos.ts` `destinos` solo mira la ciudad de recogida. `avisados` queda en 0.
- No hay aviso cuando se registra un camión nuevo. No hay anillos (plano, sección 8, decidido sin construir).

**Veredicto: Resuelto en servidor y cliente, sin ver en un teléfono.**

**Primera lectura: Hueco.** La pantalla promete respuestas que no pueden llegar. El caso de cero por peso es igual.

**Servidor (26 dic 2026):** **servidor resuelto, falta pantalla.** Tres anillos; con cero avisados llega `sinCamiones` y `ciudadesCercanas`. `ciudades` trae cuántos camiones hay. Pruebas del bloque 2. «¿No ves tu ciudad?» sigue sin construir.

**Cliente (26 dic 2026):** «Todavía no hay camiones en …» y las ciudades cercanas, que abren su lista con la carga ya escrita. Cada ciudad dice su estado y cuántos camiones tiene. «¿No ves tu ciudad?» sigue sin construir. Prueba `cli/logica.test.ts`.

**Arreglo propuesto:** construir los anillos de la sección 8. Con cero avisados, decirlo claro, mostrar los camiones de las ciudades más cercanas con «Avisarle» y no prometer respuesta. Para la ciudad que no está, una línea «¿No ves tu ciudad?» con lo más cercano.

---

## B. Camionero

### 5. Conectado cuando se publica la carga

**Qué ve cada quien**

1. Camionero: le llega la notificación «Carga nueva en la ciudad» y un correo.
2. La toca y Driver abre Camiones con esa carga primero.
3. Sin tocarla, ve la fila «Camiones» con un número en el inicio o en Cuenta.
4. Cliente: ve la respuesta cuando él manda precio.

**Qué pasa hoy en el código**

- `srv/avisos.ts` `avisarCarga`. `apps/repartidor/src/Inicio.tsx` `destinoDelAviso`.
- `drv/useEntradaCamiones.ts` lee solo en inicio o cuenta, una vez por minuto.
- No existe la hoja que salta sola.

**Veredicto: Resuelto en servidor y Driver, sin ver en un teléfono.**

**Primera lectura:** Decidido sin construir (plano, sección 9). La notificación y la lista sí están.

**Servidor (26 dic 2026):** **servidor resuelto, falta pantalla** (la hoja). La notificación pide el canal que suena una vez; hoy Driver no declara esa capacidad y suena por el canal de pedidos. Prueba «18».

**Driver (26 dic 2026):** la hoja «Cargas para tu camión» salta al abrir, al conectarse y en vivo, una vez por carga, solo en el inicio y nunca encima de un viaje, una oferta u otra hoja. La notificación sigue por el canal de pedidos: suena una vez, con el sonido de oferta. Prueba `drv/hojaCargas.test.ts`.

**Arreglo propuesto:** construir la hoja «Cargas para tu camión» con «¿Cuánto cobrarías?», en vivo y al abrir Driver, nunca encima de un viaje u oferta. Canal de aviso de mayor importancia.

### 6. Desconectado

**Qué ve cada quien**

1. Camionero: notificación y correo. Nunca mensaje de texto en una carga para todos.
2. Al abrir Driver ve la fila «Camiones». Tiene que tocarla.
3. Si la carga ya se cerró, desaparece sin explicación. Solo ve «Esa carga ya no está abierta» si entra por la notificación.

**Qué pasa hoy en el código**

- `srv/avisos.ts` (correo y aviso). `drv/CargasPublicadas.tsx` `perdida`.
- No existe «Mientras estabas desconectado».

**Veredicto: Resuelto en servidor y Driver, sin ver en un teléfono. Con Driver cerrada del todo: sin verificar.**

**Primera lectura:** Decidido sin construir (plano, sección 9). Si Driver está cerrada del todo: sin verificar.

**Servidor (26 dic 2026):** **servidor resuelto, falta pantalla.** `perdidas` con «tomada» o «vencida». Prueba «17». Con Driver cerrada del todo: sin verificar.

**Driver (26 dic 2026):** «Mientras estabas desconectado», tres como mucho, sin botones y una sola vez; lo recuerda el teléfono. Prueba `drv/hojaCargas.test.ts`.

**Arreglo propuesto:** construir la sección 9 completa y probar la notificación con Driver cerrada.

### 7. Con los avisos del teléfono apagados

**Qué ve cada quien**

1. Camionero: solo el correo, y solo en cargas para todos.
2. «Avisarle que lo necesito», desconectado, mensajes de texto apagados (así nace): no le llega nada fuera de la app.
3. Cliente: ve «Listo, le avisamos a Andrés».
4. Cliente con avisos apagados: nunca se entera de precios, acuerdo ni pasos. No recibe correo.

**Qué pasa hoy en el código**

- `srv/avisos.ts`: `if (!directo)` manda el correo. El aviso directo no lleva correo.
- `avisarCarga` cuenta como avisado a quien no tiene ningún teléfono registrado.
- `avisarA` no tiene correo de respaldo.

**Veredicto: Resuelto en parte en el cliente, sin ver en un teléfono.**

**Primera lectura: Hueco.** Se dice «le avisamos» sin haber llegado a nadie.

**Cliente (26 dic 2026):** con el camión desconectado, debajo de lo aprobado dice «Le dejamos el aviso; lo ve cuando abra Driver». Siguen abiertos el correo de respaldo y la línea para encender los avisos del teléfono. Prueba `cli/logica.test.ts`.

**Arreglo propuesto:** mandar correo también en el aviso directo. Correo al cliente para precio y acuerdo. Contar como avisado solo si salió por aviso, correo o texto; si no salió por nada, decirlo y ofrecer otros camiones. En las dos apps, una línea con botón para encender los avisos.

### 8. Con el correo sin confirmar

**Qué ve cada quien**

1. Camionero: hoy recibe el correo de carga nueva igual.
2. Nadie le pide confirmar su correo.

**Qué pasa hoy en el código**

- `srv/avisos.ts` `destinos` trae `u.correo` sin mirar `correo_confirmado_en`.
- La regla del proyecto está en `rezagados.ts` (C-VIGILANTE-REGISTROS): `correoOk = Boolean(f.correo_confirmado_en)`; sin confirmar, solo aviso en la app.
- `enviarCorreo` solo frena rebotados y cuentas de prueba.

**Veredicto: Resuelto en servidor y Driver, sin ver en un teléfono.**

**Primera lectura:** Hueco. Rompe la regla y arriesga que los correos caigan como basura.

**Servidor (26 dic 2026):** **servidor resuelto, falta pantalla** (la invitación). Sin correo confirmado no sale correo y la ficha trae `correoConfirmado`. Prueba «1».

**Driver (26 dic 2026):** una línea al entrar a Camiones abre la franja con la que Driver ya confirma el correo. No frena nada. Prueba `drv/hojaCargas.test.ts`.

**Arreglo propuesto:** `AND u.correo_confirmado_en IS NOT NULL` para el canal de correo, con prueba en rojo. La invitación a confirmar va en una línea, sin frenar (sección 9).

### 9. Con dos camiones

**Qué ve cada quien**

1. Camionero: recibe un solo aviso y un solo correo.
2. Ve una tarjeta por carga. No dice con cuál camión va ni deja escoger.
3. Cliente: ve en la respuesta y en el acuerdo el camión que el servidor eligió.
4. El precio y el acuerdo quedan atados a ese camión.

**Qué pasa hoy en el código**

- `srv/conductor.ts` `camionParaLaCarga`: el pedido, si no el de su respuesta anterior, si no el que escogió el cliente, si no el primero registrado que puede con el peso.
- El servidor acepta `vehiculoId`. `drv/CargasPublicadas.tsx` y `drv/FormularioAcuerdo.tsx` nunca lo mandan.

**Veredicto: Resuelto en servidor y Driver, sin ver en un teléfono.**

**Primera lectura:** Hueco de pantalla. Puede salir ofrecido el camión equivocado.

**Servidor (26 dic 2026):** **servidor resuelto, falta pantalla.** Cada carga dice para cuál camión es y el precio acepta `vehiculoId`. Prueba «17 · con dos camiones» y las que ya había.

**Driver (26 dic 2026):** cada carga de la hoja dice «Para tu …» y, si más de un camión puede con el peso, se elige cuál. El acuerdo va con el camión de su respuesta. Prueba `drv/hojaCargas.test.ts`.

**Arreglo propuesto:** con dos o más, selector de camión en la tarjeta de la carga y en el acuerdo, y el nombre del camión escrito en cada tarjeta y flete.

### 10. A mitad de un viaje o con otro flete en curso

**Qué ve cada quien**

1. Camionero manejando: le llega la notificación. Si la toca, la pantalla pasa a Camiones.
2. Puede contestar y mandar acuerdos.
3. Cliente puede aceptar dos acuerdos del mismo conductor para el mismo día.
4. Ninguno de los dos recibe advertencia.
5. El camionero puede seguir recibiendo viajes el día del flete.

**Qué pasa hoy en el código**

- `srv/conductor.ts` acuerdo y `srv/cliente.ts` aceptar no miran otros fletes del conductor ese día.
- `apps/repartidor/src/Inicio.tsx`: la vista `camiones` reemplaza la pantalla. La fila del inicio se esconde con pedido activo.
- Camiones no pasa por el despacho (plano, sección 2).

**Veredicto: Resuelto en parte en Driver, sin ver en un teléfono.**

**Primera lectura:** Hueco. El choque de dos fletes termina en plantón. Qué ve exactamente al tocar el aviso en medio de un viaje: sin verificar.

**Driver (26 dic 2026):** al armar el acuerdo dice «Ya tienes un flete ese día» y no lo impide. Sigue abierto: tocar la notificación en medio de un viaje abre Camiones. Pruebas `drv/logica.test.ts` y `drv/hojaCargas.test.ts`.

**Arreglo propuesto:** si ya tiene un flete ese día, decirlo al conductor antes de enviar el acuerdo («Ya tienes un flete el lunes») y repetirlo en el flete. No sacarlo de la pantalla del viaje en curso: la carga espera.

### 11. Sin saldo para la comisión, o con crédito

**Qué ve cada quien**

1. Camionero sin saldo: puede contestar y chatear.
2. Al enviar el acuerdo: «Tu saldo no alcanza» con botón para recargar.
3. Cliente: no ve nada; sigue con sus otras respuestas.
4. Con crédito disponible, pasa.
5. Si al entregar no alcanza, queda «Comisión pendiente» en rojo y bloquea el próximo acuerdo de camión.

**Qué pasa hoy en el código**

- `srv/trato.ts` `alcanzaParaComision`, `comisionesPendientes`; `srv/conductor.ts` acuerdo y `entregado`.
- No se aparta la comisión al aceptar. El plano, sección 3, dice que sí se aparta. El candado dice que se cobra al entregar.
- Cada acuerdo revisa el saldo por separado: con saldo para uno puede firmar cinco.
- La pendiente no se vuelve a intentar sola; solo al mandar otro acuerdo.
- `prepararComision` puede mover ganancias al saldo al proponer, aunque nadie acepte.

**Veredicto: Hueco.** El bloqueo por falta de saldo está resuelto. La reserva no está.

**Servidor (26 dic 2026):** **resuelto en el servidor.** Al armar y al aceptar, el saldo tiene que cubrir la comisión de todos sus fletes vivos más la nueva; dice cuánto falta. Prueba «C». **Cambió después:** la comisión se aparta al aceptar y ya no hay pendiente (ver «La comisión, paso a paso»). Antes: la pendiente todavía no se cobra sola al recargar: eso toca la billetera.

**Driver (26 dic 2026):** el aviso de saldo corto abre ese flete con «Recargar saldo». Prueba `drv/hojaCargas.test.ts`.

**Arreglo propuesto:** restar en la revisión las comisiones de sus fletes aceptados sin cobrar. Cobrar la pendiente al acreditarse una recarga. Avisar en la tarjeta del precio si no le alcanza. Alinear el plano con el candado.

---

## C. El trato

### 12. Nadie responde a la carga

**Qué ve cada quien**

1. Cliente: «Esperando precios». Nada más, nunca.
2. Si fue a un solo camión: los demás no la ven jamás. Con él desconectado sale «Ver otros camiones».
3. Camionero: la ve en su lista hasta que venza.

**Qué pasa hoy en el código**

- `cli/PantallaCarga.tsx`. `srv/conductor.ts` filtra `g.camion_id IS NULL OR` suyo.
- No hay recordatorio ni botón para abrirla a todos.

**Veredicto: Resuelto en servidor y cliente, sin ver en un teléfono.**

**Primera lectura: Hueco.** El cliente queda sin salida salvo cerrar y escribir todo otra vez.

**Servidor (26 dic 2026):** **servidor resuelto, falta pantalla.** `abrir`, `repetir` y cambiar la carga. Pruebas «8» y «20». El recordatorio a las pocas horas sigue sin construir.

**Cliente (26 dic 2026):** «Abrirla a todos los camiones», «Cambiar mi carga» y «Publicarla otra vez». El recordatorio a las pocas horas sigue sin construir. Prueba `cli/logica.test.ts`.

**Arreglo propuesto:** botón «Publicarla para todos» en la carga directa. A las pocas horas sin precios, aviso al cliente con camiones cercanos y un recordatorio a los camiones. Botón «Cambiar el día».

### 13. Responden varios

**Qué ve cada quien**

1. Cliente: «N camiones te contestaron», ordenados del precio más bajo al más alto, hasta 60.
2. Cada tarjeta: foto, tipo, conductor, capacidad, verificado, precio y mensajes nuevos.
3. No ve estrellas ni fletes hechos en la lista.
4. Camionero: no sabe cuántos más contestaron.

**Qué pasa hoy en el código**

- `srv/cliente.ts` `ORDER BY r.precio`. `cli/PantallaCarga.tsx`.
- Si un camionero cambia su precio, el cliente no recibe aviso (`srv/conductor.ts`, `antes?.estado !== 'enviada'`).
- Si oculta o pierde la aprobación de su camión, su respuesta desaparece sin aviso, aunque el cliente esté chateando.

**Veredicto: Resuelto en parte en servidor y cliente, sin ver en un teléfono.**

**Primera lectura: Hueco de pantalla.** Orden y cantidad resueltos.

**Servidor (26 dic 2026):** **servidor resuelto en parte, falta pantalla.** Cada respuesta trae estrellas y cuántas calificaciones (prueba «21»). Siguen abiertos el aviso de «cambió su precio» y la tarjeta gris del camión que ya no está.

**Cliente (26 dic 2026):** cada respuesta dice sus estrellas y cuántas calificaciones, y se nombra al camión que todavía no contesta. Siguen abiertos «cambió su precio» y la tarjeta gris del camión que ya no está. Prueba `cli/logica.test.ts`.

**Arreglo propuesto:** estrellas y número de fletes en cada tarjeta. Aviso de «cambió su precio». Si el camión sale, dejar la tarjeta gris «Ya no está disponible».

### 14. El cliente no acepta ninguna

**Qué ve cada quien**

1. Cliente: puede no hacer nada, cerrar la carga o «Pedir un cambio» (solo una nota).
2. Mientras pidió cambio ya no puede aceptar la tarjeta anterior.
3. Camionero: si el cliente cierra o contrata a otro, la carga desaparece sin aviso.

**Qué pasa hoy en el código**

- `srv/cliente.ts` `cerrar` y aceptar no avisan a los demás.
- El servidor acepta `precio` en `pedir-cambio`; `cli/PantallaChat.tsx` solo manda `nota`.
- No hay «No acepto» ni forma de retirar el cambio pedido.

**Veredicto: Hueco.**

**Servidor (26 dic 2026):** **resuelto en parte.** Al contratar, a quien puso precio le llega «El cliente ya escogió otro camión» y a los demás les queda en `perdidas` (prueba «10»). Siguen abiertos el precio en «Pedir un cambio» y el aviso al cerrar la carga.

**Arreglo propuesto:** casilla de precio en «Pedir un cambio». Permitir aceptar la tarjeta anterior mientras no llegue otra. Aviso a los que contestaron: «El cliente ya escogió» o «cerró la carga».

### 15. Aceptan y alguien cancela

**Qué ve cada quien**

1. Antes de recoger, cliente: «Cancelar este flete». El camionero recibe «El cliente canceló. No se te cobró nada».
2. Antes de recoger, camionero: «Más opciones», «Cancelar el flete». El cliente recibe «Tu carga sigue publicada».
3. La carga vuelve a abrirse con las respuestas guardadas. Los acuerdos retirados no vuelven.
4. Después de recoger: el botón desaparece para los dos. Sin explicación ni enlace.

**Qué pasa hoy en el código**

- `srv/cliente.ts` `cancelarAcuerdo` (reapertura resuelta, comisión cero resuelta).
- `cli/TarjetaViva.tsx` y `drv/logica.ts` `seCancela` esconden el botón.
- El mensaje «Escríbenos por soporte» solo sale si alguien toca un botón que ya no existe.
- `cancelado_por` se guarda y no se muestra en ningún perfil, aunque el plano dice que cuenta.
- El motivo no se pide en ninguna app.
- Si la carga ya venció, el aviso dice igual «sigue publicada».
- Al reabrir no se vuelve a avisar a los demás camiones.
- El camionero que canceló sigue entre las respuestas.
- El plano dice que después de recoger «abre un caso». El código no abre ninguno.

**Veredicto: Resuelto en servidor, cliente y Driver, sin ver en un teléfono.**

**Primera lectura: Hueco.**

**Servidor (26 dic 2026):** **servidor resuelto, falta pantalla.** Al reabrir se avisa otra vez, una sola vez; si el día pasó, el aviso lo dice (pruebas «4»). Después de recoger, «Tengo un problema con este flete» (prueba «5»). Las cancelaciones no se muestran en la ficha.

**Cliente (26 dic 2026):** «Tengo un problema con este flete» en todos los pasos; en disputa no se ofrece cancelar. Las cancelaciones siguen sin salir en la ficha. Prueba `cli/logica.test.ts`.

**Driver (26 dic 2026):** «Tengo un problema con este flete» en todos los pasos; en disputa no se ofrece cancelar. Prueba `drv/hojaCargas.test.ts`.

**Arreglo propuesto:** después de recoger, botón «Tengo un problema con este flete» que abre un caso con los datos. Al reabrir, avisar otra vez a los camiones; si venció, decirlo y ofrecer cambiar el día. Quitar la respuesta de quien canceló y mostrar sus cancelaciones en su ficha.

### 16. La carga vence

**Qué ve cada quien**

1. Vence al pasar su día o a los siete días, lo que llegue primero.
2. Cliente: desaparece de «Tus cargas». Solo ve «ya pasó su fecha» si entra por un aviso viejo.
3. Camionero: desaparece de su lista.
4. Nadie recibe aviso.

**Qué pasa hoy en el código**

- `packages/compartido/src/camiones.ts` `cargaVigente`. Se calcula al leer. No hay reloj.
- `cli/PantallaCamiones.tsx` filtra `estado === 'abierta'`.
- Aceptar una vencida se rechaza con su mensaje. Resuelto.
- Una carga para dentro de tres semanas vence a los siete días, antes de su día.

**Veredicto: Resuelto en servidor y cliente, sin ver en un teléfono.**

**Primera lectura: Hueco.**

**Servidor (26 dic 2026):** **servidor resuelto, falta pantalla.** Aviso único al vencer y `repetir` con un día nuevo (pruebas «7» y «8»). Una carga para dentro de tres semanas sigue venciendo a los siete días.

**Cliente (26 dic 2026):** la vencida se queda unos días en «Tus cargas» y se publica otra vez con solo el día nuevo. Una carga para dentro de tres semanas sigue venciendo a los siete días. Prueba `cli/logica.test.ts`.

**Arreglo propuesto:** dejar la vencida visible unos días con «Publicar otra vez» ya llena. No dejar escoger un día que la carga no alcance, o hacer que viva hasta su día. Avisar un día antes si no tiene camión.

### 17. El camión no llega el día acordado

**Qué ve cada quien**

1. Cliente: la franja sigue en «Contratado». El texto de días desaparece.
2. Puede chatear o cancelar. Nada le sugiere qué hacer.
3. Camionero: puede marcar «Ya recogí» cualquier día.

**Qué pasa hoy en el código**

- Nada compara `dia` con `paso`. No hay recordatorio, alerta ni reclamo.
- El panel `CamionesZonas.tsx` no marca fletes atrasados.

**Veredicto: Resuelto en servidor, cliente y Driver, sin ver en un teléfono.**

**Primera lectura: Hueco.**

**Servidor (26 dic 2026):** **servidor resuelto, falta pantalla.** Pasado el día sin recoger, «¿Llegó tu camión?» a los dos, una sola vez (prueba «7»). El recordatorio del día anterior sigue sin construir.

**Cliente (26 dic 2026):** el aviso «¿Llegó tu camión?» abre el flete, con cancelar, chat y «Tengo un problema». El recordatorio del día anterior sigue sin construir. Prueba `cli/logica.test.ts`.

**Driver (26 dic 2026):** el aviso «¿Llegó tu camión?» abre ese flete. Prueba `drv/logica.test.ts`.

**Arreglo propuesto:** recordatorio a los dos el día anterior. Pasado el día sin recogida: «¿Llegó tu camión?» con «No llegó» (cancela, reabre, avisa a los demás y queda anotado) y la tarjeta en rojo en el panel.

### 18. Entregado sin pagar, o pagado sin confirmar

**Quién marca cada paso**

- Recogida, en viaje, entregado y pagado: solo el camionero.
- «Ya pagué»: el cliente, y solo avisa.

**Qué ve cada quien**

1. Camionero marca «Entregué». Ahí se cobra la comisión.
2. Cliente ve los datos de pago.
3. Si no paga: el camionero no tiene botón «No me pagó».
4. Si pagó y el camionero no confirma: el cliente ve «Esperando que confirme» para siempre. La tarjeta queda en su inicio sin fin.
5. El camionero puede marcar «Entregado» sin haber entregado. El cliente no puede negarlo ni cancelar.

**Qué pasa hoy en el código**

- `srv/conductor.ts` `avanzar`, `entregado`, `pago-recibido`. `srv/cliente.ts` `pague`.
- No hay plazo, recordatorio, comprobante, reclamo ni devolución de la comisión.
- Sin pago móvil registrado, el cliente lee «Pídele por el chat». Al camionero no se le advirtió antes.

**Veredicto: Resuelto en servidor, cliente y Driver, sin ver en un teléfono.**

**Primera lectura: Hueco.** Es dinero en disputa sin ninguna salida en la pantalla.

**Servidor (26 dic 2026):** **servidor resuelto, falta pantalla.** «Tengo un problema» vale también tras «Entregado», «Ya pagué» queda dicho y los dos califican sin esperar la confirmación (pruebas «5» y «6»). El comprobante y el recordatorio siguen sin construir.

**Cliente (26 dic 2026):** «Le avisamos a … que ya pagaste», calificar sin esperar la confirmación y «Tengo un problema» tras «Entregado». El comprobante y el recordatorio siguen sin construir. Prueba `cli/logica.test.ts`.

**Driver (26 dic 2026):** «… dice que ya te pagó. Confírmalo cuando lo veas en tu cuenta», y «Tengo un problema» tras «Entregado». Prueba `drv/hojaCargas.test.ts`.

**Arreglo propuesto:** en los dos lados «Tengo un problema con este pago» (o «con la entrega»), que abre un caso con acuerdo, pasos y horas. El cliente puede subir su comprobante. Recordatorio al camionero al día siguiente y caso automático a los tres. Pedir el pago móvil antes de enviar el primer acuerdo.

### 19. Discuten: otro precio, daños, pedir cambio

**Qué ve cada quien**

1. Antes de aceptar: chat y «Pedir un cambio». El precio aceptado queda escrito en los dos.
2. Después de aceptar: solo el chat. No se puede cambiar el precio ni el día.
3. No hay botón de ayuda dentro del flete.
4. Quien escriba a soporte tiene que explicar todo desde cero.

**Qué pasa hoy en el código**

- Precio guardado en `camiones_acuerdos`. Resuelto como evidencia.
- Camila: no se encontró ninguna consulta a `camiones_*` en `camila/`. No ve los fletes.
- Casos de soporte: ninguna ruta de Camiones los abre.
- Equipo: `srv/equipo.ts` solo lista y cancela. No ve el chat ni las fotos desde esa tarjeta. No puede corregir precio, paso ni comisión. No puede cancelar un entregado.
- Foto de recogida opcional. No hay foto de entrega.

**Veredicto: Resuelto en parte en servidor, cliente y Driver, sin ver en un teléfono.**

**Primera lectura: Hueco.**

**Servidor (26 dic 2026):** **servidor y panel resueltos en parte, falta pantalla en las apps.** El problema abre un ticket de soporte con el flete dentro; el equipo puede poner el flete en disputa (pruebas «5» y «B»). Camila sigue sin leer los fletes y no hay foto de entrega.

**Cliente (26 dic 2026):** el problema se cuenta dentro del flete y llega a soporte; con el flete en disputa se dice que el equipo lo revisa. Camila sigue sin leer los fletes y no hay foto de entrega. Prueba `cli/logica.test.ts`.

**Driver (26 dic 2026):** el problema se cuenta dentro del flete y llega a soporte; en disputa se dice que se está revisando. Prueba `drv/hojaCargas.test.ts`.

**Arreglo propuesto:** botón de problema dentro del flete que abre un caso ligado al acuerdo, con hilo visible para el equipo. Camila lee el flete de quien escribe. Foto de entrega. Cambio de acuerdo aceptado con nueva aceptación del cliente.

### 20. Intentan pasarse el celular

**Qué ve cada quien**

1. En el chat: el mensaje sale y debajo el aviso amarillo. No se bloquea.
2. En la carga, la nota, la tarjeta y el cambio: se rechaza en esa casilla.
3. Con el acuerdo aceptado, el aviso ya no sale.

**Qué se detecta hoy** (`packages/compartido/src/celularEnTexto.ts`, `srv/trato.ts` `escribirEnHilo` y `exigirSinCelular`)

| Forma                                      | Hoy                                        |
| ------------------------------------------ | ------------------------------------------ |
| Dígitos con espacios, puntos o guiones     | Sí                                         |
| «cero cuatro uno cuatro…»                  | Sí, por lectura del código                 |
| Enlace `wa.me/58414…`                      | Sí, por los dígitos                        |
| Partido en dos mensajes                    | Sí                                         |
| Partido en tres mensajes                   | No                                         |
| Partido entre dos casillas                 | No                                         |
| «cuatrocientos catorce»                    | No                                         |
| Número de Estados Unidos o fijo            | No (decisión anotada para otros contactos) |
| Enlace corto, usuario de Instagram, correo | No (sin aviso por ahora, plano, sección 3) |
| Número pintado en la foto del aviso        | Sí: el equipo la mira antes de publicarla  |
| Foto en el chat                            | No se puede mandar                         |

- El pago móvil que ve el cliente al entregar lleva el celular del conductor (`srv/cliente.ts` `pagoMovilDe`). El candado dice «tampoco después del acuerdo».

**Veredicto: Hueco.** El aviso informa y no frena: resuelto como se pidió. Las rendijas de arriba quedan.

**Arreglo propuesto:** detectar enlaces de mensajería y usuarios de redes en las casillas previas y con aviso en el chat. Escribir en el candado la excepción del pago móvil tras la entrega.

### 21. Se bloquean o se reportan (en construcción)

**Qué ve cada quien hoy**

1. Ninguna pantalla de Camiones tiene todavía «Reportar» ni «Bloquear».
2. En el servidor, si hay bloqueo: no se ven camiones, cargas ni precios; no llegan avisos; no se contrata.
3. Un flete ya contratado sigue su curso.

**Qué pasa hoy en el código**

- Listo en el árbol: rutas `…/chat/:conductor/bloquear` y `…/chat/bloquear`, tipos `mensaje_camion` y `ficha_camion` en `rutas/moderacion.ts`, filtros `sqlSinBloqueo`, textos en `packages/movil/src/Moderacion.tsx`, bandeja en `SuperReportes.tsx`.
- Falta: `cli/PantallaChat.tsx`, `drv/ChatCarga.tsx` y `cli/PantallaCamion.tsx` no usan `BotonReportar` ni `MenuBloquear`. La prueba nueva `chatCamionesModeracion.test.ts` los exige.
- Las apps ignoran el campo `bloqueaste`.
- Durante la lectura se vio `exigirPropuestaSinBloqueo` anulada a propósito y luego restaurada. Confirmarlo antes de subir.

**Veredicto: Hueco de pantalla** (en construcción). Las tiendas lo exigen.

**Arreglo propuesto:** terminar las tres pantallas. En el flete contratado con bloqueo, decir a quien bloqueó que el flete sigue y cómo pedir ayuda.

### 22. Calificación de los dos

**Qué ve cada quien**

1. Cliente: califica tras «Ya pagué» o cuando queda pagado.
2. Camionero: califica solo cuando él marcó «Pagado».
3. Una sola vez, sin cambiarla.
4. A ciegas: cuenta cuando califican los dos o a los catorce días.
5. Si el cliente no califica en siete días tras el pago, ya no se le pide.

**Qué pasa hoy en el código**

- `srv/cliente.ts` `calificar` (una vez: resuelto). `srv/comun.ts` `SQL_ESTRELLAS` (a ciegas: resuelto).
- La nota que recibe el cliente no se muestra a nadie. Los comentarios no se muestran a nadie.
- Si el cliente no paga, el camionero nunca ve dónde calificarlo, salvo que mienta marcando «Pagado».

**Veredicto: Resuelto en servidor, cliente y Driver, sin ver en un teléfono.**

**Primera lectura: Hueco.**

**Servidor (26 dic 2026):** **servidor resuelto, falta pantalla.** El acuerdo trae `miCalificacion` y `calificacionRecibida`, y se califica desde «Entregado» (pruebas «6» y «20»).

**Cliente (26 dic 2026):** se califica desde «Entregado» y, cuando calificaron los dos, se ve la nota recibida. Los comentarios siguen sin mostrarse a nadie. Prueba `cli/logica.test.ts`.

**Driver (26 dic 2026):** se califica desde «Entregado», sin marcar «Pagado»; se ve la nota puesta y la recibida. Prueba `drv/hojaCargas.test.ts`.

**Arreglo propuesto:** mostrar al camionero las estrellas del cliente en la carga. Dejarle calificar desde «Entregado». Mostrar los comentarios en la ficha del camión, o quitar la casilla.

---

## D. Operación

### 23. El equipo apaga Camiones en una ciudad con cargas y fletes en curso

**Qué ve cada quien**

1. Fletes contratados: siguen. Los pasos, el chat y la tarjeta del inicio se mantienen.
2. Cargas abiertas: el cliente ve sus precios; al aceptar recibe «Camiones no está disponible en esa ciudad».
3. Camionero: deja de ver las cargas. La entrada sigue si tiene un flete vivo.
4. Si era la única ciudad encendida, la portada de Camiones del cliente dice «Todavía no hay camiones» y esconde sus cargas y fletes.
5. Nadie recibe aviso.

**Qué pasa hoy en el código**

- Resuelto: rutas de pasos sin exigir ciudad abierta, `cli/FletesVivos.tsx`, `drv/logica.ts` `entradaDe`.
- `cli/PantallaCamiones.tsx` solo pinta contratos y cargas dentro de una ciudad escogida de la lista encendida.
- `srv/equipo.ts` apaga sin decir cuántos fletes hay.

**Veredicto: Resuelto en el cliente, sin ver en un teléfono.**

**Primera lectura: Hueco de pantalla.**

**Cliente (26 dic 2026):** «Tus cargas» y los fletes salen siempre, sin ciudad escogida ni ciudades abiertas, y también en Pedidos. Sin construir: decir en el panel cuántos hay al apagar y avisar a los dueños de cargas abiertas. Prueba `cli/logica.test.ts`.

**Arreglo propuesto:** pintar «Tus cargas» y fletes siempre, haya o no ciudades. En el panel, decir «hay N fletes y M cargas» al apagar. Avisar a los dueños de cargas abiertas.

### 24. Borran la cuenta, se suspende el camión o vence un papel con un flete en curso

**Qué ve cada quien**

1. Camionero o cliente borra su cuenta con la carga en el camión: se permite.
2. El acuerdo queda «aceptado» para siempre, sin carga, sin ruta, sin chat.
3. La otra persona no recibe aviso. Su tarjeta queda colgada.
4. La comisión pendiente se va con la cuenta.
5. Camión suspendido: sale del directorio. El flete sigue. Un acuerdo aún propuesto **se puede aceptar**.

**Qué pasa hoy en el código**

- `apps/servidor/src/borrarCuenta.ts`: revisa pedidos, viajes, retiros y recargas. No revisa `camiones_acuerdos`. Luego vacía textos y borra mensajes.
- `srv/cliente.ts` aceptar no revisa que el conductor y su vehículo sigan aprobados.
- `srv/conductor.ts` `avanzar` tampoco.
- Vencimiento de papeles: `SQL_CAMION` mira solo `v.estado = 'aprobado'` y KYC aprobado. Si un documento vencido cambia ese estado: sin verificar.

**Veredicto: Hueco.** Deja una carga y dinero en el aire.

**Servidor (26 dic 2026):** **resuelto en el servidor.** No se borra la cuenta con un flete vivo, y aceptar exige conductor activo y camión aprobado (pruebas «2» y «3»). Avisar al suspender un camión con un flete vivo sigue sin construir.

**Arreglo propuesto:**

- No permitir borrar la cuenta con un flete sin pagar, como con los viajes. Mensaje claro.
- Aceptar exige conductor activo y camión aprobado.
- Al suspender, avisar al cliente y al equipo de cada flete vivo.
- Comprobar qué hace un papel vencido y que saque el camión.

### 25. Abuso

**Cliente publica 50 cargas**

- Tope de cinco al día por cliente (`cargasPorClienteDia`, ajustable hasta 50). Cerrar no devuelve cupo. Resuelto.
- El conteo y el guardado van aparte: pedidos simultáneos podrían pasar el tope (sin verificar). Publicar no tiene límite por ráfaga.

**Camionero declara un peso falso**

- `capacidadKg` de 0 a 60.000 sin revisión; manda sobre la carrocería. Una pick-up puede decir 30 toneladas. Hueco.

**Avisos repetidos**

- Retirar el precio y mandarlo otra vez vuelve a sonarle al cliente, sin límite. Hueco.
- Chat: 40 mensajes en diez minutos por lado e hilo. Un aviso por mensaje.

**Correos**

- Hasta 120 por carga, unos 600 por cliente al día. Pasan por `enviarCorreo` con prioridad «momento»: sobre el 80 % del cupo se omiten. Freno resuelto.
- Ese 80 % lo pueden consumir las cargas de camiones y frenar los demás correos. Hueco.
- No hay forma de dejar de recibirlos salvo ocultar el camión.

**Mensajes de texto**

- Solo en «Avisarle», uno, desconectado, con interruptor apagado de fábrica, horas de silencio y topes por camión, cliente y ciudad. Resuelto (`srv/avisos.ts` `mensajeAlCamion`).

**Veredicto: Hueco.**

**Servidor (26 dic 2026):** **resuelto en parte.** Tope de cargas abiertas y de cambios de precio (pruebas «9»). Siguen abiertos el peso falso y el tope de correos por día.

**Arreglo propuesto:** limitar los kilos declarados a un máximo por carrocería. Avisar de un precio nuevo una vez por carga y camión. Tope diario de correos de Camiones por camión y en total. Límite de ráfaga en publicar y responder.

### 26. Dinero: la comisión

**Qué ve cada quien**

1. Camionero: «Ganas» en verde y la comisión de Divoox aparte, antes de enviar.
2. Al marcar «Entregado» sale de su saldo prepago, una vez.
3. Cliente: nunca ve comisión.
4. Panel: comisión en verde.

**Qué pasa hoy en el código**

- Cliente sin comisión: `srv/comun.ts` `acuerdoPublico` no la lleva. Resuelto.
- Ganancia en verde en Driver: `drv/piezas.tsx` `TarjetaGanancia`. Resuelto.
- Cobro único: `finanzas/conductor.ts` `cobrarComisionConductor` con referencia única. Resuelto.
- Si falla: sigue apartada y la pasada del reloj la cobra (`srv/trato.ts` `cuadrarReservas`). Resuelto.
- Porcentaje: sale de la política de «Carro» de la ciudad. No hay 15 % ni 10 % escritos en Camiones.
- `schema.sql` siembra para Carro en Venezuela en dólares un 10 % general. Si el 15 % no está cargado, se cobraría 10 %. Sin política, se cobra cero. Con flota o días sin cobro, cambia.

**Veredicto: Sin verificar** el porcentaje real de cada ciudad en producción.

**Servidor (26 dic 2026):** **resuelto en el servidor lo que era código.** Filas repetidas no suman, sin política de la ciudad vale la del país y sin ninguna no se firma y se avisa al equipo (pruebas «A»). Gerencia informó los porcentajes de producción (15 % general, 10 % en Ciudad Guayana); aquí no se volvieron a medir.

**Arreglo propuesto:** antes de encender cada ciudad, leer la política vigente y comprobar con un flete de prueba: 15 % en una ciudad y 10 % en Ciudad Guayana. Hacerlo parte del encendido.

---

## E. Fotos del camión, preguntas de mudanza y documentos

Escrita el 26 dic 2026, **antes** de construir (orden de Richard por Gerencia). Venezuela. Cada caso dice cómo tiene que quedar.

**Estado (26 dic, noche):** construidos los casos 27 a 35 y comprobados con pruebas automáticas del servidor y de las pantallas (`galeria.test.ts`, `mudanza.test.ts`, `documentos.test.ts`, `fotosDelCamion.test.ts`). **Sin medir en un teléfono:** elegir varias fotos, elegir y abrir un PDF, y subir con mala señal real.

### 27. Camión sin ninguna foto

1. Sale en la lista y en su ficha con el ícono de siempre. Se puede contratar igual.
2. En Driver, su aviso le dice qué fotos ayudan: de frente, completo, por dentro y cargado. Son ideas, no pasos.
3. Las fotos del registro (placa, papeles) nunca se usan para rellenar. Siguen privadas.

### 28. Diez fotos con mala señal

1. Elige varias de una vez. Cada una se achica en el teléfono y sube sola, una detrás de otra.
2. Si una falla, las que ya subieron quedan. La que falló se queda a la vista con «Reintentar».
3. Si la foto llegó pero la respuesta se perdió, reintentar no la duplica: cada foto lleva su propia marca.
4. Si sale de la pantalla a mitad, quedan guardadas las que ya subieron.
5. La número once no entra: se lo dice con el tope, y no se guarda nada suelto en el almacén.
6. Dos fotos que llegan a la vez entran las dos: agregar es una sola orden en la base, sin leer antes.

### 29. Ordenar, escoger la portada y borrar

1. La primera es la portada: sale en la lista, en la ficha y en la tarjeta del flete.
2. Si ordena desde un teléfono y a la vez entra otra foto, el orden viejo no borra la nueva: se le muestra la lista al día.
3. Si borra la portada, la siguiente pasa a serlo. Si borra la última, vuelve el ícono.
4. Con el aviso oculto, él sigue viendo y ordenando sus fotos. El público no.
5. Quien ya tenía una foto la conserva como la primera.

### 30. Una foto con un teléfono escrito

1. La foto se guarda al momento y él la ve «En revisión». Su aviso sale igual, con las que ya están aprobadas o con el dibujo de su camión.
2. El equipo la ve en su bandeja. Toca «Publicar» y sale, o «Pedir otra foto» con el motivo ya escrito: «Se ve la placa» o «Se ve un teléfono».
3. Si le piden otra, el aviso le abre esa misma foto. La nueva queda en el mismo lugar y vuelve a revisión. Las demás siguen publicadas.
4. Si cambia la foto dos veces por mala señal, queda una sola. Si ya la había borrado, se le dice y no se agrega nada.
5. La foto de un camión no le cae al Gerente de la zona: la decide el equipo de Divoox.
6. Cualquiera puede reportar el aviso con el botón que ya existe.
7. Leerlas con inteligencia artificial en la nube quedó descartado por Gerencia.

### 31. El equipo sube las fotos de un conductor

1. Desde la ficha del vehículo en el panel, con el mismo tope y las mismas reglas de archivo.
2. Queda anotado quién la subió, en qué camión y cuándo. El conductor la ve en su aviso y la puede borrar.
3. Un Gerente solo llega a los vehículos de su zona, con el mismo alcance de las demás fotos del vehículo.

### 32. Mudanza: quién carga y en qué piso

1. Dos preguntas, un toque cada una, las dos opcionales. Sin responder, la carga se publica igual.
2. «¿Quién carga y descarga?»: yo me encargo, o que el transportista lleve ayudantes.
3. «¿En qué piso?», una para la recogida y otra para la entrega. La planta baja es una respuesta, no un vacío.
4. El camionero lo ve antes de poner su precio. Si el cliente no contestó, no sale nada inventado.

### 33. La carga ya publicada cambia de piso

1. Vale como cualquier otro cambio de la carga: se avisa a quien ya puso precio, porque su precio pudo cambiar.
2. Con el trato ya aceptado, la carga no se edita. Lo nuevo se habla en el chat y se pide un cambio del acuerdo.
3. El acuerdo guarda lo que se contestó al aceptarlo.

### 34. Los documentos del flete

1. Hasta cinco, en PDF o foto, opcionales. Los sube el cliente **después de contratar**, desde «Tu camión» (así quedó en la demostración).
2. Los ven el cliente y el conductor **contratado**. Quien solo cotiza no los ve ni sabe que existen.
3. El archivo se revisa por dentro: un archivo con nombre de PDF que no es PDF no entra. Tope de peso por archivo.
4. Nunca pasan por una caché pública. Se abren con la sesión de uno de los dos. El visor de PDF del teléfono no tiene sesión: recibe una dirección firmada que dura cinco minutos.
5. Si el flete se cancela, ese conductor deja de verlos en el momento. Si se contrata a otro, los ve el nuevo.
6. Se borran solos 30 días después de entregar, 7 días después de cancelarse sin contratar a otro, y como mucho a los 90 días de subidos. Con una disputa o un problema abierto, se guardan hasta resolverlo.
7. Si alguien borra su cuenta, sus documentos se borran con ella.

### 35. El cliente contrata desde fuera de Venezuela

1. Sube los documentos y ve las fotos igual, desde cualquier país.
2. Si quien recibe la carga es otra persona, el conductor ya tiene los papeles en su app: nadie tiene que mandárselos por fuera.

---

## F. Cuándo se paga el flete

Lo decidió Richard el 26 de diciembre de 2026: «Sí, que lo diga». El pago sigue siendo entre ellos: Divoox no lo cobra, no lo guarda y no promete devolverlo. La comisión se aparta y se cobra igual que siempre.

### 36. El conductor escoge y el cliente lo ve antes de contratar

- **Qué pasa:** en el acuerdo hay tres botones: «Al cargar», «Mitad y mitad» y «Al entregar». Si no toca nada, queda al entregar.
- **Qué ve el cliente:** «Cuándo pagas» con su monto, debajo del precio, antes de «Aceptar precio».
- **Si lo quieren cambiar:** antes de contratar, «Pedir un cambio» y otro acuerdo. Con el flete contratado no se toca: se cancela sin costo y se hace otro, mientras no se haya recogido la carga.
- **Servidor:** hecho. Con $40.01 y mitad y mitad, son $20.00 y $20.01: la suma es exacta.

### 37. Paga al cargar

- **Antes de recoger:** el cliente no ve ningún dato de pago. El acuerdo le dice cuándo le van a salir.
- **El conductor marca que recogió:** al cliente le llega el monto y cómo pagar, y los datos salen en «Tu camión». Quien está fuera lee que puede hacerlo un familiar allá.
- **El cliente toca «Ya pagué»:** al conductor le llega con el monto, y confirma con «Recibí $180.00 de Ana». Un doble toque no avisa dos veces.
- **El conductor no confirma:** el flete sigue, puede salir y entregar. Queda dicho «el cliente dice que pagó». Si no se ponen de acuerdo, los dos tienen «Tengo un problema con este flete».
- **Al entregar con todo confirmado:** el flete queda pagado solo, sin otro toque.

### 38. Pagó al cargar y la carga no llega

- **¿Puede cancelar el conductor y quedarse con la plata?** No. Con la carga recogida no cancela ninguno de los dos: solo el equipo.
- **¿Se cierra solo a los siete días?** No. Ese cierre es solo para fletes que nadie recogió.
- **¿Quién se entera?** El cliente puede contar un problema en cualquier momento. Si nadie dice nada, tres días después de la fecha se les pregunta a los dos y al equipo le llega un correo. En «Camiones por ciudad» ese flete sube arriba, con lo pagado y si el conductor lo confirmó.
- **¿Divoox devuelve ese dinero?** No, porque nunca lo tuvo. Si el equipo cancela el flete, el aviso a los dos lo dice de frente. **Este es el límite real de pagar al cargar.**
- **La comisión:** con un problema o una disputa abierta no se cobra. Si el equipo cancela, vuelve al conductor.

## G. Permisos y guías del viaje

### 39. Escoge el tipo de carga al publicar

- **Es opcional.** Sin tocar nada, la carga sale igual y nadie ve un renglón vacío.
- **Escoge «Plantas, frutas o verduras»:** lee que suele hacer falta una guía del INSAI y que pregunte antes de escoger el día. Marca cómo va. «Otra cosa» no dice nada.
- **El camionero:** lo ve antes de poner su precio. Si le preocupa, pregunta por el chat o no contesta la carga.
- **Cambia de «La estoy sacando» a «Ya la tengo»:** el acuerdo que ya le mandaron sigue valiendo y nadie recibe un aviso de más.

### 40. Mudanza con matas en el mismo camión

- **Dos papeles:** el de mudanza y la guía de las matas. Escoge «Mudanza del hogar» y en lo que lleva escribe las matas.
- **Adjunta los dos:** caben hasta cinco archivos.
- **Límite:** la app dice «Guía adjunta» con el primero. No sabe si falta el otro, porque no lee los archivos. El camionero los puede abrir antes de salir.

### 41. Saca la guía después de contratar

- **La oficina pide los datos del camión:** toca «Datos para la guía» y copia nombre, modelo y placa. Antes de contratar no existen. La cédula no va: si se la piden, se la da el conductor.
- **La adjunta:** al camionero le llega un aviso y ve «Guía adjunta».
- **Llega el día y no hay guía:** el camionero ve «Falta la guía». Puede salir igual o escribirle: lo deciden ellos.

### 42. La guía no sale a tiempo

- **Cualquiera de los dos toca «Mover el día»** y propone otro. El flete sigue para el de antes hasta que el otro acepte.
- **Acepta:** cambia el día y nada más. No se cancela, no se paga otra comisión y no se pierden los papeles.
- **No puede:** sigue el de antes. Pueden proponer otro o cancelar sin costo, mientras no se haya recogido.
- **Los dos proponen a la vez:** vale la última, y quien contesta una vieja lee que cambió.
- **Ese día el camionero ya tiene otro flete:** se lo dice antes de aceptar, sin impedírselo.
- **Ya había pasado el día:** se puede mover igual, y el cierre a los siete días cuenta desde el nuevo.

### 43. El cliente está fuera y tramita un familiar

- **Los datos se copian** y se mandan al familiar por donde hablen.
- **El familiar saca la guía** y le pasa la foto; el cliente la adjunta desde donde esté.
- **Ida y vuelta:** son dos fletes, cada uno con sus papeles. Los de la ida no salen en la vuelta.

## H. El ROTC y los otros permisos del camión

### 44. Sube su ROTC

- **Es opcional.** Sin él se registra, publica su aviso, contesta cargas y lo contratan igual. En ninguna pantalla se le dice que la ley lo obliga.
- **Lo sube en PDF o foto** y escribe hasta cuándo vale. Si no pone la fecha, la escribe el equipo al aprobar: la app nunca la calcula.
- **Mientras lo revisan:** él ve «En revisión» y su ficha pública no dice nada.
- **Aprobado:** la ficha dice «ROTC verificado». El cliente no ve el documento, ni el número, ni la fecha.

### 45. Se lo devuelven

- **Ve el motivo** en «Mi aviso» y le llega un aviso. Trabaja igual mientras tanto: no hay pausa ni plazo.
- **Sube otro:** reemplaza al devuelto.

### 46. Se le vence

- **A los 30 días y a los 7 días de vencer** le llega un aviso, uno por plazo, de día. A una pickup no se le recuerda.
- **Renueva antes:** el aprobado sigue valiendo hasta que el equipo decide el nuevo.
- **No renueva:** ese día la ficha deja de decir «ROTC verificado», sin aviso rojo ni explicación al cliente.

### 47. El camión está a nombre de otra persona

- **Ya estaba resuelto.** El título se lee; si el dueño no es el conductor, no se aprueba solo y la ficha del equipo dice «dueño distinto: puede ser un familiar, lo decides tú».

### 48. Se le cae la señal al subir, o tiene cinco permisos

- **Reintenta** con la misma marca: no se repite.
- **Con cinco:** la app le pide quitar uno. El ROTC no cuenta entre esos cinco.
- **Quita uno o borra su cuenta:** se borra también el archivo.

## I. El precio de referencia

### 49. Publica su carga y ve entre cuánto y cuánto suele costar

- **Nace apagado.** Sin encenderlo no se ve nada ni se consulta ninguna ruta.
- **Encendido:** al publicar, en la pantalla de su carga lee una línea: «Precio de referencia en camión para 100 km: entre … y … en total. El precio final lo acuerdan ustedes». Sigue ahí cuando le llegan los precios, para comparar.
- **El conductor ve el mismo total** donde pone su precio, y al lado lo que le queda a él. Puede pedir más o menos: nada lo frena.
- **El rango es lo que recibe el conductor:** de 2 a 3 dólares por kilómetro. Con el 15 % de comisión, el cliente ve de 2,35 a 3,53; con el 10 %, de 2,22 a 3,33. En 100 km al 15 %, el cliente lee entre 235 y 353, y a él le quedan entre 200 y 300.

### 50. No se puede medir la ruta

- **Sin los dos puntos en el mapa, sin camino por carretera, con el cupo del día gastado o con el mapa caído:** la carga se publica igual y no se dice nada. Nunca se muestra un número estimado en línea recta.
- **Cambia la recogida o la entrega:** la ruta vieja se borra y se mide otra vez. Si la nueva no se puede medir, la línea desaparece.
- **La publica otra vez con otro día:** usa la misma ruta, sin otra consulta.
- **La ciudad no tiene comisión puesta:** no sale el rango; no se inventa un cero. Tampoco si la comisión tiene un mínimo, un tope o es un monto fijo.

### 51. Pickups y vans

- **Carga para una pickup o una van, o un conductor que solo tiene una de ellas:** no ve ningún rango. No tenemos dato.
- **Carga liviana para todos:** la línea dice «en camión». Una pickup o una van puede contestar más barato, y es normal.

### 52. Hasta cuándo vale un precio

- **Vale lo que vale la carga:** hasta que pase su día o hasta los siete días, lo que llegue primero. Los dos leen la misma fecha y hora, en la hora de la ciudad de recogida.
- **La carga vence, el cliente la cierra o la toma otro:** al conectarse, el conductor lee «Tu precio de … por la carga de … a … ya venció». Sale una sola vez en ese teléfono, junto con lo que se perdió, tres como mucho.
- **Retiró su precio, o la contrató él:** no se le dice nada.
- **El cliente abre una carga vencida:** sus precios siguen a la vista con «Estos precios ya vencieron», y puede publicarla otra vez.

## Resumen de huecos por gravedad

Es el de la primera lectura; el estado de hoy está en la línea «Servidor» de cada caso.

| Orden | Caso  | Hueco                                                                                     | Tipo                      |
| ----- | ----- | ----------------------------------------------------------------------------------------- | ------------------------- |
| 1     | 24    | Se borra la cuenta con un flete en curso; un camión suspendido todavía se puede contratar | Dinero y carga en el aire |
| 2     | 18    | Sin salida si no pagan, no confirman o marcan «Entregado» en falso                        | Dinero en disputa         |
| 3     | 19    | Sin botón de problema, sin caso, sin Camila; el equipo casi no puede actuar               | Disputa sin salida        |
| 4     | 15    | Tras recoger no hay salida visible; reapertura sin aviso                                  | Sin salida                |
| 5     | 17    | El camión no llega y nada lo detecta                                                      | Sin salida                |
| 6     | 21    | Falta reportar y bloquear en las pantallas                                                | Tiendas y seguridad       |
| 7     | 7     | «Le avisamos» sin que llegue nada; el cliente no recibe correos                           | Engaña                    |
| 8     | 4     | Ciudad sin camiones: promete respuestas imposibles                                        | Sin salida                |
| 9     | 12    | Nadie responde y la carga directa no se abre a todos                                      | Sin salida                |
| 10    | 3     | «Hoy» falla desde fuera; solo pago móvil; sin cifra en bolívares                          | Bloquea y disputa         |
| 11    | 23    | Al apagar, el cliente deja de ver cargas y fletes en Camiones                             | Sin salida                |
| 12    | 11    | La comisión no se aparta; varios acuerdos con un solo saldo                               | Dinero                    |
| 13    | 26    | Porcentaje real sin verificar                                                             | Dinero                    |
| 14    | 10    | Dos fletes el mismo día sin advertencia                                                   | Plantón                   |
| 15    | 25    | Peso falso, avisos repetidos, correos que gastan el cupo                                  | Abuso                     |
| 16    | 8     | Correo a direcciones sin confirmar                                                        | Regla rota                |
| 17    | 2     | Se publica en la ciudad equivocada                                                        | Confusión                 |
| 18    | 16    | La carga vence y desaparece sin aviso                                                     | Confusión                 |
| 19    | 14    | Sin rechazo, sin precio en el cambio, perdedores sin aviso                                | Confusión                 |
| 20    | 5 y 6 | Hoja del camionero y «mientras estabas desconectado»                                      | Decidido sin construir    |
| 21    | 1     | El acuerdo propuesto no sale en la pantalla de la carga                                   | Pantalla                  |
| 22    | 9     | Con dos camiones no puede escoger                                                         | Pantalla                  |
| 23    | 13    | Sin estrellas en la lista; respuestas que desaparecen                                     | Pantalla                  |
| 24    | 22    | La nota del cliente no se ve; no se puede calificar a quien no paga                       | Reputación                |
| 25    | 20    | Rendijas del detector y celular en el pago móvil                                          | Fuga de contacto          |
