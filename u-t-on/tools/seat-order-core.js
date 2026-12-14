/* Pure core: randomness is supplied by the caller. Shared by browsers and Node. */
(function (root) {
    'use strict';
    const FRONT_MARK = /^[*＊]\s*/;
    function members(count, text = '') {
        if (typeof text !== 'string') throw new TypeError('名前は文字列で入力してください。');
        const lines = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
        const n = lines.length || count;
        if (!Number.isInteger(n) || n < 2 || n > 500) throw new RangeError('人数は2〜500人で指定してください。');
        const list = lines.map(line => ({ name: line.replace(FRONT_MARK, '').trim(), front: FRONT_MARK.test(line) }));
        if (list.some(member => !member.name)) throw new RangeError('「*」のあとに名前を入力してください。');
        if (list.some(member => member.name.length > 40)) throw new RangeError('名前は1人40文字までです。');
        return list.length ? list : Array.from({ length: n }, (_, i) => ({ name: `メンバー${i + 1}`, front: false }));
    }
    function shuffle(items, pick) {
        if (typeof pick !== 'function') throw new TypeError('乱数関数が必要です。');
        const result = items.slice();
        for (let i = result.length - 1; i > 0; i--) {
            const j = pick(i + 1);
            if (!Number.isInteger(j) || j < 0 || j > i) throw new RangeError('乱数の範囲が不正です。');
            [result[i], result[j]] = [result[j], result[i]];
        }
        return result;
    }
    function checkMembers(list) {
        if (!Array.isArray(list)) throw new TypeError('メンバーの配列が必要です。');
        if (list.length < 2 || list.length > 500 || list.some(m => !m || typeof m.name !== 'string' || !m.name.trim() || m.name.length > 40)) throw new RangeError('メンバーは2〜500人、名前は1〜40文字で指定してください。');
    }
    function order(list, pick) {
        checkMembers(list);
        return shuffle(list.map(m => m.name), pick);
    }
    /* Returns rows (front first) of names or null for empty seats.
       fill: 'front' uses the first seats from the front-left; 'random' scatters empty seats.
       Members marked front get random seats among the frontmost occupied rows that can hold them. */
    function seats(list, rows, cols, pick, fill = 'front') {
        checkMembers(list);
        for (const [value, label] of [[rows, '縦の列数'], [cols, '横の席数']]) {
            if (!Number.isInteger(value) || value < 1 || value > 20) throw new RangeError(`${label}は1〜20で指定してください。`);
        }
        if (fill !== 'front' && fill !== 'random') throw new RangeError('空席の置き方が不正です。');
        const total = rows * cols;
        if (list.length > total) throw new RangeError(`席が足りません。${list.length}人に対して席は${total}席です。`);
        const all = Array.from({ length: total }, (_, i) => i);
        const used = (fill === 'front' ? all.slice(0, list.length) : shuffle(all, pick).slice(0, list.length)).sort((a, b) => a - b);
        const front = list.filter(m => m.front).map(m => m.name);
        const others = list.filter(m => !m.front).map(m => m.name);
        const grid = Array.from({ length: rows }, () => Array(cols).fill(null));
        const put = (seat, name) => { grid[Math.floor(seat / cols)][seat % cols] = name; };
        let rest = used;
        if (front.length) {
            const lastRow = Math.floor(used[front.length - 1] / cols);
            const pool = shuffle(used.filter(seat => Math.floor(seat / cols) <= lastRow), pick);
            const frontSeats = pool.slice(0, front.length);
            shuffle(front, pick).forEach((name, i) => put(frontSeats[i], name));
            rest = used.filter(seat => !frontSeats.includes(seat));
        }
        shuffle(others, pick).forEach((name, i) => put(rest[i], name));
        return grid;
    }
    const api = { members, order, seats };
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.SeatOrderCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
