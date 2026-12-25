# Arquitectura internacional: estado al 24 de diciembre de 2026

Venezuela en sus 25 bases territoriales, el servidor Global y la apertura de Colombia.
Rama: `fase-arquitectura-internacional-24dic` (cortada de main, empujada a GitHub).
País: Venezuela (mudanza), Global y Colombia (ensayos). Nada de esto está en producción.

**Cómo leer este documento.** Cada resultado dice dónde se comprobó:

- **[LOCAL]** prueba en esta computadora, con bases de prueba en memoria y datos sintéticos.
- **[REMOTO]** prueba contra un servicio desplegado (vista previa o Worker de ensayo).
- **[PRODUCCIÓN, SOLO LECTURA]** lectura de la base central real; nunca se escribió.

Una base **creada** no es una base **migrada**. Hoy las 25 bases de estado existen y están vacías
de usuarios reales: ninguna cuenta real se ha mudado.

## 1. Lo recuperado

Estas ramas solo existían en una computadora y ya están dentro de la rama (y en GitHub):

| Rama                                 | Qué trae                                                                              |
| ------------------------------------ | ------------------------------------------------------------------------------------- |
| `codex/expansion-tres-22dic`         | Inventario ampliado, ensayo de Venezuela, Global y Colombia, conciliación de Carabobo |
| `codex/carabobo-bloqueo-copia-22dic` | Protección contra copias incompletas                                                  |
| `codex/tarifa-celdas-ve-23dic`       | Tarifas en las bases de estado                                                        |

Siguen aparte, en GitHub, sin fusionar: `codex/f13-global-21dic` (ensayos de carga F13, 21 commits)
y `codex/salud-global-colombia-22dic`. No se tocaron: son de otra sesión.

## 2. Inventario (Fase 1)

- **[PRODUCCIÓN, SOLO LECTURA]** La central tiene 541 tablas, 512 índices, 157 disparadores y 4
  vistas. Los nombres de las tablas coinciden exactamente con el esquema de la rama (cero
  diferencias). Son cinco más que las 536 del inventario del 22: `archivos_por_borrar`,
  `contactos_seguimiento_zona`, `revision_gerencia`, `verificacion_segunda_mirada`, `version_usuario`.
- **[REMOTO]** Salud pública: producción y el sitio de pruebas responden 200; los Workers de ensayo
  de Global y de Colombia responden 204 en su ruta de salud y 403 en todo lo demás (cerrados).
- **Bloqueado:** el inventario interno de las cuentas de Cloudflare de Global y de Colombia, y los
  identificadores físicos de las 25 bases en YaDominios. La sesión de Cloudflare de esta computadora
  venció y no hay credencial de lectura guardada para esas cuentas. Con eso también quedan sin
  medir las cuotas y los costos reales de esas cuentas.

## 3. Capacidad (Fase 2)

- **F13.1 [REMOTO], 21 dic:** 300 conductores durante cinco minutos sobre una sola base de vista
  previa. Aprobado: 27.316 peticiones, cero errores, p50 154 ms, p95 664 ms, p99 931 ms.
- **F13.2 [REMOTO], 23 dic:** 500 conductores sobre una sola base. **No se completó.** Tres
  intentos: uno falló al dar de alta; los otros dos se pararon solos a los 33 y 44 segundos por
  respuestas 503 (0,36 % y 0,09 % de las peticiones; p95 743 y 821 ms; p99 1.080 y 946 ms).
- **Conclusión:** una base sostiene 300 conductores a la vez y no sostiene 500. Es justo el motivo
  de repartir Venezuela en 25 bases. Falta el ensayo de 500 repartido en varias bases; el remoto
  necesita credencial de despliegue en la cuenta de ensayos.

## 4. Mudanza de Venezuela (Fase 3)

### 4.1 Clasificación de las 541 tablas

