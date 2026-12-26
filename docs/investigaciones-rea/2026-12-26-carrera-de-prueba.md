# Carrera de prueba: investigación y decisión

**Fecha:** 26 dic 2026 · **Rama:** ninguna (solo ficha; nada construido) · **Quién pidió:** Richard
**Código leído:** `origin/main` en `f4785094a92` (el último despliegue en `yapanel-build` dice ese mismo commit).
**Países:** todos.

> Pedido: «creamos una opción donde le estemos mandando a esa persona una carrera de prueba… que la acepte y que les diga que la carrera era de prueba para ver cómo estaba su aplicación… Tienes que estar seguro de que esa persona tiene la cuenta atascada y que su problema es real».

## 0. Lo más importante

**La carrera de prueba ya existe en el producto desde el 17 y 18 de diciembre.** No hay que construirla desde cero.

- `C-PRUEBA-TIMBRE`: botón «Probar timbre de la zona» en Operación de ciudad. Manda a todos los conductores de una ciudad.
- `C-TIMBRE-BIENVENIDA`: el propio conductor la pide desde Driver, estando conectado.

Lo que falta para cumplir el pedido:

1. Que el equipo y el Gerente puedan mandarla **a una sola persona**.
2. Que salga sola en los casos de «Cuentas trabadas» donde tiene sentido.
3. Que al aceptar **o al vencer** se le diga qué salió.
4. Que la app avise si la mostró y si sonó.
5. Corregir una fuga: aceptar una prueba hoy puede disparar la medición «conductor activado» (§4).

Aviso: hay una pauta de no agregar nada hasta la versión 1.0. Ningún archivo de este diseño cae en un módulo congelado (§7), pero es una función nueva y la decide Richard.

## 1. Referencia estudiada

Uber Driver, DoorDash Dasher, Lyft Driver, Bolt Driver, DiDi e inDrive (ayuda pública), guías de Android y Firebase, Expo, y los dos estudios de Richard.

## 2. Evidencia y sus límites

| #   | Hallazgo                                                                                                                                                 | Etiqueta y fuente                                                                                     |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| 1   | Uber puede ofrecer un viaje de práctica **sin pasajero** antes de conectarse por primera vez. No es para todos.                                          | [DOC] https://www.uber.com/us/en/drive/basics/                                                        |
| 2   | Uber, ante «no me llegan viajes», pide revisar ciudad, demanda, filtros, datos, reiniciar y actualizar. Para revisar la cuenta pide estar **conectado**. | [DOC] https://help.uber.com/h/ef23f7ad-f3ac-4e90-b78c-4723ebb39a6f                                    |
| 3   | Lyft tiene un recorrido de práctica («Ride Walkthrough») desde Ayuda. La fuente es vieja.                                                                | [DOC] https://www.lyft.com/hub/posts/how-to-use-the-lyft-driver-app (visto en resultados de búsqueda) |
| 4   | Bolt: área, actualizar, ubicación, internet y ahorro de batería, cerrar apps, reiniciar, deudas. Sin prueba de aviso.                                    | [DOC] https://bolt.eu/en/support/articles/4405582174994/                                              |
| 5   | DoorDash: red, sesión, Dash sin pausa, actualizar, reinstalar, notificaciones. No hallé «notificación de prueba».                                        | [DOC] https://help.doordash.com/en-us/dashers/article/troubleshooting-the-dasher-app                  |
| 6   | DiDi e inDrive: **no hallé** ninguna prueba de oferta ni de sonido.                                                                                      | [NV]                                                                                                  |
| 7   | Ningún grande publica una prueba de oferta que **el equipo** dispare a un conductor para diagnosticarlo.                                                 | [NV] No hallarlo no prueba que no exista por dentro.                                                  |
| 8   | Android 14 limita la pantalla completa a apps de llamadas y alarmas; las demás piden el permiso en Ajustes.                                              | [DOC] https://source.android.com/docs/core/permissions/fsi-limits                                     |
| 9   | FCM baja la prioridad si los avisos de alta prioridad no terminan en una notificación visible (mira 7 días, por instalación).                            | [DOC] https://firebase.google.com/docs/cloud-messaging/android-message-priority                       |
| 10  | Un recibo de Expo «ok» significa que Google o Apple **recibieron** el aviso. No que llegó al celular.                                                    | [DOC] https://docs.expo.dev/push-notifications/sending-notifications/                                 |
| 11  | Estudios de Richard: busqué «prueba», «práctica», «diagnóstico», «simulado», «onboarding». No hablan de ofertas de prueba.                               | [OBS] texto de los dos PDF                                                                            |
| 12  | Código abierto: la búsqueda no halló proyectos de transporte con oferta de prueba. No revisé repositorios uno por uno.                                   | [NV]                                                                                                  |

