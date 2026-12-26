-- Seznam „Všichni hráči“ (0.96): každý registrovaný hráč je v něm vidět (přezdívka, rating, avatar, je-li online)
-- a jde vyzvat. Kdo nechce, vypne si to (POST /api/player/listed) – pak ho vidí jen ti, se kterými už hrál.
ALTER TABLE players ADD COLUMN listed BOOLEAN NOT NULL DEFAULT TRUE;
