# Ficha: Camila escucha las notas de voz de WhatsApp (percepción multimodal, sección 4)

- **Fecha:** 26 de diciembre de 2026. **Aplica a:** todos los países.
- **Quién pidió:** Richard, encargo maestro de Camila del 26 dic 2026, sección 4: «Camila no está pudiendo
  escuchar los audios».
- **Evidencia REA:** `evidencia-rea-2026-12-26-camila-audios.json.gz` (90 capturas de páginas públicas,
  como visitante). sha256 `8e1e8cc19ff36772a3dbadc0e8cfa7a95b36e10547dbce9425b8111b170f8403`.
- **Datos completos, con la URL y la captura de cada cifra:** `2026-12-26-camila-audios-DATOS.md`.
- **Etiquetas:** [REA] captura del paquete. [OBS] medido en nuestro código o base. [DOC] leído sin
  captura. [INF] inferencia. [NV] no verificado.
- **Límite respetado:** ninguna cuenta creada, ninguna API de pago llamada, nada descompilado.

## 1. La verdad de hoy [OBS]

Código de `origin/main` (275ad199e9d) y base de producción en solo lectura, últimos 30 días.

| Qué llegó por WhatsApp      | Mensajes | Personas | Qué entiende Camila                                                   |
| --------------------------- | -------- | -------- | --------------------------------------------------------------------- |
| Audios                      | 31       | 25       | Nada. Ninguno se bajó ni se transcribió                               |
| Fotos                       | 114      | 43       | 52 eran papeles pedidos por ella (funciona). Las de soporte no las ve |
| Documentos                  | 3        | 3        | Nada, salvo el PDF pedido para verificación                           |
| Videos                      | 2        | 2        | Nada                                                                  |
| «Algo que no se puede leer» | 56       | 36       | Nada (tipos que el servidor no reconoce)                              |

De los 31 audios: a 15 se les contestó «por aquí no podemos escuchar audios»; 7 recibieron una respuesta
del modelo a ciegas; 5 no recibieron nada en una hora; 4 fueron a otros avisos. Con las fotos de soporte
hay evidencia de una respuesta inventada («Gracias por la captura… lo que me muestras es…») sin haber
abierto la imagen. El detalle está en la nota de Gerencia `camila-percepcion-verdad-de-hoy-26dic.md`.

## 2. Cómo lo hacen los grandes

| Plataforma   | Nota de voz de WhatsApp                 | Si no entiende                  |
| ------------ | --------------------------------------- | ------------------------------- |
| Intercom Fin | La transcribe sola [REA ev_af1d5f51]    | Pasa a una persona              |
| respond.io   | La transcribe sola [REA ev_92580ffc]    | Pide por escrito el dato clave  |
| Wati         | La transcribe [REA ev_7f30174a]         | Depende del acento y la calidad |
| Gorgias      | No: solo lee imágenes [REA ev_921f38b4] | Pasa al equipo                  |

Meta (documentación oficial) [REA ev_68df29ca, ev_9f031807]: la nota de voz llega como `audio/ogg;
codecs=opus`, mono, con `voice: true`; admite además aac, amr, mp3 y m4a; hasta 16 MB; la dirección de
descarga vale 5 minutos y el identificador 7 días.

**Estándar que se copia [INF]:** transcribir sola, mostrar el texto al equipo junto al audio, preguntar
solo el dato dudoso y pasar a una persona si sigue sin entenderse.

## 3. Opciones para transcribir (precio leído hoy en la página oficial)

| Opción                           | USD por minuto           | OGG/Opus directo    | Marca lo dudoso     | Prepago                           | Entrena con el audio      | Error en español (audio limpio) |
| -------------------------------- | ------------------------ | ------------------- | ------------------- | --------------------------------- | ------------------------- | ------------------------------- |
| OpenAI `gpt-transcribe`          | 0,0045 [REA ev_78a02928] | Sí, hasta 25 MB     | Sí, por ficha       | Sí (apagar la recarga automática) | No; no guarda el audio    | 2,74 %                          |
| DeepInfra Whisper large-v3-turbo | 0,0002 [REA ev_2b8a767b] | No documentado [NV] | No documentado [NV] | Sí                                | No                        | 3,85 %                          |
| ElevenLabs Scribe                | 0,0033 [REA ev_f19df901] | Sí                  | Sí, por palabra     | Sí                                | Sí por defecto (se apaga) | 2,32 % (v2)                     |
| Cloudflare Whisper turbo         | 0,0005 [REA ev_97d67cc2] | No listado [NV]     | Sí, por tramo       | No: pospago                       | No                        | 3,85 %                          |
| Deepgram Nova-3                  | 0,0043 a 0,0052          | Sí                  | [NV]                | Créditos                          | Sí por defecto            | [NV]                            |
| AssemblyAI                       | 0,0025 a 0,0035          | Sí                  | [NV]                | [NV]                              | Según contrato            | 2,24 %                          |
| Groq Whisper                     | 0,0007 a 0,0019          | Sí                  | Sí, por tramo       | No: pospago                       | [NV]                      | 3,35 a 3,85 %                   |

