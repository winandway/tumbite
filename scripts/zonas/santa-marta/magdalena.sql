-- Exclusivo del ensayo en Magdalena. Coordenadas [longitud, latitud].
CREATE TABLE IF NOT EXISTS piloto_cobertura (
  zona TEXT PRIMARY KEY, ciudad TEXT NOT NULL, moneda TEXT NOT NULL, horario TEXT NOT NULL,
  estado TEXT NOT NULL CHECK(estado='borrador'), poligono TEXT NOT NULL CHECK(json_valid(poligono))
);
INSERT INTO piloto_cobertura VALUES (
  'CO-MAG-SANTA-MARTA','Santa Marta','COP','America/Bogota','borrador',
  '[[-74.214,11.248],[-74.200,11.248],[-74.190,11.239],[-74.194,11.228],[-74.207,11.228],[-74.213,11.238]]'
) ON CONFLICT(zona) DO NOTHING;
