const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../u-t-on/tools/warikan-core.js');
function seeded(seed) { return max => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return Math.floor(seed / 4294967296 * max); }; }
const paidBy = r => r.groups.reduce((sum, g) => sum + g.pay * g.payers, 0) + (r.organizer ? r.organizer.pay : 0);

test('Yen amounts accept commas, full-width digits and a trailing 円, and reject everything else', () => {
    assert.equal(C.parseYen('25,000'), 25000);
    assert.equal(C.parseYen(' １２，３４５円 '), 12345);
    assert.equal(C.parseYen('10000000'), 10000000);
    assert.equal(C.parseYen(800), 800);
    assert.equal(C.parseYen('', { allowBlank: true }), 0);
    for (const text of ['', ' ', '12.5', '-100', '1e4', '10000001', '十円', '0x10', '1 000円円']) assert.throws(() => C.parseYen(text), RangeError, text);
    assert.throws(() => C.parseYen('0', { min: 1 }), RangeError);
    assert.throws(() => C.parseYen(null), TypeError);
});

test('Equal split rounds up to the unit and reports the surplus', () => {
    const r = C.split(10000, [{ name: '', count: 3, ratio: 1 }], 100, 'up');
    assert.deepEqual(r.groups.map(g => [g.name, g.pay, g.payers]), [['参加者', 3400, 3]]);
    assert.equal(r.collected, 10200);
    assert.equal(r.surplus, 200);
    assert.equal(r.organizer, null);
    const exact = C.split(9000, [{ name: '全員', count: 3, ratio: 1 }], 1, 'up');
    assert.equal(exact.groups[0].pay, 3000);
    assert.equal(exact.surplus, 0);
});

test('Organizer mode rounds others down and makes the organizer pay the exact rest', () => {
    const r = C.split(10000, [{ name: '', count: 3, ratio: 1 }], 1000, 'organizer');
    assert.deepEqual([r.groups[0].pay, r.groups[0].payers, r.organizer.pay], [3000, 2, 4000]);
    assert.equal(r.collected, 10000);
    assert.equal(r.surplus, 0);
});

test('Weighted groups follow their ratio, with zero-ratio guests paying nothing', () => {
    const groups = [{ name: '一般', count: 5, ratio: 1 }, { name: '学生', count: 3, ratio: 0.5 }];
    const up = C.split(25000, groups, 100, 'up');
    assert.deepEqual(up.groups.map(g => g.pay), [3900, 2000]);
    assert.equal(up.collected, 25500);
    assert.ok(Math.abs(up.groups[0].exact - 3846.1538) < 1e-3);
    const organizer = C.split(25000, groups, 100, 'organizer');
    assert.deepEqual(organizer.groups.map(g => [g.pay, g.payers]), [[3800, 4], [1900, 3]]);
    assert.deepEqual(organizer.organizer, { group: 0, name: '一般', pay: 4100 });
    const guests = C.split(12000, [{ name: '主賓', count: 1, ratio: 0 }, { name: '上司', count: 1, ratio: 1.5 }, { name: '一般', count: 4, ratio: 1 }], 10, 'organizer');
    assert.equal(guests.groups[0].pay, 0);
    assert.equal(guests.organizer.name, '上司', 'organizer is the first paying group, not the guest');
    assert.equal(guests.groups[1].payers, 0);
    assert.equal(paidBy(guests), 12000);
    assert.equal(guests.groups[2].pay, 2180);
    assert.equal(guests.organizer.pay, 12000 - 2180 * 4);
});

test('Every random setting collects at least the total, exactly the total for organizers, and nobody overpays by a unit or more', () => {
    const pick = seeded(7);
    for (let i = 0; i < 3000; i++) {
        const unit = C.UNITS[pick(C.UNITS.length)];
        const groups = Array.from({ length: 1 + pick(4) }, (_, g) => ({ name: `g${g}`, count: pick(30), ratio: pick(101) / 10 }));
        const people = groups.reduce((s, g) => s + g.count, 0);
        const weight = groups.reduce((s, g) => s + g.count * g.ratio, 0);
        if (people < 2 || weight === 0) continue;
        const total = 1 + pick(C.MAX_YEN);
        const up = C.split(total, groups, unit, 'up');
        assert.equal(paidBy(up), up.collected);
        assert.ok(up.surplus >= 0);
        for (const g of up.groups) {
            assert.equal(g.pay % unit, 0);
            assert.ok(g.pay >= g.exact - 1e-6 && g.pay < g.exact + unit, `${total} ${unit} ${JSON.stringify(groups)}`);
        }
        const org = C.split(total, groups, unit, 'organizer');
        assert.equal(paidBy(org), total);
        assert.equal(org.collected, total);
        const own = org.groups[org.organizer.group];
        assert.ok(org.organizer.pay >= own.exact - 1e-6, 'organizer never pays less than their own share');
        for (const g of org.groups) assert.ok(g.pay <= g.exact + 1e-6 && g.pay > g.exact - unit);
    }
});

