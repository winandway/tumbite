# Bases por ESTADO: plan de arquitectura (ADR) — 16 dic 2026

> Pedido de Gerencia por orden de Richard (16 dic 2026): las bases se dividen por ESTADO geográfico, para que si una
> base se cae, se caiga un estado y no el país. El objetivo es AISLAR FALLAS, no solo sumar capacidad. Reemplaza la
> decisión «celdas por capacidad con nombre sin geografía» del ADR del 15 dic (`2026-12-15-celdas-auditoria-y-adr.md`,
> rama `claude/fase-bases-por-estado-e160db`) y su adopción en la respuesta a la V3 (sección 7).
>
> **Orden de construir:** Richard, 16 dic, en la sesión de plan-escala: «La base de datos debe ser por estado… uno falla,
> quedan otros trabajando… el mismo plan, pero por estado… Es mejor ir sobrados y no faltados… Lo que quiero es dividir las
> celdas. Entonces, trabajemos en eso.» El código está en la rama, apagado. Nada se enciende en producción sin el sí de
> Gerencia por cada estado, y las bases las crea Richard en el panel. País: Venezuela. Estados Unidos y Perú siguen en la base central hasta tener movimiento; entonces reciben su base con la misma mudanza.
>
> Etiquetas: [MEDIDO] por nosotros en vista previa o local · [REA] evidencia REA con hash · [DOC] documentación pública ·
> [OBS] observación pública · [INF] inferencia · [NV] no verificable hoy.

## 00. MANDA SOBRE TODO LO DE ABAJO: plan territorial V4.1 aprobado (16 dic 2026, tarde)

Aprobación escrita de Richard, por Gerencia (`2026-12-16-aprobacion-plan-territorial.md` en las notas compartidas). Cambia
tres cosas de este documento:

1. **Veinticinco territorios desde el principio:** los 23 estados, el Distrito Capital y las Dependencias Federales, cada
   uno con su base, listos para recibir registros aunque no tengan actividad. Más la central. No existe una base compartida
   para «el resto». Lista única: `apps/servidor/src/territorios.ts` (C-TERRITORIOS-VE).
2. **Se empieza por MÉRIDA**, no por Bolívar. Después va el orden técnico: Bolívar, Aragua, los estados sin movimiento,
   y Carabobo al final. Cada uno con su vigilancia, su vuelta atrás y el «sí» de Gerencia, que se lo lleva a Richard.
3. **El catálogo se normaliza antes de migrar:** cada zona con su letra oficial en `zonas.region`. Guion:
   `scripts/celdas/normalizar-catalogo.mjs`. En producción hay 15 por corregir y cero sin resolver. Se aplica con el
   «sí» de Gerencia.

Lo que se queda igual:

- La cuenta, la sesión, la billetera y el libro van en la base del estado (aprobado por Gerencia el 16 dic).
- En la central quedan el directorio, el equipo, Camila, la configuración y los avisos de Stripe.
- La celda la decide el servidor.
- La fase cero y el tiempo real siguen.
- Las pruebas de aceptación A1 a A7 de la V4.1 se escriben como pruebas automáticas. La A2 ya está: la caída inducida
  de Carabobo mientras Mérida registra, en `territorios.test.ts`.

**Crear las bases:** la API del sitio no tiene una herramienta para crearlas, y la documentación no da el tope de bases
por plan (los dos sitios están en Cosmos). Gerencia pide a YaDominios las herramientas `crear_base` y `listar_bases`
y la cifra del plan. Si no se puede, el paso más corto para Richard es crear solo DB_VE_MERIDA en el sitio de pruebas,
que es la primera oleada.

## 01. Matriz de las pruebas de aceptación A1 a A7 (V4.1, texto exacto en las notas compartidas)

