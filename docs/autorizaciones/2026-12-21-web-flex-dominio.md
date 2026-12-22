# Divoox Flex: software gratis, etapas internacionales en el seguimiento y el subdominio flex.divoox.com

Módulo: web
Tipo: normal
Autor: sesión Flex China (Claude)
Ordenó: Richard
Cita: «ponga un piloto automático o algo que termine esto. Si ya usted sabe qué es lo que falta, ¿para qué te quedas pensando?»
Commit: a3ef4aff22

## Qué se cambia

Tres cambios en la web pública, los tres de Divoox Flex:

1. e49c20920c: la página de Flex y las guías «Empieza con Divoox Flex» y «Tu billetera» dicen que el software es gratis, sin mensualidades, que Divoox cobra solo por paquete entregado y que la empresa pone la logística física y Divoox la tecnología. La guía de manifiestos dice «empresa de carga» en vez de «agente de carga» (C-UN-SOLO-NOMBRE).
2. 72804978cc: la página pública de seguimiento (`Seguimiento.tsx`) muestra las etapas internacionales que marca la empresa («Recibido en el país de origen», «En tránsito internacional», «En aduana», «Salió de aduana», «Llegó al país de destino») y ordena los pasos por fecha. La foto del producto no sale ahí.
3. a3ef4aff22: los botones de la página de Flex llevan a flex.divoox.com desde divoox.com (`EnlaceFlex`). «Empieza con Divoox Flex» dice que el panel está en flex.divoox.com.

## Por qué

Richard, por Gerencia, el 21 dic 2026. El software de Flex es gratis y se gana por paquete entregado. La importadora de China marca las etapas del contenedor para que quien recibe vea por dónde va su paquete. Flex es una división con su propio subdominio, y ahí se le entrega la cuenta a la importadora.

## Riesgo y consecuencias

Un texto que no coincida con la pantalla, o un botón que lleve al lugar equivocado. Las pruebas de la carpeta del sitio pasan: 686 pruebas, con los candados de textos públicos, datos reales, Motodrivers y «Agente». No toca dinero ni datos. divoox.com/flex y divoox.com/panel/business siguen funcionando igual.

## Cómo se vuelve atrás

Revertir el commit que haga falta por el tren, en unos minutos. Los botones vuelven a ser enlaces internos y el seguimiento vuelve a mostrar solo los estados.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: La página de Flex y sus guías dicen la verdad del modelo (software gratis, se cobra por paquete entregado), el seguimiento público muestra las etapas internacionales del contenedor y la importadora recibe su cuenta en flex.divoox.com.
Qué puede romper: Un botón que lleve al host equivocado o un texto desfasado; medí que las pruebas de apps/panel/src/sitio pasan completas (97 archivos, 579 pruebas) y que el enlace cae a ruta interna cuando el host ya es el de Flex o es de pruebas.
¿Puede esperar a la 1.0?: No. Orden de Richard para entregar la cuenta a la importadora en flex.divoox.com.
