import { useEffect, useId, useState } from 'react';
import {
  ErrorApi,
  CAPITAL_CANDIDATO,
  COMERCIOS_CANDIDATO,
  EQUIPO_CANDIDATO,
  HORAS_POSTULACION_GERENTE,
  INICIO_CANDIDATO,
  OCUPACION_CANDIDATO,
  ORIGEN_CAPITAL,
  RESIDENCIA_CANDIDATO,
  type Idioma,
  encabezadoCandidato,
  textoPerfil,
  textosPerfilCandidato,
  almacenNavegador,
  correoEjemplo,
  enIdioma,
  errorCasilla,
  sugerirCorreo,
  useBorrador,
} from '@tumbite/compartido';
import { api } from '../panel/api';
import { Turnstile, reiniciarTurnstile } from '../panel/Turnstile';
import { Enlace } from '../Enlace';
import { Icono, type NombreIcono } from './Icono';
import { PAISES } from './cobertura';

/**
 * C-POSTULACION-GERENTE (30 nov 2026, orden de Richard por Gerencia): la página pública del cargo
 * «Gerente de Zona» (/zone-managers y /es/zone-managers; /gerentes lleva aquí) y su formulario de
 * postulación. Fuente única del cargo: MODELO-GERENTE-DE-ZONA (un Gerente por zona, empresario
 * neutral; el equipo se arma por la ciudad, sin código). Cómo gana se dice SIN números: se conversa con la Gerencia.
 */
type Punto = [NombreIcono, string, string];

