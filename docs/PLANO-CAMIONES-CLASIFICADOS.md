# Plano de Camiones (clasificados, carga publicada y acuerdo)

Orden de Richard del 26 de diciembre de 2026, por Gerencia. Aplica a **Venezuela**, visible desde
cualquier país. Demostración aprobada: `~/Documents/Entregas/Divoox/demo-camiones/` (fuera del repo).
Ficha de mercado: `docs/investigaciones-rea/2026-12-26-camiones-clasificados.md`.
Candado que nace con esto: `C-CAMIONES-CLASIFICADOS`.

## 1. Qué es, en una línea por pieza

1. **Directorio.** Los camiones registrados y aprobados de una ciudad se ven siempre, conectados o no:
   foto, tipo, capacidad, ciudad y estado.
2. **Carga publicada.** El cliente dice una vez qué lleva, de dónde a dónde y qué día. El aviso sale a
   todos los camiones de la ciudad de recogida.
3. **Respuestas.** Cada conductor que quiera contesta con su precio. Una respuesta viva por camión; la
   puede cambiar. El cliente escoge.
4. **Aviso directo.** Desde la ficha de un camión: «Avisarle que lo necesito». Es la misma carga
   publicada, dirigida a un solo camión.
5. **Chat previo.** Un hilo por carga y conductor. Sin datos de contacto. Aviso amarillo si aparece un
   celular; no bloquea.
6. **Acuerdo.** El conductor llena la tarjeta (carga, ruta, día, precio). El cliente acepta o pide un
   cambio. Al aceptar queda contratado.
7. **Tarjeta viva.** Cinco pasos: contratado, carga recogida, en viaje, entregado, pagado. En el cliente
   y en Driver.
8. **Pago.** Entre ellos, por pago móvil. Divoox no toca ese dinero. Sin tarjeta.
9. **Comisión.** Del saldo prepago del conductor, con la pieza que ya existe.
10. **Calificación.** De los dos, al llegar a «Pagado».
11. **Precio guardado.** Cada acuerdo aceptado queda con su ruta y su carga. El rango de precios de
    referencia no está construido.
12. **Inicio del cliente.** Cuadro «Camiones» donde hoy está Licores; Licores dentro de «Más servicios»;
    «Más servicios» se despliega hacia abajo; banner «Contrata camiones».

## 2. Arquitectura

No pasa por el despacho ni por la máquina de viajes. Es un directorio con su propio ciclo, como
Ambulancia (C-AMBULANCIA), que es la plantilla: servicio del catálogo, apagado por ciudad, sin oferta
automática.

- **Servidor:** carpeta nueva `apps/servidor/src/camiones/` (no pertenece a ningún módulo congelado).
- **Lógica pura compartida:** `packages/compartido/src/camiones.ts` (estados, pasos, textos, validación)
  y `celularEnTexto.ts` (detector).
- **Cliente:** `apps/cliente/src/camiones/` y la ruta `app/trucks`.
- **Driver:** `apps/repartidor/src/camiones/`.
- **Panel:** tarjeta dentro de «Países y servicios» para el interruptor y sus topes; pantalla «Camiones»
  para mirar cargas y acuerdos y abrir un caso.

### Tablas nuevas (todas con `zona_id` de la ciudad de recogida: son del lugar)

| Tabla                     | Qué guarda                                                                                       |
| ------------------------- | ------------------------------------------------------------------------------------------------ |
| `camiones_fichas`         | Lo público de cada camión: vehículo, capacidad en kilos, foto del aviso, si se muestra           |
| `camiones_cargas`         | La carga publicada: cliente, qué lleva, recogida, entrega, día, estado, camión directo si lo hay |
| `camiones_respuestas`     | El precio de cada conductor para una carga; una viva por conductor                               |
| `camiones_mensajes`       | El chat del hilo carga más conductor, con la marca de aviso amarillo                             |
| `camiones_acuerdos`       | La tarjeta de acuerdo y el contrato: precio, comisión, paso actual y la hora de cada paso        |
| `camiones_avisos`         | Cada aviso enviado (notificación, correo o texto), para los topes                                |
| `camiones_calificaciones` | Estrellas de cada lado; una por acuerdo y autor                                                  |
| `camiones_problemas`      | Lo que contó cada parte de un flete, con su ticket; uno abierto por lado                         |

