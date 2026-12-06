import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'dist');
const read = (file) => fs.readFile(file, 'utf8');
const write = (file, value) => fs.writeFile(file, value, 'utf8');
const esc = (v = '') => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const url = (v = '') => {
  const s = String(v).trim();
  if (/^(?:https?:|mailto:|tel:|\/|#)/i.test(s) || /^[a-z0-9._~/-]+(?:[?#][a-z0-9._~/?#=&%-]*)?$/i.test(s)) return esc(s);
  return '#';
};

function parseFrontmatter(raw, filename) {
  const m = raw.match(/^---\s*\r?\n([\s\S]*?)\r?\n---\s*(?:\r?\n([\s\S]*))?$/);
  if (!m) throw new Error(`Front matter manquant ou invalide : ${filename}`);
  const data = YAML.parse(m[1]) || {};
  if (m[2]?.trim()) data.body = m[2].trim();
  return data;
}

async function collection(folder) {
  const files = await fs.readdir(folder).catch(() => []);
  const rows = [];
  for (const name of files.filter((n) => /\.md$/i.test(n)).sort()) {
    rows.push({ ...parseFrontmatter(await read(path.join(folder, name)), name), _slug: path.basename(name, '.md') });
  }
  return rows;
}

function replace(html, pattern, value, label) {
  if (!pattern.test(html)) throw new Error(`Bloc HTML introuvable : ${label}`);
  return html.replace(pattern, value);
}

function splitTitle(title = '', hero = false) {
  const s = String(title).trim().replace(/^\t+/, '');
  if (hero) {
    const dot = s.indexOf('.');
    if (dot > -1) return `${esc(s.slice(0, dot + 1))}<br><em>${esc(s.slice(dot + 1).trim())}</em>`;
  }
  if (s.toLowerCase() === 'les dernières actualités.') return 'Les dernières<br><em>actualités.</em>';
  const parts = s.split(/\.\s*/).filter(Boolean);
  if (parts.length > 1) return `${parts.slice(0, -1).map(esc).join('.<br>')}.<br><em>${esc(parts.at(-1))}</em>`;
  return esc(s);
}

function paragraphs(value = '') {
  const s = String(value).trim();
  if (!s) return '';
  if (/<\/?(?:p|h[1-6]|ul|ol|li|blockquote|strong|em|a|img|br|div)\b/i.test(s)) return s;
  return s.split(/\n\s*\n/).filter(Boolean).map((p) => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('\n');
}

const [pages, posts, siteSettings, design] = await Promise.all([
  collection(path.join(root, 'content/pages')),
  collection(path.join(root, 'content/posts')),
  read(path.join(root, 'data/site.yml')).then(YAML.parse).catch(() => ({})),
  read(path.join(root, 'data/design.yml')).then(YAML.parse).catch(() => ({}))
]);
const home = pages.find((p) => p._slug.toLowerCase() === 'accueil');
if (!home) throw new Error('Il manque content/pages/accueil.md');
const pressPage = pages.find((p) => p._slug.toLowerCase() === 'presse');
const blocks = home.sections || [];
const hero = blocks.find((b) => b._block === 'hero');
const text = blocks.find((b) => b._block === 'text');
const features = blocks.find((b) => b._block === 'features');
const cta = blocks.find((b) => b._block === 'cta');

await fs.rm(out, { recursive: true, force: true });
await fs.mkdir(out, { recursive: true });
const items = await fs.readdir(root, { withFileTypes: true });
for (const item of items) {
  if (item.isFile() && (/\.html$|\.css$|\.pdf$|\.txt$/i.test(item.name))) {
    await fs.copyFile(path.join(root, item.name), path.join(out, item.name));
  } else if (item.isDirectory() && ['images', 'assets'].includes(item.name)) {
    await fs.cp(path.join(root, item.name), path.join(out, item.name), { recursive: true });
  }
}

let index = await read(path.join(root, 'index.html'));
if (hero) {
  const heroHtml = `<section class="hero"><img class="hero-photo" src="${url(hero.image || '/images/photo-4.jpeg')}" alt="${esc(hero.image_alt || 'Jeunes skieurs du Ski Club Alpin d’Orelle')}"><div class="hero-overlay"></div><div class="hero-text"><img class="hero-logo" src="${url(siteSettings.logo || '/assets/logo.png')}" alt="Logo"><div class="tag">SAISON 2026 / 2027</div><h1>${splitTitle(hero.heading, true)}</h1><p>${esc(hero.subtitle || '')}</p><div class="buttons"><a href="${url(hero.button_link || 'inscriptions.html')}" class="btn primary">${esc(hero.button_text || 'S’inscrire au club')}</a><a href="dons.html" class="btn light">Soutenir le club</a></div></div></section>`;
  index = replace(index, /<section class="hero">[\s\S]*?<\/section>/, heroHtml, 'bannière accueil');
}
index = replace(index, /<section class="section"><div class="intro">[\s\S]*?<\/section>/, text ? `<section class="section"><div class="intro"><div class="tag">LE CLUB</div><h2>${splitTitle(text.heading)}</h2>${paragraphs(text.body)}<a class="btn primary" href="club.html">Découvrir le club →</a></div></section>` : '', 'présentation accueil');
index = replace(index, /<section class="section news-home">[\s\S]*?<\/section>/, cta ? `<section class="section news-home"><div class="tag">À LA UNE</div><h2>${splitTitle(cta.heading)}</h2><p>${esc(cta.text || '')}</p><a class="btn primary" href="${url(cta.button_link || 'presse.html')}">${esc(cta.button_text || 'Toutes les actualités')} →</a></section>` : '', 'bandeau actualités');
index = replace(index, /<section class="numbers">[\s\S]*?<\/section>/, features ? `<section class="numbers">${(features.cards || []).map((card) => `<div>${card.image ? `<img src="${url(card.image)}" alt="" loading="lazy">` : ''}<strong>${esc(card.title || '')}</strong><span>${esc(card.text || '')}</span></div>`).join('')}</section>` : '', 'cartes valeurs');
index = index.replace(/<script src="https:\/\/cdn\.jsdelivr\.net\/npm\/js-yaml[\s\S]*?<\/script>\s*(?=<script>const h=)/, '');
if (home.description) index = index.replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${esc(home.description)}">`);

let press = await read(path.join(root, 'presse.html'));
const published = posts.filter((post) => !post.draft);
const cards = published.map((post) => `<article class="news-card"><a href="${url(post._slug)}.html">${post.cover ? `<img src="${url(post.cover)}" alt="${esc(post.title || '')}" loading="lazy">` : ''}<div class="tag">ACTUALITÉS</div><h3>${esc(post.title || '')}</h3><p>${esc(post.excerpt || '')}</p>${post.date ? `<time datetime="${esc(post.date)}">${esc(post.date)}</time>` : ''}</a></article>`).join('');
const emptyNews = '<p class="news-empty">Aucune actualité publiée pour le moment.</p>';
press = replace(press, /<div class="news-grid">[\s\S]*?<\/div><p class="news-admin-hint">[\s\S]*?<\/p>/, `<div class="news-grid">${cards || emptyNews}</div>`, 'liste presse');
if (pressPage?.title) press = press.replace(/<title>[^<]*<\/title>/, `<title>${esc(pressPage.title)} — ${esc(siteSettings.club_name || 'Ski Club Alpin d’Orelle')}</title>`);
if (pressPage?.description) press = press.replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${esc(pressPage.description)}">`);

await fs.writeFile(path.join(out, 'index.html'), index);
await fs.writeFile(path.join(out, 'presse.html'), press);
for (const post of published) {
  const title = esc(post.title || 'Actualité du club');
  const article = press.replace(/<title>[^<]*<\/title>/, `<title>${title} — ${esc(siteSettings.club_name || 'Ski Club Alpin d’Orelle')}</title>`)
    .replace(/<section class="section news-page">[\s\S]*?<\/section>/, `<section class="section news-page"><article class="article-content"><a class="tag" href="presse.html">← PRESSE & ACTUALITÉS</a><h1>${title}</h1>${post.date ? `<time datetime="${esc(post.date)}">${esc(post.date)}</time>` : ''}${post.cover ? `<img class="article-cover" src="${url(post.cover)}" alt="${title}">` : ''}${post.excerpt ? `<p class="article-lead">${esc(post.excerpt)}</p>` : ''}${paragraphs(post.body || '')}</article></section>`);
  await write(path.join(out, `${post._slug}.html`), article);
}

let css = await read(path.join(root, 'style.css'));
const colorVars = { primary_color: '--blue', secondary_color: '--navy', accent_color: '--green', background_color: '--white', text_color: '--text' };
for (const [field, variable] of Object.entries(colorVars)) {
  const value = design[field];
  if (/^#[0-9a-f]{3,8}$/i.test(value || '')) css = css.replace(new RegExp(`${variable}:\\s*#[0-9a-f]{3,8}`, 'i'), `${variable}:${value}`);
}
if (/^[a-zA-Z0-9 ,_-]+$/.test(design.heading_font || '')) css = css.replaceAll('"Barlow Condensed"', `"${design.heading_font}"`);
if (/^[a-zA-Z0-9 ,_-]+$/.test(design.body_font || '')) css = css.replaceAll('Inter,Arial,sans-serif', `${design.body_font},Arial,sans-serif`);
const radius = { Arrondi: '8px', Carré: '3px', Pilule: '999px' }[design.button_style];
if (radius) css = css.replace('border-radius:8px;font-size:14px;font-weight:800', `border-radius:${radius};font-size:14px;font-weight:800`);
css += '\n.numbers img{width:100%;height:160px;object-fit:cover;border-radius:10px;margin-bottom:16px}.news-card>a{display:block}.article-content{max-width:850px;margin:auto}.article-content h1{font:900 clamp(48px,7vw,84px)/.95 "Barlow Condensed";text-transform:uppercase;margin:20px 0}.article-cover{display:block;width:100%;max-height:520px;object-fit:cover;border-radius:16px;margin:32px 0}.article-lead{font-size:21px;line-height:1.6;color:var(--muted);margin:28px 0}.article-content>p{font-size:17px;line-height:1.8}.article-content time{font-size:13px;color:var(--muted)}\n';
await write(path.join(out, 'style.css'), css);

const phoneDigits = String(siteSettings.phone || '').replace(/\D/g, '');
const phoneLink = phoneDigits.startsWith('0') ? `+33${phoneDigits.slice(1)}` : phoneDigits;
const partnerNames = (siteSettings.partners || []).filter((name) => String(name).trim());
const partnerLogos = siteSettings.partner_logos || {};
const partnerBadges = partnerNames.map((name, index) => {
  const logo = partnerLogos[name];
  const logoHtml = logo ? `<img class="partner-logo" src="${url(logo)}" alt="${esc(name)}" loading="eager" decoding="async">` : `<span class="partner-mark" aria-hidden="true">${esc(String(name).slice(0, 2).toUpperCase())}</span>`;
  return `<li class="partner partner-${index + 1}">${logoHtml}<span class="partner-name">${esc(name)}</span></li>`;
}).join('');
const partnerStrip = partnerNames.length ? `<section class="partner-strip" aria-label="Nos partenaires"><div class="partner-strip-inner"><p>Nos partenaires</p><div class="partner-marquee"><div class="partner-track"><ul>${partnerBadges}</ul><ul aria-hidden="true">${partnerBadges}</ul></div></div></div></section>` : '';
for (const name of await fs.readdir(out)) {
  if (!name.endsWith('.html')) continue;
  const file = path.join(out, name);
  let html = await read(file);
  if (siteSettings.club_name) html = html.replaceAll("Ski Club Alpin d'Orelle", esc(siteSettings.club_name));
  if (siteSettings.slogan) html = html.replaceAll('Les 3 Vallées', esc(siteSettings.slogan));
  if (siteSettings.email) html = html.replaceAll('contact@esf-orelle.fr', esc(siteSettings.email));
  if (siteSettings.phone) html = html.replaceAll('04 79 56 74 11', esc(siteSettings.phone));
  if (phoneLink) html = html.replaceAll('tel:+33479567411', `tel:${url(phoneLink)}`);
  if (siteSettings.footer_text) html = html.replaceAll('Plaisir • Progression • Passion', esc(siteSettings.footer_text));
  if (siteSettings.instagram) html = html.replaceAll('https://www.instagram.com/', url(siteSettings.instagram));
  if (partnerStrip && !html.includes('class="partner-strip"')) html = html.replace(/<\/header>/i, `</header>${partnerStrip}`);
  await write(file, html);
}
console.log(`Site généré dans dist/ (${published.length} actualité(s) publiée(s)).`);
