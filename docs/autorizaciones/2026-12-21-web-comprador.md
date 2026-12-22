# La página del seguimiento invita a la app Divoox (C-FLEX-COMPRADOR)

Módulo: web
Tipo: normal
Autor: sesión del comprador de Divoox Flex (Claude)
Ordenó: Gerencia
Cita: «la razón más pesada es porque ellos quieren mandarle a descargar la aplicación de clientes a los clientes y que allí ya les salga la foto del paquete y los traslados y el proceso de dónde va su paquete hasta llegar a su casa… ponga un piloto automático o algo que termine esto» (Richard, 21 dic 2026, pasado por Gerencia con el punto «La página /track invita a descargar la app»).
Commit: ae2fbc0cac

## Qué se cambia

En la web solo cambia la página pública del seguimiento de un paquete (`apps/panel/src/sitio/Seguimiento.tsx`, la que abre el número DVX en /track). Debajo del recorrido aparece una tarjeta «Sigue tu paquete con la app Divoox» / «Follow your package with the Divoox app» con el botón de Google Play. Sale solo mientras el paquete no está entregado y nunca en un iPhone, porque la app de clientes del iPhone hoy es solo de viajes (C-IPHONE-SOLO-VIAJES). La página no cambia lo que muestra del paquete ni lo que pide al servidor. El cambio entero del que esto forma parte: la ficha del paquete en la app Divoox (foto del producto, recorrido de China a la puerta, conductor en el mapa, chat y llamada por la app sin números) y la pestaña Cliente en Mi ruta de Driver.

## Por qué

Las empresas de Divoox Flex que traen mercancía de China (Somos China) quieren mandar a sus compradores a la app de clientes, porque ahí el comprador ve todo y confirma su punto, y el conductor lo encuentra, le escribe y lo llama sin perder tiempo. Hoy la página del seguimiento termina en el recorrido y no le dice al comprador que existe la app.

## Riesgo y consecuencias

Lo que puede salir mal en la web: que la tarjeta aparezca en un iPhone y mande a alguien a una app que todavía no abre paquetes, o que salga con el paquete ya entregado. Las dos condiciones están en el código (`!datos.final && !enIphone()`) y la tarjeta usa el mismo botón de Google Play del resto del sitio. No toca dinero, ni direcciones ni nombres: la página sigue sin mostrar datos personales. Afecta a quien abra un enlace de seguimiento.

## Cómo se vuelve atrás

Revertir el commit 7a5e2c87e0 por el tren (unos minutos): la página vuelve a terminar en el recorrido. No hay datos ni tablas que deshacer.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: el comprador que abre su enlace de seguimiento se entera de que la app Divoox le muestra la foto, el recorrido y al conductor, y puede escribirle y llamarlo sin compartir su número. Es lo que piden las empresas de Flex que traen mercancía de China.
Qué puede romper: solo la tarjeta nueva de esa página. Revisé el cambio: el módulo web solo toca Seguimiento.tsx; la tarjeta sale únicamente con el paquete sin entregar y nunca en iPhone; no muestra nombres ni direcciones; los textos en español e inglés no dicen startup, beta, pronto ni asistente virtual. Pedí la prueba que faltaba y ya está (tres casos, Android sin entregar, entregado e iPhone), pasa y cada condición se vio en rojo al quitarla. No toca dinero ni datos.
¿Puede esperar a la 1.0?: no. Lo ordenó Gerencia con palabras de Richard y los compradores de Somos China la necesitan ya.
