# Divoox estable 1.0: qué funciona, qué se congela y qué falta

Plan versión 1.1. Fecha: 15 de diciembre de 2026. Orden de Richard, por Gerencia. La versión 1.1 suma
lo que Gerencia aceptó de una contrapropuesta externa de estabilidad (tabla al final).

> «Dejar de tocar ya y buscar una versión estable… ver qué funciona hoy a la perfección… meterle
> candado, no tocar más. Y para tocarlo se tiene que decir que va a tener consecuencias.»

## En una frase

Lo que hoy funciona bien queda con candado: nadie lo puede cambiar sin un papel escrito que diga qué
se cambia, por qué, qué puede romperse y cómo se deshace, y sin que otro lo revise o lo apruebe. Lo que todavía falla se arregla en orden, de
lo que más duele a lo que menos, y cada parte que quede bien se congela también. Cuando todo lo
importante pase tres días seguidos sin fallar en la calle, con gente usándolo de verdad, esa es la
versión «Divoox estable 1.0».

## Cómo se midió

- Datos reales de producción de los últimos siete días, solo mirando (nadie escribió nada en la base).
- Verde: funciona hoy y no tuvo fallos propios en la semana.
- Amarillo: funciona, pero tiene un fallo conocido, es nuevo o casi no se usó en la semana.
- Rojo: falla en la calle y le cuesta viajes o conductores a Divoox.
- **Semáforo doble (nuevo en 1.1).** Cada módulo lleva dos luces. La funcional dice si su lógica está
  bien. La operacional dice si de verdad responde en la calle, con lo que tiene debajo. Un módulo puede
  estar bien hecho y aun así caerse porque la base de datos se ahoga.

## El inventario, módulo por módulo

### Verde: quedan congelados desde hoy

Los cuatro tienen la luz funcional en verde. La operacional queda pendiente en la billetera, Camila y
el armazón del panel, porque los tres dependen de la base que hoy se satura; se pone en verde cuando la
base pase sus tres días. La web tiene las dos en verde.

1. **Billetera y comisiones.** El canario de salud no marca fallos de saldo, comisiones ni cobros en la
   semana. Los errores de dinero del 15 de diciembre fueron de la base saturada, no de la billetera.
2. **Camila y soporte.** Ochenta y siete conversaciones atendidas el 15 de diciembre y cuarenta y tres el 14. Sus únicos fallos fueron por la base saturada.
3. **Panel del superadmin, su armazón** (menú por uso, campana, piezas comunes). Ningún error propio en
   la semana.
4. **La web pública.** La portada respondió también durante la saturación del 15 de diciembre. Docs queda
   libre (sus guías, sus capturas y la copia que usa Camila), porque cada función nueva lleva su guía.

**Sumado el 16 de diciembre:** la copia y restauración de la base. El ensayo de recuperación salió en
verde y hay copia del día.

### Amarillo: funcionan, pero todavía no se congelan

5. **Verificación de conductores (KYC).** El robot aprobó doscientos cuatro conductores en la semana y
   pidió treinta y cinco fotos de nuevo. Se encontró por qué la comparación de caras decía «dudoso» con
   la cédula venezolana; el arreglo ya está hecho y espera su turno para subir.
6. **Registro y acceso.** Mil seiscientas cincuenta y dos cuentas nuevas en la semana. Pero hubo mil
   quinientos cuarenta y un intentos de registro con algún dato mal puesto y mil trescientos sesenta y
   siete intentos de entrar con un correo que no tiene cuenta. Hay que ver qué pantalla confunde a la
   gente.
7. **El viaje de punta a punta.** Trescientos cincuenta y un viajes pedidos y solo sesenta y ocho
   terminados. Ciento setenta y nueve los canceló el cliente antes de que algún conductor aceptara:
   esperó y nadie llegó. Eso viene sobre todo del despacho y de las desconexiones (rojos de abajo).
8. **Avisos y notificaciones.** Los avisos por WhatsApp llegan a su tope del día.
9. **Panel de los Gerentes de Zona.** Es nuevo: tiene menos de tres días en la calle.
10. **Comida** y **recargas por pago móvil.** Cero pedidos y cero recargas en la semana. Sin uso no se
    puede decir que están bien; se prueban de punta a punta en el sitio de pruebas.

### Rojo: se arreglan primero

