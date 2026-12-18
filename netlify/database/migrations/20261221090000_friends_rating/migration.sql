-- Rating mezi přáteli, výzvy konkrétnímu hráči
ALTER TABLE players ADD COLUMN rating INTEGER NOT NULL DEFAULT 1200;
ALTER TABLE players ADD COLUMN rated_games INTEGER NOT NULL DEFAULT 0;
ALTER TABLE games ADD COLUMN invited_id UUID REFERENCES players(id);
CREATE INDEX games_invited_idx ON games (invited_id);
