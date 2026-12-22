-- Blokování hráčů a omezení přejmenování (0.57). Nová tabulka a jeden sloupec; stávající řádky se nemění.

-- hráč `player_id` nechce dostávat výzvy od `blocked_id`
CREATE TABLE blocks (
  player_id UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  blocked_id UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (player_id, blocked_id)
);
CREATE INDEX blocks_blocked_idx ON blocks (blocked_id);
-- kdy si hráč naposledy změnil přezdívku (jméno jde do upozornění – nejvýš jedna změna denně)
ALTER TABLE players ADD COLUMN renamed_at TIMESTAMPTZ;
