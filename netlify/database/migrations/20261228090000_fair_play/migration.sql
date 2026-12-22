-- Férové online partie: zrušení před začátkem, limit na první tah, jedno pravidlo „partie se počítá“.
-- Jen nové sloupce bez výchozí hodnoty a jeden index – stávající řádky se nemění a starší kód funkce
-- o nových sloupcích nemusí vědět.

-- kdo partii zrušil před začátkem ('w' / 'b'); zrušená partie = status 'finished', result NULL
ALTER TABLE games ADD COLUMN aborted_by TEXT;
-- limit na první tah v partii na hodiny (ms od připojení soupeře / od prvního tahu bílého).
-- NULL = bez limitu: partie založené před touto změnou běží dál jako dřív.
ALTER TABLE games ADD COLUMN first_move_ms INTEGER;
-- počítá se partie do vzájemného skóre (counted) a do ratingu (rated)? Zapisuje se při konci partie.
-- NULL = partie dohraná před touto změnou (nebo starším kódem): platí tehdejší pravidlo „aspoň 2 půltahy“.
ALTER TABLE games ADD COLUMN counted BOOLEAN;
ALTER TABLE games ADD COLUMN rated BOOLEAN;
-- kdy partie skončila (updated_at se mění i nabídkou odvety) – pro denní limit hodnocených partií
ALTER TABLE games ADD COLUMN finished_at TIMESTAMPTZ;
-- odveta je nabídka: při přijetí / odmítnutí se hledá dohraná partie, která na ni odkazuje
CREATE INDEX games_rematch_idx ON games (rematch_id) WHERE rematch_id IS NOT NULL;
