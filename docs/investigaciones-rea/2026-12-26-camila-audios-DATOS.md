# Notas de voz de WhatsApp para Camila: borrador de datos (26 dic 2026)

Aplica a: todos los países. No es la ficha final. No se programó nada ni se llamó ninguna API de pago.

Paquete de evidencia: `evidencia-rea-2026-12-26-camila-audios.json.gz` (90 capturas). sha256 `8e1e8cc19ff36772a3dbadc0e8cfa7a95b36e10547dbce9425b8111b170f8403`.

Etiquetas: [REA] captura en el paquete (id corto; el completo está al final). [DOC] leído sin paquete. [INF] inferencia. [NV] no verificado. «s/v» = precio no leído hoy.

**Sin medición propia:** nada de esto se probó con audios reales, ni en español de Venezuela con ruido.

## 1. Lo que cambia la decisión

- DeepInfra documenta solo `mp3` y `wav` en su guía de voz a texto. OGG/Opus no está prometido. [REA ev_a8452a83047b0453] https://docs.deepinfra.com/apis/speech y [DOC] https://docs.deepinfra.com/tutorials/whisper.md
- OpenAI retira `whisper-1` y `gpt-4o-*-transcribe` el 26 feb 2027. El vigente es `gpt-transcribe`. [REA ev_fdc791aabe9029a3]
- OpenAI retira `tts-1`, `tts-1-hd` y `gpt-4o-mini-tts` el 6 ene 2027. [REA ev_cea35e0466441613]
- Mistral: la versión 2 de Voxtral Transcribe (0.003) está retirada desde el 31 oct 2026. [REA ev_176658a9e7576e95]
- Cloudflare da la confianza por segmento, no por palabra. [DOC]

## 2. Voz a texto: precio y formato

| Opción                                                             | USD por minuto (frase de la página)                                      | OGG/Opus directo                                              | Tope por archivo                                | URL y evidencia                                                                                                                                                                                        |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------ | ------------------------------------------------------------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| OpenAI gpt-transcribe                                              | 0.0045 («Per minute Price $0.0045»)                                      | Sí (ogg en la lista)                                          | 25 MB                                           | https://developers.openai.com/api/docs/models/gpt-transcribe [REA ev_78a029285b416885]; formatos https://developers.openai.com/api/docs/guides/speech-to-text [REA ev_fdc791aabe9029a3]                |
| OpenAI whisper-1 (se retira)                                       | 0.006                                                                    | Sí                                                            | 25 MB                                           | https://developers.openai.com/api/docs/models/whisper-1 [REA ev_e141eb673213d8c6]                                                                                                                      |
| DeepInfra whisper-large-v3-turbo                                   | 0.00020 («$0.00020 / minute»)                                            | No documentado [NV]                                           | s/v [NV]                                        | https://deepinfra.com/openai/whisper-large-v3-turbo [REA ev_2b8a767bfafa3fa1]                                                                                                                          |
| DeepInfra whisper-large-v3                                         | 0.00045                                                                  | No documentado [NV]                                           | [NV]                                            | https://deepinfra.com/openai/whisper-large-v3 [REA ev_49eee3c16212e46f]                                                                                                                                |
| DeepInfra otros: Qwen3-ASR 1.7B / Nemotron 3.5 30B / Voxtral Small | 0.00045 / 0.00200 / 0.00300                                              | [NV]                                                          | [NV]                                            | https://deepinfra.com/models/automatic-speech-recognition [REA ev_e689967a0a18e219]                                                                                                                    |
| Cloudflare @cf/openai/whisper-large-v3-turbo                       | 0.000513 en la ficha del modelo; 0.0005 en precios («per audio minute»)  | Entrada en base64 o cuerpo binario; formatos no listados [NV] | [NV]; su tutorial parte en trozos de 1 MB [DOC] | https://developers.cloudflare.com/workers-ai/models/whisper-large-v3-turbo/ [REA ev_aaf869141b6773a5]; https://developers.cloudflare.com/workers-ai/platform/pricing/ [REA ev_97d67cc2642275f9]        |
| Cloudflare nova-3                                                  | 0.0052 (websocket 0.0092)                                                | [NV]                                                          | [NV]                                            | misma página de precios                                                                                                                                                                                |
| ElevenLabs Scribe v3 / v2                                          | 0.0033 («$0.20 Price per hour»; v3 marcado «New»)                        | Sí («OGG, MP3, OPUS...»)                                      | 5 GB / 15 h                                     | https://elevenlabs.io/pricing/api [REA ev_f19df9010e2aaba9]; https://elevenlabs.io/docs/overview/capabilities/speech-to-text [REA ev_522e361e506f6827]                                                 |
| Deepgram Nova-3 pregrabado                                         | 0.0043 un idioma; 0.0052 multilingüe; términos propios +0.0013           | Sí (Ogg, Opus)                                                | [NV]                                            | https://deepgram.com/pricing [DOC, datos estructurados de la página]; https://developers.deepgram.com/docs/supported-audio-formats [REA ev_032e68cc83e97c84]                                           |
| AssemblyAI STT-3.7 / Universal-2                                   | 0.0035 («$0.21 /hr») / 0.0025 («$0.15 /hr»)                              | Sí (.ogg, .opus)                                              | [NV]                                            | https://www.assemblyai.com/pricing [REA ev_e1046be8f195f43d]; formatos [REA ev_07df3d0dacf06ca4]                                                                                                       |
| Mistral Voxtral Mini Transcribe 3.1 (vista previa)                 | 0.0035                                                                   | [NV] para 3.1 (la versión 2 aceptaba .ogg hasta 1 GB)         | [NV]                                            | https://docs.mistral.ai/models/voxtral-mini-transcribe-3-1 [DOC, precio en el código de la página; REA ev_d4b80732ff982bd9]; v2 https://mistral.ai/news/voxtral-transcribe-2 [REA ev_0d0742c63b501e45] |
| Groq whisper-large-v3 / turbo                                      | 0.00185 («$0.111» por hora) / 0.00067 («$0.04»)                          | Sí                                                            | 25 MB gratis, 100 MB dev; mínimo facturado 10 s | https://groq.com/pricing [REA ev_b321bb159f0d2429]; https://console.groq.com/docs/speech-to-text [REA ev_07ba7c18286e8b7e]                                                                             |
| Together Whisper large-v3                                          | s/v (un blog de jul 2025 decía 0.0015; la página de precios no lo lista) | [NV]                                                          | [NV]                                            | https://www.together.ai/blog/speech-to-text-whisper-apis [REA ev_f6264f025dc0924e]                                                                                                                     |
| Fireworks Whisper                                                  | s/v (la ficha del modelo responde «Not Found»)                           | [NV]                                                          | [NV]                                            | https://fireworks.ai/pricing [REA ev_2689a74a716b980a]                                                                                                                                                 |

