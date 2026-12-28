import { describe, expect, it } from 'vitest';
import { Delivery, keys, type Env, type Target } from './delivery.js';

const T0 = 1_796_949_000_000;

function setup(salt?: string) {
  const store = new Map<string, string>();
  const sent: Array<{ body: string; target?: Target; answer(r: { status: number; hasResult: boolean }): void }> = [];
  let now = T0;
  const env: Env = {
    now: () => now,
    get: (k) => store.get(k) ?? null,
    set: (k, v) => void store.set(k, v),
    remove: (k) => void store.delete(k),
    send: (body, target) => new Promise((answer) => sent.push({ body, target, answer })),
    wake: () => {},
    random: () => 0.5,
    log: { debug: () => {}, warn: () => {}, error: () => {} },
  };
  const d = new Delivery(env, { salt, queueSize: 1000, maxEvents: 100, eventFlushMs: 500 }, () => ({ app_key: 'APP' }));
  d.setTab('t1');
  d.setLeader(true, []);
  const respond = async (status: number, hasResult = false) => {
    sent.shift()!.answer({ status, hasResult });
    await new Promise((r) => setTimeout(r, 0));
    await new Promise((r) => setTimeout(r, 0));
  };
  return { d, store, sent, respond, tick: (ms: number) => (now += ms) };
}

describe('delivery of JSON requests', () => {
  it('sends the body as it is to its path, not as a signed /i form', async () => {
    const w = setup('salt');
    w.d.enqueueJson('/v2/v1/traces', '{"resourceSpans":[]}');
    await new Promise((r) => setTimeout(r, 0));
    expect(w.sent[0].target).toEqual({ p: '/v2/v1/traces' });
    expect(w.sent[0].body).toBe('{"resourceSpans":[]}');
  });

  it('keeps it in the persisted queue until it is delivered, in order with /i requests', async () => {
    const w = setup();
    w.d.enqueue({ begin_session: '1' });
    w.d.enqueueJson('/v2/v1/logs', '{}', { 'X-Extra': '1' });
    w.d.enqueue({ end_session: '1' });
    const queue = () => JSON.parse(w.store.get(keys.queue('t1')) ?? '[]');
    expect(queue().map((r: { r?: unknown }) => r.r)).toEqual([undefined, { p: '/v2/v1/logs', h: { 'X-Extra': '1' } }, undefined]);
    await new Promise((r) => setTimeout(r, 0));
    expect(w.sent[0].body).toContain('begin_session=1');
    await w.respond(200, true);
    expect(w.sent[0].target).toEqual({ p: '/v2/v1/logs', h: { 'X-Extra': '1' } });
    await w.respond(200, true);
    expect(w.sent[0].target).toBeUndefined();
    expect(w.sent[0].body).toContain('end_session=1');
    await w.respond(200, true);
    expect(queue()).toEqual([]);
  });

  it('retries a 5xx and a 429, and drops any other 4xx', async () => {
    const w = setup();
    w.d.enqueueJson('/v2/v1/traces', 'A');
    await new Promise((r) => setTimeout(r, 0));
    await w.respond(503);
    expect(w.sent).toHaveLength(0);
    w.tick(10_000);
    w.d.tick();
    await new Promise((r) => setTimeout(r, 0));
    expect(w.sent.map((s) => s.body)).toEqual(['A']);
    await w.respond(429);
    w.tick(10_000);
    w.d.tick();
    await new Promise((r) => setTimeout(r, 0));
    expect(w.sent.map((s) => s.body)).toEqual(['A']);
    await w.respond(400);
    expect(w.store.has(keys.queue('t1'))).toBe(false);
    w.tick(60_000);
    w.d.tick();
    await new Promise((r) => setTimeout(r, 0));
    expect(w.sent).toHaveLength(0);
  });
});
