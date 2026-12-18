-- Zápasy (na více partií) a turnaje „každý s každým“ mezi přáteli, společný rozbor partie
CREATE TABLE events (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  name TEXT NOT NULL,
  creator_id UUID NOT NULL REFERENCES players(id),
  status TEXT NOT NULL DEFAULT 'open',
  games_count INTEGER NOT NULL DEFAULT 3,
  clock TEXT,
  move_limit_hours INTEGER,
  invited_id UUID REFERENCES players(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE event_players (
  event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  player_id UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (event_id, player_id)
);
CREATE INDEX event_players_player_idx ON event_players (player_id);

ALTER TABLE games ADD COLUMN event_id TEXT REFERENCES events(id) ON DELETE SET NULL;
ALTER TABLE games ADD COLUMN event_round INTEGER;
-- společný rozbor po partii: {"ply":12,"shapes":[...],"by":"<id hráče>","at":123}
ALTER TABLE games ADD COLUMN analysis TEXT;
CREATE INDEX games_event_idx ON games (event_id);
