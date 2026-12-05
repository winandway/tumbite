import { useEffect, useState } from 'react';
import { type Idioma, almacenNavegador, useBorrador } from '@tumbite/compartido';
import { AvisoBorrador } from '../panel/AvisoBorrador';

/**
 * C-TABULADOR-ENCUESTA (5 dic 2026, Richard): el equipo del Gerente de Zona entra con este enlace y
 * SOLO vota los precios que puso el Gerente. No puede cambiar ningún precio: si no está de acuerdo, dice
 * cuánto cobraría él. El Gerente ve los votos y aprueba; lo aprobado sale en la app.
 */
type Fila = {
  id: string;
  lugar: string;
  grupo: string | null;
  precio_moto: number | null;
  precio_carro: number | null;
};
type Voto = { deAcuerdo: boolean | null; moto: string; carro: string };
const VOTO_VACIO: Voto = { deAcuerdo: null, moto: '', carro: '' };
const BORRADOR_VACIO: { nombre: string; telefono: string; votos: Record<string, Voto> } = {
  nombre: '',
  telefono: '',
  votos: {},
};

const T = {
  es: {
    titulo: 'Precios de mi ciudad',
    intro:
      'Estos son los precios que propuso el Gerente de Zona. Dinos si estás de acuerdo con cada uno.',
    quien: '¿Quién eres?',
    nombre: 'Tu nombre',
    telefono: 'Tu celular',
    sector: 'Sector',
    si: 'De acuerdo',
    no: 'En desacuerdo',
    sugMoto: '¿Cuánto cobrarías por moto? ($)',
    sugCarro: '¿Cuánto cobrarías por carro? ($)',
    mandar: 'Enviar mis votos',
    mandando: 'Enviando…',
    gracias: '¡Gracias! Tus votos quedaron guardados. El Gerente los va a revisar.',
    faltan: 'Falta tu nombre, tu celular y al menos un voto.',
    error: 'No pudimos guardar tus votos. Revisa tu conexión e inténtalo otra vez.',
    cerrada: 'Esta encuesta ya cerró: el Gerente aprobó los precios.',
    noExiste: 'Este enlace no existe o ya no está activo.',
  },
  en: {
    titulo: 'My city prices',
    intro: 'These are the prices your Zone Manager proposed. Tell us if you agree with each one.',
    quien: 'Who are you?',
    nombre: 'Your name',
    telefono: 'Your phone',
    sector: 'Area',
    si: 'I agree',
    no: 'I disagree',
    sugMoto: 'What would you charge for motorbike? ($)',
    sugCarro: 'What would you charge for car? ($)',
    mandar: 'Send my votes',
    mandando: 'Sending…',
    gracias: 'Thank you! Your votes were saved. The Zone Manager will review them.',
    faltan: 'Enter your name, your phone and at least one vote.',
    error: 'We could not save your votes. Check your connection and try again.',
    cerrada: 'This survey is closed: the Zone Manager approved the prices.',
    noExiste: 'This link does not exist or is no longer active.',
  },
};

