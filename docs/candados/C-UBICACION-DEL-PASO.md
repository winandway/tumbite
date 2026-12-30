## C-UBICACION-DEL-PASO · Cada aviso de Driver conserva la captura y el viaje (29 dic 2026, Richard) — todos los países

**Fallo.** En el ensayo de Driver 002, Llegué, Iniciar y Terminar enviaban coordenadas sin hora ni identificador de viaje. Un reenvío del aviso de inicio después de avanzar podía parecer una vuelta verdadera de 50 m. El sondeo de comida y el botón para corregir la ubicación también perdían la hora.

**Corrección.** En `Inicio.tsx`, Llegué, Iniciar, Terminar, No se presentó y Llegué en una parada pasan la captura a `ubicacionPuntual` de `ubicacionParaConectar.ts`. Se conserva la precisión, la marca de simulación y el instante GPS en milisegundos. Se envían `leidaEn`, `enviadaEn`, `edadMs` y el `viajeId` de esa operación. Si cambia el viaje al leer, se descarta el aviso de posición. La acción, su clave y el respaldo sin señal conservan su propio flujo. El botón de ubicación usa la lectura original seleccionada al conectar. El pedido de comida carece de identificador de viaje y omite la ubicación si ya comenzó una carrera.

**Límites.** Se omiten lecturas de 60 s o más, sin instante, futuras o inválidas. No reemplazar la hora de captura por la de recepción. El servidor necesita reconocer las lecturas de la recogida antes de medir los tramos durante el viaje, como detalla C-KILOMETROS-UNICOS en la copia del servidor. El cambio de Driver no reconstruye el instante de avisos antiguos.

**Prueba.** `apps/repartidor/src/ubicacionPuntual.test.ts` ejecuta las tres funciones de la pantalla contra una API local simulada. Antes del cambio fallaron 16 casos. Se comprueban los cinco pasos, el cambio de viaje durante la lectura, la entrega de comida, la simulación, las horas inválidas y las acciones que no piden ubicación. Repetir también `ubicacionParaConectar.test.ts`, `viajeSinSenal.test.ts`, `llegadaNoQuedaOcupada.test.ts`, `llegueLejosPregunta.test.ts` y los controles de conexión.

**Registro.** Rama local `codex/ab-botones-29`, cambio `fix(driver): conservar la hora GPS y el viaje en los avisos de cada paso`. Para revertir solo esta pieza, retirar el cambio en Driver sobre `ed58f54d646` conservando las demás mejoras del motor. La versión anterior pierde la identidad de los avisos.

- **30 dic 2026:** el GPS puede ir hasta 5 segundos por delante del reloj del teléfono (`ADELANTO_TOLERADO_MS`, la misma constante que al conectar). Exigir cero dejaba «Llegué», «Iniciar», «Terminar» y «No se presentó» sin posición. Prueba: `ubicacionPuntual.test.ts`.
