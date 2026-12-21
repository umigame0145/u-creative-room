const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('jsdom');
const HTML = fs.readFileSync('u-t-on/tools/warikan.html', 'utf8');
function setup(t) {
    const dom = new JSDOM(HTML, { runScripts: 'outside-only' });
    t.after(() => dom.window.close());
    for (const file of ['warikan-core.js', 'warikan.js']) dom.window.eval(fs.readFileSync('u-t-on/tools/' + file, 'utf8'));
    const w = dom.window, d = w.document;
    const fire = (node, type) => node.dispatchEvent(new w.Event(type, { bubbles: true }));
    const set = (node, value) => { node.value = String(value); fire(node, 'input'); };
    const edit = (id, value) => set(d.getElementById(id), value);
    const check = (name, value) => { const radio = d.querySelector(`input[name="${name}"][value="${value}"]`); radio.checked = true; fire(radio, 'change'); };
    const rows = id => [...d.getElementById(id).children];
    const setRow = (row, fields) => { for (const [key, value] of Object.entries(fields)) set(row.querySelector(`input[data-field="${key}"]`), value); };
    const calculate = () => d.getElementById('settings').dispatchEvent(new w.Event('submit', { cancelable: true }));
    let copied;
    Object.defineProperty(w.navigator, 'clipboard', { configurable: true, value: { writeText: async text => { copied = text; } } });
    const copy = async () => { d.getElementById('copy-result').click(); await new Promise(resolve => setImmediate(resolve)); return copied; };
    const status = () => d.getElementById('status').textContent;
    return { w, d, edit, check, rows, setRow, calculate, copy, status };
}
const example = id => new JSDOM(HTML).window.document.getElementById(id).textContent;

test('Default split shows one group, hides settlement and copies what the table shows', async t => {
    const { d, edit, rows, calculate, copy, status } = setup(t);
    assert.equal(d.getElementById('settle-settings').hidden, true);
    assert.equal(rows('groups').length, 1);
    assert.equal(rows('members').length, 3);
    assert.equal(rows('groups')[0].querySelector('.wari-remove').disabled, true);
    assert.equal(rows('groups')[0].querySelector('input').getAttribute('aria-label'), '区分1の名前');
    assert.equal(d.getElementById('copy-result').disabled, true);
    calculate();
    assert.match(status(), /合計金額を入力/);
    edit('total', '１０，０００円'); calculate();
    const cells = [...d.querySelectorAll('.wari-table tbody td')].map(td => td.textContent);
    assert.deepEqual(cells, ['4人', '2,500円', '10,000円']);
    assert.equal(await copy(), '合計 10,000円を4人で割り勘（100円単位・多めに集める）\n参加者 4人：1人 2,500円（小計 10,000円）\n集める合計：10,000円（ぴったり）');
    assert.equal(status(), '結果をコピーしました。');
});

test('Published split examples match the tool output for both rounding choices', async t => {
    const { d, edit, check, rows, setRow, calculate, copy } = setup(t);
    edit('total', '25000');
    setRow(rows('groups')[0], { name: '一般', count: 5, ratio: 1 });
    d.getElementById('add-group').click();
    setRow(rows('groups')[1], { name: '学生', count: 3, ratio: 0.5 });
    calculate();
    assert.equal(await copy(), example('example-split-up'));
    assert.match(d.querySelector('.wari-summary').textContent, /余り 500円/);
    check('rounding', 'organizer'); calculate();
    assert.equal(await copy(), example('example-split-organizer'));
    assert.equal(d.querySelectorAll('.wari-table tr.is-organizer').length, 1);
    assert.match(d.querySelector('.wari-table tr.is-organizer').textContent, /4,100円/);
});

test('Published settlement example matches the tool output, and names render as text', async t => {
    const { d, check, rows, setRow, calculate, copy, status } = setup(t);
    check('mode', 'settle');
    assert.equal(d.getElementById('split-settings').hidden, true);
    assert.equal(d.getElementById('settle-settings').hidden, false);
    d.getElementById('add-member').click();
    [['あおい', '12,000'], ['けん', '7500'], ['さき', '３０００'], ['たく', '']].forEach(([name, paid], i) => setRow(rows('members')[i], { name, paid }));
    calculate();
    assert.equal(status(), '3回の送金で精算できます。');
    assert.equal(await copy(), example('example-settle'));
    assert.equal(d.querySelectorAll('.wari-transfers li').length, 3);
    setRow(rows('members')[0], { name: '<b>あおい</b>' }); calculate();
    assert.equal(d.querySelector('#results b'), null);
    assert.ok(d.querySelector('.wari-transfers').textContent.includes('<b>あおい</b>'));
});

