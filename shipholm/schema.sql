-- SoundSpace Studio: who may make music here, and the drafts they made. The catalogue of
-- finished songs is not here – it lives in the player app and is reached through its /mcp.
-- Written from supabase/migrations as the tables are now; policies are in backend.mjs.

CREATE TABLE user_roles (
  id UUID NOT NULL DEFAULT (gen_random_uuid()) PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'business' CHECK (role IN ('admin', 'business')),
  UNIQUE (user_id, role)
);
CREATE TABLE profiles (
  id UUID NOT NULL DEFAULT (gen_random_uuid()) PRIMARY KEY,
  user_id UUID NOT NULL UNIQUE REFERENCES auth_users(id) ON DELETE CASCADE,
  business_name TEXT,          -- the artist name a new song gets
  display_name TEXT,
  avatar_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT (now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT (now())
);
-- One row per piece of music made here. song_id is the song's id in the catalogue (the player
-- app) once it was delivered there – another app's table, so no foreign key.
CREATE TABLE ai_generations (
  id UUID NOT NULL DEFAULT (gen_random_uuid()) PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  provider TEXT NOT NULL,
  prompt TEXT NOT NULL,
  genre TEXT,
  mood TEXT,
  lyrics TEXT,
  duration INTEGER NOT NULL,
  audio_url TEXT,
  saved_to_library BOOLEAN DEFAULT 0,
  song_id UUID,
  created_at TIMESTAMPTZ DEFAULT (now())
);
CREATE INDEX ai_generations_user ON ai_generations (user_id);
CREATE INDEX ai_generations_created ON ai_generations (created_at);
CREATE TABLE site_settings (
  id UUID NOT NULL DEFAULT (gen_random_uuid()) PRIMARY KEY,
  key TEXT NOT NULL UNIQUE,
  value JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT (now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT (now())
);

CREATE TRIGGER profiles_updated_at AFTER UPDATE ON profiles FOR EACH ROW
BEGIN UPDATE profiles SET updated_at = now() WHERE id = NEW.id AND updated_at = OLD.updated_at; END;
CREATE TRIGGER site_settings_updated_at AFTER UPDATE ON site_settings FOR EACH ROW
BEGIN UPDATE site_settings SET updated_at = now() WHERE id = NEW.id AND updated_at = OLD.updated_at; END;

-- A new account gets a profile and the role that may do nothing here: making music is for
-- admins (a row in user_roles with role 'admin'). Sign-up is closed with SIGNUP=off anyway.
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth_users FOR EACH ROW
BEGIN
  INSERT INTO profiles (user_id) VALUES (NEW.id);
  INSERT INTO user_roles (user_id, role) VALUES (NEW.id, 'business');
END;
