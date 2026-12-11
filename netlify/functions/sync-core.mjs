// Synchronisation des parties entre appareils (logique du serveur, testable sans Netlify).
// Chaque partie liée a un identifiant secret (syncId) ; le serveur garde la dernière version et un
// numéro de révision. Un appareil n'écrit que s'il part de la dernière révision, sinon il reçoit la
// version en ligne (409) et fusionne ses changements avant de réessayer.
const ID = /^[a-z0-9]{12,48}$/;
const MAX_BODY = 256 * 1024;

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

export async function handleSync(req, store) {
  const url = new URL(req.url);
  if (req.method === 'GET') {
    const id = url.searchParams.get('id') || '';
    const device = url.searchParams.get('device') || '';
    if (!ID.test(id) || !ID.test(device)) return json({ error: 'bad id' }, 400);
    const cur = await store.getWithMetadata(id, { type: 'json' });
    if (!cur || !cur.data) return json({ rev: 0, save: null, devices: 1 });
    let devices = cur.data.devices || [];
    if (!devices.includes(device)) {
      // nouvel appareil lié à cette partie (une seule écriture par appareil)
      devices = [...devices, device].slice(-20);
      await store.setJSON(id, { ...cur.data, devices }, { onlyIfMatch: cur.etag });
    }
    return json({ rev: cur.data.rev, save: cur.data.save, devices: devices.length });
  }
  if (req.method === 'POST') {
    const text = await req.text();
    if (text.length > MAX_BODY) return json({ error: 'too big' }, 413);
    let body;
    try {
      body = JSON.parse(text);
    } catch (e) {
      return json({ error: 'bad json' }, 400);
    }
    const { id, device, rev, save } = body || {};
    if (!ID.test(id || '') || !ID.test(device || '') || !Number.isInteger(rev) || !save || typeof save !== 'object') return json({ error: 'bad request' }, 400);
    const cur = await store.getWithMetadata(id, { type: 'json' });
    const curRev = (cur && cur.data && cur.data.rev) || 0;
    const devices0 = (cur && cur.data && cur.data.devices) || [];
    if (rev !== curRev) return json({ conflict: true, rev: curRev, save: cur.data.save, devices: devices0.length }, 409);
    const devices = devices0.includes(device) ? devices0 : [...devices0, device].slice(-20);
    const next = { rev: curRev + 1, save, devices, t: Date.now() };
    const res = await store.setJSON(id, next, cur ? { onlyIfMatch: cur.etag } : { onlyIfNew: true });
    if (res && res.modified === false) {
      // un autre appareil a écrit en même temps : on renvoie sa version
      const again = await store.getWithMetadata(id, { type: 'json' });
      return json({ conflict: true, rev: again.data.rev, save: again.data.save, devices: (again.data.devices || []).length }, 409);
    }
    return json({ rev: next.rev, devices: devices.length });
  }
  return json({ error: 'method' }, 405);
}