**REA:** análisis estático de seis archivos propios (prueba de timbre, bienvenida, sus rutas, oferta sobre bloqueo y la tarjeta de Driver).

- [REA] `ev_97c1835186bf79dad56bed8523d0911b48da518294e08a9697e1c788c497a81d` (vista resumen `ev_4d5a501f9caf2d5d1087e341dd3231edb80d358c621d2446ad811a39fa3182db`), sha256 del conjunto `a54ff7b31e4900d069c58219e4e5e56fa196b2fa6b7c648e7992fa866087015e`.
- Límite: cobertura parcial y sin ejecución. No prueba comportamiento; las conclusiones de este documento salen de leer el código.
- No se exportó el paquete `evidencia-rea-*.json`. No se corrió REA sobre el sitio de pruebas ni sobre la app en un celular.
- No se descompiló nada de terceros, no se usaron cuentas y no se consultó producción.

Antecedente: `2026-12-18-prueba-timbre-bienvenida.md` (misma conclusión sobre los grandes).

## 3. El camino real de una oferta de Carro o Moto

```mermaid
sequenceDiagram
  participant R as Reloj o sondeo
  participant S as Servidor
  participant E as Expo/FCM
  participant D as Driver
  R->>S: repartirOperaciones
  S->>S: INSERT ofertas_operacion (ofrecida, expira_en)
  S->>D: avisarTiempoReal (oferta_operacion)
  S->>E: avisarOferta, avisoOfertaOperacion, notificar
  E->>D: push canal «ofertas» (o datos, para pantalla completa)
  D->>S: GET /conductor/operaciones/ofertas (marca vista_en)
  D->>S: POST aceptar o rechazar
  S->>S: si vence: estado vencida, racha, desconexión
```

| Paso                            | Archivo y función                                                                                                                                             |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Nace (radio, candidatos, libre) | `apps/servidor/src/operaciones.ts` (`repartirOperaciones`: `INSERT INTO ofertas_operacion … ON CONFLICT`; turno de confianza o directo en `turnoDeConfianza`) |
| Cuánto dura                     | `tiempoOferta.ts` (`segundosOfertaOperacion`)                                                                                                                 |
| Tiempo real                     | `operaciones.ts` → `avisarTiempoReal`                                                                                                                         |
| Texto del aviso                 | `operaciones.ts` → `avisoOfertaOperacion`                                                                                                                     |
| Envío                           | `notificaciones.ts` → `notificar`: canal `ofertas` si la app trae `ofertas-bucle`; mensaje de datos si trae `oferta-pantalla-completa`                        |
| Sondeo                          | `preguntaCorta.ts` (sello) y `rutas/viajes.ts` `GET /conductor/operaciones/ofertas`                                                                           |
| En el celular, en fondo         | `apps/repartidor/src/ubicacionFondo.ts` → `ofertaDesdeFondo` (`ofertaBloqueo.ts`)                                                                             |
| Pantalla y sonido               | `viajes/OfertaViaje.tsx` (`OfertaViajeModal`), `sonidoOferta.ts`, `alarmaOferta.ts`                                                                           |
| Aceptar                         | `rutas/viajes.ts` `POST /conductor/operaciones/:id/aceptar`; app: `Inicio.tsx` `accionViaje`                                                                  |
| Ya no disponible                | `rutas/viajes.ts` `GET /conductor/ofertas/:id/estado`, `ofertaNoDisponible.ts`                                                                                |
| Vence, racha y desconexión      | `ofertasSinRespuesta.ts` (`rachaSinRespuesta`, `desconectarSinRespuesta`)                                                                                     |
| Estadísticas                    | `aceptacionVentana.ts`, `monitoreo.ts`, `cuentasTrabadas.ts`, todas sobre `ofertas_operacion`                                                                 |

