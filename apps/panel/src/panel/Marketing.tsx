import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ErrorApi,
  type Idioma,
  almacenNavegador,
  enIdioma,
  fechaHoraLocal,
  useBorrador,
} from '@tumbite/compartido';
import { AvisoBorrador } from './AvisoBorrador';
import { MenuTresPuntos } from './MenuTresPuntos';
import { pedir } from './api';

/**
 * C-MARKETING-AVISOS (5 dic 2026): los avisos al celular, por grupos y desde plantillas ya
 * escritas. El equipo elige a quién, en qué ciudad y qué plantilla; ve el texto tal como le llega
 * a la persona y cuántos teléfonos lo reciben; se manda una prueba a su propio teléfono y después
 * al grupo. No se escribe texto suelto: todo sale de una plantilla revisada y guardada.
 */
type Publico = 'clientes' | 'repartidores' | 'moto' | 'carro';

type Plantilla = {
  id: string;
  nombre: string;
  publico: Publico;
  tituloEs: string;
  cuerpoEs: string;
  tituloEn: string;
  cuerpoEn: string;
  cuandoEs?: string;
  cuandoEn?: string;
  propio?: boolean;
};

type Zona = { id: string; nombre: string; activa: number; pais: string };
type Historial = {
  id: string;
  plantillaNombre: string;
  publico: Publico;
  zonaId: string;
  personas: number;
  telefonos: number;
  enviados: number;
  fallos: number;
  creadoEn: string;
  enviadoPor: string;
};
type Datos = { plantillas: Plantilla[]; zonas: Zona[]; historial: Historial[] };
type Alcance = { personas: number; conTelefono: number; telefonos: number };
type Formulario = {
  nombre: string;
  publico: Publico;
  tituloEs: string;
  cuerpoEs: string;
  tituloEn: string;
  cuerpoEn: string;
};

const PUBLICOS: Publico[] = ['clientes', 'repartidores', 'moto', 'carro'];