| Prueba                                                  | Qué existe                                                                                                                                                                    | Qué falta                                                                                       | Riesgo        | Prueba                                                             | Responsable                        |
| ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ------------- | ------------------------------------------------------------------ | ---------------------------------- |
| A1 alta, login y operación en cada territorio           | Automática: los 25 encendidos a la vez; 24 registran, entran y leen su cuenta en su base; ninguna en base ajena. Dependencias Federales no tiene poblados: base lista y vacía | Repetirla en el sitio de pruebas cuando existan las bases                                       | Bajo          | `aceptacionTerritorial.test.ts` (rojo comprobado)                  | Esta sesión                        |
| A2 caída inducida de Carabobo                           | Automática: Carabobo caído, Mérida registra; la salud nombra el estado caído                                                                                                  | Repetirla en pruebas con la base real tumbada (interruptor de pausa) y con billeteras y pedidos | Medio         | `territorios.test.ts`                                              | Esta sesión                        |
| A3 saturación de una ciudad                             | Las cargas del 16 dic (12 conductores por base hoy, 120 tras la fase cero)                                                                                                    | Medir con dos bases reales; declarar que las ciudades de un mismo estado comparten base         | Medio         | Carga en vista previa                                              | plan-escala                        |
| A4 migración con saldo e historial intactos             | Mudanza verificada fila por fila y saldo por saldo, con vuelta atrás (`mudanza.test.ts`)                                                                                      | Ensayo en pruebas con la base de Mérida real                                                    | Alto (dinero) | `mudar-estado.mjs pruebas VE-MER ensayo`                           | Esta sesión, con el sí de Gerencia |
| A5 recuperación y vuelta atrás, RPO y RTO               | Ensayo de recuperación en main: restauración en 76 s, cero diferencias                                                                                                        | Repetirlo por base territorial                                                                  | Medio         | `scripts/estable/ensayo-recuperacion.mjs`                          | Versión estable                    |
| A6 registro concurrente; tokens y cabeceras manipulados | Automática: dos registros iguales a la vez dejan una cuenta; un token con prefijo cambiado no entra; la cabecera de zona no mueve la sesión ni elige la base                  | —                                                                                               | Bajo          | `aceptacionTerritorial.test.ts`, `celdaLaDecideElServidor.test.ts` | Esta sesión                        |
| A7 carga mixta 24 h, conciliación, alertas, costos      | Salud por estado, conciliación de dinero                                                                                                                                      | Correrla en pruebas con Mérida encendida                                                        | Medio         | Carga de 24 h en pruebas                                           | plan-escala y esta sesión          |

**Regla del viaje (C-VIAJE-EN-SU-ESTADO):** el viaje y el pedido viven en el estado donde empiezan. Mientras no
exista el modo visitante, una cuenta que pide en otro estado encendido recibe un aviso claro.

## 02. Foto de las quince zonas antes de corregir su estado (producción, 2026-12-16 12:06 UTC, solo lectura)

Para volver atrás: escribir de nuevo este `region` en cada zona (la auditoría del equipo guarda lo mismo).

| Zona                 | Nombre                                    | Estado escrito hoy |
| -------------------- | ----------------------------------------- | ------------------ |
| VE-ARA-MARACAY       | Maracay                                   | «ARA»              |
| VE-BOL-CAICARA       | Caicara del Orinoco                       | «»                 |
| VE-BOL-CIUDADBOLIVAR | Ciudad Bolívar                            | «»                 |
| VE-BOL-CIUDADPIAR    | Angostura (Ciudad Piar y La Paragua)      | «»                 |
| VE-BOL-ELCALLAO      | El Callao                                 | «»                 |
| VE-BOL-ELPALMAR      | El Palmar                                 | «»                 |
| VE-BOL-GUASIPATI     | Guasipati                                 | «»                 |
| VE-BOL-GUAYANA       | Puerto Ordaz y San Félix (Ciudad Guayana) | «»                 |
| VE-BOL-MARIPA        | Maripa                                    | «»                 |
| VE-BOL-SANTAELENA    | Santa Elena de Uairén                     | «»                 |
| VE-BOL-TUMEREMO      | Tumeremo                                  | «»                 |
| VE-BOL-UPATA         | Upata                                     | «»                 |
| VE-CAR-VALENCIA      | Valencia                                  | «CAR»              |
| VE-MER-ELVIGIA       | El Vigía                                  | «MER»              |
| VE-MER-TUCANI        | Tucaní                                    | «MER»              |