### Piezas parecidas que ya existen

| Pieza                                                               | Sirve              | Nota                                                                |
| ------------------------------------------------------------------- | ------------------ | ------------------------------------------------------------------- |
| `pruebaTimbre.ts` + tabla `pruebas_timbre`                          | **Sí, es la base** | Mismo aviso, canal y pantalla. Sin viaje, dinero ni estadísticas.   |
| `timbreBienvenida.ts` + tarjeta en Driver                           | Sí                 | Diagnóstico `diagnosticoDe` y `queRevisar`.                         |
| Línea «Timbre: probado / falló» en la ficha                         | Sí                 | `KycSimple.tsx` + `TimbreBienvenida.tsx` (solo lectura, sin botón). |
| `INSERT` de oferta en `rutas/diagnostico.ts` (puerta de pruebas)    | No                 | Crea filas reales de oferta.                                        |
| Viaje directo con código                                            | No                 | Es un viaje real.                                                   |
| `agenteOferta.ts`                                                   | No                 | Llama a desconectados; no diagnostica.                              |
| `conexion_intentos` (rama `fase-conexion-intentos-26dic`, sin unir) | Complemento        | Dice si logró conectarse y por qué no.                              |

## 4. Comparación con lo nuestro

| Lo pedido                                 | Hoy                                                                                                                                              | Veredicto                                                                                            |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| Mismo camino real                         | `avisoPrueba` usa `avisoOfertaOperacion` y `notificar`                                                                                           | Lo tenemos                                                                                           |
| No crea viaje ni mueve dinero             | `pruebas_timbre` aparte, con prueba que cuenta seis tablas antes y después                                                                       | Lo tenemos                                                                                           |
| No cuenta para aceptación ni rachas       | No toca `ofertas_operacion`                                                                                                                      | Lo tenemos                                                                                           |
| Nunca encima de un viaje u oferta real    | `conductoresDeLaCiudad`, `motivoNo`; en la lista la real manda                                                                                   | Lo tenemos                                                                                           |
| Mandarla a una persona (equipo o Gerente) | Solo ciudad entera o el propio conductor                                                                                                         | Falta                                                                                                |
| Automática en trabadas                    | Nada                                                                                                                                             | Falta                                                                                                |
| Decirle que era prueba y qué salió        | La respuesta trae `{prueba:true}` y la app lo ignora. En la bienvenida sí hay tarjeta de resultado. En la de ciudad la oferta desaparece y ya    | Falta a medias                                                                                       |
| Mensaje al vencer                         | Nada fuera de la bienvenida                                                                                                                      | Falta                                                                                                |
| Saber si se mostró                        | `vista_en` = la app **pidió** la lista. No prueba que se dibujó                                                                                  | A medias                                                                                             |
| Saber si sonó o salió sobre el bloqueo    | Nada                                                                                                                                             | Falta                                                                                                |
| Saber si el aviso llegó al celular        | `recibo = entregado` es el recibo de Expo                                                                                                        | A medias: hallazgo 10. El diagnóstico `aviso_llego_sin_oferta` afirma más de lo que sabe             |
| No contar en mediciones                   | `accionViaje` llama `medirConductorActivo` ante cualquier aceptación correcta (`medicionMeta.ts`: evento `DriverActivated`, una vez por celular) | **Fuga** [INF, por lectura]: una prueba aceptada puede contar como activación y además tapar la real |

