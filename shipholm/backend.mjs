// SoundSpace Studio: who may see and change what. The expressions are those of the CREATE
// POLICY statements in supabase/migrations for the tables that came along.
const own = 'auth_uid() = user_id';
const admin = "EXISTS (SELECT 1 FROM user_roles WHERE user_roles.user_id = auth_uid() AND user_roles.role = 'admin')";   // has_role(auth.uid(), 'admin')
const adminWrites = (table) => ['insert', 'update', 'delete'].map((cmd) => ({ table, for: cmd, to: 'authenticated', [cmd === 'insert' ? 'check' : 'using']: admin }));

export const policies = [
  { table: 'user_roles', for: 'select', to: 'authenticated', using: own },
  { table: 'user_roles', for: 'select', to: 'authenticated', using: admin },
  ...adminWrites('user_roles'),

  { table: 'profiles', for: 'select', to: 'authenticated', using: own },
  { table: 'profiles', for: 'update', to: 'authenticated', using: own },

  // drafts: an admin reads them all and writes their own
  { table: 'ai_generations', for: 'select', to: 'authenticated', using: admin },
  { table: 'ai_generations', for: 'insert', to: 'authenticated', check: `${admin} AND ${own}` },
  { table: 'ai_generations', for: 'update', to: 'authenticated', using: `${admin} AND ${own}` },
  { table: 'ai_generations', for: 'delete', to: 'authenticated', using: `${admin} AND ${own}` },

  { table: 'site_settings', for: 'select', using: 'true' },     // which providers are switched on: nothing secret
  ...adminWrites('site_settings'),

  // files: the drafts' sound (ai-gen/, imports/). Read by address – the player fetches a
  // delivered song from here – written by admins.
  { table: 'storage_objects', for: 'select', using: "bucket_id = 'songs'" },
  { table: 'storage_objects', for: 'insert', to: 'authenticated', check: `bucket_id = 'songs' AND ${admin}` },
  { table: 'storage_objects', for: 'update', to: 'authenticated', using: `bucket_id = 'songs' AND ${admin}` },
  { table: 'storage_objects', for: 'delete', to: 'authenticated', using: `bucket_id = 'songs' AND ${admin}` },
];
export const open = [];

export const buckets = [
  { id: 'songs', public: true, file_size_limit: 100e6, allowed_mime_types: ['audio/*', 'image/*'] },
];

export const rpc = {
  // has_role(_user_id uuid, _role app_role): asked by the edge functions before they do anything
  has_role({ _user_id, _role }, { sql }) {
    return Boolean(sql('SELECT 1 FROM user_roles WHERE user_id = ? AND role = ?', _user_id ?? null, _role ?? null)[0]);
  },
};