## 0. En una línea

Una base por cada estado con movimiento (Bolívar, Mérida, Carabobo y Aragua), y la central con lo que es de todo el país y
los estados que todavía no tienen la suya. La sesión ya sabe su estado, así que una caída
de la central no tumba los viajes en curso. Es el mismo plan de la respuesta a la V3 (mismos topes por base, mismas puertas),
con las celdas por estado. El «Rechazado» de la V3 era para usar las celdas como remedio de la emergencia del 15 dic, que se
arregló leyendo menos; partir por estado es por estabilidad. La fase cero (menos llamadas por vuelta del Driver) corre en
paralelo: sin ella, cualquier base, sola o partida, rechaza con unos 40 conductores con la app abierta.

## 1. Qué cambia respecto del ADR del 15 dic, y qué se queda

| Del ADR del 15 dic                                        | Ahora                                                                                                             | Por qué                                                                    |
| --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| Celda por capacidad, nombre opaco `c01`                   | **Celda = estado**, nombre del estado (`vemer`, `vecar`, los que ya usa el código); un estado lleno suma `vecar2` | Criterio de Richard: aislar por estado. El nombre con número deja partir   |
| La geografía solo propone la celda de alta                | La geografía **decide** la celda: el estado de la zona validada por el servidor                                   | Es el criterio; sigue sin decidirlo el teléfono                            |
| Una zona entera en una celda                              | Un estado entero en su base; si se llena, cuentas nuevas a `vecar2` (§3.3)                                        | Carabobo es una sola zona (corrección 2 de plan-escala)                    |
| Directorio central, mudanza verificada, vuelta atrás      | **Se quedan tal cual**                                                                                            | Ya están hechos y probados con datos inventados (rama congelada)           |
| Equipo, permisos y auditoría en la central                | Se queda                                                                                                          |                                                                            |
| Directorio leído en cada petición con memoria de 1 min    | **Leído solo al entrar**; la mudanza borra las sesiones de la base vieja                                          | Corrección 3 de plan-escala: menos llamadas                                |
| Celda de una cuenta nueva por la cabecera `x-divoox-zona` | **La decide el servidor** con las coordenadas y el territorio                                                     | Corrección 4: hoy el teléfono podría elegir la base (`celdas.ts:94`)       |
| Patrón del token `[a-z]{2,5}`                             | `[a-z0-9]{2,8}`, sin guion                                                                                        | Corrección 1: `vecar2` debe pasar                                          |
| «Cola» entre bases                                        | **Bandeja de salida en la base de origen + reloj**, con el viaje como llave                                       | YaDominios no tiene Colas (§4.2); el reloj de Cloudflare ya corre cada min |

Las seis correcciones de plan-escala (nota del 16 dic) quedan adoptadas: §1 y §3.

## 2. Qué vive en cada base

### 2.1 Mapa

| Dato                                                                                | Dónde vive                                           | Quién lo mueve                         |
| ----------------------------------------------------------------------------------- | ---------------------------------------------------- | -------------------------------------- |
| Cuenta, sesión, billetera, libro de dinero, documentos y KYC, tickets de la persona | La base del **estado de la persona**                 | Solo una mudanza                       |
| Pedido o viaje                                                                      | La base del **estado donde empieza**                 | Nadie: cruzar a otro estado no lo muda |
| Restaurante, menú, pedidos del restaurante, su billetera                            | La base del estado del restaurante                   | Solo una mudanza                       |
| Directorio: cuenta → estado (con correo y celular para entrar)                      | **Central**                                          | El servidor, al crear o mudar          |
| Equipo interno, permisos, auditoría del equipo, sesiones del equipo                 | Central                                              | —                                      |
| Zonas, áreas, tarifas, servicios, banners, tasa del bolívar, configuración          | Central, **con copia de lectura en cada estado**     | El equipo, en un solo lugar            |
| Camila: conocimiento, presupuesto, conversaciones                                   | Central                                              | —                                      |
| Pagos con tarjeta (Stripe): eventos que llegan                                      | Entran por la central y se reparten al estado (§2.4) | El servidor                            |
| Posición en vivo y ofertas en curso                                                 | El objeto de la zona en el canal en vivo (memoria)   | El teléfono y el despacho              |
| Respaldo                                                                            | Almacén, **uno por base**                            | El reloj                               |