export function EncuestaPrecios({ token, idioma }: { token: string; idioma: Idioma }) {
  const t = T[idioma === 'en' ? 'en' : 'es'];
  const [estado, setEstado] = useState<'cargando' | 'listo' | 'enviando' | 'hecho' | 'error'>(
    'cargando',
  );
  const [aviso, setAviso] = useState('');
  const [titulo, setTitulo] = useState('');
  const [moneda, setMoneda] = useState('USD');
  const [filas, setFilas] = useState<Fila[]>([]);
  const [cerrada, setCerrada] = useState(false);
  // C-FORMULARIO-BORRADOR: lo que va escribiendo no se pierde si cierra o cambia de pestaña. Los votos
  // de verdad se guardan en el servidor al enviar; esto es solo el borrador.
  const b = useBorrador({
    formulario: `encuesta-votos:${token}`,
    inicial: BORRADOR_VACIO,
    almacen: almacenNavegador,
  });
  const { nombre, telefono, votos } = b.valores;

  useEffect(() => {
    let vivo = true;
    fetch(`/datos/tabulador/encuesta/${encodeURIComponent(token)}`)
      .then(async (r) => {
        const d = (await r.json().catch(() => ({}))) as {
          encuesta?: { titulo: string | null; estado: string };
          zona?: { moneda: string };
          filas?: Fila[];
          error?: string;
        };
        if (!r.ok) throw new Error(d.error || t.noExiste);
        if (!vivo) return;
        setTitulo(d.encuesta?.titulo || t.titulo);
        setMoneda(d.zona?.moneda || 'USD');
        setFilas(d.filas ?? []);
        setCerrada(d.encuesta?.estado !== 'abierta');
        setEstado('listo');
      })
      .catch((e: unknown) => {
        if (!vivo) return;
        setAviso(e instanceof Error ? e.message : t.error);
        setEstado('error');
      });
    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const dinero = (n: number | null) =>
    n == null
      ? '—'
      : new Intl.NumberFormat('en-US', { style: 'currency', currency: moneda }).format(n / 100);

  // eslint-disable-next-line security/detect-object-injection -- la llave es el id de la fila de la encuesta
  const voto = (id: string): Voto => votos[id] ?? VOTO_VACIO;
  const cambiar = (id: string, x: Partial<Voto>) =>
    b.setValores((o) => ({ ...o, votos: { ...o.votos, [id]: { ...voto(id), ...x } } }));
  const votados = filas.filter((f) => voto(f.id).deAcuerdo !== null).length;

  async function mandar(e: React.FormEvent) {
    e.preventDefault();
    if (!nombre.trim() || !/\d{7,}/.test(telefono.replace(/\D/g, '')) || !votados) {
      setAviso(t.faltan);
      return;
    }
    setAviso('');
    setEstado('enviando');
    try {
      const lista = filas
        .filter((f) => voto(f.id).deAcuerdo !== null)
        .map((f) => {
          const v = voto(f.id);
          const n = (x: string) => {
            const num = Number(String(x).replace(',', '.'));
            return Number.isFinite(num) && num > 0 ? Math.round(num * 100) : null;
          };
          return {
            fila: f.id,
            deAcuerdo: v.deAcuerdo === true,
            sugeridoMoto: v.deAcuerdo ? null : n(v.moto),
            sugeridoCarro: v.deAcuerdo ? null : n(v.carro),
          };
        });
      const r = await fetch(`/datos/tabulador/encuesta/${encodeURIComponent(token)}/votos`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ nombre: nombre.trim(), telefono, votos: lista }),
      });
      const d = (await r.json().catch(() => ({}))) as { error?: string };
      if (!r.ok) throw new Error(d.error || t.error);
      setEstado('hecho');
      setAviso(t.gracias);
      void b.limpiar();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (x) {
      setAviso(x instanceof Error ? x.message : t.error);
      setEstado('listo');
    }
  }

  if (estado === 'cargando')
    return (
      <section style={{ maxWidth: 620, margin: '0 auto', padding: '28px 18px' }}>
        <p>{t.titulo}…</p>
      </section>
    );
  if (estado === 'error')
    return (
      <section style={{ maxWidth: 620, margin: '0 auto', padding: '28px 18px' }}>
        <h1 style={{ fontSize: 26 }}>{t.titulo}</h1>
        <p role="alert">{aviso}</p>
      </section>
    );

  return (
    <section
      style={{ maxWidth: 620, margin: '0 auto', padding: '28px 18px 120px' }}
      data-testid="encuesta-precios"
    >
      <h1 style={{ fontSize: 30, margin: '0 0 8px' }}>{titulo || t.titulo}</h1>
      <p style={{ color: '#555', fontSize: 16, lineHeight: 1.45 }}>{t.intro}</p>
      {cerrada ? (
        <p role="status" style={{ fontWeight: 700, color: '#191919' }}>
          {t.cerrada}
        </p>
      ) : null}
      {aviso ? (
        <p
          role="status"
          style={{
            marginTop: 12,
            fontWeight: 700,
            color: estado === 'hecho' ? '#0B6B3A' : '#B00020',
          }}
        >
          {aviso}
        </p>
      ) : null}
      {!cerrada && estado !== 'hecho' ? (
        <form onSubmit={(e) => void mandar(e)} noValidate>
          <AvisoBorrador
            visible={b.recuperado}
            idioma={idioma}
            empezar={() => void b.empezarDeNuevo()}
          />
          <div className="tarjeta-form" style={{ marginTop: 18 }}>
            <b>{t.quien}</b>
            <label className="campo" style={{ display: 'block', marginTop: 10 }}>
              <span>{t.nombre}</span>
              <input
                value={nombre}
                onChange={(e) => b.cambiar('nombre', e.target.value)}
                autoComplete="name"
              />
            </label>
            <label className="campo" style={{ display: 'block', marginTop: 10 }}>
              <span>{t.telefono}</span>
              <input
                value={telefono}
                onChange={(e) => b.cambiar('telefono', e.target.value)}
                inputMode="tel"
                autoComplete="tel"
              />
            </label>
          </div>
          <div style={{ marginTop: 18 }}>
            {filas.map((f) => {
              const v = voto(f.id);
              return (
                <div
                  key={f.id}
                  style={{
                    border: '1px solid #E6E7EA',
                    borderRadius: 12,
                    padding: '12px 14px',
                    marginBottom: 10,
                  }}
                >
                  <div>
                    <b style={{ fontSize: 18 }}>{f.lugar}</b>
                  </div>
                  <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
                    {f.precio_moto ? (
                      <span
                        style={{
                          background: '#FF3008',
                          color: '#fff',
                          fontWeight: 800,
                          fontSize: 15,
                          padding: '5px 12px',
                          borderRadius: 999,
                        }}
                      >
                        Moto {dinero(f.precio_moto)}
                      </span>
                    ) : null}
                    {f.precio_carro ? (
                      <span
                        style={{
                          background: '#191919',
                          color: '#fff',
                          fontWeight: 800,
                          fontSize: 15,
                          padding: '5px 12px',
                          borderRadius: 999,
                        }}
                      >
                        Carro {dinero(f.precio_carro)}
                      </span>
                    ) : null}
                  </div>
                  <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                    <button
                      type="button"
                      className={`boton ${v.deAcuerdo === true ? '' : 'secundario'}`}
                      style={{ flex: 1, minHeight: 44 }}
                      onClick={() => cambiar(f.id, { deAcuerdo: true })}
                      aria-pressed={v.deAcuerdo === true}
                    >
                      {t.si}
                    </button>
                    <button
                      type="button"
                      className={`boton ${v.deAcuerdo === false ? '' : 'secundario'}`}
                      style={{ flex: 1, minHeight: 44 }}
                      onClick={() => cambiar(f.id, { deAcuerdo: false })}
                      aria-pressed={v.deAcuerdo === false}
                    >
                      {t.no}
                    </button>
                  </div>
                  {v.deAcuerdo === false ? (
                    <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                      {f.precio_moto ? (
                        <label className="campo" style={{ flex: 1 }}>
                          <span style={{ fontSize: 13 }}>{t.sugMoto}</span>
                          <input
                            inputMode="decimal"
                            value={v.moto}
                            onChange={(e) => cambiar(f.id, { moto: e.target.value })}
                          />
                        </label>
                      ) : null}
                      {f.precio_carro ? (
                        <label className="campo" style={{ flex: 1 }}>
                          <span style={{ fontSize: 13 }}>{t.sugCarro}</span>
                          <input
                            inputMode="decimal"
                            value={v.carro}
                            onChange={(e) => cambiar(f.id, { carro: e.target.value })}
                          />
                        </label>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
          <div
            style={{
              position: 'fixed',
              left: 0,
              right: 0,
              bottom: 0,
              background: '#fff',
              borderTop: '1px solid #E6E7EA',
              boxShadow: '0 -6px 18px rgba(0,0,0,0.08)',
              padding: '10px 16px 14px',
              zIndex: 20,
            }}
          >
            <div style={{ maxWidth: 620, margin: '0 auto' }}>
              <button
                type="submit"
                className="boton"
                disabled={estado === 'enviando'}
                style={{ width: '100%', minHeight: 50 }}
                data-testid="encuesta-enviar"
              >
                {estado === 'enviando' ? t.mandando : `${t.mandar} (${votados}/${filas.length})`}
              </button>
            </div>
          </div>
        </form>
      ) : null}
    </section>
  );
}
