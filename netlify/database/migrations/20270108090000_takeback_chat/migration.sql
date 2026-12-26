-- Vrácení tahu se souhlasem soupeře a chat v partii (1.1).
-- takeback_by: kdo žádá o vrácení ('w' / 'b'); takeback_plies: kolik půltahů se vrátí (1 = jen můj poslední tah,
-- 2 = můj tah a soupeřova odpověď); takeback_ply: počet půltahů partie ve chvíli žádosti (žádost platí jen pro něj);
-- takeback_n_*: kolikrát už hráč v partii žádal (strop proti zahlcení soupeře).
ALTER TABLE games ADD COLUMN takeback_by TEXT;
ALTER TABLE games ADD COLUMN takeback_plies INTEGER;
ALTER TABLE games ADD COLUMN takeback_ply INTEGER;
ALTER TABLE games ADD COLUMN takeback_n_w INTEGER NOT NULL DEFAULT 0;
ALTER TABLE games ADD COLUMN takeback_n_b INTEGER NOT NULL DEFAULT 0;

-- Zprávy mezi hráči partie. Vidí je jen oba hráči; mažou se s partií.
CREATE TABLE game_chat (
  id BIGSERIAL PRIMARY KEY,
  game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  color TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX game_chat_game_idx ON game_chat (game_id, id);
