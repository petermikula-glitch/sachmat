-- Limit zakládání hráčů z jedné adresy za den (ochrana společného denního limitu AI trenéra).
-- Ukládá se jen otisk adresy. Funkce si tabulku umí založit i sama, proto IF NOT EXISTS.
CREATE TABLE IF NOT EXISTS signup_usage (
  ip_hash TEXT NOT NULL,
  day DATE NOT NULL DEFAULT CURRENT_DATE,
  count INT NOT NULL DEFAULT 0,
  PRIMARY KEY (ip_hash, day)
);
