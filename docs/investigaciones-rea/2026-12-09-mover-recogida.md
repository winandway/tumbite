# Mover el punto de recogida después de pedir

**Fecha:** 9 dic 2026 · **Rama:** fase-mover-recogida · **Quién pidió:** Gerencia, por la queja de un conductor en Ciudad Guayana · **Países:** todos (EE. UU., Venezuela, Perú, Colombia) · **Servicios:** Moto y Carro (los envíos no) · **Candado:** C-MOVER-RECOGIDA.

## 0. El caso que lo disparó (producción, solo lectura)

- Viaje 061ba10d, Carro, 9 dic 2026, Ciudad Guayana. El pasajero pidió con el pin en «Avenida Atlántico 1, Salto Pará», a unos 450 m de la entrada de la UNEG donde estaba.
- 11:25 (hora de Venezuela) escribe en el chat «Uneg de la avenida Atlántico». Lo demás («estoy por el otro lado», «me moví») fue por teléfono, fuera de la app: no quedó rastro.
- El conductor tardó 18 minutos para 2,5 km. A las 11:42:42 tocó «Llegué» a unos 190 m del pin y en ese mismo segundo el pasajero canceló.
- Dinero: se cobró la cancelación tardía (1,43 USD, deuda del pasajero) y se le acreditó al conductor al instante en su saldo para trabajar (C-CANCELACION-JUSTA). Nada que corregir a mano.
- La falla de la app: no existía mover la recogida después de pedir. Solo el destino (C-CAMBIAR-DESTINO) y las paradas.

## 1. Referencias

- Uber, pasajero: ayuda pública «Cómo cambiar el punto de partida» y anuncio de 2017 del blog.
- DiDi: centro de ayuda público.
- Nuestro código: `destinoViaje.ts` (C-CAMBIAR-DESTINO), `PuntoExacto.tsx` (C-PUNTO-EXACTO), «Llegué» y «no se presentó» en `rutas/viajes.ts` (C-NO-SHOW-EN-EL-PUNTO).

## 2. Evidencia

**[REA] Ejecutada.** Se inspeccionaron con REA (`inspect_web_page`, solo lectura, sin evaluar código ni navegar más) dos páginas públicas de Uber, abiertas como visitante en un Chrome sin cuenta:

- `https://www.uber.com/us/es/ride/how-it-works/change-location/` — `evidence_id` `ev_848fa01a73801933c87101e40f38689a3e2cd0f6fdddbc21437dcfe31a2665a1`.
- `https://www.uber.com/us/en/blog/new-change-your-pick-up-location-after-youve-ordered-a-ride-or-send-a-text-message-to-your-driver/` — `evidence_id` `ev_3bcdb3987f40375589e219a64e016217b4dc2d21c7ea9fbff705a77760285547`.

Paquete: `docs/investigaciones-rea/evidencia-rea-mover-recogida-2026-12-09.json.gz` (sha256 del comprimido `c90c135a832da732ea1be6ef7c94a58ce1401b1c429785af45a1a5247f049c26`; **sha256 del JSON sin comprimir `865020138e6e09540b19e2d51a38af847b7a63289c690ec98585aab420b2540d`**). Límite: REA marcó la captura como `policy_filtered` y `attach_limited`. Solo hay texto y accesibilidad de la página, sin red ni scripts, así que nada confirma el funcionamiento interno de Uber. La segunda página (el blog) no dejó texto útil en la accesibilidad; lo que dice sale de la búsqueda pública y queda como [DOC].

## 3. Lo que hacen los grandes

- [REA] Uber: «no es necesario cancelar el viaje para cambiar el punto de partida en la app. Solo edita la dirección y espera al conductor». Se toca «Editar» junto al punto de partida, se escribe otra dirección o se arrastra el marcador «a cualquier ubicación del mapa dentro del círculo gris».
- [REA] Uber: se puede ajustar el punto de partida **una única vez**, y el marcador **solo se mueve dentro del círculo** que aparece en la pantalla. No vale en viajes compartidos (Pool).
- [DOC] Uber, anuncio de 2017: al cambiar el punto, el conductor recibe el aviso y su ruta se actualiza sola.
- [DOC] DiDi: su centro de ayuda público no explica cómo cambiar la recogida después de pedir. Una guía pública dice que la app detecta mal la ubicación dentro de edificios grandes y que se corrige moviendo el marcador **antes de confirmar**. Con conductor asignado, DiDi manda al chat o a cancelar.
- [NV] El radio exacto del círculo de Uber: no se publica.
- [INF] Uber y DiDi piden confirmar el punto de recogida en el mapa antes de pedir («Confirm pickup»): es la pantalla que evita casi todos estos casos.
- [INF] Las llamadas de Uber y DiDi pasan por número oculto y quedan registradas en el viaje (de ahí salen sus revisiones de cancelación).

