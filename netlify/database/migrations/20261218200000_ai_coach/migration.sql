-- AI trenér: počítadlo dotazů na hráče a den (ochrana proti zneužití a nečekaným nákladům)
CREATE TABLE ai_usage (
  player_id UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  day DATE NOT NULL DEFAULT CURRENT_DATE,
  count INT NOT NULL DEFAULT 0,
  PRIMARY KEY (player_id, day)
);
CREATE INDEX ai_usage_day_idx ON ai_usage (day);
