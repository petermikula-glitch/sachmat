-- Měření obtížnosti strategických úloh „Nejlepší plán“ (0.66). Dřív byla obtížnost jen odhad podle úrovně úlohy.
-- Aplikace posílá první pokus hráče (úloha, správně / špatně, pásmo síly hráče) a z těchto součtů se obtížnost počítá.
-- Ukládají se jen součty po pásmech; plan_seen hlídá, aby každý hráč přispěl k úloze nejvýš jednou.
CREATE TABLE plan_stats (
  puzzle_id TEXT NOT NULL,
  band INTEGER NOT NULL,
  ok INTEGER NOT NULL DEFAULT 0,
  total INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (puzzle_id, band)
);
CREATE TABLE plan_seen (
  player_id UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  puzzle_id TEXT NOT NULL,
  PRIMARY KEY (player_id, puzzle_id)
);
