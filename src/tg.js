const enc = new TextEncoder();
const hmac = async (key, data) => { const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']); return new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(data))); };
export const tu = u => ({ id: u.id, name: [u.first_name, u.last_name].filter(Boolean).join(' ').slice(0, 14) || 'Mehmon', username: u.username, lang: u.language_code });
export async function check(init, token) {
  try {
    const p = new URLSearchParams(init), h = p.get('hash'); if (!h) return null; p.delete('hash');
    const s = [...p.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => k + '=' + v).join('\n');
    const sig = [...await hmac(await hmac(enc.encode('WebAppData'), token), s)].map(b => b.toString(16).padStart(2, '0')).join('');
    if (sig !== h || Date.now() / 1000 - (+p.get('auth_date') || 0) > 604800) return null;
    return { u: JSON.parse(p.get('user')), sp: p.get('start_param') || '' };
  } catch { return null; }
}