Ninguna columna nueva en tablas que ya existen.

### Rutas (bajo `/datos`)

Cliente:

- `GET /camiones/ciudades` — ciudades con camiones (para quien está en otro país o ciudad).
- `GET /camiones?zona=` — directorio de la ciudad.
- `GET /camiones/:id` — ficha con la marca de verificado y las calificaciones.
- `POST /camiones/cargas` — publicar (o avisar a un camión, con `camionId`); `pesoKg` opcional.
- `GET /camiones/cargas/mias` y `GET /camiones/cargas/:id` — mis cargas con sus respuestas.
- `PUT /camiones/cargas/:id` y `POST /camiones/cargas/:id/cerrar`, `…/repetir` (con `dia`) y `…/abrir`.
- `GET|POST /camiones/cargas/:id/chat/:conductor`.
- `POST /camiones/acuerdos/:id/aceptar`, `…/pedir-cambio`, `…/cancelar`, `…/pague`, `…/calificar`,
  `…/problema`.
- `GET /camiones/contratos/vivo` — la tarjeta viva del inicio.

Conductor:

- `GET|PUT /conductor/camiones/ficha` — su aviso (capacidad, foto, mostrarse).
- `GET /conductor/camiones/cargas` — cargas abiertas de su ciudad y las dirigidas a él.
- `PUT /conductor/camiones/cargas/:id/respuesta` y `DELETE` — su precio.
- `GET|POST /conductor/camiones/cargas/:id/chat`.
- `POST /conductor/camiones/cargas/:id/acuerdo` — proponer la tarjeta.
- `POST /conductor/camiones/acuerdos/:id/recogida` (con foto), `…/en-viaje`, `…/entregado`,
  `…/pago-recibido`, `…/cancelar`, `…/calificar`, `…/problema`.
- `GET /conductor/camiones/contratos` — sus contratos con la franja.

Equipo:

- `POST /admin/camiones/acuerdos/:id/disputa`, `…/problema-resuelto` y `…/sin-comision`, con motivo y
  auditoría.
- `GET /admin/camiones` — interruptor por ciudad, conteos y topes.
- `PUT /admin/camiones/config` — topes y decisiones con interruptor.
- `GET /admin/camiones/acuerdos` — lista para mirar; el encendido por ciudad usa la ruta de servicios
  que ya existe.

## 3. Decisiones tomadas con el estándar del mercado (cada una con su interruptor)

Fuente: la ficha. Lo que la ficha no pudo verificar va como inferencia y así se rotula allí.