11. **La base de datos se satura.** El 15 de diciembre hubo novecientos ochenta y cinco errores y todos
    fueron la base saturada, sobre todo entre las cinco y media y las seis menos cuarto de la tarde de
    Venezuela. Cuando la base se ahoga, se caen a la vez la app de los conductores, la billetera y Camila.
12. **Los conductores se desconectan solos.** Con la versión actual de Driver, dieciséis de cada cien
    conductores se caen en menos de un día sin haberse desconectado ellos. Ya se sabe por qué: Android
    mata la app y la ubicación no vuelve a arrancar sola.
13. **El despacho y las ofertas.** De quinientas treinta y ocho ofertas en la semana, ciento ochenta y
    tres vencieron sin respuesta: una de cada tres. Veintinueve viajes terminaron sin conductor. En
    Guayana hay treinta y ocho carros aprobados y solo tres conectados, frente a noventa y una motos.

## La lista de estabilización, en orden

Cada punto se cierra con su prueba en rojo, su candado y tres días seguidos sin fallar en la calle.
Cuando cierra, sus archivos entran a la lista de módulos congelados.

1. **La base saturada.** Ya hay arreglo listo para las consultas de los avisos al equipo, que eran las
   más pesadas. Meta: cero errores de «base saturada» en tres días.
2. **Las desconexiones de Driver.** Arreglo en tres partes ya investigado: que la tarea de ubicación
   exista cuando Android revive la app, que la pantalla de inicio no se cuelgue, y la ubicación «todo
   el tiempo», que necesita la declaración ante Google. Meta: menos de cinco de cada cien conductores
   caídos por día.
3. **El despacho y las ofertas**, con Guayana primero. Meta: menos de una de cada cinco ofertas vencida
   y ningún viaje sin conductor cuando hay uno conectado a menos de cinco kilómetros.
4. **El viaje de punta a punta.** Sube solo cuando bajen los tres de arriba. Meta: menos de un tercio de
   los viajes cancelados por esperar.
5. **Verificación de conductores.** Subir el arreglo de la comparación de caras y medir tres días.
6. **Registro y acceso.** Estudiar las pantallas donde más se equivoca la gente y corregirlas.
7. **Avisos.** Resolver el tope diario de los avisos por WhatsApp.
8. **Panel de los Gerentes de Zona.** Tres días sin fallos y se congela.
9. **Comida y recargas.** Prueba completa en el sitio de pruebas; se congelan cuando tengan uso real
   sin fallos.

**Botón de pánico: cerrado, no es parte de este plan.** Richard lo sacó del alcance. Regla de Gerencia:
donde una zona no tiene responsable, el aviso de pánico va al soporte central de Divoox, así el botón
nunca se queda sin destino. No queda como pendiente de Richard.

## La regla de la versión estable

- **Crítico** es lo que usa hoy el piloto de Venezuela: la base, la conexión de los conductores, el
  despacho, el viaje, el registro, la verificación, la billetera, los avisos y Camila.
- **«Divoox estable 1.0»** se declara el día en que todo lo crítico lleva setenta y dos horas seguidas
  en verde en producción, en las dos luces, medido con los mismos datos de este inventario.
- **Las setenta y dos horas se cuentan desde el último cambio crítico**, no desde que empezó el plan. Si
  en medio se sube un arreglo a algo crítico, el reloj vuelve a cero.
- **Con tráfico de verdad.** Tres días sin fallos no valen si nadie usó la función. En esas setenta y dos
  horas tiene que haber, como mínimo: cien viajes pedidos, veinte viajes terminados, ciento cincuenta
  ofertas a conductores, quinientas cuentas nuevas, sesenta conductores aprobados por la verificación
  y ciento treinta conversaciones de Camila. Son cerca de siete de cada diez de lo que hubo esta semana
  en el mismo tiempo. Comida y recargas por pago móvil no tienen uso: no entran en la 1.0 y siguen
  marcadas como sin certificar hasta que lo tengan.