### 2.2 Las bases para Venezuela hoy

Zonas de Venezuela que existen en el código (`VE-*`): Mérida (El Vigía, Tucaní), Carabobo (Valencia), Bolívar
(Ciudad Guayana, Upata), Zulia (Maracaibo, Caja Seca), Aragua (Maracay) y Lara (Barquisimeto) [OBS en el repositorio].

Movimiento de los últimos siete días en producción (solo lectura, plan-escala, 16 dic) [MEDIDO]:

| Estado            | Zonas | Cuentas               | Viajes y pedidos |
| ----------------- | ----- | --------------------- | ---------------- |
| Bolívar           | 11    | 1.366                 | 233              |
| Mérida            | 3     | 581                   | 101              |
| Carabobo          | 2     | 597                   | 22               |
| Aragua            | 1     | 24                    | 0                |
| Los otros catorce | —     | entre 2 y 60 cada uno | casi nada        |

| Base             | Estado                                                   | Nombre en la sesión |
| ---------------- | -------------------------------------------------------- | ------------------- |
| `DB_VE_BOLIVAR`  | Bolívar                                                  | `vebol`             |
| `DB_VE_MERIDA`   | Mérida                                                   | `vemer`             |
| `DB_VE_CARABOBO` | Carabobo                                                 | `vecar`             |
| `DB_VE_ARAGUA`   | Aragua                                                   | `veara`             |
| `DB` (la actual) | **Central**, y los estados que todavía no tienen la suya | sin prefijo         |

**Cinco bases: cuatro de estados y la central** (Richard: «es mejor ir sobrados y no faltados»). Los cuatro nombres ya están
en el código. Los otros catorce estados se quedan en la central hasta que abran con volumen; ese día reciben su base
(`DB_VE_ZULIA`, `DB_VE_LARA`…) con la misma mudanza. Estados Unidos y Perú siguen en la central.

**Comprobado el 16 dic con la llave de cada sitio, solo lectura:** las cuatro bases todavía no existen ni en
`tumbite-pruebas` ni en `tumbite` (el registro de cada sitio nombra solo su base principal). Los dos sitios están en el plan
Cosmos. La API del sitio no tiene herramienta para crear bases: las crea una persona en el panel.

Qué estado tiene su base lo dice la zona (`celdaDeZona`: zona → estado → base) y qué estados atienden lo dice la variable
`CELDAS_ENCENDIDAS`. Conectar una base nueva (`DB_VE_XXX`) exige código y publicación, y lo hace una persona (la V3 tenía
razón, §7.3). Para pausar un estado en segundos, sin publicar, está el interruptor de Configuración (§2.4).

### 2.3 Qué pasa si la central se cae

La central no recibe el sondeo de nadie: solo entradas, altas, el equipo y los pagos. Pesa poco.

| Sigue funcionando                                                                              | Se detiene hasta que vuelva                                           |
| ---------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| Todo el que ya tenía sesión: pedir, ofertas, viajes, entregas, billetera                       | Entrar de nuevo, registrarse, recuperar la clave                      |
| Tarifas y zonas (cada estado tiene su copia)                                                   | Panel del equipo y de los Gerentes (sus sesiones viven en la central) |
| Pagos en efectivo y con saldo                                                                  | Camila                                                                |
| Pagos con tarjeta: Stripe repite el aviso hasta que la central conteste [DOC: hasta tres días] | Cambios de configuración                                              |

