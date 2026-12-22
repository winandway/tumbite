# Voz de bienvenida y despedida al pasajero: cómo lo hace el mercado (22 dic 2026)

Pedido (vía Gerencia): en Divoox Driver (Expo / React Native, `expo-audio`) reproducir en el celular del conductor una voz de marca pregrabada que saluda al pasajero por su nombre al iniciar el viaje y lo despide al terminar, con interruptor en Configuración, botón de bocina en la pantalla del viaje y bajada de volumen de la música de otras apps mientras habla.

Países: todos (el texto se graba en español y en inglés; el inglés usa ejemplos de EE. UU.).

## Referencia y evidencia (con sus límites)

### Evidencia ejecutada con REA

- **[REA]** Dos páginas públicas abiertas como visitante en un Chrome sin cuenta (perfil temporal) e inspeccionadas con `inspect_web_page` (solo lectura, sin ejecutar JavaScript ni navegar):
  1. Documentación oficial de Android, «Manage audio focus» (se cargó la versión en español). evidence_id `ev_736c051339fc372807a87de1770d8123392f5411d2dc347ca17232d7e3604f98`.
  2. waymo.com/rides (la página de Waymo One redirige ahí). evidence_id `ev_b00cb4c7af9e377a891743333a59c279a92da36ab4cbb7d9ddaaf27fc425a0a9`.
  3. Captura de pantalla de waymo.com/rides con `capture_web_screenshot`. evidence_id `ev_ded273b3fb5357f43806bc8ef1c5f026e45c4747d172925c91656a22ba017646`.
- **Paquete exportado:** `docs/investigaciones-rea/evidencia-rea-2026-12-22-voz-bienvenida.json` (3 registros).
  **sha256 del paquete: `02eacb77dbc9d5883ec0e568bf246cb190dfe198af872293a94fd722d0ff6dac`**
- **Límite:** la cobertura de las dos inspecciones salió «policy_filtered» (filtrada por la política de REA), no completa. REA confirma que el texto de la página de Android contiene las constantes citadas abajo; no prueba nada de lo que Waymo hace dentro del carro.
- Se usó una sola ejecución de REA por página. Apple (developer.apple.com) no se pudo inspeccionar con REA: es una página que se arma con JavaScript y la lectura de texto salió vacía.

### Hallazgos por tema

**1. Enfoque de audio en Android (estándar para avisos cortos hablados)**

- **[REA] / [DOC]** Android permite pedir el foco con `AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK` cuando la app va a sonar poco tiempo y está bien que la otra siga sonando más bajito. La página dice que es especialmente adecuado para apps que usan el audio de forma intermitente, como las indicaciones de manejo habladas.
- **[REA] / [DOC]** Desde Android 8.0 el sistema baja solo el volumen de la otra app (ducking automático) cuando se pide `AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK`, y lo sube al soltar el foco. Esto no aplica si la otra app reproduce voz (`CONTENT_TYPE_SPEECH`), por ejemplo un pódcast hablado o las indicaciones de otra app de navegación: ahí la otra app se pausa o se mezcla, no se garantiza el bajado.
- **[REA] / [DOC]** Hay que declarar el tipo de audio (`CONTENT_TYPE_SPEECH`) y soltar el foco al terminar (`abandonAudioFocus`).
- **[REA] / [DOC]** Si la app apunta a Android 15 (nivel 35) o superior, solo puede pedir foco de audio si está al frente o corre un servicio en primer plano; si no, el pedido falla. Consecuencia para nosotros: la voz solo es fiable con la app abierta al frente o con el servicio de ubicación del viaje activo.

**2. Apple (iOS)**

- **[NV en la página]** No pude leer la página oficial de `AVAudioSession.CategoryOptions.duckOthers` (se arma con JavaScript). No hay evidencia propia de su texto.
- **[INF]** Por conocimiento general del API, `.duckOthers` baja el volumen de otras apps mientras la nuestra suena, y se desactiva la sesión con `.notifyOthersOnDeactivation` para que la otra suba de nuevo. Debe verificarse con el compilador y en un iPhone real antes de darlo por hecho. Pendiente: leer la página con otra vía (por ejemplo el repositorio de documentación de Apple) antes de construir la parte de iOS.

