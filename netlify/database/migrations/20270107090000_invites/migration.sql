-- Pozvánka kamaráda (1.00): hráč pošle odkaz se svým id; kdo ho otevře a potvrdí, je s ním „spojený“ –
-- vidí se navzájem v seznamu hráčů a mohou se vyzvat, i když spolu ještě nehráli a nemají účet.
CREATE TABLE invites (
  inviter_id UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  guest_id UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (inviter_id, guest_id)
);
CREATE INDEX invites_guest_idx ON invites (guest_id);
