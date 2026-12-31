## C-MODO-DESPIERTO · Experimento apagado de fábrica: a la mitad de los conductores se le mantiene despierto el procesador, para saber quién calla al teléfono (30 dic 2026, emergencia declarada por Richard) — todos los países · Driver Android y servidor

- **Para qué:** C-ENTREGA-EN-BLOQUE dejó una pregunta sin probar: ¿el teléfono calla porque el procesador duerme, o porque el fabricante congela a Driver? Un candado de energía solo ayuda en lo primero. Dos grupos, el mismo día, lo dicen.
- **Comprobado leyendo el código:** conectado y esperando, nada nuestro impide que duerma. `Candado` se suelta al terminar cada ciclo, `Vigia.programar` está vacío y los dos relojes de `Latido` son un ejecutor propio que cuenta con un reloj que se para al dormir el procesador (no es un `Handler`; el efecto es el mismo). Lo único que toca desde fuera es el pulso de quince minutos y los avisos del servidor.
- **Está APAGADO en todas partes.** Lo enciende Gerencia con el sí de Richard, después de leer la regla de Google de abajo.

### La regla de Google Play (leída el 30 dic 2026)

- **Umbral:** «excessive when all of the partial wake locks, added together, run for 2 or more hours in a 24-hour period». Mala conducta: más del 5 % de las sesiones de la app en 28 días. https://developer.android.com/topic/performance/vitals/excessive-wakelock
- **¿Cuenta con un servicio en primer plano? SÍ.** Se mide «when the app is in the background or is running a foreground service». Solo se exceptúan los candados que crean las propias funciones de audio, de ubicación y de transferencia pedida por el usuario. El nuestro se toma a mano: **no está exceptuado** aunque el servicio sea de ubicación. No cuenta con el teléfono cargando ni con la pantalla encendida.
- **Qué hace Google si se pasa:** desde el 1 de marzo de 2026, puede sacar la app de las recomendaciones y poner un aviso en su ficha. https://developer.android.com/blog/posts/battery-technical-quality-enforcement-is-here-how-to-optimize-common-wake-lock-use-cases
- **Además lo desaconseja para esto mismo:** al pedir la ubicación, el sistema despierta el teléfono en cada entrega, y un candado continuo es redundante. https://developer.android.com/develop/background-work/background-tasks/awake/wakelock/identify-wls#location
- **Una página de ayuda de Play no está al día** (habla de tres horas, de beta y de que no baja la visibilidad): https://support.google.com/googleplay/android-developer/answer/9844486 . Mandan las otras dos, más nuevas.
- **Efecto sobre nosotros [INFERIDO]:** todo conductor del grupo que pase dos horas conectado, sin cargar y con la pantalla apagada, es una sesión excesiva. A mitad y mitad y con todas las marcas se pasa casi seguro del 5 %. La cuenta es de 28 días: un experimento de uno o dos días pesa mucho menos, pero no desaparece al apagarlo. Lo prudente es una o dos marcas, pocos días y mirar Android vitals (candado `divoox:despierto`) cada día.

### Qué se hizo

