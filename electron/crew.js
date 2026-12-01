// The crew's link to Claude, on the Mac side. The user's API key is encrypted with Electron's
// safeStorage (protected by the macOS Keychain) and kept in <Plumb folder>/Settings/crew-key.bin.
// The key never goes to the web page: the page can only ask whether a key is set, save or remove one,
// and send a Messages API request, which this module sends with the key added.
const API_URL = 'https://api.anthropic.com/v1/messages';
const API_VERSION = '2023-06-01';
const MODELS = ['claude-sonnet-5-5', 'claude-opus-5-5', 'claude-haiku-5-5'];
const KEY_FILE = 'crew-key.bin';
const TIMEOUT_MS = 180000;

function makeCrewBridge({ safeStorage, fs, path, dir, fetch: doFetch = globalThis.fetch }) {
  const file = path.join(dir, KEY_FILE);
  const readKey = () => {
    try { return safeStorage.decryptString(fs.readFileSync(file)); } catch (e) { return null; }
  };
  return {
    status() {
      return { encryption: safeStorage.isEncryptionAvailable(), set: fs.existsSync(file) && !!readKey() };
    },
    setKey(key) {
      const k = String(key || '').trim();
      if (!k.startsWith('sk-ant-')) return { ok: false, error: 'That doesn’t look like a Claude API key. Keys start with “sk-ant-”.' };
      if (k.startsWith('sk-ant-admin')) return { ok: false, error: 'That’s an Admin key. The crew needs a regular API key from the API keys page.' };
      if (k.length < 30 || /\s/.test(k)) return { ok: false, error: 'That key looks incomplete. Copy the whole key from the Claude Console and paste it again.' };
      try {
        if (!safeStorage.isEncryptionAvailable()) return { ok: false, error: 'This Mac can’t encrypt the key right now, so it wasn’t saved.' };
        const blob = safeStorage.encryptString(k);
        fs.mkdirSync(dir, { recursive: true });
        const tmp = file + '.tmp'; fs.writeFileSync(tmp, blob, { mode: 0o600 }); fs.renameSync(tmp, file);
      } catch (e) {
        return { ok: false, error: `The key couldn’t be stored securely: ${e.message}. If macOS asked about Keychain access, choose Allow and try again.` };
      }
      return { ok: true };
    },
    clearKey() { try { fs.unlinkSync(file); } catch (e) { /* already gone */ } return { ok: true }; },
    // body: a Messages API request. Only the fields the crew needs are passed on.
    async request(body) {
      const key = readKey();
      if (!key) return { ok: false, status: 0, error: 'No Claude API key is saved. Add one in Crew settings.' };
      if (!body || !MODELS.includes(body.model)) return { ok: false, status: 0, error: `Unknown model “${body && body.model}”.` };
      if (!Array.isArray(body.messages) || !body.messages.length) return { ok: false, status: 0, error: 'The request has no messages.' };
      const send = { model: body.model, max_tokens: Math.min(Number(body.max_tokens) || 4096, 16000), messages: body.messages };
      if (body.system) send.system = body.system;
      if (Array.isArray(body.tools)) send.tools = body.tools;
      if (body.tool_choice) send.tool_choice = body.tool_choice;
      // thinking: adaptive only (the 5.5 models refuse a manual budget); "summarized" makes the summary readable
      if (body.thinking && body.thinking.type === 'adaptive') send.thinking = { type: 'adaptive', ...(['summarized', 'omitted'].includes(body.thinking.display) ? { display: body.thinking.display } : {}) };
      if (body.output_config && ['low', 'medium', 'high'].includes(body.output_config.effort)) send.output_config = { effort: body.output_config.effort };
      const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
      try {
        const res = await doFetch(API_URL, {
          method: 'POST', signal: ctl.signal,
          headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': API_VERSION },
          body: JSON.stringify(send),
        });
        let json = null; try { json = await res.json(); } catch (e) { /* not JSON */ }
        if (!res.ok) return { ok: false, status: res.status, error: (json && json.error && json.error.message) || `Claude returned an error (${res.status}).` };
        return { ok: true, status: res.status, body: json };
      } catch (e) {
        return { ok: false, status: 0, error: e.name === 'AbortError' ? 'Claude took too long to answer.' : `Couldn’t reach Claude: ${e.message}` };
      } finally { clearTimeout(timer); }
    },
  };
}

module.exports = { makeCrewBridge, API_URL, MODELS };
