# Autorización: billetera · fase-aviso-retiros-sin-fondo-23dic (commits 15e205c5a6, 95cded4408 y fbb49d8e1e)

Módulo: billetera
Tipo: normal
Autor: sesión «Driver señal» (rama fase-aviso-retiros-sin-fondo-23dic)
Ordenó: Gerencia
Cita: «Hace falta: donde se paga del fondo en bolívares (VE), si hay retiros pendientes y el fondo de quien debe pagarlos no los cubre, también con cero cargas, el equipo recibe solo «Falta cargar fondo en <ciudad>: N retiros, X Bs, el más viejo de hace N horas», en la campana y en «Para revisar». Una vez al día por ciudad, y desaparece al cargarlo. Y para ese caso, la alerta no debe decir «tiene dinero en la mano» por el saldo de vender.»
Commit: fbb49d8e1e

## Qué se cambia

Hay una tarea nueva del reloj, cada hora: avisarRetirosSinFondo, en apps/servidor/src/cajaGerente.ts. Por cada ciudad de Venezuela con retiros esperando, compara lo que suman en bolívares, a la tasa del día, con el fondo disponible del Gerente que debe pagarlos. Si no alcanza, también cuando nunca se cargó, deja una alerta para el equipo en la tabla de alertas de los Gerentes. Es una por día y por ciudad, con el texto «Falta cargar fondo en <ciudad>: N retiros, X Bs, el más viejo de hace N horas». Sale en la campana y en «Para revisar». La alerta se marca vista sola cuando el fondo cubre los retiros: en la pasada siguiente y también al cargar o firmar un fondo en bolívares (rutas/agentes.ts). La tarea se registra en la lista del reloj (rutas/operacion.ts). Además, en Venezuela con tasa, la alerta de la caja mira el fondo en bolívares aunque nunca se haya cargado, y ya no los dólares para vender. Una prueba vieja se ajusta porque daba por bueno ese caso. Se agregan la prueba nueva y el candado C-FALTA-FONDO-CIUDAD.

El segundo commit, 95cded4408, recoge lo que vio el suplente del dueño. Deja una sola alerta abierta por ciudad: la de hoy cierra la de ayer. Si la falta se resolvió sola hoy y vuelve, reabre la alerta. Vale la alerta del Gerente que paga ahora. Y no cuenta los retiros de las cuentas de revisión de las tiendas, que ningún Gerente puede pagar.

El tercer commit, fbb49d8e1e, sale de la verificación en la nube. La lista cerrada C-REVISOR-SIN-TRATO-ESPECIAL no deja que la caja nombre las cuentas de revisión, y Gerencia ordenó no agrandarla. Por eso retirosPagoMovil.ts, que ya está en esa lista, exporta una sola pieza: sqlRetiroQueGerentePuedePagar, los retiros que un Gerente puede pagar (ni de cuentas de prueba ni apartados por revisión). El aviso la usa en vez de armar la condición él mismo, y el resultado es el mismo.

## Por qué

Caso real, contado por Gerencia el 23 de diciembre: una ciudad tenía seis retiros esperando, el más viejo del 18 de diciembre. Su Gerente nunca tuvo carga en el fondo en bolívares. El servidor no lo deja pagar sin fondo, y eso está bien. Pero el equipo no se enteraba: el aviso de falta de fondo solo salía cuando el Gerente intentaba pagar. Encima, la caja decía «tiene dinero en la mano» por sus 200 USD para vender, justo lo contrario. Mientras tanto, los conductores esperan su dinero.

## Riesgo y consecuencias

No mueve dinero, ni toca el libro, los disparadores, el fondo ni los retiros. Solo escribe alertas para el equipo: como mucho una por ciudad y por día, y la marca de vista cuando se resuelven. No avisa al Gerente ni a los conductores. Si saliera mal, lo peor sería una alerta de más o de menos en la campana del equipo, o que la alerta de la caja no salga en un caso donde antes salía por los dólares para vender. Las lecturas son una consulta por hora sobre los retiros esperando, más el fondo de las ciudades que no alcanzan.

## Cómo se vuelve atrás

Se revierten los commits fbb49d8e1e, 95cded4408 y 15e205c5a6, en ese orden, y se publica por el tren. Tarda minutos. Las alertas que ya quedaron se pueden marcar vistas desde «Para revisar»; no hay otros datos que limpiar.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: el equipo se entera de qué ciudad tiene retiros esperando que el fondo en bolívares no cubre, aunque el Gerente nunca haya intentado pagar, y la caja deja de tomar sus dólares para vender como dinero para pagar.
Qué puede romper: no mueve dinero, pero el aviso abierto conserva hasta el día siguiente las cifras con que salió o se reabrió, y si una persona del equipo lo marca visto no vuelve hasta mañana aunque la ciudad siga sin fondo.
¿Puede esperar a la 1.0?: No, porque hay conductores esperando su dinero desde hace días y hoy el equipo no recibe ninguna señal para cargar el fondo.