Con unos 25 minutos al mes [INF, precio por minuto x 25]: DeepInfra turbo 0.005; Cloudflare 0.013; Groq 0.017 a 0.046 (más el mínimo de 10 s); ElevenLabs 0.08; AssemblyAI 0.06 a 0.09; Mistral 0.09; Deepgram 0.11 a 0.16; OpenAI 0.11 USD.

## 3. Señales para marcar fragmentos dudosos y vocabulario propio

| Opción                | Idioma detectado              | Tiempos                                            | Confianza                                                          | Términos propios                                                  | Evidencia                                                                                                                        |
| --------------------- | ----------------------------- | -------------------------------------------------- | ------------------------------------------------------------------ | ----------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| OpenAI gpt-transcribe | Sí (`languages`)              | No (solo whisper-1, que se retira)                 | logprobs por token con `response_format=json`; no por palabra      | `prompt`, `keywords` (son pistas), `languages`                    | [REA ev_ea497333a4b57b89] https://developers.openai.com/api/reference/resources/audio/subresources/transcriptions/methods/create |
| DeepInfra Whisper     | Sí (`language` en el ejemplo) | segmento; palabra por la API compatible con OpenAI | no documentada [NV]                                                | `prompt`, `language`                                              | [REA ev_a7c5827458209ea5] https://docs.deepinfra.com/api-reference/audio/openai-audio-transcriptions ; [REA ev_0891ca54749e0b8b] |
| Cloudflare Whisper    | Sí, con probabilidad          | segmento y palabra                                 | por segmento: `avg_logprob`, `no_speech_prob`, `compression_ratio` | `initial_prompt`, `prefix`, `vad_filter`                          | [DOC] https://developers.cloudflare.com/workers-ai/models/whisper-large-v3-turbo/schema-output.json y schema-input.json          |
| ElevenLabs Scribe     | Sí, con probabilidad          | palabra                                            | **por palabra** (`logprob`)                                        | «keyterm» hasta 1000, con recargo (20 %)                          | [REA ev_d58bb34f25abc949] https://elevenlabs.io/docs/api-reference/speech-to-text/convert                                        |
| Groq Whisper          | Sí                            | segmento y palabra                                 | por segmento (`avg_logprob`, `no_speech_prob`)                     | `prompt` hasta 224 tokens                                         | [REA ev_07ba7c18286e8b7e]                                                                                                        |
| Deepgram Nova-3       | [NV]                          | [NV]                                               | [NV]                                                               | keyterms (de pago)                                                | [REA ev_77611553b785c162]                                                                                                        |
| AssemblyAI            | [NV]                          | palabra                                            | [NV]                                                               | keyterms                                                          | [REA ev_e1046be8f195f43d]                                                                                                        |
| Mistral Voxtral       | [NV]                          | segmento y palabra (v2: no junto con `language`)   | [NV]                                                               | «context biasing» hasta 100 términos, optimizado para inglés (v2) | [REA ev_190bea772aa755c0] https://docs.mistral.ai/studio-api/audio/speech_to_text/offline_transcription                          |

## 4. Prepago, entrenamiento, retención y país