| Destino                                               | Tablas | Regla                                           |
| ----------------------------------------------------- | ------ | ----------------------------------------------- |
| Globales (catálogo que manda la central y se replica) | 46     | `TABLAS_GLOBALES`                               |
| Propias de cada base (no se mudan)                    | 30     | `NO_SE_MUDAN`                                   |
| Del estado, por zona o por su dueño                   | 427    | `zona_id` o referencia a cuenta, pedido, viaje… |
| Viajan enteras como reflejo                           | 4      | `VIAJAN_ENTERAS`                                |
| Se quedan a propósito en la central                   | 34     | `QUEDAN_EN_LA_CENTRAL`, con su motivo           |

Candado C-TODA-TABLA-CON-DESTINO: una tabla nueva sin destino decidido pone la prueba en rojo.

### 4.2 Arreglos hechos esta noche (con prueba vista en rojo) **[LOCAL]**

1. **C-CORTE-SIN-ESCRITORES.** Durante el corte de un estado, una cuenta de ese estado que todavía
   entraba por la central podía escribir en la central mientras se copiaba: ese cambio se perdía.
   Ahora la entrada responde 503 con código `estado_en_corte` y «intenta en un minuto» a toda
   escritura de ese estado mientras dura el corte. El guion pone y quita el corte solo.
2. **C-CONFIG-LLEGA-AL-ESTADO.** Ocho tablas de configuración que el equipo edita en la central no
   llegaban a los estados (tarifa de madrugada, política de cancelación, premios por puntos y
   otras). En un estado se habría cobrado la madrugada a precio de día.
3. **C-TODA-TABLA-CON-DESTINO.** Lo oculto por moderación, los correos frenados por rebote, las
   fotos con ubicación y los reportes de contenido ahora llegan al estado; las hijas de casos,
   encuestas, mediciones y postulaciones viajan con su madre.

### 4.3 Conciliación de Carabobo **[PRODUCCIÓN, SOLO LECTURA]**, 24 dic 22:28 UTC

Guion repetible: `scripts/celdas/conciliar-carabobo.mjs` (no guarda ni muestra identidades).

| Medida                                   | Cuentas                         |
| ---------------------------------------- | ------------------------------- |
| Residentes declarados en Carabobo        | 1.823                           |
| Cuentas con zona de Carabobo             | 1.932                           |
| Coinciden por las dos vías               | 1.807                           |
| Con zona y sin residencia declarada      | 125 (121 son cuentas de prueba) |
| Residentes sin zona                      | 16                              |
| Excepciones reales (sin marca de prueba) | 20 (el 22 eran 18)              |

Las 20 excepciones: 16 son clientes residentes sin zona asignada (15 con sesión abierta, ninguno
conductor, ninguno con una operación abierta) y 4 son cuentas con zona de Carabobo sin residencia
declarada (una es conductor). **No se asignó residencia a nadie.** El verificador sigue en
«retener»: Carabobo no se muda hasta que Richard decida esos 20 casos.

Lo que hace el motor con ellos **[LOCAL]** (`apps/servidor/src/excepcionesCarabobo.test.ts`): muda
por zona. La cuenta con zona de Carabobo y sin residencia viaja con Carabobo, con su saldo y sin
que nadie le invente una residencia. El residente sin zona se queda intacto en la central, con su
saldo y su sesión, y pasa a su estado cuando el servicio lo ubique. Entre las dos bases no sobra
ni falta un centavo.

### 4.4 Ensayos sintéticos **[LOCAL]**

- Ida y vuelta de Carabobo con interrupción, copia repetida, respaldo y restauración: pasa.
- Lo mismo para los 25 territorios por su región oficial: pasa.
- Ensayo ampliado sobre el esquema vigente: respaldo de 540 tablas, pasa.
- Conjunto de mudanza, celdas, réplica y territorios: 12 archivos, 96 pruebas, todas pasan.

### 4.5 Pendientes antes de un corte real: cerrados el 25 dic