test('Rows can be added and removed within limits, and edits clear stale results', t => {
    const { d, edit, check, rows, calculate } = setup(t);
    edit('total', 5000); calculate();
    assert.ok(d.getElementById('results').children.length > 0);
    for (let i = 0; i < 12; i++) d.getElementById('add-group').click();
    assert.equal(rows('groups').length, 10);
    assert.equal(d.getElementById('add-group').disabled, true);
    assert.equal(d.getElementById('results').children.length, 0, 'adding a group clears the old result');
    assert.equal(rows('groups')[9].querySelector('input[data-field="count"]').getAttribute('aria-label'), '区分10の人数');
    rows('groups')[0].querySelector('.wari-remove').click();
    assert.equal(rows('groups').length, 9);
    assert.equal(d.getElementById('add-group').disabled, false);
    assert.equal(rows('groups')[0].querySelector('.wari-remove').getAttribute('aria-label'), '区分1を削除');
    check('mode', 'settle');
    rows('members')[0].querySelector('.wari-remove').click();
    assert.equal(rows('members').length, 2);
    assert.ok(rows('members').every(row => row.querySelector('.wari-remove').disabled));
});

test('Invalid input shows errors without results and clipboard failure is handled', async t => {
    const { w, d, edit, check, rows, setRow, calculate, status } = setup(t);
    edit('total', '12.5'); calculate();
    assert.match(status(), /円単位の整数/);
    assert.equal(d.getElementById('copy-result').disabled, true);
    edit('total', '3000');
    setRow(rows('groups')[0], { count: 1 }); calculate();
    assert.match(status(), /2〜200人/);
    setRow(rows('groups')[0], { count: '' }); calculate();
    assert.match(status(), /参加者の人数は0〜200の整数/);
    setRow(rows('groups')[0], { count: 3, ratio: 0 }); calculate();
    assert.match(status(), /比率が0より大きい/);
    setRow(rows('groups')[0], { ratio: 1 }); calculate();
    assert.equal(d.getElementById('results').children.length > 0, true);
    Object.defineProperty(w.navigator, 'clipboard', { configurable: true, value: { writeText: async () => { throw new Error('denied'); } } });
    d.getElementById('copy-result').click();
    await new Promise(resolve => setImmediate(resolve));
    assert.match(status(), /コピーできません/);
    check('mode', 'settle'); calculate();
    assert.match(status(), /1人以上/);
    setRow(rows('members')[0], { name: 'a', paid: 'abc' }); calculate();
    assert.match(status(), /aの立て替え額は円単位の整数/);
    setRow(rows('members')[0], { paid: 100 }); setRow(rows('members')[1], { name: 'a' }); calculate();
    assert.match(status(), /同じ名前/);
    assert.equal(d.getElementById('results').children.length, 0);
});

test('Page has no inline scripts or handlers and is listed on the home page, menu and sitemap', () => {
    const d = new JSDOM(HTML).window.document;
    assert.equal(d.querySelectorAll('script:not([src])').length, 0);
    for (const element of d.querySelectorAll('*')) for (const attribute of element.attributes) assert.ok(!/^on/i.test(attribute.name));
    assert.ok(fs.readFileSync('u-t-on/index.html', 'utf8').includes('href="/tools/warikan"'));
    assert.ok(fs.readFileSync('u-t-on/sitemap.xml', 'utf8').includes('<loc>https://u-t-on.com/tools/warikan</loc>'));
    const siteData = fs.readFileSync('u-t-on/common/site-data.js', 'utf8');
    assert.ok(siteData.includes('url: "tools/warikan"') && siteData.includes('"warikan": "warikan_icon.svg"'));
    assert.ok(fs.existsSync('u-t-on/common/icon/warikan_icon.svg'));
});