const T = {
  es: {
    etiqueta: 'Únete al equipo de Divoox',
    titulo: 'Gerente de Zona de Divoox',
    texto:
      'Buscamos empresarios y comerciantes que quieran liderar Divoox en su zona: recibir y organizar a los conductores, atender a clientes y negocios, y abrir la ciudad con el respaldo de la Gerencia de Divoox.',
    postularme: 'Postularme',
    haceTitulo: 'Qué hace un Gerente de Zona',
    haceTexto:
      'Es la persona de Divoox en su zona, como los coordinadores de zona de las grandes plataformas de movilidad y reparto.',
    hace: [
      [
        'saludo',
        'Recibe y organiza a los conductores',
        'Los recibe en su local, los acompaña en el registro y los mantiene activos y bien atendidos.',
      ],
      [
        'chef',
        'Atiende a clientes y negocios',
        'Es la cara de Divoox en su zona y suma restaurantes, tiendas y comercios a la app.',
      ],
      [
        'soporte',
        'Resuelve en sitio',
        'Un pedido con un problema, un reclamo en un negocio o una duda de un conductor: lo atiende en persona.',
      ],
      [
        'billetera',
        'Vende saldo',
        'Los conductores de su zona recargan su saldo con él, de forma rápida y segura.',
      ],
      [
        'pin',
        'Abre la ciudad',
        'Reuniones, alianzas y publicidad local para que Divoox crezca en su zona.',
      ],
    ] as Punto[],
    perfilTitulo: 'El perfil que buscamos',
    perfil: [
      'Empresario o comerciante, con local u oficina.',
      'Liderazgo: sabe reunir gente, dar reuniones y cumplir metas.',
      'Tiempo para dedicarle a su zona.',
      'Conoce su ciudad y a su gente.',
      'No necesita vehículo: no trabaja como conductor.',
    ],
    comoTitulo: 'Cómo trabaja',
    como: [
      [
        'nivel',
        'Su equipo es su ciudad',
        'Cada persona que se registra en su ciudad entra a su equipo: conductores, dueños de motos y líneas de taxi o mototaxi que quieran trabajar con Divoox.',
      ],
      [
        'resumen',
        '«Mi equipo» en Divoox Driver',
        'Ve en vivo quién se registró, quién está aprobado, quién está conectado y qué le falta a cada uno.',
      ],
      [
        'proteccion',
        'Apoyo de la Gerencia de Divoox',
        'Capacitación, soporte directo y acompañamiento en cada paso.',
      ],
      ['presentacion', 'Publicidad con su nombre', 'Piezas para su zona con su nombre y su foto.'],
    ] as Punto[],
    inviertoTitulo: 'Un empresario que invierte en su zona',
    invierte:
      'El Gerente de Zona es un empresario: invierte su tiempo y sus propios recursos en su operación, su movilidad, su local u oficina, las reuniones con su gente y la publicidad local con la que mueve a su equipo.',
    crece:
      'Cuanto más mueve a su equipo, más personas trabajan con él, más se mueve su zona y más crece lo que gana.',
    ganaTitulo: 'Cómo gana',
    gana: 'El Gerente de Zona gana un porcentaje de lo que se mueve en su zona y por la venta de saldo. Los porcentajes y las condiciones se conversan directamente con la Gerencia de Divoox.',
    futuroTitulo: 'Crece con Divoox',
    futuro:
      'Divoox está en su etapa de expansión y está formando su equipo fundador en cada zona. Quien crece con Divoox desde ahora tiene el camino abierto a cargos mayores, como Director de Zona y más, a medida que la empresa crece.',
    formTitulo: 'Postúlate como Gerente de Zona',
    formTexto:
      'Cuéntanos de ti y de tu zona. La Gerencia de Divoox revisa cada postulación y te contacta si tu perfil encaja.',
  },
  en: {
    etiqueta: 'Join the Divoox team',
    titulo: 'Divoox Zone Manager',
    texto:
      'We are looking for entrepreneurs and business owners who want to lead Divoox in their area: welcome and organize drivers, serve customers and businesses, and open the city with the backing of Divoox Management.',
    postularme: 'Apply now',
    haceTitulo: 'What a Zone Manager does',
    haceTexto:
      'They are the Divoox person in their area, like the area coordinators at the major mobility and delivery platforms.',
    hace: [
      [
        'saludo',
        'Welcomes and organizes drivers',
        'Welcomes them at their place of business, guides them through sign-up, and keeps them active and well looked after.',
      ],
      [
        'chef',
        'Serves customers and businesses',
        'They are the face of Divoox in their area and bring restaurants, stores and shops onto the app.',
      ],
      [
        'soporte',
        'Solves issues on site',
        'An order with a problem, a complaint at a business or a question from a driver: they handle it in person.',
      ],
      [
        'billetera',
        'Sells balance',
        'Drivers in their area top up their balance with them, quickly and securely.',
      ],
      [
        'pin',
        'Opens the city',
        'Meetings, partnerships and local advertising so Divoox grows in their area.',
      ],
    ] as Punto[],
    perfilTitulo: 'The profile we are looking for',
    perfil: [
      'An entrepreneur or business owner with a shop or office.',
      'Leadership: knows how to bring people together, run meetings and hit goals.',
      'Time to dedicate to their area.',
      'Knows their city and its people.',
      'No vehicle needed: they do not work as a driver.',
    ],
    comoTitulo: 'How the role works',
    como: [
      [
        'nivel',
        'Their team is their city',
        'Everyone who signs up in their city joins their team: drivers, motorbike owners, and taxi or moto-taxi lines that want to work with Divoox.',
      ],
      [
        'resumen',
        '“My team” in Divoox Driver',
        'See live who signed up, who is approved, who is online and what each person still needs.',
      ],
      [
        'proteccion',
        'Backing from Divoox Management',
        'Training, direct support and guidance every step of the way.',
      ],
      [
        'presentacion',
        'Advertising with their name',
        'Materials for their area with their name and photo.',
      ],
    ] as Punto[],
    inviertoTitulo: 'An entrepreneur who invests in their area',
    invierte:
      'A Zone Manager is an entrepreneur: they invest their own time and resources in their operation, from getting around and their shop or office to meetings with their people and the local advertising that keeps their team moving.',
    crece:
      'The more they move their team, the more people work with them, the more their area moves, and the more their earnings grow.',
    ganaTitulo: 'How they earn',
    gana: 'A Zone Manager earns a percentage of what moves through their area and of the balance they sell. Percentages and terms are discussed directly with Divoox Management.',
    futuroTitulo: 'Grow with Divoox',
    futuro:
      'Divoox is in its expansion stage and is building its founding team in every area. Those who grow with Divoox from now on have a clear path to senior roles, such as Zone Director and beyond, as the company grows.',
    formTitulo: 'Apply to be a Zone Manager',
    formTexto:
      'Tell us about yourself and your area. Divoox Management reviews every application and will contact you if your profile is a fit.',
  },
};

