-- Souboj v úlohách: dva hráči dostanou stejných deset úloh a porovnají výsledek (kdo vyřeší víc; při shodě rychleji).
-- Úlohy vybírá aplikace zakladatele ze základní sady, která je v každém zařízení; ukládají se jen jejich id.
CREATE TABLE IF NOT EXISTS duels (
  id TEXT PRIMARY KEY,
  creator_id UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  opponent_id UUID REFERENCES players(id) ON DELETE SET NULL,
  invited_id UUID REFERENCES players(id) ON DELETE SET NULL,
  puzzles TEXT NOT NULL,
  rating INT NOT NULL DEFAULT 0,
  creator_result TEXT,
  opponent_result TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  finished_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS duels_creator_idx ON duels (creator_id, created_at DESC);
CREATE INDEX IF NOT EXISTS duels_opponent_idx ON duels (opponent_id, created_at DESC);
