const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../u-t-on/tools/seat-order-core.js');
function seeded(seed) { return max => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return Math.floor(seed / 4294967296 * max); }; }
const names = grid => grid.flat().filter(name => name !== null);
test('Members parse names, front marks, blank lines and numbered defaults', () => {
    assert.deepEqual(C.members(NaN, ' あおい \r\n\n*けん\n＊ さき\n あおい '), [
        { name: 'あおい', front: false }, { name: 'けん', front: true }, { name: 'さき', front: true }, { name: 'あおい', front: false }
    ]);
    assert.deepEqual(C.members(2, '\n '), [{ name: 'メンバー1', front: false }, { name: 'メンバー2', front: false }]);
    for (const n of [0, 1, 501, 2.5, NaN, Infinity, '3']) assert.throws(() => C.members(n), RangeError);
    for (const text of ['一人', 'a'.repeat(41) + '\nb', '*\nb', Array(501).fill('a').join('\n')]) assert.throws(() => C.members(5, text), RangeError);
    assert.throws(() => C.members(3, null), TypeError);
});
test('Order is a permutation of every member, deterministic with supplied randomness and ignores marks', () => {
    for (let n = 2; n <= 500; n += 7) {
        const list = C.members(n);
        const result = C.order(list, seeded(n));
        assert.equal(result.length, n);
        assert.deepEqual(result.slice().sort(), list.map(m => m.name).sort());
    }
    const list = Object.freeze(C.members(0, 'a\nb\n*c\nd'));
    assert.deepEqual(C.order(list, () => 0), ['b', 'c', 'd', 'a']);
    assert.deepEqual(C.order(list, max => max - 1), ['a', 'b', 'c', 'd']);
    assert.deepEqual(C.order(list, seeded(3)), C.order(list, seeded(3)));
});
test('Every seat layout places each member exactly once and keeps empty seats where requested', () => {
    for (let rows = 1; rows <= 20; rows += 3) for (let cols = 1; cols <= 20; cols += 2) {
        const total = rows * cols;
        for (const n of [2, Math.ceil(total / 2), total - 1, total]) {
            if (n < 2 || n > total || n > 500) continue;
            const list = C.members(n);
            for (const fill of ['front', 'random']) {
                const grid = C.seats(list, rows, cols, seeded(rows * 97 + cols * 7 + n), fill);
                assert.equal(grid.length, rows);
                assert.ok(grid.every(row => row.length === cols));
                assert.deepEqual(names(grid).sort(), list.map(m => m.name).sort());
                if (fill === 'front') assert.ok(grid.flat().every((name, i) => (name === null) === (i >= n)));
            }
        }
    }
});
test('Front-marked members always sit in the frontmost rows that can hold them', () => {
    for (let seed = 1; seed <= 300; seed++) {
        const text = ['*f1', '*f2', '*f3', 'a', 'b', 'c', 'd', 'e', 'g', 'h', 'i'].join('\n');
        const list = C.members(0, text);
        const grid = C.seats(list, 4, 3, seeded(Math.imul(seed, 0x9E3779B1)), 'front');
        const rowOf = name => grid.findIndex(row => row.includes(name));
        for (const f of ['f1', 'f2', 'f3']) assert.ok(rowOf(f) === 0, `seed ${seed}: ${f}`);
        assert.deepEqual(names(grid).sort(), list.map(m => m.name).sort());
        const random = C.seats(list, 4, 4, seeded(Math.imul(seed, 0x9E3779B1)), 'random');
        const occupiedRows = random.map((row, r) => row.filter(Boolean).length ? r : -1).filter(r => r >= 0);
        const frontRows = ['f1', 'f2', 'f3'].map(f => random.findIndex(row => row.includes(f)));
        const firstThreeSeatsRow = random.flatMap((row, r) => row.map(name => name ? r : -1)).filter(r => r >= 0)[2];
        assert.ok(frontRows.every(r => r <= firstThreeSeatsRow), `seed ${seed}`);
        assert.ok(occupiedRows.length > 0);
    }
});
test('Front-marked members are spread across front seats rather than always the leftmost ones', () => {
    const seen = new Set();
    const list = C.members(0, '*f\na\nb\nc\nd\ne');
    for (let seed = 1; seed <= 200; seed++) seen.add(C.seats(list, 2, 3, seeded(Math.imul(seed, 0x9E3779B1)))[0].indexOf('f'));
    assert.deepEqual([...seen].sort(), [0, 1, 2]);
});
test('Invalid seat settings, member lists and random values are rejected', () => {
    const list = C.members(4);
    for (const [rows, cols] of [[0, 3], [21, 1], [2, 0], [1, 21], [1.5, 3], ['2', 3], [NaN, 3]]) assert.throws(() => C.seats(list, rows, cols, () => 0), RangeError);
    assert.throws(() => C.seats(list, 1, 3, () => 0), /席が足りません/);
    assert.throws(() => C.seats(list, 2, 2, () => 0, 'middle'), RangeError);
    assert.throws(() => C.seats(list, 2, 2), TypeError);
    for (const bad of [[], [{ name: 'a' }], [{ name: 'a' }, { name: ' ' }], [{ name: 'a' }, { name: 2 }], [{ name: 'a' }, null]]) {
        assert.throws(() => C.order(bad, () => 0), RangeError);
        assert.throws(() => C.seats(bad, 2, 2, () => 0), RangeError);
    }
    assert.throws(() => C.order(null, () => 0), TypeError);
    for (const value of [-1, 2, .5, NaN]) assert.throws(() => C.order(C.members(2), () => value), RangeError);
});
