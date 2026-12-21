(() => {
    'use strict';
    const $ = id => document.getElementById(id);
    const C = WarikanCore;
    const MAX_GROUPS = 10, MAX_MEMBERS = 30;
    const ROUNDING_LABEL = { up: '多めに集める', organizer: '幹事が端数を払う' };
    let output = '', revision = 0;
    const mode = () => $('settings').querySelector('input[name="mode"]:checked').value;
    const el = (tag, props = {}, children = []) => {
        const node = Object.assign(document.createElement(tag), props);
        node.append(...children);
        return node;
    };
    const field = (label, props) => el('label', { className: 'wari-cell' }, [el('span', { className: 'wari-cell-label', textContent: label }), el('input', props)]);
    function renumber(container, noun) {
        [...container.children].forEach((row, i) => {
            row.querySelectorAll('input').forEach(input => input.setAttribute('aria-label', `${noun}${i + 1}の${input.dataset.label}`));
            row.querySelector('.wari-remove').setAttribute('aria-label', `${noun}${i + 1}を削除`);
            const nameInput = row.querySelector('input[data-field="name"]');
            nameInput.placeholder = noun === '区分' ? (i === 0 ? '例：一般' : `例：区分${i + 1}`) : `メンバー${i + 1}`;
        });
        container.querySelectorAll('.wari-remove').forEach(button => { button.disabled = container.children.length <= (noun === '区分' ? 1 : 2); });
    }
    function addGroup(values = {}) {
        const row = el('div', { className: 'wari-row wari-group-row' }, [
            field('区分名（任意）', { type: 'text', maxLength: 20, value: values.name ?? '', autocomplete: 'off' }),
            field('人数', { type: 'number', min: 0, max: 200, step: 1, value: values.count ?? 1, inputMode: 'numeric' }),
            field('比率', { type: 'number', min: 0, max: 10, step: 0.1, value: values.ratio ?? 1, inputMode: 'decimal' }),
            el('button', { type: 'button', className: 'wari-remove', textContent: '削除' })
        ]);
        const [name, count, ratio] = row.querySelectorAll('input');
        Object.assign(name.dataset, { field: 'name', label: '名前' });
        Object.assign(count.dataset, { field: 'count', label: '人数' });
        Object.assign(ratio.dataset, { field: 'ratio', label: '比率' });
        $('groups').append(row);
        renumber($('groups'), '区分');
        $('add-group').disabled = $('groups').children.length >= MAX_GROUPS;
    }
    function addMember(values = {}) {
        const row = el('div', { className: 'wari-row wari-member-row' }, [
            field('名前（任意）', { type: 'text', maxLength: 20, value: values.name ?? '', autocomplete: 'off' }),
            field('立て替えた金額（円）', { type: 'text', value: values.paid ?? '', inputMode: 'numeric', placeholder: '0', autocomplete: 'off' }),
            el('button', { type: 'button', className: 'wari-remove', textContent: '削除' })
        ]);
        const [name, paid] = row.querySelectorAll('input');
        Object.assign(name.dataset, { field: 'name', label: '名前' });
        Object.assign(paid.dataset, { field: 'paid', label: '立て替えた金額' });
        $('members').append(row);
        renumber($('members'), 'メンバー');
        $('add-member').disabled = $('members').children.length >= MAX_MEMBERS;
    }
    function invalidate() {
        revision++;
        output = '';
        $('results').replaceChildren();
        $('copy-result').disabled = true;
        $('split-settings').hidden = mode() !== 'split';
        $('settle-settings').hidden = mode() !== 'settle';
        $('status').textContent = '金額を入力して「計算する」を押してください。';
    }
    const value = (row, name) => row.querySelector(`input[data-field="${name}"]`).value;
    function readGroups() {
        return [...$('groups').children].map((row, i) => {
            const label = value(row, 'name').trim() || ($('groups').children.length === 1 ? '参加者' : `区分${i + 1}`);
            const count = value(row, 'count').trim(), ratio = value(row, 'ratio').trim();
            if (!/^\d+$/.test(count)) throw new RangeError(`${label}の人数は0〜200の整数で入力してください。`);
            if (!/^\d+(\.\d+)?$/.test(ratio)) throw new RangeError(`${label}の比率は0〜10の数で入力してください。`);
            return { name: value(row, 'name'), count: Number(count), ratio: Number(ratio) };
        });
    }
    function readMembers() {
        return [...$('members').children].map((row, i) => {
            const label = value(row, 'name').trim() || `メンバー${i + 1}`;
            return { name: value(row, 'name'), paid: C.parseYen(value(row, 'paid'), { allowBlank: true, label: `${label}の立て替え額` }) };
        });
    }
    const cell = (tag, text, className) => el(tag, { textContent: text, className: className || '' });
    function renderSplit(r) {
        const roundingText = `${C.yen(r.unit)}単位・${ROUNDING_LABEL[r.rounding]}`;
        const lines = [`合計 ${C.yen(r.total)}を${r.people}人で割り勘（${roundingText}）`];
        const body = el('tbody');
        r.groups.forEach(g => {
            if (g.payers === 0) return;
            const each = g.ratio === 0 ? '支払いなし' : C.yen(g.pay);
            lines.push(g.ratio === 0 ? `${g.name} ${g.payers}人：支払いなし（0円）` : `${g.name} ${g.payers}人：1人 ${C.yen(g.pay)}（小計 ${C.yen(g.pay * g.payers)}）`);
            const exact = g.ratio === 0 ? '比率0' : `計算上 ${g.exact.toLocaleString('ja-JP', { maximumFractionDigits: 2 })}円・比率${g.ratio}`;
            body.append(el('tr', {}, [el('th', { scope: 'row' }, [document.createTextNode(g.name), el('small', { textContent: exact })]), cell('td', `${g.payers}人`), cell('td', each, 'wari-strong'), cell('td', C.yen(g.pay * g.payers))]));
        });
        if (r.organizer) {
            lines.push(`幹事（${r.organizer.name}）：${C.yen(r.organizer.pay)}`);
            body.append(el('tr', { className: 'is-organizer' }, [el('th', { scope: 'row' }, [document.createTextNode(`幹事（${r.organizer.name}）`), el('small', { textContent: '残りを支払う人' })]), cell('td', '1人'), cell('td', C.yen(r.organizer.pay), 'wari-strong'), cell('td', C.yen(r.organizer.pay))]));
        }
        const summary = r.surplus ? `集める合計：${C.yen(r.collected)}（余り ${C.yen(r.surplus)}）` : `集める合計：${C.yen(r.collected)}（ぴったり）`;
        lines.push(summary);
        output = lines.join('\n');
        const head = el('thead', {}, [el('tr', {}, ['区分', '人数', '1人あたり', '小計'].map(text => el('th', { scope: 'col', textContent: text })))]);
        const table = el('table', { className: 'wari-table' }, [el('caption', { textContent: lines[0] }), head, body]);
        $('results').append(el('div', { className: 'wari-table-wrap' }, [table]), el('p', { className: 'wari-summary', textContent: summary }));
        $('status').textContent = r.surplus ? `計算しました。余りの${C.yen(r.surplus)}は幹事が預かるなどして使い道を決めてください。` : '計算しました。集める合計は支払額とぴったりです。';
    }
    function renderSettle(r) {
        const shareText = r.extra ? `1人 ${C.yen(r.base)}〜${C.yen(r.base + 1)}` : `1人 ${C.yen(r.base)}`;
        const lines = [`立て替えの合計 ${C.yen(r.total)}を${r.people.length}人で精算（${shareText}）`];
        const sign = n => n > 0 ? `+${C.yen(n)}（受け取る）` : n < 0 ? `−${C.yen(-n)}（払う）` : '±0円';
        const body = el('tbody', {}, r.people.map(p => el('tr', {}, [cell('th', p.name), cell('td', C.yen(p.paid)), cell('td', C.yen(p.share)), cell('td', sign(p.balance), p.balance > 0 ? 'is-plus' : p.balance < 0 ? 'is-minus' : '')])));
        body.querySelectorAll('th').forEach(th => { th.scope = 'row'; });
        const head = el('thead', {}, [el('tr', {}, ['名前', '立て替え', '負担額', '差額'].map(text => el('th', { scope: 'col', textContent: text })))]);
        const table = el('table', { className: 'wari-table' }, [el('caption', { textContent: lines[0] }), head, body]);
        const heading = el('h3', { className: 'wari-transfer-title', textContent: '支払い方（送金）' });
        let list;
        if (r.transfers.length) {
            list = el('ol', { className: 'wari-transfers' }, r.transfers.map(t => el('li', {}, [cell('span', t.from, 'wari-name'), cell('span', '→', 'wari-arrow'), cell('span', t.to, 'wari-name'), cell('span', C.yen(t.amount), 'wari-strong')])));
            r.transfers.forEach(t => lines.push(`${t.from} → ${t.to}：${C.yen(t.amount)}`));
        } else {
            list = el('p', { textContent: '全員の負担がそろっているので、精算は不要です。' });
            lines.push('精算は不要です。');
        }
        output = lines.join('\n');
        $('results').append(heading, list, el('div', { className: 'wari-table-wrap' }, [table]));
        $('status').textContent = r.transfers.length ? `${r.transfers.length}回の送金で精算できます。` : '精算は不要です。';
    }
    function calculate() {
        invalidate();
        try {
            if (mode() === 'settle') renderSettle(C.settle(readMembers()));
            else renderSplit(C.split(C.parseYen($('total').value, { min: 1, label: '合計金額' }), readGroups(), Number($('unit').value), $('settings').querySelector('input[name="rounding"]:checked').value));
            $('copy-result').disabled = false;
        } catch (error) { output = ''; $('results').replaceChildren(); $('status').textContent = error.message; }
    }
    function removeRow(button) {
        const row = button.closest('.wari-row');
        const container = row.parentElement;
        row.remove();
        if (container === $('groups')) { renumber(container, '区分'); $('add-group').disabled = false; }
        else { renumber(container, 'メンバー'); $('add-member').disabled = false; }
        invalidate();
    }
    $('settings').addEventListener('submit', event => { event.preventDefault(); calculate(); });
    $('settings').addEventListener('input', invalidate);
    $('settings').addEventListener('change', invalidate);
    $('settings').addEventListener('click', event => {
        const button = event.target.closest('button');
        if (!button) return;
        if (button.classList.contains('wari-remove')) removeRow(button);
        else if (button.id === 'add-group') { addGroup(); invalidate(); $('groups').lastElementChild.querySelector('input').focus(); }
        else if (button.id === 'add-member') { addMember(); invalidate(); $('members').lastElementChild.querySelector('input').focus(); }
    });
    $('copy-result').addEventListener('click', async () => {
        const current = revision;
        try {
            await navigator.clipboard.writeText(output);
            if (current === revision) $('status').textContent = '結果をコピーしました。';
        } catch {
            if (current === revision) $('status').textContent = 'コピーできませんでした。結果の文字を選択してコピーしてください。';
        }
    });
    addGroup({ count: 4, ratio: 1 });
    for (let i = 0; i < 3; i++) addMember();
    invalidate();
})();