El error en español sale de la tabla pública Open ASR Leaderboard (FLEURS, Common Voice, MLS) [REA
ev_1de8b7c8]. **Nadie publica una medición con español de Venezuela, ruido de calle y jerga: eso está
sin medir y solo se mide con audios reales, ya encendido.**

### Código abierto, corrido por nosotros

| Modelo                                | Licencia                            | Español |
| ------------------------------------- | ----------------------------------- | ------- |
| Whisper large-v3-turbo / large-v3     | MIT / Apache-2.0                    | Sí      |
| faster-whisper, whisper.cpp (motores) | MIT                                 | —       |
| NVIDIA Parakeet v3, Canary v2         | CC-BY-4.0                           | Sí      |
| Voxtral Mini abierto                  | Apache-2.0 (pide GPU)               | Sí      |
| Meta MMS, SeamlessM4T                 | CC-BY-NC: no comercial, descartados | —       |

El servidor de Divoox es un Worker: no puede correr un modelo de voz. Haría falta un contenedor aparte
(Cloudflare Containers, desde 5 USD al mes [REA ev_ec212448]), con arranque lento y mantenimiento
nuestro. Con el volumen de hoy la API cuesta centavos: **no compensa todavía** [INF]. Se vuelve a mirar
si el volumen pasa de unas 20 horas de audio al mes.

## 4. Recomendación y costo

**Motor principal: OpenAI `gpt-transcribe`.** Es el único que hoy cumple todo por escrito: recibe el OGG
de WhatsApp sin convertir, dice qué tan seguro está de cada parte (para preguntar solo lo dudoso), no
guarda ni entrena con el audio, es prepago y su proveedor ya está en la lista cerrada que Gerencia aprobó
hoy. **Motor económico de reserva: Whisper turbo en DeepInfra** (también de la lista aprobada), que no se
enciende sin probarlo antes con los audios sintéticos, porque su documentación no promete OGG.

| Escenario                                    | Minutos al mes | Principal (0,0045)          | Reserva (0,0002) |
| -------------------------------------------- | -------------- | --------------------------- | ---------------- |
| Hoy: 31 audios, suponiendo 45 s cada uno     | 23             | 0,10 USD                    | 0,005 USD        |
| Diez veces más                               | 230            | 1,04 USD                    | 0,05 USD         |
| Cien veces más                               | 2.300          | 10,35 USD                   | 0,46 USD         |
| Techo que no se puede pasar (tope en código) | —              | 15 USD (50 centavos al día) | igual            |

La duración real de los audios no se conoce (nunca se bajaron): los 45 segundos son un supuesto. La
versión construida mide la duración de cada audio aunque el motor esté apagado; con una semana en
producción el supuesto se cambia por el número real.

**Lo que tiene que decidir y hacer Richard:** autorizar el motor, abrir (o cargar) la cuenta prepago con
el mínimo de 5 USD, apagar la recarga automática y pasar la llave una vez. Con 5 USD alcanza para más de
18 horas de audio.

## 5. Decisión de arquitectura

```
Aviso de Meta (audio) → identificar a la persona → ¿pidió solo personas? ─sí→ no sale a ningún motor
        ↓ no
Bajar de Meta con el token (dice por qué falla) → mirar los bytes (formato, peso, duración)
        ↓
¿Motor encendido y dentro del tope del día? ─no→ fila «apagado» o «tope» + frase honesta
        ↓ sí
Transcribir (glosario de Divoox como contexto) → idioma → tramos dudosos entre «[¿ ?]»
        ↓
El texto entra al hilo COMO EL MENSAJE de la persona → la ráfaga lo une con sus textos y capturas
        ↓
Camila contesta todo junto; pregunta solo por lo dudoso
```

- Una pieza: `apps/servidor/src/camila/percepcion/` (formato, motor, recorrido).
- El motor es intercambiable: lista cerrada `MOTORES_ESCUCHA`, elegido por ajuste del servidor. Sin
  ajuste la escucha está apagada; el motor elegido (sección 8) se enciende poniendo su nombre en el ajuste.
- Cada audio deja una fila en `camila_medios` con su estado: `transcrito`, `entendido_mal`, `sin_voz`,
  `no_transcribio`, `apagado`, `tope`, `muy_largo`, `grande`, `formato`, `no_descargo`, `sin_archivo`,
  `solo_personas`. De ahí se mide.
