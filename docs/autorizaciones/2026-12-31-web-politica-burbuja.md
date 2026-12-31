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

Contesta:
Qué gana:
Qué puede romper:
¿Puede esperar a la 1.0?:

(Vacía a propósito: la escribe revisor-calidad, dueño del módulo, o su suplente. El autor no la llena ni firma.)
