-- Upozornění jen hráči mimo aplikaci (0.99).
-- `present_at` = kdy se naposledy ozvala online část aplikace, kterou měl hráč na očích (hlavička x-present;
--   synchronizace dat na pozadí se nepočítá – běží i ve chvíli, kdy hráč aplikaci opouští).
-- `away_at` = kdy zařízení ohlásilo, že aplikaci opustilo (POST /api/away).
-- Hráč je „v aplikaci“, když je present_at čerstvé a novější než away_at.
ALTER TABLE players ADD COLUMN present_at TIMESTAMPTZ;
ALTER TABLE players ADD COLUMN away_at TIMESTAMPTZ;
