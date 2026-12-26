# Inicio de viaje sin código, e imposible de olvidar: investigación y decisión

**Fecha:** 26 dic 2026 · **Base leída:** `origin/main` 037438584e8 · **Quién pidió:** Richard (por Gerencia) · **Aplica a:** todos los países · servidor, Driver, Divoox, panel y Docs.

**Pedido:** «Quita la clave… y que no tenga el usuario la opción de volverla a activar». Al llegar, el conductor toca «Llegué»; la ruta al destino no se ve hasta «Iniciar viaje»; el botón de abajo va negro parado o esperando y verde con el viaje iniciado.

**Aviso principal:** la primera parte YA está en `main` desde el 21 y 23 dic (C-VIAJE-SIN-PIN, commit 2e5cea8a47d): viajes propios sin código e interruptor retirado; el servidor rechaza encenderlo. Quedan con código solo «para otra persona» y «de un menor», y restos de textos y Docs. [NV] qué versión tiene cada teléfono y si las de tienda ya lo traen.

## 1. Referencia estudiada

Uber (Driver, «Verify your ride», Teens, Guest rider, cargos), Lyft, DiDi, Bolt, inDrive, Cabify.

## 2. Evidencia y sus limitaciones

| #   | Hallazgo                                                                                                                                                | Etiqueta y fuente                                                                                                                                               |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Uber Driver: recogido el pasajero, se desliza «start trip»; al llegar, se desliza «complete trip». El destino ya se vio en la oferta, antes de aceptar. | [REA] `ev_e34c4cedad42edaa49d4551c21cf46b3260e6756253d48ea9300365f6d6430d8` · https://www.uber.com/sa/en/drive/basics/how-to-take-trips/                        |
| 2   | El PIN de Uber es del pasajero, apagado de fábrica (todos los viajes o solo de noche). Con PIN, 5 intentos y no empieza sin él.                         | [DOC] https://www.uber.com/en-AU/blog/verify-your-ride · https://www.uber.com/us/en/blog/pin-verification-drivers/                                              |
| 3   | Cuentas de adolescentes: PIN siempre encendido, no se apaga.                                                                                            | [DOC] https://uber.com/us/en/drive/services/teens                                                                                                               |
| 4   | Viaje para un invitado: el PIN solo se dispara si invitado y conductor están lejos entre sí.                                                            | [DOC] https://www.uber.com/en-AU/newsroom/guest-rider-feature-au                                                                                                |
| 5   | Lyft: PIN opcional, solo en algunos mercados.                                                                                                           | [DOC] https://www.lyft.com/driver/safety-resources                                                                                                              |
| 6   | Bolt: «Start the trip» solo con el pasajero ya dentro.                                                                                                  | [DOC] https://bolt.eu/en/support/articles/7769413257746/                                                                                                        |
| 7   | Uber, si se inicia lejos de la recogida: pregunta si olvidó iniciar y calcula desde la recogida.                                                        | [OBS] foros de conductores, 2015: https://uberpeople.net/threads/forget-to-start-a-trip-uber-has-the-answer.33364/                                              |
| 8   | Uber: el inicio tarde o el final temprano se corrigen con revisión de tarifa.                                                                           | [DOC] https://help.uber.com/en/driving-and-delivering/article/i-accidentally-started-my-trip-early-or-ended-it-late?nodeId=8aa50f76-0e3b-4ab7-beb8-83119101c581 |
| 9   | Uber no cobra cancelación si el conductor no avanzó hacia la recogida o va 5 minutos tarde.                                                             | [DOC] https://help.uber.com/h/6bec690f-ee35-40ba-96ee-c38a8ae796e0                                                                                              |
| 10  | DiDi (Australia): cargo por no presentarse tras esperar al menos 3 minutos.                                                                             | [DOC] https://web.didiglobal.com/au/help-center/what-should-i-do-if-the-rider-is-not-at-the-pickup-location-when-i-arrive                                       |

**No verificable [NV]:** umbrales de distancia o velocidad de un recordatorio «no iniciaste» (ninguna app los publica); inicio automático (no encontré que alguna lo haga); colores del botón principal de las apps grandes; qué pinta su mapa entre llegar e iniciar; flujo de inDrive y Cabify; comparación interna de GPS de pasajero y conductor. No encontré proyecto abierto con licencia útil para esto.

**Paquete REA:** `evidencia-rea-2026-12-26-inicio-sin-codigo.json.gz` (SHA-256 `109b5ce83699ecf58d378a0ba47de1a7bc2f7df16808e4e70c6811ca460bc919`), con dos capturas: la de Uber (hallazgo 1) y una de la página de Bolt que no trajo el texto, por eso el hallazgo 6 va como [DOC]. No se corrió REA sobre nuestra app: lo nuestro sale de leer el código. El desarrollador debe verlo en emulador.