- **Ensayo de recuperación antes de la 1.0.** Se hace en una vista previa propia, con su base aparte
  que se crea y se borra sola, nunca en el sitio de pruebas compartido (borraría lo de todos) ni en
  producción. Ahí se restaura la copia de la base de pruebas siguiendo la guía de restauración, se
  cuadran el dinero y los viajes contra el original y se mide cuánto tarda todo. Se hace cuando la
  versión estable haya entrado a la rama principal. Sin ese ensayo hecho y medido no se declara la 1.0.
  - **Hecho el 16 de diciembre de 2026, en verde** (guion `scripts/estable/ensayo-recuperacion.mjs`,
    candado C-ENSAYO-RECUPERACION). La plataforma no deja bajar los archivos de la copia del sitio de
    pruebas (solo listarlos) y su base no se toca, así que la copia salió de la misma vista previa,
    sembrada por los guiones de siempre: 495 tablas, 3.952 filas, 38 saldos del libro de dinero, 24
    viajes y 39 pedidos. Se respaldó con el código de producción, se borraron a propósito el libro de
    dinero y los viajes (42 números distintos), y se restauró con el código de emergencia. Después:
    cero diferencias tabla por tabla, el dinero cuadrado por cuenta, bolsillo y moneda, los viajes y
    pedidos por estado iguales, todos los candados de la base de vuelta, cero llaves rotas y la salud
    en verde. Tiempos: el respaldo, 131 segundos; la restauración, 76 segundos; del daño a la
    conciliación completa, 105 segundos.
  - **Hallazgo:** el respaldo tarda unos dos minutos aunque haya pocas filas, porque escribe un
    archivo por cada una de las casi quinientas tablas. Crece con el número de tablas, no con los
    datos. No frena la 1.0, pero se vigila: si el respaldo diario de producción empieza a fallar por
    tiempo, la pieza «respaldo» de la salud lo dice (C-RESPALDO-REAL).
- **Manifiesto de la versión.** Ese día se marca la versión con la etiqueta `divoox-estable-1.0`, y la
  etiqueta guarda el sistema entero, no solo el código: el commit, la versión del servidor publicada, la
  versión de Driver, del cliente y de Merchant en cada tienda, los servicios externos de Cloudflare, el
  esquema de la base y sus migraciones, y los interruptores encendidos. Nunca guarda una clave. Así, si
  algo sale mal después, se sabe exactamente qué había en la calle para volver a armarlo.
- **Revisión a los siete días.** Una semana después de declarar la 1.0 se repite este inventario. Si algo
  crítico se cayó, se dice y vuelve a la lista de estabilización.
- Desde entonces nada nuevo entra sin pasar por el candado: papel escrito, con sus consecuencias.

## Tablero de la 1.0

Puesto al día el 16 de diciembre de 2026. **El reloj de las setenta y dos horas está en cero**: ese día
todavía entraron arreglos críticos y la base volvió a saturarse. Lo mueve el dueño de cada módulo, con la
prueba en la mano. Carta: [Dueños de módulo](DUENOS-DE-MODULO.md).

| Módulo crítico   | Color    | Qué falta para darlo por verde                                                        |
| ---------------- | -------- | ------------------------------------------------------------------------------------- |
| `base`           | ROJO     | Tres días con cero errores de base saturada, incluido el reloj.                       |
| `app-driver`     | ROJO     | Medir la versión nueva tres días: menos de cinco de cada cien conductores caídos.     |
| `despacho`       | ROJO     | Menos de una de cada cinco ofertas vencida y ningún viaje sin conductor cerca.        |
| `viajes`         | AMARILLO | Menos de un tercio de viajes cancelados por esperar. Depende de los tres de arriba.   |
| `verificaciones` | AMARILLO | Subir el arreglo de la comparación de caras y medir tres días.                        |
| `registro`       | AMARILLO | Corregir las pantallas donde más se equivoca la gente.                                |
| `avisos`         | AMARILLO | Resolver el tope diario de WhatsApp y la pieza «atrasada» de la salud.                |
| `billetera`      | VERDE    | La parte de operación espera a la base. Hay seis revisiones de saldo sin contestar.   |
| `camila`         | VERDE    | La parte de operación espera a la base. Una prueba suya sale roja al azar en la nube. |

Además, para declarar la 1.0:

- **Tráfico mínimo** en las mismas setenta y dos horas (está en «La regla de la versión estable»). Falta
  medirlo.
- **Ensayo de recuperación:** hecho el 16 de diciembre, en verde.
- **Etiqueta** `divoox-estable-1.0` con su manifiesto: falta.
- **Candado en bloqueo:** a más tardar el 18 de diciembre.
- Comida y recargas por pago móvil no entran en la 1.0 hasta que tengan uso real.

## Cómo funciona el candado