Otras dos observaciones:

- La oferta de prueba se dibuja como real: «Ganas 0» en grande y «En efectivo». El origen dice que es prueba.
- El candado de la bienvenida dice que sus pruebas (`bv_`) no entran en el resultado de la ciudad. No vi ese filtro en `ultimasPruebas`. Comprobar con una prueba antes de tocar.

## 5. Decisión de implementación

**Reutilizar `pruebas_timbre`. Ninguna tabla nueva para la fase sin app.**

### 5.1 Quién puede recibirla («problema real»)

Antes de mandar, el servidor comprueba todo esto y, si algo falla, el botón queda apagado **diciendo cuál**:

- puede trabajar (`veredictoTrabajo`);
- está conectado;
- tiene un celular con avisos registrado;
- no tiene viaje, pedido ni oferta abierta;
- no tuvo prueba en las últimas 24 horas (el equipo puede repetir pasado un minuto, con tope de 3 al día).

La prueba no decide que la cuenta está trabada: eso lo dicen los datos de la lista. La prueba dice **dónde** se corta.

| Motivo                              | ¿Prueba?                                                      | Por qué                                      |
| ----------------------------------- | ------------------------------------------------------------- | -------------------------------------------- |
| `ofertas_sin_respuesta`             | Sí                                                            | Es el caso central.                          |
| `sin_avisos`                        | No mientras no haya celular registrado; **sí al destrabarse** | Sin registro no hay a dónde mandar el aviso. |
| `viaje_trabado`                     | No                                                            | Está ocupado.                                |
| `vehiculo_sin_fotos`                | No                                                            | No puede trabajar todavía.                   |
| `nunca_conectado`, `sin_conectarse` | No automática                                                 | No están conectados y no es una falla.       |

### 5.2 Disparo

- **Equipo:** botón «Carrera de prueba» en cada fila de Cuentas trabadas (`CuentasTrabadas.tsx`, `Acciones`) y junto a la línea «Timbre» de la ficha. Ruta nueva `POST /admin/repartidores/:id/prueba-timbre`, permiso `repartidores.editar`, alcance por zona, auditoría. Sin entrada de menú.
- **Gerente de Zona:** el mismo botón en `TrabadasGerente` (`agente/Equipo.tsx`). Ruta `POST /agent/team/stuck/:id/test` detrás de `exigirPermisoGerente('timbre.probar')`, permiso nuevo en `permisosGerente.ts`, **nace apagado**, delegable a Operaciones. Solo su zona y su tipo de vehículo.
- **Automática:** dentro de la tarea horaria `cuentas_trabadas`, después de `seguirTrabadas`. Candidatos: conectados con `ofertas_sin_respuesta`, y conectados que acaban de salir de `sin_avisos`. Tope de 10 por vuelta, una por conductor cada 24 horas, máximo 3 en 7 días, solo en horario (`enHorario`). Interruptor «Prueba automática» junto a los ajustes de trabadas, **apagado al publicar**.
- Ojo: con tres ofertas vencidas se le desconecta solo. La automática le llega en la vuelta siguiente a que se reconecte (hasta una hora). Si hace falta que sea al instante, se engancha en la conexión; suma carga en una ruta muy usada y no lo recomiendo de entrada.

### 5.3 Dónde se anota

- `pruebas_timbre`, sin columnas nuevas: el origen va en el prefijo de `tanda` (`eq_` equipo y Gerente, `au_` automática) y `creada_por` guarda quién.
- Fase con app: **tabla hermana** `pruebas_timbre_recibo` (`prueba_id` clave, `mostrada_en`, `como` hoja o pantalla completa, `sono`, `canal_importancia`, `version`, `en`). No se rehace la tabla existente. Suma `schema.sql`, `esquemaColumnas`, borrado de cuenta.
- Presupuesto [INF]: cerca de 12 filas escritas por prueba, contando índices, recibo, auditoría y el mensaje final. Con 100 pruebas al día son unas 1.200. Mirar no escribe.