| Proveedor  | Prepago                                                                                                                                               | Entrena con el audio                                           | Retención                                                                       | País / proceso                          | Evidencia                                                                                                                                                                                                                         |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- | ------------------------------------------------------------------------------- | --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| OpenAI     | Sí. La recarga automática viene **encendida**; se apaga. Los créditos vencen al año                                                                   | No, salvo que se acepte                                        | `/v1/audio/transcriptions`: sin retención                                       | EE. UU. [INF]                           | prepago [DOC] https://help.openai.com/en/articles/8264644 ; datos [REA ev_01f992bc2ab1d5fa] https://developers.openai.com/api/docs/guides/your-data                                                                               |
| DeepInfra  | Sí («add a card or pre-pay»; la otra modalidad factura al mes)                                                                                        | No (salvo modelos de Google o Anthropic)                       | no guarda en disco                                                              | EE. UU. (Delaware)                      | [REA ev_e56924277c0c128a] https://deepinfra.com/pricing ; [REA ev_95201360b8634368] https://docs.deepinfra.com/account/data-privacy ; [REA ev_775ca1ffd87b181c] https://deepinfra.com/privacy ; [DOC] https://deepinfra.com/terms |
| Cloudflare | No: plan de Workers pospago. 10 000 neuronas al día gratis (unos 214 min de turbo) [INF]; por encima exige plan de pago a USD 0.011 por 1000 neuronas | No                                                             | sin retención                                                                   | EE. UU. [INF]                           | [REA ev_97d67cc2642275f9]; [REA ev_33e105d9204336b2] https://developers.cloudflare.com/workers-ai/platform/data-usage/ ; plan [REA ev_b71f678a3b71ddb0]                                                                           |
| ElevenLabs | Sí («Pay As You Go: Prepay»); también suscripción con créditos. Plan actual de la cuenta: [NV]                                                        | **Sí por defecto** fuera de Enterprise; se apaga en «Data use» | cero retención solo Enterprise; voz no más de 3 años                            | EE. UU. (Nueva York)                    | [REA ev_f579f6098d0c940f] https://elevenlabs.io/docs/overview/administration/billing ; [REA ev_fe1c098d5c9381c1] ayuda sobre datos; [REA ev_46b219e746bb8134] https://elevenlabs.io/privacy-policy                                |
| Deepgram   | Créditos por adelantado en Growth; Pay as you go «bills against credits»; 200 USD gratis sin tarjeta. Recarga automática: [NV]                        | **Sí por defecto**; `mip_opt_out=true` por petición            | con exclusión, solo lo necesario para procesar                                  | proceso y guardado en EE. UU.           | [REA ev_a2a5bfa417d1245e]; [REA ev_57812ff05a59cd7e] https://developers.deepgram.com/trust-security/your-data ; [REA ev_7ae8f082846b460d]                                                                                         |
| AssemblyAI | «pay-as-you-go»; prepago [NV]                                                                                                                         | Puede, según contrato; hay exclusión                           | audio: borrado desde 24 h (máx. 48 h) o TTL; el texto queda hasta pedir borrado | EE. UU. por defecto [NV]; opción Europa | [REA ev_59e5c5d59fe40aac] https://www.assemblyai.com/docs/data-retention-and-model-training                                                                                                                                       |
| Mistral    | [NV]                                                                                                                                                  | [NV]                                                           | [NV]                                                                            | Francia [INF]                           | https://mistral.ai/pricing [REA ev_4a2a1bc074e31105]                                                                                                                                                                              |
| Groq       | **No: pospago** (cobro vencido por umbrales 1, 10, 100, 500, 1000 USD)                                                                                | [NV] sobre entrenamiento                                       | por defecto no retiene; puede registrar hasta 30 días, se puede excluir         | datos en EE. UU. (en Google Cloud)      | [REA ev_b94627aa30981c4c] https://console.groq.com/docs/billing-faqs ; [REA ev_7cadb12c452bbada] https://console.groq.com/docs/your-data                                                                                          |

Nota para las reglas del dueño: Groq guarda los datos en Google Cloud (almacenamiento, no modelos de Google). Aviso de OpenAI: el saldo prepago no corta al instante; el tope tiene que estar en nuestro código.

## 5. Calidad en español (fuentes públicas)

Open ASR Leaderboard, pestaña multilingüe, v1.21.0 (23-12-2026), columna Spanish: tasa de error, menor es mejor. https://hf-audio-open-asr-leaderboard.hf.space/ [REA ev_1de8b7c8428006ad]; cifras leídas de https://hf-audio-open-asr-leaderboard.hf.space/config [DOC]. La página cita FLEURS, Common Voice y MLS entre sus conjuntos; no hay audio de WhatsApp ni venezolano con ruido.

| Modelo                                    | Error en español (%) |
| ----------------------------------------- | -------------------- |
| cohere-transcribe-2.0 (mejor de la tabla) | 2.15                 |
| AssemblyAI STT-3.7                        | 2.24                 |
| ElevenLabs scribe_v2                      | 2.32                 |
| Voxtral Small 24B                         | 2.60                 |
| OpenAI gpt-transcribe                     | 2.74                 |
| Nemotron 3.5 Transcribe 30B               | 2.82                 |
| Canary-1b-v2                              | 3.23                 |
| Whisper large-v3                          | 3.35                 |
| Qwen3-ASR 1.7B                            | 3.70                 |
| Parakeet tdt 0.6b v3                      | 3.71                 |
| Whisper large-v3-turbo                    | 3.85                 |
| Voxtral Mini 3B                           | 3.91                 |
| SeamlessM4T v2 large                      | 3.98                 |
| Qwen3-ASR 0.6B                            | 5.72                 |

No aparecen en esa columna: Deepgram, Scribe v3, Voxtral Transcribe 3.1 [NV]. La diferencia entre modelos es de menos de dos puntos en audio limpio [INF]; con calle y jerga hay que medir con los audios reales (con permiso y sin llamar pagos sin el sí).

