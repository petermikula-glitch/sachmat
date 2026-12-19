-- Hlášení problémů z aplikace (tlačítko „Nahlásit problém“): text od hráče, obrazovka, verze a stav potřebný k zopakování chyby.
-- Neukládá se jméno ani adresa, jen otisk adresy kvůli dennímu limitu.
CREATE TABLE IF NOT EXISTS reports (
  id BIGSERIAL PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ip_hash TEXT NOT NULL,
  version TEXT NOT NULL DEFAULT '',
  route TEXT NOT NULL DEFAULT '',
  message TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT '{}'
);
CREATE INDEX IF NOT EXISTS reports_created_idx ON reports (created_at DESC);
