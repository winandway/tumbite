# Camila: «No usé mis datos» no es un pedido

Módulo: camila
Tipo: normal
Autor: desarrollo de Camila (sesión fase-camila-web-sin-boton-26dic)
Ordenó: Gerencia
Cita: «autorizo romper el congelamiento de camila para quitar el permiso de IA, el aprendizaje y que lo reporto abra un caso» (Richard, 26 dic 2026, hacia las 04:29 UTC). Que esta frase cubre este commit lo decidió Gerencia (control), no Richard: no es función nueva, es la corrección de un defecto del mismo trabajo autorizado por esa frase (el detector de «no usen mis datos» es la salida que reemplaza al permiso de IA y todavía no está en main); el arreglo solo estrecha ese detector.
Commit: 6b1262704cc501e631c2d54a9470a1736f8c35ba, 866737c2b9603c6b982a6754f1f0685d493f8104

## Qué se cambia

Todos los países. En `atencionPersonas.ts`, la función que reconoce a quien pide que no se usen sus datos aparta el pasado («usé», «utilicé») antes de quitar los acentos. «No usé mis datos, estaba con wifi» deja de tomarse como ese pedido. Lleva su prueba. Nada más del módulo cambia.

## Por qué

Sin acentos, «no usé mis datos» quedaba igual que «no use mis datos», que sí es un pedido. A quien solo contaba algo se le dejaba de contestar al momento y se le abría un caso para el equipo.

## Riesgo y consecuencias

- Quien pida «no use mis datos» y le ponga un acento de más por error ya no se reconoce por esa frase. Las demás formas siguen igual.
- Sin tabla, columna, escritura ni llamada nueva al modelo. Sin probar en esta máquina: lo prueba la nube.

## Cómo se vuelve atrás

Revertir ese commit. Vuelve el falso positivo y nada más. No hay datos que deshacer.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: quien cuenta «No usé mis datos» o «No utilicé mis datos» ya no queda apartado de Camila como si hubiera hecho el pedido, y «No usés mis datos» y «No utilicés mis datos» siguen contando como pedido.
Qué puede romper: quien quiera pedirlo y escriba «no usé mis datos» con un acento de más no se reconoce por esa frase; las demás formas del pedido no cambian.
¿Puede esperar a la 1.0?: No. Corrige un defecto del detector que reemplaza al permiso de IA y tiene que salir junto con él.
