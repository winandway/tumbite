# Ficha de investigación: crédito del conductor (saldo negativo por comisión en efectivo)

Fecha: 2026-12-08 · Puesto: investigador · Proyecto: Divoox · Países de aplicación: Venezuela y todo país con comisión en efectivo descontada de un saldo prepago (EE. UU. con Stripe Connect no cambia).

Pedido de Richard: si al conductor no le alcanza el saldo para la comisión de una carrera en efectivo, puede quedar en negativo hasta un límite por ciudad (de fábrica 10 USD) para tomarla. Orden de cobro: saldo, después ganancias automáticas, después crédito.

## 0. Etiquetas y límites

- [REA] evidencia con REA (hash). [DOC] documento oficial publicado. [OBS] observación pública. [INF] inferencia mía. [NV] no verificable.
- Solo fuentes públicas. No se descompiló ninguna app, no se usó ninguna cuenta, no se saltó ningún anti-robot.
- Honestidad sobre el alcance: los centros de ayuda oficiales de inDrive, DiDi y Yango NO publican el límite de deuda ni el procedimiento completo en las páginas públicas que pude leer. Lo que hay oficial son los términos legales y artículos parciales. Lo demás son guías de terceros, marcadas como tales.

## 1. Referencias

| Plataforma                 | Fuente principal                                                                   | Tipo                                                  |
| -------------------------- | ---------------------------------------------------------------------------------- | ----------------------------------------------------- |
| inDrive                    | Términos generales de uso (versión de Nepal, 27 nov 2023), cláusulas 1.11 a 1.15   | [DOC] copia alojada en un CDN de terceros, hash abajo |
| inDrive                    | Centro de ayuda: cargos y pagos de servicio, y cómo recargar                       | [DOC]                                                 |
| DiDi Conductor             | Términos y condiciones de uso del conductor, Panamá 2024 (cláusulas 5.1, 5.3, 5.9) | [DOC]                                                 |
| DiDi Conductor             | Centro de ayuda de Costa Rica (índice de artículos)                                | [DOC] parcial                                         |
| DiDi Conductor             | Guías de terceros sobre el saldo negativo en México                                | [OBS] no oficial                                      |
| Yango / Yandex Pro         | Base de conocimiento para socios de flota (Namibia): límite de saldo, 30 días      | [NV] ver 3.3                                          |
| Yandex Pro                 | Motivos de restricción de acceso a pedidos (repartidores, Ereván)                  | [DOC] sin saldo                                       |
| Uber (solo como contraste) | Gestión de adeudos para socios flotilleros, México                                 | [DOC]                                                 |

## 2. Evidencia por plataforma

### 2.1 inDrive

1. [DOC] Términos 1.11: inDrive puede cobrar al conductor una cuota de licencia; no cobra comisión al pasajero. Enlace: https://lktcdn2.prixacdn.net/media/pdf_upload/Indrive.pdf (PDF, 18 páginas, sha256 `9a4d511007fb4de5ebc763fa51d4c1dba3cc16ae513f0c66779508dc7e3225ef`, copia local `/private/tmp/claude-501/s/396649457471/scratchpad/indrive-terms.pdf`).
2. [DOC] Términos 1.12: el conductor debe mantener cierto saldo en su billetera, de donde se descuenta la cuota al aceptar viajes. Si el saldo queda negativo, debe pagar la deuda completa en 10 días naturales. Si no, inDrive puede cobrarse de viajes siguientes o tomar medidas disciplinarias. El acceso a la app queda limitado hasta que se recargue el monto de la deuda: el conductor VE las solicitudes pero no puede tocarlas ni negociar.
3. [DOC] Términos 1.15: la cuota se descuenta DESPUÉS de aceptar, cuando llega al punto de recogida, pulsa «Llegué» o llama al pasajero. Esto explica por qué el saldo puede quedar negativo: es el cargo posterior a la aceptación. Mismo texto en la ayuda: https://indrive.com/help/drivers/what-are-the-charges-and-service-payments (el porcentaje varía por ubicación; reembolso a la billetera en unas 6 horas si el pasajero no llega).
4. [DOC] Ayuda de recarga: la billetera se ve en Modo conductor, Billetera; botón «Top up», monto, método de pago; si no aparece en 24 horas, escribir a Soporte. Enlace: https://indrive.com/help/drivers/how-to-top-up-your-indrive-account
5. [DOC] No hay en la ayuda oficial leída un límite numérico de deuda ni intereses. Los términos no mencionan interés por la deuda (búsqueda de «interest» solo da propiedad intelectual).
6. [OBS] Guías de terceros dicen que inDrive no ofrece crédito y que sin saldo la app no muestra solicitudes. Eso contradice parcialmente 1.12 (que sí reconoce el negativo y limita en vez de ocultar). [INF] La política real varía por país; la de Nepal es la que se pudo leer. Ver https://howtocomo.com/es/como-pagar-saldo-negativo-cuenta-indriver.html (en México el pago se ofrece como ventana al ponerse «En línea», con tarjeta, mínimo 50 pesos; sin cifra de límite).
7. [NV] El límite de deuda por país y su criterio (si es fijo o por historial) no es público. El plazo cambia según versión (10 días en Nepal; una búsqueda citó otra versión con 2 días, no verificada).
8. [NV] Si hay excepciones por cuenta nueva o sospechosa: no hay texto público. Solo 1.14: puede bloquear la billetera o retirar fondos por violación de términos.

