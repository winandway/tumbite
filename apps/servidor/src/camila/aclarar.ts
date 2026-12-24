import { normalizar } from './conocimiento';

export function registroDuplicado(texto: string) {
  return /\b(ya (?:esta |estoy |se encuentra |fue )?(?:registrad[oa]|en uso)|registrad[oa] en otra cuenta|already (?:registered|in use)|linked to another account)\b/.test(
    normalizar(texto),
  );
}

export function aclarar(texto: string, idioma: 'es' | 'en', asunto = '') {
  if (texto.length > 160 || /[\d@$]|https?:/i.test(texto)) return null;
  const t = normalizar(texto)
    .replace(/^(hola|buenos dias|buen dia|buenas tardes|buenas noches|buenas|hello|hi) /, '')
    .replace(/ (por favor|please)$/, '');
  const base = t.replace(
    /^(tengo un|tengo|hay un|hay|me aparece un|me sale un|i have a|i have an|there is a) /,
    '',
  );
  const en = idioma === 'en';
  if (/^(soy (?:un |una )?(?:conductora?|repartidora?)|i am a driver|i m a driver)$/.test(t))
    return en
      ? 'What do you need help with in Divoox Driver?'
      : '¿Con qué necesitas ayuda en Divoox Driver?';
  if (/^(ya me puedo conectar|can i go online now)$/.test(t))
    return en
      ? 'Can you go online now, or do you see a message on the screen when you try?'
      : '¿Ya lograste conectarte o aparece algún aviso en la pantalla al intentarlo?';
  if (/^(me conecto (y|pero) no sale nada|i go online and nothing shows up)$/.test(t))
    return en
      ? 'Is the screen blank, or do you see the map but no ride offers?'
      : '¿La pantalla queda en blanco o ves el mapa pero no te llegan ofertas?';
  const general =
    /^(problema|problemas|inconveniente|inconvenientes|error|falla|fallas|problem|issue|error message|necesito ayuda|i need help|no funciona|no me funciona|ayuda)$/.test(
      base.replace(
        / (con la app|en la app|de la app|de plataforma|con la plataforma|en la plataforma|de la plataforma|con la aplicacion|en la aplicacion|con divoox|with the platform|with the app|in the app|with divoox)$/,
        '',
      ),
    );
  const viaje =
    /^(problema|problemas|inconveniente|falla|problem|issue) (con un viaje|con una carrera|en el viaje|con mi viaje|with my ride|with a ride)$/.test(
      base,
    );
  if (viaje || (general && /^(ayuda con un viaje|help with a ride)$/.test(normalizar(asunto))))
    return en
      ? 'What happened with your ride? Tell me if it was before pickup, during the ride or after it ended.'
      : '¿Qué pasó con tu viaje? Cuéntame si fue al pedirlo, durante el recorrido o al terminar.';
  if (
    /^(no puedo entrar|no me deja entrar|no puedo ingresar|no puedo iniciar sesion|no puedo entrar a la app|no me deja entrar a la app|i can t log in|i cannot sign in)$/.test(
      t,
    )
  )
    return en
      ? 'What message appears when you try to sign in? Please leave out passwords and codes.'
      : '¿Qué aviso aparece cuando intentas entrar? Omite las contraseñas y los códigos.';
  if (
    general ||
    /^(ayuda|necesito ayuda|me ayudas|me pueden ayudar|me puedes ayudar|me podrian ayudar|tengo una duda|tengo una pregunta|me ayudan|puedo pedir ayuda por aqui|no funciona|no me funciona|help|i need help|can you help me|it doesn t work)$/.test(
      t,
    )
  )
    return en
      ? 'What were you trying to do when the problem started? Tell me what happened or what message you saw. Leave out passwords and codes.'
      : '¿Qué intentabas hacer cuando surgió el problema? Cuéntame qué pasó o qué aviso viste, sin incluir contraseñas ni códigos.';
  return null;
}

// Consultas de navegación pública. Una pregunta de estado nunca entra por estas frases.
export function ubicar(texto: string, idioma: 'es' | 'en') {
  const t = normalizar(texto).replace(/^(hola|hi|hello) /, '');
  if (
    /^(la app|la aplicacion|divoox) es (solo para|para) fletes( pregunto es lo que entendi)?$|^is divoox only for freight$/.test(
      t,
    )
  )
    return idioma === 'en'
      ? 'Divoox also offers rides and deliveries. For freight, check Car or Moto for Cargo and moving. Available services depend on your city.'
      : 'Divoox también ofrece viajes y entregas. Para un flete, busca «Carga y mudanzas» en Carro o Moto. Los servicios disponibles dependen de tu ciudad.';
  if (
    /^(donde subo|donde cargo|donde puedo subir|donde se suben) (los|mis) (papeles|documentos)( de conductor)?$|^(ya entre pero )?no (consigo|encuentro) la (opcion|pasion) de (registro|rejitro) de (papeles|documentos)$|^where do i upload my driver documents$/.test(
      t,
    )
  )
    return idioma === 'en'
      ? 'For driver registration, open Account in Divoox Driver, then My details and vehicle. Choose the service you are registering for. If you cannot find it, tell me which options appear.'
      : 'Para registrarte como conductor, abre Divoox Driver y entra en Cuenta → Mis datos y vehículo. Elige el servicio que quieres registrar. Si no lo ves, dime qué opciones aparecen.';
  return null;
}