| Tema                                  | Como nace                                                                                                                                                                                                      | Interruptor                                                                          |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Celular en el chat antes del acuerdo  | Solo aviso amarillo; no se tapa                                                                                                                                                                                | `tapar_celular`                                                                      |
| Qué se comparte al aceptar            | Nada nuevo: siguen por el chat de la app. Compartir el celular después del acuerdo NO está construido                                                                                                          | —                                                                                    |
| Cuánto dura abierta una carga         | Hasta el día del viaje, siete días como mucho                                                                                                                                                                  | `dias_abierta`                                                                       |
| Quién propone el acuerdo              | El conductor; el cliente acepta o pide un cambio con su precio                                                                                                                                                 | —                                                                                    |
| Cuándo se cobra la comisión           | Al «Entregado», una vez. Al armar y al aceptar se comprueba que el saldo cubra esa y las de sus fletes vivos; no se aparta dinero                                                                              | —                                                                                    |
| Conductor sin saldo ni crédito        | Puede contestar con su precio; no puede mandar la tarjeta de acuerdo hasta recargar. El cliente conserva las demás respuestas                                                                                  | —                                                                                    |
| Cancelar después del acuerdo          | Antes de recoger: sin cargo, y la carga se vuelve a avisar una vez. Después de recoger: «Tengo un problema con este flete», que abre un ticket. En disputa no cancela ninguno de los dos                       | —                                                                                    |
| Ciudad que manda en la comisión       | La de recogida                                                                                                                                                                                                 | —                                                                                    |
| A quién le llega la carga             | Por anillos (sección 8), siempre a los que pueden con su peso, si el cliente lo dijo (`pesoKg`)                                                                                                                | `radioCercaKm`, `avisarDestino`                                                      |
| Avisos a desconectados                | Al publicar: notificación en Driver y un correo a cada camión que puede con la carga; nunca mensaje de texto. Al avisarle a un camión concreto: notificación y, si está desconectado, un solo mensaje de texto | `smsActivo`                                                                          |
| Topes de mensajes de texto            | Tres por camión y día; diez por cliente y día; tope del día por ciudad; nunca de noche                                                                                                                         | en la configuración                                                                  |
| Precio de referencia                  | Construido y apagado (C-CAMIONES-REFERENCIA): rango por kilómetro según el tipo de camión, más la comisión de la ciudad. Es una guía; la pickup no tiene dato                                                  | `precioReferencia`, `refVan`, `ref350`, `refCerrado`, `refRefrigerado`, `refMudanza` |
| Calificación                          | A ciegas: se publica cuando califican los dos o a los catorce días                                                                                                                                             | —                                                                                    |
| Adelanto                              | Divoox no lo cobra ni lo guarda. Plan para más adelante, sin construir: [depósito de garantía](PLAN-CAMIONES-DEPOSITO-DE-GARANTIA.md)                                                                          | —                                                                                    |
| Foto del camión                       | La que el conductor publique en su aviso; mientras tanto, el dibujo de su tipo. La del registro no se publica                                                                                                  | —                                                                                    |
| Otros contactos (fijo, correo, redes) | Sin aviso por ahora; anotado para Richard                                                                                                                                                                      | —                                                                                    |

## 4. Lo que solo enciende Richard

1. El servicio en producción, por ciudad.
2. Los mensajes de texto reales a un camión desconectado (solo al avisarle a él; publicar no manda).
3. El cobro real de la comisión (depende de que la política de comisión de cada ciudad esté cargada y
   aprobada: 15 % en Venezuela, 10 % en Ciudad Guayana).

Todo nace apagado en producción y encendido solo en el sitio de pruebas.

## 5. Módulos que toca

La máquina frena seis módulos en verde. Los demás los frena la carta de dueños: sin la frase de Richard,
el dueño contestaría «puede esperar a la 1.0», porque es una función nueva.

### Congelados en verde que necesito (frena la máquina)

| Módulo               | Para qué                                                      | Frase literal de Richard                                 |
| -------------------- | ------------------------------------------------------------- | -------------------------------------------------------- |
| `superadmin-armazon` | Una entrada «Camiones» en el menú del superadmin y su permiso | «autorizo romper el congelamiento de superadmin-armazon» |
| `web`                | Poner Camiones en la web pública con sus capturas reales      | «autorizo romper el congelamiento de web»                |

No necesito `billetera` (la comisión se cobra llamando a la pieza que ya existe, sin editarla), ni
`camila`, `respaldo` ni `candado`. Si al construir resulta que la reserva de la comisión exige editar la
billetera, pido esa frase aparte y mientras tanto la comisión queda apagada.

### Por estabilizar que toca (frena la carta)

| Módulo                 | Para qué                                                                                    | Frase literal de Richard                                   |
| ---------------------- | ------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| `base`                 | Siete tablas nuevas, el servicio en el catálogo y el enrutado por estado                    | «autorizo romper el congelamiento de base»                 |
| `comun`                | Piezas compartidas, lista del inicio, textos en inglés y registro de rutas                  | «autorizo romper el congelamiento de comun»                |
| `app-divoox`           | Inicio nuevo y las pantallas de Camiones del cliente                                        | «autorizo romper el congelamiento de app-divoox»           |
| `app-driver`           | Aviso del camión, cargas, precio, chat, acuerdo y franja en Driver                          | «autorizo romper el congelamiento de app-driver»           |
| `avisos`               | Los avisos nuevos, el correo, el mensaje de texto a un camión y la novedad para conductores | «autorizo romper el congelamiento de avisos»               |
| `publicidad`           | Que un banner pueda abrir Camiones                                                          | «autorizo romper el congelamiento de publicidad»           |
| `registro`             | Que borrar una cuenta borre también lo suyo de Camiones                                     | «autorizo romper el congelamiento de registro»             |
| `superadmin-pantallas` | La tarjeta del interruptor, la pantalla de acuerdos y la ayuda interna                      | «autorizo romper el congelamiento de superadmin-pantallas» |
| `docs`                 | La guía pública en español e inglés con sus capturas                                        | «autorizo romper el congelamiento de docs»                 |
| `publicacion`          | Los guiones de capturas y de punta a punta                                                  | «autorizo romper el congelamiento de publicacion»          |

