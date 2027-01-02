import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parse} from 'node:path';
import {runInNewContext} from 'node:vm';
const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const pairs = [
  ['apply.html', 'apply-en.html'],
  ['events.html', 'events-en.html'],
  ['event-2026-12-18-w5.html', 'event-2026-12-18-w5-en.html'],
  ['support.html', 'support-en.html'],
  ['event-2026-11-15-nxt.html', 'event-2026-11-15-nxt-en.html']
];
const pages = [...read('sitemap.xml').matchAll(/<loc>https:\/\/new-bee.club\/([^<]*)<\/loc>/g)].map(m=>m[1] || 'index.html');
const recaps = [...read('events.html').matchAll(/<article class="story-card"[^>]*>\s*<a href="(event-[^"]+\.html)"/g)].map(m => m[1]);
assert.equal(new Set(recaps).size, 14, 'public recap count');
for (const zh of recaps) {
  if (!pairs.some(([file]) => file === zh)) pairs.push([zh, zh.replace('.html', '-en.html')]);
}
for (const file of pages) {
  const html = read(file), english = html.includes('<html lang="en-NZ"');
  if (english) {
    const head = html.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i)?.[1] ?? '';
    const footer = html.match(/<footer\b[^>]*>([\s\S]*?)<\/footer>/i)?.[1] ?? '';
    const feeds = [...head.matchAll(/<link\b[^>]*>/gi)]
      .map(([link]) => link)
      .filter(link => /\brel=["']alternate["']/i.test(link) && /\btype=["']application\/rss\+xml["']/i.test(link))
      .map(link => link.match(/\bhref=["']([^"']+)["']/i)?.[1]);
    assert.equal(feeds[0], 'https://new-bee.club/feed-en.xml', file + ' must advertise the English feed first');
    for (const [url, label] of [['feed-en.xml', 'English RSS'], ['feed.xml', 'Chinese RSS']]) {
      assert(feeds.includes('https://new-bee.club/' + url), file + ' missing feed ' + url);
      assert(footer.includes('href="' + url + '">' + label + '</a>'), file + ' missing footer link ' + label);
    }
  }
  // In bilingual event programmes the illustration and scannable QR may be shared,
  // but every text-bearing poster and its thumbnail must use the English edition.
  if (english && file.startsWith('event-') && html.includes('class="tea-programme"')) {
    const original = read(file.replace('-en.html', '.html'));
    const posters = page => [...page.matchAll(/<a [^>]*href="(assets\/events\/[^"]+\.(?:jpg|webp|png))"[^>]*>([\s\S]*?)<\/a>/g)]
      .map(([,full,body]) => [full, body.match(/<img [^>]*src="([^"]+)"/)?.[1]]);
    const localise = path => path.replace(/\/([^/]+)$/, '/en/$1');
    const expected = posters(original).map(([full,thumb]) => {
      const isThumbnail = thumb && parse(thumb).name === parse(full).name;
      return [localise(full), isThumbnail ? localise(thumb) : thumb];
    });
    assert(expected.length, file + ': missing source posters');
    assert.deepEqual(posters(html), expected, file + ': check English poster links and thumbnails');
  }
  const header = html.match(/<header class="site-header">[\s\S]*?<\/header>/)[0];
  for (const type of ['desktop-nav', 'mobile-nav']) {
    const nav = header.match(new RegExp('<nav class="' + type + '"[^>]*>[\\s\\S]*?<\\/nav>'))[0];
    assert(nav.includes('href="' + (english ? 'support-en.html' : 'support.html') + '"'), file + ': ' + type);
  }
}
for (const [zh, en] of pairs) {
  for (const [file, other, lang] of [[zh,en,'zh-CN'],[en,zh,'en-NZ']]) {
    const html = read(file);
    assert(html.includes('<html lang="' + lang + '"'));
    assert(html.includes('rel="canonical" href="https://new-bee.club/' + file + '"'));
    assert(html.includes('class="language-link" href="' + other + '"'));
    for(const [target,locale] of [[zh,'zh-CN'],[en,'en-NZ']]) assert(html.includes('hreflang="' + locale + '" href="https://new-bee.club/' + target + '"'));
  }
}
const archive = read('events-en.html');
for(const [type,count] of Object.entries({keynote:7,workshop:4,member:1,support:1,founding:1})) {
  assert.equal([...archive.matchAll(new RegExp('data-category="' + type + '"','g'))].length,count,type);
}
for(const card of archive.match(/<article class="story-card" data-category="keynote">[\s\S]*?<\/article>/g)) assert(card.includes('class="story-speaker">Speaker:'));
assert(!archive.includes('Read recap (Chinese)'));
const origin = 'https://new-bee.club/';
const translated = recaps.map(f => f.replace('.html', '-en.html'));
const englishCards = [...archive.matchAll(/<article class="story-card"[^>]*>\s*<a href="(event-[^"]+\.html)"/g)].map(m => m[1]);
assert.deepEqual(englishCards, translated, 'English cards should open complete English recaps in date order');
const collection = JSON.parse(archive.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
assert.deepEqual(collection.mainEntity.itemListElement.map(x => x.url), translated.map(file => origin + file));
for (const [page, targets] of [['events.html',translated],['events-en.html',recaps]]) {
  const links = [...read(page).matchAll(/class="story-edition" href="([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual(links, targets, page + ': each card needs the same event in the other language');
}
const guide = read('new-zealand-ai-club.html').match(/<main\b[\s\S]*?<\/main>/)[0];
for (const source of [...recaps, ...translated]) {
  assert(guide.includes('href="' + source), 'missing bilingual event reference in guide: ' + source);
}
const feed = read('feed-en.xml');
assert.equal((feed.match(/<item>/g) ?? []).length, recaps.length);
const article = html => html.match(/<main\b[\s\S]*?<\/main>/)[0];
// The primary action takes a visitor to the form. The membership explainer is separate.
for (const file of [...pages.filter(f => f.endsWith('-en.html') || f === 'new-zealand-ai-club.html'), 'event-2026-11-28-e2-en.html']) {
  const html = read(file);
  const action = html.match(/<a\b[^>]*class="nav-join"[^>]*>/)?.[0];
  const href = action?.match(/href="([^"]+)"/)?.[1];
  assert.equal(href, file === 'apply-en.html' ? '#application-form' : 'apply-en.html', file + ': English application route');
}
assert(read('apply-en.html').includes('id="application-form"'));

// A downloaded sheet must lead back to the exercise in either language.
const worksheets = [
  ['booking-change-check.txt', 'event-2026-06-05-w1', 'booking-check'],
  ['w2-content-brief.txt', 'event-2026-07-17-w2', 'six-step-workflow'],
  ['w3-one-coin.txt', 'event-2026-09-04-w3', 'one-coin'],
  ['k2-meeting-check.txt', 'event-2026-06-26-k2', 'meeting-check']
];
for (const [name, stem, id] of worksheets) {
  const path = 'assets/resources/' + name;
  const urls = read(path).split(/\s+/);
  for (const suffix of ['.html', '-en.html']) {
    const file = stem + suffix;
    const url = origin + file + '#' + id;
    assert(urls.includes(url), name + ': missing link to ' + url);
    const body = article(read(file));
    assert.equal(body.split('id="' + id + '"').length, 2, file + ': missing or duplicate #' + id);
    assert(body.includes('href="' + path + '" download'), file + ': missing download for ' + name);
  }
}
assert(read('assets/resources/w2-content-brief.txt').split(/\s+/).includes(origin + 'new-zealand-ai-club.html#content-workflow'));
// Each shared exercise must work both as a landing page and without client-side switching.
const contentGuides = ['xin-xilan-ai-club.html', 'new-zealand-ai-club.html'];
const guideExercises = [
  ['booking-check', 'event-2026-06-05-w1', 'booking-check', 'booking-change-check.txt'],
  ['content-workflow', 'event-2026-07-17-w2', 'six-step-workflow', 'w2-content-brief.txt'],
  ['business-workflow', 'event-2026-06-26-k2', 'meeting-check', 'k2-meeting-check.txt'],
  ['family-practice', 'event-2026-10-15-k6', 'family-week']
];
for (const file of contentGuides) {
  const body = article(read(file));
  const paired = read(file).match(/<script src="assets\/event-passage\.js[^"]*" data-shared-sections="([^"]+)" defer>/)?.[1].split(/\s+/);
  assert(paired, file + ': missing guide language settings');
  for (const id of paired) {
    for (const guide of contentGuides) {
      assert.equal(article(read(guide)).split('id="' + id + '"').length, 2, guide + ': missing or duplicate #' + id);
    }
  }
  for (const [id, event, section, sheet] of guideExercises) {
    const context = file + '#' + id;
    assert(paired.includes(id), context + ': must keep this section on language change');
    const card = body.match(new RegExp('<article\\b[^>]*\\bid="' + id + '"[^>]*>([\\s\\S]*?)</article>'))?.[1];
    assert(card, context + ': missing resource');
    const links = [...card.matchAll(/<a\b[^>]*>/g)].map(([tag]) => tag);
    if (sheet) {
      assert(links.some(tag => tag.includes('href="assets/resources/' + sheet + '"') && /\sdownload\b/.test(tag)),
        context + ': missing worksheet ' + sheet);
    }
    for (const [suffix, lang] of [['.html', 'zh-CN'], ['-en.html', 'en-NZ']]) {
      const target = event + suffix + '#' + section;
      assert(links.some(tag => tag.includes('href="' + target + '"') && tag.includes('hreflang="' + lang + '"')),
        context + ': missing direct link to ' + target);
      assert(article(read(event + suffix)).includes('id="' + section + '"'), target + ': missing destination');
    }
    for (const index of ['llms.txt', 'llms-full.txt']) {
      assert(read(index).includes(origin + context), index + ': missing ' + context);
    }
  }
}

const meetingSheet = 'assets/resources/k2-meeting-check.txt';
const exercise = read(meetingSheet);
const methods = [
  ['event-2026-06-26-k2', ['workflow-checklist', 'meeting-check']],
  ['event-2026-07-17-w2', ['six-step-workflow', 'human-checkpoints', 'practice-brief', 'customer-reply']],
  ['event-2026-10-15-k6', ['family-week', 'five-questions']]
];
for (const [stem, ids] of methods) {
  for (const suffix of ['.html', '-en.html']) {
    const file = stem + suffix;
    const source = read(file);
    const body = article(source);
    const head = body.match(/<header class="article-head">[\s\S]*?<\/header>/)?.[0];
    for (const id of ids) {
      assert(head?.includes('href="#' + id + '"'), file + ': no shortcut for ' + id);
      assert.equal(body.split('id="' + id + '"').length, 2, file + ': non-unique or missing ' + id);
      for (const guide of ['llms.txt', 'llms-full.txt']) {
        assert(read(guide).includes(origin + file + '#' + id), guide + ': ' + file + '#' + id);
      }
    }
    if (!ids.includes('meeting-check')) continue;
    const post = [...source.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
      .map(m => JSON.parse(m[1])).find(item => item['@type'] === 'BlogPosting');
    assert.equal(post.hasPart.url, origin + meetingSheet);
    assert.deepEqual(post.hasPart.inLanguage, ['zh-CN', 'en-NZ']);
    assert.equal(post.hasPart.encodingFormat, 'text/plain');
    assert(exercise.includes(origin + file + '#meeting-check'));
    assert(body.includes('href="' + meetingSheet + '" download'));
    const guide = read(suffix === '.html' ? 'ai-enthusiasts-new-zealand.html' : 'new-zealand-ai-club.html');
    assert(guide.includes('href="' + file + '#meeting-check"'));
    assert(guide.includes('href="' + meetingSheet + '" download'));
  }
}
for (const label of ['[A]', '[B]', '[C]', '核对单', '[Checks]', '待确认', 'unconfirmed']) {
  assert(exercise.includes(label), 'Missing meeting check material ' + label);
}

const resources = html => [...html.matchAll(/(?:src|srcset|poster|id)="([^"]+)"|href="((?:assets\/|docs\/|https:\/\/mp\.weixin\.qq\.com\/)[^"]+)"/g)].map(m => m[1] || m[2]);
const structure = html => [...html.matchAll(/<(p|li|h[1-6]|video|figure|figcaption|img|blockquote|td|textarea|tr|a)\b/g)].map(m => m[1]);
for (const [index, zh] of recaps.entries()) {
  const en = translated[index], html = read(en);
  assert(pages.includes(zh) && pages.includes(en), en + ': both versions in sitemap');
  assert(!/<meta name="robots"[^>]+noindex/i.test(html), en);
  assert(feed.includes('<link>' + origin + en + '</link>'), en + ': missing RSS item');
  for (const file of ['llms.txt','llms-full.txt']) assert(read(file).includes(origin + en), file + ': ' + en);
  if (en.endsWith('-nxt-en.html')) continue; // Distinct bilingual media, tested below.
  const english = article(html), original = article(read(zh));
  assert.deepEqual(structure(english), structure(original), en + ': align sections, captions and paragraphs');
  assert.deepEqual(resources(english), resources(original), en + ': retain media, anchors and primary sources');
  assert(!/[\u3400-\u9fff]/.test(english.replace(/<[^>]+>/g,'')), en + ': untranslated text');
  // A language switch must point at the same passage. Related reading stays in-language.
  for (const [body, target, locale] of [[english, zh, 'zh-CN'], [original, en, 'en-NZ']]) {
    for (const [tag, href] of body.matchAll(/<a\b[^>]*href="(event-[^"]+)"[^>]*>/g)) {
      const [file, id] = href.split('#');
      const switchLink = tag.includes('edition-section');
      if (switchLink) {
        assert.equal(file, target, tag);
        assert(tag.includes('hreflang="' + locale + '"'), tag);
        assert(id && body.includes('id="' + id + '"') && article(read(target)).includes('id="' + id + '"'), tag);
      } else {
        assert.equal(file.endsWith('-en.html'), body === english, 'Wrong related edition: ' + tag);
      }
    }
  }
  const passages = [...original.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]).filter(id => id !== 'main');
  if (passages.length) {
    for (const source of [html, read(zh)]) {
      assert(source.includes('<script src="assets/event-passage.js" defer></script>'), zh + ': missing section switch');
    }
  }
  for (const [f, target, key, language] of [[zh,en,'workTranslation','zh-CN'],[en,zh,'translationOfWork','en-NZ']]) {
    const html = read(f);
    const post = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m => JSON.parse(m[1])).find(x => x['@type'] === 'BlogPosting');
    assert.equal(post.inLanguage, language, f);
    assert.equal(post[key]['@id'], origin + target + '#article', f);
    assert.equal(post.mainEntityOfPage, origin + f, f);
    assert(html.includes('class="mobile-secondary" href="' + target + '"'), f);
    for (const [,link,id] of article(html).matchAll(/href="([^"#]*\.html)?#([^"]+)"/g))
      assert(read(link || f).includes('id="' + id + '"'), f + ': broken section ' + id);
  }
}
assert(archive.includes('event-2026-11-15-nxt-en.html'));
const detail=read('event-2026-11-15-nxt-en.html');
for(const phrase of ['55:52','NZ$300','NZ$325','NZ$700','has not verified individual payments','original English audio','Chinese PDF','replay.m3u8']) assert(detail.includes(phrase),phrase);
for(const project of ['Battle Towear','BLOCKED','Kata AI','SocialMaxing','Squadup','TakTic','Infinite Library','Backpack']) assert(detail.includes(project));
assert(!detail.includes('hls/index.m3u8'));
const schemas=[...detail.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m=>JSON.parse(m[1]));
assert.equal(schemas.find(s=>s['@type']==='Event').organizer.name,'NXT');
assert.equal(schemas.find(s=>s['@type']==='VideoObject').duration,'PT55M52S');
assert(read('assets/support-video.js').includes('Retry playback'));
assert(read('assets/site.js').includes("' events'"));
for (const lang of ['en-NZ', 'zh-CN']) {
  const handlers = {}, button = {addEventListener:()=>{}}, status = {};
  const video = {addEventListener:(type, callback)=>{handlers[type]=callback}};
  const document = {
    documentElement:{lang},
    querySelector:selector=>selector.startsWith('video') ? video : button,
    getElementById:()=>status
  };
  runInNewContext(read('assets/support-video.js'), {document, window:{addEventListener:()=>{}}});
  handlers.error();
  assert.equal(button.textContent, lang==='en-NZ' ? '↻ Retry playback' : '↻ 重试播放');
  assert(status.textContent.includes(lang==='en-NZ' ? 'Playback failed' : '播放遇到问题'));
}

// Check the public examples at their actual, paired destinations.
for (const [stem, id] of [['06-05-w1', 'booking-check'], ['07-17-w2', 'practice-brief'],
                          ['09-04-w3', 'one-coin'], ['10-15-k6', 'family-week']]) {
  for (const suffix of ['', '-en']) {
    const file = 'event-2026-' + stem + suffix + '.html';
    const other = 'event-2026-' + stem + (suffix ? '' : '-en') + '.html';
    assert(article(read(file)).includes('href="' + other + '#' + id + '"'), file + ': direct translated practice');
  }
}
for (const suffix of ['', '-en']) {
  const file = 'event-2026-09-04-w3' + suffix + '.html';
  const body = article(read(file));
  assert.equal((body.match(/<details name="one-coin">/g) || []).length, 2);
  const worksheet = 'assets/resources/w3-one-coin.txt';
  const lesson = origin + file + '#one-coin';
  assert(body.includes('href="' + worksheet + '" download'));
  assert(read(worksheet).includes(lesson));
  for (const index of ['llms.txt', 'llms-full.txt']) assert(read(index).includes(lesson));
  const post = [...read(file).matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
    .map(m => JSON.parse(m[1])).find(x => x['@type'] === 'BlogPosting');
  assert.equal(post.hasPart.url, lesson);
  assert.equal(post.hasPart.encoding.contentUrl, origin + worksheet);
  assert(article(read('event-2026-12-18-w5' + suffix + '.html')).includes('event-2026-06-05-w1' + suffix + '.html#booking-check'));
  assert(article(read('event-2026-11-14-k7' + suffix + '.html')).includes('event-2026-09-25-k5' + suffix + '.html#product-market'));
}

// Links to the exercise must work before the archive filters or language switch run.
for (const suffix of ['.html', '-en.html']) {
  const meeting = 'event-2026-06-26-k2' + suffix + '#meeting-check';
  const w2 = 'event-2026-07-17-w2' + suffix;
  const brief = w2 + '#practice-brief';
  const reply = w2 + '#customer-reply';
  const notes = article(read('event-2026-06-26-k2' + suffix))
    .match(/<h2 id="meeting-check">([\s\S]*?)<\/h2>([\s\S]*?)<h2/)?.[2];
  assert(notes?.includes('href="' + reply + '"'), 'Missing return from K2 to ' + reply);
  const guide = read(suffix === '.html' ? 'xin-xilan-ai-club.html' : 'new-zealand-ai-club.html');
  const card = article(guide).match(/<article[^>]+id="content-workflow">([\s\S]*?)<\/article>/)?.[1];
  assert(card?.includes('href="' + reply + '"'), 'Missing guide link to ' + reply);
  const exercise = article(read('events' + suffix)).match(/<p id="customer-update">([\s\S]*?)<\/p>/)?.[1];
  for (const href of [meeting, brief, reply]) {
    assert(exercise?.includes('href="' + href + '"'), 'Archive exercise must link to ' + href);
  }
  assert(article(read('apply' + suffix)).includes('href="' + brief + '"'), 'Missing public example on apply' + suffix);
  const worksheet = article(read(w2)).match(/<section aria-labelledby="practice-brief">([\s\S]*?)<\/section>/)?.[1];
  assert(worksheet?.includes('href="' + meeting + '"') && worksheet.includes('<textarea id="content-brief-template" readonly'), w2);
  // A saved copy has to stand on its own, including when opened away from the website.
  const file = read('assets/resources/w2-content-brief.txt');
  const halves = file.split('\nEnglish worksheet\n');
  assert.equal(halves.length, 2, 'Missing English worksheet boundary');
  const local = suffix === '.html' ? halves[0].split('\n中文填写区\n')[1] : halves[1];
  const form = worksheet.match(/<textarea id="content-brief-template"[^>]*>([\s\S]*?)<\/textarea>/)?.[1].trim();
  assert(form && local?.includes(form), 'Keep the copyable fields in the download for ' + w2);
  const links = local.trim().split(/\r?\n/).filter(line => line.startsWith(origin));
  assert.deepEqual(links, [origin + meeting, origin + reply], 'From notes to replies in the same language for ' + w2);
  for (const source of ['[A]', '[B]', '[C]']) assert(local.includes(source), 'Missing meeting note ' + source);
  const sample = worksheet.split('<h3 id="customer-reply">')[1];
  assert(sample?.includes('href="' + meeting + '"'), 'Missing meeting notes at ' + reply);
  const other = 'event-2026-07-17-w2' + (suffix === '.html' ? '-en.html' : '.html');
  assert(sample.includes('href="' + other + '#customer-reply"'), 'Missing reply translation at ' + reply);
  const post = [...read(w2).matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
    .map(m => JSON.parse(m[1])).find(record => record['@type'] === 'BlogPosting');
  assert.equal(post.hasPart.url, origin + brief);
  assert.equal(post.hasPart.inLanguage, post.inLanguage);
  assert.equal(post.hasPart.encoding.contentUrl, origin + 'assets/resources/w2-content-brief.txt');
  for (const [stem, ids] of [
    ['events', 'w5-notice latest-recap past-invitation archive-title customer-update'],
    ['event-2026-11-15-nxt', 'replay projects awards'],
    ['event-2026-12-18-w5', 'talks live']
  ]) {
    const page = read(stem + suffix);
    assert(page.includes('<script src="assets/event-passage.js" data-shared-sections="' + ids + '" defer></script>'), stem + suffix);
    for (const id of ids.split(' ')) {
      assert.equal(article(page).split('id="' + id + '"').length, 2, stem + suffix + '#' + id);
    }
  }
}

// Page links stay valid without JavaScript. The enhancement should only pass on shared article anchors.
for (const sharedSections of [undefined, 'one-coin']) {
  const makeLink = href => ({
    getAttribute: () => href,
    setAttribute: (name, value) => { assert.equal(name, 'href'); href = value; }
  });
  const target = 'event-2026-09-04-w3-en.html';
  const links = [makeLink(target), makeLink(target), makeLink(target), makeLink('events.html')];
  const events = {};
  const document = {
    currentScript: {dataset: {sharedSections}},
    querySelector: () => links[0],
    querySelectorAll: () => links,
    getElementById: id => ['story-game', 'one-coin', 'nav'].includes(id)
      ? {closest: selector => selector === 'main' && id !== 'nav'} : null
  };
  const location = {hash: '#story-game'};
  runInNewContext(read('assets/event-passage.js'), {
    document, location, addEventListener: (type, listener) => { events[type] = listener; }
  });
  for (const hash of ['#story-game', '#one-coin', '#missing', '#nav', '']) {
    location.hash = hash;
    events.hashchange();
    for (const link of links.slice(0, 3)) {
      const paired = hash === '#one-coin' || (!sharedSections && hash === '#story-game');
      assert.equal(link.getAttribute('href'), target + (paired ? hash : ''));
    }
    assert.equal(links[3].getAttribute('href'), 'events.html');
  }
}
console.log(`BILINGUAL CHECK PASSED: ${pages.length} public navigation routes, reciprocal language pairs, 14 full recaps, English feed, matching sections and media, speaker credits, complete S01 content and safe shared video.`);
