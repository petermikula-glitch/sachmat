-- Online partie: volitelný limit času na tah a emoji reakce
ALTER TABLE games ADD COLUMN move_limit_hours INTEGER;
ALTER TABLE games ADD COLUMN turn_started_at TIMESTAMPTZ;
ALTER TABLE games ADD COLUMN reaction_w TEXT;
ALTER TABLE games ADD COLUMN reaction_b TEXT;
UPDATE games SET turn_started_at = updated_at WHERE status = 'active';