test('Invalid split settings are rejected with readable errors', () => {
    const one = [{ name: 'a', count: 3, ratio: 1 }];
    for (const total of [0, -1, 1.5, 10000001, NaN, '100']) assert.throws(() => C.split(total, one), RangeError);
    assert.throws(() => C.split(100, one, 50), /端数の単位/);
    assert.throws(() => C.split(100, one, 10, 'down'), /端数の扱い/);
    assert.throws(() => C.split(100, []), RangeError);
    assert.throws(() => C.split(100, Array(11).fill(one[0])), RangeError);
    assert.throws(() => C.split(100, [{ name: 'a', count: 1, ratio: 1 }]), /2〜200人/);
    assert.throws(() => C.split(100, [{ name: 'a', count: 201, ratio: 1 }]), /0〜200人/);
    assert.throws(() => C.split(100, [{ name: 'a', count: 2.5, ratio: 1 }]), RangeError);
    assert.throws(() => C.split(100, [{ name: 'a', count: 3, ratio: 0 }]), /比率が0より大きい/);
    assert.throws(() => C.split(100, [{ name: 'a', count: 3, ratio: 0.15 }]), /0\.1刻み/);
    assert.throws(() => C.split(100, [{ name: 'a', count: 3, ratio: 11 }]), /0〜10/);
    assert.throws(() => C.split(100, [{ name: 'あ'.repeat(21), count: 3, ratio: 1 }]), /20文字/);
    assert.throws(() => C.split(100, [null]), TypeError);
});

test('Settlement splits the total equally and lists transfers that clear every balance', () => {
    const r = C.settle([{ name: 'あおい', paid: 12000 }, { name: 'けん', paid: 7500 }, { name: 'さき', paid: 3000 }, { name: 'たく', paid: 0 }]);
    assert.equal(r.total, 22500);
    assert.deepEqual(r.people.map(p => p.balance), [6375, 1875, -2625, -5625]);
    assert.deepEqual(r.transfers, [
        { from: 'たく', to: 'あおい', amount: 5625 },
        { from: 'さき', to: 'けん', amount: 1875 },
        { from: 'さき', to: 'あおい', amount: 750 }
    ]);
    const odd = C.settle([{ name: '', paid: 1000 }, { name: '', paid: 0 }, { name: '', paid: 0 }]);
    assert.deepEqual(odd.people.map(p => [p.name, p.share]), [['メンバー1', 334], ['メンバー2', 333], ['メンバー3', 333]]);
    assert.equal(C.settle([{ name: 'a', paid: 500 }, { name: 'b', paid: 500 }]).transfers.length, 0);
});

test('Random settlements always balance with at most n-1 positive transfers', () => {
    const pick = seeded(11);
    for (let i = 0; i < 2000; i++) {
        const n = 2 + pick(29);
        const members = Array.from({ length: n }, (_, k) => ({ name: `m${k}`, paid: pick(3) ? pick(200000) : 0 }));
        if (!members.some(m => m.paid)) members[0].paid = 1;
        const r = C.settle(members);
        assert.equal(r.people.reduce((s, p) => s + p.share, 0), r.total);
        assert.ok(r.people.every(p => p.share === r.base || p.share === r.base + 1));
        assert.ok(r.transfers.length <= n - 1);
        const net = Object.fromEntries(r.people.map(p => [p.name, p.balance]));
        for (const t of r.transfers) { assert.ok(t.amount > 0 && t.from !== t.to); net[t.from] += t.amount; net[t.to] -= t.amount; }
        assert.ok(Object.values(net).every(v => v === 0));
    }
});

test('Invalid settlement input is rejected', () => {
    assert.throws(() => C.settle([{ name: 'a', paid: 1 }]), RangeError);
    assert.throws(() => C.settle(Array.from({ length: 31 }, (_, i) => ({ name: `m${i}`, paid: 1 }))), RangeError);
    assert.throws(() => C.settle([{ name: 'a', paid: 0 }, { name: 'b', paid: 0 }]), /1人以上/);
    assert.throws(() => C.settle([{ name: 'a', paid: 1 }, { name: 'a', paid: 0 }]), /同じ名前/);
    assert.throws(() => C.settle([{ name: 'a', paid: -1 }, { name: 'b', paid: 0 }]), RangeError);
    assert.throws(() => C.settle([{ name: 'a', paid: 1.5 }, { name: 'b', paid: 0 }]), RangeError);
    assert.throws(() => C.settle(null), RangeError);
    assert.throws(() => C.settle([null, { name: 'b', paid: 1 }]), TypeError);
});
