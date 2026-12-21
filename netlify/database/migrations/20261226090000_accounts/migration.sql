-- Účet: přihlášení jménem a heslem z libovolného zařízení (nepovinné – hráč bez účtu funguje jako dřív).
-- Jméno, heslo a záchranný kód patří k existujícímu hráči, takže si hráč zakládáním účtu zachová všechna data.
-- Heslo je uložené jen jako otisk scrypt (sůl + parametry v textu), záchranný kód jen jako otisk SHA-256.
ALTER TABLE players ADD COLUMN login TEXT;
ALTER TABLE players ADD COLUMN pw_hash TEXT;
ALTER TABLE players ADD COLUMN recovery_hash TEXT;
ALTER TABLE players ADD COLUMN pw_changed_at TIMESTAMPTZ;
-- jméno je jedinečné (hráči bez účtu mají NULL, těch může být libovolně)
CREATE UNIQUE INDEX players_login_idx ON players (login);

-- Neúspěšné pokusy o přihlášení / obnovu hesla (limit proti hádání hesla).
-- `key` je otisk jména nebo adresy, ne jméno či adresa samy. Staré řádky funkce průběžně maže.
CREATE TABLE auth_attempts (
  kind TEXT NOT NULL,
  key TEXT NOT NULL,
  at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX auth_attempts_idx ON auth_attempts (kind, key, at);
