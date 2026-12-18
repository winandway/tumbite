# Autorización: despacho · conductor de prueba en zona de prueba

Módulo: despacho
Tipo: normal
Autor: sesión «Driver iPhone / mínimo por plataforma», rama fase-tren-conductor-prueba-zona-prueba
Ordenó: Gerencia (por orden de Richard, 18 dic 2026)
Cita: «es una herramienta del equipo para pasar la revisión de Apple… solo para cuentas ya marcadas como de prueba; a una cuenta real le responde 403… una cuenta de prueba en una zona de prueba nunca recibe ni ve viajes reales»
Commit:

## Qué se cambia

Tres piezas, todas solo en el servidor (candado C-CONDUCTOR-PRUEBA-ZONA-PRUEBA):

1. `PUT /admin/conductores/:id/ciudad` y `GET /admin/conductores/:id/ciudades-destino` (rutas/conductorPapeles.ts): en producción, el equipo puede pasar a una zona interna de pruebas («Novi (pruebas)») SOLO a una cuenta ya marcada como de prueba (`usuarios.es_prueba = 1`). A una cuenta real le responde 403 (antes 404) y la zona no se le ofrece. El cambio queda en la auditoría con quién lo hizo (la que ya existía, `conductor.ciudad`).
2. Reparto de viajes (operaciones.ts, `candidatosParaOperacion`): una condición más en la consulta: un conductor de prueba en zona de prueba solo es candidato de un viaje cuyo cliente también es de prueba.
3. Reparto de comida (rutas/operacion.ts): el mismo filtro (`quitarPruebaConReales`, pieza nueva en pruebaSinReales.ts) sobre los repartidores candidatos de un pedido.

## Por qué

Apple pide (mensaje del 31 oct y dictamen del auditor de tiendas del 18 dic) un video en iPhone físico de un conductor que trabaja, en la zona de pruebas de Novi. Hoy no hay forma por el camino normal: el registro nunca asigna una zona «(pruebas)», el panel las esconde y rechaza en producción, y ningún conductor de Novi tiene carro aprobado. Sin esto, la cuenta de revisión no puede enseñar el flujo y Driver no sale en la App Store. La cuenta de revisión de Apple NO se toca (no se aprueba ni se mueve).

## Riesgo y consecuencias

Toca el reparto, que es de alto riesgo, pero el filtro solo aplica a cuentas marcadas de prueba EN una zona de pruebas: ningún conductor real (hoy ninguno está en una zona «(pruebas)») cambia de comportamiento. Si la condición estuviera mal escrita, el peor caso es que una cuenta de prueba no reciba un viaje de prueba, o que la consulta de candidatos falle (un viaje sin ofrecer): por eso la prueba cubre el reparto de punta a punta (conductor real y zona real siguen recibiendo igual). La zona de pruebas se reconoce por su nombre, igual que ya hacen el registro y el panel. Nada de dinero ni de tablas nuevas.

## Cómo se vuelve atrás

Revertir el commit y publicar por el tren (unos minutos). Para cerrar la puerta sin publicar: quitar la marca de prueba a la cuenta o sacarla de la zona de pruebas desde el panel.

## Respuesta del dueño

<!-- La escribe el dueño del módulo (jefe-operaciones) o su suplente, nunca el autor. Pendiente. -->

Contesta: pendiente (jefe-operaciones)
Qué gana: pendiente
Qué puede romper: pendiente
¿Puede esperar a la 1.0?: pendiente
