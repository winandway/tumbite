/* global document */
// Manual de arranque de Divoox Flex para importadoras que envían de China (Somos China, 22 dic 2026).
// Arma tres PDF verticales, a una columna y con el logo arriba (regla de Richard del 12 dic 2026):
// español, inglés y chino simplificado. Las capturas salen de scripts/docs/capturas-manual-flex-china.mjs
// (panel real en un servidor local) y de las capturas reales de la app del comprador (C-FLEX-COMPRADOR).
// Sin precios: el modelo es software gratis y cobro solo por paquete entregado (C-FLEX-COBRO-POR-ENTREGADO).
// Uso: CAPTURAS=<carpeta> LETRAS=<apps/panel/public/letras> SALIDA=<carpeta> node scripts/docs/manual-flex-china.mjs
/* eslint-disable security/detect-non-literal-fs-filename, security/detect-object-injection -- guion local */
import { readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';

const RAIZ = join(import.meta.dirname, '..', '..');
const CAPTURAS = process.env.CAPTURAS;
const LETRAS = process.env.LETRAS ?? join(RAIZ, 'apps', 'panel', 'public', 'letras');
const SALIDA = process.env.SALIDA;
if (!CAPTURAS || !SALIDA) throw new Error('Faltan CAPTURAS y SALIDA');
mkdirSync(SALIDA, { recursive: true });

const logo = readFileSync(
  join(RAIZ, 'identidad-divoox', 'Divoox_Vectoriales', '01_Logo_Completo_Fondo_Claro.svg'),
  'utf8',
);
const logoDato = `data:image/svg+xml;base64,${Buffer.from(logo).toString('base64')}`;
// Si existe la misma captura en JPEG (más liviana), se usa esa.
const img = (nombre) => {
  const jpg = join(CAPTURAS, nombre.replace(/\.png$/, '.jpg'));
  if (existsSync(jpg)) return pathToFileURL(jpg).href;
  const ruta = join(CAPTURAS, nombre);
  if (!existsSync(ruta)) throw new Error(`Falta la captura ${nombre}`);
  return pathToFileURL(ruta).href;
};

const PANEL = 'divoox.com/panel/business';
const SOPORTE = 'support@divoox.com';

// Cada idioma: textos y qué capturas usa (zh usa el panel en inglés con ejemplos de Yiwu y Shenzhen).
const M = {
  es: {
    archivo: 'Divoox Flex - Manual de arranque - Español.pdf',
    lang: 'es',
    cap: 'es',
    comprador: 'es',
    titulo: 'Manual de arranque',
    subtitulo: 'De China a la puerta de tu comprador, con Divoox Flex',
    preparado: 'Preparado para Somos China · Centro Industrial y Empresarial de Valencia, Carabobo',
    fecha: 'Diciembre de 2026',
    cabecera: 'Divoox Flex · Manual de arranque',
    pagina: 'Página',
    figura: 'Figura',
    modeloTitulo: 'Cómo trabajamos juntos',
    modelo: [
      '<strong>Tu empresa pone la logística física:</strong> recibe la mercancía en China, la consolida, la transporta, la pasa por aduana y la recibe en su centro de Valencia.',
      '<strong>Divoox pone la tecnología:</strong> el panel de empresas, las etiquetas, los manifiestos, el seguimiento de cada paquete, la app Divoox para tus compradores y los conductores de Divoox Driver para la última milla.',
      '<strong>El software no tiene costo.</strong> Divoox cobra solo por cada paquete entregado.',
    ],
    entrar: `Tu panel está en <strong>${PANEL}</strong>. Entras con tu cuenta de Divoox de siempre.`,
    indiceTitulo: 'Los doce pasos',
    pasos: [
      {
        t: 'Entra con tu cuenta de Divoox y acepta la empresa',
        p: [
          'Entra al panel de empresas con tu cuenta de Divoox de siempre y acepta la empresa; si olvidas la clave, la recuperas por WhatsApp.',
          'Abre el enlace de la invitación que te mandó Divoox. Escribe tu clave de siempre, toca «Entrar» y después «Aceptar la propiedad». No hace falta crear una cuenta nueva.',
          'Si no recuerdas la clave, toca «¿Olvidaste tu contraseña?», elige «Por WhatsApp» y toca «Mandarme el código». Con ese código creas una clave nueva.',
          'Divoox nunca manda claves por correo ni te las pide. Si el enlace venció, escríbenos y te mandamos uno nuevo.',
        ],
        f: [
          ['01-invitacion', 'La página que abre el enlace: entras con tu cuenta de siempre.'],
          ['01b-recuperar', 'Si olvidaste la clave, la recuperas por WhatsApp.', 'celular'],
        ],
      },
      {
        t: 'Completa los datos de tu empresa y tu centro',
        p: [
          'En «Inicio» verás «Primeros pasos»: una lista con lo que falta y un botón para cada paso.',
          'En «Perfil» revisa la razón social, el número fiscal (RIF), la dirección fiscal y el representante.',
          'En «Centros» ya está tu centro de Valencia. Revisa la dirección y el punto en el mapa: de ahí salen las rutas. Puedes agregar tu almacén de origen en China.',
        ],
        f: [
          ['02-inicio', 'El inicio del panel, con «Primeros pasos».'],
          ['04-centros', 'Tus centros de carga.'],
        ],
      },
      {
        t: 'Sube tus paquetes',
        p: [
          '<strong>Uno por uno:</strong> «Envíos» → «Nuevo envío». Escribe quién recibe, su celular, la dirección y qué contiene.',
          '<strong>Muchos a la vez:</strong> «Importar». Sube un Excel (.xlsx) o un CSV con hasta cinco mil filas. Toca «Previsualizar», revisa las filas con error y confirma las válidas. Si la conexión se corta, la carga sigue donde quedó.',
          'Columnas obligatorias: destinatario y dirección. Recomendadas: referencia (tu número de pedido), teléfono, cédula, punto de referencia, peso y descripción. La plantilla de Excel se descarga desde la misma pantalla.',
        ],
        f: [
          ['05-nuevo-envio', 'Un envío nuevo, cargado a mano.'],
          ['06-importar', 'La importación de un contenedor desde un archivo.'],
        ],
      },
      {
        t: 'Pon la foto del producto',
        p: [
          'Abre el paquete en «Paquetes» y toca «Subir la foto del producto» o «Tomar foto».',
          'Para muchos paquetes, agrega la columna <em>foto_url</em> (un enlace https a la foto) en el CSV de etapas, o envíala por la API.',
          'Tu comprador ve la foto en la app Divoox: sabe qué viene en camino antes de que llegue.',
        ],
        f: [['07-foto-producto', 'La foto del producto, guardada en el paquete.']],
      },
      {
        t: 'Imprime la etiqueta térmica 4×6 y pégala',
        p: [
          'En «Etiquetas», elige la importación y toca «PDF térmico». Sale una etiqueta por paquete, lista para una impresora térmica de 4×6 pulgadas (10×15 cm).',
          'La etiqueta lleva el logo de Divoox, el nombre de tu empresa, la ciudad de destino, el código de barras y el código QR.',
          'Pégala plana en la cara más grande de la caja, sin cubrir el código de barras ni el QR, y sin cinta encima de los códigos.',
          'Escribe las descripciones en español o en inglés: la etiqueta se imprime con letras latinas.',
        ],
        f: [
          ['08-etiquetas', 'Las etiquetas de una importación entera.'],
          ['09-etiqueta-1', 'Una etiqueta térmica 4×6, tal como se imprime.', 'etiqueta'],
        ],
      },
      {
        t: 'Haz el manifiesto de carga',
        p: [
          'En «Manifiestos», crea uno por contenedor o por guía aérea: nombre, número del contenedor, cantidad de bultos y el centro de destino (Valencia).',
          'Agrega los paquetes de una importación, o pega sus códigos. Si los agrupas en sacos, escribe el número del saco.',
          'Descarga el PDF del manifiesto, el CSV para la empresa de carga y las etiquetas de ese manifiesto.',
        ],
        f: [['10-manifiesto', 'Un manifiesto con sus descargas.']],
      },
      {
        t: 'Marca las etapas del viaje',
        p: [
          'En el manifiesto, «Etapas internacionales», marca por dónde va la carga: recibido en el país de origen, en tránsito internacional, en aduana, salió de aduana y llegó al país de destino.',
          'La fecha y la ciudad son opcionales. Cada etapa se anota una sola vez por paquete: marcar dos veces no duplica nada.',
          'También puedes marcarlas con un CSV (codigo, etapa, fecha, ciudad, foto_url) o por la API. Tus compradores ven cada etapa en la app Divoox.',
        ],
        f: [['11-etapas', 'Etapa marcada a todos los paquetes del contenedor.']],
      },
      {
        t: 'Recibe en Valencia escaneando',
        p: [
          'Cuando el contenedor llega, abre su manifiesto y ve a «Recibir en el centro».',
          'Escanea cada etiqueta con una pistola lectora o con la cámara. También puedes escribir el código y pulsar Enter.',
          'El panel cuenta en vivo lo recibido, lo que falta y lo que sobra. Al terminar, toca «Cerrar la recepción».',
        ],
        f: [['12-recibir', 'La recepción por escaneo en el centro.']],
      },
      {
        t: 'Pide la ubicación a tus compradores',
        p: [
          'Toca «Pedir la ubicación a quienes reciben», en el manifiesto o en la importación.',
          'Cada comprador recibe un enlace para marcar en el mapa dónde recibe su paquete. Le llega por la app Divoox, por correo y por mensaje de texto, según los datos que tenga.',
          'Con el punto exacto, el conductor llega directo y la entrega sale a la primera.',
        ],
        f: [['13-ubicacion', 'El botón para pedir la ubicación de todo un contenedor.']],
      },
      {
        t: 'Arma las rutas o publica bloques',
        p: [
          'En «Rutas» → «Nueva ruta», elige los envíos en el orden de las paradas y el centro de donde sale. Divoox calcula el recorrido por calles.',
          'Asigna la ruta a tus propios conductores (los invitas en «Conductores» y trabajan con la app Divoox Driver) u ofrécela.',
          'Con «Bloques abiertos para conductores Divoox» encendido, publicas la ruta como un bloque y la toma un conductor de la red Divoox.',
        ],
        f: [
          ['14-rutas', 'Una ruta nueva con sus envíos.'],
          ['15-ruta-detalle', 'La ruta: progreso, bloque abierto y paradas.'],
        ],
      },
      {
        t: 'Así sigue tu comprador su paquete',
        p: [
          'Tu comprador ve su paquete en la app Divoox: la foto del producto, el nombre de tu empresa, cada etapa desde China, el conductor en el mapa y la hora estimada de llegada.',
          'Puede escribirle al conductor y llamarlo por la app, sin que nadie vea el número del otro, y confirmar en el mapa dónde recibe.',
          'Desde cualquier celular también lo sigue con su número de seguimiento en <strong>divoox.com/track</strong>.',
        ],
        telefonos: [
          ['c-lista', 'Mis paquetes'],
          ['c-ficha', 'La ficha del paquete'],
          ['c-recorrido', 'Cada etapa'],
          ['c-chat', 'Chat con el conductor'],
        ],
      },
      {
        t: 'Cómo pedir soporte',
        p: [
          `Escríbenos a <strong>${SOPORTE}</strong>, o responde el correo de bienvenida. Te atendemos en <strong>español, inglés y chino</strong>.`,
          'Para ir más rápido, di el nombre de tu empresa y el código de seguimiento, la referencia o el nombre del manifiesto.',
          'Te acompañamos en el arranque: revisamos contigo tu primera importación, las etiquetas y el primer manifiesto hasta que el primer contenedor quede entregado.',
          'Las guías con capturas están en <strong>divoox.com/docs</strong>.',
        ],
      },
    ],
  },
  en: {
    archivo: 'Divoox Flex - Getting Started Guide - English.pdf',
    lang: 'en',
    cap: 'en',
    comprador: 'en',
    titulo: 'Getting Started Guide',
    subtitulo: 'From China to your customer’s door, with Divoox Flex',
    preparado: 'Prepared for Somos China · Centro Industrial y Empresarial de Valencia, Venezuela',
    fecha: 'December 2026',
    cabecera: 'Divoox Flex · Getting Started Guide',
    pagina: 'Page',
    figura: 'Figure',
    modeloTitulo: 'How we work together',
    modelo: [
      '<strong>Your company runs the physical logistics:</strong> you receive the goods in China, consolidate them, ship them, clear customs and receive them at your hub.',
      '<strong>Divoox provides the technology:</strong> the business dashboard, labels, manifests, package tracking, the Divoox app for your customers and Divoox Driver couriers for the last mile.',
      '<strong>The software is free.</strong> Divoox only charges for each delivered package.',
    ],
    entrar: `Your dashboard is at <strong>${PANEL}</strong>. You sign in with your usual Divoox account.`,
    indiceTitulo: 'The twelve steps',
    pasos: [
      {
        t: 'Sign in with your Divoox account and accept the company',
        p: [
          'Sign in to the business dashboard with your usual Divoox account and accept the company; if you forget your password, you can recover it through WhatsApp.',
          'Open the invitation link Divoox sent you. Enter your usual password, tap “Sign in” and then “Accept ownership”. You do not need to create a new account.',
          'If you do not remember your password, tap “Forgot your password?”, choose “By WhatsApp” and tap “Send me the code”. Use that code to create a new password.',
          'Divoox never sends passwords by email and never asks for yours. If the link expired, write to us and we will send a new one.',
        ],
        f: [
          ['01-invitacion', 'The page the link opens: you sign in with your usual account.'],
          ['01b-recuperar', 'Forgot your password? Recover it through WhatsApp.', 'celular'],
        ],
      },
      {
        t: 'Complete your company and hub details',
        p: [
          'On “Home” you will see “Getting started”: a checklist of what is missing, with a button for each step.',
          'In “Profile”, check the legal name, tax ID, legal address and representative.',
          'In “Hubs”, your hub is already created. Check its address and map pin: routes start there. You can add your origin warehouse in China.',
        ],
        f: [
          ['02-inicio', 'The dashboard home, with “Getting started”.'],
          ['04-centros', 'Your hubs.'],
        ],
      },
      {
        t: 'Upload your packages',
        p: [
          '<strong>One by one:</strong> “Shipments” → “New shipment”. Enter the recipient, phone, address and contents.',
          '<strong>Many at once:</strong> “Import”. Upload an Excel file (.xlsx) or a CSV with up to five thousand rows. Tap “Preview”, review the rows with errors and confirm the valid ones. If the connection drops, the upload resumes where it stopped.',
          'Required columns: recipient and address. Recommended: reference (your order number), phone, ID number, landmark, weight and description. Download the Excel template from the same screen.',
        ],
        f: [
          ['05-nuevo-envio', 'A new shipment entered by hand.'],
          ['06-importar', 'Importing a whole container from a file.'],
        ],
      },
      {
        t: 'Add the product photo',
        p: [
          'Open the package in “Packages” and tap “Upload the product photo” or “Take photo”.',
          'For many packages, add a <em>foto_url</em> column (an https link to the photo) to the stages CSV, or send it through the API.',
          'Your customer sees the photo in the Divoox app and knows what is on the way.',
        ],
        f: [['07-foto-producto', 'The product photo, saved on the package.']],
      },
      {
        t: 'Print the 4×6 thermal label and apply it',
        p: [
          'In “Labels”, choose the import and tap “4×6 thermal PDF”. You get one label per package, ready for a 4×6 inch thermal printer.',
          'The label shows the Divoox logo, your company name, the destination city, the barcode and the QR code.',
          'Apply it flat on the largest side of the box, without covering the barcode or the QR code, and with no tape over the codes.',
          'Write descriptions in English or Spanish: the label prints Latin characters.',
        ],
        f: [
          ['08-etiquetas', 'Labels for a whole import.'],
          ['09-etiqueta-1', 'A 4×6 thermal label, as printed.', 'etiqueta'],
        ],
      },
      {
        t: 'Build the cargo manifest',
        p: [
          'In “Manifests”, create one per container or air waybill: name, container number, number of bags and the destination hub.',
          'Add the packages from an import, or paste their codes. If you group them in bags, enter the bag number.',
          'Download the manifest PDF, the CSV for your freight forwarder and the labels for that manifest.',
        ],
        f: [['10-manifiesto', 'A manifest with its downloads.']],
      },
      {
        t: 'Mark the journey stages',
        p: [
          'In the manifest, under “International stages”, mark where the shipment is: received in the origin country, in international transit, in customs, cleared customs and arrived in the destination country.',
          'Date and city are optional. Each stage is recorded once per package: marking it twice never duplicates anything.',
          'You can also mark stages with a CSV (codigo, etapa, fecha, ciudad, foto_url) or through the API. Your customers see every stage in the Divoox app.',
        ],
        f: [['11-etapas', 'A stage marked on every package in the container.']],
      },
      {
        t: 'Receive at your hub by scanning',
        p: [
          'When the container arrives, open its manifest and go to “Receive at the hub”.',
          'Scan each label with a barcode scanner or the camera. You can also type the code and press Enter.',
          'The dashboard counts received, missing and extra packages live. When you finish, tap “Close receiving”.',
        ],
        f: [['12-recibir', 'Receiving by scanning at the hub.']],
      },
      {
        t: 'Ask your customers for their location',
        p: [
          'Tap “Ask recipients for their location”, in the manifest or in the import.',
          'Each customer gets a link to drop a pin where they will receive the package. It arrives through the Divoox app, by email and by text message, depending on the details on file.',
          'With the exact spot, the courier goes straight there and the delivery succeeds on the first try.',
        ],
        f: [['13-ubicacion', 'The button that asks a whole container for locations.']],
      },
      {
        t: 'Build routes or publish blocks',
        p: [
          'In “Routes” → “New route”, choose the shipments in stop order and the departure hub. Divoox works out the street route.',
          'Assign the route to your own couriers (invite them in “Drivers”; they work with the Divoox Driver app) or offer it.',
          'With “Open blocks for Divoox drivers” turned on, you publish the route as a block and a courier from the Divoox network takes it.',
        ],
        f: [
          ['14-rutas', 'A new route with its shipments.'],
          ['15-ruta-detalle', 'The route: progress, open block and stops.'],
        ],
      },
      {
        t: 'How your customer tracks the package',
        p: [
          'Your customer sees the package in the Divoox app: the product photo, your company name, every stage from China, the courier on the map and the estimated arrival time.',
          'They can message and call the courier in the app, without either side seeing the other’s number, and confirm on the map where they will receive it.',
          'From any phone, they can also track it with the tracking number at <strong>divoox.com/track</strong>.',
        ],
        telefonos: [
          ['c-lista', 'My packages'],
          ['c-ficha', 'Package details'],
          ['c-recorrido', 'Every stage'],
          ['c-chat', 'Chat with the courier'],
        ],
      },
      {
        t: 'How to get support',
        p: [
          `Write to <strong>${SOPORTE}</strong>, or reply to the welcome email. We support you in <strong>English, Spanish and Chinese</strong>.`,
          'To speed things up, include your company name and the tracking number, reference or manifest name.',
          'We walk you through the launch: we review your first import, labels and first manifest with you until the first container is delivered.',
          'Step-by-step guides with screenshots are at <strong>divoox.com/docs</strong>.',
        ],
      },
    ],
  },
  zh: {
    archivo: 'Divoox Flex - 入门手册 - 中文.pdf',
    lang: 'zh-CN',
    cap: 'zh',
    comprador: 'en',
    titulo: '入门手册',
    subtitulo: '借助 Divoox Flex，从中国直达买家家门',
    preparado: '为 Somos China 编制 · 委内瑞拉卡拉沃沃州巴伦西亚工业与商业中心',
    fecha: '2026 年 12 月',
    cabecera: 'Divoox Flex · 入门手册',
    pagina: '第',
    paginaFin: '页',
    figura: '图',
    nota: '说明：企业后台目前提供西班牙语和英语界面，本手册截图为英文界面，示例数据为义乌和深圳。',
    modeloTitulo: '我们如何合作',
    modelo: [
      '<strong>贵公司负责实体物流：</strong>在中国收货、集货、运输、清关，并在委内瑞拉的分拨中心收货。',
      '<strong>Divoox 提供技术：</strong>企业后台、面单、货运清单、包裹追踪、供买家使用的 Divoox App，以及负责最后一公里的 Divoox Driver 配送员。',
      '<strong>软件免费使用。</strong>Divoox 只按成功送达的包裹收费。',
    ],
    entrar: `企业后台网址：<strong>${PANEL}</strong>。使用您平时的 Divoox 账户登录。`,
    indiceTitulo: '十二个步骤',
    pasos: [
      {
        t: '用您的 Divoox 账户登录并接受公司',
        p: [
          '使用您平时的 Divoox 账户登录企业后台并接受公司；如果忘记密码，可以通过 WhatsApp 找回。',
          '打开 Divoox 发给您的邀请链接。输入您平时的密码，点击 “Sign in”（登录），然后点击 “Accept ownership”（接受所有权）。无需创建新账户。',
          '如果不记得密码，请点击 “Forgot your password?”（忘记密码），选择 “By WhatsApp”（通过 WhatsApp），再点击 “Send me the code”（发送验证码）。用这个验证码设置新密码。',
          'Divoox 从不通过邮件发送密码，也从不向您索要密码。如果链接已过期，请联系我们，我们会重新发送。',
        ],
        f: [
          ['01-invitacion', '链接打开的页面：用您平时的账户登录。'],
          ['01b-recuperar', '忘记密码？通过 WhatsApp 找回。', 'celular'],
        ],
      },
      {
        t: '完善公司和分拨中心信息',
        p: [
          '在 “Home”（首页）可以看到 “Getting started”（入门步骤）：列出尚未完成的事项，每一步都有按钮。',
          '在 “Profile”（公司资料）中核对公司法定名称、税号、注册地址和负责人。',
          '在 “Hubs”（分拨中心）中，您的中心已经建好。请核对地址和地图定位，配送路线从这里出发。您也可以添加中国的始发仓库。',
        ],
        f: [
          ['02-inicio', '后台首页和 “Getting started”。'],
          ['04-centros', '您的分拨中心。'],
        ],
      },
      {
        t: '上传包裹',
        p: [
          '<strong>逐个录入：</strong>“Shipments”（运单）→ “New shipment”（新建运单），填写收件人、电话、地址和内容。',
          '<strong>批量导入：</strong>“Import”（导入）。上传 Excel（.xlsx）或 CSV 文件，每个文件最多五千行。点击 “Preview”（预览），检查有错误的行，再确认导入有效的行。网络中断后，会从中断处继续。',
          '必填列：收件人（destinatario）和地址（direccion）。建议填写：参考号（您的订单号）、电话、证件号、地标、重量和商品描述。Excel 模板可在同一页面下载。',
        ],
        f: [
          ['05-nuevo-envio', '手动录入的新运单。'],
          ['06-importar', '通过文件导入整个集装箱。'],
        ],
      },
      {
        t: '上传商品照片',
        p: [
          '在 “Packages”（包裹）中打开包裹，点击 “Upload the product photo”（上传商品照片）或 “Take photo”（拍照）。',
          '包裹较多时，可在节点 CSV 中加入 <em>foto_url</em> 列（照片的 https 链接），或通过 API 发送。',
          '买家会在 Divoox App 中看到照片，提前知道寄来的是什么。',
        ],
        f: [['07-foto-producto', '已保存到包裹的商品照片。']],
      },
      {
        t: '打印 4×6 热敏面单并粘贴',
        p: [
          '在 “Labels”（面单）中选择导入批次，点击 “4×6 thermal PDF”（4×6 热敏 PDF）。每个包裹一张面单，适用于 4×6 英寸（10×15 厘米）热敏打印机。',
          '面单上有 Divoox 标志、贵公司名称、目的城市、条形码和二维码。',
          '请平整地贴在箱子最大的一面，不要遮挡条形码和二维码，也不要在码上缠胶带。',
          '商品描述请使用西班牙语或英语：面单目前只打印拉丁字母，中文会显示为问号。',
        ],
        f: [
          ['08-etiquetas', '整个导入批次的面单。'],
          ['09-etiqueta-1', '打印出来的 4×6 热敏面单。', 'etiqueta'],
        ],
      },
      {
        t: '制作货运清单',
        p: [
          '在 “Manifests”（货运清单）中，每个集装箱或每张空运单建一份：名称、集装箱号、件数和目的分拨中心。',
          '从导入批次中添加包裹，或粘贴包裹编码。如果按袋分装，请填写袋号。',
          '可以下载清单 PDF、给货代的 CSV，以及这份清单的全部面单。',
        ],
        f: [['10-manifiesto', '货运清单及其下载按钮。']],
      },
      {
        t: '标记运输节点',
        p: [
          '在货运清单的 “International stages”（国际运输节点）中标记货物位置：始发国已收货、国际运输中、清关中、已清关、已到达目的国。',
          '日期和城市可选填。每个节点每个包裹只记录一次，重复标记不会重复记录。',
          '也可以用 CSV（codigo, etapa, fecha, ciudad, foto_url）或 API 标记。买家会在 Divoox App 中看到每个节点。',
        ],
        f: [['11-etapas', '一次为集装箱内所有包裹标记节点。']],
      },
      {
        t: '在委内瑞拉扫码收货',
        p: [
          '集装箱到达后，打开对应的货运清单，进入 “Receive at the hub”（中心收货）。',
          '用扫码枪或摄像头扫描每张面单，也可以输入编码后按回车。',
          '后台实时统计已收、缺少和多出的包裹。完成后点击 “Close receiving”（结束收货）。',
        ],
        f: [['12-recibir', '在分拨中心扫码收货。']],
      },
      {
        t: '请买家确认收货位置',
        p: [
          '在货运清单或导入批次中，点击 “Ask recipients for their location”（请收件人确认位置）。',
          '每位买家都会收到一个链接，在地图上标出收货地点。链接会通过 Divoox App、邮件或短信发送，视已有联系方式而定。',
          '有了准确位置，配送员可以直接送达，一次成功。',
        ],
        f: [['13-ubicacion', '一键请整个集装箱的买家确认位置。']],
      },
      {
        t: '规划路线或发布配送区块',
        p: [
          '在 “Routes”（路线）→ “New route”（新建路线）中，按停靠顺序选择运单和出发中心。Divoox 会计算街道路线。',
          '可以把路线分配给自己的配送员（在 “Drivers” 中邀请，他们使用 Divoox Driver App），或对外发布。',
          '开启 “Open blocks for Divoox drivers”（向 Divoox 配送员开放区块）后，可将路线作为区块发布，由 Divoox 网络中的配送员接单。',
        ],
        f: [
          ['14-rutas', '包含运单的新路线。'],
          ['15-ruta-detalle', '路线详情：进度、开放区块和停靠点。'],
        ],
      },
      {
        t: '买家如何追踪包裹',
        p: [
          '买家在 Divoox App 中查看包裹：商品照片、贵公司名称、从中国出发的每个节点、地图上的配送员位置和预计到达时间。',
          '买家可以在 App 内给配送员发消息、打电话，双方都看不到对方号码，还可以在地图上确认收货地点。',
          '在任何手机上，也可以凭追踪号在 <strong>divoox.com/track</strong> 查询。',
        ],
        telefonos: [
          ['c-lista', '我的包裹'],
          ['c-ficha', '包裹详情'],
          ['c-recorrido', '每个节点'],
          ['c-chat', '与配送员聊天'],
        ],
      },
      {
        t: '如何获得支持',
        p: [
          `请发邮件至 <strong>${SOPORTE}</strong>，或直接回复欢迎邮件。我们提供<strong>中文、英语和西班牙语</strong>支持。`,
          '为了更快处理，请写明公司名称，以及追踪号、参考号或货运清单名称。',
          '我们会陪您完成启动：与您一起检查第一次导入、面单和第一份货运清单，直到第一个集装箱全部送达。',
          '带截图的操作指南见 <strong>divoox.com/docs</strong>。',
        ],
      },
    ],
  },
};

function html(d) {
  const figuras = (paso) => {
    const lista = (paso.f ?? [])
      .map(([n, pie, tipo]) => {
        const archivo = n === '09-etiqueta-1' ? `09-etiqueta-${d.cap}-1.png` : `${n}-${d.cap}.png`;
        return `<figure class="${tipo ?? 'pantalla'}"><img src="${img(archivo)}"><figcaption>${pie}</figcaption></figure>`;
      })
      .join('');
    // Una pantalla de celular va al lado de la del panel, en la misma página.
    return (paso.f ?? []).some((x) => x[2] === 'celular')
      ? `<div class="mixtas">${lista}</div>`
      : lista;
  };
  const telefonos = (paso) =>
    paso.telefonos
      ? `<div class="telefonos">${paso.telefonos
          .map(
            ([n, pie]) =>
              `<figure><img src="${img(`${n}-${d.comprador}.png`)}"><figcaption>${pie}</figcaption></figure>`,
          )
          .join('')}</div>`
      : '';
  const pasos = d.pasos
    .map(
      (paso, i) => `
    <section class="paso">
      <div class="num">${i + 1}</div>
      <h2>${paso.t}</h2>
      <ul>${paso.p.map((x) => `<li>${x}</li>`).join('')}</ul>
      ${figuras(paso)}${telefonos(paso)}
    </section>`,
    )
    .join('');
  return `<!doctype html><html lang="${d.lang}"><head><meta charset="utf-8"><style>
  @font-face{font-family:Poppins;font-weight:700;src:url(${pathToFileURL(join(LETRAS, 'poppins-700.woff2')).href})}
  @font-face{font-family:Poppins;font-weight:600;src:url(${pathToFileURL(join(LETRAS, 'poppins-600.woff2')).href})}
  @font-face{font-family:Montserrat;font-weight:400 700;src:url(${pathToFileURL(join(LETRAS, 'montserrat.woff2')).href})}
  @page{size:Letter portrait;margin:24mm 18mm 18mm 18mm}
  *{box-sizing:border-box}
  body{margin:0;font-family:Montserrat,'PingFang SC','Hiragino Sans GB',sans-serif;color:#101010;font-size:10.5pt;line-height:1.55}
  h1,h2,h3,.num{font-family:Poppins,'PingFang SC','Hiragino Sans GB',sans-serif}
  .portada{height:225mm;display:flex;flex-direction:column;page-break-after:always}
  .portada .logo{width:70mm;margin:4mm 0 22mm}
  .portada .marca{font-family:Poppins,sans-serif;font-weight:600;color:#666B73;letter-spacing:.08em;text-transform:uppercase;font-size:10pt}
  .portada h1{font-size:34pt;line-height:1.1;margin:3mm 0 4mm}
  .portada .sub{font-size:14pt;color:#333;margin:0 0 10mm}
  .portada .linea{height:1px;background:#d9dbe0;margin:6mm 0}
  .portada .prep{font-size:10.5pt;color:#333}
  .portada .fecha{color:#666B73;font-size:10pt}
  .caja{border:1px solid #2a2a2a22;border-radius:8px;padding:6mm 7mm;margin-top:auto;background:#fafafa}
  .caja h3{margin:0 0 3mm;font-size:13pt}
  .caja ul{margin:0;padding-left:5mm}
  .caja li{margin:1.5mm 0}
  .entrar{margin-top:4mm;font-size:10pt}
  .nota{font-size:9pt;color:#666B73;margin-top:3mm}
  .indice{page-break-after:always}
  .indice h2{font-size:18pt;margin:0 0 6mm}
  .indice ol{padding-left:0;list-style:none;counter-reset:i;margin:0}
  .indice li{counter-increment:i;display:flex;gap:4mm;align-items:baseline;padding:3mm 0;border-bottom:1px solid #e5e6ea;font-size:11.5pt}
  .indice li::before{content:counter(i);font-family:Poppins,sans-serif;font-weight:700;color:#F20D20;width:8mm}
  .paso{page-break-before:always;position:relative}
  .paso:first-of-type{page-break-before:auto}
  .num{font-weight:700;color:#fff;background:#101010;width:10mm;height:10mm;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:12pt;margin-bottom:3mm}
  .paso h2{font-size:18pt;line-height:1.2;margin:0 0 4mm}
  .paso ul{margin:0 0 5mm;padding-left:5mm}
  .paso li{margin:1.6mm 0}
  figure{margin:0 0 5mm;break-inside:avoid;page-break-inside:avoid}
  figure img{display:block;width:100%;border:1px solid #2a2a2a;border-radius:6px;box-shadow:0 1px 4px #0001}
  figure.pantalla img{width:100%}
  figure.celular img{display:block;width:46mm;margin:0 auto;border-radius:10px}
  .mixtas{display:flex;gap:5mm;align-items:flex-start}
  .mixtas figure.pantalla{flex:1;min-width:0}
  .mixtas figure.celular{flex:0 0 46mm}
  figure.etiqueta img{width:62mm}
  figcaption{font-size:8.5pt;color:#666B73;margin-top:1.5mm}
  .telefonos{display:flex;gap:4mm}
  .telefonos figure{flex:1}
  .telefonos img{border-radius:10px}
  strong{font-weight:700}
  </style></head><body>
  <section class="portada">
    <img class="logo" src="${logoDato}">
    <div class="marca">Divoox Flex</div>
    <h1>${d.titulo}</h1>
    <p class="sub">${d.subtitulo}</p>
    <div class="prep">${d.preparado}</div>
    <div class="fecha">${d.fecha}</div>
    <div class="caja">
      <h3>${d.modeloTitulo}</h3>
      <ul>${d.modelo.map((x) => `<li>${x}</li>`).join('')}</ul>
      <div class="entrar">${d.entrar}</div>
      ${d.nota ? `<div class="nota">${d.nota}</div>` : ''}
    </div>
  </section>
  <section class="indice"><h2>${d.indiceTitulo}</h2><ol>${d.pasos.map((x) => `<li>${x.t}</li>`).join('')}</ol></section>
  ${pasos}
  </body></html>`;
}

const navegador = await chromium.launch();
try {
  for (const clave of (process.env.SOLO ?? 'es,en,zh').split(',')) {
    const d = M[clave];
    const p = await navegador.newPage();
    // Desde un archivo, para que la página pueda leer las capturas y las letras locales.
    const pagina = join(SALIDA, `.manual-${clave}.html`);
    writeFileSync(pagina, html(d));
    await p.goto(pathToFileURL(pagina).href, { waitUntil: 'load' });
    await p.evaluate(() => document.fonts.ready);
    const cabecera = `<div style="width:100%;padding:0 18mm;display:flex;justify-content:space-between;align-items:center;font-family:Montserrat,'PingFang SC',sans-serif;font-size:8pt;color:#666B73"><img src="${logoDato}" style="height:6mm"><span>${d.cabecera}</span></div>`;
    const pie = `<div style="width:100%;padding:0 18mm;display:flex;justify-content:space-between;font-family:Montserrat,'PingFang SC',sans-serif;font-size:8pt;color:#666B73"><span>divoox.com</span><span>${d.pagina} <span class="pageNumber"></span>${d.paginaFin ?? ''}</span></div>`;
    await p.pdf({
      path: join(SALIDA, d.archivo),
      format: 'Letter',
      printBackground: true,
      displayHeaderFooter: true,
      headerTemplate: cabecera,
      footerTemplate: pie,
      margin: { top: '24mm', bottom: '18mm', left: '18mm', right: '18mm' },
    });
    await p.close();
    console.log(`PDF: ${d.archivo}`);
  }
} finally {
  await navegador.close();
}