**3. Waymo: saludo por nombre**

- **[OBS]** La página pública de Waymo One dice que la app avisa cuando el carro está listo, que dos letras elegidas por el pasajero aparecen en el carro al recogerlo, y que se puede poner música o pódcast desde la pantalla del carro o el celular. No menciona saludo por nombre ni modo silencioso.
- **[OBS]** Prensa (TechCrunch, dic 2025 y ene 2026) reporta: saludos de un asistente de Gemini dentro del carro, escogidos de una lista aprobada y personalizados con el nombre de pila del pasajero, y un saludo «Oh hi» con el nombre en el modelo nuevo Ojai. Salen de un texto interno hallado por una investigadora externa en el código de la app y de notas de prensa; Waymo dijo no tener detalles que dar. **Es reporte de terceros, no documentación de Waymo.**
- **[INF]** El patrón de Waymo, si es cierto: saludos de una lista cerrada (no generados al vuelo) y el nombre de pila. Coincide con nuestro diseño de audios pregrabados.
- **[NV]** Qué dice Waymo al llegar al destino: no encontré texto público que lo confirme.

**4. Uber, Lyft y otros**

- **[DOC]** Uber: el pasajero puede indicar «Quiet preferred» o «Happy to chat» en las preferencias del viaje (empezó en Uber Black y se extendió a Comfort). Fuente: prensa de 2019 y páginas de Uber. Lección: los pasajeros esperan poder pedir silencio.
- **[DOC]** Uber (blog de voz en la app del conductor): el conductor puede usar la voz para preguntar, llamar o escribir al pasajero. El artículo no dice que sea manos libres ni que hable por altavoz al pasajero; presenta la voz como «menos toques», no cero toques.
- **[DOC]** Uber muestra en pantalla (no con audio) un recordatorio de «cuidado con el tráfico cruzado» al acercarse a ciertos cruces.
- **[NV]** No encontré ninguna documentación pública de Uber, Lyft, Bolt, DiDi ni Cabify donde la app del conductor salude o despida al pasajero por su nombre con voz. Tampoco encontré estudios independientes sobre distracción por avisos de voz en apps de transporte.
- **[INF]** Nadie del mercado público lo hace en la app del conductor: es diferenciador de marca, no un estándar copiado. Eso obliga a que sea opcional y apagable.

**5. Seguridad del conductor**

- **[DOC]** Android: las indicaciones de manejo habladas son el caso típico de aviso corto con ducking.
- **[INF]** Principios de diseño (no vienen de un estudio): frases cortas, dirigidas al pasajero, que no pidan al conductor mirar la pantalla ni tocar nada; solo en momentos en que el carro está detenido o a punto de iniciar/terminar.
- **[NV]** No hay evidencia pública que respalde avisos a mitad de viaje; sin ella no se agregan.

## Diagrama (texto)

```
Viaje aceptado -> conductor llega -> [Iniciar viaje con código / PIN]
                                          |
                      ¿Voz activada en Configuración? -- no --> silencio
                                          | sí
                      ¿Nombre de pila válido en la lista? -- no --> saludo sin nombre
                                          | sí
           Pedir foco de audio transitorio con bajada (Android) / .duckOthers (iOS)
                                          |
        Reproducir audio pregrabado "Hola, <nombre>. Te damos la bienvenida a Divoox..."
                                          |
                  Soltar foco (la música vuelve a su volumen)
                                          |
     ... viaje en curso (sin avisos de voz) ... bocina en pantalla = repetir saludo
                                          |
            [Terminar viaje] -> mismo ciclo con la despedida ("Llegamos a tu destino... Hasta pronto, <nombre>")
```

## Comparación con Divoox

