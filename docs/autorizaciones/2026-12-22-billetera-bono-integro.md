# Protección del saldo transferido

Módulo: billetera
Tipo: emergencia
Autor: sesión de soporte de Valencia
Ordenó: Richard
Cita: «arregla eso de raíz para todas las ciudades. Revisa también si hay otros usuarios a los que les haya pasado lo mismo y corrígelo. Y push.»
Commit: e94d86aa73

## Qué se cambia

Al cerrar un regalo intacto se reconoce la diferencia positiva entre el crédito original y el nuevo en el mismo lote. Se incluye al calcular el vencimiento y consultar el total.

## Por qué

Dos usuarios de Valencia perdieron un dólar cada uno. Se verificaron 36 traslados y se restituyeron los dos faltantes en el saldo de conductor.

## Riesgo y consecuencias

Duplicación del saldo o pérdida de crédito en futuras activaciones. La referencia única, la moneda y el vínculo entre ambos asientos limitan la operación. Las pruebas incluyen reintento y vencimiento.

## Cómo se vuelve atrás

Si se detecta un fallo, suspender los traslados afectados y revertir e94d86aa73 por la ruta verificada antes de reanudarlos. Mantener los dos asientos compensatorios. Comprobar conciliación y saldo tras la publicación.
