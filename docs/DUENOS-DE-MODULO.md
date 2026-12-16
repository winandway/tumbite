# La carta del dueño de módulo

Orden de Richard, 16 de diciembre de 2026, por Gerencia:

> «Quiero hacer una versión estable y tener dueños que me aterricen, que me frenen, que si algo está
> funcionando, dejarlo quieto… una versión estable de verdad.»

## En una frase

**El trabajo del dueño es decir que NO.**

Divoox tiene veintiocho módulos. Cada uno tiene un dueño y un suplente. Los dos son puestos de agente.
El dueño no construye. El dueño cuida que lo que funciona se quede quieto.

## Lo que el dueño contesta

Antes de cualquier cambio en su módulo, el dueño contesta por escrito tres cosas:

1. **Qué gana.** Qué se arregla o qué se consigue.
2. **Qué puede romper.** A quién afecta si sale mal.
3. **Si puede esperar.** Sí o no: ¿puede esperar a después de la 1.0?

Vale para todos los cambios. También para las ideas de Richard y para las órdenes de Gerencia.

Ante la duda, la respuesta es que sí puede esperar.

## Qué pasa sin freno

Solo dos cosas:

- **Una emergencia.** Algo roto que afecta a usuarios o al dinero ahora mismo. El mensaje del cambio lleva
  `[emergencia: motivo]`. Se sube de una vez. El papel llega dentro de veinticuatro horas. Sin esa marca,
  la verificación lo trata como un cambio cualquiera.
- **Richard, con las palabras exactas:** «autorizo romper el congelamiento de `<módulo>`».
  Se copian en la cita del papel, con «Ordenó: Richard».

Todo lo demás que pueda esperar va a [Después de la 1.0](DESPUES-DE-LA-1.0.md). No se pierde. Se retoma en
orden.

Las palabras de Richard quitan el «puede esperar». No quitan el papel ni la firma de otro.

## Cómo se hace, paso a paso

1. La sesión que quiere cambiar algo busca el módulo en la tabla de abajo.
2. Copia `docs/autorizaciones/PLANTILLA.md` y escribe qué cambia, por qué, el riesgo y cómo se vuelve atrás.
3. Llama al dueño: un agente del puesto, con esta carta y el papel. Si no está, al suplente.
4. El dueño llena «Respuesta del dueño». La sesión que hace el cambio no la llena.
5. Si dice que puede esperar, no se programa. Se anota en la lista de después de la 1.0.
6. Si dice que no puede esperar, se hace el cambio. Después otro lo firma en un cambio aparte.
   Riesgo medio: firma el dueño o el suplente. Riesgo alto: firma Gerencia o Richard.

Pregunta antes de programar, no después. Así no se gastan créditos en algo que va a esperar.

## Lo que el dueño hace además

- Mira la salud, el canario y los errores de su módulo antes de contestar.
- Dice en qué color está su módulo, con la prueba en la mano. Nunca de memoria.
- Cuando su módulo lleva setenta y dos horas en verde, pide que se congele. Se pasa de la lista
  «por estabilizar» a la de congelados en `docs/MODULOS-CONGELADOS.json`. Congelar no pide papel.
- Cuando algo se rompe, lo saca de verde. Descongelar pide firma de Gerencia o de Richard.

## Qué frena la máquina y qué frena la palabra

- **Módulos en verde (seis).** Los frena la verificación de la nube. Hoy solo avisa. Desde el paso a
  bloqueo, no deja pasar.
- **Módulos en amarillo y rojo (veintidós).** La máquina todavía no los frena: se están arreglando. Los
  frena esta carta. Las tres preguntas se contestan igual, antes de programar.
- **Las ideas nuevas** casi siempre son archivos nuevos. La máquina no los ve. Van a la lista de después
  de la 1.0.

## El mapa

El color es de hoy, 16 de diciembre. Las rutas, las tablas, las dependencias y la prueba de cada color
están en `docs/MODULOS-CONGELADOS.json`. La letra C marca lo crítico para la 1.0.