### 2.2 DiDi Conductor

1. [DOC] Términos 5.1 y 5.3 (Panamá 2024): los honorarios de DiDi son una comisión sobre el servicio, publicada en la app. Con pago en efectivo el conductor cobra directo; el conductor autoriza a DiDi a retener sus honorarios. 5.3 final y 5.9: DiDi puede compensar, retener y descontar contra pagos pendientes o recibidos, según sus políticas internas. PDF: https://web.didiglobal.com/pa/legal/2024-pa-terminos-y-condiciones-de-uso-usuario-conductor.pdf (sha256 `90fc28eecdba98cd429ec455d0cd8b93bc14ffec7fe8d8f00ff3b87c83d93dea`, copia `.../scratchpad/didi-pa-terminos-conductor.pdf`, texto en `didi-pa.txt`). No hay cláusula de límite de deuda ni intereses.
2. [DOC] El centro de ayuda de Costa Rica no tiene artículo de «saldo negativo» ni «comisión»; sí «¿Qué puedo hacer si los usuarios no pagaron?» y «Mi billetera». https://web.didiglobal.com/cr/centro-de-ayuda
3. [OBS] México, guías de terceros (no oficiales, algunas de 2021): el saldo negativo nace cuando hay más viajes en efectivo que con tarjeta y la comisión no se puede descontar de ganancias disponibles; cada viaje con tarjeta lo va reduciendo (ejemplo: -200, viaje de 80 deja -120). Al llegar a unos -9000 pesos mexicanos la cuenta deja de recibir viajes en efectivo y solo acepta tarjeta, hasta bajar de ese tope. Se paga con tarjeta o en OXXO (con pequeña comisión); con tarjeta asociada se cobra solo al llegar al máximo. Fuentes: https://howtocomo.com/es/funciona-saldo-negativo-didi-conductor-deuda-cuenta.html, https://dubitoo.com.mx/que-es-el-saldo-negativo-en-didi.html (esta no se pudo abrir de nuevo, solo el extracto de la búsqueda).
4. [OBS] Un video antiguo de 2021 menciona 900 pesos como umbral: contradice los 9000. Por eso el número exacto es [NV]; el mecanismo (tope por país, bloqueo solo del efectivo, el viaje con tarjeta lo baja) es consistente en todas.
5. [DOC] DiDi Food Perú y México (documentos oficiales para comercios): con más pedidos en efectivo que en tarjeta el balance es negativo y se arrastra al siguiente periodo; el corte es semanal. Mecanismo equivalente, pero de comercios.
6. [NV] Intereses o cargos: ninguna fuente los menciona (el OXXO cobra su propia comisión de pago, que no es de DiDi). Excepciones por cuenta nueva o sospechosa: no publicadas; 5.9 permite retener y suspender en casos de fraude o Acto Indebido.

### 2.3 Yango / Yandex Pro