- **Empieza avisando, no frenando (modo auditoría).** Durante los primeros días la verificación de la
  nube muestra el aviso, pero deja pasar el cambio. Pasa a frenar cuando los trenes reales demuestren
  que no detiene una emergencia: dos o tres días, a más tardar el dieciocho de diciembre. Lo cambia
  Gerencia. Volver de frenar a solo avisar cuenta como aflojar el candado, y pide aprobación.
- La lista de lo congelado está en `docs/MODULOS-CONGELADOS.json`. Cada módulo dice sus archivos, su
  dueño, su suplente y su nivel de riesgo.
- **Lo que está alrededor también cuenta.** Cada módulo lleva su mapa de dependencias: las librerías
  compartidas que usa, sus tablas de la base, su configuración y sus permisos. Tocar cualquiera de esas
  piezas cuenta como tocar el módulo. Una migración que cambia una tabla del dinero es de riesgo alto.
- **Tres niveles de riesgo.**
  - Bajo: textos marcados y guías de Docs. No piden papel.
  - Medio: la lógica de un módulo. Pide el papel y la revisión de otro puesto, su dueño o su suplente.
  - Alto: dinero, seguridad, migraciones, quitar candados o tocar el propio candado. Pide el papel y la
    aprobación de Richard o de Gerencia.
- **Nada se aprueba a sí mismo.** El papel lleva su autor. La revisión o la aprobación va en un cambio
  aparte, con la línea «Aprobado-por: Gerencia» o «Revisado-por:» y el código del cambio que cubre.
  Quien escribió el papel no puede firmarlo. Si después de firmar se sigue cambiando el módulo, la firma
  ya no cubre lo nuevo. La verificación de la nube revisa todo esto.
- El papel dice: qué se cambia, por qué, el riesgo y las consecuencias, cómo se vuelve atrás, quién lo
  hizo y quién lo ordenó (Richard o Gerencia), con sus palabras.
- **Emergencias: nunca se impide restaurar el servicio.** Si algo está roto y cuesta dinero o usuarios,
  el arreglo pasa de una vez marcado como emergencia, y las emergencias siguientes también pasan. Su
  papel tiene que llegar en veinticuatro horas. Si no llega, se frenan solo los cambios normales de ESE
  módulo hasta que se escriba. El resto de Divoox sigue publicándose.
- Quitar algo de la lista (descongelarlo) es de riesgo alto. Agregar algo nuevo no pide nada.
- **Los dueños son puestos, no personas.** Divoox tiene una sola persona, Richard, y las sesiones de
  inteligencia artificial. Desde el 16 de diciembre todos los módulos, verdes o no, tienen dueño y
  suplente, y su trabajo es decir que no: [Dueños de módulo](DUENOS-DE-MODULO.md). Richard solo aprueba
  lo de riesgo alto.
- Para medir cuánto va a pedir esto: en la última semana hubo doscientos noventa y seis cambios. Ochenta
  y siete tocaron un módulo congelado o algo de lo que depende. Cuarenta y dos habrían sido de riesgo
  alto, cuarenta y cuatro de riesgo medio y uno de riesgo bajo.

## Para el equipo técnico

- Guion: `scripts/verify/modulosCongelados.mjs`, prueba `scripts/verify/modulosCongelados.test.mjs`
  (treinta y seis casos, rojo comprobado quitando cada protección), trabajo `modulos-congelados` en
  `.github/workflows/verify.yml`, que corre también en cambios de solo documentos y entra en
  `verify-listo` (C-MAIN-SOLO-VERDE). El modo (`auditoria` o `bloqueo`) es el del punto de partida.
- Firma aparte: un commit que no toca el módulo con `Revisado-por: <puesto>` (riesgo medio) o
  `Aprobado-por: Gerencia|Richard` (riesgo alto) y `Cambio: <sha>`. Cubre ese sha y sus anteriores.
  El papel lleva `Autor:` y `Ordenó:`; el firmante no puede ser el autor.
- Dependencias: `dependencias.rutas` y `dependencias.tablas` (con prefijo `saldo_*`); las tablas se
  buscan en las líneas cambiadas de `schema.sql` y `apps/servidor/src/esquema*.ts`.
- Emergencia: `[emergencia: motivo]` en el mensaje del commit; después `Tipo: emergencia` y
  `Commit: <sha>` en la autorización. La deuda se revisa sobre los últimos treinta días, por módulo.
