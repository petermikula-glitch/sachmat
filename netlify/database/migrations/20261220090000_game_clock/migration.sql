-- Online partie na hodiny (např. 5+3: 5 minut na partii, +3 s za každý tah).
-- clock_w_ms / clock_b_ms = zbývající čas v okamžiku turn_started_at; běžící hodiny se dopočítávají.
ALTER TABLE games ADD COLUMN clock_initial_ms INTEGER;
ALTER TABLE games ADD COLUMN clock_increment_ms INTEGER;
ALTER TABLE games ADD COLUMN clock_w_ms INTEGER;
ALTER TABLE games ADD COLUMN clock_b_ms INTEGER;
