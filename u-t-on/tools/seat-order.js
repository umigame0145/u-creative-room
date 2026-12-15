(() => {
    'use strict';
    const $ = id => document.getElementById(id);
    const EMPTY = '（空席）';
    let output = '', revision = 0;
    function pick(max) {
        if (globalThis.crypto && globalThis.crypto.getRandomValues) {
            const limit = Math.floor(4294967296 / max) * max;
            const buffer = new Uint32Array(1);
            do { crypto.getRandomValues(buffer); } while (buffer[0] >= limit);
            return buffer[0] % max;
        }
        return Math.floor(Math.random() * max);
    }
    const mode = () => $('settings').querySelector('input[name="mode"]:checked').value;
    function invalidate() {
        revision++;
        output = '';
        $('results').replaceChildren();
        $('copy-result').disabled = true;
        $('regenerate').disabled = true;
        $('member-count').disabled = Boolean($('member-names').value.trim());
        $('seat-settings').hidden = mode() !== 'seats';
        $('status').textContent = '設定を確認して「決める」を押してください。';
    }
    function renderOrder(names) {
        output = names.map((name, i) => `${i + 1}番 ${name}`).join('\n');
        const list = document.createElement('ol'); list.className = 'seat-order-list';
        names.forEach(name => { const li = document.createElement('li'); li.textContent = name; list.append(li); });
        $('results').append(list);
        $('status').textContent = `${names.length}人の順番を決めました。`;
    }
    function renderSeats(grid, count) {
        const cols = grid[0].length;
        output = ['前（黒板・教卓側）', ...grid.map((row, r) => `前から${r + 1}列目：${row.map(name => name ?? EMPTY).join('／')}`)].join('\n');
        const table = document.createElement('table'); table.className = 'seat-table';
        const caption = document.createElement('caption'); caption.textContent = '前（黒板・教卓側）';
        const head = document.createElement('thead'); const headRow = document.createElement('tr');
        headRow.append(document.createElement('td'));
        for (let c = 0; c < cols; c++) { const th = document.createElement('th'); th.scope = 'col'; th.textContent = `左から${c + 1}`; headRow.append(th); }
        head.append(headRow);
        const body = document.createElement('tbody');
        grid.forEach((row, r) => {
            const tr = document.createElement('tr');
            const th = document.createElement('th'); th.scope = 'row'; th.textContent = `${r + 1}列目`; tr.append(th);
            row.forEach(name => { const td = document.createElement('td'); td.textContent = name ?? EMPTY; if (name === null) td.className = 'is-empty'; tr.append(td); });
            body.append(tr);
        });
        table.append(caption, head, body);
        const wrap = document.createElement('div'); wrap.className = 'seat-table-wrap'; wrap.append(table);
        $('results').append(wrap);
        const empty = grid.length * cols - count;
        $('status').textContent = `${count}人を${grid.length}列×${cols}席に配置しました${empty ? `（空席${empty}）` : ''}。`;
    }
    function generate() {
        invalidate();
        try {
            const list = SeatOrderCore.members(Number($('member-count').value), $('member-names').value);
            if (mode() === 'seats') renderSeats(SeatOrderCore.seats(list, Number($('row-count').value), Number($('col-count').value), pick, $('fill-mode').value), list.length);
            else renderOrder(SeatOrderCore.order(list, pick));
            $('copy-result').disabled = false;
            $('regenerate').disabled = false;
        } catch (error) { output = ''; $('results').replaceChildren(); $('status').textContent = error.message; }
    }
    $('settings').addEventListener('submit', event => { event.preventDefault(); generate(); });
    $('settings').addEventListener('input', invalidate);
    $('settings').addEventListener('change', invalidate);
    $('regenerate').addEventListener('click', generate);
    $('copy-result').addEventListener('click', async () => {
        const current = revision;
        try {
            await navigator.clipboard.writeText(output);
            if (current === revision) $('status').textContent = '結果をコピーしました。';
        } catch {
            if (current === revision) $('status').textContent = 'コピーできませんでした。結果の文字を選択してコピーしてください。';
        }
    });
    invalidate();
})();