| Tema                         | Mercado                                                                                 | Divoox (propuesta)                                                                                    |
| ---------------------------- | --------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Saludo por nombre            | Waymo, reportado por prensa, con lista aprobada y nombre de pila [OBS]                  | Audios pregrabados con nombre de pila de una lista; sin nombre si no está en la lista                 |
| Voz en app del conductor     | Uber: voz para el conductor, no para el pasajero [DOC]; nadie documenta lo nuestro [NV] | Voz hacia el pasajero, solo inicio y fin                                                              |
| Silencio del pasajero        | Uber «Quiet preferred» [DOC]                                                            | Interruptor del conductor + bocina en el viaje; pendiente decidir si el pasajero puede pedir silencio |
| Bajar la música              | Android foco transitorio con bajada [DOC]                                               | Mismo estándar; iOS `.duckOthers` por verificar [INF]                                                 |
| Llamadas a servicios en vivo | Waymo usa asistente generativo, aún sin lanzar [OBS]                                    | Ninguna: todo pregrabado, sin red ni costo por uso                                                    |

## Decisión (confirmada, con riesgos)

1. Audios pregrabados una sola vez, sin llamadas en vivo: **confirmado**; coincide con la lista cerrada de Waymo y evita fallos sin red.
2. Nombre de pila solo si está en la lista y fórmulas neutras («Te damos la bienvenida»): **confirmado**; nada de «asistente virtual».
3. Voz solo al iniciar y al terminar, sin aviso a mitad de viaje: **confirmado**; la evidencia no respalda otra cosa.
4. Ducking transitorio: **confirmado en Android** (`AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK`, tipo voz, soltar al terminar). iOS pendiente de verificar en un iPhone real.
5. Interruptor del conductor en la cuenta y bocina en el viaje: **confirmado**.

**Riesgos:**

- Android 15 en adelante: sin la app al frente ni servicio en primer plano el pedido de foco falla; al iniciar o terminar el viaje la app debe estar abierta o con el servicio activo, y si falla se omite en silencio, nunca se reintenta con ruido.
- Si el pasajero escucha un pódcast o una app de navegación (voz), la bajada automática no aplica; puede pausarla o mezclarse.
- Nadie del mercado lo hace en la app del conductor: se recomienda un aviso al pasajero o una opción de silencio antes de generalizarlo (decisión de producto de Richard, no se asume).
- Pronunciación de nombres poco comunes o largos: lista de nombres y recorte de apodos.

## Pruebas de aceptación

1. Con la voz apagada en Configuración, no suena nada en inicio ni fin del viaje.
2. Con nombre en la lista suena el saludo con el nombre; sin nombre o fuera de la lista suena el saludo sin nombre.
3. Mientras suena, la música de otra app (Spotify o YouTube Music) baja y vuelve a su volumen al terminar; probado en Android y en iPhone reales.
4. El pedido de foco no se rechaza con Android 15 con la app al frente; si falla, el viaje sigue sin error visible.
5. Cada audio dura pocos segundos, sin pedir mirar la pantalla; revisión del texto por palabras prohibidas («asistente virtual», «IA», «bot»).
6. La bocina repite solo el audio del momento actual (saludo antes de empezar, despedida al terminar); no hay avisos a mitad de viaje.
7. Sin conexión y sin llamadas a ElevenLabs en tiempo de ejecución (prueba con red apagada).
8. Prueba en rojo: reintroducir una llamada de red o un aviso a mitad de viaje y que la prueba falle.

## Fuentes

- https://developer.android.com/media/optimize/audio-focus (versión en español inspeccionada con REA)
- https://developer.apple.com/documentation/avfaudio/avaudiosession/categoryoptions-swift.struct/duckothers (no legible; ver límite)
- https://waymo.com/rides/ (inspeccionada con REA; antes https://waymo.com/waymo-one/)
- https://techcrunch.com/2025/12/24/waymo-is-testing-gemini-as-an-in-car-ai-assistant-in-its-robotaxis
- https://techcrunch.com/2019/05/14/uber-quiet-ride/
- https://www.uber.com/us/en/blog/voice-in-the-driver-app/
- https://www.uber.com/newsroom/safety-in-the-drivers-seat/
- https://support.google.com/waymo/answer/9190838 (no trae información de saludo)