## 4. Diagrama

```mermaid
flowchart TD
  A["Pasajero pide<br/>(pin confirmado en el mapa)"] --> B{"¿Conductor tocó «Llegué»?"}
  B -- "No (buscando o en camino)" --> C["«Mover el punto de recogida»<br/>pin fijo + círculo de 500 m"]
  C --> D{"¿Dentro del círculo<br/>y primera vez?"}
  D -- "No" --> E["409 con qué hacer:<br/>elige dentro o cancela y pide otro"]
  D -- "Sí" --> F["viajes.origen_* = punto nuevo<br/>cambios_viaje tipo 'recogida'<br/>precio igual"]
  F --> G["Aviso al conductor + franja<br/>mapa, Navegar y «Llegué» al punto nuevo"]
  B -- "Sí" --> H["Pin fijo (409)<br/>chat o cancelar con cargo"]
```

## 5. Comparación con Divoox

| Pieza                              | Uber / DiDi               | Divoox antes          | Divoox ahora                                                                                              |
| ---------------------------------- | ------------------------- | --------------------- | --------------------------------------------------------------------------------------------------------- |
| Mover la recogida después de pedir | Uber sí, una vez          | No                    | Sí, una vez (`POST /datos/viajes/:id/recogida`)                                                           |
| Límite                             | Círculo gris              | —                     | Círculo de 500 m alrededor del punto con que pidió                                                        |
| Precio                             | Igual                     | —                     | Igual                                                                                                     |
| Aviso y ruta del conductor         | Sí                        | —                     | Aviso al celular, franja, mapa y «Navegar» al nuevo                                                       |
| «Llegué» y «no se presentó»        | En el punto vigente       | En el punto del viaje | En el punto nuevo (leen `viajes.origen_*`)                                                                |
| Con el conductor ya en el punto    | Pin fijo                  | —                     | Pin fijo (409)                                                                                            |
| Confirmar el pin antes de pedir    | Sí                        | Opcional              | Obligatorio: el mapa se abre antes de pagar                                                               |
| Llamadas en el viaje               | Número oculto, con rastro | No había botón        | «Llamar» con número oculto donde está encendido (EE. UU.), cada intento en `llamadas_viaje` y en la ficha |

## 6. Decisión

- Una vez, como Uber [REA]. El círculo se mide desde el punto con que se pidió (el de la cotización, que nunca cambia), no desde el último.
- Radio de 500 m [INF, el de Uber no se publica]: cabe el caso de la UNEG (unos 450 m) y no deja convertir el viaje en otro. Más lejos, se cancela y se pide otro.
- Precio igual: dentro de ese círculo el recorrido cambia poco. Para no tocar el dinero, la tarifa no se recalcula.
- Estados: buscando conductor y conductor en camino. Desde «Llegué», 409.
- Envíos: no (la recogida de un paquete es una dirección de un tercero).
- Se cambia el punto del viaje y no la cotización. Así «Llegué», «no se presentó», la hora de llegada, el mapa y la navegación del conductor usan el punto nuevo sin código aparte, y la cotización guarda el original para el círculo.
- Antes de pagar, si el pasajero no confirmó la recogida en el mapa, se abre el mapa con el pin fijo («Confirma el punto de encuentro»). Si lo movió, se vuelve a cotizar; si no, sigue al pago.
- Llamadas: con número oculto, igual que en los pedidos de comida, y solo donde la voz está contratada (EE. UU.). En Venezuela y Perú no aparece «Llamar»: el chat del viaje, que ya queda guardado, es la vía. Encender la voz en otro país es un cambio de una línea (`PAISES_LLAMADA_OCULTA`) más el contrato del proveedor.

## 7. Pruebas de aceptación

1. Con el conductor en camino, el pasajero mueve el pin 450 m: el viaje queda con el punto nuevo, la cotización con el original, el precio igual y una fila en `cambios_viaje` (tipo 'recogida').
2. El conductor ve la franja y el punto nuevo; «Llegué» en el pin viejo da 409 y en el nuevo, 200.
3. Un segundo cambio da 409 («Ya moviste el punto…»); la app deja de mostrar el botón.
4. Fuera del círculo: 409 y nada cambia.
5. Con «Llegué», el pin queda fijo (409).
6. Otro pasajero no puede mover un viaje ajeno (404).
7. Llamar: solo el pasajero o el conductor del viaje, solo donde está encendido; cada intento queda en `llamadas_viaje` y aparece en la ficha.
