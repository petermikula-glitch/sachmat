-- Push notifikace: odběry zařízení a klíče VAPID
CREATE TABLE push_subscriptions (
  endpoint TEXT PRIMARY KEY,
  player_id UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX push_subscriptions_player_idx ON push_subscriptions (player_id);

-- Klíče VAPID se vygenerují samy při prvním použití a zůstávají jen v databázi.
CREATE TABLE app_secrets (
  name TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