Todo lo de esta lista quedó cerrado en la rama `fase-pendientes-corte-25dic`, cada punto con su prueba
vista en rojo y su candado. Son pruebas LOCALES con bases en memoria y datos sintéticos; ninguna cuenta
real se movió y ningún estado está encendido.

- Cupo de correo: uno para todo el país, contado en la central (C-CORREO-CUPO-NACIONAL).
- Bitácora usada como marca: las cuatro marcas que el código vuelve a leer viajan con la cuenta
  (C-MARCAS-VIAJAN-CON-LA-CUENTA).
- **Hallazgo grave, cerrado:** en una reversión, las filas numeradas del estado pisaban filas de otras
  personas en la central y la verificación lo daba por bueno. Cada estado numera ahora en su propia
  ventana y las tablas sin contador vuelven por contenido (C-NUMERACION-POR-ESTADO).
- Tanda de «confirma tu celular»: la lanzada en la central corre y se para en cada estado
  (C-TANDA-LLEGA-AL-ESTADO). El regalo masivo ya iba ciudad por ciudad a la base de su ciudad
  (C-EQUIPO-EN-LA-BASE-DE-LA-CUENTA): comprobado, sin cambio.
- Casos de dinero: su seguimiento viaja con el caso (C-CASOS-DE-DINERO-VIAJAN). La revisión de Gerencia
  sale de las tablas de Camila, que viven en la central: sin cambio.
- Medidor de bases: mide solo en la vuelta de la central (C-MEDIDOR-SOLO-EN-LA-CENTRAL).
- Encuesta del tabulador: lo aprobado queda en la central y el enlace de votar encuentra la encuesta
  (C-ENCUESTA-DESDE-EL-ESTADO).
- Aviso de corte: las apps ya mostraban la frase amable y conservaban lo pendiente; ahora además lo
  reconocen como pasajero (C-CORTE-AVISO-AMABLE). El tono gris llega con la próxima compilación.

Sigue abierto, y no es de esta sesión:

- Problemas repetidos de Camila: su dueño debe confirmar que lee la solución aprobada desde la central.
- Falta comprobar en una base REAL de la nube que el contador interno de numeración se deja escribir.
  Es el primer paso del ensayo remoto, que espera el acceso de lectura (Progreso 60).
- El corte real se hace fuera de la hora de cobros y copias: el reloj de la central sigue corriendo.

### 4.6 Procedimiento por estado (repetible para los 25)

Guion: `scripts/celdas/mudar-estado.mjs`, contra la ruta interna de mudanza. Requiere autorización
expresa de Richard para cada estado real.

1. **Antes:** conciliación del estado en «aprobado», respaldo de la central del día, fuera de la
   hora de cobros.
2. **Ensayo** (`ensayo`): plan, copia y verificación sin encender nada. Sin diferencias, saldos
   iguales y sin dinero ajeno.
3. **Encender** (`encender`): pone el corte, copia lo último, verifica, cambia el directorio y las
   sesiones.
4. **Observación:** el estado atiende desde su base; la central conserva su copia. Se vigila la
   salud, los errores y el dinero.
5. **Terminar** (`terminar`): retira de la central lo mudado y quita el corte.
6. **Reversión** (`vuelta`): devuelve todo a la central con la misma verificación. `liberar` quita
   un corte que quedó puesto por una interrupción.

## 5. Capacidad y aislamiento, lo añadido esta noche (Fase 2)

- **[LOCAL]** Candado C-REGION-CAIDA-NO-PARA-A-LAS-DEMAS: con la base de Carabobo fallando en toda
  consulta, Aragua y la central leen y escriben, el equipo trabaja y el reloj atiende a los demás.
  La cuenta de Carabobo recibe un error del servidor, nunca datos de otra base.
- **[LOCAL]** Ensayo de bloqueos con archivos SQLite separados: Carabobo bloqueada y Mérida
  escribe; Magdalena bloqueada y Carabobo escribe.
