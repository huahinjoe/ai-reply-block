const assert = require('node:assert/strict');
const fs = require('node:fs');
const { test } = require('node:test');
const vm = require('node:vm');

const source = fs.readFileSync(require.resolve('../extension/background.js'), 'utf8');
const day = 86400000;
function setup() {
  const events = {};
  const listen = name => ({ addListener(handler) { events[name] = handler; } });
  const state = {};
  const env = {
    now: Date.now(), requests: 0, events, state,
    feed: { total: 2, accounts: [
      { username: 'Test_A', id: '2127422282037366785', status: 'confirmed', evidence: ['ignored'] },
      { username: 'Test_B', id: '2', status: 'unreviewed' }
    ] }
  };
  vm.runInNewContext(source, {
    Date: { now: () => env.now }, AbortSignal,
    fetch: async () => {
      env.requests++;
      if (env.feed instanceof Error) throw env.feed;
      return { ok: true, json: async () => env.feed };
    },
    chrome: {
      storage: { local: {
        get: async () => structuredClone(state),
        set: async patch => Object.assign(state, structuredClone(patch))
      } },
      alarms: {
        create: async (name, options) => { env.alarm = { name, ...options }; },
        onAlarm: listen('alarm')
      },
      runtime: {
        onInstalled: listen('install'), onStartup: listen('start'), onMessage: listen('message')
      }
    }
  });
  return env;
}

test('install, startup and concurrent alarms share one download per day', async () => {
  const env = setup();
  const { events, state } = env;
  await Promise.all([events.install(), events.start()]);
  assert.deepEqual(state.list, { handles: ['test_a','test_b'], ids: ['2127422282037366785','2'] });
  const due = env.now + day;
  env.now += day / 2;
  env.alarm = null;
  await events.start();
  assert.equal(env.alarm.when, due);
  assert.equal(env.requests, 1);
  env.feed = { accounts: [{ username: 'replacement', id: '3' }] };
  env.now = due;
  await Promise.all([events.alarm(env.alarm), events.start()]);
  assert.equal(env.requests, 2);
  assert.deepEqual(state.list.handles, ['replacement']);
  assert.equal(state.updatedAt, due);
});

test('bad responses keep the last good cache, and a manual retry recovers', async () => {
  const env = setup();
  const { events, state } = env;
  await events.install();
  const { list, updatedAt } = state;
  for (const bad of [new Error('offline'), { accounts: [] }, { accounts: [{}] },
    { total: 2, accounts: [{ username: 'partial' }] }]) {
    env.now += day;
    env.feed = bad;
    await events.alarm(env.alarm);
    assert.equal(state.failed, true);
    assert.equal(state.list, list);
    assert.equal(state.updatedAt, updatedAt);
    const before = env.requests;
    await events.start();
    assert.equal(env.requests, before);
  }
  env.feed = { accounts: [{ username: 'back' }] };
  await new Promise(resolve => events.message('retry', {}, resolve));
  assert.equal(state.failed, false);
  assert.deepEqual(state.list.handles, ['back']);
});