## 6. Código abierto

| Modelo o motor                | Licencia                                                                  | Español                 | URL y evidencia                                                                                                                              |
| ----------------------------- | ------------------------------------------------------------------------- | ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Whisper large-v3              | apache-2.0 en Hugging Face (no MIT ahí)                                   | Sí                      | https://huggingface.co/openai/whisper-large-v3 [REA ev_5a38423d1039c1dd]                                                                     |
| Whisper large-v3-turbo        | mit                                                                       | Sí                      | https://huggingface.co/openai/whisper-large-v3-turbo [REA ev_1912285c41ae5737]                                                               |
| faster-whisper                | MIT                                                                       | motor                   | https://github.com/SYSTRAN/faster-whisper [REA ev_9400793ed275b85e]                                                                          |
| whisper.cpp                   | MIT; modelo large unos 3.9 GB de memoria                                  | motor                   | https://github.com/ggml-org/whisper.cpp [REA ev_1348bb04c96c6b87]                                                                            |
| NVIDIA parakeet-tdt-0.6b-v3   | cc-by-4.0 (comercial sí, con atribución)                                  | Sí                      | https://huggingface.co/nvidia/parakeet-tdt-0.6b-v3 [REA ev_c74280872153a8d2]                                                                 |
| NVIDIA canary-1b-v2           | cc-by-4.0                                                                 | Sí                      | https://huggingface.co/nvidia/canary-1b-v2 [REA ev_cee6ffc5660ae07d]                                                                         |
| Meta MMS-1b-all               | cc-by-nc-4.0: **no comercial, descartado**                                | Sí [INF]                | https://huggingface.co/facebook/mms-1b-all [REA ev_6d7cae1a81fd8ffb]                                                                         |
| SeamlessM4T v2 large          | cc-by-nc-4.0: **no comercial, descartado**                                | Sí                      | https://huggingface.co/facebook/seamless-m4t-v2-large [REA ev_f8bf6b58f3f30c89]                                                              |
| Moonshine                     | MIT, salvo modelos viejos no ingleses (licencia comunitaria no comercial) | Sí; revisar cuál modelo | https://github.com/moonshine-ai/moonshine [REA ev_8040fbec3a038459]                                                                          |
| Voxtral Mini 3B / 4B Realtime | apache-2.0; piden GPU (unos 9.5 GB / 16 GB)                               | Sí                      | https://huggingface.co/mistralai/Voxtral-Mini-3B-2507 [REA ev_e47e902719c14261]; .../Voxtral-Mini-4B-Realtime-2602 [REA ev_270e64f4cc3dcd11] |

**Dónde correrlo sin las computadoras del dueño**

- Cloudflare Containers: exige Workers Paid, USD 5 al mes. Incluye 25 GiB-hora de memoria, 375 vCPU-minuto y 200 GB-hora de disco. Instancias: standard-1 (1/2 vCPU, 4 GiB), standard-2 (1 vCPU, 6 GiB), hasta standard-4 (4 vCPU, 12 GiB). https://developers.cloudflare.com/containers/pricing/ [REA ev_ec2124486021c441]
- [INF] 31 audios x unos 5 min despierto en standard-2 = unas 15 GiB-hora: cabe en lo incluido. Costo fijo USD 5 (o cero extra si la cuenta ya es de pago [NV]).
- [INF] Riesgos: arranque en frío cargando 1.5 a 3 GB, CPU lenta (velocidad sin medir), mantenimiento nuestro. Frente a menos de 0.20 USD al mes por API, no compensa con este volumen.
- Servidor pequeño de CPU de otro proveedor: s/v (no se leyó precio) y sería cuenta nueva.

## 7. Responder con voz (solo costo; no se construye)

| Opción                                   | Precio                                                                                            | OGG/Opus                                   | Español                                                    | Evidencia                                                                                                    |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------- | ------------------------------------------ | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| ElevenLabs v4 / v3 / Multilingual v2     | 0.08 USD por 1000 caracteres                                                                      | salida `opus_48000_*`; contenedor OGG [NV] | 90+ idiomas (v4)                                           | [REA ev_f19df9010e2aaba9]; formatos [DOC] https://elevenlabs.io/docs/api-reference/text-to-speech/convert.md |
| ElevenLabs Turbo / conversacional        | 0.04                                                                                              | igual                                      |                                                            | misma                                                                                                        |
| OpenAI TTS (tts-1, gpt-4o-mini-tts)      | s/v; se retiran el 6 ene 2027                                                                     | opus sí; OGG [NV]                          | voces «optimized for English»                              | [REA ev_2c64a44f6da70fa6] https://developers.openai.com/api/docs/guides/text-to-speech                       |
| OpenAI gpt-realtime-2.1-mini (reemplazo) | audio 10 USD entrada / 20 USD salida por millón de tokens; por minuto s/v; es otra API (Realtime) | [NV]                                       | [NV]                                                       | [REA ev_44a8939b29d75161]                                                                                    |
| DeepInfra Kokoro-82M                     | 0.00099 («$0.99 / 1M characters»)                                                                 | `opus` en la API; OGG [NV]                 | 3 voces en español                                         | [REA ev_a13d2c5c97c3d8b3]; [DOC] https://docs.deepinfra.com/api-reference/audio/openai-audio-speech.md       |
| Cloudflare aura-2-es                     | 0.030                                                                                             | codificación opus, contenedor ogg          | voces mexicanas, colombianas y latinas (lista de Deepgram) | [REA ev_c31b755dddcbd53b]; [DOC] https://developers.deepgram.com/docs/tts-models.md                          |
| Cloudflare melotts                       | 0.0002 USD por minuto                                                                             | [NV]                                       | español [NV]                                               | [REA ev_97d67cc2642275f9]                                                                                    |
| Deepgram Aura-2 directo                  | 0.030 por 1000 caracteres                                                                         | opus en ogg por defecto                    | igual que arriba                                           | precio [DOC]; formato [REA ev_02cf7b4ddda60ead]                                                              |
| Kokoro propio                            | apache-2.0; solo servidor                                                                         | según conversión                           | 3 voces (ef_dora, em_alex, em_santa)                       | [REA ev_f4c9254fd8a4a41d]; [DOC] VOICES.md                                                                   |
| Piper propio                             | GPL-3.0 (cada voz tiene su licencia [NV])                                                         | según conversión                           | es_MX, es_AR, es_ES                                        | [REA ev_159c01092d26479b]; [DOC] https://huggingface.co/rhasspy/piper-voices/raw/main/voices.json            |