- **Sin hacer:** el ensayo remoto de 500 conductores repartidos en varias bases y la caída regional
  remota. Necesitan desplegar un servicio de ensayo con varias bases en la cuenta de ensayos:
  credencial y autorización de Richard.

## 6. Global y pasaporte (Fase 4)

Todo lo de esta sección es **[LOCAL]**: las piezas del pasaporte viven en
`apps/servidor/src/piloto/` y no están conectadas a la app pública.

- 48 pruebas en 11 archivos, todas pasan. Cubren: canje único del pase, sin exportar saldo ni sesión
  ni cambiar la residencia; cierre de sesión en origen que invalida el pase; vencimiento al minuto;
  rechazo de cambio de titular, de otro país, otra llave y otra sesión; repetición rechazada;
  suspensión global que corta la visita; límite de emisiones a la vez; limpieza de pases vencidos.
- Recorrido en los dos sentidos (origen Venezuela y origen Colombia): operación de ensayo en
  destino, caída de Global, revocación y regreso. Los libros de cada país quedan separados: el
  saldo en pesos no toca el saldo en dólares.
- Intercambio entre los dos Workers armados en memoria (`scripts/celdas/probar-intercambio-local.mjs`):
  salud 204 en los dos, ida y vuelta 204, repetición 403, revocado 403, Global sin su disparador 503,
  Colombia sin su polígono 503.
- **[REMOTO]** Solo se comprobó que los dos Workers de ensayo responden salud y cierran todo lo demás.
- **Sin hacer:** el intercambio firmado remoto entre los dos dominios con una identidad sintética
  (necesita las llaves de los Workers de ensayo), el respaldo y la recuperación remota de Global, y
  conectar el directorio internacional a la app de Venezuela. Esto último es un cambio de
  producción: se diseña y se autoriza aparte.
- **Independencia:** hoy Venezuela no depende de Global para nada. Si Global se cae, solo deja de
  funcionar la visita a otro país; el servicio dentro de cada país sigue.

## 7. Colombia y Santa Marta (Fase 5)

### 7.1 Lo comprobado

- **Catálogo:** 33 territorios (32 departamentos y Bogotá D. C.) con su código DIVIPOLA; Magdalena
  es 47 y Santa Marta 47001. La lista del selector es idéntica a la del catálogo de la base de
  Colombia (lo comprueba una prueba).
- **Selector País → Departamento → Ciudad [LOCAL]:** construido y apagado
  (`packages/compartido/src/lugarCuentaColombia.ts`). Santa Marta entra al piloto con pesos, hora de
  Bogotá y prefijo 57. Una ciudad sin datos queda «pendiente» con su propio nombre; nunca salta a
  otra ciudad ni a otro país. El registro público sigue con Venezuela y Estados Unidos.
- **Perfil de Colombia:** antes heredaba el de Estados Unidos. Ahora tiene el suyo: pesos, placa
  nacional y efectivo. Documento: cédula de 6 a 10 números (ya existía).
- **Primer viaje completo de Santa Marta [LOCAL], con el motor real del servidor:** abre la ciudad
  en pesos y hora de Bogotá, cotiza (múltiplos de cien pesos), el conductor registra su moto con
  placa nacional, recarga su saldo en un punto de venta, recibe la oferta, acepta, llega, inicia con
  el código del pasajero y termina. La comisión del 10 % queda en el libro en pesos de Colombia.
- **Pedido de comida de ensayo en Santa Marta [LOCAL]:** ya existía y pasa.
- **Freno nuevo:** un país sin perfil propio no abre ciudades de viajes
  (C-PAIS-SIN-PERFIL-NO-ABRE-VIAJES).

### 7.2 Lo que falta exactamente para abrir Colombia

Decisiones y trámites (solo Richard o terceros):

