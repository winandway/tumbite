# Código que no coincide: por qué falló y qué salida tiene (20 dic 2026)

Arreglo de emergencia (un conductor perdió una carrera con el pasajero al lado). La ficha se escribe
después del arreglo, como permite la metodología. Aplica a todos los países.

## Evidencia propia (base de producción, solo lectura)

- [OBS] Viaje `d8166d03…` de El Vigía, 20 dic: aceptado 19:51, «Llegué» 19:56, cinco códigos errados
  hasta el tope, soltado 20:02 y cancelado por el pasajero 18 segundos después.
- [OBS] Últimos 21 días: 408 viajes asignados; 7 con al menos un código errado; 3 llegaron al tope de
  cinco; de los 7, cinco terminaron cancelados o en «no se presentó» y dos terminaron bien.
- [OBS] El pasajero ve su código en vivo desde el servidor (`viajesPasajero.ts`): la app no muestra un
  código guardado de otro viaje.
- [NV] Qué números se escribieron en esos viajes: el sistema solo guardaba un contador. Desde este
  arreglo queda cada intento en `intentos_codigo_viaje`.

## Referencia del mercado

- [DOC] Uber («PIN verification», blog para conductores): el viaje no empieza hasta escribir el PIN
  correcto y el conductor tiene 5 intentos. https://www.uber.com/blog/pin-verification-drivers/
- [DOC] Uber («Verify your ride»): el pasajero ve su PIN en su app y recibe la confirmación cuando el
  conductor lo escribió bien; además ofrece la verificación automática sin dictar el número.
  https://www.uber.com/en-AU/blog/verify-your-ride
- [NV] Qué hace Uber al agotar los cinco intentos: sus páginas públicas no lo dicen.
- [INF] Uber resuelve el «no me sirve el número» con una segunda vía que no depende de dictarlo (la
  verificación automática entre los dos teléfonos). Nuestra segunda vía equivalente es la confirmación
  del pasajero en su app («Ya estoy con mi conductor»), que tampoco depende de dictar el número.

## Decisión

Se conserva el estándar (cinco intentos por código) y se agrega la salida que faltaba: aviso al
pasajero con su código en cada error, código nuevo al quinto error (hasta dos veces) y confirmación del
pasajero desde su app. Candado: `docs/candados/C-PIN-CON-SALIDA.md`.

## Pendiente de medir

Con `intentos_codigo_viaje` ya se puede responder por qué falla un código (`parecido`). Revisar la
tabla cuando haya veinte casos y decidir si hace falta la verificación automática como la de Uber.