Mitigación: la sesión ya lleva el estado en su prefijo y vive en la base del estado; no hace falta la central para cada
petición. La sesión de los Gerentes de Zona podría vivir en la base de su estado para que una caída de la central no los
deje ciegos en su zona [INF, se decide al construir].

### 2.4 Qué pasa si se cae un estado

Se cae ese estado. Los demás siguen: ninguna consulta de otro estado toca esa base.

- El panel muestra el estado en rojo («Carabobo sin servicio») y la página de estado lo dice.
- **Interruptor por estado** (Configuración → Estados): pausa altas y pedidos en ese estado con el aviso amable de
  siempre, sin publicar. Sirve también para una mudanza o una restauración.
- Los pagos con tarjeta de ese estado esperan en la bandeja de la central y se aplican al volver (con su llave).
- Las listas del equipo (`TODAS`) muestran los demás estados y marcan el que falta, nunca fallan enteras.

### 2.5 Por qué la cuenta y la billetera viven en su estado, y no en la central

Gerencia pidió que cuentas y billeteras se queden en la central. Se dejan en el estado por tres razones, y se le avisó:

1. **El dinero no se puede partir entre dos bases.** El cobro de la comisión cierra el viaje y mueve la billetera del
   conductor en un solo lote. Un lote de D1 es una transacción dentro de UNA base [DOC]. Con el viaje en Bolívar y la
   billetera en la central, un corte entre los dos pasos deja el viaje cerrado y la comisión sin cobrar (o al revés).
2. **La central volvería a ser el cuello de botella.** Cada vuelta del Driver lee su sesión y su saldo: todo ese tráfico
   caería otra vez en una sola base, que es lo que saturó el 15 dic.
3. **Una caída de la central tumbaría a todos los estados**, que es justo lo que Richard quiere evitar.

En la central queda lo que de verdad es de todo el país: el directorio (qué cuenta vive en qué estado), el equipo y sus
permisos, Camila, la configuración y las zonas (copiadas a cada estado), y la entrada de los pagos con tarjeta de Stripe.

## 3. Lo que cruza estados

### 3.1 Un viaje o un pedido de un estado a otro

**Regla: el viaje vive en la base del estado donde empieza.** Ahí están los conductores que pueden tomarlo, y el despacho
nunca busca en dos bases.

| Caso                                             | Qué pasa                                                                                                                                                                                                                                                                        |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pasajero de Carabobo pide de Valencia a Maracay  | Vive en `vecar`. Lo toma un conductor de Carabobo. Termina en Aragua: no cambia de base. Su comisión se cobra en `vecar`, la base de su billetera. Nada cruza.                                                                                                                  |
| Pasajero de Carabobo, de visita, pide en Maracay | Vive en `veara`, donde está el conductor. El pasajero entra con una **ficha corta** (nombre, celular enmascarado, calificación). Su historial recibe una fila por la bandeja de salida (§4.2).                                                                                  |
| Conductor de Carabobo que termina en Aragua      | Su cuenta sigue en `vecar`. **Fase 1:** solo recibe ofertas de su estado; para volver con un pasajero de Aragua, no puede. **Fase 2:** modo «de regreso» con ficha corta en `veara` y el dinero por la bandeja.                                                                 |
| Pedido de comida a un restaurante de otro estado | No ocurre: la comida se pide en la zona de entrega y el restaurante es de esa zona.                                                                                                                                                                                             |
| Envío de paquete entre estados (Flex)            | Vive en el estado de origen. El conductor es del estado de origen.                                                                                                                                                                                                              |
| Pago con tarjeta                                 | Hoy solo Estados Unidos cobra con tarjeta (Stripe) y sigue en la central: sin cambio. Antes de encender un estado con tarjeta, el aviso de Stripe (que llega sin sesión a la central) tiene que reenviarse a la base del pedido. Punto abierto, escrito aquí para no olvidarlo. |

