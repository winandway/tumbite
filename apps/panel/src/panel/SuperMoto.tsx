import { MotoZonaExistente } from './MotoZonaExistente';
import { FotoConLupa } from './KycPiezas';
import { Insignia } from './diseno/Insignia';
import { useCallback, useEffect, useState } from 'react';
import { Hora } from './horario';
import {
  CIUDAD_PRUEBAS_VENEZUELA,
  TARIFAS_COMIDA_VENEZUELA,
  type CruceDocumento,
  ErrorApi,
  type Idioma,
  type TarifaViaje,
  CODIGO_CIUDAD,
  monedaDeViajes,
  tarifaDeMercadoEn,
  CIUDAD_EL_VIGIA,
  REQUISITOS_POR_HECHO,
  almacenNavegador,
  enIdioma,
  esMotocarga,
  esMotocarro,
  nombreTipoVehiculo,
  formatearFechaHora,
  formatearMonto,
  nombrePapelPais,
  nombreRequisitoPais,
  papelVence,
  textoAMonto,
  useBorrador,
} from '@tumbite/compartido';
import { Enlace } from '../Enlace';
import { AvisoBorrador } from './AvisoBorrador';
import { MenuTresPuntos } from './MenuTresPuntos';
import { EtiquetaPrueba } from './CuentasPrueba';
import { CambiarCiudadConductor } from './CambiarCiudadConductor';
import { Pastilla } from './armazon/Piezas';
import { pedir } from './api';
import { AyudaAqui } from './AyudaAqui';
import { EtiquetaEstado } from './diseno/EtiquetaEstado';
import { CrucesDocumento } from './CrucesDocumento';
import { EdadesPais } from './EdadesPais';
import { AmbulanciaZonas } from './AmbulanciaZonas';
import { CamionesZonas } from './CamionesZonas';
import { type DatosDocumentoFicha, FechaNacimientoFicha } from './FechaNacimientoFicha';
import { lineasTarifaCarga } from './tarifaCarga';
import {
  T_ESTADOS_VEHICULO,
  T_TIPOS_VEHICULO,
  motivoServicioEnPalabras,
  palabra,
} from './diseno/palabras';

/**
 * C-MOTO-PANEL (13 nov 2026): lo que el equipo necesita para preparar y operar Divoox Moto por país,
 * empezando por Venezuela. Abrir Moto en una ciudad, la compuerta de producción del país, los
 * papeles de los conductores, lo que le falta a cada uno y las motos por revisar. Todo en un lugar.
 */