- **Servidor** (`despiertoRastreo.ts`): ajuste `despierto_rastreo` en `config`. La respuesta de la posición (punto y lote) lleva `despierto: { si, marcas }`. El grupo sale del id de la persona y no cambia. Apagado o ilegible, la respuesta es la de siempre. El ajuste viaja cada dos minutos, por servidor, como una columna más de la consulta de la zona en `miFicha`: ni una llamada ni una sentencia de más, tampoco recién arrancado (C-MENOS-LLAMADAS), y cero escrituras.
- **Driver** (`ModoDespierto.kt` decide, `Candado.retener` toma): candado con nombre propio, vence solo a los noventa segundos y lo renueva el reloj de envío de treinta. Se suelta al apagarlo el servidor, al desconectarse, al cerrar sesión, al parar el servicio, si Android quita el primer plano o con quince minutos sin respuesta. Una respuesta que llega después de parar no lo vuelve a tomar.
- **Un fallo del experimento no toca los envíos:** la respuesta y la renovación van protegidas y dejan `despierto_fallo` en el registro; en el reloj, la posición entra en la fila antes de renovar. Lo que queda en el disco al desconectarse (solo la suma de batería) sigue con su dueño: `LibretaGuardada.kt`.
- **Registro, sin columnas nuevas:**
  - corte: dentro de `antes`, `prueba` (`despierto` o `control`), `cargando` y `bateria`; dentro de `antes.durante`, `silencioS`, `dormidoS`, `atrasoS` y ahora `retenidoS` (lo que el candado estuvo tomado en ese corte), `esperaS` y `esperaPct` (espera libre y sin cargar desde el corte anterior, y puntos de batería que gastó). `v_cargando` y `v_bateria` ya existían.
  - conexión: el grupo va pegado al motor (`nuevo_despierto`, `nuevo_control`), porque esa tabla no tiene dónde más. Mientras esté encendido, las consultas de conexiones del motor nuevo usan `motor LIKE 'nuevo%'`.

### Cómo encender, apagar y leer

- Encender: `PUT /datos/admin/despierto-rastreo` con `{"modo":"grupo","porcentaje":50,"marcas":["HONOR"]}`. Sin `marcas`, todas. Apagar: `{"modo":"apagado"}`. Llega con la siguiente respuesta de cada teléfono: unos cinco minutos, con internet; sin internet se suelta solo a los quince.
- Necesita una Driver que lo entienda. Las anteriores lo ignoran.
- Batería por hora de espera de cada grupo:
  `SELECT json_extract(antes,'$.prueba') grupo, 3600.0*SUM(json_extract(antes,'$.durante.esperaPct'))/SUM(json_extract(antes,'$.durante.esperaS')) pct_hora FROM ubicacion_cortes WHERE json_extract(antes,'$.durante.esperaS')>0 GROUP BY 1`
- Cortes por hora: los cortes de cada `prueba` entre las horas de las conexiones de su `motor`.
- **Si el grupo despierto se corta mucho menos, y `dormidoS` baja a cero:** era el procesador dormido. **Si se corta igual, con `dormidoS` en cero y `silencioS` largo:** el fabricante congela el proceso y ningún candado sirve.
- **Límites:** la batería solo llega con un corte, y quien nunca se corta no la manda. Una conexión que no se cerró bien queda como `nuevo`, sin grupo. La batería es la del teléfono entero, no la de Driver: vale la diferencia entre grupos.
- **Cómo comprobar:** `bash scripts/rastreo-nativo/casos-kotlin.sh --todo` y `npx vitest run --coverage=false apps/servidor/src/despiertoRastreo.test.ts apps/servidor/src/bitacoraCortes.test.ts apps/servidor/src/motorRastreo.test.ts packages/compartido/src/rastreoNativoManifiesto.test.ts`.
- **Vistas en ROJO, una por una:** sin el campo se enciende; el grupo de comparación también retiene; sin mirar la marca; sin vencer por silencio; sin mirar el primer plano; parar no es definitivo; el latido no lo dice; la batería se cuenta dos veces o mientras carga; lee el ajuste en cada posición; un valor ilegible enciende; apagado y lo dice; no llega a los estados; el lote no lo dice; corte o conexión sin grupo; un fallo del experimento traba la cola, el latido, la renovación o la parada; lo guardado lo lee otra persona o conserva los cortes al desconectarse.
- **Qué NO tocar:** no encenderlo sin el sí de Richard; no dejarlo como solución (es una medida); no tomarlo sin vencimiento ni desde otra pieza; no leer el ajuste en cada posición ni en una consulta aparte, ni calentar su memoria en una prueba para que quepa en el tope; no guardar la memoria con la base de la petición (es una envoltura nueva cada vez: va con `baseReal`); no quitar la hora del valor guardado (la réplica a los estados perdería el apagado).
- **Sin medir:** ningún teléfono lo ha corrido.
