# Divoox Flex · el comprador sigue su paquete en la app (21 dic 2026)

Orden de Richard por Gerencia, 21 dic 2026: «quieren mandarle a descargar la aplicación de clientes a los clientes y que allí ya les salga la foto del paquete y los traslados y el proceso de dónde va su paquete hasta llegar a su casa… es más fácil llegar a donde está el cliente, buscar la ubicación, mandarle mensajes, llamarlo». Todos los países · servidor, app Divoox (Android y web), Driver, web y Docs. Candado C-FLEX-COMPRADOR.

## Referencias y evidencia

Amazon (Map Tracking y Photo on Delivery), DHL (seguimiento por escaneos con aduana), FedEx Delivery Manager, UPS My Choice y Mercado Libre (seguimiento del envío en la app).

- [REA] Nuestra página pública de seguimiento en el sitio de pruebas, inspeccionada con `inspect_web_page` (evidencia `ev_a245ad796ad0907d75aeedf418e254e5f5ef0669fc9b5d78f915116cf9d52daa`): solo el campo del número y el historial de estados; no invita a la app ni muestra foto, mapa ni contacto. Es el «antes».
- [REA] Artículo público «Package tracking» de Wikipedia (`ev_9fcd251ea44dda5ab6972ccad56020d7c64da3ab31f6d7a77d506c322aafdac6`): el seguimiento de las empresas grandes se arma con eventos de escaneo (llegada o salida, lugar, hora y estado) más la ubicación del vehículo en tiempo real, y termina con la prueba de entrega.
- [REA] FedEx Delivery Manager (`ev_4cedb45472676571a3bb85115e6d2ff0bc0b2ce8b653f64115ebd0f08f53dcfa` y `ev_eab0724b7aee4f72fa170c9f124418851f30d0a616f6c34137dbe3c7e949bed1`): la página carga sus imágenes de «POD Track» (foto de la prueba de entrega en el seguimiento), el ícono de mapa y los botones de App Store y Google Play; el texto quedó tras su verificación anti robots y no se forzó.
- [REA] Amazon (`ev_503ea6f73c2f3bb7c161847740481d266ee1aa6382a48c469b1650d4b57af762`): página vacía para el navegador automático; no se forzó.
- Paquete de evidencia: `evidencia-rea-2026-12-21-flex-comprador.json.gz`, SHA-256 `b54d6cee71d0a5d101bc98c982bd9006fb359316690adf93634f247c65d344c0` (cinco registros).
- [DOC] Amazon publica que el cliente ve en el mapa al conductor cuando faltan pocas paradas («Map Tracking»), recibe la foto de la entrega («Photo on Delivery»), y puede llamar o escribir al conductor por la app sin ver su número.
- [DOC] DHL y Mercado Libre muestran la línea de tiempo por etapas (recibido en origen, en tránsito internacional, en aduana, liberado, en el país, en el centro, en reparto, entregado) y avisan por la app en cada etapa.
- [DOC] UPS My Choice y FedEx Delivery Manager vinculan los paquetes a la cuenta por la dirección o el teléfono confirmado; a quien no tiene cuenta le dejan seguir por número.
- [INF] La regla de cuándo se enciende el mapa (cuántas paradas antes) no es pública; tomamos cinco paradas y señal de menos de diez minutos.
- [NV] Los tiempos internos de Amazon para borrar el chat al cerrar la entrega.

## Diagrama

```
Empresa carga el envío ─► SMS o correo al comprador con /track/DVX… (topes de costo de SMS)
   ├─ Android con la app: el enlace abre la ficha en la app (/package/DVX…)
   ├─ iPhone (app solo de viajes, C-IPHONE-SOLO-VIAJES): la web /track, sin invitación
   └─ Sin la app: la web /track invita a Google Play
Cuenta con el celular confirmado por SMS (o el correo) ─► el envío queda suyo («Mis paquetes»)
Ficha: foto del producto · empresa · etapa y llegada estimada · línea de tiempo completa
   · conductor en el mapa (≤ 5 paradas, señal < 10 min) · ubicación con pin (C-FLEX-UBICACION)
   · chat y llamada por la app, sin números (ruta aceptada, en carga o en curso, parada pendiente)
   · al entregar: foto y lugar de la entrega; el chat se cierra
Driver: pestaña «Cliente» con mensajes y «Llamar por la app»; la llamada que entra suena en toda la ruta.
Reloj: aviso al comprador en cada etapa (origen, tránsito, aduana, país, centro, traslado), una vez.
```

## Comparación con Divoox antes del cambio

| Antes                                               | Grandes                                | Ahora                                                    |
| --------------------------------------------------- | -------------------------------------- | -------------------------------------------------------- |
| «Mis paquetes» con estado y ubicación, sin ficha    | Ficha completa del paquete             | Ficha con foto, línea de tiempo, llegada, mapa y entrega |
| Vínculo por teléfono aunque no estuviera confirmado | Teléfono confirmado o correo           | Solo celular confirmado por SMS y único, o el correo     |
| El conductor llamaba al número del cliente          | Chat y llamada por la app, sin números | Chat y llamada por la app; el número no se muestra       |
| Sin avisos de etapas internacionales                | Aviso en cada etapa                    | Aviso en cada etapa, una vez por persona                 |
| La web /track no invitaba a la app                  | Invitan a la app                       | Invita a Google Play (menos en iPhone)                   |

## Decisión

Rutas nuevas en `apps/servidor/src/flexComprador/` (sin pisar `flex/`, donde trabaja la sesión de Somos China), tablas nuevas `flex_mensajes`, `flex_mensajes_vistos` y `flex_llamadas`, la misma pieza de chat (`ChatPedido`) y de llamada (`LlamadaPorApp`, LiveKit) que los viajes. La línea de tiempo vive en `packages/compartido/src/flexComprador.ts`.

## Pruebas de aceptación

- El paquete solo aparece en la cuenta con el celular confirmado y único (prueba en rojo: sin la confirmación, se vinculaba).
- La ficha de otra persona responde 404; la ficha pública no trae datos privados.
- El chat no deja pasar números y se cierra al entregar (prueba en rojo).
- Los avisos de etapa no se repiten (prueba en rojo).
- La llamada suena, se contesta y termina.