### 5.4 El mensaje final

**Sin app nueva**

- Al **aceptar** una prueba `eq_` o `au_`, el servidor la anota y responde con un estado que no sea de éxito (409) y el texto del resultado. Las apps instaladas muestran ese texto. Así no se dispara `DriverActivated`. Límite: sale con estilo de error [INF]; hay que verlo en captura antes de dar por bueno.
- Además, un aviso con el mismo texto, que queda en la campana.
- Al **vencer** sin respuesta: la tarea de la hora manda un aviso con qué revisar. Si el problema es que no llegan los avisos, este tampoco sonará; queda en la campana.
- La bienvenida (`bv_`) no cambia: ya tiene su tarjeta. La fuga de medición en ella se corrige con la app.

**Con app nueva**

- Tarjeta verde «Era una prueba» con los segundos y lo que salió, sin «Ganas 0».
- `accionViaje` lee `prueba: true` y no mide la activación; el servidor vuelve a responder 200 a las apps con la capacidad nueva.
- Reporte de «se mostró», «sonó», «sobre el bloqueo».

Textos:

| Caso                     | Español                                                                                                                | English                                                                                                                         |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Aceptada                 | Era una prueba de tu app, no hay pasajero. Salió bien: la aceptaste en {s} segundos.                                   | That was a test of your app, there is no rider. It worked: you accepted in {s} seconds.                                         |
| Rechazada                | Era una prueba de tu app. Te llegó bien. No cuenta en tu contra.                                                       | That was a test of your app. It reached you. It does not count against you.                                                     |
| Vencida, la app la trajo | Era una prueba de tu app. Llegó, pero no la aceptaste. Sube el volumen y deja Divoox Driver con sus avisos encendidos. | That was a test of your app. It arrived, but you did not accept it. Turn up the volume and keep Divoox Driver notifications on. |
| Vencida, sin señal       | Te mandamos una prueba y no vemos que te haya llegado. Revisa notificaciones, ahorro de batería e internet.            | We sent you a test and we cannot see that it reached you. Check notifications, battery saver and internet.                      |

### 5.5 Efecto en «Cuentas trabadas»

Una prueba aceptada **no** borra el motivo ni cuenta como respuesta. La fila muestra «Prueba bien hoy, {s} s» o «Prueba falló: {causa}». La persona del equipo decide. Cerrar el caso solo queda para una segunda etapa, con interruptor.

### 5.6 Riesgos

| Riesgo                                     | Cuidado                                                                                                                                                                               |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cree que hay pasajero                      | Título y origen dicen PRUEBA; precio cero; mensaje final.                                                                                                                             |
| Tapa una oferta real                       | La prueba vive en otra tabla: el despacho no la ve y la real manda en la lista. Si ya sonaba la prueba, llega el aviso de la real. Comprobar en celular el cambio de una hoja a otra. |
| Abuso del botón                            | Topes por conductor y día, permiso apagado por Gerente, auditoría.                                                                                                                    |
| Base saturada                              | Las 84 pruebas de golpe dieron 128 errores el 17 dic. Aquí van de a una, con tope de 10 por hora.                                                                                     |
| Costo del aviso                            | Expo no cobra por aviso [INF]. No usa SMS ni WhatsApp.                                                                                                                                |
| Muchas pruebas sin tocar                   | Pueden enseñarle a ignorar la oferta. Tope de 3 en 7 días.                                                                                                                            |
| Apps viejas sin canal ni pantalla completa | Llega como aviso normal y sale en la lista al abrir. Se anota la versión; no se concluye «app rota» sin mirarla.                                                                      |
| iPhone                                     | Sin pantalla completa; no se mide igual [NV].                                                                                                                                         |
| Desconectado                               | No se manda. La app solo trae ofertas conectada.                                                                                                                                      |