**Lo que hay que construir para el caso del visitante:** hoy, 232 consultas tocan viajes y al menos 55 cruzan el viaje con
la cuenta o con el dinero [MEDIDO por plan-escala, V3 §7.2]. Las que buscan al pasajero por su id en `usuarios` tienen que
aceptar la ficha corta cuando la cuenta no está en esa base. Hasta tenerlo: **un visitante no puede pedir fuera de su
estado** (sale el aviso «tu cuenta es de Carabobo; para pedir aquí, cambia tu ciudad»). Es una limitación real y se dice.

### 3.2 Quien se muda de estado

- **Conductor:** el cambio de ciudad que ya existe (`CambiarCiudadConductor`) pide confirmación. Si el estado nuevo es otro,
  se agenda la mudanza de su cuenta: sin viaje abierto, con verificación saldo por saldo, y su sesión se cierra («vuelve a
  entrar»). Tarda segundos por cuenta [INF: la meta de 10 s de corte no está medida].
- **Cliente:** su cuenta se queda donde nació aunque pida en otro estado (§3.1). Se muda solo si su ciudad guardada cambia
  de estado por más de 30 días, en la noche [INF, valor de arranque].
- **Restaurante:** se muda con todo su menú y sus pedidos, de noche, con el interruptor del restaurante en pausa.
- La mudanza ya existe en la rama congelada (`scripts/celdas/mudar-estado.mjs`): respaldo de las dos bases, copia sin
  disparadores, verificación fila por fila y saldo por saldo, salida del origen y vuelta atrás. Hoy mueve estados enteros;
  hay que agregarle el modo «una cuenta» (contrato de la V3 §9.6: solo sin viaje abierto, el origen deja de aceptar
  escrituras de esa cuenta antes de cambiar el directorio, y vuelta atrás probada).

### 3.3 Carabobo, si no cabe en una base

Carabobo es una sola zona (`VE-CAR-VALENCIA`): no se puede partir moviendo zonas.

1. **Mientras quepa, una base.** El tope de una base con el canal en vivo es de 1.100 conductores en línea, 1.650 viajes
   por hora, 78 mil usuarios o 7 GB, lo que llegue primero [MEDIDO por plan-escala, cargas de 15 a 30 min]. Con el sondeo de
   hoy, el tope es 25 conductores con la app abierta (12 con la mitad libre); con la fase cero, 120 [MEDIDO].
2. **Al 70 %, aviso a una persona.** Al 100 %, las cuentas **nuevas** de Carabobo nacen en `vecar2`; las viejas se quedan en
   `vecar`. Cerrar altas no baja la carga de los que ya están: hay que mudar cuentas sin viaje abierto de `vecar` a `vecar2`.
3. **El emparejamiento ya no mira la base:** el objeto de la zona (canal en vivo) junta al pasajero de `vecar` con el conductor
   de `vecar2` en memoria. El viaje vive en la base del pasajero; el conductor entra con su ficha corta; su comisión va a su
   billetera en `vecar2` por la bandeja de salida.
4. **El punto 3 no se puede dar hoy** por las mismas 55 consultas de §3.1. Es la misma obra que el visitante: hecha una vez,
   sirve para las dos cosas. Hasta entonces, **Carabobo no pasa de una base**: con el canal en vivo, 1.100 conductores
   en línea, unos 3.700 registrados si se conecta el 30 % [INF].

## 4. Dinero entre bases

### 4.1 La regla

Cada movimiento de dinero ocurre **entero en la base del dueño de la billetera**. Un lote de D1 es una transacción dentro de
una base; no abarca dos [DOC]. Nunca se descuenta en una base y se acredita en otra en el mismo paso.

### 4.2 La bandeja de salida (en vez de una cola)

YaDominios Cloud no tiene Colas ni cron [DOC, contrato de YaDominios]. En su lugar:

1. En la base del viaje, en el mismo lote que cierra el viaje, se escribe una fila en `bandeja_salida` (destino, tipo,
   llave = id del viaje + tipo + intento, monto en centavos).
