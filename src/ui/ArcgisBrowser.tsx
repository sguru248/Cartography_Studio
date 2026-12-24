import { useEffect, useState } from 'react';
import { authSettings, callbackUrl, canSignIn, cleanPortal, saveAuthSettings } from '../esri/auth';
import { ATLAS, ATLAS_GROUP } from '../esri/catalog';
import { access, getJson, itemPage, itemThumb, ONLINE, plainQuery, portalUrl, search, type Item } from '../esri/portal';
import type { LiveJson, WebMapPlan } from '../esri/webmap';
import { Dialog, Icon, Select } from './bits';
import { store, useStore } from './store';

type Scope = 'public' | 'atlas' | 'mine' | 'groups';
const KIND = { layers: '(type:"Feature Service" OR type:"Feature Collection")', maps: '(type:"Web Map" -type:"Web Mapping Application")' };
const strip = (s?: string) => (s ?? '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

/** Search for layers and web maps, with a shelf of ready-to-use ones. */
export function ArcgisBrowser() {
  const s = useStore(); const user = s.ui.user; const [scope, setScope] = useState<Scope>('public'); const [kind, setKind] = useState<'layers' | 'maps'>('layers'); const [q, setQ] = useState(''); const [group, setGroup] = useState(''); const [groups, setGroups] = useState<{ id: string; title: string }[] | null>(null);
  const [res, setRes] = useState<{ items: Item[]; total: number; next: number } | null>(null); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false); const [again, setAgain] = useState(0); const [shelf, setShelf] = useState<Record<string, string>>({});
  const own = scope === 'mine' || scope === 'groups'; const showShelf = scope === 'atlas' && !q.trim() && kind === 'layers'; const text = plainQuery(q); const ready = scope === 'mine' || (scope === 'groups' ? !!group : scope === 'atlas' ? !showShelf : text.length > 1);
  const ask = (start = 1, signal?: AbortSignal) => {
    const where = scope === 'mine' ? `owner:"${user?.username}"` : scope === 'groups' ? `group:${group}` : scope === 'atlas' ? `group:${ATLAS_GROUP}` : 'access:public';
    return search([text && `(${text})`, KIND[kind], where].filter(Boolean).join(' AND '), { start, num: 20, signal, own, portal: scope === 'atlas' ? ONLINE : undefined, sort: text ? undefined : own ? 'modified' : 'numviews' });
  };
  useEffect(() => { setRes(null); setErr(''); if (!ready || (own && !user)) { setBusy(false); return; } const c = new AbortController(); setBusy(true); const t = setTimeout(() => ask(1, c.signal).then(r => !c.signal.aborted && setRes(r)).catch(e => { if (!c.signal.aborted) setErr(e.message); }).finally(() => !c.signal.aborted && setBusy(false)), 400); return () => { clearTimeout(t); c.abort(); }; }, [text, kind, scope, group, user?.username, again]);
  useEffect(() => { if (!showShelf || Object.keys(shelf).length) return; let on = true; search(ATLAS.map(a => `id:${a.id}`).join(' OR '), { num: 30, portal: ONLINE }).then(r => on && setShelf(Object.fromEntries(r.items.map(i => [i.id, itemThumb(i, ONLINE) ?? ''])))).catch(() => {}); return () => { on = false; }; }, [showShelf]);
  useEffect(() => { if (scope !== 'groups' || !user || groups) return; let on = true; getJson(`${portalUrl()}/sharing/rest/community/users/${encodeURIComponent(user.username)}`, {}, { own: true }).then(r => { if (!on) return; const g = (r.data.groups ?? []).map((x: any) => ({ id: x.id, title: x.title })); setGroups(g); setGroup(g[0]?.id ?? ''); }).catch(e => on && setErr(e.message)); return () => { on = false; }; }, [scope, user, groups]);
  const more = async () => { if (!res || res.next < 1) return; setBusy(true); try { const r = await ask(res.next); setRes({ items: [...res.items, ...r.items], total: r.total, next: r.next }); } catch (e: any) { store.toast(e.message, 'error'); } finally { setBusy(false); } };
  const open = (id: string, title: string) => store.openFromPortal(id, title);
  return <div className="arcgis">
    <div className="chips" role="group" aria-label="Where to look">{([['public', 'Public'], ['atlas', 'Living Atlas'], ['mine', 'My content'], ['groups', 'My groups']] as const).map(([id, n]) => <button key={id} type="button" aria-pressed={scope === id} onClick={() => setScope(id)}>{n}</button>)}</div>
    {own && !user ? <SignInPrompt why="see your own layers and maps" /> : <>
      <div className="searchrow"><input type="search" aria-label="Search ArcGIS" placeholder="Search, for example rivers" value={q} onChange={e => setQ(e.target.value)} /><select aria-label="Kind of item" value={kind} onChange={e => setKind(e.target.value as any)}><option value="layers">Layers</option><option value="maps">Web maps</option></select></div>
      {scope === 'groups' && groups && (groups.length ? <Select label="Group" value={group} options={groups.map(g => ({ id: g.id, name: g.title }))} onChange={setGroup} /> : <p className="hint">Your account is not in any groups.</p>)}
      {s.ui.busy && <p className="hint" role="status">{s.ui.busy}</p>}
      {showShelf && <ul className="results">{ATLAS.map(a => <li key={a.id}><button type="button" disabled={!!s.ui.busy} onClick={() => open(a.id, a.title)}><span className="pic">{shelf[a.id] && <img src={shelf[a.id]} alt="" />}</span><span><b>{a.title}</b><small>{a.note}</small></span></button></li>)}</ul>}
      {scope === 'atlas' && <p className="hint">Living Atlas layers come from Esri and its partners. Esri does not allow commercial use without its agreement, and asks for credit.</p>}
      {err ? <div className="note flat" role="alert"><p>{err}</p><button type="button" onClick={() => setAgain(again + 1)}>Try again</button></div> : res ? res.items.length ? <>
        <ul className="results">{res.items.map(i => <li key={i.id}><button type="button" disabled={!!s.ui.busy} title={strip(i.snippet)} onClick={() => open(i.id, i.title)}><span className="pic">{itemThumb(i, scope === 'atlas' ? ONLINE : undefined) && <img src={itemThumb(i, scope === 'atlas' ? ONLINE : undefined)!} alt="" loading="lazy" />}</span><span><b>{i.title}</b><small>{i.type} by {i.owner}{i.access !== 'public' ? ', not public' : ''}</small></span></button><a className="icon" href={itemPage(i.id, scope === 'atlas' ? ONLINE : portalUrl())} target="_blank" rel="noreferrer" aria-label={`Item page for ${i.title}`} title="Item page"><Icon n="link" s={15} /></a></li>)}</ul>
        <p className="hint">{res.items.length} of {res.total.toLocaleString('en')}. A copy of up to 20,000 features is loaded per layer.</p>{res.next > 0 && <button type="button" className="wide-btn" disabled={busy} onClick={more}>{busy ? 'Loading' : 'Show more'}</button>}
      </> : <p className="hint">Nothing found. Try fewer or different words.</p> : busy ? <p className="hint" role="status">Searching</p> : scope === 'public' ? <p className="hint">Type a word to search everything shared publicly on ArcGIS Online. You do not need an account.</p> : null}
    </>}
  </div>;
}