## 6. Plan, pruebas y candado

Candado propuesto: **`C-CARRERA-DE-PRUEBA`** (extiende los dos candados de timbre sin reemplazarlos).

| Paso | Qué                                                             | Prueba en rojo                                                                                            |
| ---- | --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| 1    | `pruebaPersonal(db, id, origen)` con las condiciones de §5.1    | Desconectado, ocupado, sin celular o repetida: no se anota ni se avisa.                                   |
| 2    | Ruta del superadmin                                             | Fuera de su alcance: 404. Sin permiso: 403. Tablas de viajes y dinero iguales antes y después.            |
| 3    | Ruta y permiso del Gerente                                      | Sin el interruptor: 403. Conductor de otra zona: 403.                                                     |
| 4    | Respuesta y aviso final (ES y EN)                               | Aceptar una `eq_` no devuelve 200 y trae el texto; una `bv_` sigue igual; rachas y aceptación no cambian. |
| 5    | Vencida: aviso una sola vez                                     | Segunda pasada del reloj no manda otro.                                                                   |
| 6    | Botones en Cuentas trabadas, ficha y panel del Gerente          | Botón apagado dice el motivo.                                                                             |
| 7    | Automática con interruptor apagado                              | Apagada no escribe; encendida respeta 10 por vuelta, 24 horas y horario.                                  |
| 8    | Publicar y medir                                                | Ver abajo.                                                                                                |
| 9    | Driver nueva: tarjeta, sin medir activación, recibo del celular | Con `prueba: true` no se llama `medirConductorActivo`.                                                    |

Pasos 1 a 8: solo servidor y panel. Paso 9: compilar Driver y mandar a las tiendas con APTO.

**Guías**

- Ayuda interna «?»: ampliar `ring-test` y `stuck-accounts`, y la de permisos de gerentes, con capturas en español e inglés. Qué significa cada resultado y qué no demuestra.
- Docs públicos: solo lo del conductor, en la guía del timbre («el equipo de Divoox también puede mandarte una prueba; dice PRUEBA y no hay pasajero»). Nada del panel, botones, topes ni automatización.
- Aviso de novedad a los Gerentes cuando se les encienda.

**Qué medir en producción antes de decir que funciona**

- Por origen (`eq_`, `au_`): anotadas, aviso aceptado por Expo, vistas, aceptadas, vencidas y mediana de segundos.
- Operaciones, viajes, ofertas reales y libro sin filas nuevas por las pruebas.
- Cuántos con `ofertas_sin_respuesta` aceptaron una oferta **real** en los 7 días siguientes, con y sin prueba.
- Errores de base ocupada en la hora de la tarea.
- Una prueba de punta a punta en un celular real: bloqueado, en otra app y en la app. Grabada.

## 7. Módulos congelados

`docs/MODULOS-CONGELADOS.json` (modo bloqueo) congela seis: `billetera`, `camila`, `superadmin-armazon`, `web`, `respaldo` y `candado`.

**El diseño recomendado no toca ninguno. No hace falta ninguna frase de Richard.**

| Cuidado                                                    | Detalle                     |
| ---------------------------------------------------------- | --------------------------- |
| `accesoInterno.ts` (dependencia de `billetera` y `camila`) | Se usa, no se edita.        |
| `AyudaAqui.tsx` y `api.ts` (dependencias del armazón)      | Se usan, no se editan.      |
| `panel/textos.ts`                                          | Riesgo bajo; no hace falta. |
| `camila/pilotoDriver` (`enHorario`)                        | Solo se importa.            |
| `sitio/docs/**`                                            | Excluido de `web`: libre.   |

Solo si se quisiera un número propio en el menú lateral haría falta esta frase:

> «Autorizo romper el congelamiento de superadmin-armazon solo para sumar en el menú el contador “Por completar papeles”.»

No lo recomiendo (§8).

`despacho`, `gerentes`, `avisos` y `app-driver` figuran como «por estabilizar», no como congelados.

