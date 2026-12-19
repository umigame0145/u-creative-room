const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { JSDOM } = require('jsdom');
function render(file, url) {
    const dom = new JSDOM(fs.readFileSync('u-t-on/' + file, 'utf8'), { url, runScripts: 'outside-only' });
    for (const path of ['common/site-data.js', 'common/site-manager.js']) vm.runInContext(fs.readFileSync('u-t-on/' + path, 'utf8'), dom.getInternalVMContext(), { filename: path });
    dom.window.document.dispatchEvent(new dom.window.Event('DOMContentLoaded'));
    return dom;
}
test('Shared navigation uses extensionless URLs and marks the current page', () => {
    const dom = render('tools/image-compare.html', 'https://u-t-on.com/tools/image-compare');
    try {
        const d = dom.window.document;
        const hrefs = [...d.querySelectorAll('#common-header a, #common-footer a, #menuDrawer a')].map(a => a.getAttribute('href'));
        assert.ok(hrefs.includes('/articles/') && hrefs.includes('/about') && hrefs.includes('/tools/video-frames'));
        assert.equal(hrefs.filter(href => /\.html(?:$|[#?])/.test(href)).length, 0);
        assert.equal(d.querySelector('#menuDrawer [aria-current="page"]').getAttribute('href'), '/tools/image-compare');
        assert.match(d.querySelector('.site-header img, .drawer-panel img').getAttribute('src'), /^\.\.\/common\/icon\//);
    } finally { dom.window.close(); }
});
test('Article pages resolve shared assets from the articles folder', () => {
    const dom = render('articles/index.html', 'https://u-t-on.com/articles/');
    try {
        const d = dom.window.document;
        assert.equal(d.querySelector('#menuDrawer [aria-current="page"]').getAttribute('href'), '/articles/');
        assert.match(d.querySelector('.drawer-panel img').getAttribute('src'), /^\.\.\/common\/icon\//);
        assert.equal(d.querySelectorAll('.article-card').length, 15);
    } finally { dom.window.close(); }
});
test('Canonical URLs and the sitemap use extensionless URLs', () => {
    const sitemap = fs.readFileSync('u-t-on/sitemap.xml', 'utf8');
    assert.doesNotMatch(sitemap, /\.html</);
    for (const slug of ['image-diff-rate', 'mosaic-leak', 'video-frame-rate', 'combine-screenshots', 'image-formats', 'roulette-weights', 'images-to-pdf', 'counter-counting', 'team-split-guide', 'amidakuji-guide', 'transparent-parts-guide', 'copy-pattan-guide', 'video-to-images-guide', 'choose-lottery-method', 'event-prep-guide']) {
        const html = fs.readFileSync(`u-t-on/articles/${slug}.html`, 'utf8');
        assert.match(html, new RegExp(`<link rel="canonical" href="https://u-t-on.com/articles/${slug}">`));
        assert.ok(sitemap.includes(`<loc>https://u-t-on.com/articles/${slug}</loc>`));
    }
});

test('Roulette guide is linked from the article list and both related tools', () => {
    const href = '/articles/roulette-weights';
    for (const file of ['articles/index.html', 'tools/my-roulette.html', 'tools/any-counter.html']) {
        const dom = new JSDOM(fs.readFileSync('u-t-on/' + file, 'utf8'));
        try {
            const selector = file.startsWith('articles/') ? '.article-card' : '[aria-label="関連記事"] a';
            assert.ok([...dom.window.document.querySelectorAll(selector)].some(a => a.getAttribute('href') === href), file);
        } finally { dom.window.close(); }
    }
    const dom = new JSDOM(fs.readFileSync('u-t-on/articles/roulette-weights.html', 'utf8'));
    try {
        const d = dom.window.document;
        for (const tool of ['my-roulette', 'any-counter']) {
            assert.ok(d.querySelector(`main a[href="/tools/${tool}"]`));
        }
        assert.equal(d.querySelector('meta[property="og:type"]').content, 'article');
        assert.ok(d.querySelector('.article-meta a[href="/about"]'));
        for (const a of d.querySelectorAll('.article-toc a')) {
            assert.ok(d.getElementById(a.hash.slice(1)), a.hash);
        }
        const measurement = JSON.parse(fs.readFileSync('u-t-on/common/examples/roulette-weights-measurement.json', 'utf8'));
        const rows = [...d.querySelector('#measurement + p + .table-scroll').querySelectorAll('tbody tr')];
        assert.equal(rows.length, measurement.samples.length);
        measurement.samples.forEach((sample, i) => {
            assert.equal(sample.a + sample.b, sample.n);
            const cells = [...rows[i].querySelectorAll('td')].map(td => td.textContent.replaceAll(',', ''));
            assert.equal(cells[0], String(sample.n));
            assert.equal(cells[1], `${sample.a}・${sample.b}`);
            assert.equal(cells[2], sample.percentage.replace('割合: ', '').replace('%', '％'));
            assert.equal(cells[3], sample.observedRatio.replace('観測比率: ', ''));
            assert.equal(sample.sdCount, Math.sqrt(sample.n * 0.25 * 0.75));
        });
    } finally { dom.window.close(); }
});

test('Counting guide has reciprocal links and working contents anchors', () => {
    const href = '/articles/counter-counting';
    for (const file of ['articles/index.html', 'tools/any-counter.html', 'articles/roulette-weights.html']) {
        const dom = new JSDOM(fs.readFileSync('u-t-on/' + file, 'utf8'));
        try { assert.ok(dom.window.document.querySelector(`a[href="${href}"]`), file); }
        finally { dom.window.close(); }
    }
    const dom = new JSDOM(fs.readFileSync('u-t-on/articles/counter-counting.html', 'utf8'));
    try {
        const d = dom.window.document;
        for (const href of ['/tools/any-counter', '/tools/my-roulette', '/articles/roulette-weights', '/articles/combine-screenshots']) {
            assert.ok(d.querySelector(`main a[href="${href}"]`), href);
        }
        for (const a of d.querySelectorAll('.article-toc a')) assert.ok(d.getElementById(a.hash.slice(1)), a.hash);
        assert.equal(d.querySelectorAll('script:not([src])').length, 0);
    } finally { dom.window.close(); }
});


test('Team split guide is discoverable and uses shared article structure without inline scripts', () => {
    const href = '/articles/team-split-guide';
    for (const file of ['articles/index.html', 'tools/team-split.html', 'tools/amidakuji.html', 'articles/roulette-weights.html']) {
        const dom = new JSDOM(fs.readFileSync('u-t-on/' + file, 'utf8'));
        try { assert.ok(dom.window.document.querySelector(`main a[href="${href}"]`), file); }
        finally { dom.window.close(); }
    }
    const dom = render('articles/team-split-guide.html', 'https://u-t-on.com' + href);
    try {
        const d = dom.window.document;
        for (const href of ['/tools/team-split', '/tools/amidakuji', '/articles/roulette-weights']) {
            assert.ok(d.querySelector(`main a[href="${href}"]`), href);
        }
        assert.equal(d.querySelector('meta[property="og:type"]').content, 'article');
        assert.equal(d.querySelector('meta[property="og:url"]').content, 'https://u-t-on.com' + href);
        assert.ok(d.querySelector('.article-meta a[href="/about"]'));
        assert.ok(d.querySelector('#common-header .site-header'));
        assert.ok(d.querySelector('#common-footer nav'));
        assert.ok(d.querySelector('.article-toc a'));
        for (const a of d.querySelectorAll('.article-toc a')) assert.ok(d.getElementById(a.hash.slice(1)), a.hash);
        assert.equal(d.querySelectorAll('script:not([src])').length, 0);
        for (const element of d.querySelectorAll('*')) {
            assert.ok([...element.attributes].every(attribute => !/^on/i.test(attribute.name)), element.tagName);
        }
    } finally { dom.window.close(); }
});

test('Amidakuji guide is discoverable and uses shared article structure without inline scripts', () => {
    const href = '/articles/amidakuji-guide';
    for (const file of ['articles/index.html', 'tools/amidakuji.html', 'tools/team-split.html', 'tools/my-roulette.html', 'articles/team-split-guide.html', 'articles/roulette-weights.html']) {
        const dom = new JSDOM(fs.readFileSync('u-t-on/' + file, 'utf8'));
        try { assert.ok(dom.window.document.querySelector(`main a[href="${href}"]`), file); }
        finally { dom.window.close(); }
    }
    const dom = render('articles/amidakuji-guide.html', 'https://u-t-on.com' + href);
    try {
        const d = dom.window.document;
        for (const href of ['/tools/amidakuji', '/articles/team-split-guide', '/articles/roulette-weights']) {
            assert.ok(d.querySelector(`main a[href="${href}"]`), href);
        }
        assert.equal(d.querySelector('meta[property="og:type"]').content, 'article');
        assert.equal(d.querySelector('meta[property="og:url"]').content, 'https://u-t-on.com' + href);
        assert.ok(d.querySelector('.article-meta a[href="/about"]'));
        assert.ok(d.querySelector('#common-header .site-header'));
        assert.ok(d.querySelector('#common-footer nav'));
        assert.ok(d.querySelector('.article-toc a'));
        for (const a of d.querySelectorAll('.article-toc a')) assert.ok(d.getElementById(a.hash.slice(1)), a.hash);
        assert.equal(d.querySelectorAll('script:not([src])').length, 0);
        for (const element of d.querySelectorAll('*')) {
            assert.ok([...element.attributes].every(attribute => !/^on/i.test(attribute.name)), element.tagName);
        }
    } finally { dom.window.close(); }
});

test('New guides are linked from the article list and their tools', () => {
    const pairs = { 'transparent-parts-guide': ['suke-touka', 'koko-ni-mosaic'], 'copy-pattan-guide': ['copy-pattan'], 'video-to-images-guide': ['video-frames', 'image-joiner'] };
    const list = new JSDOM(fs.readFileSync('u-t-on/articles/index.html', 'utf8'));
    try {
        for (const slug of Object.keys(pairs)) {
            assert.ok([...list.window.document.querySelectorAll('.article-card')].some(a => a.getAttribute('href') === `/articles/${slug}`), slug);
        }
    } finally { list.window.close(); }
    for (const [slug, tools] of Object.entries(pairs)) {
        for (const tool of tools) {
            const dom = new JSDOM(fs.readFileSync(`u-t-on/tools/${tool}.html`, 'utf8'));
            try {
                assert.ok([...dom.window.document.querySelectorAll('[aria-label="関連記事"] a')].some(a => a.getAttribute('href') === `/articles/${slug}`), `${tool} -> ${slug}`);
            } finally { dom.window.close(); }
        }
        const art = new JSDOM(fs.readFileSync(`u-t-on/articles/${slug}.html`, 'utf8'));
        try {
            const d = art.window.document;
            assert.equal(d.querySelectorAll('h1').length, 1);
            for (const a of d.querySelectorAll('.article-toc a')) assert.ok(d.getElementById(a.hash.slice(1)), a.hash);
            for (const tool of tools) assert.ok(d.querySelector(`main a[href="/tools/${tool}"]`), tool);
        } finally { art.window.close(); }
    }
});

test('Choosing and event guides are linked from the article list and their tools', () => {
    const pairs = { 'choose-lottery-method': ['amidakuji', 'my-roulette', 'team-split'], 'event-prep-guide': ['copy-pattan', 'amidakuji', 'team-split', 'any-counter'] };
    const list = new JSDOM(fs.readFileSync('u-t-on/articles/index.html', 'utf8'));
    try {
        for (const slug of Object.keys(pairs)) {
            assert.ok([...list.window.document.querySelectorAll('.article-card')].some(a => a.getAttribute('href') === `/articles/${slug}`), slug);
        }
    } finally { list.window.close(); }
    for (const [slug, tools] of Object.entries(pairs)) {
        for (const tool of tools) {
            const dom = new JSDOM(fs.readFileSync(`u-t-on/tools/${tool}.html`, 'utf8'));
            try {
                assert.ok([...dom.window.document.querySelectorAll('aside.tool-guide a')].some(a => a.getAttribute('href') === `/articles/${slug}`), `${tool} -> ${slug}`);
            } finally { dom.window.close(); }
        }
        const art = new JSDOM(fs.readFileSync(`u-t-on/articles/${slug}.html`, 'utf8'));
        try {
            const d = art.window.document;
            assert.equal(d.querySelectorAll('h1').length, 1);
            for (const a of d.querySelectorAll('.article-toc a')) assert.ok(d.getElementById(a.hash.slice(1)), a.hash);
            for (const tool of tools) assert.ok(d.querySelector(`main a[href="/tools/${tool}"]`), tool);
        } finally { art.window.close(); }
    }
});

test('Home page counts match the actual number of tools and articles', () => {
    const fs = require('node:fs');
    const home = fs.readFileSync('u-t-on/index.html', 'utf8');
    const toolCards = (home.match(/class="tool-card[\s"]/g) || []).length;
    assert.match(home, new RegExp(`<span id="tool-count" role="status">${toolCards}個のツール</span>`));
    assert.match(home, new RegExp(`${toolCards}のツールを`));
    const listing = fs.readFileSync('u-t-on/articles/index.html', 'utf8');
    const articles = new Set(listing.match(/href="\/articles\/[a-z0-9-]+"/g)).size;
    assert.equal(articles, fs.readdirSync('u-t-on/articles').filter(f => f.endsWith('.html') && f !== 'index.html').length);
    assert.match(home, new RegExp(`<span>全${articles}本</span>`));
});
