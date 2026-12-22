-- Hodinová kontrola partií (0.53): server sám ukončuje partie s vypršeným časem a připomíná blížící se limit.
-- Jeden nový sloupec s výchozí hodnotou – stávající řádky i starší kód funkce fungují dál beze změny.

-- která upozornění k právě běžícímu tahu už odešla: 0 = žádné, 1 = „limit se blíží“ hráči na tahu,
-- 2 = „soupeři vypršel limit“ čekajícímu hráči. Tahem se vrací na 0.
ALTER TABLE games ADD COLUMN nudge SMALLINT NOT NULL DEFAULT 0;
-- kontrola prochází jen běžící partie seřazené podle začátku tahu
CREATE INDEX games_active_turn_idx ON games (turn_started_at) WHERE status = 'active';