## 8. Cuentas trabadas y el número rojo

### 8.1 Qué cuenta el menú

`apps/servidor/src/rutas/tableroPanel.ts` (líneas 236 a 243), personas distintas con:

1. fila abierta (`resuelta_en IS NULL`);
2. motivo distinto de `vehiculo_sin_fotos`;
3. que **necesiten a una persona** (`SQL_TRABADA_NECESITA_PERSONA`); si los avisos automáticos están apagados, todas;
4. sin cuentas de prueba (`es_prueba = 1`);
5. dentro del alcance de quien mira.

El rojo («urgentes») son solo `viaje_trabado` y `ofertas_sin_respuesta`.

### 8.2 Por qué 168 puede dar 123

Un conteo directo de personas en `cuentas_trabadas` incluye lo que el menú quita:

- los que **solo** tienen el vehículo sin fotos;
- los que están «en espera» o «avisado»;
- las cuentas de prueba;
- las ciudades fuera del alcance.

Otras causas posibles: el conteo se hizo sin filtrar las resueltas (infla); o el número del menú se leyó antes o después de la vuelta horaria; o se consultó una base distinta de la que lee el panel (bases por estado) [NV]. No hay duplicado por motivo si se usa `COUNT(DISTINCT)`. El menú no tiene tope; la **lista** de la pantalla sí corta en 1.000 filas de motivo (`listarCuentasTrabadas`).

Consulta de solo lectura que lo confirma:

```sql
WITH a AS (
  SELECT t.conductor_id AS id,
         MAX(t.motivo <> 'vehiculo_sin_fotos') AS otro_motivo,
         MAX(u.es_prueba) AS prueba,
         EXISTS (SELECT 1 FROM trabadas_seguimiento s WHERE s.conductor_id = t.conductor_id
                  AND s.cerrado_en IS NULL AND s.estado = 'necesita_persona') AS persona
    FROM cuentas_trabadas t JOIN usuarios u ON u.id = t.conductor_id
   WHERE t.resuelta_en IS NULL
   GROUP BY t.conductor_id)
SELECT COUNT(*) AS abiertas,
       SUM(otro_motivo = 0) AS solo_sin_fotos,
       SUM(otro_motivo = 1 AND persona = 0) AS en_espera_o_avisado,
       SUM(otro_motivo = 1 AND persona = 1 AND prueba = 1) AS de_prueba,
       SUM(otro_motivo = 1 AND persona = 1 AND prueba = 0) AS numero_del_menu
  FROM a;
SELECT valor FROM config WHERE clave = 'trabadas_auto';
```

(Si los avisos están apagados, ignorar la condición `persona`.)

### 8.3 `vehiculo_sin_fotos`

**Ya no cuenta en el número rojo.** Lo excluye la línea 237 desde el commit `5b0c610fbaf` de hoy, incluido en el último despliegue. La pantalla también lo separa en su propia lista.

Recomendación: dejarlo así. Es registro incompleto, no una app rota. Si se quiere su cifra, va como tarjeta «Por completar papeles» **dentro** de Cuentas trabadas (`CuentasTrabadas.tsx`, sin tocar el armazón). Cómo lo separan los grandes en sus paneles internos: no verificable [NV].

Detalle menor: `contarCuentasTrabadas` (`cuentasTrabadas.ts`) no excluye ese motivo y no vi quién la llame fuera de pruebas. Conviene alinearla o quitarla.

## 9. Lo que no se pudo comprobar

- Nada se ejecutó: ni pruebas, ni sitio de pruebas, ni celular.
- Ninguna cifra de producción (168, 123, cuántas pruebas se han hecho).
- Si Driver 0.1.200 es la publicada hoy en la tienda.
- Cómo se ve el texto del 409 en las apps instaladas.
- Si la fuga de `DriverActivated` ha ocurrido de verdad.
- Si el sonido real suena con el celular en silencio o en No molestar.
