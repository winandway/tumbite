# Autorización: billetera · fase-caja-gerente-en-mano-23dic (commit b8747dbc1a)

Módulo: billetera
Tipo: normal
Autor: sesión «Driver señal» (rama fase-caja-gerente-en-mano-23dic)
Ordenó: Gerencia
Cita: «ARREGLO: que «en mano» en dólares reste solo lo pagado en dólares. Cada pago baja una sola caja, la suya. […] No cambies el libro, los disparadores ni ningún dato guardado.»
Commit: b8747dbc1a

## Qué se cambia

Solo cambia la lectura de la caja del Gerente de Zona (apps/servidor/src/cajaGerente.ts). «Debe tener en la mano», que está en dólares, ahora resta solo lo que el Gerente pagó en dólares. Lo pagado desde el fondo en bolívares, sean retiros por pago móvil o cobros en efectivo en bolívares, ya bajaba ese fondo y ahora no baja también los dólares. El total pagado válido se conserva y se parte en dos datos nuevos, uno por caja. El CSV muestra esas dos líneas, y las dos suman la línea de antes. La alerta de la caja mira la caja con la que paga el Gerente. En el panel del Gerente, «Todas mis zonas» muestra su fondo en bolívares, como ya lo hace su pestaña de Retiros. Una prueba vieja se ajusta, porque esperaba el número equivocado. Se agregan una prueba nueva y el candado C-CAJA-EN-MANO-UNA-CAJA.

## Por qué

En la prueba del 23 de diciembre, un retiro de 2 USD pagado en bolívares bajó bien el fondo, de 5.000 a 3.118,46 Bs. Pero además bajó «en mano» de 50 a 48 USD. Con cada pago en bolívares, el número en dólares que ven el equipo y el Gerente se aleja más de la verdad. En producción lo ve un solo Gerente. La alerta de «tiene dinero en la mano» también podía salir cuando su fondo en bolívares estaba en cero y no tenía con qué pagar.

## Riesgo y consecuencias

Es una lectura: no escribe en la base, ni toca el libro, ni los disparadores, ni ningún pago. Si sale mal, lo peor es un número equivocado en la caja del Gerente, en su CSV o en la alerta del equipo. Nadie cobra ni paga de más por esto. El Gerente que solo maneja dólares ve las mismas cifras que antes, y la prueba lo comprueba. Lo único distinto para él es su CSV, que trae una línea más, la de lo pagado desde el fondo en bolívares, en 0,00.

## Cómo se vuelve atrás

Se revierte el commit b8747dbc1a y se publica por el tren. Tarda minutos y no deja datos que limpiar.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: «En mano» deja de bajar dos veces con cada pago hecho en bolívares, así que el equipo y el Gerente vuelven a ver en dólares lo que de verdad queda, y la alerta mira la caja con la que se paga.
Qué puede romper: Solo lo que se lee en la caja del Gerente, su descarga y la alerta del equipo, donde un error mostraría un número equivocado o callaría un aviso, sin mover dinero, y la descarga trae ahora dos líneas de pagos donde antes traía una.
¿Puede esperar a la 1.0?: No, porque con ese número se le piden cuentas al Gerente sobre dinero de Divoox y cada pago en bolívares lo aleja más de la verdad.
