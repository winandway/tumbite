# Driver Android · piloto A+B · 28 de diciembre de 2026

**Estado vigente a las 22:33 de Venezuela.** La 233 está publicada. A+B quedó apagado para todos. La 234 permanece fuera de la tienda por fallos reproducidos. Ver [auditoría y pruebas](AUDITORIA-DRIVER-AB-28DIC.md).

## Plan inicial sustituido por la decisión de Gerencia

La convocatoria inicial contemplaba un grupo reducido de conductores en el canal interno. Las cifras exactas están en la carpeta privada del equipo. Referencia de laboratorio 33062cfaf5a. Responsable de decisión y freno, Gerencia.

## Control previo y convocatoria

- Servidor y Calidad comprueban en entorno de prueba la selección por identificador, respuesta de ubicación y acuse del lote, sesiones por motor, bitácora de cortes y desconexión. Verificar tras la publicación autorizada del servidor que el interruptor está apagado y que la cuenta de prueba recibe lo acordado. Una respuesta ausente no es prueba de que A+B esté funcionando.
- Tiendas prepara un paquete de distribución con selección por servidor, sin forzar el motor en todas las cuentas. Probar la misma variante que se entregará, con ubicación precisa y de fondo, avisos, reinicio y rechazo de la solicitud de batería sin bloqueo. Mantener idéntica configuración en ambos grupos. Si se excluye el cuadro de batería, se conserva la vía de Ajustes y la prueba no valida el cuadro. Auditar el archivo firmado y obtener APTO antes de subir. No cambiar permisos a mitad de la comparación.
- Se invitan por ticket individual conductores con Tecno, Xiaomi e Infinix, en partes parecidas. Se priorizaron los que tenían viajes terminados en los últimos siete días y se sumaron otros con cortes. Se excluyeron correos no confirmados, bajas, rebotes y soporte pendiente. Doce activos son una meta inicial, nunca una autorización de lanzamiento. Emparejar por modelo, Android, ciudad, horario, historial y permisos. Acordar participación y salida voluntaria. Registrar cada gestión en su expediente de soporte. Mantener cuentas, teléfonos y correos fuera de Git. Distribuir solo por prueba interna de Google Play. Comprobar versión instalada.

## Secuencia y medición

1. Con autorización para la activación y las listas de Play, usar la historia reciente disponible como referencia inicial y un grupo simultáneo con la misma versión. No esperar 24 h para empezar ni asignar cero cortes a quien no envía datos. Sortear uno por pareja para A+B. Registrar versión, permisos y ahorro de batería. Mantener zonas vacías. No seleccionar por porcentaje o marca. Verificar que la sesión corresponde al motor esperado.
2. Empezar con una pareja por marca disponible. Revisar desde la primera hora efectiva, incluyendo espera con pantalla apagada. Incorporar más parejas tras confirmar en el servidor que las posiciones llegan, que la desconexión las detiene y que el relevo funciona. No exigir un viaje por participante para evaluar la espera. Mantener controles simultáneos. Separar el arranque del período comparable.
3. Usar exposición efectiva en lugar de 48 horas fijas. Para considerar una ampliación general, evaluar al menos 30 horas conectadas por grupo con las tres marcas representadas, con viajes completos por marca y grupo. Es un mínimo de observación, no garantía estadística. Revisar cada hora y al cierre del turno. No contar una sesión ausente como cero cortes.
4. Por grupo y marca, sumar horas no superpuestas de conexion_sesiones dentro del período, separando motores reales. Contar eventos únicos de ubicacion_cortes de 180 segundos o más. Calcular 100 × cortes / horas y 100 × minutos sin ubicación / horas. Separar los cierres voluntarios. Vigilar por separado a los conectados sin posición reciente en el servidor. Al recuperarse, reconciliar el intervalo sin contarlo dos veces. Revisar sesiones sin cierre, sin telemetría o con cambio de motor.
5. Registrar viajes con corte, ofertas vencidas, aceptaciones, cancelaciones con motivo y viajes terminados por grupo. Una coincidencia temporal no demuestra pérdida por ubicación. Comparar batería consumida por hora en turnos similares sin carga y recoger fallos de uso.
6. Propuesta para ampliar gradualmente, al menos 30 % menos en ambas tasas frente al control, contrastar con la referencia individual, sin deterioro por marca, viajes ni batería. Con pocos eventos, control en cero o datos incompletos, ampliar observación y no declarar éxito.

## Freno

Un rastreo que se detenga por el cambio, envío después de desconectar, incidente grave en viaje, servidor en rojo o dos comprobaciones fallidas seguidas obligan a frenar. Gerencia desactiva la selección autorizada, detiene la ampliación y verifica por persona el regreso a Expo al reconectar sin viaje y con cola vacía. No forzar el cierre, borrar datos ni interrumpir un viaje. El interruptor no retira el paquete ni sus permisos. Si falla la aplicación completa, Tiendas prepara corrección con código de versión superior y nueva auditoría.

## Versión interna verificada

El 28 de diciembre, Google Play mostró 0.1.233 en pruebas internas, sin lista seleccionada. Producción seguía en 0.1.232. AAB de 05d3156589e, SHA-256 `a8965a6119aabe081b2d0559e1e650a2778d9d2d9b04b094ad2735ad243c0776`. Sin Camiones ni cuadro directo de batería, 41 permisos iguales a 232. El APTO cubre solo esta subida interna sin destinatarios. Antes de incorporar respuestas, verificar consentimiento en el ticket y cuenta de Play, sin copiar cuentas en Git. Comprobar selección, versión instalada y motor observado por separado.

## Envío a producción del 28 de diciembre

Richard autorizó el lanzamiento completo de la 0.1.233. La prueba interna dejó de ser el paso pendiente. Play Console confirmó «Versión 0.1.233 en revisión» a las 22:02:16 de Venezuela, con «Iniciar lanzamiento completo» en 178 países o regiones y los detalles de acceso corregidos. El envío de las 02:01:48 UTC del 29 de diciembre usó el mismo paquete de la prueba interna. La 232 seguía disponible. Antes de cualquier otro envío, revisar la consola para evitar cancelar la revisión vigente.

El auditor dio APTO para producción con el acceso verificado. Se guardó la cuenta exclusiva de Google y se retiró la instrucción obsoleta. En Android simulado en Novi, Food se conectó con GPS actualizado tras un primer fallo sin posición reciente. El servicio de ubicación de Expo siguió activo con otra aplicación al frente y se detuvo al desconectar. El panel mostró una ubicación. La prueba no acredita que A+B esté activo ni que hayan disminuido los cortes en celulares reales. Verificar por separado aprobación, disponibilidad, motor observado y cortes por hora conectada.

## Cierre

Para congelar ubicación, confirmar la mejora en turnos y marcas comparables incluyendo viajes, sin que un solo conductor explique el resultado. Contrastar también medianas individuales. Mantener la vigilancia y el freno al congelar. Sin cambios adicionales de permisos, librerías ni frecuencia durante la medición.
