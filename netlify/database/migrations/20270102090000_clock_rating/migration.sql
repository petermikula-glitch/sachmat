-- Oddělený rating pro partie na hodiny (0.62). Partie na 3 minuty a partie s týdnem na tah měří jinou
-- dovednost; dřív hýbaly stejným číslem. `rating` zůstává pro partie bez spěchu, `rating_clock` je pro hodiny.
-- Stávající hráči začínají na hodinách se svým dosavadním ratingem (ať nikdo nepadá na 1200), počet partií od nuly.
ALTER TABLE players ADD COLUMN rating_clock INTEGER NOT NULL DEFAULT 1200;
ALTER TABLE players ADD COLUMN rated_clock INTEGER NOT NULL DEFAULT 0;
UPDATE players SET rating_clock = rating;

-- Čas na tah uložený na serveru (ms za každý půltah, oddělené mezerou; -1 = neznámý – tahy před touto změnou).
-- Dřív si časy pamatovalo jen zařízení hráče, a to jen své; společné shrnutí tak nemělo co ukázat.
ALTER TABLE games ADD COLUMN move_ms TEXT NOT NULL DEFAULT '';