const T = {
  es: {
    titulo: 'Marketing',
    ayuda:
      'Avisos al celular para clientes y conductores. Elige el grupo, la ciudad y una plantilla ya escrita. La persona lo recibe en su idioma y con el nombre de su ciudad. Primero mándalo de prueba a tu teléfono.',
    grupo: 'A quién le llega',
    ciudad: 'Ciudad',
    todas: 'Todas las ciudades',
    inactiva: 'inactiva',
    plantilla: 'Plantilla',
    sinPlantillas: 'No hay plantillas para este grupo. Crea una abajo.',
    cuando: 'Cuándo usarla',
    propia: 'Propia',
    previo: 'Así le llega',
    enviarAhora: 'Enviar',
    ahora: 'ahora',
    espanol: 'Español',
    ingles: 'English',
    alcance: (personas: number, conTelefono: number) =>
      `${personas} ${personas === 1 ? 'persona' : 'personas'} · ${conTelefono} con notificaciones activas`,
    sinTelefonos:
      'Nadie de este grupo tiene las notificaciones activas. No se puede enviar todavía.',
    prueba: 'Enviar prueba a mi teléfono',
    enviar: (n: number) => `Enviar a ${n} ${n === 1 ? 'teléfono' : 'teléfonos'}`,
    confirmar: (plantilla: string, ciudad: string, n: number) =>
      `¿Enviar «${plantilla}» a ${n} teléfonos de ${ciudad}? No se puede deshacer.`,
    enviando: 'Enviando…',
    enviado: (ok: number, fallos: number) =>
      `Enviado a ${ok} ${ok === 1 ? 'teléfono' : 'teléfonos'}${fallos ? `; fallaron ${fallos}` : ''}.`,
    pruebaEnviada: (n: number) => `Prueba enviada a ${n} ${n === 1 ? 'teléfono' : 'teléfonos'}.`,
    crear: 'Crear una plantilla propia',
    crearAyuda:
      'Se escribe una vez, se verifica y queda fija para siempre. Solo se puede usar {ciudad} como dato variable.',
    nombrePlantilla: 'Nombre de la plantilla',
    publico: 'A quién va dirigida',
    tituloEs: 'Título en español',
    mensajeEs: 'Mensaje en español',
    tituloEn: 'Título en inglés',
    mensajeEn: 'Mensaje en inglés',
    datoCiudad: 'Puedes usar {ciudad} y se cambia por la ciudad de cada persona.',
    limite: (n: number) => `${n} caracteres como máximo`,
    verificar: 'Verificar',
    guardar: 'Guardar plantilla',
    sinErrores: 'Todo bien. Ya puedes guardarla.',
    guardada: 'Plantilla guardada.',
    revisarPrimero: 'Primero toca Verificar; si todo está bien, se enciende Guardar.',
    misPlantillas: 'Plantillas propias',
    sinPropias: 'Todavía no has creado plantillas propias.',
    opciones: 'Más opciones',
    borrar: 'Borrar plantilla',
    confirmarBorrar: (n: string) => `¿Borrar la plantilla «${n}»? No se puede deshacer.`,
    historial: 'Últimos envíos',
    sinHistorial: 'Todavía no se ha enviado ningún aviso.',
    enviados: 'Enviados',
    fallos: 'Fallos',
    de: 'para',
    por: 'por',
    cargando: 'Cargando…',
    publicos: {
      clientes: 'Clientes',
      repartidores: 'Todos los conductores',
      moto: 'Motodrivers',
      carro: 'Autodrivers',
    } as Record<Publico, string>,
  },
  en: {
    titulo: 'Marketing',
    ayuda:
      'Push notices for customers and drivers. Pick the group, the city and a template that is already written. Each person gets it in their language with their city name. Send a test to your own phone first.',
    grupo: 'Who gets it',
    ciudad: 'City',
    todas: 'All cities',
    inactiva: 'inactive',
    plantilla: 'Template',
    sinPlantillas: 'There are no templates for this group. Create one below.',
    cuando: 'When to use it',
    propia: 'Custom',
    previo: 'How it arrives',
    enviarAhora: 'Send',
    ahora: 'now',
    espanol: 'Español',
    ingles: 'English',
    alcance: (personas: number, conTelefono: number) =>
      `${personas} ${personas === 1 ? 'person' : 'people'} · ${conTelefono} with notifications on`,
    sinTelefonos: 'Nobody in this group has notifications on. It cannot be sent yet.',
    prueba: 'Send a test to my phone',
    enviar: (n: number) => `Send to ${n} ${n === 1 ? 'phone' : 'phones'}`,
    confirmar: (plantilla: string, ciudad: string, n: number) =>
      `Send “${plantilla}” to ${n} phones in ${ciudad}? This cannot be undone.`,
    enviando: 'Sending…',
    enviado: (ok: number, fallos: number) =>
      `Sent to ${ok} ${ok === 1 ? 'phone' : 'phones'}${fallos ? `; ${fallos} failed` : ''}.`,
    pruebaEnviada: (n: number) => `Test sent to ${n} ${n === 1 ? 'phone' : 'phones'}.`,
    crear: 'Create your own template',
    crearAyuda:
      'Write it once, verify it and it stays saved for good. {ciudad} is the only variable you can use.',
    nombrePlantilla: 'Template name',
    publico: 'Who it is for',
    tituloEs: 'Title in Spanish',
    mensajeEs: 'Message in Spanish',
    tituloEn: 'Title in English',
    mensajeEn: 'Message in English',
    datoCiudad: 'You can use {ciudad}; it is replaced with each person’s city.',
    limite: (n: number) => `${n} characters max`,
    verificar: 'Verify',
    guardar: 'Save template',
    sinErrores: 'All good. You can save it now.',
    guardada: 'Template saved.',
    revisarPrimero: 'Tap Verify first; if everything is fine, Save turns on.',
    misPlantillas: 'Your templates',
    sinPropias: 'You have not created your own templates yet.',
    opciones: 'More options',
    borrar: 'Delete template',
    confirmarBorrar: (n: string) => `Delete the template “${n}”? This cannot be undone.`,
    historial: 'Latest sends',
    sinHistorial: 'No notice has been sent yet.',
    enviados: 'Sent',
    fallos: 'Failed',
    de: 'to',
    por: 'by',
    cargando: 'Loading…',
    publicos: {
      clientes: 'Customers',
      repartidores: 'All drivers',
      moto: 'Motodrivers',
      carro: 'Autodrivers',
    } as Record<Publico, string>,
  },
};