const T = {
  es: {
    titulo: 'Países y servicios',
    intro:
      'Configuración: aquí se abre un servicio de viajes en una ciudad, la compuerta de cada país y la tasa de referencia. No se aprueba a ningún conductor ni ningún vehículo: eso se decide en Verificaciones. Las tarifas y las emergencias siguen en «Viajes · Emergencias y tarifas».',
    // 1. Abrir en una ciudad
    abrir: 'Abrir un servicio de viajes en una ciudad',
    abrirAyuda:
      'Para cualquier país: crea la ciudad si no existe, le pone la tarifa y enciende el servicio en ella. Si la ciudad ya existe, basta su código: lo que dejes vacío se queda como está y su moneda no cambia. Si ya tiene tarifa de ese servicio, se conserva: abajo la ves y solo cambia si escribes otra. Si no la tiene, se pone la de mercado de su país o, donde no la hay, te pide escribirla. En producción, primero tiene que estar abierto el país (abajo). Para cubrir un estado entero, dibuja después el área en Áreas de cobertura de esa ciudad.',
    servicio: 'Servicio',
    nombresServicio: {
      moto: 'Moto',
      carro: 'Carro',
      envios: 'Envíos',
      carga: 'Carga y mudanzas',
      comida: 'Comida',
    } as Record<string, string>,
    // C-COMIDA-CIUDAD (13 nov 2026): Comida se abre con el mismo paso.
    usarElVigiaComida: 'Usar El Vigía de pruebas',
    comidaTitulo: 'Tarifas de comida que se van a cobrar (mercado de Venezuela)',
    comidaAyuda:
      'En dólares, con el equivalente en bolívares de referencia. Se encienden el efectivo, el pago móvil y las recargas en puntos de venta. Fuera de Venezuela se usan las tarifas de comida que ya tenga el país. Todo se cambia después en Control de dinero.',
    envio: 'Envío hasta 3 km',
    servicioCargo: 'Cargo de servicio',
    pedidoPequeno: 'Pedido pequeño (menos de 5 dólares)',
    // C-COMIDA-VE-QUIEN-PAGA (23 nov 2026): el modelo en una frase, sin líneas en cero.
    comidaModelo:
      'El cliente paga solo la comida (directo al restaurante) y el envío (al conductor): sin tarifa de servicio ni cargo por pedido pequeño. La comisión de Divoox la paga el restaurante de su saldo; se fija en Dinero, «Comida: quién paga qué».',
    tarifaEscribe: 'Tarifa de esta ciudad (en la moneda de los viajes)',
    tarifaEscribeAyuda:
      'Se cobra por calles: banderazo, más lo que cuesta cada kilómetro y cada minuto por la ruta real, sin bajar del mínimo. Se puede cambiar después en «Viajes · Emergencias y tarifas».',
    tarifaActual: 'Tarifa que ya tiene esta ciudad',
    tarifaActualAyuda:
      'Se queda igual al abrir el servicio. Para cambiar solo una parte, usa «Viajes · Emergencias y tarifas».',
    escribirOtra: 'Escribir otra tarifa',
    dejarLaSuya: 'Dejar la que tiene',
    reemplaza: (actual: string) =>
      `Reemplaza la tarifa que ya tiene esta ciudad (${actual}). Lo demás de esa tarifa (espera, cancelación, recargo de noche, categorías del carro) se pierde y vuelve a lo de fábrica.`,
    buscandoTarifa: 'Mirando si la ciudad ya tiene tarifa. El botón se enciende al terminar.',
    primeroCodigo: 'Escribe primero el código de la ciudad.',
    sinLeerTarifa:
      'No pudimos ver si la ciudad ya tiene tarifa de este servicio. Hasta saberlo no se abre, para no reemplazarla.',
    reintentar: 'Volver a intentar',
    traerZona: 'Usar los datos de esta zona',
    zonaNoExiste: 'Esa zona no existe todavía. Escribe sus datos para crearla.',
    zonaTraida: (nombre: string) =>
      `Datos de ${nombre} cargados. Si no los cambias, la ciudad queda igual; su moneda no se cambia aquí. Revisa y abre el servicio.`,
    usarCaracas: 'Usar Caracas de pruebas',
    usarElVigia: 'Usar El Vigía',
    codigo: 'Código de la ciudad',
    codigoEjemplo: 'País-ciudad-zona, por ejemplo VE-CCS-CENTRO',
    nombre: 'Nombre de la ciudad',
    nombreEjemplo: 'Nombre que verá el equipo',
    lat: 'Latitud del centro',
    lng: 'Longitud del centro',
    coordenada: 'Grados con decimales',
    radio: 'Radio de cobertura (km)',
    zonaHoraria: 'Zona horaria',
    moneda: 'Moneda de los viajes (opcional)',
    radioEjemplo: 'Vacío: el que ya tiene, o el de fábrica si es nueva',
    horaEjemplo: 'Vacío: la que ya tiene, o la de su estado o país',
    monedaEjemplo: 'Vacío: la que ya tiene, o la de su país si es nueva',
    motivo: 'Motivo (queda en el registro)',
    motivoEjemplo: 'Por qué se abre esta ciudad',
    abrirBoton: (servicio: string) => `Abrir ${servicio} en esta ciudad`,
    abierta: (servicio: string, id: string, pais: string, moneda: string, estado: string) =>
      `Se abrió ${servicio} en ${id} (${pais}, viajes en ${moneda}). Estado: ${estado}.`,
    estados: {
      disponible: 'encendido para todos',
      piloto: 'solo para el piloto',
      proximamente: 'todavía apagado',
    } as Record<string, string>,
    tarifaTitulo: 'Tarifa que se va a cobrar (tarifa de mercado del país)',
    tarifaAyuda:
      'Es la tarifa de mercado del país de la ciudad, en la moneda de sus viajes. Se puede cambiar después en «Viajes · Emergencias y tarifas».',
    base: 'Banderazo',
    porKm: 'Por kilómetro',
    porMinuto: 'Por minuto',
    minimo: 'Precio mínimo',
    numeroInvalido: 'Revisa la latitud, la longitud y el radio: van en números.',
    // 2. Compuerta del país
    compuerta: 'Producción por país',
    compuertaAyuda:
      'En el sitio de pruebas no hace falta abrir el país: se prueba sin esta compuerta. En producción, cada servicio funciona solo en un país abierto aquí.',
    abiertoEstado: 'Abierto',
    cerradoEstado: 'Cerrado',
    servicioMoto: 'Moto',
    desde: 'desde',
    solicitudVista: 'Solicitud de marca',
    abrirPais: 'Abrir en producción',
    confirmarTitulo: 'Confirmación',
    confirmarAbrir: (servicio: string, pais: string) =>
      `¿Abrir ${servicio} en ${pais} en producción? Al abrir confirmas que lo legal y el seguro de pasajeros de ese país están listos.`,
    confirmarCerrar: (servicio: string, pais: string) =>
      `¿Cerrar ${servicio} en ${pais}? Deja de funcionar en todas las ciudades de ese país en producción.`,
    siAbrir: 'Sí, abrir',
    paisAbierto: (servicio: string) => `El país quedó abierto para ${servicio} en producción.`,
    opcionesPais: 'Más opciones del país',
    cerrarPais: 'Cerrar en producción',
    confirmarCierre: 'Confirmar el cierre',
    cancelar: 'Cancelar',
    paisCerrado: (servicio: string) => `El país quedó cerrado para ${servicio} en producción.`,
    sinPaises: 'Ningún país se puede abrir todavía para pasajeros.',
    // 3. Papeles
    papeles: 'Papeles de los conductores',
    pendientes: 'Por revisar',
    aprobados: 'Aprobados',
    rechazados: 'Rechazados',
    sinPapeles: 'No hay papeles en esta lista.',
    tiposPapel: {
      licencia_moto: 'Licencia de moto',
      antecedentes_penales: 'Certificado de antecedentes penales',
      licencia_conducir: 'Licencia de conducir (carro)',
      certificado_medico: 'Certificado médico',
    } as Record<string, string>,
    estadosPapel: {
      pendiente: 'Por revisar',
      aprobado: 'Aprobado',
      rechazado: 'Rechazado',
    } as Record<string, string>,
    verArchivo: 'Ver el archivo',
    vence: 'Vence el (opcional)',
    aprobar: 'Aprobar',
    aprobado: 'Aprobado.',
    opcionesPapel: 'Más opciones del papel',
    rechazar: 'Rechazar',
    motivoRechazo: 'Motivo del rechazo (la persona lo ve para corregir)',
    motivoRechazoEjemplo: 'Qué tiene que corregir',
    confirmarRechazo: 'Confirmar el rechazo',
    rechazado: 'Rechazado. La persona ya puede ver el motivo.',
    verConductor: 'Ver lo que le falta',
    subido: 'subido el',
    // 4. Conductor
    conductor: 'Conductor',
    cerrarConductor: 'Cerrar',
    ciudad: 'Ciudad',
    tasaTitulo: 'Tasa de referencia en bolívares',
    tasaAyuda:
      'Con esta tasa, el pasajero, el cliente y el conductor ven el equivalente en bolívares junto al precio en dólares. Es solo informativa: el pedido, el viaje y la comisión siguen en dólares.',
    tasaPorDolar: 'bolívares por dólar',
    tasaEnUso: 'En uso hoy',
    tasaSinCargar: 'Todavía no hay tasa: el equivalente en bolívares no se muestra.',
    tasaFuente: {
      bcv: 'Oficial BCV, automática',
      equipo: 'Oficial, escrita por el equipo',
      flotante: 'Flotante: oficial',
      fija: 'Fija, puesta por el equipo',
    },
    tasaDel: 'del',
    tasaComo: '¿Cómo sale la tasa?',
    tasaModoOficial: 'Oficial BCV automática (recomendada): la del Banco Central, cada día',
    tasaModoFlotante: 'Flotante: la oficial más un ajuste en porcentaje',
    tasaModoFija: 'Fija: una tasa que pones tú y no vence hasta que la cambies',
    tasaAjuste: 'Ajuste sobre la oficial (%)',
    tasaAjusteAyuda: 'Positivo para subirla, negativo para bajarla.',
    tasaQuedaria: 'Quedaría en',
    tasaSinOficial: 'Sin tasa oficial disponible, la flotante no se muestra hasta que llegue.',
    tasaFija: 'Tasa fija (bolívares por dólar)',
    tasaOficialHoy: 'Oficial del Banco Central',
    tasaFijaAyuda:
      'Tiene que estar a 30 % o menos de la oficial. Si el número se aleja más, no se guarda.',
    tasaAjusteFuera: (max: number) => `El ajuste va entre -${max} % y ${max} %.`,
    tasaFijaInvalida: 'Escribe la tasa fija en números, mayor que cero.',
    tasaCambiadoPor: 'Último cambio:',
    tasaGuardar: 'Guardar',
    tasaGuardada: 'Guardado.',
    nacimiento: 'Fecha de nacimiento',
    sinFecha: 'sin fecha',
    identidad: 'Identidad',
    identidadAyuda: 'La identidad se aprueba en Verificaciones.',
    irVerificaciones: 'Ir a Verificaciones',
    seMudo:
      'La revisión de papeles, motos y carros se mudó a Verificaciones: ahí está todo lo de cada conductor, con su barra de activación.',
    estadosIdentidad: {
      sin_enviar: 'Todavía no la envió',
      pendiente: 'Por revisar',
      aprobado: 'Aprobada',
      aprobada: 'Aprobada',
      rechazado: 'Rechazada',
      rechazada: 'Rechazada',
    } as Record<string, string>,
    motoActiva: 'Moto activa',
    sinMoto: 'Todavía no tiene un vehículo activo.',
    habilitacion: 'Habilitación para Moto',
    estadosHabilitacion: {
      aprobada: 'Habilitado',
      pendiente: 'Pendiente',
      rechazada: 'Rechazado',
      suspendida: 'Suspendido',
      ninguna: 'Sin habilitar',
      sin_solicitar: 'Sin habilitar',
      vencida: 'Vencida',
    } as Record<string, string>,
    // C-FICHA-HABILITACION-VERDAD: lo que dice la ficha cuando está habilitado y algo más falta.
    enPlazo: 'Habilitado por su plazo',
    sinFechaAyuda:
      'Falta la fecha de nacimiento: se guarda sola al aprobar la identidad si se lee bien en su documento.',
    edadAprobada: 'Edad aprobada',
    edadMinimaDe: (n: number) => `Tener ${n} años o más (la edad mínima de su país)`,
    leFalta: 'Le falta',
    nadaFalta: 'No le falta nada para Moto.',
    requisitos: {
      identidad: 'Identidad verificada',
      antecedentes_pasajeros: 'Antecedentes para llevar pasajeros',
      antecedentes: 'Antecedentes penales',
      historial_manejo: 'Historial de manejo',
      licencia_moto: 'Licencia de moto',
      edad_minima_21: 'Tener la edad mínima de su país',
      seguro_pasajeros: 'Seguro',
      seguro_vehiculo: 'Seguro',
      licencia: 'Licencia de conducir (carro)',
      inspeccion_vehiculo: 'Revisión del vehículo',
    } as Record<string, string>,
    aprobarEdad: 'Aprobar la edad',
    aprobarAntecedentesPrueba: 'Aprobar antecedentes (cuenta de prueba)',
    habilitar: 'Habilitar para Moto',
    habilitado: 'Conductor habilitado para Moto.',
    // C-CARRO-PANEL: lo mismo para Carro.
    habilitacionCarro: 'Habilitación para Carro',
    nadaFaltaCarro: 'No le falta nada para Carro.',
    sinMotoServicio:
      'No tiene una moto registrada: Moto no le llega hasta que registre una y la aprobemos.',
    sinCarroServicio:
      'No tiene un carro registrado: Carro no le llega hasta que registre uno y lo aprobemos.',
    habilitarCarro: 'Habilitar para Carro',
    habilitadoCarro: 'Conductor habilitado para Carro.',
    // C-CARGA-PILOTO: lo mismo para Carga (pick-up, van y camiones).
    habilitacionCarga: 'Habilitación para Carga',
    nadaFaltaCarga: 'No le falta nada para Carga.',
    habilitarCarga: 'Habilitar para Carga',
    habilitadoCarga: 'Conductor habilitado para Carga.',
    vehiculoActivo: 'Vehículo activo',
    noHabilitado: 'Todavía no se puede habilitar. Le falta:',
    // C-HABILITAR-IGUAL-LETRERO: habilitado dentro de su plazo, con la fecha y lo que le queda.
    habilitadoPorPlazo: (fecha: string, papeles: string) =>
      `Se habilita por su plazo: tiene hasta el ${fecha} para subir ${papeles}.`,
    hecho: 'Listo.',
    // 5. Motos
    motos: 'Papeles, motos y carros',
    sinMotos: 'No hay motos ni carros esperando revisión.',
    tiposVehiculo: { moto: 'Moto', carro: 'Carro' } as Record<string, string>,
    plazas: (n: number) => `${n} plazas`,
    documentosCarro: {
      registro: 'Título de propiedad o carnet de circulación',
      seguro: 'Seguro',
      seguro_pasajeros: 'Seguro',
      inspeccion: 'Revisión del vehículo (inspección)',
      foto_frente: 'Foto de frente',
      foto_lado: 'Foto de lado',
      foto_placa: 'Foto de la placa',
      foto_interior: 'Foto del interior',
      // C-CARGA-REFRIGERADA
      foto_equipo_frio: 'Foto del equipo de frío',
      permiso_sanitario: 'Permiso sanitario del vehículo',
    } as Record<string, string>,
    aprobarCarro: 'Aprobar el carro',
    // C-CARRO-CATEGORIAS (14 nov 2026).
    categoriaCarro: 'Categoría del carro',
    categoriasCarro: {
      auto: 'La que le toque sola (Comfort si cumple; si no, Carro)',
      estandar: 'Carro (económico)',
      comfort: 'Carro Comfort',
      premium: 'Carro Premium (lo decide el equipo)',
    } as Record<string, string>,
    categoriaActual: 'Categoría',
    cambiarCategoria: 'Cambiar la categoría',
    motivoCategoria: 'Motivo del cambio de categoría',
    categoriaCambiada: 'Categoría cambiada.',
    carroAprobado: 'Carro aprobado.',
    opcionesCarro: 'Más opciones del carro',
    rechazarCarro: 'Rechazar el carro',
    placa: 'Placa',
    documentosMoto: {
      registro: 'Registro (título) de la moto',
      seguro: 'Seguro',
      seguro_pasajeros: 'Seguro',
      inspeccion: 'Inspección',
      foto_frente: 'Foto de frente',
      foto_lado: 'Foto de lado',
      foto_placa: 'Foto de la placa',
      foto_interior: 'Foto del interior',
      // C-CARGA-REFRIGERADA
      foto_equipo_frio: 'Foto del equipo de frío',
      permiso_sanitario: 'Permiso sanitario del vehículo',
    } as Record<string, string>,
    aprobarDoc: 'Aprobar documento',
    aprobarMoto: 'Aprobar la moto',
    motoAprobada: 'Moto aprobada.',
    opcionesMoto: 'Más opciones de la moto',
    rechazarMoto: 'Rechazar la moto',
    // C-FICHA-VEHICULO-SIEMPRE: el vehículo en cualquier estado, con lo que se puede hacer.
    estadoVehiculo: 'Estado',
    suspenderMoto: 'Suspender la moto',
    suspenderCarro: 'Suspender el carro',
    motivoSuspension: 'Motivo de la suspensión (la persona lo ve)',
    suspendido: 'Vehículo suspendido.',
    reactivarMoto: 'Volver a aprobar la moto',
    reactivarCarro: 'Volver a aprobar el carro',
    esperaReenvio: 'El conductor tiene que corregirlo y volver a enviarlo desde Driver.',
    sinDocumentos: 'Todavía no subió documentos.',
    seguroEnPlazo: (vence: string) =>
      `Seguro: pendiente, dentro del plazo de papeles${vence ? ` (vence el ${vence})` : ''}. Se puede aprobar el vehículo con el registro; al vencer el plazo, sin el seguro aprobado no se conecta.`,
  },
  en: {
    titulo: 'Countries and services',
    intro:
      'Settings: this is where a ride service is opened in a city, along with each country gate and the reference rate. No driver or vehicle is approved here: that is decided in Verifications. Pricing and emergencies stay in “Rides · Emergencies and fares”.',
    abrir: 'Open a ride service in a city',
    abrirAyuda:
      'For any country: creates the city if it doesn’t exist, sets its pricing and turns the service on there. If the city already exists, its code is enough: anything left empty stays as it is, and its currency doesn’t change. If it already has pricing for that service, it keeps it: you see it below and it only changes if you enter new pricing. If it has none, it gets its country’s market pricing or, where there is none, you are asked to enter it. In production, the country has to be open first (below). To cover a whole state, draw the area afterwards in that city’s Coverage areas.',
    servicio: 'Service',
    nombresServicio: {
      moto: 'Moto',
      carro: 'Car',
      envios: 'Courier',
      carga: 'Cargo & moving',
      comida: 'Food',
    } as Record<string, string>,
    usarElVigiaComida: 'Use El Vigía test city',
    comidaTitulo: 'Food fees that will be charged (Venezuela market)',
    comidaAyuda:
      'In dollars, with the bolívar equivalent for reference. Cash, mobile payment and sales point top-ups are turned on. Outside Venezuela the country’s existing food fees are used. You can change everything later in Money control.',
    envio: 'Delivery up to 3 km',
    servicioCargo: 'Service fee',
    pedidoPequeno: 'Small order (under 5 dollars)',
    comidaModelo:
      'The customer pays only for the food (directly to the restaurant) and the delivery (to the driver): no service fee and no small-order fee. The restaurant pays the Divoox fee from its balance; it is set in Money, “Food: who pays what.”',
    tarifaEscribe: 'Pricing for this city (in the ride currency)',
    tarifaEscribeAyuda:
      'Charged by street distance: a base fare, plus each kilometer and each minute along the real route, never below the minimum. You can change it later in “Rides · Emergencies and fares”.',
    tarifaActual: 'Pricing this city already has',
    tarifaActualAyuda:
      'It stays the same when you open the service. To change only one part, use “Rides · Emergencies and fares”.',
    escribirOtra: 'Enter new pricing',
    dejarLaSuya: 'Keep current pricing',
    reemplaza: (actual: string) =>
      `This replaces the pricing the city already has (${actual}). Everything else in that pricing (waiting, cancellation, night surcharge, car categories) is lost and goes back to the defaults.`,
    buscandoTarifa:
      'Checking whether the city already has pricing. The button turns on when it’s done.',
    primeroCodigo: 'Enter the city code first.',
    sinLeerTarifa:
      'We couldn’t check whether the city already has pricing for this service. It can’t be opened until we know, so nothing gets replaced.',
    reintentar: 'Try again',
    traerZona: 'Use this zone’s details',
    zonaNoExiste: 'That zone does not exist yet. Enter its details to create it.',
    zonaTraida: (nombre: string) =>
      `${nombre} details loaded. If you don’t change them, the city stays the same; its currency can’t be changed here. Review and open the service.`,
    usarCaracas: 'Use Caracas test city',
    usarElVigia: 'Use El Vigía',
    codigo: 'City code',
    codigoEjemplo: 'Country-city-area, for example VE-CCS-CENTRO',
    nombre: 'City name',
    nombreEjemplo: 'Name the team will see',
    lat: 'Center latitude',
    lng: 'Center longitude',
    coordenada: 'Decimal degrees',
    radio: 'Coverage radius (km)',
    zonaHoraria: 'Time zone',
    moneda: 'Ride currency (optional)',
    radioEjemplo: 'Empty: the one it has, or the default for a new city',
    horaEjemplo: 'Empty: the one it has, or its state’s or country’s',
    monedaEjemplo: 'Empty: the one it has, or its country’s for a new city',
    motivo: 'Reason (kept in the log)',
    motivoEjemplo: 'Why this city is opening',
    abrirBoton: (servicio: string) => `Open ${servicio} in this city`,
    abierta: (servicio: string, id: string, pais: string, moneda: string, estado: string) =>
      `${servicio} is now open in ${id} (${pais}, rides in ${moneda}). Status: ${estado}.`,
    estados: {
      disponible: 'on for everyone',
      piloto: 'pilot only',
      proximamente: 'still off',
    } as Record<string, string>,
    tarifaTitulo: 'Pricing that will be charged (the country’s market pricing)',
    tarifaAyuda:
      'This is the market pricing of the city’s country, in its ride currency. You can change it later in “Rides · Emergencies and fares”.',
    base: 'Base fare',
    porKm: 'Per kilometer',
    porMinuto: 'Per minute',
    minimo: 'Minimum fare',
    numeroInvalido: 'Check the latitude, longitude and radius: they must be numbers.',
    compuerta: 'Production by country',
    compuertaAyuda:
      'On the test site you don’t need to open the country: it is tested without this gate. In production, each service only works in a country opened here.',
    abiertoEstado: 'Open',
    cerradoEstado: 'Closed',
    servicioMoto: 'Moto',
    desde: 'since',
    solicitudVista: 'Trademark application',
    abrirPais: 'Open in production',
    confirmarTitulo: 'Confirmation',
    confirmarAbrir: (servicio: string, pais: string) =>
      `Open ${servicio} in ${pais} in production? By opening you confirm the legal work and passenger insurance for that country are ready.`,
    confirmarCerrar: (servicio: string, pais: string) =>
      `Close ${servicio} in ${pais}? It stops working in every city of that country in production.`,
    siAbrir: 'Yes, open',
    paisAbierto: (servicio: string) => `The country is now open for ${servicio} in production.`,
    opcionesPais: 'More country options',
    cerrarPais: 'Close in production',
    confirmarCierre: 'Confirm closing',
    cancelar: 'Cancel',
    paisCerrado: (servicio: string) => `The country is now closed for ${servicio} in production.`,
    sinPaises: 'No country can be opened for passengers yet.',
    papeles: 'Driver documents',
    pendientes: 'To review',
    aprobados: 'Approved',
    rechazados: 'Rejected',
    sinPapeles: 'No documents in this list.',
    tiposPapel: {
      licencia_moto: 'Motorcycle license',
      antecedentes_penales: 'Criminal record certificate',
      licencia_conducir: 'Driver’s license (car)',
      certificado_medico: 'Medical certificate',
    } as Record<string, string>,
    estadosPapel: {
      pendiente: 'To review',
      aprobado: 'Approved',
      rechazado: 'Rejected',
    } as Record<string, string>,
    verArchivo: 'View file',
    vence: 'Expires on (optional)',
    aprobar: 'Approve',
    aprobado: 'Approved.',
    opcionesPapel: 'More document options',
    rechazar: 'Reject',
    motivoRechazo: 'Reason for rejecting (the person sees it to fix it)',
    motivoRechazoEjemplo: 'What they need to fix',
    confirmarRechazo: 'Confirm rejection',
    rechazado: 'Rejected. The person can now see the reason.',
    verConductor: 'See what’s missing',
    subido: 'uploaded on',
    conductor: 'Driver',
    cerrarConductor: 'Close',
    ciudad: 'City',
    tasaTitulo: 'Bolívar reference rate',
    tasaAyuda:
      'With this rate, riders, customers and drivers see the bolívar equivalent next to the dollar price. It’s for reference only: the order, the ride and the commission stay in dollars.',
    tasaPorDolar: 'bolívars per dollar',
    tasaEnUso: 'In use today',
    tasaSinCargar: 'No rate yet: the bolívar equivalent isn’t shown.',
    tasaFuente: {
      bcv: 'Official BCV rate, automatic',
      equipo: 'Official, entered by the team',
      flotante: 'Floating: official',
      fija: 'Fixed, set by the team',
    },
    tasaDel: 'from',
    tasaComo: 'How is the rate set?',
    tasaModoOficial: 'Official BCV rate, automatic (recommended): the Central Bank’s, every day',
    tasaModoFlotante: 'Floating: the official rate plus a percentage adjustment',
    tasaModoFija: 'Fixed: a rate you set that doesn’t expire until you change it',
    tasaAjuste: 'Adjustment over the official rate (%)',
    tasaAjusteAyuda: 'Positive to raise it, negative to lower it.',
    tasaQuedaria: 'It would be',
    tasaSinOficial:
      'With no official rate available, the floating rate isn’t shown until one arrives.',
    tasaFija: 'Fixed rate (bolívars per dollar)',
    tasaOficialHoy: 'Central Bank official rate',
    tasaFijaAyuda: 'It must be within 30% of the official rate. A number further away isn’t saved.',
    tasaAjusteFuera: (max: number) => `The adjustment must be between -${max}% and ${max}%.`,
    tasaFijaInvalida: 'Enter the fixed rate as a number greater than zero.',
    tasaCambiadoPor: 'Last change:',
    tasaGuardar: 'Save',
    tasaGuardada: 'Saved.',
    nacimiento: 'Date of birth',
    sinFecha: 'no date',
    identidad: 'Identity',
    identidadAyuda: 'Identity is approved in Verifications.',
    irVerificaciones: 'Go to Verifications',
    seMudo:
      'Reviewing documents, motorbikes and cars moved to Verifications: everything about each driver is there, with their activation bar.',
    estadosIdentidad: {
      sin_enviar: 'Not sent yet',
      pendiente: 'To review',
      aprobado: 'Approved',
      aprobada: 'Approved',
      rechazado: 'Rejected',
      rechazada: 'Rejected',
    } as Record<string, string>,
    motoActiva: 'Active motorbike',
    sinMoto: 'No active vehicle yet.',
    habilitacion: 'Moto approval',
    estadosHabilitacion: {
      aprobada: 'Approved',
      pendiente: 'Pending',
      rechazada: 'Rejected',
      suspendida: 'Suspended',
      ninguna: 'Not approved',
      sin_solicitar: 'Not approved',
      vencida: 'Expired',
    } as Record<string, string>,
    enPlazo: 'Enabled by grace period',
    sinFechaAyuda:
      'Date of birth missing: it is saved automatically when you approve the identity if it reads well on their ID.',
    edadAprobada: 'Age approved',
    edadMinimaDe: (n: number) => `Be ${n} or older (the minimum age in their country)`,
    leFalta: 'Missing',
    nadaFalta: 'Nothing missing for Moto.',
    requisitos: {
      identidad: 'Verified identity',
      antecedentes_pasajeros: 'Background check to carry passengers',
      antecedentes: 'Criminal background',
      historial_manejo: 'Driving record',
      licencia_moto: 'Motorcycle license',
      edad_minima_21: 'Meet the minimum age in their country',
      seguro_pasajeros: 'Insurance',
      seguro_vehiculo: 'Insurance',
      licencia: 'Driver’s license (car)',
      inspeccion_vehiculo: 'Vehicle inspection',
    } as Record<string, string>,
    aprobarEdad: 'Approve age',
    aprobarAntecedentesPrueba: 'Approve background check (test account)',
    habilitar: 'Approve for Moto',
    habilitado: 'Driver approved for Moto.',
    habilitacionCarro: 'Car approval',
    nadaFaltaCarro: 'Nothing missing for Car.',
    sinMotoServicio:
      'No motorcycle registered: Moto trips won’t reach them until they register one and we approve it.',
    sinCarroServicio:
      'No car registered: Car trips won’t reach them until they register one and we approve it.',
    habilitarCarro: 'Approve for Car',
    habilitadoCarro: 'Driver approved for Car.',
    habilitacionCarga: 'Cargo approval',
    nadaFaltaCarga: 'Nothing missing for Cargo.',
    habilitarCarga: 'Approve for Cargo',
    habilitadoCarga: 'Driver approved for Cargo.',
    vehiculoActivo: 'Active vehicle',
    noHabilitado: 'Can’t approve yet. Missing:',
    habilitadoPorPlazo: (fecha: string, papeles: string) =>
      `Approved within their document window: they have until ${fecha} to upload ${papeles}.`,
    hecho: 'Done.',
    motos: 'Documents, motorbikes and cars',
    sinMotos: 'No motorbikes or cars waiting for review.',
    tiposVehiculo: { moto: 'Moto', carro: 'Car' } as Record<string, string>,
    plazas: (n: number) => `${n} seats`,
    documentosCarro: {
      registro: 'Vehicle title or registration',
      seguro: 'Insurance',
      seguro_pasajeros: 'Insurance',
      inspeccion: 'Vehicle inspection',
      foto_frente: 'Front photo',
      foto_lado: 'Side photo',
      foto_placa: 'Plate photo',
      foto_interior: 'Interior photo',
      // C-CARGA-REFRIGERADA
      foto_equipo_frio: 'Cooling unit photo',
      permiso_sanitario: 'Vehicle health permit',
    } as Record<string, string>,
    aprobarCarro: 'Approve car',
    // C-CARRO-CATEGORIAS (Nov 14, 2026).
    categoriaCarro: 'Car category',
    categoriasCarro: {
      auto: 'Whatever it qualifies for (Comfort if it qualifies; otherwise Car)',
      estandar: 'Car (economy)',
      comfort: 'Car Comfort',
      premium: 'Car Premium (decided by our team)',
    } as Record<string, string>,
    categoriaActual: 'Category',
    cambiarCategoria: 'Change the category',
    motivoCategoria: 'Reason for the category change',
    categoriaCambiada: 'Category changed.',
    carroAprobado: 'Car approved.',
    opcionesCarro: 'More car options',
    rechazarCarro: 'Reject car',
    placa: 'Plate',
    documentosMoto: {
      registro: 'Motorbike registration',
      seguro: 'Insurance',
      seguro_pasajeros: 'Insurance',
      inspeccion: 'Inspection',
      foto_frente: 'Front photo',
      foto_lado: 'Side photo',
      foto_placa: 'Plate photo',
      foto_interior: 'Interior photo',
      // C-CARGA-REFRIGERADA
      foto_equipo_frio: 'Cooling unit photo',
      permiso_sanitario: 'Vehicle health permit',
    } as Record<string, string>,
    aprobarDoc: 'Approve document',
    aprobarMoto: 'Approve motorbike',
    motoAprobada: 'Motorbike approved.',
    opcionesMoto: 'More motorbike options',
    rechazarMoto: 'Reject motorbike',
    estadoVehiculo: 'Status',
    suspenderMoto: 'Suspend motorbike',
    suspenderCarro: 'Suspend car',
    motivoSuspension: 'Reason for the suspension (the person sees it)',
    suspendido: 'Vehicle suspended.',
    reactivarMoto: 'Approve motorbike again',
    reactivarCarro: 'Approve car again',
    esperaReenvio: 'The driver has to fix it and send it again from Driver.',
    sinDocumentos: 'No documents uploaded yet.',
    seguroEnPlazo: (vence: string) =>
      `Insurance: pending, within the documents grace period${vence ? ` (ends ${vence})` : ''}. The vehicle can be approved with the registration; once the period ends, the driver can’t go online without approved insurance.`,
  },
};