| Módulo                 | Qué es                                 | Color    | Riesgo | Dueño                | Suplente             | 1.0 |
| ---------------------- | -------------------------------------- | -------- | ------ | -------------------- | -------------------- | --- |
| `billetera`            | Saldo prepago, comisiones y retiros    | VERDE    | alto   | tesorero             | revisor-calidad      | C   |
| `camila`               | Camila y soporte                       | VERDE    | medio  | revisor-calidad      | jefe-operaciones     | C   |
| `superadmin-armazon`   | Armazón del superadmin                 | VERDE    | medio  | revisor-calidad      | disenador            |     |
| `web`                  | La web pública                         | VERDE    | medio  | revisor-calidad      | disenador            |     |
| `respaldo`             | Copia y restauración de la base        | VERDE    | alto   | guardia-produccion   | jefe-operaciones     |     |
| `candado`              | El propio candado                      | VERDE    | alto   | Gerencia             | jefe-operaciones     |     |
| `base`                 | Base de datos y escala                 | ROJO     | alto   | guardia-produccion   | revisor-calidad      | C   |
| `reloj`                | Reloj, tareas, salud y tiempo real     | ROJO     | alto   | guardia-produccion   | jefe-operaciones     |     |
| `despacho`             | Despacho y ofertas                     | ROJO     | alto   | jefe-operaciones     | investigador         | C   |
| `app-driver`           | App Driver y su conexión               | ROJO     | alto   | tiendas-lanzamientos | auditor-tiendas      | C   |
| `viajes`               | Moto, Carro y botón de pánico          | AMARILLO | alto   | jefe-operaciones     | guardia-produccion   | C   |
| `verificaciones`       | Verificación y su robot                | AMARILLO | alto   | revisor-calidad      | guardia-produccion   | C   |
| `registro`             | Registro, acceso y cuentas             | AMARILLO | alto   | revisor-calidad      | guardia-produccion   | C   |
| `avisos`               | Avisos, SMS, WhatsApp y correo         | AMARILLO | medio  | guardia-produccion   | tesorero             | C   |
| `comida`               | Comida, comercios y Divoox One         | AMARILLO | medio  | jefe-operaciones     | revisor-calidad      |     |
| `flex`                 | Divoox Flex y envíos                   | AMARILLO | medio  | revisor-calidad      | jefe-operaciones     |     |
| `gerentes`             | Gerentes de Zona y Socio de Flota      | AMARILLO | medio  | jefe-operaciones     | tesorero             |     |
| `app-divoox`           | App Divoox (cliente y pasajero)        | AMARILLO | medio  | tiendas-lanzamientos | auditor-tiendas      |     |
| `app-merchant`         | App Merchant                           | AMARILLO | medio  | auditor-tiendas      | tiendas-lanzamientos |     |
| `superadmin-pantallas` | Las demás pantallas de los paneles     | AMARILLO | medio  | jefe-operaciones     | disenador            |     |
| `docs`                 | Docs y sus capturas                    | AMARILLO | medio  | disenador            | revisor-calidad      |     |
| `estado`               | Página de estado                       | AMARILLO | medio  | guardia-produccion   | disenador            |     |
| `zonas-precios`        | Zonas, precios, direcciones y países   | AMARILLO | alto   | investigador         | tesorero             |     |
| `recargas`             | Recargas, agentes de efectivo y Stripe | AMARILLO | alto   | tesorero             | revisor-calidad      |     |
| `promociones`          | Regalos, bonos, puntos y referidos     | AMARILLO | alto   | tesorero             | jefe-operaciones     |     |
| `publicidad`           | Banners, anuncios y campañas           | AMARILLO | medio  | disenador            | tesorero             |     |
| `publicacion`          | Verificación, trenes y tiendas         | AMARILLO | medio  | guardia-produccion   | jefe-operaciones     |     |
| `comun`                | Piezas que comparten todos             | AMARILLO | alto   | revisor-calidad      | disenador            |     |

El desarrollador no es dueño de nada. Quien construye no puede frenarse solo.

## Paso a bloqueo (18 de diciembre, lo hace Gerencia)

1. Comprobar que no haya emergencias sin papel:
   `node scripts/verify/modulosCongelados.mjs HEAD HEAD`.
2. Avisar antes a las sesiones abiertas. Toda rama que toque algo verde necesita su papel y su firma.
3. Ensayar el día anterior: `node scripts/verify/modulosCongelados.mjs <punta de main de ayer> HEAD` dice
   qué se habría frenado.
4. Cambiar en `docs/MODULOS-CONGELADOS.json` una sola palabra: `"modo": "bloqueo"`.
5. Volver atrás de bloqueo a auditoría es aflojar: pide firma.

**Ensayo del 16 de diciembre.** Los trenes de ese día habrían quedado frenados en nueve cambios. Tocaban la
web, el armazón del superadmin, la billetera, Camila y el candado, sin papel o con la firma vencida. Ninguno
llevaba la marca de emergencia. La marca hay que usarla.
