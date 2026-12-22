-- Společné shrnutí partie (0.56): každý hráč po rozboru na svém zařízení pošle přesnost, počty chyb a své
-- klíčové momenty; oba pak vidí obě strany. Jen nové sloupce (JSON jako text), stávající řádky se nemění.
ALTER TABLE games ADD COLUMN review_w TEXT;
ALTER TABLE games ADD COLUMN review_b TEXT;