export type Textos = (typeof T)['es'];
/** C-VERIFICACION-UNICA: los textos de la revisión, para la pieza de Verificaciones. */
export const T_MOTO = T;
// C-SIN-CODIGOS-CRUDOS: un código que la tabla no conoce se dice en palabras, nunca crudo.
const enPalabras = (mapa: Record<string, string>, clave: string | null | undefined) =>
  palabra(mapa, clave);
const mensaje = (x: unknown) => (x instanceof ErrorApi ? x.message : String(x));

// ---------------------------------------------------------------- 1. abrir en una ciudad

/** C-CASCO-POR-HECHO (17 dic 2026, Richard): el casco del pasajero no se pide ni se muestra. */
const sinPorHecho = (lista: readonly string[]) =>
  lista.filter((r) => !REQUISITOS_POR_HECHO.includes(r));

/** Lo que se rellena de una ciudad, venga de la zona guardada o de los datos de fábrica. */
interface DatosCiudad {
  id: string;
  nombre: string;
  lat: number;
  lng: number;
  radioKm: number;
  zonaHoraria: string;
  moneda: string;
}

/** La tarifa que se va a cobrar, para mirar: la de mercado o la que la ciudad ya tiene. */
function TarifaALaVista({
  titulo,
  ayuda,
  lineas,
  carga,
}: {
  titulo: string;
  ayuda: string;
  lineas: readonly (readonly [string, string])[];
  carga: readonly string[];
}) {
  return (
    <div role="group" aria-label={titulo}>
      <h3>{titulo}</h3>
      <p className="pista">{ayuda}</p>
      <ul className="lista">
        {lineas.map(([nombre, monto]) => (
          <li key={nombre}>
            <div className="lista-texto">
              <strong>{nombre}</strong>
              <span>{monto}</span>
            </div>
          </li>
        ))}
        {carga.map((linea) => (
          <li key={linea} data-testid="carga-tarifa-mercado">
            <div className="lista-texto">
              <span>{linea}</span>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

type TarifaCiudad = TarifaViaje & { activa: boolean; moneda: string };
/** Lo que ya tiene una ciudad en un servicio. `clave` dice de cuál es: la de otra no se usa. */
type LoQueTiene = {
  clave: string;
  tarifa: TarifaCiudad | null;
  moneda: string | null;
  fallo: boolean;
};

/** Lo que se espera sin teclas nuevas antes de leer: escribir el código no es una lectura por letra. */
const ESPERA_LECTURA_MS = 300;

/**
 * C-ZONA-GUARDAR-SIN-PISAR: la tarifa y la moneda que la ciudad ya tiene en ese servicio. `buscando` es
 * cierto desde la primera tecla de un código nuevo: mientras tanto no se puede abrir.
 */
function useLoQueTiene(servicio: string, codigo: string, buscar: boolean) {
  const clave = buscar ? `${servicio}|${codigo}` : '';
  const [dato, setDato] = useState<LoQueTiene | null>(null);
  const [vuelta, setVuelta] = useState(0);
  useEffect(() => {
    if (!clave) return;
    let vigente = true;
    const q = new URLSearchParams({ servicio, zona: codigo });
    const leer = () =>
      pedir<{ tarifas?: TarifaCiudad[]; ciudad?: { moneda: string } | null }>(
        'GET',
        `/datos/admin/viajes/tarifas?${q}`,
      )
        .then((r) => {
          if (!vigente) return;
          const tarifa = (r.tarifas ?? []).find((x) => x.activa) ?? null;
          setDato({ clave, tarifa, moneda: r.ciudad?.moneda ?? null, fallo: false });
        })
        .catch(() => {
          if (vigente) setDato({ clave, tarifa: null, moneda: null, fallo: true });
        });
    const reloj = setTimeout(() => void leer(), ESPERA_LECTURA_MS);
    return () => {
      vigente = false;
      clearTimeout(reloj);
    };
  }, [clave, servicio, codigo, vuelta]);
  const suyo = dato?.clave === clave ? dato : null;
  return {
    clave,
    buscando: Boolean(clave) && !suyo,
    fallo: suyo?.fallo ?? false,
    tarifa: suyo?.tarifa ?? null,
    moneda: suyo?.moneda ?? null,
    volverALeer: () => {
      setDato(null);
      setVuelta((n) => n + 1);
    },
  };
}

const TARIFA_EN_BLANCO = { base: '', porKm: '', porMinuto: '', minimo: '' };

function AbrirCiudad({ idioma, t }: { idioma: Idioma; t: Textos }) {
  const b = useBorrador({
    // C-ZONA-GUARDAR-SIN-PISAR: nombre nuevo para no recuperar borradores con el radio y la hora de antes.
    formulario: 'abrir-servicio-ciudad',
    cuenta: 'superadmin',
    inicial: {
      id: '',
      nombre: '',
      lat: '',
      lng: '',
      radioKm: '',
      zonaHoraria: '',
      moneda: '',
      motivo: '',
      servicio: 'moto',
      base: '',
      porKm: '',
      porMinuto: '',
      minimo: '',
      // Para qué servicio, ciudad y moneda se escribió la tarifa: la de otra no se usa.
      tarifaPara: '',
    },
    almacen: almacenNavegador,
  });
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [enviando, setEnviando] = useState(false);
  const v = b.valores;
  const servicio =
    v.servicio === 'carro' ||
    v.servicio === 'envios' ||
    v.servicio === 'carga' ||
    v.servicio === 'comida'
      ? v.servicio
      : 'moto';
  const comida = servicio === 'comida';
  const nombreServicio = enPalabras(t.nombresServicio, servicio);
  const venezuela = v.id.trim().toUpperCase().startsWith('VE');
  // C-ABRIR-CIUDAD (13 nov 2026): Moto y Carro en Venezuela traen tarifa de mercado
  // (C-CARRO-TARIFA-VE); Comida trae las suyas (C-COMIDA-CIUDAD); lo demás se escribe.
  // C-CARRO-EEUU (26 dic 2026): la tarifa de mercado es la del PAÍS de la ciudad (las dos primeras
  // letras de su código), no siempre la de Venezuela. Sin código todavía, se enseña la de Venezuela.
  const codigo = v.id.trim().toUpperCase();
  const paisTarifa = codigo.length < 2 ? 'VE' : codigo.slice(0, 2);
  // C-ZONA-GUARDAR-SIN-PISAR: una ciudad que ya tiene tarifa de este servicio la conserva; reemplazarla se
  // pide a propósito, y ese pedido vale solo para esa ciudad y ese servicio.
  const codigoValido = CODIGO_CIUDAD.test(codigo);
  const tiene = useLoQueTiene(servicio, codigo, !comida && codigoValido);
  const [otraPara, setOtraPara] = useState('');
  const conserva = Boolean(tiene.tarifa) && otraPara !== tiene.clave;
  // La moneda de la tarifa: la escrita o, vacía, la que ya tiene la ciudad o la de su país. Viaja con la
  // tarifa escrita, para que el servidor la rechace si la ciudad cobra en otra.
  const monedaTarifa =
    v.moneda.trim().toUpperCase() || (tiene.moneda ?? monedaDeViajes(paisTarifa));
  // La misma función del servidor: en otra moneda no hay tarifa de mercado y se pide escribirla.
  const deMercado =
    comida || tiene.tarifa ? null : tarifaDeMercadoEn(paisTarifa, servicio, monedaTarifa);
  const escribe = !comida && !conserva && !deMercado;
  const claveTarifa = `${servicio}|${codigo}|${monedaTarifa}`;
  const casillas = v.tarifaPara === claveTarifa ? v : TARIFA_EN_BLANCO;
  const tarifaEscrita = {
    base: textoAMonto(casillas.base, monedaTarifa),
    porKm: textoAMonto(casillas.porKm, monedaTarifa),
    porMinuto: textoAMonto(casillas.porMinuto, monedaTarifa),
    minimo: textoAMonto(casillas.minimo, monedaTarifa),
  };
  const tarifaLista =
    [casillas.base, casillas.porKm, casillas.porMinuto, casillas.minimo].every(
      (x) => x.trim() !== '',
    ) && Object.values(tarifaEscrita).every((n) => Number.isFinite(n) && n >= 0);
  /** Cambia una casilla de la tarifa; si lo escrito era de otra ciudad o moneda, las demás se vacían. */
  const escribirTarifa = (clave: keyof typeof TARIFA_EN_BLANCO, texto: string) =>
    b.setValores((antes) => ({
      ...antes,
      ...(antes.tarifaPara === claveTarifa ? {} : TARIFA_EN_BLANCO),
      [clave]: texto,
      tarifaPara: claveTarifa,
    }));
  const vaciarTarifa = () =>
    b.setValores((antes) => ({ ...antes, ...TARIFA_EN_BLANCO, tarifaPara: '' }));
  const usd = (c: number) => formatearMonto(c, 'USD', idioma);
  const lineasTarifa = (x: TarifaViaje, moneda: string) =>
    (
      [
        [t.base, x.base],
        [t.porKm, x.porKm],
        [t.porMinuto, x.porMinuto],
        [t.minimo, x.minimo],
      ] as const
    ).map(([nombre, monto]) => [nombre, formatearMonto(monto, moneda, idioma)] as const);

  // C-CARRO-EEUU: abrir un servicio en una zona que YA existe no obliga a escribir de nuevo su centro,
  // su radio ni su hora (un número distinto le cambiaría la cobertura): se traen de la zona.
  const [trayendo, setTrayendo] = useState(false);
  /** Con `deFabrica` (los botones de una ciudad conocida), si la zona no existe se usan esos datos. */
  async function traerZona(deFabrica?: DatosCiudad) {
    setError('');
    setOk('');
    setTrayendo(true);
    try {
      const codigo = deFabrica?.id ?? v.id.trim().toUpperCase();
      const r = await pedir<{ zonas?: DatosCiudad[] }>('GET', '/datos/admin/zonas');
      const guardada = (r.zonas ?? []).find((x) => x.id === codigo);
      const z = guardada ?? deFabrica;
      if (!z) {
        setError(t.zonaNoExiste);
        return;
      }
      b.setValores((antes) => ({
        ...antes,
        id: z.id,
        nombre: z.nombre,
        lat: String(z.lat),
        lng: String(z.lng),
        radioKm: String(z.radioKm),
        zonaHoraria: z.zonaHoraria,
        moneda: z.moneda,
      }));
      if (guardada) setOk(t.zonaTraida(z.nombre));
    } catch (x) {
      setError(mensaje(x));
    } finally {
      setTrayendo(false);
    }
  }

  const listo =
    codigoValido &&
    v.motivo.trim().length >= 3 &&
    !trayendo &&
    !tiene.buscando &&
    !tiene.fallo &&
    (!escribe || tarifaLista);

  async function abrir(e: React.FormEvent) {
    e.preventDefault();
    // El botón apagado no basta: el formulario también se puede mandar sin tocarlo.
    if (!listo || enviando) return;
    setError('');
    setOk('');
    // Viaja solo lo escrito: si la ciudad ya existe, lo vacío se queda como estaba.
    const numeros = Object.entries({ lat: v.lat, lng: v.lng, radioKm: v.radioKm })
      .filter(([, texto]) => texto.trim() !== '')
      .map(([casilla, texto]) => [casilla, Number(texto.trim().replace(',', '.'))] as const);
    if (!numeros.every(([, n]) => Number.isFinite(n))) {
      setError(t.numeroInvalido);
      return;
    }
    setEnviando(true);
    try {
      const moneda = escribe ? monedaTarifa : v.moneda.trim().toUpperCase();
      const r = await pedir<{
        zona: { id: string; pais: string; moneda: string };
        estado: string;
      }>('POST', comida ? '/datos/admin/comida/ciudades' : '/datos/admin/viajes/ciudades', {
        ...(comida ? {} : { servicio }),
        zona: {
          id: v.id.trim().toUpperCase(),
          ...(v.nombre.trim() ? { nombre: v.nombre.trim() } : {}),
          ...Object.fromEntries(numeros),
          ...(v.zonaHoraria.trim() ? { zonaHoraria: v.zonaHoraria.trim() } : {}),
          ...(moneda ? { moneda } : {}),
        },
        ...(escribe ? { tarifa: tarifaEscrita } : {}),
        motivo: v.motivo.trim(),
      });
      await b.limpiar();
      setOtraPara('');
      tiene.volverALeer();
      setOk(
        t.abierta(
          nombreServicio,
          r.zona.id,
          r.zona.pais,
          r.zona.moneda,
          enPalabras(t.estados, String(r.estado)),
        ),
      );
    } catch (x) {
      // Lo escrito se queda para corregirlo.
      setError(mensaje(x));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form
      className="formulario formulario-apilado tarjeta-form"
      onSubmit={(e) => void abrir(e)}
      noValidate
    >
      <h2>
        {t.abrir} <AyudaAqui guia="us-car-service" parrafo={3} idioma={idioma} />
      </h2>
      <p className="pista">{t.abrirAyuda}</p>
      <AvisoBorrador
        visible={b.recuperado}
        idioma={idioma}
        empezar={() => void b.empezarDeNuevo()}
      />
      <label>
        {t.servicio}
        <select value={servicio} onChange={(e) => b.cambiar('servicio', e.target.value)}>
          {(['moto', 'carro', 'envios', 'carga', 'comida'] as const).map((s) => (
            <option key={s} value={s}>
              {enPalabras(t.nombresServicio, s)}
            </option>
          ))}
        </select>
      </label>
      <div className="fila-botones">
        <button
          type="button"
          className="boton secundario"
          disabled={trayendo}
          onClick={() => void traerZona(CIUDAD_PRUEBAS_VENEZUELA)}
        >
          {t.usarCaracas}
        </button>
        <button
          type="button"
          className="boton secundario"
          disabled={trayendo}
          onClick={() => void traerZona(CIUDAD_EL_VIGIA)}
        >
          {comida ? t.usarElVigiaComida : t.usarElVigia}
        </button>
      </div>
      <label>
        {t.codigo}
        <input
          value={v.id}
          disabled={trayendo}
          onChange={(e) => b.cambiar('id', e.target.value.toUpperCase())}
          placeholder={t.codigoEjemplo}
          autoComplete="off"
        />
      </label>
      <div className="fila-botones">
        <button
          type="button"
          className="boton secundario"
          disabled={trayendo || !CODIGO_CIUDAD.test(v.id.trim().toUpperCase())}
          onClick={() => void traerZona()}
        >
          {t.traerZona}
        </button>
      </div>
      <label>
        {t.nombre}
        <input
          value={v.nombre}
          onChange={(e) => b.cambiar('nombre', e.target.value)}
          placeholder={t.nombreEjemplo}
        />
      </label>
      <label>
        {t.lat}
        <input
          inputMode="decimal"
          value={v.lat}
          onChange={(e) => b.cambiar('lat', e.target.value)}
          placeholder={t.coordenada}
        />
      </label>
      <label>
        {t.lng}
        <input
          inputMode="decimal"
          value={v.lng}
          onChange={(e) => b.cambiar('lng', e.target.value)}
          placeholder={t.coordenada}
        />
      </label>
      <label>
        {t.radio}
        <input
          type="number"
          min="1"
          max="100"
          value={v.radioKm}
          onChange={(e) => b.cambiar('radioKm', e.target.value)}
          placeholder={t.radioEjemplo}
        />
      </label>
      <label>
        {t.zonaHoraria}
        <input
          value={v.zonaHoraria}
          onChange={(e) => b.cambiar('zonaHoraria', e.target.value)}
          placeholder={t.horaEjemplo}
        />
      </label>
      <label>
        {t.moneda}
        <input
          value={v.moneda}
          maxLength={3}
          onChange={(e) => b.cambiar('moneda', e.target.value.toUpperCase())}
          placeholder={t.monedaEjemplo}
        />
      </label>
      <label>
        {t.motivo}
        <input
          value={v.motivo}
          maxLength={200}
          onChange={(e) => b.cambiar('motivo', e.target.value)}
          placeholder={t.motivoEjemplo}
        />
      </label>
      {comida ? (
        <div aria-label={t.comidaTitulo}>
          <h3>{t.comidaTitulo}</h3>
          <p className="pista">{t.comidaAyuda}</p>
          {venezuela || !v.id.trim() ? (
            <>
              <p className="pista" data-testid="comida-modelo">
                {t.comidaModelo}
              </p>
              <ul className="lista">
                {(
                  [
                    [t.envio, TARIFAS_COMIDA_VENEZUELA.envioBase],
                    [t.servicioCargo, TARIFAS_COMIDA_VENEZUELA.servicioMaximo],
                    [t.pedidoPequeno, TARIFAS_COMIDA_VENEZUELA.cargoPedidoPequeno],
                  ] as const
                )
                  // Una línea en cero no se enseña: en el modelo de hoy solo queda el envío.
                  .filter(([, centavos]) => centavos > 0)
                  .map(([nombre, centavos]) => (
                    <li key={nombre}>
                      <div className="lista-texto">
                        <strong>{nombre}</strong>
                        <span>
                          {nombre === t.servicioCargo
                            ? `${TARIFAS_COMIDA_VENEZUELA.servicioPb / 100} % (${usd(TARIFAS_COMIDA_VENEZUELA.servicioMinimo)} – ${usd(centavos)})`
                            : usd(centavos)}
                        </span>
                      </div>
                    </li>
                  ))}
              </ul>
            </>
          ) : null}
        </div>
      ) : tiene.buscando ? (
        <p className="pista" id="abrir-ciudad-espera" aria-live="polite">
          {t.buscandoTarifa}
        </p>
      ) : tiene.fallo ? (
        <>
          <p className="error-general" role="alert">
            {t.sinLeerTarifa}
          </p>
          <button type="button" className="boton secundario" onClick={tiene.volverALeer}>
            {t.reintentar}
          </button>
        </>
      ) : conserva && tiene.tarifa ? (
        <>
          <TarifaALaVista
            titulo={t.tarifaActual}
            ayuda={t.tarifaActualAyuda}
            lineas={lineasTarifa(tiene.tarifa, tiene.tarifa.moneda)}
            carga={servicio === 'carga' ? lineasTarifaCarga(tiene.tarifa, idioma) : []}
          />
          {/* C-CARGA: cuatro casillas borrarían sus camiones; la de Carga se cambia en Viajes. */}
          {servicio === 'carga' ? null : (
            <button
              type="button"
              className="boton secundario"
              onClick={() => {
                vaciarTarifa();
                setOtraPara(tiene.clave);
              }}
            >
              {t.escribirOtra}
            </button>
          )}
        </>
      ) : deMercado ? (
        <TarifaALaVista
          titulo={t.tarifaTitulo}
          ayuda={t.tarifaAyuda}
          lineas={lineasTarifa(deMercado, monedaTarifa)}
          // C-CARGA: la pick-up es la base; cada vehículo por su factor, y cada ayudante.
          carga={
            servicio === 'carga'
              ? lineasTarifaCarga({ ...deMercado, moneda: monedaTarifa }, idioma)
              : []
          }
        />
      ) : !codigoValido ? (
        <p className="pista">{t.primeroCodigo}</p>
      ) : (
        <fieldset aria-label={t.tarifaEscribe}>
          <legend>{t.tarifaEscribe}</legend>
          {tiene.tarifa ? (
            <>
              <p className="aviso-ambar">
                {t.reemplaza(
                  lineasTarifa(tiene.tarifa, tiene.tarifa.moneda)
                    .map(([nombre, monto]) => `${nombre}: ${monto}`)
                    .join(' · '),
                )}
              </p>
              <button type="button" className="boton secundario" onClick={() => setOtraPara('')}>
                {t.dejarLaSuya}
              </button>
            </>
          ) : null}
          <p className="pista">{t.tarifaEscribeAyuda}</p>
          {(
            [
              ['base', t.base],
              ['porKm', t.porKm],
              ['porMinuto', t.porMinuto],
              ['minimo', t.minimo],
            ] as const
          ).map(([clave, nombre]) => (
            <label key={clave}>
              {nombre}
              <input
                inputMode="decimal"
                value={new Map(Object.entries(casillas)).get(clave) ?? ''}
                onChange={(e) => escribirTarifa(clave, e.target.value)}
                placeholder="0.00"
              />
            </label>
          ))}
        </fieldset>
      )}
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
      {ok ? (
        <p className="texto-exito" role="status">
          {ok}
        </p>
      ) : null}
      <button
        type="submit"
        className="boton"
        disabled={!listo || enviando}
        aria-describedby={tiene.buscando ? 'abrir-ciudad-espera' : undefined}
      >
        {t.abrirBoton(nombreServicio)}
      </button>
    </form>
  );
}

// ---------------------------------------------------------------- 2. compuerta del país

type PaisPasajeros = {
  servicio: string;
  pais: string;
  abierto: boolean;
  solicitudMarca: string | null;
  abiertoEn: string | null;
};

function FilaPais({
  p,
  t,
  idioma,
  alCambiar,
}: {
  p: PaisPasajeros;
  t: Textos;
  idioma: Idioma;
  alCambiar: () => void;
}) {
  // C-MOTO-POR-PAIS (14 nov 2026, Richard): un botón y una sola confirmación en línea. Sin número
  // de marca ni contraseña: el superadmin ya inició sesión y la marca es un dato fijo del registro.
  const [confirmando, setConfirmando] = useState<'abrir' | 'cerrar' | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');

  async function enviar(abierto: boolean) {
    setError('');
    setOk('');
    setEnviando(true);
    try {
      await pedir('PUT', `/datos/admin/pasajeros-pais/${p.pais}/${p.servicio}`, {
        abierto,
        confirmo: abierto,
        nota: '',
      });
      setConfirmando(null);
      setOk((abierto ? t.paisAbierto : t.paisCerrado)(enPalabras(t.nombresServicio, p.servicio)));
      alCambiar();
    } catch (x) {
      setError(mensaje(x));
    } finally {
      setEnviando(false);
    }
  }
  const nombre = enPalabras(t.nombresServicio, p.servicio);

  return (
    <li
      className="tarjeta-form pd-apilada"
      data-testid={`pais-${p.pais}${p.servicio === 'moto' ? '' : `-${p.servicio}`}`}
    >
      <div className="lista-texto">
        <strong>
          {p.pais} · {enPalabras(t.nombresServicio, p.servicio)}{' '}
          <Insignia tono={p.abierto ? 'hecho' : 'apagado'}>
            {p.abierto ? t.abiertoEstado : t.cerradoEstado}
          </Insignia>
          {/* C-CARRO-EEUU: por qué nace cerrada y quién da la orden de abrirla. */}
          {p.pais === 'US' && p.servicio === 'carro' ? (
            <>
              {' '}
              <AyudaAqui guia="us-car-service" parrafo={1} idioma={idioma} />
            </>
          ) : null}
        </strong>
        {p.abierto ? (
          <span>
            {t.solicitudVista}: {p.solicitudMarca ?? ''}
            {p.abiertoEn ? ` · ${t.desde} ${p.abiertoEn}` : ''}
          </span>
        ) : null}
      </div>
      {p.abierto ? (
        <MenuTresPuntos
          etiqueta={t.opcionesPais}
          opciones={[
            { texto: t.cerrarPais, peligro: true, alTocar: () => setConfirmando('cerrar') },
          ]}
        />
      ) : confirmando === null ? (
        <div className="fila-botones">
          <button type="button" className="boton" onClick={() => setConfirmando('abrir')}>
            {t.abrirPais}
          </button>
        </div>
      ) : null}
      {confirmando ? (
        <div className="pd-confirmar" role="group" aria-label={t.confirmarTitulo}>
          <p>
            {confirmando === 'abrir'
              ? t.confirmarAbrir(nombre, p.pais)
              : t.confirmarCerrar(nombre, p.pais)}
          </p>
          <div className="fila-botones">
            <button
              type="button"
              className="boton"
              disabled={enviando}
              onClick={() => void enviar(confirmando === 'abrir')}
            >
              {confirmando === 'abrir' ? t.siAbrir : t.confirmarCierre}
            </button>
            <button
              type="button"
              className="boton secundario"
              disabled={enviando}
              onClick={() => setConfirmando(null)}
            >
              {t.cancelar}
            </button>
          </div>
        </div>
      ) : null}
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
      {ok ? (
        <p className="texto-exito" role="status">
          {ok}
        </p>
      ) : null}
    </li>
  );
}

function CompuertaPais({ t, idioma }: { t: Textos; idioma: Idioma }) {
  const [paises, setPaises] = useState<PaisPasajeros[] | null>(null);
  const [error, setError] = useState('');
  const cargar = useCallback(() => {
    pedir<{ paises: PaisPasajeros[] }>('GET', '/datos/admin/pasajeros-pais')
      .then((r) => setPaises(r.paises))
      .catch((x: unknown) => setError(mensaje(x)));
  }, []);
  useEffect(cargar, [cargar]);
  return (
    <>
      <h2>
        {t.compuerta} <AyudaAqui guia="open-peru-city" idioma={idioma} />
      </h2>
      <p className="pista">{t.compuertaAyuda}</p>
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
      {paises && paises.length === 0 ? <p className="pista">{t.sinPaises}</p> : null}
      <ul className="lista">
        {(paises ?? []).map((p) => (
          <FilaPais
            key={`${p.pais}-${p.servicio}`}
            p={p}
            t={t}
            idioma={idioma}
            alCambiar={cargar}
          />
        ))}
      </ul>
    </>
  );
}

// ---------------------------------------------------------------- 3. papeles del conductor

export type Papel = {
  id: string;
  conductorId: string;
  conductor: string;
  tipo: string;
  estado: 'pendiente' | 'aprobado' | 'rechazado';
  motivo: string;
  venceEn: string | null;
  creadoEn: string;
  pais: string | null;
};

/** Rechazar con motivo: se abre desde los tres puntos y el motivo es obligatorio. */
function Rechazo({
  formulario,
  cuenta,
  idioma,
  t,
  alConfirmar,
  alCancelar,
  etiqueta,
  boton,
}: {
  formulario: string;
  cuenta: string;
  idioma: Idioma;
  t: Textos;
  alConfirmar: (motivo: string) => Promise<boolean>;
  alCancelar: () => void;
  /** Otra etiqueta y otro botón (suspender en vez de rechazar). */
  etiqueta?: string;
  boton?: string;
}) {
  const b = useBorrador({
    formulario,
    cuenta,
    inicial: { motivo: '' },
    almacen: almacenNavegador,
  });
  return (
    <form
      className="formulario"
      onSubmit={(e) => {
        e.preventDefault();
        const motivo = b.valores.motivo.trim();
        if (!motivo) return;
        void alConfirmar(motivo).then((bien) => {
          if (bien) void b.limpiar();
        });
      }}
      noValidate
    >
      <AvisoBorrador
        visible={b.recuperado}
        idioma={idioma}
        empezar={() => void b.empezarDeNuevo()}
      />
      <label>
        {etiqueta ?? t.motivoRechazo}
        <input
          value={b.valores.motivo}
          maxLength={200}
          onChange={(e) => b.cambiar('motivo', e.target.value)}
          placeholder={t.motivoRechazoEjemplo}
        />
      </label>
      <div className="fila-botones">
        <button type="submit" className="boton" disabled={!b.valores.motivo.trim()}>
          {boton ?? t.confirmarRechazo}
        </button>
        <button type="button" className="boton secundario" onClick={alCancelar}>
          {t.cancelar}
        </button>
      </div>
    </form>
  );
}

export function FilaPapel({
  d,
  idioma,
  t,
  alCambiar,
  verConductor,
}: {
  d: Papel;
  idioma: Idioma;
  t: Textos;
  alCambiar: () => void;
  verConductor?: (id: string) => void;
}) {
  const [vence, setVence] = useState(d.venceEn?.slice(0, 10) ?? '');
  const [rechazando, setRechazando] = useState(false);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');

  async function cambiar(cuerpo: Record<string, unknown>, exito: string) {
    setError('');
    setOk('');
    try {
      await pedir('PUT', `/datos/admin/papeles-conductor/${d.id}`, cuerpo);
      setOk(exito);
      alCambiar();
      return true;
    } catch (x) {
      setError(mensaje(x));
      return false;
    }
  }

  return (
    <li className="tarjeta-form" data-testid={`papel-${d.id}`}>
      <div className="lista-texto">
        <strong>
          {nombrePapelPais(d.pais, servicioDelPapel(d.tipo), d.tipo, idioma) ??
            enPalabras(t.tiposPapel, d.tipo)}{' '}
          <Insignia estado={d.estado}>{enPalabras(t.estadosPapel, d.estado)}</Insignia>
        </strong>
        <span>
          {d.conductor}
          {d.pais ? ` · ${d.pais}` : ''} · {t.subido} <Hora fecha={d.creadoEn} idioma={idioma} />
          {d.motivo ? ` · ${d.motivo}` : ''}
        </span>
      </div>
      <div className="fila-botones">
        <a
          className="boton secundario"
          href={`/datos/admin/papeles-conductor/${d.id}/archivo`}
          target="_blank"
          rel="noopener noreferrer"
        >
          {t.verArchivo}
        </a>
        {verConductor ? (
          <button
            type="button"
            className="boton secundario"
            onClick={() => verConductor(d.conductorId)}
          >
            {t.verConductor}
          </button>
        ) : null}
      </div>
      {d.estado !== 'aprobado' ? (
        <div className="fila-botones">
          {papelVence(d.tipo) ? (
            <label>
              {t.vence}
              <input type="date" value={vence} onChange={(e) => setVence(e.target.value)} />
            </label>
          ) : null}
          <button
            type="button"
            className="boton exito"
            onClick={() =>
              void cambiar({ estado: 'aprobado', ...(vence ? { venceEn: vence } : {}) }, t.aprobado)
            }
          >
            {t.aprobar}
          </button>
        </div>
      ) : null}
      {d.estado !== 'rechazado' ? (
        <MenuTresPuntos
          etiqueta={t.opcionesPapel}
          opciones={[{ texto: t.rechazar, peligro: true, alTocar: () => setRechazando(true) }]}
        />
      ) : null}
      {rechazando ? (
        <Rechazo
          formulario="moto-rechazo-papel"
          cuenta={d.id}
          idioma={idioma}
          t={t}
          alCancelar={() => setRechazando(false)}
          alConfirmar={async (motivo) => {
            const bien = await cambiar({ estado: 'rechazado', motivo }, t.rechazado);
            if (bien) setRechazando(false);
            return bien;
          }}
        />
      ) : null}
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
      {ok ? (
        <p className="texto-exito" role="status">
          {ok}
        </p>
      ) : null}
    </li>
  );
}

/**
 * C-PAPELES-POR-PAIS: el servicio al que pertenece un papel del conductor (la licencia de carro es
 * de Carro; lo demás se nombra como en Moto, que en Perú es el mototaxi).
 */
const servicioDelPapel = (tipo: string) => (tipo === 'licencia_conducir' ? 'carro' : 'moto');

// ---------------------------------------------------------------- 4. conductor en detalle

type DetalleConductor = {
  nombre: string;
  /** C-CUENTA-PRUEBA: en una cuenta de prueba el equipo aprueba los antecedentes. */
  esPrueba?: boolean;
  fechaNacimiento: string | null;
  ciudad: { id: string; nombre: string; pais: string };
  identidad: string;
  documentos: {
    id: string;
    tipo: string;
    estado: string;
    motivo: string;
    venceEn: string | null;
  }[];
  vehiculoActivo: { id: string; tipo: string; estado: string; categoria?: string } | null;
  servicios: {
    servicioId: string;
    habilitacion: string | null;
    requisitosFaltantes: string[];
    puedeActivar: boolean;
    motivo: string;
    /** C-BARRA-IGUAL-REPARTO: tiene un vehículo que sirve para este servicio. */
    tieneVehiculo?: boolean;
    estadoServicio?: string;
    vehiculoCompatible?: boolean;
    /** C-FICHA-HABILITACION-VERDAD: la que guardó el equipo (sin contar el plazo de papeles). */
    habilitacionGuardada?: string | null;
  }[];
  /** Requisitos ya aprobados (del conductor y de su vehículo en uso). */
  cumplidos?: string[];
  /** C-EDAD-POR-PAIS: la edad de cada servicio que la pide en su país, con la fecha guardada. */
  edades?: { servicio: string; minima: number; edad: number | null; falta: string | null }[];
  datosDocumento?: DatosDocumentoFicha;
  cruces?: CruceDocumento[];
};

// ---------------------------------------------------------------- tasa de referencia (bolívares)

type FuenteTasa = 'bcv' | 'equipo' | 'flotante' | 'fija';
type ModoTasa = 'oficial' | 'flotante' | 'fija';
type FilaTasaRef = {
  pais: string;
  moneda: string;
  enUso: { tasa: number; fecha: string; fuente: FuenteTasa } | null;
  oficial: { tasa: number; fecha: string; fuente: 'bcv' | 'equipo' } | null;
  modo: {
    modo: ModoTasa;
    ajustePct: number | null;
    tasaFija: number | null;
    cambiadoEn: string | null;
    cambiadoPor: string | null;
  };
};

const numeroTasa = (n: number, idioma: Idioma) =>
  new Intl.NumberFormat(idioma === 'en' ? 'en-US' : 'es-VE', { maximumFractionDigits: 4 }).format(
    n,
  );
// La tasa es de un día (sin hora): se escribe ese día, con el año (C-HORARIO-EMPLEADO).
const fechaTasa = (f: string, idioma: Idioma) =>
  formatearFechaHora(`${f.slice(0, 10)} 12:00:00`, {
    idioma,
    formato: '24',
    zona: 'UTC',
    estilo: 'fecha_larga',
  });
const leerNumero = (v: string) => Number(v.trim().replace(',', '.'));

/**
 * C-BS-REFERENCIA / C-TASA-MODOS: arriba, la tasa que se usa hoy, su fuente y su fecha (aunque nadie
 * la haya escrito: la oficial del Banco Central llega sola). Debajo, cómo sale: oficial automática,
 * flotante (oficial más un ajuste, con vista previa) o fija. Solo informativa: los montos siguen en
 * dólares.
 */
function TasaReferencia({ idioma, t }: { idioma: Idioma; t: Textos }) {
  const b = useBorrador({
    formulario: 'moto-tasa-referencia',
    cuenta: 'superadmin',
    inicial: { modo: '', ajuste: '', fija: '' },
    almacen: almacenNavegador,
  });
  const [filas, setFilas] = useState<FilaTasaRef[]>([]);
  const [maximo, setMaximo] = useState(30);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const cargar = useCallback(() => {
    pedir<{ tasas: FilaTasaRef[]; ajusteMaximoPct?: number }>(
      'GET',
      '/datos/admin/tasas-referencia',
    )
      .then((r) => {
        setFilas(r.tasas);
        if (r.ajusteMaximoPct) setMaximo(r.ajusteMaximoPct);
      })
      .catch((x: unknown) => setError(mensaje(x)));
  }, []);
  useEffect(cargar, [cargar]);

  const fuente = (u: NonNullable<FilaTasaRef['enUso']>, f: FilaTasaRef) =>
    u.fuente === 'flotante'
      ? `${t.tasaFuente.flotante} ${(f.modo.ajustePct ?? 0) >= 0 ? '+' : ''}${numeroTasa(f.modo.ajustePct ?? 0, idioma)} %`
      : t.tasaFuente[u.fuente];

  async function guardar(e: React.FormEvent, f: FilaTasaRef, modo: ModoTasa) {
    e.preventDefault();
    setError('');
    setOk('');
    let cuerpo: { modo: ModoTasa; ajustePct?: number; tasaFija?: number } = { modo };
    if (modo === 'flotante') {
      const ajuste = leerNumero(b.valores.ajuste || String(f.modo.ajustePct ?? ''));
      if (
        !Number.isFinite(ajuste) ||
        Math.abs(ajuste) > maximo ||
        (b.valores.ajuste.trim() === '' && f.modo.ajustePct == null)
      ) {
        setError(t.tasaAjusteFuera(maximo));
        return;
      }
      cuerpo = { modo, ajustePct: ajuste };
    }
    if (modo === 'fija') {
      const fija = leerNumero(b.valores.fija || String(f.modo.tasaFija ?? ''));
      if (!(fija > 0) || !Number.isFinite(fija)) {
        setError(t.tasaFijaInvalida);
        return;
      }
      cuerpo = { modo, tasaFija: fija };
    }
    try {
      await pedir('PUT', `/datos/admin/tasas-referencia/${f.pais}/modo`, cuerpo);
      await b.limpiar();
      setOk(t.tasaGuardada);
      cargar();
    } catch (x) {
      setError(mensaje(x));
    }
  }

  return (
    <div className="tarjeta-form" data-testid="tasa-referencia">
      <h2>
        {t.tasaTitulo}
        <AyudaAqui guia="bolivar-reference-rate" idioma={idioma} />
      </h2>
      <p className="pista">{t.tasaAyuda}</p>
      <AvisoBorrador
        visible={b.recuperado}
        idioma={idioma}
        empezar={() => void b.empezarDeNuevo()}
      />
      {filas.map((f) => {
        const modo = (b.valores.modo || f.modo.modo) as ModoTasa;
        const ajusteTexto =
          b.valores.ajuste !== '' ? b.valores.ajuste : String(f.modo.ajustePct ?? '');
        const fijaTexto = b.valores.fija !== '' ? b.valores.fija : String(f.modo.tasaFija ?? '');
        const ajuste = leerNumero(ajusteTexto);
        const vista =
          f.oficial &&
          ajusteTexto.trim() !== '' &&
          Number.isFinite(ajuste) &&
          Math.abs(ajuste) <= maximo
            ? Math.round(f.oficial.tasa * (1 + ajuste / 100) * 10_000) / 10_000
            : null;
        return (
          <form key={f.pais} onSubmit={(e) => void guardar(e, f, modo)}>
            <p>
              <strong>
                {t.tasaEnUso} · {f.pais}
              </strong>
            </p>
            {f.enUso ? (
              <p>
                <strong>
                  {numeroTasa(f.enUso.tasa, idioma)} {t.tasaPorDolar}
                </strong>{' '}
                · <Pastilla tono="exito">{fuente(f.enUso, f)}</Pastilla> · {t.tasaDel}{' '}
                {fechaTasa(f.enUso.fecha, idioma)}
              </p>
            ) : (
              <p className="pista">{t.tasaSinCargar}</p>
            )}
            {/* Con la flotante, la fija o una escrita por el equipo: la oficial al lado, para comparar. */}
            {f.oficial && f.oficial.fuente === 'bcv' && f.enUso?.fuente !== 'bcv' ? (
              <p className="pista" data-testid={`tasa-oficial-${f.pais}`}>
                {t.tasaOficialHoy}: {numeroTasa(f.oficial.tasa, idioma)} {t.tasaPorDolar} ·{' '}
                {t.tasaDel} {fechaTasa(f.oficial.fecha, idioma)}
              </p>
            ) : null}
            {f.modo.cambiadoEn ? (
              <p className="pista">
                {t.tasaCambiadoPor} {fechaTasa(f.modo.cambiadoEn, idioma)}
                {f.modo.cambiadoPor ? ` · ${f.modo.cambiadoPor}` : ''}
              </p>
            ) : null}
            <fieldset>
              <legend>{t.tasaComo}</legend>
              {(
                [
                  ['oficial', t.tasaModoOficial],
                  ['flotante', t.tasaModoFlotante],
                  ['fija', t.tasaModoFija],
                ] as const
              ).map(([valor, texto]) => (
                <label key={valor}>
                  <input
                    type="radio"
                    name={`modo-tasa-${f.pais}`}
                    value={valor}
                    checked={modo === valor}
                    onChange={() => {
                      // El aviso de un intento anterior no se queda al elegir otra opción.
                      setError('');
                      b.cambiar('modo', valor);
                    }}
                  />
                  {texto}
                </label>
              ))}
            </fieldset>
            {modo === 'flotante' ? (
              <>
                <label>
                  {t.tasaAjuste}
                  <input
                    value={ajusteTexto}
                    onChange={(e) => b.cambiar('ajuste', e.target.value)}
                    placeholder="0"
                    inputMode="decimal"
                  />
                </label>
                <p className="pista">{t.tasaAjusteAyuda}</p>
                <p role="status">
                  {f.oficial
                    ? vista != null
                      ? `${t.tasaQuedaria} ${numeroTasa(vista, idioma)} ${t.tasaPorDolar}`
                      : ''
                    : t.tasaSinOficial}
                </p>
              </>
            ) : null}
            {modo === 'fija' ? (
              <label>
                {t.tasaFija}
                <input
                  value={fijaTexto}
                  onChange={(e) => b.cambiar('fija', e.target.value)}
                  placeholder="0,00"
                  inputMode="decimal"
                />
              </label>
            ) : null}
            {modo === 'fija' ? <p className="pista">{t.tasaFijaAyuda}</p> : null}
            <button type="submit" className="boton">
              {t.tasaGuardar}
            </button>
          </form>
        );
      })}
      {error ? <p className="error">{error}</p> : null}
      {ok ? (
        <p className="texto-exito" role="status">
          {ok}
        </p>
      ) : null}
    </div>
  );
}

/**
 * C-CARRO-CATEGORIAS: la categoría de un carro ya aprobado (el equipo lo sube a Premium o lo baja).
 * El servidor comprueba los requisitos del país; lo escrito no se pierde (borrador).
 */
function CategoriaCarro({
  vehiculo,
  idioma,
  t,
  alCambiar,
}: {
  vehiculo: { id: string; categoria?: string };
  idioma: Idioma;
  t: Textos;
  alCambiar: () => void;
}) {
  const b = useBorrador({
    formulario: 'carro-categoria',
    cuenta: vehiculo.id,
    inicial: { categoria: vehiculo.categoria ?? 'estandar', motivo: '' },
    almacen: almacenNavegador,
  });
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setOk('');
    try {
      await pedir('PUT', `/datos/admin/vehiculos/${vehiculo.id}/categoria`, {
        categoria: b.valores.categoria,
        motivo: b.valores.motivo.trim(),
      });
      await b.limpiar();
      setOk(t.categoriaCambiada);
      alCambiar();
    } catch (x) {
      setError(mensaje(x));
    }
  }
  return (
    <form
      className="formulario formulario-apilado"
      onSubmit={(e) => void enviar(e)}
      noValidate
      data-testid="categoria-carro"
    >
      <p className="pista">
        {t.categoriaActual}: {enPalabras(t.categoriasCarro, vehiculo.categoria ?? 'estandar')}
      </p>
      <AvisoBorrador
        visible={b.recuperado}
        idioma={idioma}
        empezar={() => void b.empezarDeNuevo()}
      />
      <label>
        {t.categoriaCarro}
        <select
          value={b.valores.categoria}
          onChange={(e) => b.cambiar('categoria', e.target.value)}
        >
          {(['estandar', 'comfort', 'premium'] as const).map((c) => (
            <option key={c} value={c}>
              {enPalabras(t.categoriasCarro, c)}
            </option>
          ))}
        </select>
      </label>
      <label>
        {t.motivoCategoria}
        <input value={b.valores.motivo} onChange={(e) => b.cambiar('motivo', e.target.value)} />
      </label>
      <button
        type="submit"
        className="boton"
        disabled={
          b.valores.motivo.trim().length < 3 ||
          b.valores.categoria === (vehiculo.categoria ?? 'estandar')
        }
      >
        {t.cambiarCategoria}
      </button>
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
      {ok ? (
        <p className="texto-exito" role="status">
          {ok}
        </p>
      ) : null}
    </form>
  );
}

export function Conductor({
  id,
  base,
  idioma,
  t,
  alCerrar,
  alCambiar,
  conCambiarCiudad = true,
}: {
  id: string;
  base: string;
  idioma: Idioma;
  t: Textos;
  /** Sin él, no hay botón de cerrar (la pieza vive dentro de la ficha). */
  alCerrar?: () => void;
  /** Algo se decidió (la barra de activación se recalcula). */
  alCambiar?: () => void;
  /** En la ficha del conductor «Cambiar ciudad» ya está en sus tres puntos: no se repite. */
  conCambiarCiudad?: boolean;
}) {
  const [d, setD] = useState<DetalleConductor | null>(null);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [faltan, setFaltan] = useState<string[]>([]);
  const cargar = useCallback(() => {
    pedir<DetalleConductor>('GET', `/datos/admin/conductores/${id}/pasajeros`)
      // Una respuesta incompleta nunca tumba la ficha donde vive esta pieza (Verificaciones).
      .then((x) =>
        Array.isArray(x?.servicios) && x.ciudad
          ? setD({
              ...x,
              // C-CASCO-POR-HECHO: lo que se da por hecho nunca se muestra como pendiente.
              servicios: x.servicios.map((s) => ({
                ...s,
                requisitosFaltantes: sinPorHecho(s.requisitosFaltantes ?? []),
              })),
            })
          : setD(null),
      )
      .catch((x: unknown) => setError(mensaje(x)));
  }, [id]);
  useEffect(cargar, [cargar]);

  async function hacer(metodo: 'PUT', ruta: string, cuerpo: unknown, exito: string) {
    setError('');
    setOk('');
    setFaltan([]);
    try {
      const r = await pedir<{ porPlazo?: { venceEn: string | null; pendientes: string[] } }>(
        metodo,
        ruta,
        cuerpo,
      );
      // C-HABILITAR-IGUAL-LETRERO: si se habilitó por su plazo, se dice hasta cuándo y qué le falta.
      const pp = r?.porPlazo;
      if (pp?.venceEn && pp.pendientes.length) {
        const servicio = ruta.split('/').pop() ?? 'moto';
        const fecha = formatearFechaHora(`${pp.venceEn.slice(0, 10)} 12:00:00`, {
          idioma,
          formato: '24',
          zona: 'UTC',
          estilo: 'fecha',
        });
        const papeles = new Intl.ListFormat(idioma === 'en' ? 'en-US' : 'es', {
          type: 'conjunction',
        }).format(pp.pendientes.map((x) => requisitoDe(servicio)(x).toLowerCase()));
        setOk(t.habilitadoPorPlazo(fecha, papeles));
      } else setOk(exito);
      cargar();
      alCambiar?.();
    } catch (x) {
      const lista =
        x instanceof ErrorApi && Array.isArray(x.datos?.requisitosFaltantes)
          ? sinPorHecho((x.datos.requisitosFaltantes as unknown[]).map(String))
          : [];
      if (lista.length) {
        setFaltan(lista);
        setError(t.noHabilitado);
      } else setError(mensaje(x));
    }
  }

  const requisitoDe = (servicio: string) => (r: string) => {
    // C-EDAD-POR-PAIS: la edad dice la de su país para ese servicio, nunca un número fijo.
    const edad = r === 'edad_minima_21' ? d?.edades?.find((x) => x.servicio === servicio) : null;
    if (edad) return t.edadMinimaDe(edad.minima);
    return nombreRequisitoPais(d?.ciudad.pais, servicio, r, idioma) ?? enPalabras(t.requisitos, r);
  };
  const requisito = requisitoDe('moto');
  // C-CARRO-PANEL: la habilitación de cada servicio de pasajeros que el conductor tenga a la vista.
  const deServicio = (s: string) => d?.servicios.find((x) => x.servicioId === s);
  const moto = deServicio('moto');
  const carro = deServicio('carro');
  const carga = deServicio('carga');
  const cumplidos = new Set(d?.cumplidos ?? []);
  const nombreServicio = (s: string) => {
    if (s === 'carro') return idioma === 'en' ? 'Car' : 'Carro';
    if (s === 'carga') return idioma === 'en' ? 'Cargo' : 'Carga';
    return 'Moto';
  };
  /**
   * C-FICHA-HABILITACION-VERDAD (Richard, 25 nov 2026: «Habilitado · No le falta nada para Moto» sin
   * moto activa): la frase dice lo que falta de verdad, con el motivo del reparto en palabras.
   */
  const fraseServicio = (x: NonNullable<ReturnType<typeof deServicio>>, nadaFalta: string) => {
    if (x.puedeActivar || x.motivo === 'habilitado') return { texto: nadaFalta, listo: true };
    return {
      texto: motivoServicioEnPalabras(x.motivo, nombreServicio(x.servicioId), idioma),
      listo: false,
    };
  };
  /** «Habilitar» sirve solo si el equipo todavía no lo aprobó (el plazo de papeles no cuenta). */
  const sirveHabilitar = (x: ReturnType<typeof deServicio>) =>
    ((x?.habilitacionGuardada !== undefined ? x.habilitacionGuardada : x?.habilitacion) ??
      'ninguna') !== 'aprobada';
  const bloqueServicio = (
    x: NonNullable<ReturnType<typeof deServicio>>,
    titulo: string,
    nadaFalta: string,
  ) => {
    const frase = fraseServicio(x, nadaFalta);
    const enPlazo =
      x.habilitacion === 'aprobada' &&
      x.habilitacionGuardada !== undefined &&
      x.habilitacionGuardada !== 'aprobada';
    return (
      <div key={x.servicioId} data-testid={`servicio-${x.servicioId}`}>
        <h3>
          {titulo}:{' '}
          <EtiquetaEstado
            estado={enPlazo ? 'en_plazo' : (x.habilitacion ?? 'ninguna')}
            quien={x.habilitacion === 'pendiente' ? 'equipo' : 'conductor'}
          >
            {enPlazo ? t.enPlazo : enPalabras(t.estadosHabilitacion, x.habilitacion ?? 'ninguna')}
          </EtiquetaEstado>
        </h3>
        {x.tieneVehiculo === false ? (
          <p className="pista" data-testid={`sin-vehiculo-${x.servicioId}`}>
            {x.servicioId === 'carro' ? t.sinCarroServicio : t.sinMotoServicio}
          </p>
        ) : x.requisitosFaltantes.length ? (
          <>
            <p>{t.leFalta}:</p>
            <ul aria-label={`${t.leFalta} · ${titulo}`}>
              {x.requisitosFaltantes.map((r) => (
                <li key={r}>{requisitoDe(x.servicioId)(r)}</li>
              ))}
            </ul>
          </>
        ) : (
          <p
            className={frase.listo ? 'texto-exito' : 'pista'}
            data-testid={`frase-servicio-${x.servicioId}`}
          >
            {frase.texto}
          </p>
        )}
      </div>
    );
  };
  const faltaEdad = !cumplidos.has('edad_minima_21');
  const tiposVehiculo = idioma === 'en' ? T_TIPOS_VEHICULO.en : T_TIPOS_VEHICULO.es;
  const estadosVehiculo = idioma === 'en' ? T_ESTADOS_VEHICULO.en : T_ESTADOS_VEHICULO.es;
  return (
    <div className="tarjeta-form" data-testid="detalle-conductor">
      <div className="fila-botones">
        <h2>
          {t.conductor}: {d?.nombre ?? '…'} <EtiquetaPrueba si={d?.esPrueba} idioma={idioma} />
        </h2>
        {alCerrar ? (
          <button type="button" className="boton secundario" onClick={alCerrar}>
            {t.cerrarConductor}
          </button>
        ) : null}
      </div>
      {d ? (
        <>
          <ul className="lista">
            <li>
              <div className="lista-texto">
                <strong>{t.ciudad}</strong>
                <span>
                  {d.ciudad.nombre} ({d.ciudad.pais})
                </span>
              </div>
            </li>
            <li>
              <div className="lista-texto">
                <strong>{t.nacimiento}</strong>
                <FechaNacimientoFicha
                  key={d.fechaNacimiento ?? 'sin-fecha'}
                  id={id}
                  fecha={d.fechaNacimiento || null}
                  datos={d.datosDocumento ?? null}
                  idioma={idioma}
                  alGuardar={() => {
                    cargar();
                    alCambiar?.();
                  }}
                />
              </div>
              {/* C-CRUCES-DOCUMENTO: lo que no cuadra, en ámbar con su motivo. */}
              <CrucesDocumento cruces={d.cruces} idioma={idioma} sinFecha={false} />
            </li>
            <li>
              <div className="lista-texto">
                <strong>{t.identidad}</strong>
                <span>
                  <EtiquetaEstado
                    estado={d.identidad}
                    quien={d.identidad === 'pendiente' ? 'equipo' : 'conductor'}
                    testId="ficha-identidad"
                  >
                    {enPalabras(t.estadosIdentidad, d.identidad)}
                  </EtiquetaEstado>{' '}
                  {d.identidad === 'aprobado' ? null : (
                    <>
                      {t.identidadAyuda}{' '}
                      <Enlace a={`${base}/verifications`}>{t.irVerificaciones}</Enlace>
                    </>
                  )}
                </span>
              </div>
            </li>
            <li>
              <div className="lista-texto">
                <strong>{moto && !carro ? t.motoActiva : t.vehiculoActivo}</strong>
                <span>
                  {d.vehiculoActivo ? (
                    <>
                      {enPalabras(tiposVehiculo, d.vehiculoActivo.tipo)}{' '}
                      <EtiquetaEstado
                        estado={d.vehiculoActivo.estado}
                        quien={d.vehiculoActivo.estado === 'en_revision' ? 'equipo' : 'conductor'}
                      >
                        {enPalabras(estadosVehiculo, d.vehiculoActivo.estado)}
                      </EtiquetaEstado>
                    </>
                  ) : (
                    t.sinMoto
                  )}
                </span>
              </div>
              {d.vehiculoActivo?.tipo === 'carro' && d.vehiculoActivo.estado === 'aprobado' ? (
                <CategoriaCarro
                  key={`${d.vehiculoActivo.id}-${d.vehiculoActivo.categoria ?? ''}`}
                  vehiculo={d.vehiculoActivo}
                  idioma={idioma}
                  t={t}
                  alCambiar={cargar}
                />
              ) : null}
            </li>
            {d.documentos.map((doc) => (
              <li key={doc.id}>
                <div className="lista-texto">
                  <strong>
                    {nombrePapelPais(d.ciudad.pais, servicioDelPapel(doc.tipo), doc.tipo, idioma) ??
                      enPalabras(t.tiposPapel, doc.tipo)}
                  </strong>
                  <span>
                    <EtiquetaEstado
                      estado={doc.estado}
                      quien={doc.estado === 'pendiente' ? 'equipo' : 'conductor'}
                    >
                      {enPalabras(t.estadosPapel, doc.estado)}
                    </EtiquetaEstado>
                    {doc.venceEn ? ` · ${doc.venceEn}` : ''}
                  </span>
                </div>
              </li>
            ))}
          </ul>
          {/* C-CAMBIAR-CIUDAD-ADMIN: la misma pieza que la ficha del repartidor. */}
          {conCambiarCiudad ? (
            <CambiarCiudadConductor
              id={id}
              idioma={idioma}
              alCerrar={() => undefined}
              alCambiar={(texto) => {
                setOk(texto);
                cargar();
              }}
            />
          ) : null}
          {moto ? bloqueServicio(moto, t.habilitacion, t.nadaFalta) : null}
          {carro ? bloqueServicio(carro, t.habilitacionCarro, t.nadaFaltaCarro) : null}
          {carga ? bloqueServicio(carga, t.habilitacionCarga, t.nadaFaltaCarga) : null}
          {!faltaEdad ? (
            <ul className="kyc-comprobaciones">
              <li>
                <EtiquetaEstado estado="aprobado">{t.edadAprobada}</EtiquetaEstado>
              </li>
            </ul>
          ) : null}
          <div className="fila-botones">
            {d.esPrueba ? (
              <button
                type="button"
                className="boton exito"
                data-testid="aprobar-antecedentes-prueba"
                onClick={() =>
                  void (async () => {
                    for (const r of ['antecedentes_pasajeros', 'historial_manejo'])
                      await hacer(
                        'PUT',
                        `/datos/admin/cumplimientos/${id}/${r}`,
                        { estado: 'aprobado' },
                        t.hecho,
                      );
                  })()
                }
              >
                {t.aprobarAntecedentesPrueba}
              </button>
            ) : null}
            {/* C-FICHA-HABILITACION-VERDAD: cada botón solo cuando sirve. */}
            {faltaEdad && d.fechaNacimiento ? (
              <button
                type="button"
                className="boton exito"
                data-testid="aprobar-edad"
                onClick={() =>
                  void hacer(
                    'PUT',
                    `/datos/admin/cumplimientos/${id}/edad_minima_21`,
                    { estado: 'aprobado' },
                    t.hecho,
                  )
                }
              >
                {t.aprobarEdad}
              </button>
            ) : null}
            {(moto || !carro) && moto?.tieneVehiculo !== false && sirveHabilitar(moto) ? (
              <button
                type="button"
                className="boton exito"
                data-testid="habilitar-moto"
                onClick={() =>
                  void hacer(
                    'PUT',
                    `/datos/admin/habilitaciones/${id}/moto`,
                    { estado: 'aprobada' },
                    t.habilitado,
                  )
                }
              >
                {t.habilitar}
              </button>
            ) : null}
            {carro && carro.tieneVehiculo !== false && sirveHabilitar(carro) ? (
              <button
                type="button"
                className="boton exito"
                data-testid="habilitar-carro"
                onClick={() =>
                  void hacer(
                    'PUT',
                    `/datos/admin/habilitaciones/${id}/carro`,
                    { estado: 'aprobada' },
                    t.habilitadoCarro,
                  )
                }
              >
                {t.habilitarCarro}
              </button>
            ) : null}
            {carga && carga.tieneVehiculo !== false && sirveHabilitar(carga) ? (
              <button
                type="button"
                className="boton exito"
                data-testid="habilitar-carga"
                onClick={() =>
                  void hacer(
                    'PUT',
                    `/datos/admin/habilitaciones/${id}/carga`,
                    { estado: 'aprobada' },
                    t.habilitadoCarga,
                  )
                }
              >
                {t.habilitarCarga}
              </button>
            ) : null}
          </div>
        </>
      ) : null}
      {error ? (
        <div className="error-general" role="alert">
          <p>{error}</p>
          {faltan.length ? (
            <ul>
              {faltan.map((r) => (
                <li key={r}>{requisito(r)}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
      {ok ? (
        <p className="texto-exito" role="status">
          {ok}
        </p>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------- 5. motos por revisar

export type Moto = {
  id: string;
  conductor: string;
  conductor_id?: string;
  tipo: string;
  marca: string;
  modelo: string;
  anio: number | null;
  color: string;
  placa: string;
  placa_estado: string;
  plazas?: number | null;
  /** C-CAMIONETA, C-MOTOCARGA y C-MOTOCARRO: la carrocería del carro, o «motocarga» o «motocarro» en una moto. */
  carroceria?: string | null;
  estado: string;
  /** C-PAPELES-POR-PAIS: el país de la ciudad del conductor. */
  pais?: string | null;
  documentos: {
    id: string;
    tipo: string;
    estado: string;
    venceEn: string | null;
    /** C-PLACA-CRUZADA: lo que la IA leyó en la foto de la placa o en el registro. */
    cruce?: {
      estado: 'igual' | 'dudosa' | 'distinta' | 'unica';
      placa: string;
      contra: string;
    } | null;
  }[];
  /** C-SEGURO-EN-PLAZO: la póliza puede llegar dentro del plazo de papeles del conductor. */
  seguroEnPlazo?: { venceEn: string | null } | null;
};

export function FilaMoto({
  m,
  idioma,
  t,
  alCambiar,
  verConductor,
}: {
  m: Moto;
  idioma: Idioma;
  t: Textos;
  alCambiar: () => void;
  verConductor?: (id: string) => void;
}) {
  const [vences, setVences] = useState<Map<string, string>>(
    () => new Map(m.documentos.map((d) => [d.id, d.venceEn?.slice(0, 10) ?? ''])),
  );
  const [rechazando, setRechazando] = useState(false);
  const [suspendiendo, setSuspendiendo] = useState(false);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  // C-FICHA-VEHICULO-SIEMPRE: los botones según su estado (los mismos cambios que deja la base).
  const estado = m.estado || 'en_revision';
  const estadosVehiculo = idioma === 'en' ? T_ESTADOS_VEHICULO.en : T_ESTADOS_VEHICULO.es;
  // C-CARRO-CATEGORIAS: la categoría con que se aprueba el carro («auto» = la que le toque).
  const [categoria, setCategoria] = useState('auto');
  // C-CARRO-PANEL: la misma cola revisa motos y carros, cada uno con sus textos.
  const esCarro = m.tipo === 'carro';
  const nombresDoc = esCarro ? t.documentosCarro : t.documentosMoto;

  async function hacer(ruta: string, cuerpo: Record<string, unknown>, exito: string) {
    setError('');
    setOk('');
    try {
      await pedir('PUT', ruta, cuerpo);
      setOk(exito);
      alCambiar();
      return true;
    } catch (x) {
      setError(mensaje(x));
      return false;
    }
  }

  /** C-PLACA-CRUZADA: relee la placa de una foto ya subida (las que entraron antes del cambio). */
  async function leerPlacaDocumento(docId: string) {
    setError('');
    setOk('');
    try {
      await pedir('POST', `/datos/admin/vehiculos/${m.id}/documentos/${docId}/leer-placa`, {});
      setOk(idioma === 'es' ? 'Placa leída.' : 'Plate read.');
      alCambiar();
    } catch (x) {
      setError(mensaje(x));
    }
  }

  return (
    <li className="tarjeta-form" data-testid={`moto-${m.id}`}>
      <div className="lista-texto">
        <strong>
          {[m.marca, m.modelo, m.anio ? String(m.anio) : ''].filter(Boolean).join(' ')}
          {m.color ? ` · ${m.color}` : ''}
        </strong>
        <span>
          {/* C-MOTOCARGA y C-MOTOCARRO: se revisan y se aprueban como una moto; solo cambia su nombre
              (y el motocarro dice sus puestos). */}
          {esMotocarga(m) || esMotocarro(m)
            ? nombreTipoVehiculo(m, idioma === 'en' ? 'en' : 'es')
            : enPalabras(t.tiposVehiculo, m.tipo)}
          {(esCarro || esMotocarro(m)) && m.plazas ? ` · ${t.plazas(m.plazas)}` : ''} ·{' '}
          {m.conductor} · {t.placa}: {m.placa}
          {m.placa_estado ? ` (${m.placa_estado})` : ''}
        </span>
        <span data-testid={`estado-vehiculo-${m.id}`}>
          {t.estadoVehiculo}:{' '}
          <Insignia estado={estado}>{enPalabras(estadosVehiculo, estado)}</Insignia>
        </span>
      </div>
      {m.conductor_id && verConductor ? (
        <button
          type="button"
          className="boton secundario"
          onClick={() => m.conductor_id && verConductor(m.conductor_id)}
        >
          {t.verConductor}
        </button>
      ) : null}
      {m.documentos.length === 0 ? <p className="pista">{t.sinDocumentos}</p> : null}
      {m.seguroEnPlazo &&
      !m.documentos.some((d) => d.tipo === 'seguro' && d.estado !== 'rechazado') ? (
        <p className="pista" data-testid={`seguro-en-plazo-${m.id}`}>
          {t.seguroEnPlazo(m.seguroEnPlazo.venceEn?.slice(0, 10) ?? '')}
        </p>
      ) : null}
      <ul className="lista">
        {m.documentos.map((d) => (
          <li key={d.id}>
            <div className="lista-texto">
              <strong>
                {nombrePapelPais(m.pais, esCarro ? 'carro' : 'moto', d.tipo, idioma) ??
                  enPalabras(nombresDoc, d.tipo)}{' '}
                <Insignia estado={d.estado}>{enPalabras(t.estadosPapel, d.estado)}</Insignia>
              </strong>
              <a
                href={`/datos/admin/vehiculos/${m.id}/documentos/${d.id}/archivo`}
                target="_blank"
                rel="noopener noreferrer"
              >
                {t.verArchivo}
              </a>
              {d.tipo === 'foto_placa' || d.tipo === 'registro' ? (
                <button
                  type="button"
                  className="boton secundario chico"
                  onClick={() => void leerPlacaDocumento(d.id)}
                >
                  {idioma === 'es' ? 'Leer la placa' : 'Read the plate'}
                </button>
              ) : null}
              {/* C-PLACA-CRUZADA: la placa que leyó la IA, cruzada con el registro y con la escrita. */}
              {d.cruce ? (
                <span
                  className="suave"
                  data-testid={`placa-leida-${d.id}`}
                  data-cruce={d.cruce.estado}
                >
                  {idioma === 'es'
                    ? `Placa leída: ${d.cruce.placa}`
                    : `Plate read: ${d.cruce.placa}`}
                  {d.cruce.estado === 'igual'
                    ? idioma === 'es'
                      ? ' · coincide'
                      : ' · matches'
                    : d.cruce.estado === 'distinta'
                      ? idioma === 'es'
                        ? ` · no coincide con ${d.cruce.contra}`
                        : ` · does not match ${d.cruce.contra}`
                      : d.cruce.estado === 'dudosa'
                        ? idioma === 'es'
                          ? ` · lectura dudosa: compárala con ${d.cruce.contra}`
                          : ` · unclear reading: compare it with ${d.cruce.contra}`
                        : ''}
                </span>
              ) : null}
              {/* C-FICHA-VEHICULO-SIEMPRE: las fotos del vehículo se ven ahí mismo. */}
              {d.tipo.startsWith('foto_') ? (
                // C-LUPA-DOCUMENTOS: la miniatura abre el original en grande, con lupa.
                <FotoConLupa
                  className="foto-vehiculo"
                  src={`/datos/admin/vehiculos/${m.id}/documentos/${d.id}/archivo`}
                  alt={
                    nombrePapelPais(m.pais, esCarro ? 'carro' : 'moto', d.tipo, idioma) ??
                    enPalabras(nombresDoc, d.tipo)
                  }
                  idioma={idioma}
                  style={{ maxWidth: 220, maxHeight: 160, borderRadius: 8, objectFit: 'cover' }}
                />
              ) : null}
            </div>
            {d.estado !== 'aprobado' ? (
              <div className="fila-botones">
                {/* C-POR-REVISAR-UNA-COLA: «Vence el» solo en los papeles que vencen, nunca en una foto. */}
                {papelVence(d.tipo) ? (
                  <label>
                    {t.vence}
                    <input
                      type="date"
                      value={vences.get(d.id) ?? ''}
                      onChange={(e) => {
                        const valor = e.target.value;
                        setVences((antes) => new Map(antes).set(d.id, valor));
                      }}
                    />
                  </label>
                ) : null}
                <button
                  type="button"
                  className="boton exito"
                  onClick={() => {
                    const vence = vences.get(d.id) ?? '';
                    void hacer(
                      `/datos/admin/vehiculos/${m.id}/documentos/${d.id}`,
                      { estado: 'aprobado', venceEn: vence || null },
                      t.aprobado,
                    );
                  }}
                >
                  {t.aprobarDoc}
                </button>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
      {esCarro ? (
        <label className="campo">
          <span>{t.categoriaCarro}</span>
          <select
            value={categoria}
            onChange={(e) => setCategoria(e.target.value)}
            data-testid={`categoria-${m.id}`}
          >
            {(['auto', 'estandar', 'comfort', 'premium'] as const).map((c) => (
              <option key={c} value={c}>
                {enPalabras(t.categoriasCarro, c)}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      {estado === 'rechazado' || estado === 'vencido' ? (
        <p className="pista" data-testid={`espera-reenvio-${m.id}`}>
          {t.esperaReenvio}
        </p>
      ) : null}
      {estado === 'en_revision' || estado === 'suspendido' || estado === 'aprobado' ? (
        <div className="fila-botones">
          {estado !== 'aprobado' ? (
            <button
              type="button"
              className="boton exito"
              onClick={() =>
                void hacer(
                  `/datos/admin/vehiculos/${m.id}`,
                  {
                    estado: 'aprobado',
                    ...(esCarro && categoria !== 'auto' ? { categoria } : {}),
                  },
                  esCarro ? t.carroAprobado : t.motoAprobada,
                )
              }
            >
              {estado === 'suspendido'
                ? esCarro
                  ? t.reactivarCarro
                  : t.reactivarMoto
                : esCarro
                  ? t.aprobarCarro
                  : t.aprobarMoto}
            </button>
          ) : null}
          {estado !== 'suspendido' ? (
            <MenuTresPuntos
              etiqueta={esCarro ? t.opcionesCarro : t.opcionesMoto}
              opciones={[
                estado === 'aprobado'
                  ? {
                      texto: esCarro ? t.suspenderCarro : t.suspenderMoto,
                      peligro: true,
                      alTocar: () => setSuspendiendo(true),
                    }
                  : {
                      texto: esCarro ? t.rechazarCarro : t.rechazarMoto,
                      peligro: true,
                      alTocar: () => setRechazando(true),
                    },
              ]}
            />
          ) : null}
        </div>
      ) : null}
      {suspendiendo ? (
        <Rechazo
          formulario="moto-suspension-vehiculo"
          cuenta={m.id}
          idioma={idioma}
          t={t}
          etiqueta={t.motivoSuspension}
          boton={esCarro ? t.suspenderCarro : t.suspenderMoto}
          alCancelar={() => setSuspendiendo(false)}
          alConfirmar={async (motivo) => {
            const bien = await hacer(
              `/datos/admin/vehiculos/${m.id}`,
              { estado: 'suspendido', motivo },
              t.suspendido,
            );
            if (bien) setSuspendiendo(false);
            return bien;
          }}
        />
      ) : null}
      {rechazando ? (
        <Rechazo
          formulario="moto-rechazo-vehiculo"
          cuenta={m.id}
          idioma={idioma}
          t={t}
          alCancelar={() => setRechazando(false)}
          alConfirmar={async (motivo) => {
            const bien = await hacer(
              `/datos/admin/vehiculos/${m.id}`,
              { estado: 'rechazado', motivo },
              t.rechazado,
            );
            if (bien) setRechazando(false);
            return bien;
          }}
        />
      ) : null}
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
      {ok ? (
        <p className="texto-exito" role="status">
          {ok}
        </p>
      ) : null}
    </li>
  );
}

// ---------------------------------------------------------------- la sección

/**
 * C-VERIFICACION-UNICA (23 nov 2026): aquí quedan abrir ciudades, la compuerta del país y la tasa. La
 * revisión de papeles, motos y carros y lo que le falta a cada conductor se mudó a Verificaciones (un
 * solo lugar para decidir todo de un conductor): aquí solo queda el enlace, sin botones repetidos.
 */
export function SuperMoto({ base, idioma }: { base: string; idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  return (
    <section className="super" data-testid="super-moto">
      <h1>{t.titulo}</h1>
      <p className="pista">{t.intro}</p>
      <AbrirCiudad idioma={idioma} t={t} />
      <MotoZonaExistente idioma={idioma} />
      <CompuertaPais t={t} idioma={idioma} />
      <TasaReferencia idioma={idioma} t={t} />
      {/* C-EDAD-POR-PAIS: la edad mínima de cada servicio en cada país. */}
      <EdadesPais idioma={idioma} />
      {/* C-AMBULANCIA: el interruptor por zona y el registro de solicitudes. */}
      <AmbulanciaZonas idioma={idioma} />
      {/* C-CAMIONES-CLASIFICADOS: Camiones por ciudad, sus interruptores y los acuerdos. */}
      <CamionesZonas idioma={idioma} />
      <div className="tarjeta-form" data-testid="revision-se-mudo">
        <h2>{t.motos}</h2>
        <p className="pista">
          {t.seMudo} <Enlace a={`${base}/verifications`}>{t.irVerificaciones}</Enlace>
        </p>
      </div>
    </section>
  );
}
