import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { read } from './load.js';

// 画像の読み込みを保留し、入力の変更後に完了させる。
function setup() {
  const pending = [], alerts = [], downloads = [{}, {}];
  const fields = new Map();
  const canvas = () => ({
    painted: false,
    getContext() { return this; },
    clearRect() { this.painted = false; },
    drawImage() { this.painted = true; },
  });
  function get(id) {
    if (id === 'btn-rng-gen') return null;
    if (!fields.has(id)) fields.set(id, {
      ...canvas(), files: [{}], value: '0',
      addEventListener(event, listener) { this[event] = listener; },
    });
    return fields.get(id);
  }
  const document = {
    getElementById: get, createElement: canvas,
    querySelectorAll: selector => selector === 'button[data-dl]' ? downloads : [],
  };
  for (const button of downloads) button.addEventListener = () => {};
  const window = {
    VCI18n: { initialLanguage() {}, readSaved() {}, use() {} },
    VCMessages: { t: key => key }, VCCore: { cryptoBytes() {} },
  };
  vm.runInNewContext(read('script.js'), {
    window, document, location: {}, navigator: {},
    URL: { createObjectURL() { return 'blob:sample'; }, revokeObjectURL() {} },
    Image: class { constructor() { pending.push(this); } },
    alert: message => alerts.push(message),
  });
  return { get, pending, alerts, downloads };
}

test('画像やしきい値を変えたら以前のシェアを消し、遅い読み込みを反映しない', async () => {
  const { get, pending, alerts, downloads } = setup();
  for (const button of downloads) button.disabled = false;
  get('shareA').painted = get('shareB').painted = true;
  get('thresh').input();
  assert.ok(downloads.every(button => button.disabled));
  assert.equal(get('shareA').painted || get('shareB').painted, false);
  const old = get('btn-generate').click();
  get('enc-input').change();
  pending[0].onload();
  await old;
  assert.deepEqual(alerts, []);
  assert.ok(downloads.every(button => button.disabled));
  const failed = get('btn-generate').click();
  pending[1].onerror();
  await failed;
  assert.deepEqual(alerts, ['msg.loadFail']);
});

test('重ね合わせの読み込み中にずらした場合や画像を交換した場合は表示を消す', async () => {
  const { get, pending, alerts } = setup();
  const old = get('btn-overlay').click();
  get('offx').input();
  pending[0].onload();
  pending[1].onload();
  await old;
  assert.equal(get('overlay').painted, false);
  const current = get('btn-overlay').click();
  pending[2].onload();
  pending[3].onload();
  await current;
  assert.equal(get('overlay').painted, true);
  get('dec-b').change();
  assert.equal(get('overlay').painted, false);
  assert.deepEqual(alerts, []);
});