No toca `viajes`, `despacho`, `verificaciones`, `gerentes`, `zonas-precios`, `recargas` ni
`promociones`. El vencimiento de una carga se calcula al leerla. Toca `reloj` solo para sumar la
tarea `camiones` (cada hora, minuto 25): los avisos de «¿Llegó tu camión?» y de carga vencida.

### Dos candados que cambian por esta orden

- `C-OCHO-ICONOS-SIEMPRE`: siguen siendo ocho, pero el cuarto pasa de Licores a Camiones.
- `C-ANUNCIOS-CON-TOPE` dice «nada de camiones sin orden escrita de Richard». El banner «Contrata
  camiones» va en el carrusel, no encima de la pantalla, y lo ordenó Richard el 26 de diciembre. Se anota
  en el candado.

## 6. Orden de construcción

1. Compartido y servidor, por tramos, cada uno con su prueba en rojo: directorio; carga y respuestas;
   avisos con topes; chat con aviso amarillo; acuerdo y precio guardado; cinco pasos; calificación;
   comisión y caso sin saldo.
2. Driver.
3. Cliente: pantallas de Camiones y el inicio.
4. Panel, ayuda interna, Docs y web.
5. Candado, revisor de calidad, vista previa, tren y tiendas.

## 7. El diseño aprobado no se rompe

Richard aprobó la demostración el 26 dic 2026 y pidió que quede como regla (C-CAMIONES-DISENO-APROBADO):
cada pantalla de la app lleva los textos, el orden y las piezas de la suya, y solo cambia el dibujo por la
foto real del camión. La referencia está en `docs/disenos/camiones-demo/`; cada cosa que la app todavía
no puede mostrar está ahí, en `fuera`, con el dato que falta. Lo único añadido es el peso opcional de la
carga, por orden suya del mismo día.

## 8. A qué camiones les llega una carga publicada (orden de Richard, 26 dic 2026) — Venezuela

Estado: **construido en el servidor, con pruebas; falta conectar las pantallas**. Vive en
`apps/servidor/src/camiones/anillos.ts`. Las ciudades internas de pruebas no se mezclan con las reales.

> Richard: «la oferta le sale a los camiones de la ciudad que él seleccionó… no va a salir a todos los
> camiones, va a salir los camiones que estén en la trayectoria que él señaló».

- **Nunca a todos.** La carga llega por anillos, siempre filtrada por kilos si el cliente los puso:
  1. los camiones de la ciudad de recogida;
  2. los que están cerca de la recogida, dentro de un radio por país (Configuración);
  3. los que tienen base en la ciudad de destino (les sirve de viaje de vuelta), con su interruptor.
- **Dónde está un camión:** conectado, su última ubicación de Driver si es reciente; si no, la ciudad
  de su registro. No se toca el despacho ni el rastreo.
- **El radio:** [DOC] DAT busca por radio en línea recta alrededor de la ciudad de recogida y el
  número lo escribe el transportista, hasta 450 millas; Uber Freight igual («pickup radius»). Ninguno
  publica un valor de fábrica. [INF] El valor de arranque (100 km) no tiene fuente: es un punto de
  partida para ajustar con los primeros datos reales, y vive en Configuración.
- **El tercer anillo:** [DOC] en Uber Freight, «Reloads» ofrece cargas que se recogen cerca de donde
  el camión descarga. [INF] Avisar al camión con base en el destino es decisión nuestra, no estándar:
  ese camión tendría que ir vacío hasta la recogida. Va último y se puede apagar.
