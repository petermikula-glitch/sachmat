-- Synchronizace mezi zařízeními a připomínky tréninku
-- Další zařízení téhož hráče dostanou vlastní token (původní zůstává v players.token_hash).
CREATE TABLE player_tokens (
  token_hash TEXT PRIMARY KEY,
  player_id UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX player_tokens_player_idx ON player_tokens (player_id);

-- Krátkodobé kódy pro propojení zařízení
CREATE TABLE link_codes (
  code TEXT PRIMARY KEY,
  player_id UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL
);

-- Data aplikace (postup, chyby, statistiky) – hodnota je text z localStorage
CREATE TABLE player_data (
  player_id UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  key TEXT NOT NULL,
  value TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (player_id, key)
);
CREATE INDEX player_data_updated_idx ON player_data (player_id, updated_at);

-- Denní připomínka tréninku (hodina v časovém pásmu hráče)
ALTER TABLE players ADD COLUMN remind_hour INTEGER;
ALTER TABLE players ADD COLUMN remind_tz TEXT;
ALTER TABLE players ADD COLUMN remind_sent DATE;
