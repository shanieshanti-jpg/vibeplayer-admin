
import { useEffect, useMemo, useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import {
  Gamepad2, LogOut, Plus, Search, UploadCloud, Pencil,
  Trash2, Eye, EyeOff, X, Image as ImageIcon, FileArchive,
  CheckCircle2, AlertCircle
} from 'lucide-react';

type Game = {
  id: string;
  title: string;
  description: string | null;
  category: string | null;
  version: string;
  package_name: string | null;
  icon_path: string | null;
  apk_path: string;
  file_size: number | null;
  screenshots: string[] | null;
  changelog: string | null;
  is_published: boolean;
  created_at: string;
};

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
const supabase = url && key ? createClient(url, key) : null;

const empty = {
  title: '',
  description: '',
  category: 'Puzzle',
  version: '1.0.0',
  package_name: '',
  changelog: ''
};

export default function App() {
  const [session, setSession] = useState<any>(null);
  const [games, setGames] = useState<Game[]>([]);
  const [mediaUrls, setMediaUrls] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [query, setQuery] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Game | null>(null);
  const [form, setForm] = useState(empty);
  const [apk, setApk] = useState<File | null>(null);
  const [icon, setIcon] = useState<File | null>(null);
  const [screens, setScreens] = useState<File[]>([]);
  const [saving, setSaving] = useState(false);

  const [iconPreview, setIconPreview] = useState('');
  const [screenPreviews, setScreenPreviews] = useState<string[]>([]);

  useEffect(() => {
    if (!icon) {
      setIconPreview('');
      return;
    }
    const objectUrl = URL.createObjectURL(icon);
    setIconPreview(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [icon]);

  useEffect(() => {
    const urls = screens.map(file => URL.createObjectURL(file));
    setScreenPreviews(urls);
    return () => urls.forEach(u => URL.revokeObjectURL(u));
  }, [screens]);

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: { subscription } } =
      supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (session) loadGames();
    else setLoading(false);
  }, [session]);

  async function loadGames() {
    if (!supabase) return;
    setLoading(true);

    const { data, error } = await supabase
      .from('games')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      setError(error.message);
      setLoading(false);
      return;
    }

    const rows = data || [];
    setGames(rows);

    const paths = Array.from(new Set(
      rows.flatMap(g => [
        ...(g.icon_path ? [g.icon_path] : []),
        ...(g.screenshots || [])
      ])
    ));

    const pairs = await Promise.all(paths.map(async path => {
      const { data: signed } = await supabase!.storage
        .from('game-files')
        .createSignedUrl(path, 3600);
      return [path, signed?.signedUrl || ''] as const;
    }));

    setMediaUrls(Object.fromEntries(pairs));
    setLoading(false);
  }

  async function signIn(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase) return;
    setError('');
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) setError(error.message);
  }

  async function signOut() {
    await supabase?.auth.signOut();
    setGames([]);
    setMediaUrls({});
  }

  function openNew() {
    setEditing(null);
    setForm(empty);
    setApk(null);
    setIcon(null);
    setScreens([]);
    setError('');
    setShowForm(true);
  }

  function openEdit(g: Game) {
    setEditing(g);
    setForm({
      title: g.title,
      description: g.description || '',
      category: g.category || '',
      version: g.version || '',
      package_name: g.package_name || '',
      changelog: g.changelog || ''
    });
    setApk(null);
    setIcon(null);
    setScreens([]);
    setError('');
    setShowForm(true);
  }

  async function upload(file: File, folder: string) {
    if (!supabase) throw new Error('Supabase is not configured');

    const safe = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const path = `${folder}/${crypto.randomUUID()}-${safe}`;

    const { error } = await supabase.storage
      .from('game-files')
      .upload(path, file, {
        upsert: false,
        contentType: file.type || 'application/octet-stream'
      });

    if (error) throw error;
    return path;
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase) return;

    setError('');
    setNotice('');

    if (!form.title.trim()) {
      setError('Please enter the game title.');
      return;
    }
    if (!form.description.trim()) {
      setError('Please enter the game description.');
      return;
    }
    if (!form.category.trim()) {
      setError('Please select a game category.');
      return;
    }
    if (!form.version.trim()) {
      setError('Please enter the game version.');
      return;
    }
    if (!form.package_name.trim()) {
      setError('Please enter the Android package name.');
      return;
    }
    if (!editing && !apk) {
      setError('Please select the APK file.');
      return;
    }
    if (!icon && !editing?.icon_path) {
      setError('Please select the game icon.');
      return;
    }
    if (!screens.length && !(editing?.screenshots?.length)) {
      setError('Please upload at least one game screenshot.');
      return;
    }

    setSaving(true);

    try {
      let apk_path = editing?.apk_path || '';
      let icon_path = editing?.icon_path || null;
      const screenshots = [...(editing?.screenshots || [])];

      if (apk) apk_path = await upload(apk, 'apks');
      if (icon) icon_path = await upload(icon, 'icons');

      for (const file of screens) {
        screenshots.push(await upload(file, 'screenshots'));
      }

      const record = {
        ...form,
        title: form.title.trim(),
        description: form.description.trim(),
        package_name: form.package_name.trim(),
        apk_path,
        icon_path,
        screenshots,
        file_size: apk?.size ?? editing?.file_size ?? null,
        updated_at: new Date().toISOString()
      };

      if (editing) {
        const { error } = await supabase.from('games')
          .update(record).eq('id', editing.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('games')
          .insert({ ...record, is_published: false });
        if (error) throw error;
      }

      setNotice(editing ? 'Game updated successfully.' : 'Game saved as a draft.');
      setShowForm(false);
      await loadGames();
    } catch (err: any) {
      setError(err.message || 'Could not save game.');
    } finally {
      setSaving(false);
    }
  }

  async function toggle(g: Game) {
    if (!supabase) return;

    const { error } = await supabase.from('games')
      .update({
        is_published: !g.is_published,
        updated_at: new Date().toISOString()
      }).eq('id', g.id);

    if (error) setError(error.message);
    else {
      setNotice(g.is_published ? 'Game unpublished.' : 'Game published.');
      loadGames();
    }
  }

  async function remove(g: Game) {
    if (!supabase || !confirm(`Delete "${g.title}"?`)) return;

    const { error } = await supabase.from('games').delete().eq('id', g.id);
    if (error) setError(error.message);
    else {
      setNotice('Game record deleted.');
      loadGames();
    }
  }

  const filtered = useMemo(() =>
    games.filter(g =>
      `${g.title} ${g.category || ''} ${g.package_name || ''}`
        .toLowerCase().includes(query.toLowerCase())
    ), [games, query]);

  const size = (n: number | null) =>
    !n ? '—' : n >= 1024 ** 2
      ? `${(n / 1024 ** 2).toFixed(1)} MB`
      : `${(n / 1024).toFixed(0)} KB`;

  if (!supabase) {
    return (
      <main className="center">
        <div className="login card">
          <Brand />
          <h2>Connect Supabase</h2>
          <p>Configure your Supabase URL and publishable key in Vercel.</p>
        </div>
      </main>
    );
  }

  if (!session) {
    return (
      <main className="center">
        <form className="login card" onSubmit={signIn}>
          <Brand />
          <span className="eyebrow">PRIVATE ADMIN PORTAL</span>
          <h1>Welcome back</h1>
          <p>Sign in to manage VibePlayer games.</p>
          <label>Email address
            <input type="email" value={email}
              onChange={e => setEmail(e.target.value)} required />
          </label>
          <label>Password
            <input type="password" value={password}
              onChange={e => setPassword(e.target.value)} required />
          </label>
          {error && <div className="alert">{error}</div>}
          <button className="primary wide">Sign in</button>
          <small>Authorized administrators only.</small>
        </form>
      </main>
    );
  }

  return (
    <div className="shell">
      <header>
        <Brand />
        <div className="account">
          <span>{session.user.email}</span>
          <button className="ghost" onClick={signOut}>
            <LogOut size={17} /> Log out
          </button>
        </div>
      </header>

      <main className="main">
        <section className="welcome">
          <div>
            <span className="eyebrow">VIBEPLAYER CONTENT CONTROL</span>
            <h1>Game Manager</h1>
            <p>Upload, organize and publish your Android games.</p>
          </div>
          <button className="primary" onClick={openNew}>
            <Plus size={18} /> Add a game
          </button>
        </section>

        {error && <div className="alert"><AlertCircle size={17}/>{error}</div>}
        {notice && <div className="success"><CheckCircle2 size={17}/>{notice}</div>}

        <section className="stats">
          <div className="stat"><span>Total games</span><strong>{games.length}</strong></div>
          <div className="stat"><span>Published</span><strong>{games.filter(g => g.is_published).length}</strong></div>
          <div className="stat"><span>Drafts</span><strong>{games.filter(g => !g.is_published).length}</strong></div>
        </section>

        <div className="toolbar">
          <div className="search">
            <Search size={18}/>
            <input placeholder="Search games..." value={query}
              onChange={e => setQuery(e.target.value)} />
          </div>
          <span>{filtered.length} games</span>
        </div>

        {loading ? <div className="empty">Loading catalogue…</div> :
          filtered.length === 0 ?
          <div className="empty">
            <Gamepad2 size={38}/>
            <h3>{games.length ? 'No matching games' : 'Your catalogue is empty'}</h3>
            <p>Add your first APK. New games are saved as drafts until published.</p>
            <button className="primary" onClick={openNew}>
              <Plus size={17}/> Add your first game
            </button>
          </div> :
          <div className="game-list">
            {filtered.map(g => (
              <article className="game" key={g.id}>
                <div className="game-icon">
                  {g.icon_path && mediaUrls[g.icon_path] ?
                    <img src={mediaUrls[g.icon_path]} alt={`${g.title} icon`} /> :
                    <Gamepad2 size={26}/>}
                </div>
                <div className="game-info">
                  <div className="game-title">
                    {g.title}
                    <span className={g.is_published ? 'published' : 'draft'}>
                      {g.is_published ? 'Published' : 'Draft'}
                    </span>
                  </div>
                  <p>{g.category || 'Uncategorised'} · v{g.version} · {size(g.file_size)}</p>
                  {g.package_name && <small>{g.package_name}</small>}
                </div>
                <div className="actions">
                  <button className="icon-btn" onClick={() => openEdit(g)}>
                    <Pencil size={17}/>
                  </button>
                  <button className="icon-btn" onClick={() => toggle(g)}>
                    {g.is_published ? <EyeOff size={17}/> : <Eye size={17}/>}
                  </button>
                  <button className="icon-btn danger" onClick={() => remove(g)}>
                    <Trash2 size={17}/>
                  </button>
                </div>
              </article>
            ))}
          </div>
        }

        <footer>VibePlayer · Private Game Manager</footer>
      </main>

      {showForm && (
        <div className="modal-backdrop">
          <form className="modal" onSubmit={save}>
            <div className="modal-head">
              <div>
                <span className="eyebrow">{editing ? 'UPDATE LISTING' : 'NEW LISTING'}</span>
                <h2>{editing ? 'Edit game' : 'Add a game'}</h2>
              </div>
              <button type="button" className="icon-btn"
                onClick={() => setShowForm(false)}><X/></button>
            </div>

            <div className="form-grid">
              <label className="full">Game title *
                <input value={form.title}
                  onChange={e => setForm({...form, title:e.target.value})} required />
              </label>

              <label className="full">Description *
                <textarea rows={3} value={form.description}
                  onChange={e => setForm({...form, description:e.target.value})} required />
              </label>

              <label>Category *
                <select value={form.category}
                  onChange={e => setForm({...form, category:e.target.value})} required>
                  <option value="">Select category</option>
                  {['Puzzle','Action','Adventure','Arcade','Racing','Casual','Other']
                    .map(x => <option key={x}>{x}</option>)}
                </select>
              </label>

              <label>Version *
                <input value={form.version}
                  onChange={e => setForm({...form, version:e.target.value})} required />
              </label>

              <label className="full">Android package name *
                <input placeholder="com.example.mygame" value={form.package_name}
                  onChange={e => setForm({...form, package_name:e.target.value})} required />
              </label>

              <label className="full upload">
                <FileArchive size={19}/> APK file *
                <input type="file" accept=".apk"
                  onChange={e => setApk(e.target.files?.[0] || null)}
                  required={!editing}/>
                {apk && <small>{apk.name} · {size(apk.size)}</small>}
                {editing && !apk && <small>Existing APK will be kept.</small>}
              </label>

              <label className="full upload">
                <ImageIcon size={19}/> Game icon *
                <input type="file" accept="image/*"
                  onChange={e => setIcon(e.target.files?.[0] || null)}/>
                {iconPreview && <img className="upload-preview icon-preview"
                  src={iconPreview} alt="New game icon preview"/>}
                {!iconPreview && editing?.icon_path && mediaUrls[editing.icon_path] &&
                  <img className="upload-preview icon-preview"
                    src={mediaUrls[editing.icon_path]} alt="Current game icon"/>}
                {icon && <small>{icon.name}</small>}
              </label>

              <div className="full upload">
                <label>
                  <ImageIcon size={19}/> Screenshots *
                  <input type="file" accept="image/*" multiple
                    onChange={e => setScreens(Array.from(e.target.files || []))}/>
                </label>

                <div className="preview-grid">
                  {editing?.screenshots?.filter(path => mediaUrls[path]).map(path => (
                    <img key={path} className="upload-preview"
                      src={mediaUrls[path]} alt="Previously uploaded screenshot"/>
                  ))}
                  {screenPreviews.map((src, i) => (
                    <img key={i} className="upload-preview"
                      src={src} alt={`New screenshot ${i + 1}`}/>
                  ))}
                </div>

                {screens.length > 0 &&
                  <small>{screens.length} new screenshot(s) selected.</small>}
                {editing?.screenshots?.length ? 
                  <small>Existing screenshots will be kept.</small> : null}
              </div>

              <label className="full">What's new / changelog (optional)
                <textarea rows={2} value={form.changelog}
                  onChange={e => setForm({...form, changelog:e.target.value})}/>
              </label>
            </div>

            <div className="form-note">
              Fields marked * are required. New listings are saved as drafts.
              Existing uploaded files are kept when editing.
            </div>

            <div className="modal-actions">
              <button type="button" className="secondary"
                onClick={() => setShowForm(false)}>Cancel</button>
              <button className="primary" disabled={saving}>
                <UploadCloud size={17}/> {saving ? 'Saving…' : 'Save game'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

function Brand() {
  return (
    <div className="brand">
      <div className="brand-mark"><Gamepad2 size={23}/></div>
      <div><strong>VibePlayer</strong><small>GAME MANAGER</small></div>
    </div>
  );
}