export function SignInPrompt({ why }: { why: string }) {
  const [busy, setBusy] = useState(false); useStore();
  return canSignIn() ? <div className="stackcol"><p>Sign in with ArcGIS to {why}. Esri’s own window opens, and this app never sees your password.</p><button type="button" className="primary" disabled={busy} onClick={async () => { setBusy(true); await store.signIn(); setBusy(false); }}>{busy ? 'Waiting for ArcGIS' : 'Sign in with ArcGIS'}</button></div>
    : <div className="stackcol"><p>To {why}, sign-in needs a client ID from an ArcGIS account. This is a one-time setup.</p><button type="button" className="primary" onClick={() => store.setUi({ account: true })}>Set up sign-in</button></div>;
}

/** Sign-in settings and the signed-in account. */
export function AccountDialog({ onClose }: { onClose: () => void }) {
  const s = useStore(); const now = authSettings(); const [id, setId] = useState(now.clientId); const [portal, setPortal] = useState(now.portal); const [err, setErr] = useState('');
  const save = async (e: React.FormEvent) => { e.preventDefault(); try { const p = cleanPortal(portal || ONLINE); if (s.ui.user) await store.signOut(); saveAuthSettings({ clientId: id.trim(), portal: p }); setPortal(p); setErr(''); store.toast('Sign-in is set up.'); store.setUi({}); } catch (x: any) { setErr(x.message); } };
  return <Dialog title="ArcGIS account" onClose={onClose}>
    {s.ui.user ? <div className="stackcol"><p>Signed in as <strong>{s.ui.user.name}</strong> ({s.ui.user.username}) at {access.session?.portal.replace('https://', '')}.</p><button type="button" onClick={() => store.signOut()}>Sign out</button></div> : canSignIn() && <SignInPrompt why="open your own content and save maps" />}
    <details open={!canSignIn()}><summary>Sign-in settings</summary><form className="stackcol" onSubmit={save}>
      <ol><li>In ArcGIS, open Content, New item, Developer credentials, and choose OAuth 2.0.</li><li>Add these two redirect addresses:<br /><code>{location.origin}</code><br /><code>{callbackUrl()}</code></li><li>Copy the client ID here. Never enter or share the client secret.</li></ol>
      <label htmlFor="cid">Client ID</label><input id="cid" type="text" autoComplete="off" spellCheck={false} value={id} onChange={e => setId(e.target.value)} />
      <label htmlFor="portal">ArcGIS address</label><input id="portal" type="text" value={portal} onChange={e => setPortal(e.target.value)} /><p className="hint">Use your own address for ArcGIS Enterprise, for example https://gis.example.com/portal.</p>
      {err && <p role="alert" className="bad">{err}</p>}<div className="actions"><button type="submit" className="primary" disabled={!id.trim()}>Save settings</button>{localStorage.getItem('arcgis-signin') && <button type="button" onClick={() => { saveAuthSettings(null); setId(authSettings().clientId); setPortal(authSettings().portal); store.setUi({}); }}>Remove settings</button>}</div></form></details>
  </Dialog>;
}