## 3. Diagrama técnico (propuesto)

```mermaid
stateDiagram-v2
  asignado --> conductor_llego: desliza «Llegué» (negro)
  conductor_llego --> conductor_llego: se mueve sin iniciar → franja + sonido + voz
  conductor_llego --> en_curso: desliza «Ya tengo al pasajero» (negro)
  conductor_llego --> no_show: espera cumplida
  en_curso --> terminado: desliza «Terminar» (verde)
```

| Estado          | Mapa de Driver                                              | Botón de abajo                                      |
| --------------- | ----------------------------------------------------------- | --------------------------------------------------- |
| asignado        | mapa y ruta a la recogida (igual que hoy)                   | negro «Desliza al llegar»                           |
| conductor_llego | SIN mapa de manejo y sin ruta: pantalla «Viaje sin iniciar» | negro «Ya tengo al pasajero · Desliza para iniciar» |
| en_curso        | mapa completo y ruta al destino, «Navegar»                  | verde «Desliza para terminar»                       |

### Qué pinta hoy entre «Llegué» e «Iniciar»

Mapa a pantalla completa, siguiendo y girando con el conductor, punto de recogida y línea **hacia la recogida**, no al destino (`rutaMapaConductor.ts:etapaDelViaje`, `rutaMapaLogica.ts:claveDeEtapa`). Letrero «En el punto»; «Navegar» escondido (`ViajeActivo.tsx` ~1439). Si arranca sin iniciar, el mapa lo sigue y vuelve a pedir ruta a la recogida (`debePedirRuta`): parece que está navegando. [INF] del código.

Deslizadores: «Llegué», «Iniciar» y «Terminar» usan `tono="neutro"`, que es negro (`packages/movil/src/Deslizador.tsx` ~345). Ninguno cambia a verde.

## 4. Comparación con Divoox

| Hallazgo                                       | Divoox hoy                                                                                  | Veredicto                                                                           |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Sin código por defecto                         | `viajeCrear.ts` escribe `pin_requerido`; `viajeSinPin.ts` rechaza reactivar                 | ✅ (más estricto que Uber)                                                          |
| Deslizar para iniciar                          | `ViajeActivo.tsx` ~2296                                                                     | ✅                                                                                  |
| «Llegué» antes de iniciar                      | `viajes.ts` `PRIMERO_LLEGUE`                                                                | ✅                                                                                  |
| Aviso de inicio olvidado                       | no existe (ninguna coincidencia en `apps/`)                                                 | ❌                                                                                  |
| Inicio olvidado se cobra desde la recogida (7) | `pinMataMapa.ts:precioDesdePuntoReal` (línea 210): a más de 1 km recalcula desde donde está | ❌ **fallo**: quien olvida iniciar ve rebajado el viaje, y el pasajero debe aceptar |
| Invitado sin PIN salvo lejos (4)               | código siempre (`viajeTercero.ts`)                                                          | 🟡                                                                                  |
| Menor con PIN (3)                              | código siempre                                                                              | ✅                                                                                  |
| Estado visible por color                       | negro en los tres pasos                                                                     | ❌                                                                                  |

## 5. Decisión de implementación

### 5.1 Código

1. **Viaje propio:** hecho. Limpiar restos.
2. **Para otra persona:** quitar el código. Es la traba que genera soporte y el mercado no la pide por defecto (4). Sustituye a lo que hoy dice C-VIAJE-SIN-PIN «no quitar»: anotar la orden del 26 dic en el candado.
3. **De un menor:** se queda. No es un interruptor general; es protección del niño elegida por su responsable, y el estándar la obliga (3).
4. **No se toca:** códigos de entrega (envíos, paquetes, comida, Flex); PIN de agentes, Gerente y panel; y **«viaje directo con código» (C-VIAJE-DIRECTO): es OTRA función**. Ahí el código es del CONDUCTOR (4 cifras o QR) y el pasajero lo escribe para PEDIRLE el viaje; no inicia nada.

### 5.2 Inventario y reemplazo

