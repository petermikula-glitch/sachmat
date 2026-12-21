-- Přihlášená zařízení, smazání účtu a správa hráčů (0.19).
--
-- Každé zařízení má teď svůj řádek v player_tokens: kdy se přihlásilo, kdy bylo naposledy vidět (zapisuje se
-- nejvýš jednou za 10 minut) a popisek z hlavičky User-Agent („iPhone · Safari“). Ven se posílá jen náhodné
-- device_id, nikdy otisk tokenu.
ALTER TABLE player_tokens ADD COLUMN IF NOT EXISTS device_id UUID NOT NULL DEFAULT gen_random_uuid();
ALTER TABLE player_tokens ADD COLUMN IF NOT EXISTS label TEXT NOT NULL DEFAULT '';
ALTER TABLE player_tokens ADD COLUMN IF NOT EXISTS last_seen_at TIMESTAMPTZ;
CREATE UNIQUE INDEX IF NOT EXISTS player_tokens_device_idx ON player_tokens (device_id);

-- Původní token (u hráče v players.token_hash) se stěhuje do player_tokens, aby všechna zařízení byla na jednom
-- místě. Hráči bez účtu mají v players.token_hash vždy skutečný token → přestěhují se hned. U hráčů s účtem tam
-- po odhlášení zůstával náhodný otisk, který nikdo nepoužívá (nedá se odlišit od skutečného) – ty se stěhují
-- až při prvním použití (funkce auth), takže se mezi zařízeními neobjeví nepoužívané „duchy“.
ALTER TABLE players ALTER COLUMN token_hash DROP NOT NULL;
INSERT INTO player_tokens (token_hash, player_id, created_at, last_seen_at)
  SELECT token_hash, id, created_at, last_seen FROM players WHERE token_hash IS NOT NULL AND login IS NULL
  ON CONFLICT (token_hash) DO NOTHING;
-- u hráče se smaže jen token, který už v player_tokens opravdu je
UPDATE players SET token_hash = NULL WHERE login IS NULL AND token_hash IN (SELECT token_hash FROM player_tokens);

-- Odběr upozornění patří zařízení (token), aby se dal zrušit s odhlášením jednoho zařízení.
ALTER TABLE push_subscriptions ADD COLUMN IF NOT EXISTS token_hash TEXT;

-- Smazaný hráč, který má dohrané partie, zápasy nebo souboje se soupeři: řádek zůstává bez jména, účtu
-- a dat jako „Smazaný hráč“, aby soupeřům nezmizela historie. Bez sdílené historie se hráč maže celý.
ALTER TABLE players ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;
-- Dočasné heslo od správce: 'new' = ještě nepoužité (platí 72 hodin od pw_changed_at), 'used' = už se jím jednou přihlásil (podruhé neplatí);
-- hráč si musí zvolit vlastní heslo. NULL = běžné heslo.
ALTER TABLE players ADD COLUMN IF NOT EXISTS pw_temp TEXT;

-- Záznam akcí správce (kdo = otisk adresy, ne adresa).
CREATE TABLE IF NOT EXISTS admin_log (
  id BIGSERIAL PRIMARY KEY,
  at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  who TEXT NOT NULL,
  action TEXT NOT NULL,
  target_id UUID,
  target_login TEXT
);
CREATE INDEX IF NOT EXISTS admin_log_at_idx ON admin_log (at DESC);