- Manifiesto: `node scripts/estable/manifiesto.mjs --etiqueta divoox-estable-1.0 --palancas
--externos <tiendas-y-workers.json> --final --salida docs/versiones/divoox-estable-1.0.json`. Las
  palancas se leen con un solo SELECT; solo se escriben las de sí o no, las demás sin valor y las que
  suenan a clave ni se nombran (C-MANIFIESTO-ESTABLE).
- Candado C-MODULOS-CONGELADOS en `CANDADOS.md`.
- Las cifras salen de `errores_servidor`, `operaciones` (tipo `viaje_pasajero`), `ofertas_operacion`,
  `pedidos`, `kyc`, `kyc_auto_decisiones`, `intentos_acceso`, `embudo_cuenta`, `recargas_pago_movil` y
  `camila_gasto` de producción, del 8 al 15 de diciembre,
  solo con SELECT. El registro de errores guarda solo los últimos mil, así que el conteo de errores
  arranca el 15 de diciembre.

## Versión 1.1: lo que se tomó de la contrapropuesta externa

Decisiones de Gerencia del 15 de diciembre de 2026.

| Punto de la contrapropuesta                                                   | Decisión                                                      | Motivo                                                                                                      |
| ----------------------------------------------------------------------------- | ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| El candado bloquea desde el primer día                                        | Ajustado: empieza en modo auditoría                           | Primero se comprueba con trenes reales que no frena una emergencia; bloquea a más tardar el 18 de diciembre |
| Una emergencia sin papel en 24 horas frena toda la verificación               | Aceptado el cambio: solo frena lo normal de ese módulo        | Nunca se impide restaurar el servicio ni se castiga a los demás módulos                                     |
| Cambios indirectos (librerías, tablas, configuración, permisos)               | Aceptado                                                      | Un cambio a una librería del dinero rompe la billetera aunque no toque sus archivos                         |
| Niveles de riesgo bajo, medio y alto                                          | Aceptado                                                      | Un texto no puede pedir lo mismo que una migración del dinero                                               |
| Nada autocertificado; aprobación en un cambio aparte                          | Aceptado                                                      | Quien escribe el papel no puede aprobarlo; la nube lo comprueba                                             |
| Semáforo funcional y operacional                                              | Aceptado                                                      | La billetera y Camila están bien hechas, pero caen con la base saturada                                     |
| Manifiesto de versión del sistema entero                                      | Aceptado                                                      | Una etiqueta de código no dice qué versión de cada app ni qué interruptores había en la calle               |
| Ensayo de recuperación antes de la 1.0                                        | Aceptado                                                      | Una copia que nunca se restauró no es una copia probada; se mide el tiempo                                  |
| 72 horas desde el último cambio crítico, con tráfico mínimo                   | Aceptado                                                      | Tres días sin uso no prueban nada; el mínimo sale de los datos de esta semana                               |
| Revisión a los siete días                                                     | Aceptado                                                      | Confirma que la 1.0 sigue en pie fuera de la ventana de medición                                            |
| Dueños humanos por módulo y archivo de dueños de código                       | Ajustado: los dueños son puestos de la IA y Gerencia          | Divoox tiene una sola persona; once dueños humanos no existen                                               |
| Revisión humana obligatoria en cada cambio                                    | Rechazado                                                     | Volvería a Richard el cuello de botella; él aprueba solo lo de riesgo alto                                  |
| Botón de pánico como prioridad máxima                                         | Ajustado: cerrado con regla de Gerencia                       | Richard lo sacó del alcance; sin responsable en la zona, va al soporte central de Divoox                    |
| Proteger el propio candado, sus scripts y la configuración de la verificación | Aceptado                                                      | El candado es un módulo más, de riesgo alto, cuyo dueño es Gerencia                                         |
| Rama principal protegida, verificación obligatoria e integración en serie     | Aceptado, ya existía                                          | La rama principal solo recibe lo que pasa la verificación completa, y se sube en trenes, uno a la vez       |
| Degradación controlada cuando la base se satura                               | Aceptado dentro del punto uno de la lista                     | Es el mismo fallo rojo de la base; Camila y los avisos no pueden frenar viajes ni dinero                    |
| Pruebas de carga con ráfagas en un entorno aislado                            | Ajustado: después de arreglar la base, en el sitio de pruebas | Para declarar la 1.0 cuenta el tráfico mínimo real; nunca se prueba carga contra la base de producción      |
