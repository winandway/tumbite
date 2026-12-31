# Web pública de Divoox · la política de privacidad dice que cada corte guarda si el botón flotante estaba a la vista

Módulo: web
Tipo: normal
Autor: desarrollador (rama fase-burbuja-driver)
Ordenó: Gerencia (sesión coordinadora, 31 de diciembre de 2026, tras la lectura previa del auditor de tiendas)
Cita: «Política de privacidad, en la lista de cómo estaba el teléfono en cada corte. ES: «si el botón flotante estaba a la vista y si diste ese permiso». […] Pon al día la fecha y respeta sus candados.»
Commit: 42ff8bc32c8

## Qué se cambia

Solo `apps/panel/src/sitio/legales.ts` y su prueba, en español e inglés: en la sección 2, el párrafo de la bitácora de cortes que dice cómo estaba el teléfono suma «si el botón flotante estaba a la vista y si diste ese permiso». La fecha ya era el 31 de diciembre de 2026 y no cambia. No hay nada que aceptar.

## Por qué

El experimento de la burbuja de Driver (C-BURBUJA-DRIVER) guarda ese dato en cada corte de ubicación de quien está en una de sus dos listas. La política nombra todo lo que guarda esa bitácora; sin esta frase quedaría incompleta. El auditor de tiendas lo pidió antes de enviar la Driver que lleva la burbuja.

## Riesgo y consecuencias

Es solo texto. El riesgo es publicarla sin la app que lo guarda, o dejarla si el experimento se retira: diría de más. No toca pantallas, rutas, dinero ni datos.

## Cómo se vuelve atrás

Revertir el commit por el tren. No hay datos que deshacer.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: La política nombra el dato nuevo que guarda la bitácora de cortes de quien está en el experimento: si el botón flotante estaba a la vista y si dio el permiso. Sin la frase, la Driver con la burbuja guardaría algo que la política no dice.
Qué puede romper: No toca pantallas, rutas ni datos; es una frase en español y en inglés, con su prueba. Si se publica antes de que alguien entre al experimento, o si el experimento se retira y la frase se queda, la política dice de más y hay que quitarla. La Driver que guarda el dato no debe llegar a nadie antes de que la frase esté publicada.
¿Puede esperar a la 1.0?: No. Según la sesión coordinadora, Richard ordenó hoy terminar y publicar la burbuja con prioridad total, y el auditor de tiendas pidió esta frase antes de enviar esa Driver. La burbuja no puede salir sin ella.

## Firma

Revisado-por: revisor-calidad, dueño del módulo web (31 de diciembre de 2026), sobre 42ff8bc32c8, revisado dentro de 36c279d40b9.

Firmo solo la frase del botón flotante en la sección 2, en los dos idiomas, y su prueba (en verde en la Mac). Debe publicarse en el mismo tren que el servidor y antes de que la Driver con la burbuja llegue a un conductor. Richard no escribió la frase de romper el congelamiento: el cambio pasa porque el dueño contesta que no puede esperar. No miré la salud de la web en producción.