- **Los tres anillos se avisan a la vez**, no escalonados.
- **La ciudad manda:** si el punto de recogida cae en otra ciudad nuestra, la carga se guarda en esa.
- **El cliente** ve a cuántos camiones se les avisó, sin nombres ni datos. Si son cero, se le dice
  claro y se le ofrecen los camiones registrados de las ciudades más cercanas para avisarle a uno.
- **Prueba en rojo:** una carga de Maturín no le llega a un camión de una ciudad lejana.

## 9. El camionero que estaba desconectado (orden de Richard, 26 dic 2026) — Venezuela

Estado: **construida en el servidor y en Driver, con pruebas; nadie la ha visto en un teléfono**. La lista
del conductor trae cada carga con su camión y las `perdidas` (tres, de siete días); la ficha trae
`correoConfirmado`. En Driver vive en `apps/repartidor/src/camiones/HojaCargas.tsx` y `useHojaCargas.ts`.

- Al abrir Driver y al conectarse le salta la hoja «Cargas para tu camión»: una tarjeta por carga
  abierta que le sirve (ruta, kilos, día, qué lleva, para cuál camión) con un solo campo, «¿Cuánto
  cobrarías?», «Enviar mi precio» y «No me interesa». Una vez por carga; nunca encima de un viaje u
  oferta en curso. Al conectado le salta igual, en vivo, cuando llega el aviso. Sin reloj ni castigo.
- Aparte y sin botones, «Mientras estabas desconectado»: máximo tres, de los últimos siete días, una
  sola vez. «…pero ya la tomó otro camión» o «…pero ya venció» (la cerró el cliente o pasó su día).
  Debajo: «Qué pena, no estabas conectado. Mantén Driver conectado: no te gasta nada y no pierdes la
  próxima». Mirar no escribe en la base: lo recuerda el teléfono.
- La notificación va por el canal de mayor importancia que suena una vez (no el bucle de las ofertas
  de viaje) y al tocarla abre esa carga. El
  servidor ya la manda así; mientras Driver no declare la capacidad `canal-pedido-nuevo`, suena por el
  canal de pedidos. **Sin probar con Driver cerrada del todo.**
- A quien no tiene correo confirmado se le invita, en una línea y sin frenarlo, a ponerlo.

## 10. Simulación (regla de Richard, 26 dic 2026)

Antes de lanzar, la función se recorre entera y por escrito: `docs/SIMULACION-CAMIONES.md`, veintiséis
casos con qué ve cada quien, qué pasa hoy en el código y su veredicto. Sin ella no hay visto bueno del
revisor ni tren. Al cierre de la primera pasada: ningún caso resuelto del todo, veintitrés con hueco,
dos decididos sin construir y uno sin verificar. Cada hueco lleva su arreglo propuesto. La segunda vuelta
(servidor) está anotada caso por caso en ese mismo documento.

## 11. Riesgos conocidos del dinero (26 dic 2026)

- **La comisión se aparta al aceptar (26 dic 2026, orden de Richard).** Armar el acuerdo solo comprueba el
  saldo. Cuando el cliente acepta se aparta, al entregar se cobra y si el flete no se hace vuelve al
  conductor, con la misma pieza de los viajes. Candado C-CAMIONES-RESERVA-COMISION.
- **La comisión espera con el flete en revisión.** Con un problema abierto o «en disputa», marcar
  «Entregado» no cobra; se cobra en el momento en que el equipo lo da por resuelto.
- **Resolver sin cobrar la comisión (construido el 26 dic 2026, sin medir en producción).** Si el equipo
  concluye que la entrega no ocurrió, la anula con motivo y auditoría desde la tarjeta del flete. Solo
  vale si no se ha cobrado (se mira el acuerdo y también el libro) y el flete está entregado o en
  revisión. Queda en «sin cobro» con `comision_anulada_en`, y ningún camino la retoma: ni marcar
  «Entregado» otra vez, ni quitar la disputa. Lo apartado vuelve al conductor. Hay que hacerlo antes de dar el
  problema por resuelto. No tiene vuelta atrás.
- **Una comisión ya cobrada no se devuelve desde Camiones:** eso es de la billetera (congelada).
- **Recogida y sin marcar la entrega:** la comisión sigue apartada hasta que el equipo decida. Esos fletes
  salen arriba en su lista a los siete días.