1. Marca Divoox presentada en Colombia (regla: ningún país arranca sin la marca en proceso).
2. Responsable local, atención de emergencias (línea 123) y conductores habilitados.
3. Revisión legal en Colombia del servicio de pasajeros en moto y en carro, y de la comisión del
   10 % que hoy figura como aprobada en la siembra. No se opina de leyes aquí.
4. Tarifa real de Santa Marta: la del ensayo es de prueba. Sale del estudio del mercado local.
5. Medios de pago digitales y pasarela (dLocal Go por validar: tarjeta guardada y país de proceso).
6. Papeles definitivos del conductor y del vehículo (licencia, seguro obligatorio, revisión
   técnico-mecánica) con sus nombres locales y su lector.
7. Autorización para desplegar el servidor de Colombia y conectar su base de Magdalena.

Trabajo técnico que queda de nuestro lado:

1. Conectar el selector a las tres apps y a la web, detrás de la llave apagada, con sus capturas.
2. Estudio del mercado de Santa Marta con la herramienta de investigación (apps locales, precios,
   medios de pago) y su ficha.
3. Teléfono colombiano en el registro con código por SMS: proveedor y costo por validar.
4. Verificación de identidad con cédula colombiana en el lector de documentos.
5. Cobertura real: el polígono del piloto es un borrador manual; falta validar sectores con el
   operador (El Rodadero, Gaira, Taganga, aeropuerto). Ninguno se anuncia cubierto por defecto.
6. Intercambio firmado remoto con Global y respaldo y restauración remotos.

Pruebas físicas que no se pueden hacer desde aquí: GPS y mapa en la calle de Santa Marta, sonido
de la oferta en teléfonos locales, llamadas entre conductor y pasajero con números colombianos,
botón de emergencia con la línea local, y un viaje real pagado en efectivo.

## 8. Costos

- **Esta noche:** cero gasto nuevo. No se creó ningún recurso, no se desplegó nada y no se
  escribió en producción. Las pruebas corrieron en esta computadora y en la verificación normal de
  la rama en GitHub (incluida su vista previa automática, que se borra sola).
- **Actuales de Global y Colombia:** no medidos; hace falta el acceso de lectura a esas cuentas.
- **Proyectado:** las 25 bases de estado ya existen y una base vacía no cuesta por estar creada;
  el costo sube con lecturas, escrituras y almacenamiento reales. La cifra exacta por estado se
  calcula con el consumo medido de la central una vez haya acceso a las cuotas.

## 9. Certificación (Fase 6)

- **[REMOTO]** Verificación completa de la rama en la nube (GitHub, corrida 51685370497): en verde,
  con las ocho tandas de pruebas, tipos, formato, compilación, secretos y módulos congelados. La
  primera corrida marcó tres pruebas y se arreglaron: la pantalla nacional de tarifas especiales
  daba 403 al mirar todos los estados (venía de unir la rama de tarifas por celdas), y dos pruebas
  que había que poner al día con el perfil de Colombia y con la réplica. El último commit pequeño
  (usos del modo destino) se subió después y su verificación corre aparte.
- Compatibilidad con las tres apps: ningún cambio de esta rama toca el código de las apps. El único
  efecto visible sería el aviso de «intenta en un minuto» durante un corte, que llega como un error
  503 normal; falta ver en teléfono cómo lo muestra cada app.
- Seguridad: las llaves nuevas (corte, Colombia) viven en la configuración de la central y solo se
  escriben por la ruta interna con su secreto o por el equipo. Nada de claves en el repositorio.

## 10. Lo que solo Richard puede dar

- Acceso de lectura a las cuentas de Cloudflare de Global y de Colombia y a los identificadores de
  las 25 bases (destraba inventario interno, cuotas, costos y los ensayos remotos).
- Decisión sobre las 20 excepciones de Carabobo.
- Autorización para llevar esta rama a main, para el primer corte real y para abrir Colombia.