export function Marketing({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const nombrePublico = (p: Publico) => {
    switch (p) {
      case 'clientes':
        return t.publicos.clientes;
      case 'moto':
        return t.publicos.moto;
      case 'carro':
        return t.publicos.carro;
      default:
        return t.publicos.repartidores;
    }
  };
  const [datos, setDatos] = useState<Datos | null>(null);
  const [publico, setPublico] = useState<Publico>('clientes');
  const [zona, setZona] = useState('');
  const [plantillaId, setPlantillaId] = useState('');
  const [alcance, setAlcance] = useState<Alcance | null>(null);
  const [vistaIdioma, setVistaIdioma] = useState<Idioma>(idioma);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [problemas, setProblemas] = useState<string[]>([]);
  const [revisado, setRevisado] = useState(false);

  const b = useBorrador<Formulario>({
    formulario: 'marketing-plantilla',
    cuenta: 'superadmin',
    inicial: {
      nombre: '',
      publico: 'clientes',
      tituloEs: '',
      cuerpoEs: '',
      tituloEn: '',
      cuerpoEn: '',
    },
    almacen: almacenNavegador,
  });

  const cargar = useCallback(() => {
    pedir<Datos>('GET', '/datos/admin/marketing')
      .then((r) => {
        setDatos(r);
      })
      .catch((x: unknown) => setError(x instanceof ErrorApi ? x.message : String(x)));
  }, []);
  useEffect(cargar, [cargar]);

  useEffect(() => {
    let vivo = true;
    pedir<Alcance>(
      'GET',
      `/datos/admin/marketing/alcance?publico=${publico}&zona=${encodeURIComponent(zona)}`,
    )
      .then((r) => {
        if (vivo) setAlcance(r);
      })
      .catch((x: unknown) => {
        if (vivo) setError(x instanceof ErrorApi ? x.message : String(x));
      });
    return () => {
      vivo = false;
    };
  }, [publico, zona]);

  const disponibles = useMemo(
    () => (datos?.plantillas ?? []).filter((p) => p.publico === publico),
    [datos, publico],
  );
  const elegida = disponibles.find((p) => p.id === plantillaId) ?? null;
  const propias = (datos?.plantillas ?? []).filter((p) => p.propio);
  const nombreZona = datos?.zonas.find((z) => z.id === zona)?.nombre ?? '';
  const ciudadTexto = nombreZona || t.todas;
  const ciudadPreview = nombreZona || (vistaIdioma === 'en' ? 'your city' : 'tu ciudad');
  const textoPrevio = elegida
    ? {
        titulo: (vistaIdioma === 'en' ? elegida.tituloEn : elegida.tituloEs).replaceAll(
          '{ciudad}',
          ciudadPreview,
        ),
        cuerpo: (vistaIdioma === 'en' ? elegida.cuerpoEn : elegida.cuerpoEs).replaceAll(
          '{ciudad}',
          ciudadPreview,
        ),
      }
    : null;
  const cuando = elegida ? (idioma === 'en' ? elegida.cuandoEn : elegida.cuandoEs) : '';

  async function enviarPrueba() {
    if (!elegida) return;
    setError('');
    setOk('');
    setEnviando(true);
    try {
      const r = await pedir<{ enviados: number }>('POST', '/datos/admin/marketing/prueba', {
        plantillaId: elegida.id,
      });
      setOk(t.pruebaEnviada(r.enviados));
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    } finally {
      setEnviando(false);
    }
  }

  async function enviar() {
    if (!elegida || !alcance) return;
    if (!window.confirm(t.confirmar(elegida.nombre, ciudadTexto, alcance.telefonos))) return;
    setError('');
    setOk('');
    setEnviando(true);
    try {
      const r = await pedir<{ enviados: number; fallos: number }>(
        'POST',
        '/datos/admin/marketing/enviar',
        { plantillaId: elegida.id, publico, zona },
      );
      setOk(t.enviado(r.enviados, r.fallos));
      cargar();
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    } finally {
      setEnviando(false);
    }
  }

  function cambiar<K extends keyof Formulario>(campo: K, valor: Formulario[K]) {
    b.cambiar(campo, valor);
    setRevisado(false);
    setProblemas([]);
    setOk('');
  }

  async function verificar() {
    setError('');
    setOk('');
    try {
      const r = await pedir<{ problemas: string[] }>('POST', '/datos/admin/marketing/revisar', {
        ...b.valores,
      });
      setProblemas(r.problemas);
      setRevisado(r.problemas.length === 0);
      if (r.problemas.length === 0) setOk(t.sinErrores);
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    }
  }

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setOk('');
    try {
      const r = await pedir<{ plantilla: Plantilla | null }>(
        'POST',
        '/datos/admin/marketing/plantillas',
        { ...b.valores },
      );
      await b.limpiar();
      setRevisado(false);
      setProblemas([]);
      if (r.plantilla) {
        setPublico(r.plantilla.publico);
        setPlantillaId(r.plantilla.id);
      }
      setOk(t.guardada);
      cargar();
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    }
  }

  async function borrar(p: Plantilla) {
    if (!window.confirm(t.confirmarBorrar(p.nombre))) return;
    setError('');
    setOk('');
    try {
      await pedir('DELETE', `/datos/admin/marketing/plantillas/${p.id}`);
      if (plantillaId === p.id) setPlantillaId('');
      cargar();
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    }
  }

  if (!datos) return <p>{error || t.cargando}</p>;

  const puedeEnviar = Boolean(elegida) && Boolean(alcance?.telefonos) && !enviando;

  return (
    <section className="super marketing" data-testid="marketing">
      <h1>{t.titulo}</h1>
      <p className="pista">{t.ayuda}</p>

      <div className="fila-campos">
        <label className="campo">
          <span>{t.grupo}</span>
          <select
            value={publico}
            onChange={(e) => {
              setPublico(e.target.value as Publico);
              setPlantillaId('');
              setAlcance(null);
              setError('');
              setOk('');
            }}
          >
            {PUBLICOS.map((p) => (
              <option key={p} value={p}>
                {nombrePublico(p)}
              </option>
            ))}
          </select>
        </label>
        <label className="campo">
          <span>{t.ciudad}</span>
          <select
            value={zona}
            onChange={(e) => {
              setZona(e.target.value);
              setAlcance(null);
              setError('');
              setOk('');
            }}
          >
            <option value="">{t.todas}</option>
            {datos.zonas.map((z) => (
              <option key={z.id} value={z.id}>
                {z.nombre}
                {z.activa ? '' : ` (${t.inactiva})`}
              </option>
            ))}
          </select>
        </label>
      </div>

      <p className="pista">
        {alcance ? t.alcance(alcance.personas, alcance.conTelefono) : t.cargando} · {ciudadTexto}
      </p>
      {alcance && alcance.telefonos === 0 ? (
        <p className="error-general" role="alert">
          {t.sinTelefonos}
        </p>
      ) : null}

      <h2>{t.plantilla}</h2>
      {disponibles.length === 0 ? <p className="pista">{t.sinPlantillas}</p> : null}
      <div className="marketing-plantillas">
        {disponibles.map((p) => (
          <button
            key={p.id}
            type="button"
            aria-pressed={p.id === elegida?.id}
            className={p.id === elegida?.id ? 'elegida' : undefined}
            onClick={() => {
              setPlantillaId(p.id);
              setOk('');
              setError('');
            }}
          >
            <strong>
              {p.nombre}
              {p.propio ? <em className="marca-propia">{t.propia}</em> : null}
            </strong>
            <span>
              {(idioma === 'en' ? p.tituloEn : p.tituloEs).replaceAll(
                '{ciudad}',
                idioma === 'en' ? 'your city' : 'tu ciudad',
              )}
            </span>
          </button>
        ))}
      </div>

      {elegida ? (
        <div className="marketing-previo">
          <div>
            <h3>{t.previo}</h3>
            <div className="fila-botones" role="group" aria-label={t.previo}>
              <button
                type="button"
                className={vistaIdioma === 'es' ? 'boton' : 'boton secundario'}
                aria-pressed={vistaIdioma === 'es'}
                onClick={() => setVistaIdioma('es')}
              >
                {t.espanol}
              </button>
              <button
                type="button"
                className={vistaIdioma === 'en' ? 'boton' : 'boton secundario'}
                aria-pressed={vistaIdioma === 'en'}
                onClick={() => setVistaIdioma('en')}
              >
                {t.ingles}
              </button>
            </div>
            {textoPrevio ? (
              <div className="previo-aviso">
                <div className="previo-aviso-cabecera">
                  <span>Divoox</span>
                  <small>{t.ahora}</small>
                </div>
                <strong>{textoPrevio.titulo}</strong>
                <p>{textoPrevio.cuerpo}</p>
              </div>
            ) : null}
            {cuando ? (
              <p className="pista">
                {t.cuando}: {cuando}
              </p>
            ) : null}
          </div>
          <div>
            <h3>{t.enviarAhora}</h3>
            <p className="pista">{ciudadTexto}</p>
            <div className="fila-botones">
              <button
                type="button"
                className="boton secundario"
                onClick={() => void enviarPrueba()}
                disabled={enviando}
              >
                {t.prueba}
              </button>
              <button
                type="button"
                className="boton"
                onClick={() => void enviar()}
                disabled={!puedeEnviar}
              >
                {enviando ? t.enviando : t.enviar(alcance?.telefonos ?? 0)}
              </button>
            </div>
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

      <h2>{t.crear}</h2>
      <p className="pista">{t.crearAyuda}</p>
      <form className="formulario tarjeta-form" onSubmit={(e) => void guardar(e)} noValidate>
        <AvisoBorrador
          visible={b.recuperado}
          idioma={idioma}
          empezar={() => void b.empezarDeNuevo()}
        />
        <div className="fila-campos">
          <label className="campo">
            <span>{t.nombrePlantilla}</span>
            <input
              value={b.valores.nombre}
              onChange={(e) => cambiar('nombre', e.target.value)}
              maxLength={60}
            />
          </label>
          <label className="campo">
            <span>{t.publico}</span>
            <select
              value={b.valores.publico}
              onChange={(e) => cambiar('publico', e.target.value as Publico)}
            >
              {PUBLICOS.map((p) => (
                <option key={p} value={p}>
                  {nombrePublico(p)}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="campo">
          <span>{t.tituloEs}</span>
          <input
            value={b.valores.tituloEs}
            onChange={(e) => cambiar('tituloEs', e.target.value)}
            maxLength={60}
          />
          <small>{t.limite(60)}</small>
        </label>
        <label className="campo">
          <span>{t.mensajeEs}</span>
          <textarea
            value={b.valores.cuerpoEs}
            onChange={(e) => cambiar('cuerpoEs', e.target.value)}
            maxLength={180}
            rows={3}
          />
          <small>
            {t.limite(180)} · {t.datoCiudad}
          </small>
        </label>
        <label className="campo">
          <span>{t.tituloEn}</span>
          <input
            value={b.valores.tituloEn}
            onChange={(e) => cambiar('tituloEn', e.target.value)}
            maxLength={60}
          />
          <small>{t.limite(60)}</small>
        </label>
        <label className="campo">
          <span>{t.mensajeEn}</span>
          <textarea
            value={b.valores.cuerpoEn}
            onChange={(e) => cambiar('cuerpoEn', e.target.value)}
            maxLength={180}
            rows={3}
          />
          <small>{t.limite(180)}</small>
        </label>
        {problemas.length ? (
          <ul className="problemas-plantilla" role="alert">
            {problemas.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        ) : null}
        <div className="fila-botones">
          <button type="button" className="boton secundario" onClick={() => void verificar()}>
            {t.verificar}
          </button>
          <button type="submit" className="boton" disabled={!revisado}>
            {t.guardar}
          </button>
        </div>
        {!revisado ? <small className="pista">{t.revisarPrimero}</small> : null}
      </form>

      <h2>{t.misPlantillas}</h2>
      {propias.length === 0 ? <p className="pista">{t.sinPropias}</p> : null}
      <ul className="lista">
        {propias.map((p) => (
          <li key={p.id}>
            <div className="lista-texto">
              <strong>{p.nombre}</strong>
              <span>
                {nombrePublico(p.publico)} · {p.tituloEs}
              </span>
            </div>
            <MenuTresPuntos
              etiqueta={t.opciones}
              opciones={[{ texto: t.borrar, peligro: true, alTocar: () => void borrar(p) }]}
            />
          </li>
        ))}
      </ul>

      <h2>{t.historial}</h2>
      {datos.historial.length === 0 ? <p className="pista">{t.sinHistorial}</p> : null}
      <ul className="lista marketing-historial">
        {datos.historial.map((h) => (
          <li key={h.id}>
            <div className="lista-texto">
              <strong>{h.plantillaNombre}</strong>
              <span>
                {fechaHoraLocal(h.creadoEn, idioma)} · {nombrePublico(h.publico)} ·{' '}
                {datos.zonas.find((z) => z.id === h.zonaId)?.nombre ?? t.todas}
              </span>
              <span>
                {t.enviados}: {h.enviados} · {t.fallos}: {h.fallos}
                {h.enviadoPor ? ` · ${t.por} ${h.enviadoPor}` : ''}
              </span>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