No se escuchó ni midió ninguna voz: la naturalidad en español latino está sin verificar. OpenAI exige avisar que la voz es de IA (ojo con la regla de Camila: responder con voz sintética necesita decisión del dueño). [INF]

## 8. Meta y los grandes de soporte

**WhatsApp Cloud API**

- Audio admitido: aac, amr, mpeg (mp3), mp4 (m4a) y ogg («OPUS codecs only; base audio/ogg not supported; mono input only»). Todos hasta **16 MB** (nuestro tope actual es 5 MB). https://developers.facebook.com/documentation/business-messaging/whatsapp/business-phone-numbers/media [REA ev_68df29caacf3ab04]
- La URL de descarga vale **5 minutos**. El id de medio de un aviso vence a los 7 días (30 si se subió por API). Misma página.
- El aviso trae `mime_type` (`audio/ogg; codecs=opus`), `sha256`, `id`, `url` (despliegue gradual desde el 12 nov 2025) y `voice: true` si se grabó con la nota de voz. https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/reference/messages/audio [REA ev_9f03180752225543]

| Plataforma   | ¿Transcribe la nota de voz?             | ¿Qué hace si no entiende?                           | Evidencia                                                                                                                              |
| ------------ | --------------------------------------- | --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Intercom Fin | Sí, automática                          | Pasa a una persona lo que no resuelve               | https://fin.ai/integrations/connectors/whatsapp [REA ev_0257e6fbb9dbdc5f]; [REA ev_af1d5f5116275858]; [REA ev_f2e607546068fcc7]        |
| respond.io   | Sí, automática                          | Se puede instruir a pedir que escriba el dato clave | https://respond.io/faqs/which-ai-agent-platform-can-understand-customers-voice-notes-product-photos-whatsapp [REA ev_92580ffc77ecaf1e] |
| Gorgias      | No: su agente solo lee imágenes         | Nota de voz sin texto: pasa al equipo               | https://docs.gorgias.com/en-US/enable-ai-agent-on-whatsapp-8087873 [REA ev_921f38b410c62828]                                           |
| Wati         | Sí (página comercial)                   | Depende de idioma, acento y calidad                 | https://www.wati.io/geo/whatsapp-platform-transcribes-responds-voice-messages-ai [REA ev_7f30174a91336288]                             |
| Zendesk      | Solo se hallaron apps de terceros [DOC] | [NV]                                                | búsqueda web                                                                                                                           |
| Kommo        | [NV]                                    | [NV]                                                | no se halló                                                                                                                            |

[INF] Estándar para copiar: transcribir solo, mostrar el texto junto al audio al equipo, pedir que escriba el dato clave si hay duda y pasar a una persona si sigue sin entenderse.

## 9. Sin verificar

- OGG/Opus real en DeepInfra y Cloudflare (se comprueba con un audio de prueba cuando haya permiso).
- Tope de archivo en DeepInfra, Cloudflare, Deepgram, AssemblyAI y Mistral 3.1.
- Confianza en DeepInfra, Deepgram, AssemblyAI y Mistral.
- Precios actuales de Fireworks y Together; precio por minuto de la voz de reemplazo de OpenAI.
- Prepago de AssemblyAI y Mistral; recarga automática de Deepgram; entrenamiento de Mistral y Groq.
- Si la cuenta de Cloudflare es de pago y qué plan tiene la de ElevenLabs (no se leyeron llaves).
- Error en español de Deepgram, Scribe v3 y Voxtral 3.1.
- Calidad con ruido de calle y jerga venezolana, en ninguna opción. Voces: sin escuchar.

## 10. Índice de evidencia (id completo y URL)

