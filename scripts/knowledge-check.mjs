#!/usr/bin/env node
// Evidence and navigation checks, not a prediction of rankings or AI citations.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join, dirname } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const base = "https://new-bee.club/";
const read = file => readFileSync(join(root, file), "utf8");
const hubFile = "ai-enthusiasts-new-zealand.html";
const hub = read(hubFile);
const pages = [
  hubFile, "chinese-ai-club-nz.html", "xin-xilan-ai-club.html",
  "auckland-ai-club.html", "new-zealand-ai-club.html",
  "event-2026-06-26-k2.html", "event-2026-07-17-w2.html",
  "event-2026-10-15-k6.html"
];
const schemas = html => [...html.matchAll(/<script\b[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)]
  .flatMap(([, raw]) => { const data = JSON.parse(raw); return data["@graph"] ?? [data]; });
const text = html => html.replace(/<[^>]*>/g, "").replace(/\s+/g, "");
const sitemapDates = new Map([...read("sitemap.xml").matchAll(/<url>\s*<loc>([^<]+)<\/loc>\s*<lastmod>([^<]+)<\/lastmod>/g)]
  .map(([, url, date]) => [url, date]));
const itemList = schemas(hub).find(item => item["@type"] === "ItemList");
assert.equal(itemList.numberOfItems, 5);
assert.equal(itemList.itemListElement.length, 5);
for (const item of itemList.itemListElement) {
  const fragment = new URL(item.url).hash.slice(1);
  const article = hub.match(new RegExp(`<article\\b[^>]*id="${fragment}"[^>]*>([\\s\\S]*?)<\\/article>`))?.[1];
  assert.ok(article, `visible route: ${fragment}`);
  assert.ok(text(article).includes(text(item.name)), `schema route name matches visible text: ${fragment}`);
}
// The public recap grid is separate from upcoming invitations on the same page.
const recapGrid = read("events.html").match(/<div\b[^>]*class="archive-grid"[^>]*>([\s\S]*?)<\/section>/)?.[1];
assert.ok(recapGrid, "public recap grid is present");
// Count events once even when a card also offers a translation.
const archive = [...new Set([...recapGrid.matchAll(/href="(event-[^"#]+\.html)"/g)].map(([, file]) => file.replace("-en.html", ".html")))];
const visibleInventory = text(hub).match(/的(\d+)份活动记录/);
assert.ok(visibleInventory, "learning guide exposes its dated activity inventory");
assert.ok(archive.length > 0, "activity archive is populated");
assert.equal(archive.length, Number(visibleInventory[1]), "visible learning inventory matches the current published archive");
for (const file of archive) assert.ok(hub.includes(`href="${file}`), `learning guide must link its cited activity: ${file}`);

for (const file of pages) {
  const source = read(file);
  const main = source.match(/<main\b[^>]*>([\s\S]*?)<\/main>/)?.[1] ?? "";
  assert.ok(main);
  for (const [, href] of main.matchAll(/<a\b[^>]*href="([^"]+)"/g)) {
    const url = new URL(href, base + file);
    if (url.origin !== new URL(base).origin || !url.hash) continue;
    // Presentation slide routes are JavaScript hashes, not element IDs.
    if (url.pathname.startsWith("/pre/")) continue;
    const target = url.pathname === "/" ? "index.html" : url.pathname.slice(1);
    assert.ok(read(target).includes(`id="${decodeURIComponent(url.hash.slice(1))}"`), `${file}: broken link ${href}`);
  }
  assert.ok(!/<(?:section|article|p|h[1-6])\b[^>]*(?:\shidden(?:\s|=|>)|aria-hidden="true"|style="[^"]*(?:display\s*:\s*none|visibility\s*:\s*hidden))/i.test(main), `${file}: no hidden text`);
  const schema = schemas(source).find(item => ["BlogPosting", "WebPage", "CollectionPage"].includes(item["@type"]));
  assert.match(schema.dateModified, /^\d{4}-\d{2}-\d{2}$/, `${file}: content update date`);
  assert.equal(schema.dateModified, sitemapDates.get(base + file), `${file}: sitemap and content update dates agree`);
}
for (const [file, language] of [["new-zealand-ai-club.html", "en-NZ"], ["xin-xilan-ai-club.html", "zh-CN"]]) {
  const source = read(file);
  const graph = schemas(source);
  const page = graph.find(item => item["@type"] === "WebPage");
  assert.equal(page.inLanguage, language, `${file}: language-specific guide`);
  assert.equal(page.isAccessibleForFree, true, `${file}: public page access`);
  const accessSection = source.match(/<section\b[^>]*id="public-access"[^>]*>([\s\S]*?)<\/section>/)?.[1];
  assert.ok(accessSection, `${file}: visible public-access explanation`);
  assert.match(source, /1,299 NZD|NZD 1,299/, `${file}: public access must not imply free membership`);
  const faq = graph.find(item => item["@type"] === "FAQPage");
  const visibleFaq = [...source.matchAll(/<details class="faq-item"><summary><h3>(.*?)<\/h3><\/summary><div class="faq-answer"><p>(.*?)<\/p><\/div><\/details>/g)];
  assert.equal(faq.mainEntity.length, visibleFaq.length, `${file}: FAQ count matches visible questions`);
  for (const [i, [, question, answer]] of visibleFaq.entries()) {
    assert.equal(text(faq.mainEntity[i].name), text(question), `${file}: FAQ question matches visible text`);
    assert.equal(text(faq.mainEntity[i].acceptedAnswer.text), text(answer), `${file}: FAQ answer matches visible text`);
  }
}
const english = read("new-zealand-ai-club.html");
for (const fragment of ["content-workflow", "business-workflow", "family-practice", "organisation-sources"]) {
  assert.ok(english.includes(`id="${fragment}"`), `visible English source section: ${fragment}`);
  for (const file of ["llms.txt", "llms-full.txt"]) {
    assert.ok(read(file).includes(`${base}new-zealand-ai-club.html#${fragment}`), `${file}: English source discovery`);
  }
}
const w2 = read("event-2026-07-17-w2.html");
for (const term of ["真实资料", "项目规则", "AI 选题", "人工判断", "内容包", "人工发布", "选题确认", "事实核验", "风险检查", "最终发布"]) {
  assert.ok(w2.includes(term), `W2 method: ${term}`);
}
assert.ok(w2.includes("不是讲者逐字引语"));
assert.ok(read("event-2026-06-26-k2.html").includes("不代表某个系统已经通过验证"));
assert.ok(read("event-2026-10-15-k6.html").includes('href="pre/k6/#49"'));
assert.ok(read("event-2026-10-15-k6.html").includes("不是对学习效果的研究结论"));
for (const file of ["pre/index.html", "pre/k6/index.html", "pre/k6-qa/index.html", "k6-talk.html"]) {
  assert.match(read(file), /<meta\b[^>]*name="robots"[^>]*content="[^"]*noindex/, `${file}: retain presentation index boundary`);
}
for (const file of ["llms.txt", "llms-full.txt", "feed.xml"]) {
  const source = read(file);
  for (const fragment of ["six-step-workflow", "workflow-checklist", "family-week"]) {
    assert.ok(source.includes("#" + fragment), `${file}: source link for ${fragment}`);
  }
}

// Keep the two sitemap variants and dated articles in sync, including older recaps.
const pageMap = new Map([...read("sitemap-pages.xml").matchAll(/<url>\s*<loc>([^<]+)<\/loc>\s*<lastmod>([^<]+)<\/lastmod>/g)]
  .map(([, url, date]) => [url, date]));
for (const [url, lastmod] of sitemapDates) {
  assert.equal(pageMap.get(url), lastmod, url + ": sitemap dates disagree");
  const file = new URL(url).pathname.slice(1) || "index.html";
  for (const item of schemas(read(file))) {
    if (item.dateModified && ["BlogPosting", "WebPage", "CollectionPage"].includes(item["@type"])) {
      assert.equal(item.dateModified, lastmod, file + ": dated article and sitemap disagree");
    }
  }
}
// Each claim in a guide should open the exact passage a reader can verify.
const booking = "event-2026-06-05-w1.html#booking-check";
const englishSource = href => href.replace(".html#", "-en.html#");
const englishBooking = "new-zealand-ai-club.html#booking-check";
const worksheet = "assets/resources/booking-change-check.txt";
const passages = [
  "event-2026-05-04.html#industry-brief",
  "event-2026-09-04-w3.html#story-game",
  "event-2026-10-15-k6.html#listeningdesk",
  "event-2026-11-14-k7.html#first-playable"
];
for (const file of ["chinese-ai-club-nz.html", "new-zealand-ai-club.html", "xin-xilan-ai-club.html", hubFile]) {
  const html = read(file);
  const page = schemas(html).find(item => ["WebPage", "CollectionPage"].includes(item["@type"]));
  const main = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/)?.[1] ?? "";
  const visibleLinks = new Set([...main.matchAll(/<a\b[^>]*href="([^"]+)"/g)]
    .map(([, href]) => new URL(href, base + file).href));
  const citedExamples = file === hubFile ? [] : file === "xin-xilan-ai-club.html" ? passages.slice(0, 3) : passages;
  for (const href of [...citedExamples, booking]) {
    assert.ok(page.citation.includes(base + (file === "new-zealand-ai-club.html" ? englishSource(href) : href)), file + ": missing source " + href);
  }
  for (const url of page.citation) assert.ok(visibleLinks.has(url), file + ": citation outside article " + url);
  assert.equal(page.publisher["@id"], base + "#organization");
}
for (const href of [booking, englishBooking, ...passages, ...[booking, ...passages].map(englishSource)]) {
  const [file, id] = href.split("#");
  assert.equal(read(file).split('id="' + id + '"').length, 2, file + ": unique section " + id);
}
for (const file of ["llms.txt", "llms-full.txt", "events-en.html"]) {
  const links = file.endsWith(".txt") ? [booking, englishBooking, worksheet, ...passages, ...[booking, ...passages].map(englishSource)] : [englishSource(booking), englishBooking];
  for (const href of links) {
    assert.ok(read(file).includes(file.endsWith(".txt") ? base + href : 'href="' + href + '"'), file + ": " + href);
  }
}
const workshop = read(booking.split("#")[0]);
const recap = schemas(workshop).find(item => item["@type"] === "BlogPosting");
assert.equal(recap.hasPart.url, base + worksheet);
assert.deepEqual(recap.hasPart.inLanguage, ["zh-CN", "en-NZ"]);
assert.equal(recap.dateModified, sitemapDates.get(base + booking.split("#")[0]));
for (const html of [workshop, english, hub]) assert.ok(html.includes('href="' + worksheet + '" download'));
for (const term of ["B-17", "B-71", "10:30", "14:00", "核对", "Checks"]) assert.ok(read(worksheet).includes(term));

console.log("KNOWLEDGE CHECK PASSED: 5 paths, " + archive.length + " activity records, 4 member examples, bilingual booking exercise, matching sources and presentation noindex boundaries.");
