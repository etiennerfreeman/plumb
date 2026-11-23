// What crew work costs on the user's own API key. USD per million tokens, from Anthropic's pricing
// (checked 2026-11-23). Cache reads and writes are priced at the usual 0.1× and 1.25× of input.
// Haiku 5.5 has a higher rate when a prompt is over 100K tokens.
export const MODELS = {
  'claude-sonnet-5-5': { name: 'Sonnet 5.5', input: 2, output: 10, note: 'Recommended' },
  'claude-opus-5-5': { name: 'Opus 5.5', input: 4, output: 20, note: 'Most capable' },
  'claude-haiku-5-5': { name: 'Haiku 5.5', input: 0.1, output: 0.5, long: { over: 100000, input: 0.5, output: 2.5 }, note: 'Cheapest' },
};
export const DEFAULT_MODEL = 'claude-sonnet-5-5';
export const DEFAULT_CAP = 2;

// usage: the Messages API usage block
export function costOf(model, usage = {}) {
  const m = MODELS[model]; if (!m) return null;
  const input = usage.input_tokens || 0, output = usage.output_tokens || 0;
  const cacheRead = usage.cache_read_input_tokens || 0, cacheWrite = usage.cache_creation_input_tokens || 0;
  const long = m.long && input + cacheRead + cacheWrite > m.long.over;
  const inR = long ? m.long.input : m.input, outR = long ? m.long.output : m.output;
  const usd = (input * inR + cacheRead * inR * 0.1 + cacheWrite * inR * 1.25 + output * outR) / 1e6;
  return { model, input, output, cacheRead, cacheWrite, usd: Math.round(usd * 1e6) / 1e6 };
}

export const usd = (n) => (n < 0.01 && n > 0 ? '<$0.01' : `$${(Math.round(n * 100) / 100).toFixed(2)}`);