- `ev_01f992bc2ab1d5fa57d9a34306be108d53e61679edee59c4f75b5a86ec657ba0` https://developers.openai.com/api/docs/guides/your-data
- `ev_0257e6fbb9dbdc5fd2b484146ee6b98b489de211d257228e0ae3fd01477aca5e` https://fin.ai/integrations/connectors/whatsapp
- `ev_02cf7b4ddda60ead8a6c939282c9716e39d60fcf39973d1799c20e63f081db7b` https://developers.deepgram.com/docs/tts-media-output-settings
- `ev_032e68cc83e97c8466e600f3f18045634af9e1cf7836b994ca4819d5226e6a8b` https://developers.deepgram.com/docs/supported-audio-formats
- `ev_0332c2c29dfa183f4c66b3c2e62105798895742e0903c4f51ad43e5fc46029cc` https://www.assemblyai.com/docs/faq/how-can-i-opt-out-of-model-training
- `ev_07ba7c18286e8b7e67a6404e100cd93708be5fcd566ad180007a3ae938e0d0e6` https://console.groq.com/docs/speech-to-text
- `ev_07df3d0dacf06ca415777e323218b334a7da642925a53b8522e31872c389d180` https://www.assemblyai.com/docs/faq/what-audio-and-video-file-types-are-supported-by-your-api
- `ev_086ae87df6da52bce2edccb2ea8105aa7c9a11bf228d1f456230c45046bf4734` https://elevenlabs.io/pricing
- `ev_0891ca54749e0b8bfc0b4c73e20c52c61fdaf83064227f47d5df3ca205682c6c` https://deepinfra.com/openai/whisper-large-v3-turbo/api
- `ev_0a1c1136616692db20f14f848a6e8ad1076104c23665aa971a17e373a597b322` https://elevenlabs.io/docs/overview/capabilities/speech-to-text/batch/keyterm-prompting
- `ev_0d0742c63b501e45057b8801764386be7ff360966284512b360689e67b598db6` https://mistral.ai/news/voxtral-transcribe-2
- `ev_1348bb04c96c6b87869677687838d1d1102e64b7ae9a1d21777df3826571c22f` https://github.com/ggml-org/whisper.cpp
- `ev_159c01092d26479bad7666fe53bd965647b6a47f0673a4b7e62b81d040f26023` https://github.com/OHF-Voice/piper1-gpl
- `ev_176658a9e7576e95b1cd36ecbd6ab42d0e719b63e108618e047d5e2cd1595ae9` https://docs.mistral.ai/models/voxtral-mini-transcribe-26-02
- `ev_17f68f7b4b3e6af6c6b2fcc362780a44736eae901182b5ed617b3c92c13e70d4` https://elevenlabs.io/docs/overview/administration/billing
- `ev_190bea772aa755c054ba7411c3d742844cadb5d0071fd3f8045c11502625b3af` https://docs.mistral.ai/studio-api/audio/speech_to_text/offline_transcription
- `ev_1912285c41ae5737ac8b5effca955e196f1b3ff37c1a49ae195ca61c5a2987f6` https://huggingface.co/openai/whisper-large-v3-turbo
- `ev_1de8b7c8428006ad4ab0f8d74b1d12d381e276da5162e8f545166e6ca749c235` https://hf-audio-open-asr-leaderboard.hf.space/
- `ev_2674562870ff43884e01cb8ddb492d218e7a9c59087a411ba8e54a9841b2094e` https://docs.deepinfra.com/audio/speech-to-text
- `ev_2689a74a716b980aad6c2b9ffcb954d3ae5ea8ce07c013dcf551de4bf5ed7514` https://fireworks.ai/pricing
- `ev_270e64f4cc3dcd1162b69d668adc46e8906b71a2db8c40fa9e5ffe8042c4203e` https://huggingface.co/mistralai/Voxtral-Mini-4B-Realtime-2602
- `ev_2b8a767bfafa3fa1fb485b67f7850cd696e5f461d9fd0d3475b8a7023c941019` https://deepinfra.com/openai/whisper-large-v3-turbo
- `ev_2c64a44f6da70fa62916aa45dcc7063736aac6351810957ddd6aacf5083d528c` https://developers.openai.com/api/docs/guides/text-to-speech
- `ev_33e105d9204336b206b5e8a48c7799121123bc2f4b018607bd679ec49429714b` https://developers.cloudflare.com/workers-ai/platform/data-usage/
- `ev_35b4c05ff2ba59d7f55b7828f592bcf7ae1ba5d7e004db9ffd329b5d62014479` https://developers.deepgram.com/docs/the-deepgram-model-improvement-partnership-program
- `ev_383454809bf3ddb9c366d81e19f381b633c8d0771a3b77712d8eab38565e7102` https://fireworks.ai/blog/audio-transcription-launch
- `ev_44a8939b29d751611c7a9308035e134d64fcc2e17449c2d236701a643077d31a` https://developers.openai.com/api/docs/pricing
- `ev_454ee2013cad36ad444acc53bd718a05c2921c4daf640501e0991947bbf123fe` https://www.assemblyai.com/legal/privacy-policy
- `ev_46b219e746bb813458ef8590c6e9658abd55174f4b53fe4c9656ab98b0fdd1d4` https://elevenlabs.io/privacy-policy
- `ev_4857a5364174494444d99f04a48bee6bdac141c50f84a5068623b093493ab3d7` https://developers.cloudflare.com/workers-ai/platform/limits/
- `ev_49eee3c16212e46f094d7e614012ca4fc994e614773b7ffac1d2e85a17685a57` https://deepinfra.com/openai/whisper-large-v3
- `ev_4a2a1bc074e3110546ee16966bf4d4e6727acb9872533cd685fa72f965011e2b` https://mistral.ai/pricing
- `ev_522e361e506f682723683a473ed274444023ac32685942f4918620439e1ebade` https://elevenlabs.io/docs/overview/capabilities/speech-to-text
- `ev_54609547634a290e556b1c0750b53fec8411407f605bf091721c0baa22f3b701` https://developers.cloudflare.com/workers-ai/models/
- `ev_57812ff05a59cd7e780045ed9ac5d1f7a6eeb8507b103edc7a61296b11b9eefe` https://developers.deepgram.com/trust-security/your-data
- `ev_59e5c5d59fe40aacca3f4dd0cc29e01c509f895aadb495d575812821a9748d3b` https://www.assemblyai.com/docs/data-retention-and-model-training
- `ev_5a38423d1039c1dda1155cb83f08d52f9fd81d0000099caed7cdd32438e7a4c7` https://huggingface.co/openai/whisper-large-v3
- `ev_68df29caacf3ab045412d2d15618a6144da7cb9e41043111157da999c78e8472` https://developers.facebook.com/documentation/business-messaging/whatsapp/business-phone-numbers/media
- `ev_6d7cae1a81fd8ffb380735a79cac41f45cb8b4f63d8c50be663718db51b026d4` https://huggingface.co/facebook/mms-1b-all
- `ev_775ca1ffd87b181c149279d384519af4b0f8f113c59cfca80ea8f8dc5b5d5602` https://deepinfra.com/privacy
- `ev_77611553b785c1620de95a86adb11f1bc6a23113aa39572e06bcee3dc7f3cd53` https://developers.deepgram.com/docs/models-languages-overview
- `ev_78a029285b416885c3ab6e83ae62ab8b59567eb556a2e636575461e686d69047` https://developers.openai.com/api/docs/models/gpt-transcribe
- `ev_7ae8f082846b460d60f2fbe77a32e197a4114f4f971bdb66f71ab8d0011e9497` https://developers.deepgram.com/trust-security/data-privacy-compliance
- `ev_7cadb12c452bbada9f51a162ee551855c27b3fe6a6725a4386f2efc09f288552` https://console.groq.com/docs/your-data
- `ev_7f30174a91336288a7bd77a268b28daaeb7355f379344aa2233b6c973fa92b23` https://www.wati.io/geo/whatsapp-platform-transcribes-responds-voice-messages-ai
- `ev_8040fbec3a0384599534b293da423ec1102fe4c85425da9080b24f859fe3d196` https://github.com/moonshine-ai/moonshine
- `ev_864751d6540776fda19de618d417c0187b95c93fb8b502940ba95d9be97b2990` https://www.together.ai/pricing
- `ev_880d27ef15c979c09459bac6bd77fdfd9da43e35897317a3f8657d2ee80da846` https://help.openai.com/en/articles/8264644-how-can-i-set-up-prepaid-billing
- `ev_8bc56ec762bc05a031b3f7e9707bafc794423efa5e255c5da472b15afc02db29` https://deepgram.com/pricing
- `ev_921f38b410c62828521af1a1f3def9c1a7f317719f647220ea9bf6b9955d289b` https://docs.gorgias.com/en-US/enable-ai-agent-on-whatsapp-8087873
- `ev_92580ffc77ecaf1ee095779bad5d6338e1c74ff6124da613512e3660ef41acd4` https://respond.io/faqs/which-ai-agent-platform-can-understand-customers-voice-notes-product-photos-whatsapp
- `ev_9400793ed275b85e90437ec426094f2ca033fee4a1df0e49251dc6c7cac7d1b5` https://github.com/SYSTRAN/faster-whisper
- `ev_95201360b8634368d4e2d72353c8950e66bd450dd06906f3d17eab0a6db9213c` https://docs.deepinfra.com/account/data-privacy
- `ev_97d67cc2642275f9e15d502327f5b2fcaec0d9cd9fff6078b7800e79f213a472` https://developers.cloudflare.com/workers-ai/platform/pricing/
- `ev_9f0318075222554337da8dddb1556dc459e6d6bac49caec7e74b7776adc7eb7f` https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/reference/messages/audio
- `ev_a13d2c5c97c3d8b39cc25710045b58dc7f65d8c614d16dbfa465b2265217dc7b` https://deepinfra.com/hexgrad/Kokoro-82M
- `ev_a2a5bfa417d1245e30c6bcb796ee6b7312bcef59773995365261649c8f1e2a80` https://deepgram.com/pricing
- `ev_a7c5827458209ea59ea4d8f195076214ad00df34511e69cfb97175ea0e90c38d` https://docs.deepinfra.com/api-reference/audio/openai-audio-transcriptions
- `ev_a8452a83047b045308dbd3c192d63a4966e2f670162f27ad7308ac85cf78c3df` https://docs.deepinfra.com/apis/speech
- `ev_aaf869141b6773a53ab1af7299691266feb30602d516b4620d6beac3632c41d1` https://developers.cloudflare.com/workers-ai/models/whisper-large-v3-turbo/
- `ev_acb6db337bda3462aebaf0c4b710251c01d2baa758df4100e3f765826fbcc930` https://help.openai.com/en/articles/8264644
- `ev_af1d5f511627585826ce6e2d7644ea0c310d5b775c3f838ec79a64785986ffe4` https://www.intercom.com/changes/en/114408-voice-transcriptions-now-available-in-the-web-messenger-and-whatsapp
- `ev_b321bb159f0d2429e9928da4e06c2cc583fb9a3db7634b8ea129bb471e404d26` https://groq.com/pricing
- `ev_b71f678a3b71ddb08370744cda00bb1bd85b72fd6f909cb789b7e0e602085604` https://developers.cloudflare.com/workers/platform/pricing/
- `ev_b94627aa30981c4cfd8fcbc57984ef6f384a3351e6fb39e7da79dd8971b222a9` https://console.groq.com/docs/billing-faqs
- `ev_c1d787f1715cc375eec26d5eb454df1f63421a1ae4a4d6e449e90181b16c2336` https://www.intercom.com/help/en/?q=whatsapp+voice+message
- `ev_c31b755dddcbd53b46531c391bfb02b531f43267fd3b825d510dfb3a51a9c4f7` https://developers.cloudflare.com/workers-ai/models/aura-2-es/
- `ev_c74280872153a8d2e918314ffe73e225d90a866638020d67ea73204f3c3e31de` https://huggingface.co/nvidia/parakeet-tdt-0.6b-v3
- `ev_c96d847b096315d5128ada49b53d8696eaa05776e21e5bdce5874b57016ad618` https://hf-audio-open-asr-leaderboard.hf.space/
- `ev_cea35e04664416139c89655af6cec007ed4137c4749c8ae9a7aeaa2feac50f7b` https://developers.openai.com/api/docs/deprecations
- `ev_cee6ffc5660ae07d354d0b46f05df469249e9dde405db49e5f8b9032a1d45cef` https://huggingface.co/nvidia/canary-1b-v2
- `ev_d4b80732ff982bd967bf025f3c99cd7b685e324bb4637e9045b9cf37c5be5537` https://docs.mistral.ai/models/voxtral-mini-transcribe-3-1
- `ev_d58bb34f25abc949cb5e5509b59bb64dbef591826c03679e0df3824a6c54c30c` https://elevenlabs.io/docs/api-reference/speech-to-text/convert
- `ev_e1046be8f195f43d0182ce257e8906788e9ec6da95b93c17480e19ed6832bc65` https://www.assemblyai.com/pricing
- `ev_e141eb673213d8c6db9effe1495ba320c24d7afa8c882d5e1577b5140ddd4704` https://developers.openai.com/api/docs/models/whisper-1
- `ev_e47e902719c14261d2c2df5cbbe0dd6707b5e03ad3fae48928e6fb8b96f1aa32` https://huggingface.co/mistralai/Voxtral-Mini-3B-2507
- `ev_e56924277c0c128a8345340105d5e5d3bfcd01a0c9aa51386d054fb32c9639a3` https://deepinfra.com/pricing
- `ev_e689967a0a18e219864913c258b326262dd61a475d400fb8ead9bc215b50ac38` https://deepinfra.com/models/automatic-speech-recognition
- `ev_ea497333a4b57b89e5fbfa2f70b48731c30a6686f3b51e05ce8a3df9d93638e0` https://developers.openai.com/api/reference/resources/audio/subresources/transcriptions/methods/create
- `ev_ec2124486021c4414417ae09eb46db5644f6ad2e14708a4576697264501f3cde` https://developers.cloudflare.com/containers/pricing/
- `ev_ecedbe9bed54884a721ce92a16b0807ece69572f187c93300810c50ca29c121d` https://fireworks.ai/models/fireworks/whisper-v3
- `ev_f19df9010e2aaba9498893d175c512704dce966d296022c6b8267633cfb172ce` https://elevenlabs.io/pricing/api
- `ev_f27b1386308109a7982800f640b183c5d7f813ba5ebeb60e38a17e589b048580` https://docs.deepinfra.com/account/billing
- `ev_f2e607546068fcc706e103f9771a084224299cff07012737c73fecac3f3fd642` https://www.intercom.com/changes/en/143686-whatsapp-voice-note-replies-from-the-inbox
- `ev_f4c9254fd8a4a41d19d1ec0231be03f95ebdfb4dd3afb01f61ccbccd17d73650` https://huggingface.co/hexgrad/Kokoro-82M
- `ev_f579f6098d0c940f2b8d8556384321d1d21b37a31ab0158e6679668a647addf0` https://elevenlabs.io/docs/overview/administration/billing
- `ev_f6264f025dc0924e569b402c6ad36ca2664ab48048f22f83a8c153f78588743d` https://www.together.ai/blog/speech-to-text-whisper-apis
- `ev_f8bf6b58f3f30c899672f05f72ac0ae6b13aa8ed968d85ac739a390d926d5312` https://huggingface.co/facebook/seamless-m4t-v2-large
- `ev_fdc791aabe9029a34c31e18a3d8adf6b75a4d56f8360128038002828e46b0982` https://developers.openai.com/api/docs/guides/speech-to-text
- `ev_fe1c098d5c9381c10c9193eb721fedb4e4b657b777873949e1afb9ad7431ead7` https://elevenlabs.io/docs/help-center/legal/is-my-data-used-to-improve-eleven-labs-ai-models
