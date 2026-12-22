-- Přátelská partie a omezení opakovaných nabídek remízy (0.55).
-- Jen nové sloupce; stávající řádky i starší kód funkce fungují dál beze změny.

-- přátelská partie: hraje se normálně a počítá se do vzájemného skóre, rating ale nemění
ALTER TABLE games ADD COLUMN friendly BOOLEAN NOT NULL DEFAULT FALSE;
-- při kolikátém půltahu hráč naposledy nabídl remízu (NULL = ještě nenabídl) – další nabídka až po 10 půltazích
ALTER TABLE games ADD COLUMN draw_ply_w INTEGER;
ALTER TABLE games ADD COLUMN draw_ply_b INTEGER;