/** Everything the web map needs, taken from the map that is on screen. */
function liveJson(id: string): LiveJson | undefined {
  const v = store.engine?.live.get(id); if (!v) return undefined; const j = (x: any) => x?.toJSON?.();
  return { plan: v.plan, renderer: j(v.main.renderer), under: j(v.under?.renderer), mask: j(v.mask?.renderer), reduction: j(v.main.featureReduction), labels: v.labels?.labelingInfo?.map(j) };
}
export function SaveWebMap() {
  const s = useStore(); const p = s.project; const [title, setTitle] = useState(p.title); const [summary, setSummary] = useState('Styled in Cartography Studio.'); const [tags, setTags] = useState('Cartography Studio'); const [plan, setPlan] = useState<WebMapPlan | null>(null); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false); const [done, setDone] = useState<{ url: string; title: string } | null>(null);
  useEffect(() => { let on = true; setPlan(null); import('../esri/webmap').then(m => { if (on) setPlan(m.buildWebMap(p, liveJson, s.getData, store.engine?.view.extent?.toJSON())); }).catch(e => on && setErr(e.message)); return () => { on = false; }; }, [p]);
  if (!s.ui.user) return <SignInPrompt why="save this as a web map in your content" />;
  if (done) return <div className="stackcol" role="status"><h3>Saved</h3><p>“{done.title}” is in your ArcGIS content. Only you can see it until you share it there.</p><div className="actions"><a href={done.url} target="_blank" rel="noreferrer">Open in Map Viewer <Icon n="link" s={13} /></a><button type="button" onClick={() => setDone(null)}>Save another copy</button></div></div>;
  const mb = plan ? plan.size / 1e6 : 0; const big = plan?.big; const save = async () => { if (!plan) return; setBusy(true); setErr(''); try { const { saveWebMap } = await import('../esri/webmap'); const r = await saveWebMap(plan, { title: title.trim(), summary: summary.trim(), tags: tags.trim() }); setDone({ url: r.url, title: title.trim() }); } catch (e: any) { setErr(e.message); } finally { setBusy(false); } };
  return <form className="stackcol" onSubmit={e => { e.preventDefault(); save(); }}><p>This creates one new, private web map in the content of <strong>{s.ui.user.username}</strong>. Nothing you already have is changed or shared.</p>
    <label htmlFor="wt">Title</label><input id="wt" type="text" value={title} onChange={e => setTitle(e.target.value)} /><label htmlFor="ws">Summary</label><input id="ws" type="text" value={summary} onChange={e => setSummary(e.target.value)} /><label htmlFor="wg">Tags, separated by commas</label><input id="wg" type="text" value={tags} onChange={e => setTags(e.target.value)} />
    {plan ? <><h3>What is saved</h3><ul>{plan.linked.length > 0 && <li>Linked to the original service: {plan.linked.join(', ')}</li>}{plan.embedded.length > 0 && <li>Copied into the web map, {mb < 0.1 ? 'under 0.1' : mb.toFixed(1)} MB in all: {plan.embedded.join(', ')}</li>}{plan.notes.map(n => <li key={n}>{n}</li>)}</ul></> : !err && <p className="hint">Preparing the map</p>}
    {big && <p className="note flat" role="alert">{big}</p>}{err && <p className="bad" role="alert">{err}</p>}
    <button type="submit" className="primary" disabled={busy || !plan || !!big || !title.trim()}>{busy ? 'Saving' : 'Save new web map'}</button></form>;
}
