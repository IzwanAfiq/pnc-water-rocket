// Visitor count for the intro screens.
//  - Inside a Claude artifact: one record per signed-in visitor in the artifact's database.
//  - On your own website (https): the free Abacus counter, counted once per browser.
//  - Opened as a local file: no count is shown.
const COUNTER = 'https://abacus.jasoncameron.dev';
const KEY = 'pncrobotics-waterrocket/visitors';

async function fromClaude() {
  const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
  if (!db) return null;
  const id = await user?.id();
  if (id) {
    const me = db.doc('visitors/' + id);
    try { if (!(await me.get()).exists) await me.set({ seen: true }); } catch { /* view-only visitors cannot write */ }
  }
  const all = await db.collection('visitors').limit(1000).get();
  return all.size >= 1000 ? '1000+' : all.size || null;
}
async function fromWeb() {
  let seen = false;
  try { seen = !!localStorage.getItem('pncwr-counted'); } catch {}
  const res = await fetch(`${COUNTER}/${seen ? 'get' : 'hit'}/${KEY}`);
  if (!res.ok) return null;
  const { value } = await res.json();
  try { localStorage.setItem('pncwr-counted', '1'); } catch {}
  return Number.isFinite(value) ? value : null;
}
export const countVisitor = () =>
  (window.claude?.use ? fromClaude() : location.protocol === 'https:' ? fromWeb() : Promise.resolve(null)).catch(() => null);