- El archivo de audio no se guarda. El equipo lo sigue abriendo desde el panel mientras Meta lo tenga.
- Topes en código: 50 centavos al día, 5 minutos por audio, 12 audios por persona al día, 5 MB.

## 6. Pruebas de aceptación

1. Un audio sintético en español entra al hilo como texto y Camila lo contesta sin pedir que lo escriba.
2. Lo mismo en inglés.
3. Audio y texto del mismo momento reciben una sola respuesta que usa los dos.
4. Un tramo dudoso va marcado y lo demás se usa.
5. Cada fallo deja su estado y su frase: no llegó, no se descargó, no se transcribió, se transcribió mal,
   sin voz, formato, muy largo, tope.
6. Sin motor encendido se dice la verdad y no se gasta nada.
7. Quien pidió atención solo por personas no tiene su audio en ningún motor.
8. En vivo: un audio real de prueba, enviado al WhatsApp de Divoox, que Camila entendió y contestó.

## 7. Lo que sigue en el mismo frente (por orden)

Imágenes de soporte por WhatsApp (capturas, errores, comprobantes: un comprobante nunca confirma dinero),
documentos PDF, y video (el audio del video se transcribe con el mismo motor; sacar fotogramas pide un
servicio que el Worker no tiene). Respuestas por voz: solo costo, en la sección 7 del archivo de datos;
no se construye sin el sí de Richard.

## 8. Motor de fábrica (agregado el 26 dic 2026, después de la recomendación de arriba)

La recomendación de las secciones anteriores se escribió antes de dos hechos del mismo día, y queda
superada por ellos:

- Richard autorizó: «autorizo romper el congelamiento de camila y de web para que Camila escuche audios y
  la política de privacidad lo diga».
- Gerencia decidió usar el mismo proveedor que ya contesta el texto de Camila, con su misma llave prepago,
  para no abrir otra cuenta.

Se comprobó en la documentación pública de ese proveedor que ofrece transcripción de voz [DOC]:

- Fuente: `https://api-docs.deepseek.com/guides/asr/` y `https://api-docs.deepseek.com/api/asr/`, y la
  tabla «Speech Pricing» de `https://api-docs.deepseek.com/quick_start/pricing/`. Leídas el 26 dic 2026.
- Ruta: `POST https://api.deepseek.com/v1/tools/asr`, multipart con un solo campo `file`. Responde
  `request_id`, `text` y `duration_ms`.
- Formatos: WAV PCM de 16 bits u Ogg Opus (la nota de voz de WhatsApp), detectado por el contenido.
- Límites: 8 MiB y 120 segundos por audio; 50 pedidos a la vez por cuenta.
- Idiomas: detecta solo; español e inglés incluidos. No hay parámetro de idioma ni de contexto.
- Precio: 0,116 USD por hora de audio a precio de lista (0,058 con una rebaja temporal), cobrado por
  segundo, del mismo saldo prepago. En código se cuenta el precio de lista.
- [OBS] Sin llave, la ruta responde 401, igual que la de texto: existe.

Límites frente a los otros dos motores de la lista, dichos de frente:

- No devuelve confianza: con él no se pueden marcar los fragmentos dudosos.
- No recibe el glosario de palabras de Divoox.
- No acepta MP3, M4A ni audios de más de dos minutos.
- [NV] Su calidad en español de Venezuela y con ruido de calle no está medida, y nunca se ha llamado de
  verdad desde nuestro servidor. La primera llamada real es la prueba en vivo.
- [NV] Cuánto tarda en responder. El servidor espera como mucho veinticinco segundos.

Límite conocido que queda abierto: si la transcripción tarda más que la espera con la que Camila junta
los mensajes seguidos (ocho segundos), un texto mandado justo después del audio puede recibir su propia
respuesta antes que el audio. Dos respuestas es mejor que cortar un audio largo; quitarlo del todo pide
guardar el mensaje del audio antes de transcribirlo, que toca el corazón del hilo.

## 9. El aviso no espera al audio (27 dic 2026)

- [DOC] Cloudflare, límites y contexto de los Workers: mientras quien llama sigue conectado no hay límite de duración; si se desconecta, el trabajo se puede cancelar, y `waitUntil` da hasta 30 segundos después de responder o de la desconexión.
- [OBS] Producción, solo lectura, siete días: de 579 respuestas de Camila dentro de diez minutos, 564 salieron en 30 segundos o menos, 13 entre 31 y 37, una en 47 y una en 551. El que avisa esperó 47 segundos al menos una vez.
- [NV] Cuánto espera Meta antes de cortar, y cuánto tarda el motor de escucha con un audio real.
- Decisión: dos pasos que caben en 30 segundos, reserva con vencimiento y el reloj como respaldo. Detalle en el candado C-CAMILA-AUDIO-SIN-ESPERA.
