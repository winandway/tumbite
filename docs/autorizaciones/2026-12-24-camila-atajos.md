# Camila reconoce los problemas que la bandeja de repetidos encontró

Módulo: camila
Tipo: normal
Autor: desarrollo de Camila (sesión de problemas repetidos)
Ordenó: Richard
Cita: Con la bandeja de problemas repetidos ya en vivo, Richard escribió en el chat (24 dic 2026): «dame los cinco problemas más repetidos y buscale automaisacion». Ese mismo día, para este módulo, había escrito: «autorizo romper el congelamiento de camila».
Commit: ad2c5a6f055

## Qué se cambia

Todos los países. Candado C-CAMILA-ATAJOS-REPETIDOS.

- Un archivo nuevo, `apps/servidor/src/camila/atajosRepetidos.ts`, con cuatro atajos que Camila contesta desde el código, sin modelo: el código que la app no acepta, la app para recibir pedidos (Divoox Driver), cómo cancelar una búsqueda y cómo pedir un taxi (guía de carro en vez de la de moto).
- Su enganche en `cerebro.ts`, junto al atajo que ya existe para «no me llega el código», y un parámetro más en `respuestaFrecuente`.
- No hay tablas, columnas, rutas ni tareas nuevas. No se llama al modelo ni se escribe nada nuevo en la base.

## Por qué

El análisis de las conversaciones reales mostró esos cuatro casos entre los más repetidos. La app ya los resuelve, pero Camila no los reconocía y la persona se quedaba sin respuesta útil.

## Riesgo y consecuencias

- Un atajo podría dispararse con un mensaje que hablaba de otra cosa. Por eso el del código excluye cupones y el código del viaje, y el de cancelar excluye al conductor y todo mensaje que hable de un cobro o una devolución.
- Los atajos van después de dinero, molestia, regalo, cupón, estado de la cuenta, papeles y redes: no les quitan el paso.
- No toca dinero, saldos, cobros ni la verificación de identidad.

## Cómo se vuelve atrás

Revertir el cambio en un tren. No deja datos.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: Camila contesta al instante, sin costo de modelo, tres consultas repetidas (código del celular, app de conductor y cancelar la búsqueda) y da la guía de carro a quien pide taxi.
Qué puede romper: una frase no prevista puede recibir una respuesta fija en lugar de la del modelo o la del equipo, sin abrir caso.
¿Puede esperar a la 1.0?: Sí. Podría esperar, pero Richard pidió automatizar estos problemas y autorizó romper el congelamiento de Camila; el riesgo es acotado y se revierte sin dejar datos.

El dueño devolvió el cambio dos veces (falsos positivos de seguridad, dinero y otros códigos; reporte de fallo saltado; un botón mal nombrado) y lo aprobó a la tercera, con cada frase devuelta como prueba negativa.