| Pieza (archivo · función)                                                                                                                                                                                  | Qué hacer                                                                                | Qué la reemplaza sin hueco                                                                                                                             |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `viajeCrear.ts` · `pin_requerido`, `pin_recogida`                                                                                                                                                          | solo `v.menor` pide código                                                               | resto de reglas de abajo                                                                                                                               |
| `viajes.ts` · `miOperacion`, `decidirInicioViaje`, paso `iniciar`, `PIN_PARA_INICIAR`, `saltaLlegue`                                                                                                       | quedan para menor y viajes en curso                                                      | sin código: «Llegué» obligatorio; hasta 1 km empieza, fuera del radio queda `inicio_fuera_recogida`; a más de 1 km `CONFIRMAR_LEJOS` + precio aceptado |
| `viajes.ts` · `llegue`, `no-se-presento`                                                                                                                                                                   | sin cambio                                                                               | «Llegué» lejos: espera y cancelación a revisión; no-show lejos a revisión                                                                              |
| `viajeSinPin.ts` · `noAbordoDelViaje` y ruta «No estoy en el vehículo»                                                                                                                                     | permitirlo a quien pidió para otro, con texto «Mi pasajero no está en el vehículo»       | dinero de Divoox a revisión y alerta                                                                                                                   |
| `viajeSinPin.ts` · `GET/PUT /cuentas/codigo-viaje`                                                                                                                                                         | dejar mientras haya apps viejas                                                          | ya rechaza encender                                                                                                                                    |
| `viajeTercero.ts` (25, 168, 193-250), `avisosViaje.ts:138`, `smsVenezuelaTextos.ts:92-104`                                                                                                                 | quitar el código del mensaje; [NV] revisar si la plantilla de WhatsApp lleva la variable | quedan placa, vehículo, conductor y enlace en vivo                                                                                                     |
| `panel/sitio/ViajeCompartido.tsx` (67-68, 116-117, 263)                                                                                                                                                    | sale solo para menor                                                                     | placa y foto a la vista                                                                                                                                |
| `cliente/viajes/ViajeEnCurso.tsx` (1250-1300) y `textos.ts` (`codigoDe`, `codigoAyuda*`, `pinLejosAyuda`, `yaEstoyConMiConductor`)                                                                         | solo menor                                                                               | —                                                                                                                                                      |
| `viajesPasajero.ts` (2052-2056, 2999) · campo `pin`                                                                                                                                                        | sin cambio (sale nulo sin `pin_requerido`)                                               | —                                                                                                                                                      |
| `pinConSalida.ts` (intentos, código nuevo, `/abordaje`) y `pinMataMapa.ts`                                                                                                                                 | se quedan para menor; `precioDesdePuntoReal` se usa también sin código                   | ver 5.4                                                                                                                                                |
| `repartidor/viajes/ViajeActivo.tsx` (`conCodigo`, `pidePin`, `pinLejos`, `PantallaCodigo`, botón `viaje-empezar-con-pin`)                                                                                  | `paraOtro` sale de `conCodigo` (línea 510)                                               | menor                                                                                                                                                  |
| `repartidor/viajes/textos.ts` (`codigo*`, `pinLejos*`, `avisoCodigo`) y `packages/compartido/viajeSinSenal.ts` (`INTENTOS_CODIGO_SIN_SENAL`)                                                               | se quedan para menor                                                                     | —                                                                                                                                                      |
| `viajesFijos.ts`, `viajesProgramados.ts`, `packages/compartido/rutinas.ts`, `cliente/viajes/fijos.ts`, `FormularioViajeFijo.tsx` (PIN del menor)                                                           | sin cambio                                                                               | —                                                                                                                                                      |
| `panel/SuperViaje.tsx:431` y textos 49-51/136-138                                                                                                                                                          | «Esta ciudad no pide PIN» está viejo: «Este viaje no lleva código»                       | —                                                                                                                                                      |
| `fichaOperacion.ts` (534, 752-786)                                                                                                                                                                         | sin cambio                                                                               | historial                                                                                                                                              |
| `ajustesViaje.ts` · columna `pin`                                                                                                                                                                          | ya no decide; se queda                                                                   | —                                                                                                                                                      |
| Base: `viajes.pin_recogida`, `pin_requerido` (DEFAULT 1 en `esquema.ts:354`), `intentos_pin`, `intentos_codigo_viaje`, `abordajes_confirmados`, `codigo_viaje_cliente`, `ajustes_viaje_zona.pin`           | **no borrar nada** (borrar datos es de Richard)                                          | todo alta nueva escribe `pin_requerido` explícito                                                                                                      |
| Docs: `docs/carro.ts` (29, 54, 61-78, 98, 170, 328-371 y su inglés), `peru.ts` (85, 136, 259), `borradores/moto.ts`, `avisosViaje.ts:27`, `guias.ts` `ride-code` (833) y ~4658, `pinMataMapa.ts`, capturas | reescribir (quedan viejos) y rehacer capturas en es y en                                 | —                                                                                                                                                      |
| Camila: `camila/docsPublicos.ts` (generado) y `conocimiento.ts:223`                                                                                                                                        | regenerar y revisar                                                                      | —                                                                                                                                                      |
| Candados: C-VIAJE-SIN-PIN, C-VIAJE-TERCERO, C-PIN-MATA-MAPA, C-PIN-CON-SALIDA, C-INICIO-FUERA-DEL-PUNTO, C-CODIGO-A-LA-VISTA, C-LLEGUE-LEJOS, C-VIAJE-MAPA-COMPLETO, C-PASOS-DESLIZANDO                    | anotar el ajuste del 26 dic                                                              | —                                                                                                                                                      |
| Recorridos `carro.spec.ts`, `redisenoDriver.spec.ts`, `llegueLejos.spec.ts`; `scripts/produccion/probar-viaje-prueba-novi.mjs`, `scripts/staging/probar-*.mjs`                                             | quitar pasos de código donde ya no aplique                                               | —                                                                                                                                                      |