1. [NV] Una página de la base de conocimiento de Yango para socios de flota (Namibia) fue citada por el buscador con este contenido: si la cuenta baja demasiado el conductor no recibe pedidos, ni en efectivo ni sin efectivo; el consejo es recargar antes del límite; la flota se desactiva tras 30 días sin depósito; cada país tiene montos distintos; la tarjeta se acredita al instante y la transferencia tarda hasta una semana. Enlace citado: https://pro-partners.yango.com/en-na/knowledge-base/taxi-companys-personal-account-
2. [REA] Intenté verificarlo con REA como visitante (Chrome sin cuenta, solo la página pública). La página hoy muestra «Looks like this page doesn't exist». Evidencia: `ev_c17af5becdb3a0927965f43cbaac4beb0cfb56a9024c5fbf484f6c5e069dd78c`, archivo `/private/tmp/claude-501/s/396649457471/scratchpad/rea-yango-na-inspect.json`. Conclusión: el texto del punto 1 NO está confirmado; se queda como [NV].
3. [DOC] Yandex Pro, motivos de restricción de acceso a pedidos (repartidores): quejas, mala conducta, actividad baja (10 puntos o menos), calificación baja. Ninguno es saldo. https://pro.yandex.com/am-en/erevan/knowledge-base/delivery/couriers/why-block
4. [OBS] El modelo de Yango Pro para flotas es de saldo del parque con límite mínimo por país («balance limit»), sin crédito personal documentado al conductor independiente. [INF] Se parece más a inDrive (prepago con bloqueo) que a DiDi (deuda con tope).
5. [NV] Interés, cargo por mora y excepciones para cuentas nuevas: no encontrado.

### 2.4 Contraste (no pedido): Uber

[DOC] Uber México: el saldo negativo por viajes en efectivo se avisa cuando se pasa el «adeudo permitido en la ciudad» (monto no publicado, varía por ciudad), puede causar desactivación o restricción de solicitudes en efectivo, se paga en wallet.uber.com con tarjeta u OXXO, admite pago mínimo o total, y los viajes con pago digital cubren lo pendiente. https://www.uber.com/es-MX/blog/gestion-de-adeudos-socios-flotilleros
Importa porque confirma el patrón «tope por ciudad, no publicado, bloquea solo el efectivo» que pide Richard.

## 3. Resumen comparado de las preguntas

| Pregunta                  | inDrive                                                                              | DiDi                                                   | Yango                                                                  |
| ------------------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------ | ---------------------------------------------------------------------- |
| ¿Deja quedar en negativo? | Sí, el negativo existe [DOC 1.12] (cargo después de aceptar)                         | Sí, es el mecanismo normal con efectivo [OBS]          | Parece que no: bloquea al llegar al mínimo [NV]                        |
| ¿Límite?                  | No publicado; por país [NV]                                                          | Tope por país, México unos -9000 MXN [OBS]             | Mínimo por país [NV]                                                   |
| Al llegar al límite       | Ve solicitudes pero no puede tocarlas [DOC]                                          | Solo viajes con tarjeta, sin efectivo [OBS]            | Sin pedidos efectivo ni sin efectivo; flota desactivada a 30 días [NV] |
| Cómo se paga              | Recarga con «Top up»; inDrive puede cobrarse de viajes siguientes tras 10 días [DOC] | Tarjeta u OXXO; cada viaje con tarjeta lo reduce [OBS] | Recarga por tarjeta o transferencia [NV]                               |
| Orden de cobro            | Saldo, luego deuda; cobro de viajes siguientes [DOC]                                 | Ganancias con tarjeta reducen la deuda [OBS]           | n/d                                                                    |
| Interés o cargo           | No hay en los términos [DOC]                                                         | No hay [NV]                                            | n/d                                                                    |
| Banner/pantalla           | Ventana al ponerse en línea pidiendo recarga [OBS]                                   | Aviso en billetera, monto en negativo [OBS]            | n/d                                                                    |
| Exclusiones               | No publicadas; bloqueo por violación 1.14 [DOC]                                      | No publicadas; retención por fraude 5.9 [DOC]          | No publicadas                                                          |

## 4. Diagrama de estados (texto)

