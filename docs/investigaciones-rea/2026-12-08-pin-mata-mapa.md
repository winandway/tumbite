# C-PIN-MATA-MAPA · Con el PIN del pasajero, el mapa no bloquea el inicio (8 dic 2026)

Orden de Richard por Gerencia, urgente de operación. Todos los países. Moto, Carro y todo viaje de pasajeros.

## Caso real

Un estudiante pidió una moto desde su salón en una universidad. Al motorizado no lo dejan entrar a universidades ni residencias. Tuvo que llegar hasta el salón para poder empezar, porque la app exigía estar en el punto marcado.

## Evidencia y límites

- [OBS] Código del servidor (`apps/servidor/src/rutas/viajes.ts`, paso del conductor). Candados de distancia encontrados:
  - «Llegué»: a 200 m del punto más la precisión del GPS (tope 300 m), con ubicación de menos de 2 minutos (C-VIAJE-PASOS-REALES).
  - «Iniciar»: solo desde «conductor_llego» (la base no tiene la transición asignado → en_curso). Fuera del radio: con código a cualquier distancia, sin código hasta 1 km (C-INICIO-FUERA-DEL-PUNTO, rama del mismo día, fusionada aquí).
  - «No se presentó»: exige el punto (C-NO-SHOW-EN-EL-PUNTO) y la espera gratis cumplida. Se deja igual: el pasajero no está, no hay PIN posible.
  - Aceptar: no mira distancia al punto (solo elegibilidad y oferta).
  - Tiempo de espera: cuenta desde `llego_en`, que pone la base al pasar a «conductor_llego».
- [OBS] El pasajero solo veía el PIN si la ciudad lo exigía (`pin_requerido`); en ciudades con «nunca» no lo veía.
- [OBS] Pruebas en rojo: `apps/servidor/src/rutas/pinMataMapa.test.ts` («a 600 m del punto y sin Llegué…») falla con el código anterior (respondía 400/409).
- [INF] Uber y DiDi: el conductor empieza con el PIN del pasajero; un cambio de recogida grande recalcula la tarifa y el pasajero la ve en su app. Sin verificación con REA ni documentación citada en esta ficha (urgencia de operación): pendiente confirmar con fuentes públicas.
- [NV] Reglas internas de Uber/DiDi sobre umbrales exactos (1 km es decisión de Richard).
- REA: no se corrió sobre el paquete compilado por la urgencia (la metodología permite ir directo a la prueba en rojo en una emergencia con causa clara). Queda pendiente la pasada de REA sobre Driver compilado.

## Diagrama

```
asignado ──PIN correcto (cualquier distancia)──► [conductor_llego por dentro] ──► en_curso
   │                                         └─ >1 km y precio distinto ─► pasajero acepta ─► reintenta ─► en_curso
   └─ «Llegué» (200–300 m) ─► conductor_llego ──PIN / o sin PIN ≤1 km──► en_curso
PIN errado: 409, cuenta intento (5). Sin PIN >1 km: 409 «pídele su PIN».
```

## Decisión

- Con el PIN correcto el viaje empieza a cualquier distancia, también sin «Llegué» (el servidor marca la llegada por dentro).
- En ciudades sin código el PIN es opcional y el pasajero lo ve siempre.
- Hasta 1 km el precio no cambia. Más de 1 km: precio desde el punto real con la tarifa copiada del viaje; el pasajero acepta en su app (`POST /datos/viajes/:id/recogida-real`). Con tarjeta el precio no sube; con precio de la zona no cambia. Si el pasajero rechaza, solo se empieza a menos de 1 km del punto.
- Cada inicio queda en `inicios_viaje` (punto real, distancia, con PIN) y lejos del punto deja la alerta `inicio_fuera_recogida` en Alertas antifraude, sin bloquear.
- Pasajero: «Voy a la entrada» y «Estoy afuera» (`POST /datos/viajes/:id/aviso-conductor`): mensaje en el chat del viaje y aviso de la app, sin SMS.

## Pruebas de aceptación

- `apps/servidor/src/rutas/pinMataMapa.test.ts` (5 pruebas), `fase3.test.ts` (C-VIAJE-PASOS-REALES), `ajustesViaje.test.ts`, `regalosDivoox.test.ts`.
- Driver `src/viajes/pinMataMapa.test.ts`; cliente `src/viajes/pinMataMapa.test.ts`; candado visual «El PIN mata el mapa».