export function GerentesZona({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const lista = (puntos: Punto[]) => (
    <ul className="ld-funciones">
      {puntos.map(([icono, titulo, texto]) => (
        <li key={titulo}>
          <span className="ld-icono">
            <Icono nombre={icono} />
          </span>
          <div>
            <strong>{titulo}</strong>
            <p>{texto}</p>
          </div>
        </li>
      ))}
    </ul>
  );
  return (
    <main className="ld inv gerentes">
      <section className="inv-hero">
        <span className="ld-etiqueta">{t.etiqueta}</span>
        <h1>{t.titulo}</h1>
        <p className="ld-entrada">{t.texto}</p>
        <a className="boton" href="#postulacion">
          {t.postularme}
        </a>
      </section>
      <section className="ld-seccion">
        <h2>{t.haceTitulo}</h2>
        <p>{t.haceTexto}</p>
        {lista(t.hace)}
      </section>
      <section className="ld-seccion">
        <h2>{t.perfilTitulo}</h2>
        <ul className="gerentes-perfil">
          {t.perfil.map((p) => (
            <li key={p}>
              <Icono nombre="listo" tamano={18} /> {p}
            </li>
          ))}
        </ul>
      </section>
      <section className="ld-seccion">
        <h2>{t.comoTitulo}</h2>
        {lista(t.como)}
      </section>
      <section className="ld-seccion">
        <h2>{t.inviertoTitulo}</h2>
        <p>{t.invierte}</p>
        <p>{t.crece}</p>
      </section>
      <section className="ld-seccion">
        <h2>{t.ganaTitulo}</h2>
        <p>{t.gana}</p>
        <h2>{t.futuroTitulo}</h2>
        <p>{t.futuro}</p>
      </section>
      <section className="ld-seccion" id="postulacion">
        <h2>{t.formTitulo}</h2>
        <p>{t.formTexto}</p>
        <FormGerente idioma={idioma} />
      </section>
    </main>
  );
}

const F = {
  es: {
    nombre: 'Nombre y apellido',
    documento: 'Cédula o RIF',
    documentoEjemplo: 'V-12345678 o J-12345678-9',
    celular: 'Celular con código de país',
    celularEjemplo: '+58 000 0000000',
    correo: 'Correo',
    pais: 'País',
    zona: 'Ciudad o zona',
    zonaEjemplo: 'Ciudad o zona donde quieres trabajar',
    tieneLocal: '¿Tienes local, oficina o un punto donde atender a tu equipo?',
    localDireccion: 'Dirección del local u oficina',
    dedicacion: 'Cuéntanos en una línea qué haces',
    capitalTitulo: 'Tu capital de lanzamiento',
    experiencia: 'Tu experiencia dirigiendo gente o un negocio',
    horas: 'Horas al día que puedes dedicarle',
    horasOpciones: {
      '1-2': '1 a 2 horas',
      '3-4': '3 a 4 horas',
      '5-6': '5 a 6 horas',
      completo: 'Tiempo completo',
    } as Record<string, string>,
    comoConsigue: '¿Cómo conseguirías conductores, negocios y clientes?',
    conoceLineas: '¿Conoces líneas de taxi o mototaxi en tu zona?',
    conoceLineasAyuda: 'Solo para invitarlas a unirse a tu equipo.',
    lineasDetalle: '¿Cuáles? (opcional)',
    redes: 'Redes o página de tu negocio (opcional)',
    redesEjemplo: 'Enlace o usuario',
    porque: '¿Por qué quieres el cargo?',
    acepta: (terminos: React.ReactNode, privacidad: React.ReactNode) => (
      <>
        Acepto los {terminos} y la {privacidad}, y que la Gerencia de Divoox me contacte por
        teléfono, WhatsApp o correo sobre mi postulación.
      </>
    ),
    terminos: 'Términos',
    privacidad: 'Política de privacidad',
    si: 'Sí',
    no: 'No',
    elegir: 'Elige una opción',
    otroPais: 'Otro país',
    enviar: 'Enviar mi postulación',
    enviando: 'Enviando…',
    revisa: 'Revisa las casillas marcadas en rojo.',
    listo:
      'Recibimos tu postulación. Te enviamos un correo de confirmación y la Gerencia de Divoox te contactará si tu perfil encaja con tu zona.',
    recuperado: 'Recuperamos lo que estabas escribiendo.',
    empezar: 'Empezar de nuevo',
    quisiste: (c: string) => `¿Quisiste decir ${c}?`,
  },
  en: {
    nombre: 'First and last name',
    documento: 'National ID or tax ID',
    documentoEjemplo: 'V-12345678 or J-12345678-9',
    celular: 'Mobile number with country code',
    celularEjemplo: '+1 000 000 0000',
    correo: 'Email',
    pais: 'Country',
    zona: 'City or area',
    zonaEjemplo: 'City or area where you want to work',
    tieneLocal: 'Do you have a shop, an office or a place to serve your team?',
    localDireccion: 'Address of your shop or office',
    dedicacion: 'Tell us in one line what you do',
    capitalTitulo: 'Your launch capital',
    experiencia: 'Your experience leading people or a business',
    horas: 'Hours a day you can dedicate',
    horasOpciones: {
      '1-2': '1 to 2 hours',
      '3-4': '3 to 4 hours',
      '5-6': '5 to 6 hours',
      completo: 'Full time',
    } as Record<string, string>,
    comoConsigue: 'How would you bring in drivers, businesses and customers?',
    conoceLineas: 'Do you know any taxi or moto-taxi lines in your area?',
    conoceLineasAyuda: 'Only to invite them to join your team.',
    lineasDetalle: 'Which ones? (optional)',
    redes: 'Social media or website for your business (optional)',
    redesEjemplo: 'Link or username',
    porque: 'Why do you want the role?',
    acepta: (terminos: React.ReactNode, privacidad: React.ReactNode) => (
      <>
        I accept the {terminos} and the {privacidad}, and agree that Divoox Management may contact
        me by phone, WhatsApp or email about my application.
      </>
    ),
    terminos: 'Terms',
    privacidad: 'Privacy Policy',
    si: 'Yes',
    no: 'No',
    elegir: 'Choose an option',
    otroPais: 'Other country',
    enviar: 'Send my application',
    enviando: 'Sending…',
    revisa: 'Check the fields marked in red.',
    listo:
      'We received your application. We sent you a confirmation email, and Divoox Management will contact you if your profile is a fit for your area.',
    recuperado: 'We restored what you were typing.',
    empezar: 'Start over',
    quisiste: (c: string) => `Did you mean ${c}?`,
  },
};

const INICIAL = {
  nombre: '',
  documento: '',
  celular: '',
  correo: '',
  pais: '',
  zona: '',
  tieneLocal: '',
  localDireccion: '',
  dedicacion: '',
  experiencia: '',
  horas: '',
  comoConsigue: '',
  conoceLineas: '',
  lineasDetalle: '',
  redes: '',
  porque: '',
  // C-CANDIDATO-CAPITAL (16 dic 2026): el perfil de emprendedor y el capital de lanzamiento.
  residencia: '',
  ocupacion: '',
  equipo: '',
  negocio: '',
  negocioCual: '',
  comercios: '',
  vehiculo: '',
  capital: '',
  origenCapital: '',
  inicio: '',
  aceptaCapital: '',
  acepta: '',
};
type Campo = keyof typeof INICIAL;

/** Lo que se puede revisar en la pantalla antes de enviar (el servidor revisa todo otra vez). */
function errorLocal(campo: Campo, v: typeof INICIAL, idioma: Idioma): string | null {
  const en = idioma === 'en';
  const falta = en ? 'This field is required.' : 'Esta casilla es obligatoria.';
  switch (campo) {
    case 'nombre':
      return errorCasilla('nombreCompleto', v.nombre, { idioma });
    case 'correo':
      return errorCasilla('correo', v.correo, { idioma });
    case 'celular':
      if (!v.celular.trim())
        return en ? 'Enter your mobile number.' : 'Escribe tu número de celular.';
      return v.celular.trim().startsWith('+')
        ? null
        : en
          ? 'Start with your country code, for example +58 or +1.'
          : 'Empieza con el código de tu país, por ejemplo +58 o +1.';
    case 'localDireccion':
      return v.tieneLocal === 'si' && v.localDireccion.trim().length < 6
        ? en
          ? 'Enter the address of your shop or office.'
          : 'Escribe la dirección de tu local u oficina.'
        : null;
    case 'acepta':
      return v.acepta === 'si'
        ? null
        : en
          ? 'Accept the terms and being contacted to send your application.'
          : 'Acepta los términos y que te contactemos para enviar tu postulación.';
    case 'negocioCual':
      return v.negocio === 'si' && !v.negocioCual.trim()
        ? en
          ? 'Tell us which business.'
          : 'Cuéntanos cuál negocio.'
        : null;
    case 'aceptaCapital':
      return v.aceptaCapital === 'si' ? null : textosPerfilCandidato(idioma).aceptaCapitalFalta;
    case 'lineasDetalle':
    case 'redes':
      return null;
    default:
      return new Map(Object.entries(v)).get(campo)?.trim() ? null : falta;
  }
}

/**
 * «Postúlate como Gerente de Zona»: guarda lo escrito (borrador), revisa cada casilla en su idioma,
 * pasa por Turnstile y solo borra lo escrito cuando el servidor confirma (reglas-formularios).
 */
export function FormGerente({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(F, idioma);
  const pt = textosPerfilCandidato(idioma);
  const b = useBorrador({
    formulario: 'postulacion-gerente',
    cuenta: 'publico',
    inicial: INICIAL,
    almacen: almacenNavegador,
  });
  const v = b.valores;
  const id = useId();
  // C-CANDIDATO-GERENTE (15 dic 2026): quien llega desde la invitación del registro trae su ciudad en
  // el enlace (?zona=Novi): se pone sola, sin pisar lo que ya escribió.
  const cambiarValor = b.cambiar;
  const zonaEscrita = v.zona;
  useEffect(() => {
    const zona = new URLSearchParams(window.location.search).get('zona')?.trim().slice(0, 120);
    if (zona && !zonaEscrita) cambiarValor('zona', zona);
    // Solo al abrir la página.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [turnstileSitio, setTurnstileSitio] = useState('');
  const [estado, setEstado] = useState<'libre' | 'enviando' | 'listo'>('libre');
  const [errores, setErrores] = useState<Partial<Record<Campo, string>>>({});
  const [general, setGeneral] = useState('');
  useEffect(() => {
    let vivo = true;
    api
      .pedir<{ turnstileSitio?: string }>('GET', '/datos/publico')
      .then((p) => {
        if (vivo) setTurnstileSitio(p.turnstileSitio ?? '');
      })
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, []);

  const campos = Object.keys(INICIAL) as Campo[];
  const errorDe = (campo: Campo) => new Map(Object.entries(errores)).get(campo);
  const valorDe = (campo: Campo) => new Map(Object.entries(v)).get(campo) ?? '';
  const cambiar = (campo: Campo, valor: string) => {
    b.cambiar(campo, valor);
    // Al corregir, el aviso de esa casilla se va (y vuelve al enviar si sigue mal).
    if (errorDe(campo)) setErrores((e) => ({ ...e, [campo]: undefined }));
  };

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setGeneral('');
    const locales = Object.fromEntries(
      campos.map((c) => [c, errorLocal(c, v, idioma)]).filter(([, m]) => m),
    ) as Partial<Record<Campo, string>>;
    setErrores(locales);
    if (Object.keys(locales).length) {
      setGeneral(t.revisa);
      const primero = campos.find((c) => new Map(Object.entries(locales)).get(c));
      if (primero) document.getElementById(`${id}-${primero}`)?.focus();
      return;
    }
    setEstado('enviando');
    try {
      await api.pedir('POST', '/datos/publico/gerentes/postulaciones', {
        ...v,
        acepta: v.acepta === 'si',
        aceptaCapital: v.aceptaCapital === 'si',
        // La misma pregunta: el local u oficina es su punto de atención.
        punto: v.tieneLocal,
        negocioCual: v.negocio === 'si' ? v.negocioCual : '',
        idioma,
      });
      // Solo con la confirmación del servidor se borra lo escrito.
      await b.limpiar();
      setEstado('listo');
    } catch (x) {
      if (x instanceof ErrorApi && x.estado === 403) reiniciarTurnstile();
      if (x instanceof ErrorApi && x.campo && campos.includes(x.campo as Campo)) {
        setErrores({ [x.campo]: x.message });
        setGeneral(t.revisa);
        document.getElementById(`${id}-${x.campo}`)?.focus();
      } else setGeneral(x instanceof ErrorApi ? x.message : String(x));
      setEstado('libre');
    }
  }

  if (estado === 'listo')
    return (
      <div className="ld-form ld-form-listo form-gerente-listo" role="status">
        <Icono nombre="listo" tamano={40} />
        <p>{t.listo}</p>
      </div>
    );

  const aviso = (campo: Campo) =>
    errorDe(campo) ? (
      <p className="error-campo" id={`${id}-${campo}-error`}>
        {errorDe(campo)}
      </p>
    ) : null;
  const props = (campo: Campo) => ({
    id: `${id}-${campo}`,
    name: campo,
    value: valorDe(campo),
    'aria-invalid': Boolean(errorDe(campo)),
    'aria-describedby': errorDe(campo) ? `${id}-${campo}-error` : undefined,
  });
  const texto = (
    campo: Campo,
    etiqueta: string,
    extra: Partial<React.InputHTMLAttributes<HTMLInputElement>> = {},
  ) => (
    <div className="campo">
      <label htmlFor={`${id}-${campo}`}>{etiqueta}</label>
      <input
        {...props(campo)}
        onChange={(e) => cambiar(campo, e.target.value)}
        placeholder={etiqueta}
        {...extra}
      />
      {aviso(campo)}
    </div>
  );
  const largo = (campo: Campo, etiqueta: string) => (
    <div className="campo">
      <label htmlFor={`${id}-${campo}`}>{etiqueta}</label>
      <textarea {...props(campo)} rows={3} onChange={(e) => cambiar(campo, e.target.value)} />
      {aviso(campo)}
    </div>
  );
  const siNo = (campo: Campo, etiqueta: string, ayuda?: string) => (
    <fieldset className="campo gerentes-sino" id={`${id}-${campo}`} tabIndex={-1}>
      <legend>{etiqueta}</legend>
      {ayuda && <small>{ayuda}</small>}
      <div>
        {(['si', 'no'] as const).map((op) => (
          <label key={op} className="gerentes-opcion">
            <input
              type="radio"
              name={`${id}-${campo}`}
              value={op}
              checked={valorDe(campo) === op}
              onChange={() => cambiar(campo, op)}
            />
            {op === 'si' ? t.si : t.no}
          </label>
        ))}
      </div>
      {aviso(campo)}
    </fieldset>
  );
  const sugerencia = sugerirCorreo(v.correo);
  /** Una pregunta de opciones del perfil (C-CANDIDATO-CAPITAL), con sus textos de compartido. */
  const opcion = (
    campo:
      'residencia' | 'ocupacion' | 'equipo' | 'comercios' | 'capital' | 'origenCapital' | 'inicio',
    valores: readonly string[],
    etiqueta: string,
    ayuda?: string,
  ) => (
    <div className="campo">
      <label htmlFor={`${id}-${campo}`}>{etiqueta}</label>
      {ayuda && <small>{ayuda}</small>}
      <select {...props(campo)} onChange={(e) => cambiar(campo, e.target.value)}>
        <option value="">{t.elegir}</option>
        {valores.map((x) => (
          <option key={x} value={x}>
            {textoPerfil(campo, x, idioma)}
          </option>
        ))}
      </select>
      {aviso(campo)}
    </div>
  );
  const [encabezado1, encabezado2] = encabezadoCandidato(v.zona, idioma);

  return (
    <form className="ld-form form-gerente" onSubmit={enviar} noValidate aria-label={t.enviar}>
      {b.recuperado && (
        <p className="aviso-borrador">
          {t.recuperado}{' '}
          <button type="button" className="enlace" onClick={() => void b.empezarDeNuevo()}>
            {t.empezar}
          </button>
        </p>
      )}
      <div className="gerentes-encabezado" data-testid="gerentes-encabezado">
        <p>{encabezado1}</p>
        <p>{encabezado2}</p>
      </div>
      {texto('nombre', t.nombre, { autoComplete: 'name' })}
      <div className="ld-dos">
        {texto('documento', t.documento, {
          placeholder: t.documentoEjemplo,
          autoCapitalize: 'characters',
        })}
        {texto('celular', t.celular, {
          type: 'tel',
          inputMode: 'tel',
          autoComplete: 'tel',
          placeholder: t.celularEjemplo,
        })}
      </div>
      {texto('correo', t.correo, {
        type: 'email',
        inputMode: 'email',
        autoComplete: 'email',
        autoCapitalize: 'none',
        placeholder: correoEjemplo(idioma),
      })}
      {sugerencia && (
        <p className="aviso-borrador">
          <button type="button" className="enlace" onClick={() => cambiar('correo', sugerencia)}>
            {t.quisiste(sugerencia)}
          </button>
        </p>
      )}
      <div className="ld-dos">
        <div className="campo">
          <label htmlFor={`${id}-pais`}>{t.pais}</label>
          <select {...props('pais')} onChange={(e) => cambiar('pais', e.target.value)}>
            <option value="">{t.elegir}</option>
            {PAISES.map((p) => (
              <option key={p.slug} value={enIdioma(p.nombre, idioma)}>
                {enIdioma(p.nombre, idioma)}
              </option>
            ))}
            <option value={t.otroPais}>{t.otroPais}</option>
          </select>
          {aviso('pais')}
        </div>
        {texto('zona', t.zona, { autoComplete: 'address-level2', placeholder: t.zonaEjemplo })}
      </div>
      {opcion('residencia', RESIDENCIA_CANDIDATO, pt.residencia)}
      <div className="ld-dos">
        {opcion('ocupacion', OCUPACION_CANDIDATO, pt.ocupacion)}
        {texto('dedicacion', t.dedicacion)}
      </div>
      {opcion('equipo', EQUIPO_CANDIDATO, pt.equipo)}
      {siNo('negocio', pt.negocio)}
      {v.negocio === 'si' && texto('negocioCual', pt.negocioCual)}
      {largo('experiencia', t.experiencia)}
      {opcion('comercios', COMERCIOS_CANDIDATO, pt.comercios)}
      {siNo('tieneLocal', t.tieneLocal)}
      {v.tieneLocal === 'si' && texto('localDireccion', t.localDireccion)}
      {siNo('vehiculo', pt.vehiculo)}
      <div className="campo">
        <label htmlFor={`${id}-horas`}>{t.horas}</label>
        <select {...props('horas')} onChange={(e) => cambiar('horas', e.target.value)}>
          <option value="">{t.elegir}</option>
          {HORAS_POSTULACION_GERENTE.map((h) => (
            <option key={h} value={h}>
              {new Map(Object.entries(t.horasOpciones)).get(h)}
            </option>
          ))}
        </select>
        {aviso('horas')}
      </div>
      {largo('comoConsigue', t.comoConsigue)}
      {siNo('conoceLineas', t.conoceLineas, t.conoceLineasAyuda)}
      {v.conoceLineas === 'si' && texto('lineasDetalle', t.lineasDetalle)}
      {texto('redes', t.redes, { placeholder: t.redesEjemplo, autoCapitalize: 'none' })}
      {largo('porque', t.porque)}
      <h3 className="gerentes-subtitulo">{t.capitalTitulo}</h3>
      {opcion('capital', CAPITAL_CANDIDATO, pt.capital, pt.capitalAyuda)}
      <div className="ld-dos">
        {opcion('origenCapital', ORIGEN_CAPITAL, pt.origenCapital)}
        {opcion('inicio', INICIO_CANDIDATO, pt.inicio)}
      </div>
      <div className="campo gerentes-acepta">
        <label>
          <input
            type="checkbox"
            id={`${id}-aceptaCapital`}
            checked={v.aceptaCapital === 'si'}
            aria-invalid={Boolean(errores.aceptaCapital)}
            onChange={(e) => cambiar('aceptaCapital', e.target.checked ? 'si' : '')}
          />
          <span>{pt.aceptaCapital}</span>
        </label>
        {aviso('aceptaCapital')}
      </div>
      <div className="campo gerentes-acepta">
        <label>
          <input
            type="checkbox"
            id={`${id}-acepta`}
            checked={v.acepta === 'si'}
            aria-invalid={Boolean(errores.acepta)}
            onChange={(e) => cambiar('acepta', e.target.checked ? 'si' : '')}
          />
          <span>
            {t.acepta(
              <Enlace a="/terms">{t.terminos}</Enlace>,
              <Enlace a="/privacy">{t.privacidad}</Enlace>,
            )}
          </span>
        </label>
        {aviso('acepta')}
      </div>
      <Turnstile sitio={turnstileSitio} idioma={idioma} />
      {general && (
        <p className="error-general" role="alert">
          {general}
        </p>
      )}
      <button type="submit" className="boton ancho" disabled={estado === 'enviando'}>
        {estado === 'enviando' ? t.enviando : t.enviar}
      </button>
    </form>
  );
}