```
            recarga / ganancias
   ┌─────────────────────────────────────────┐
   ▼                                         │
[SALDO POSITIVO] ──comisión > saldo──► [EN CRÉDITO]
 saldo >= 0                           -limite < saldo < 0
 toma todo                            toma efectivo mientras
   ▲                                  (comisión de la carrera
   │                                   no pase el límite)
   │                                         │
   │            saldo <= -limite             │
   │                                         ▼
   │                                   [AL LÍMITE]
   │                                   sin viajes en efectivo
   │                                   (con tarjeta/otros, sí)
   │                                   banner rojo con monto
   │                                         │
   │        recarga o ganancias              │ pago empieza
   │                                         ▼
   └──────────────────────────────────  [PAGANDO]
          saldo >= 0                    1) recarga del conductor
                                        2) descuento automático de
                                           ganancias (con tarjeta)
                                        → vuelve a EN CRÉDITO o POSITIVO
```

Transiciones clave: positivo → crédito cuando la comisión supera el saldo y la deuda resultante no pasa del límite; crédito → límite al llegar a -límite; cualquier ingreso (ganancia acreditada, recarga, bono) baja la deuda; al pasar de 0 vuelve a positivo.

## 5. Comparación con lo que pide Richard

| Punto de Richard                               | Mercado                                                                              | Brecha                                                           |
| ---------------------------------------------- | ------------------------------------------------------------------------------------ | ---------------------------------------------------------------- |
| Negativo hasta un límite para tomar la carrera | DiDi y Uber lo hacen; inDrive lo reconoce en términos                                | Coincide                                                         |
| Límite por ciudad                              | Uber lo documenta por ciudad; DiDi por país (México)                                 | Coincide; por ciudad es más fino y está bien                     |
| 10 USD de fábrica                              | DiDi México -9000 MXN, unos 450 USD al cambio, muy superior [INF, cambio aproximado] | Nuestro tope es muy bajo; es prudente para arrancar en Venezuela |
| Orden saldo, ganancias, crédito                | DiDi reduce la deuda con ganancias en tarjeta; inDrive cobra de viajes siguientes    | Coincide; ninguna fuente publica el orden exacto                 |
| Al llegar al límite                            | Bloqueo solo del efectivo (DiDi, Uber); inDrive muestra y no deja tocar              | Coincide                                                         |
| Interés                                        | Ninguno documentado                                                                  | Coincide: sin interés                                            |
| Cuentas nuevas                                 | No documentado                                                                       | Decisión nuestra                                                 |

## 6. Recomendación concreta por punto

1. ¿Negativo permitido? Sí, como pide Richard. Es el estándar de DiDi y Uber. [INF]
2. Límite: por ciudad, de fábrica 10 USD, editable en Configuración con tope máximo. No fijar uno por país.
3. Qué se bloquea al llegar al límite: solo las carreras en efectivo que dejarían la deuda sobre el límite (como DiDi y Uber), no la cuenta entera. Antes de aceptar, el servidor comprueba: saldo + límite >= comisión. Si no alcanza, el botón de aceptar muestra «Recarga X para tomar esta carrera».
4. Explicación al conductor: banner permanente en Inicio y Billetera con tres números: saldo, crédito usado y crédito disponible. Texto sin culpa: «Tu saldo está en -4,20 USD. Puedes llegar a -10,00 USD. Recarga o sigue ganando: se descuenta solo». Al 80 % del límite, aviso amarillo; al 100 %, rojo.
5. Orden de cobro: (1) la comisión sale del saldo positivo, (2) luego se compensa contra ganancias acreditadas (tarjeta y bonos), (3) lo que quede entra en crédito. Al ingresar plata, se paga primero la deuda y después se acumula saldo. Registrar cada movimiento como línea de libro, con tipo «crédito usado» y «crédito repagado».
6. Sin interés ni cargo. Ningún grande lo cobra públicamente y sería un tema legal que va a Richard con 👤.
7. Plazo de pago: no copiar el de 10 días de inDrive para Venezuela. Con el límite de 10 USD, el bloqueo del efectivo ya protege. Solo fijar «descuento automático de ganancias» como cobro, sin bloquear la cuenta mientras no pase el límite. Si la deuda queda 30 días sin tocarse y el conductor no entra, pasar a revisión del equipo, no a cobro.
8. Exclusiones recomendadas (nadie las publica, decisión nuestra [INF]): crédito en cero para cuentas con menos de 5 carreras completadas o sin verificación aprobada; crédito en cero para cuentas con disputas, fraude o reembolsos pendientes (cláusula parecida a DiDi 5.9); una sola carrera en efectivo pendiente sobre el límite nunca se acepta. Todo en el servidor, no solo en la app.
9. Un solo candado: el crédito debe poder volver a cero con una bandera, y el límite no se puede subir desde la app del conductor.

