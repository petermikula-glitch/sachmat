-- Avatar hráče (0.72): krátký klíč obrázku z pevného seznamu v aplikaci (src/lib/faces.ts AVATARS);
-- NULL = hráč si nevybral. Server hlídá jen tvar (malá písmena, nejvýš 20 znaků), seznam drží klient.
ALTER TABLE players ADD COLUMN avatar TEXT;