2. El reloj de producción (`tumbite-reloj-produccion`, Cloudflare, ya llama a `/datos/reloj` cada minuto) recorre las
   bandejas y aplica cada fila en la base de destino con `INSERT OR IGNORE` por la llave: repetir no cobra dos veces.
3. Marca la fila como hecha en el origen. Si la base de destino está caída, la fila espera; la salud muestra cuántas hay y
   desde cuándo.
4. **La llave lleva el número de intento** en las tres patas (apartar, devolver, cobrar). Es la misma lección del hueco de
   comisión que encontró plan-escala (nota interna, falla 1): una referencia fija por viaje pierde la segunda vuelta.

En la fase 1 casi nada pasa por la bandeja: el conductor y el viaje están en la misma base. La bandeja se construye con la
fase 2 (visitantes y `vecar2`).

## 5. Publicar sin tumbar al país

### 5.1 Lo que aísla y lo que no

- **Aísla:** una base caída, llena o corrupta; una migración que falla en una base; una restauración; una mudanza.
- **No aísla:** un error de código. Hay un solo servidor para todos los estados: un error en una ruta común se ve en todos
  a la vez. Separar las bases no protege de eso (se le dijo a Richard).

### 5.2 Cómo se escalona

1. **Las migraciones de tablas, estado por estado.** Cada base se pone al día por separado: primero `vemer`, 15 minutos sin
   errores en su salud, después las demás, una por una, y `vecar` al final. Esto sí se puede escalonar hoy.
2. **Lo arriesgado, con interruptor por estado.** Una función nueva o un cambio de dinero se enciende primero en Mérida, desde
   Configuración, sin publicar; 15 minutos (o 24 horas si toca dinero) y después el resto.
3. **El código, en dos servidores (fase 3, opcional).** Un segundo sitio de YaDominios con el mismo código, conectado solo a
   la base de Mérida y a la central, recibe la versión nueva primero. Requiere que la entrada sepa mandar a Mérida a ese
   sitio. Si YaDominios lo permite y a qué costo: [NV], se pregunta antes de diseñarlo.
4. **La vuelta atrás** de un estado: el interruptor lo pausa al instante; la base se restaura desde su respaldo o, si
   YaDominios lo da, desde un minuto de los últimos 30 días [DOC de D1; NV si YaDominios lo expone].

## 6. Plataforma, límites y costo

### 6.1 Límites que mandan [DOC]

- 10 GB por base; 1.000 consultas por invocación; 100 parámetros por sentencia; 30 s por consulta [DOC, contrato de YaDominios].
- Una base atiende una consulta a la vez: lo que la llena son las LLAMADAS, no las filas. 40 teléfonos a 399 llamadas por
  segundo rechazan el 14,8 %; los mismos con 180 llamadas, cero [MEDIDO por plan-escala].
- **D1 no tiene región en Suramérica** [DOC]: las bases de Venezuela viven en Estados Unidos. La espera extra por consulta,
  Caracas–Virginia, es de unos 60 a 90 ms [INF]; por eso importa juntar lecturas en lotes (fase cero), no la distancia.

### 6.2 YaDominios Cloud

- Un sitio puede tener varias bases, creadas en el panel; **cuántas depende del plan y el panel lo dice** [DOC]. Los dos
  sitios están en Cosmos, el plan más alto (50 GB de espacio cada uno) [OBS con la API, 16 dic]; el número exacto de bases lo
  muestra el panel al crearlas [NV].
- Las bases nuevas solo se crean en el panel (la API del sitio no crea bases) y después hay que republicar [DOC].
- Plan anual: Nébula 23, Órbita 69, Galaxia 179, Cosmos 468 dólares al año; espacio extra a 0,015 dólares por GB al mes
  [DOC, página de YaDominios del 16 dic].

### 6.3 Costo al mes

Partir no multiplica el gasto: el mismo tráfico se reparte en más bases. Lo que suma:

