-- Online partie mezi přáteli
CREATE TABLE players (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE games (
  id TEXT PRIMARY KEY,
  creator_id UUID NOT NULL REFERENCES players(id),
  white_id UUID REFERENCES players(id),
  black_id UUID REFERENCES players(id),
  start_fen TEXT NOT NULL,
  moves TEXT NOT NULL DEFAULT '',
  fen TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'waiting',
  result TEXT,
  reason TEXT,
  draw_offer TEXT,
  rematch_id TEXT,
  version INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX games_white_idx ON games (white_id);
CREATE INDEX games_black_idx ON games (black_id);
CREATE INDEX games_creator_idx ON games (creator_id);