## 7. Pruebas de aceptación sugeridas

1. Saldo 3 USD, comisión 2 USD: la carrera entra y el saldo queda 1 USD, sin crédito.
2. Saldo 1 USD, comisión 2 USD, límite 10: entra y el saldo queda -1 USD.
3. Saldo -9 USD, comisión 2 USD: se rechaza con el mensaje «Recarga para tomar esta carrera»; el viaje con tarjeta sigue permitido.
4. Con -4 USD, entra una ganancia de 3 USD: queda -1 USD sin que el conductor haga nada.
5. Recarga de 10 USD con -4 USD: queda 6 USD; el libro muestra el repago del crédito.
6. Cuenta nueva o con disputa: crédito disponible 0, mensaje claro.
7. Ciudad con límite distinto: aplica el de su ciudad.
8. Dos aceptaciones al mismo tiempo no pueden superar el límite (carrera de concurrencia: reservar la comisión al aceptar).
9. Prueba en rojo: quitar la comprobación del servidor y que la prueba 3 falle.

## 8. Lo que quedó sin verificar

- Texto oficial vigente de inDrive por país, límite exacto de DiDi en cada país y política actual de Yango: [NV]. Si Richard quiere precisión, la vía es una cuenta de conductor real en esos países, que está prohibida para este puesto.
- El tipo de cambio en el punto 5 es aproximado.

## 9. Evidencia guardada (carpeta `/private/tmp/claude-501/s/396649457471/scratchpad/`)

- `rea-yango-na-inspect.json` — paquete REA (evidencia `ev_c17af5becdb3a0927965f43cbaac4beb0cfb56a9024c5fbf484f6c5e069dd78c`).
- `indrive-terms.pdf`, `indrive.txt` — términos de inDrive (Nepal 2023).
- `didi-pa-terminos-conductor.pdf`, `didi-pa.txt` — términos de DiDi Panamá 2024.

## Evidencia REA guardada fuera del repositorio

La captura de REA de la página pública de Yango trae las claves públicas de esa página y el guardián de secretos la frena. Queda fuera del repositorio, en la carpeta privada de estudios (credito-conductor-2026-12-08). Huella SHA-256: cc58eb3404877be50f9dc1eb7cfb89469bab3ae06562b0d4870313270ba34e9b

## Anexo del 26 dic 2026: qué apaga el crédito (C-CREDITO-SOLO-GRAVES) — todos los países

Pregunta: ¿una incidencia de operación de un viaje le quita el crédito al conductor en los grandes?

- [DOC] inDrive, cláusula 1.14 (citada arriba): puede bloquear la billetera o retirar fondos por violación de los términos. No nombra incidencias del viaje.
- [DOC] DiDi, cláusula 5.9 (citada arriba): retiene y suspende en casos de fraude o «Acto Indebido». El tope de deuda en efectivo se rige solo por el monto adeudado.
- [OBS] En las tres referencias el bloqueo del efectivo depende de la deuda frente al tope, no de cómo terminó un viaje (un pasajero que se baja antes, un punto de recogida impreciso o un tramo sin señal).
- [NV] Qué señales internas usa cada uno para marcar fraude: no se publica.
- [REA propio] Lectura de producción del 25 dic 2026 (solo lectura): 116 conductores con el crédito en cero por la regla «cualquier alerta en 30 días»; ninguno con una alerta de fraude. Detalle en el candado.

Decisión (Richard, 26 dic 2026, por Gerencia: «Acepto»): como en el mercado, solo el fraude y el abuso apagan el crédito. Los avisos de operación se anotan para que el equipo los revise y no lo tocan.