### 5.3 Pantalla y botones

- En `conductor_llego` (solo viajes de pasajeros) no se monta el mapa de manejo. Pantalla sobria: título «Viaje sin iniciar», reloj de espera, nombre del pasajero, dirección de recogida, «Cuando tu pasajero suba, desliza para iniciar». Siguen chat, llamada, escudo y detalles.
- Si «Llegué» fue a más de 300 m (campus, GPS malo): botón «Ver punto de recogida», mapa quieto del punto, sin ruta, sin giro ni seguimiento.
- Deslizadores: negro (`neutro`) en «Llegué» e «Iniciar»; verde (`exito`) en «Terminar» y en todo paso con el viaje iniciado. Envíos conservan su azul de logística.
- Al iniciar, el mapa y la ruta aparecen de inmediato, también si el inicio quedó guardado sin señal.

### 5.4 Recordatorio «no iniciaste» (todos los umbrales son [INF])

- **Ancla:** la posición donde deslizó «Llegué», no el punto del pedido (así el campus no da falsos avisos).
- **Dispara:** alejado 150 m o más del ancla y a 3 m/s (11 km/h) o más, en dos lecturas seguidas (unos 20 s), con precisión de 50 m o mejor.
- **Qué hace:** franja grande «No has iniciado el viaje» sobre la pantalla, sonido, vibración y voz; con la app en segundo plano, notificación local desde `ubicacionFondo.ts`. Repite cada 30 s, máximo 4 veces.
- **A los 500 m del ancla:** una sola alerta `rodando_sin_iniciar` al equipo y aviso al pasajero: «¿Ya vas en el vehículo?». Sin escrituras antes de eso (presupuesto de la nube).
- **No se inicia solo:** empezaría cobros sin que nadie lo confirme.
- **Cobro del olvido (arreglo obligatorio):** si el recorrido muestra que salió desde la recogida (ancla a 200 m o menos del punto) y luego inicia lejos, se respeta el precio acordado: sin `precioDesdePuntoReal`, sin `CONFIRMAR_LEJOS` que rebaje, con nota `inicio_tarde` para revisión. La prueba del recorrido la calcula el servidor con sus propios puntos, nunca con un dato que mande la app.

### 5.5 Fraude sin código (lo que queda en pie)

Ubicación en «Llegué»; no-show y espera lejos a revisión; inicio fuera del punto alertado; más de 1 km con confirmación y precio aceptado; fin fuera del destino a revisión; reglas de viaje real; «No estoy en el vehículo»; y ahora `rodando_sin_iniciar`. Hueco que queda: un conductor que inicia sin el pasajero junto al punto. Lo cubren el aviso «Tu viaje empezó» y el botón de no abordo. Comparar el GPS de los dos teléfonos al iniciar queda como mejora posterior [INF].

## 6. Pruebas de aceptación (cada una en rojo primero)

1. Viaje propio y viaje para otra persona nacen con `pin_requerido = 0`; el mensaje al invitado no trae código; el de un menor sí lo lleva.
2. `PUT /datos/cuentas/codigo-viaje` con `siempre` o `noche` responde 409.
3. Quien pidió para otro puede avisar que su pasajero no está; queda reporte y alerta.
4. Driver en `conductor_llego`: no hay mapa de manejo, ruta ni «Navegar»; en `en_curso` sí.
5. «Llegué» e «Iniciar» negros; «Terminar» verde; envíos sin cambio. Referencia visual nueva en el mismo cambio.
6. Recordatorio: no suena parado, ni con salto de GPS, ni caminando a la puerta; suena al rodar 150 m; para al iniciar o soltar; máximo 4.
7. A 500 m sin iniciar: una sola alerta y un solo aviso al pasajero.
8. Recogida correcta, rueda 3 km e inicia tarde: precio intacto y nota `inicio_tarde`.
9. «Llegué» a 2 km (nunca estuvo): sigue pidiendo confirmación y precio desde el punto real.
10. Inicio sin señal: mapa y verde al instante; al volver la señal no pide regresar.
11. Driver viejo sin `conPasajero`: no queda trabado.
12. Viajes con código en curso durante la publicación terminan normal.
13. En emulador Android, con video manejando: Moto y Carro, es y en.
