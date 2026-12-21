/* Pure core for bill splitting. Integer yen only; ratios are handled in tenths. Shared by browsers and Node. */
(function (root) {
    'use strict';
    const MAX_YEN = 10000000;
    const UNITS = [1, 10, 100, 500, 1000];
    const FULL_WIDTH = /[０-９]/g;
    /* Accepts "12000", "12,000", "１２，０００円" and blank (when allowBlank). Returns an integer number of yen. */
    function parseYen(text, { allowBlank = false, min = 0, label = '金額' } = {}) {
        if (typeof text === 'number') text = String(text);
        if (typeof text !== 'string') throw new TypeError(`${label}は文字列で入力してください。`);
        const normalized = text.replace(FULL_WIDTH, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0))
            .replace(/[,，、\s]/g, '').replace(/円$/, '');
        if (!normalized) {
            if (allowBlank) return 0;
            throw new RangeError(`${label}を入力してください。`);
        }
        if (!/^\d+$/.test(normalized)) throw new RangeError(`${label}は円単位の整数で入力してください。`);
        const value = Number(normalized);
        if (value < min || value > MAX_YEN) throw new RangeError(`${label}は${min.toLocaleString('ja-JP')}〜${MAX_YEN.toLocaleString('ja-JP')}円で入力してください。`);
        return value;
    }
    function checkName(name, label) {
        if (typeof name !== 'string') throw new TypeError(`${label}は文字列で入力してください。`);
        const trimmed = name.trim();
        if (trimmed.length > 20) throw new RangeError(`${label}は20文字までです。`);
        return trimmed;
    }
    function tenths(ratio, label) {
        if (typeof ratio !== 'number' || !Number.isFinite(ratio) || ratio < 0 || ratio > 10) throw new RangeError(`${label}の比率は0〜10で指定してください。`);
        const value = Math.round(ratio * 10);
        if (Math.abs(value - ratio * 10) > 1e-6) throw new RangeError(`${label}の比率は0.1刻みで指定してください。`);
        return value;
    }
    /* groups: [{ name, count, ratio }]. rounding: 'up' (everyone rounds up to the unit, surplus is reported)
       or 'organizer' (everyone else rounds down, one organizer pays the rest so the total is exact). */
    function split(total, groups, unit = 1, rounding = 'up') {
        if (!Number.isInteger(total) || total < 1 || total > MAX_YEN) throw new RangeError(`合計金額は1〜${MAX_YEN.toLocaleString('ja-JP')}円で指定してください。`);
        if (!UNITS.includes(unit)) throw new RangeError('端数の単位が不正です。');
        if (rounding !== 'up' && rounding !== 'organizer') throw new RangeError('端数の扱いが不正です。');
        if (!Array.isArray(groups) || groups.length < 1 || groups.length > 10) throw new RangeError('区分は1〜10個で指定してください。');
        const list = groups.map((group, i) => {
            if (!group || typeof group !== 'object') throw new TypeError('区分の形式が不正です。');
            const fallback = groups.length === 1 ? '参加者' : `区分${i + 1}`;
            const name = checkName(group.name ?? '', fallback) || fallback;
            if (!Number.isInteger(group.count) || group.count < 0 || group.count > 200) throw new RangeError(`${name}の人数は0〜200人で指定してください。`);
            return { name, count: group.count, ratio: tenths(group.ratio, name) };
        });
        const people = list.reduce((sum, g) => sum + g.count, 0);
        if (people < 2 || people > 200) throw new RangeError('人数の合計は2〜200人で指定してください。');
        const weight = list.reduce((sum, g) => sum + g.count * g.ratio, 0);
        if (weight === 0) throw new RangeError('比率が0より大きい人を1人以上入れてください。');
        /* total * ratio <= 1e8 and weight <= 2e4, so every product stays far below 2^53. */
        const unitsDown = r => Math.floor(total * r / (weight * unit));
        const unitsUp = r => Math.ceil(total * r / (weight * unit));
        const result = list.map(g => ({
            name: g.name, count: g.count, ratio: g.ratio / 10,
            exact: total * g.ratio / weight,
            pay: (rounding === 'up' ? unitsUp(g.ratio) : unitsDown(g.ratio)) * unit,
            payers: g.count
        }));
        let organizer = null;
        if (rounding === 'organizer') {
            const index = list.findIndex(g => g.count > 0 && g.ratio > 0);
            result[index].payers -= 1;
            const others = result.reduce((sum, g) => sum + g.pay * g.payers, 0);
            organizer = { group: index, name: result[index].name, pay: total - others };
        }
        const collected = result.reduce((sum, g) => sum + g.pay * g.payers, 0) + (organizer ? organizer.pay : 0);
        return { total, people, unit, rounding, groups: result, organizer, collected, surplus: collected - total };
    }
    /* members: [{ name, paid }] in the order shown. Everyone owes an equal share of the total paid.
       Leftover yen (total % n) are charged 1 yen each to the members at the top of the list. */
    function settle(members) {
        if (!Array.isArray(members) || members.length < 2 || members.length > 30) throw new RangeError('メンバーは2〜30人で指定してください。');
        const list = members.map((member, i) => {
            if (!member || typeof member !== 'object') throw new TypeError('メンバーの形式が不正です。');
            const fallback = `メンバー${i + 1}`;
            const name = checkName(member.name ?? '', fallback) || fallback;
            if (!Number.isInteger(member.paid) || member.paid < 0 || member.paid > MAX_YEN) throw new RangeError(`${name}の立て替え額は0〜${MAX_YEN.toLocaleString('ja-JP')}円で指定してください。`);
            return { name, paid: member.paid };
        });
        const names = list.map(m => m.name);
        if (new Set(names).size !== names.length) throw new RangeError('同じ名前が複数あります。区別できる名前にしてください。');
        const total = list.reduce((sum, m) => sum + m.paid, 0);
        if (total < 1) throw new RangeError('立て替えた金額を1人以上入力してください。');
        const n = list.length;
        const base = Math.floor(total / n);
        const extra = total - base * n;
        const people = list.map((m, i) => {
            const share = base + (i < extra ? 1 : 0);
            return { name: m.name, paid: m.paid, share, balance: m.paid - share };
        });
        const creditors = people.map((p, i) => ({ i, amount: p.balance })).filter(p => p.amount > 0);
        const debtors = people.map((p, i) => ({ i, amount: -p.balance })).filter(p => p.amount > 0);
        const byAmount = (a, b) => b.amount - a.amount || a.i - b.i;
        const transfers = [];
        while (creditors.length && debtors.length) {
            creditors.sort(byAmount); debtors.sort(byAmount);
            const to = creditors[0], from = debtors[0];
            const amount = Math.min(to.amount, from.amount);
            transfers.push({ from: people[from.i].name, to: people[to.i].name, amount });
            to.amount -= amount; from.amount -= amount;
            if (!to.amount) creditors.shift();
            if (!from.amount) debtors.shift();
        }
        return { total, base, extra, people, transfers };
    }
    const yen = value => `${value.toLocaleString('ja-JP')}円`;
    const api = { MAX_YEN, UNITS, parseYen, split, settle, yen };
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.WarikanCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