- Las listas del equipo leen cada base (`TODAS`): una lista de Verificaciones con 5 bases son 5 consultas en vez de una.
  Con 10 personas del equipo mirando cada 30 segundos, unas 1,7 consultas por segundo en total [INF]. Poco.
- El reloj recorre cada base: 5 vueltas por minuto en vez de una. Las tareas pesadas de cada hora (las de 100 a 166 mil filas)
  se reparten, no se suman.
- Espacio: 7,5 KB por viaje [MEDIDO]. Diez mil viajes al día son unos 2,2 GB al mes entre todas las bases.
- El plan Cosmos ya está pagado; si YaDominios cobra el uso de las bases aparte: [NV]. De referencia, Cloudflare incluye
  100.000 bases por cuenta en su plan de 5 dólares al mes y cobra 0,001 dólares por millón de lecturas pasado el cupo [DOC, §9].

## 7. El orden

Orden de Gerencia (16 dic): de más a menos movimiento, **Bolívar primero**. Cada estado, en horas de poco tráfico, con el sí
de Gerencia antes de encenderlo y la vuelta atrás escrita. La fase cero de plan-escala corre en paralelo y aplica igual dentro
de cada estado.

| Paso | Qué                                                                                                                                                                                        | Para pasar al siguiente                                              |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------- |
| 1    | **Código en la rama** (hecho el 16 dic): celda decidida por el servidor, prefijo con números, interruptor por estado, mudanza verificada, reloj, respaldo y salud por estado. Todo apagado | Verificación completa en la nube en verde y Trenes                   |
| 2    | **Pruebas:** Richard crea las cuatro bases en `tumbite-pruebas`; ensayo de la mudanza, encendido de los cuatro y recorrido completo                                                        | Recorrido verde y vuelta atrás medida                                |
| 3    | **Producción, Bolívar** (233 viajes y pedidos por semana), de madrugada                                                                                                                    | 30 minutos sin errores en su base ni en la central; sí de Gerencia   |
| 4    | Mérida                                                                                                                                                                                     | Igual                                                                |
| 5    | Carabobo                                                                                                                                                                                   | Igual                                                                |
| 6    | Aragua                                                                                                                                                                                     | Igual                                                                |
| 7    | Más adelante: ficha corta del visitante, bandeja de salida y `vecar2`                                                                                                                      | Cuando un estado llegue al 70 % de su tope o los visitantes lo pidan |

**Cuánto tarda cada estado:** la mudanza copia y verifica fila por fila; con 1.366 cuentas, unos minutos [INF]. El corte para
las personas de ese estado es el último tramo: «vuelve a entrar», una sola vez.

**El disparador para encender el primer estado** (Bolívar): las cuatro bases creadas en producción, el ensayo verde en
pruebas y el sí de Gerencia. No depende de que una base se llene: es por estabilidad, no por capacidad.

**Vuelta atrás de cada estado:**

1. **Al instante:** el interruptor de Configuración lo pone en pausa (aviso amable, reloj quieto), sin publicar.
2. **Completa:** `mudar-estado.mjs <sitio> <estado> vuelta` copia todo de regreso a la central, lo verifica saldo por saldo,
   borra su directorio y lo apaga. Nunca se quita un estado de la variable sin copiar de vuelta.
3. Antes de cada paso, respaldo de las dos bases.

## 8. Lo que solo Richard da

Crear las cuatro bases en el panel de YaDominios Cloud, primero en `tumbite-pruebas` y después en `tumbite`, con estos nombres
exactos: `DB_VE_BOLIVAR`, `DB_VE_MERIDA`, `DB_VE_CARABOBO`, `DB_VE_ARAGUA`. La orden de construir ya la dio («Lo que quiero es
dividir las celdas. Entonces, trabajemos en eso», 16 dic, en la sesión de plan-escala).

## 9. Lo que dicen los grandes

Ver `2026-12-16-celdas-por-region-grandes.md` (investigación con REA, como visitante y con documentación pública).
