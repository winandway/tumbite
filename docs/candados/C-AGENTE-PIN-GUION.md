## C-AGENTE-PIN-GUION · El guion del Agente Divoox crea el PIN como la pantalla (30 nov 2026, Gerencia) — todos los países · guiones y servidor de pruebas

- Qué se rompió: «Agente Divoox de punta a punta» (probar-agente en la vista previa de cada rama y en staging) caía con «pagar: 409 Primero crea tu PIN de 4 números» desde que el PIN es obligatorio para pagar y vender.
- Causa real: el guion pagaba y vendía sin PIN, y el agente de prueba es una cuenta fija que se reutiliza.
- Qué se hizo: el armado del diagnóstico borra el PIN del agente de prueba en cada corrida (y le da un tope de ventas del día alto para que muchas corridas no choquen). El guion comprueba que pagar sin PIN se frena con el campo pin_falta, que un PIN débil no sirve, crea el PIN por su ruta y lo usa en cada pago y venta. El caso «sin fondo» lleva el PIN, así el 409 que espera es por el fondo y no por el PIN.
- Cómo comprobar: correr probar-agente contra un servidor local. Con el guion viejo cae con el mismo 409; con el nuevo pasa, dos veces seguidas con la misma cuenta.
- Qué NO tocar: no se quita el PIN obligatorio para que el guion pase.
