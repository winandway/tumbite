import { GOOGLE_PLAY, type Idioma, enIdioma } from '@tumbite/compartido';
import { Enlace } from '../Enlace';

/**
 * C-MODELO-GERENTE-ZONA (30 nov 2026): la dirección vieja /register-line («Registra tu línea») ya no
 * registra líneas con jefe. En cada zona manda UN Gerente de Zona y las líneas de taxi y mototaxi se
 * INVITAN a unirse a su equipo con su código. Esta página dice eso y lleva a crear la cuenta de
 * conductor. Fuente única: docs/MODELO-GERENTE-DE-ZONA.md.
 */
const T = {
  es: {
    titulo: 'Únete al equipo de tu Gerente de Zona',
    texto:
      'En Divoox cada zona tiene un Gerente de Zona: recibe a todos los conductores, los organiza y los atiende en su oficina. Si tienes una línea de taxis o mototaxis, tú y tu gente son bienvenidos en su equipo.',
    pasos: 'Cómo unirte',
    paso1: 'Pídele el código de su equipo al Gerente de Zona de tu ciudad.',
    paso2: 'Crea tu cuenta en Divoox Driver y escribe ese código al registrarte.',
    paso3:
      'Si ya tienes tu cuenta, escribe el código en «Mi equipo e invitaciones», dentro de tu perfil.',
    crear: 'Crear mi cuenta de conductor',
    bajar: 'Bajar Divoox Driver',
    ayuda: '¿No sabes quién es el Gerente de Zona de tu ciudad? Escríbenos',
    gerente: '¿Tienes local y quieres liderar Divoox en tu zona? Postúlate como Gerente de Zona',
  },
  en: {
    titulo: 'Join your Zone Manager’s team',
    texto:
      'On Divoox every zone has a Zone Manager: they welcome every driver, organize the team and support them from their office. If you run a taxi or mototaxi line, you and your people are welcome on their team.',
    pasos: 'How to join',
    paso1: 'Ask your city’s Zone Manager for their team code.',
    paso2: 'Create your Divoox Driver account and enter that code when you sign up.',
    paso3:
      'If you already have an account, enter the code under “My team and invitations” in your profile.',
    crear: 'Create my driver account',
    bajar: 'Get Divoox Driver',
    ayuda: 'Don’t know who your city’s Zone Manager is? Contact us',
    gerente: 'Have a shop and want to lead Divoox in your area? Apply to be a Zone Manager',
  },
};

export function UneteAlEquipoDeZona({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  return (
    <section className="descargas-cabeza invitacion" data-testid="unete-equipo-zona">
      <h1>{t.titulo}</h1>
      <p style={{ fontSize: 20 }}>{t.texto}</p>
      <h2>{t.pasos}</h2>
      <ol>
        <li>{t.paso1}</li>
        <li>{t.paso2}</li>
        <li>{t.paso3}</li>
      </ol>
      <div className="fila-botones">
        <a className="boton" href="/driver/">
          {t.crear}
        </a>
        <a
          className="boton secundario"
          href={GOOGLE_PLAY.driver}
          target="_blank"
          rel="noopener noreferrer"
        >
          {t.bajar}
        </a>
      </div>
      <p>
        <Enlace a="/contact">{t.ayuda}</Enlace>
      </p>
      {/* C-POSTULACION-GERENTE: quien quiere el cargo se postula en la página del Gerente de Zona. */}
      <p>
        <Enlace a="/zone-managers">{t.gerente}</Enlace>
      </p>
    </section>
  );
}
