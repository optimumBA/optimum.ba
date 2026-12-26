import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { load } from 'cheerio';
import matter from 'gray-matter';
import MarkdownIt from 'markdown-it';
import { onRequest as middlewareRequest } from '../functions/_middleware.js';
import { wantsMarkdown } from '../lib/agent-response.js';

export const steps = [];

function defineStep(pattern, fn) {
  steps.push({ pattern, fn });
}

export function matchStep(text) {
  const matched = [];
  for (const def of steps) {
    if (typeof def.pattern === 'string') {
      if (def.pattern === text) matched.push({ def, args: [] });
    } else {
      const m = def.pattern.exec(text);
      if (m) matched.push({ def, args: m.slice(1) });
    }
  }
  return matched;
}

const readText = (world, rel) => fs.readFileSync(path.join(world.rootDir, rel), 'utf8');
const readJson = (world, rel) => JSON.parse(readText(world, rel));

function decodeEntities(text) {
  const map = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') {
      return String.fromCodePoint(
        e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)
      );
    }
    return map[e.toLowerCase()] ?? m;
  });
}

function loadPublishedPosts(world) {
  const blogDir = path.join(world.rootDir, 'content', 'blog');
  return fs
    .readdirSync(blogDir)
    .filter((name) => name.endsWith('.md'))
    .map((name) => {
      const { data, content } = matter(fs.readFileSync(path.join(blogDir, name), 'utf8'));
      const slug = data.slug || name.slice(0, -3);
      return {
        ...data,
        file: name,
        slug,
        date: new Date(data.date),
        codeLanguages: new MarkdownIt({ html: true })
          .parse(content, {})
          .filter((token) => token.type === 'fence')
          .map((token) => token.info.trim().split(/\s+/)[0])
          .filter((language) => language && language !== 'heex'),
        url: `https://optimum.ba/blog/${slug}/`,
      };
    })
    .filter((post) => !post.draft)
    .sort((a, b) => b.date - a.date || a.title.localeCompare(b.title));
}

function walkHtmlPages(world) {
  const distDir = path.join(world.rootDir, 'dist');
  const out = [];
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile() && entry.name.endsWith('.html') && entry.name !== '404.html') {
        out.push(path.relative(distDir, full).replace(/\\/g, '/'));
      }
    }
  }
  walk(distDir);
  return out.sort();
}

function routeFromHtmlRel(rel) {
  if (rel === 'index.html') return '/';
  return '/' + rel.replace(/index\.html$/, '');
}

function mdRelFromHtmlRel(rel) {
  if (rel === 'index.html') return 'index.md';
  return rel.replace(/\/index\.html$/, '.md').replace(/\.html$/, '.md');
}

function extractMeta(html, attrName, attrValue) {
  const out = [];
  for (const m of html.matchAll(/<meta\b[^>]*>/gi)) {
    const attrs = extractAttrs(m[0]);
    if (attrs[attrName.toLowerCase()] === attrValue && attrs.content !== undefined) {
      out.push(attrs.content);
    }
  }
  return out;
}

function extractAttrs(tagHtml) {
  const attrs = {};
  for (const m of tagHtml.matchAll(/\s([a-zA-Z0-9:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'))?/g)) {
    attrs[m[1].toLowerCase()] = m[2] !== undefined ? decodeEntities(m[2]) : m[3] !== undefined ? decodeEntities(m[3]) : '';
  }
  return attrs;
}

function extractJsonLdBlocks(html) {
  return [...html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)].map((m) =>
    JSON.parse(m[1])
  );
}

function countHeaderRules(text) {
  let count = 0;
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    if (!/^\s/.test(line)) count += 1;
  }
  return count;
}

function extractElementById(html, tagName, id) {
  const openRe = new RegExp(`<${tagName}\\b[^>]*\\bid="${id}"[^>]*>`, 'i');
  const startMatch = openRe.exec(html);
  if (!startMatch) return null;
  const tagRe = new RegExp(`<(\\/?)${tagName}\\b[^>]*>`, 'gi');
  tagRe.lastIndex = startMatch.index;
  let depth = 0;
  let m;
  while ((m = tagRe.exec(html)) !== null) {
    if (m[1] === '/') {
      depth -= 1;
      if (depth === 0) {
        return {
          html: html.slice(startMatch.index, m.index + m[0].length),
          start: startMatch.index,
          end: m.index + m[0].length,
        };
      }
    } else {
      depth += 1;
    }
  }
  return null;
}

const squash = (value) => value.replace(/[^\p{L}\p{N}]+/gu, '');

function visibleTextRuns(html) {
  const $ = load(html);
  $('main').find('script, style, svg, nav, footer, button, noscript, template, iframe, [hidden], [aria-hidden="true"]').remove();
  const runs = [];
  const walk = (node) => {
    if (node.type === 'text') runs.push(node.data);
    for (const child of node.children || []) walk(child);
  };
  $('main').each((index, main) => walk(main));
  return runs;
}

function runAnalytics(code, url, repeat = false) {
  const scripts = [];
  const windowObj = { location: new URL(url) };
  const documentObj = {
    querySelector: (selector) => (selector === 'script[data-optimum-analytics]' ? scripts[0] : null),
    createElement: () => ({ dataset: {} }),
    head: { appendChild: (script) => scripts.push(script) },
  };
  vm.runInNewContext(code, { window: windowObj, document: documentObj });
  if (repeat) vm.runInNewContext(code, { window: windowObj, document: documentObj });
  return { windowObj, scripts };
}

defineStep('the site build outputs are present', (world) => {
  assert.ok(fs.existsSync(path.join(world.rootDir, 'dist', 'index.html')), 'dist/index.html must exist');
  assert.ok(fs.existsSync(path.join(world.rootDir, 'dist', '_routes.json')), 'dist/_routes.json must exist');
});

defineStep('dist/index.html publishes main navigation, consulting, products, tools, archived repositories, contact, and shared footer links', (world) => {
  const html = readText(world, 'dist/index.html');
  const agentSite = readJson(world, 'agent-site.json');
  const mailto = `mailto:${agentSite.contact}`;
  assert.match(html, /<h1\b[^>]*>[\s\S]+?<\/h1>/, 'homepage missing h1');
  const $ = load(html);
  for (const id of ['consulting', 'work', 'tools', 'archive', 'blog-section', 'contact']) {
    assert.equal($(`#${id}`).length, 1, `homepage missing section #${id}`);
  }
  assert.ok($('#consulting p').text().trim(), 'homepage #consulting has no text');
  assert.ok($('#work h3').filter((index, node) => !$(node).closest('#tools, #archive').length).length > 0, 'homepage #work lists no products');
  assert.ok($('#tools a[href]').length > 0, 'homepage #tools lists no tools');
  const headerMatch = /<header\b[^>]*>[\s\S]*?<\/header>/i.exec(html);
  assert.ok(headerMatch, 'homepage missing header');
  for (const href of ['/', '/#work', '/blog/', mailto]) {
    assert.ok(headerMatch[0].includes(`href="${href}"`), `header missing ${href}`);
  }
  assert.ok($('#archive a[href^="https://github.com/optimumBA/"]').length > 0, 'homepage archive missing GitHub repository links');
  assert.ok($(`#contact a[href="${mailto}"]`).length > 0, 'homepage #contact missing verified mailto');
  const footerMatch = /<footer\b[^>]*>[\s\S]*?<\/footer>/i.exec(html);
  assert.ok(footerMatch, 'homepage missing footer');
  for (const href of [
    '/about/',
    '/contact/',
    '/privacy/',
    'https://github.com/optimumBA',
    'https://x.com/optimumBA',
    'https://www.linkedin.com/company/optimum-tech-llc/',
    '/blog/index.xml',
  ]) {
    assert.ok(footerMatch[0].includes(`href="${href}"`), `footer missing ${href}`);
  }
});

defineStep('dist/index.html lists the 3 newest non-draft blog posts in newest-first order', (world) => {
  const html = readText(world, 'dist/index.html');
  const posts = loadPublishedPosts(world);
  const $ = load(html);
  const rows = $('#blog-section a.article-row').map((index, node) => $(node).attr('href')).get();
  assert.deepEqual(
    rows,
    posts.slice(0, 3).map((p) => `/blog/${p.slug}/`),
    'homepage recent posts mismatch'
  );
});

defineStep('/about/, /contact/, and /privacy/ publish metadata, active footer state, verified contact, and no analytics script', (world) => {
  const agentSite = readJson(world, 'agent-site.json');
  const mailto = `mailto:${agentSite.contact}`;
  for (const route of ['/about/', '/contact/', '/privacy/']) {
    const html = readText(world, `dist${route}index.html`);
    assert.match(html, /<title>[^<]+<\/title>/, `${route} missing title`);
    const desc = extractMeta(html, 'name', 'description');
    assert.ok(desc.length === 1 && desc[0].trim().length > 0, `${route} missing description`);
    assert.match(html, /<h1\b[^>]*>[\s\S]*?\S[\s\S]*?<\/h1>/, `${route} missing h1`);
    assert.ok(html.includes(`<link rel="canonical" href="${agentSite.origin}${route}"`), `${route} canonical mismatch`);
    assert.ok(html.includes(`href="${mailto}"`), `${route} missing verified contact ${mailto}`);
    assert.ok(
      new RegExp(`<a\\s+href="${route}"[^>]*aria-current="page"`).test(html),
      `${route} footer missing aria-current="page"`
    );
    assert.ok(!html.includes('/js/analytics.js'), `${route} must not load /js/analytics.js`);
  }
});

defineStep('dist/404.html is non-empty, noindex, free of analytics, links back to the site, and has no Markdown twin', (world) => {
  const html = readText(world, 'dist/404.html');
  assert.ok(html.trim().length > 0, 'dist/404.html must be non-empty');
  assert.ok(extractMeta(html, 'name', 'robots').some((v) => /noindex/i.test(v)), 'dist/404.html missing noindex');
  assert.ok(!html.includes('/js/analytics.js'), 'dist/404.html must not load analytics');
  for (const href of ['/', '/blog/', '/contact/', '/sitemap.xml']) {
    assert.ok(html.includes(`href="${href}"`), `dist/404.html missing link to ${href}`);
  }
  assert.equal(fs.existsSync(path.join(world.rootDir, 'dist', '404.md')), false, 'dist/404.md must not exist');
  assert.equal(
    fs.existsSync(path.join(world.rootDir, 'dist', 'agent-content', '404.md')),
    false,
    'dist/agent-content/404.md must not exist'
  );
});

defineStep('dist/blog/index.html lists every non-draft post in newest-first order', (world) => {
  const posts = loadPublishedPosts(world);
  assert.ok(posts.length > 0, 'expected published blog posts');
  const html = readText(world, 'dist/blog/index.html');
  const rows = [...html.matchAll(/<a class="article-row" href="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(
    rows,
    posts.map((p) => `/blog/${p.slug}/`),
    'blog archive ordering or membership mismatch'
  );
});

defineStep('every built article page has valid heading hierarchy, descriptions, TOC anchors, BlogPosting JSON-LD, syntax highlighting, and responsive images', (world) => {
  const agentSite = readJson(world, 'agent-site.json');
  const homeDesc = extractMeta(readText(world, 'dist/index.html'), 'name', 'description')[0] || '';
  const posts = loadPublishedPosts(world);

  for (const post of posts) {
    const rel = `dist/blog/${post.slug}/index.html`;
    const html = readText(world, rel);
    const h1s = [...html.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)];
    assert.equal(h1s.length, 1, `${post.slug} must have exactly one h1`);
    assert.equal(decodeEntities(h1s[0][1].replace(/<[^>]+>/g, '').trim()), post.title, `${post.slug} h1 mismatch`);

    const bodyMatch = /<div class="blog-post-body">([\s\S]*?)<\/div>\s*<aside>/.exec(html);
    assert.ok(bodyMatch && bodyMatch[1].replace(/<[^>]+>/g, '').trim().length > 0, `${post.slug} empty body`);
    assert.doesNotMatch(bodyMatch[1], /<h1\b/i, `${post.slug} body must demote h1 to h2`);
    const highlighted = [...bodyMatch[1].matchAll(/<div class="highlight">\s*<pre tabindex="0"[\s\S]*?data-lang="([^"]*)"/g)].map((m) => decodeEntities(m[1]));
    assert.deepEqual(highlighted, post.codeLanguages, `${post.slug} missing syntax highlighting with tabindex=0`);

    assert.deepEqual(extractMeta(html, 'property', 'og:type'), ['article'], `${post.slug} og:type must be article`);
    const desc = extractMeta(html, 'name', 'description');
    assert.equal(desc.length, 1, `${post.slug} missing description`);
    if (post.description) {
      assert.equal(desc[0], post.description, `${post.slug} description mismatch with frontmatter`);
    } else {
      assert.ok(desc[0].length > 0 && desc[0].length <= 160, `${post.slug} fallback description length out of bounds`);
      assert.notEqual(desc[0], homeDesc, `${post.slug} fell back to homepage description`);
      const bodyText = squash(load(bodyMatch[1]).text());
      let from = 0;
      for (const word of desc[0].split(/\s+/).map(squash).filter(Boolean)) {
        const found = bodyText.indexOf(word, from);
        assert.ok(found !== -1, `${post.slug} fallback description is not an excerpt of article prose`);
        from = found + word.length;
      }
    }

    const ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => decodeEntities(m[1])));
    const tocMatch = /<ul class="toc-list">([\s\S]*?)<\/ul><\/details>/.exec(html);
    assert.ok(tocMatch, `${post.slug} missing toc-list`);
    const tocLinks = [...tocMatch[1].matchAll(/<a\b[^>]*href="#([^"]+)"/g)].map((m) => decodeEntities(m[1]));
    const tocSet = new Set(tocLinks);
    assert.ok(tocLinks.length > 0, `${post.slug} empty toc-list`);
    for (const target of tocLinks) {
      assert.ok(ids.has(target), `${post.slug} broken TOC anchor #${target}`);
    }
    const bodyHeadingIds = [...bodyMatch[1].matchAll(/<h[23]\b[^>]*\sid="([^"]+)"/gi)].map((m) => decodeEntities(m[1]));
    for (const headingId of bodyHeadingIds) {
      assert.ok(tocSet.has(headingId), `${post.slug} TOC missing heading anchor #${headingId}`);
    }

    const posting = extractJsonLdBlocks(html).find((b) => b['@type'] === 'BlogPosting');
    assert.ok(posting, `${post.slug} missing BlogPosting JSON-LD`);
    assert.equal(posting.headline, post.title);
    assert.equal(posting.datePublished, post.date.toISOString());
    assert.equal(posting.mainEntityOfPage, post.url);
    assert.equal(posting.author.name, post.author);
    if (post.author === 'Almir Sarajčić') {
      assert.equal(posting.author['@id'], 'https://almirsarajcic.com/#person');
    }
    assert.equal(posting.publisher['@id'], agentSite.organization['@id']);
    if (post.image) {
      assert.equal(posting.image, `${agentSite.origin}${post.image}`, `${post.slug} BlogPosting image mismatch`);
    } else {
      assert.equal('image' in posting, false, `${post.slug} BlogPosting must omit image when frontmatter has none`);
    }

    if (post.image && /\.(png|jpe?g|gif)$/.test(post.image)) {
      assert.ok(load(html)(`img[data-original-src="${post.image}"]`).length > 0, `${post.slug} missing responsive hero image`);
    }
    for (const node of load(bodyMatch[1])('img').toArray()) {
      if (/^\/images\/.+\.(png|jpe?g|gif)$/.test(node.attribs.src || '')) {
        assert.ok(node.attribs['data-original-src'], `${post.slug} unprocessed article image ${node.attribs.src}`);
      }
    }

    for (const m of html.matchAll(/<img\b[^>]*data-original-src="[^"]+"[^>]*>/gi)) {
      const attrs = extractAttrs(m[0]);
      const original = attrs['data-original-src'];
      assert.ok(fs.existsSync(path.join(world.rootDir, 'static', original)), `${post.slug} missing static${original}`);
      const width = Number(attrs.width);
      const height = Number(attrs.height);
      assert.ok(width > 0 && height > 0, `${post.slug} image missing dimensions for ${original}`);
      if (original.endsWith('.gif')) {
        assert.equal(attrs.src, original, `${post.slug} gif src must remain ${original}`);
      } else {
        assert.match(attrs.src || '', /^\/_astro\/.+\.webp$/, `${post.slug} expected webp src for ${original}`);
        assert.ok(attrs.sizes, `${post.slug} missing sizes for ${original}`);
        const candidates = (attrs.srcset || '').split(',').map((part) => part.trim().split(/\s+/));
        assert.ok(candidates.length > 0, `${post.slug} empty srcset for ${original}`);
        for (const [url, descriptor] of candidates) {
          assert.ok(fs.existsSync(path.join(world.rootDir, 'dist', url)), `${post.slug} missing built variant ${url}`);
          assert.ok(parseInt(descriptor, 10) <= width, `${post.slug} upscaled variant ${url} (${descriptor} > ${width})`);
        }
      }
    }
  }
});

defineStep('dist/index.xml, dist/blog/index.xml, and dist/portfolio/index.xml publish valid RSS 2.0 feeds matching published posts', (world) => {
  const posts = loadPublishedPosts(world);
  const feedConfigs = [
    { file: 'dist/index.xml', link: 'https://optimum.ba/', self: 'https://optimum.ba/index.xml', expected: posts },
    { file: 'dist/blog/index.xml', link: 'https://optimum.ba/blog/', self: 'https://optimum.ba/blog/index.xml', expected: posts },
    { file: 'dist/portfolio/index.xml', link: 'https://optimum.ba/portfolio/', self: 'https://optimum.ba/portfolio/index.xml', expected: [] },
  ];
  for (const cfg of feedConfigs) {
    const xml = readText(world, cfg.file);
    execFileSync(
      'python3',
      [
        '-I',
        '-c',
        [
          'import sys, xml.etree.ElementTree as ET',
          'rss = ET.parse(sys.argv[1]).getroot()',
          'assert rss.tag == "rss" and rss.get("version") == "2.0", "not RSS 2.0"',
          'assert all(rss.findtext("channel/" + name) for name in ("title", "link", "description")), "incomplete channel"',
        ].join('\n'),
        path.join(world.rootDir, cfg.file),
      ],
      { stdio: 'pipe' }
    );
    assert.ok(xml.includes(`<link>${cfg.link}</link>`), `${cfg.file} channel link mismatch`);
    assert.ok(xml.includes(`href="${cfg.self}" rel="self" type="application/rss+xml"`), `${cfg.file} atom self link mismatch`);
    const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => m[1]);
    assert.equal(items.length, cfg.expected.length, `${cfg.file} item count mismatch`);
    for (let i = 0; i < cfg.expected.length; i += 1) {
      const post = cfg.expected[i];
      const item = items[i];
      const title = decodeEntities((/<title>([\s\S]*?)<\/title>/.exec(item) || [])[1] || '');
      const link = (/<link>([\s\S]*?)<\/link>/.exec(item) || [])[1] || '';
      const guid = (/<guid>([\s\S]*?)<\/guid>/.exec(item) || [])[1] || '';
      const pubDate = (/<pubDate>([\s\S]*?)<\/pubDate>/.exec(item) || [])[1] || '';
      const desc = (/<description>([\s\S]*?)<\/description>/.exec(item) || [])[1] || '';
      assert.equal(title, post.title, `${cfg.file} item ${i} title mismatch`);
      assert.equal(link, post.url, `${cfg.file} item ${i} link mismatch`);
      assert.equal(guid, post.url, `${cfg.file} item ${i} guid mismatch`);
      assert.ok(pubDate.length > 0 && desc.trim().length > 0, `${cfg.file} item ${i} missing pubDate or description`);
    }
  }
});

defineStep('dist/_redirects permanently redirects /portfolio and /portfolio/ to /#work', (world) => {
  const redirects = readText(world, 'dist/_redirects')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  assert.ok(redirects.includes('/portfolio /#work 301'), 'missing /portfolio 301 redirect');
  assert.ok(redirects.includes('/portfolio/ /#work 301'), 'missing /portfolio/ 301 redirect');
});

defineStep('every public HTML page emits canonical, social, agent discovery metadata, and self-hosted styles and fonts', (world) => {
  const agentSite = readJson(world, 'agent-site.json');
  const postByRel = new Map(loadPublishedPosts(world).map((p) => [`blog/${p.slug}/index.html`, p]));
  const pages = walkHtmlPages(world);
  assert.ok(pages.length >= 5, 'expected public HTML pages');
  for (const rel of pages) {
    const html = readText(world, `dist/${rel}`);
    const route = routeFromHtmlRel(rel);
    const expectedCanonical = `${agentSite.origin}${route}`;
    const canonicals = [...html.matchAll(/<link\b[^>]*rel=["']canonical["'][^>]*href=["']([^"']+)["']/gi)].map((m) => m[1]);
    assert.deepEqual(canonicals, [expectedCanonical], `${rel} canonical mismatch`);
    assert.deepEqual(extractMeta(html, 'property', 'og:url'), [expectedCanonical], `${rel} og:url mismatch`);
    const ogImages = extractMeta(html, 'property', 'og:image');
    const twImages = extractMeta(html, 'name', 'twitter:image');
    assert.equal(ogImages.length, 1, `${rel} missing og:image`);
    assert.deepEqual(twImages, ogImages, `${rel} twitter:image mismatch`);
    assert.ok(ogImages[0].startsWith(`${agentSite.origin}/`), `${rel} og:image outside origin`);
    assert.ok(fs.existsSync(path.join(world.rootDir, 'dist', new URL(ogImages[0]).pathname)), `${rel} missing og:image asset`);
    const expectedImage = `${agentSite.origin}${postByRel.get(rel)?.image || '/brand/optimum-social-preview.png'}`;
    assert.equal(ogImages[0], expectedImage, `${rel} share image mismatch`);
    assert.deepEqual(extractMeta(html, 'name', 'twitter:card'), ['summary_large_image'], `${rel} twitter:card mismatch`);
    assert.deepEqual(extractMeta(html, 'name', 'is-agentic-site-type'), [agentSite.siteType], `${rel} agentic site type mismatch`);
    const expectedMd = `${agentSite.origin}/${mdRelFromHtmlRel(rel)}`;
    assert.ok(
      html.includes(`rel="alternate" type="text/markdown" href="${expectedMd}"`),
      `${rel} missing Markdown alternate link ${expectedMd}`
    );
    assert.ok(html.includes(`rel="help" href="${agentSite.origin}/llms.txt"`), `${rel} missing llms.txt help link`);
    for (const link of load(html)('link[href]').toArray()) {
      const { href, rel: kind = '', as } = link.attribs;
      const external = /^(https?:)?\/\//i.test(href) && !href.startsWith(`${agentSite.origin}/`);
      assert.ok(!/fonts\.(googleapis|gstatic)\.com/i.test(href), `${rel} must not link Google Fonts: ${href}`);
      assert.ok(!(external && (/\bstylesheet\b/i.test(kind) || as === 'font')), `${rel} links an external font or stylesheet: ${href}`);
    }
    const astroCss = [...html.matchAll(/<link\b[^>]*rel=["']stylesheet["'][^>]*href=["'](\/_astro\/[^"']+\.css)["']/gi)];
    assert.ok(astroCss.length > 0, `${rel} expected a built _astro stylesheet`);
    for (const [, href] of astroCss) assert.ok(fs.existsSync(path.join(world.rootDir, 'dist', href)), `${rel} missing built CSS ${href}`);
  }
  const fontFiles = fs.readdirSync(path.join(world.rootDir, 'dist', 'fonts')).filter((n) => n.endsWith('.woff2'));
  assert.ok(fontFiles.length > 0, 'missing bundled woff2 fonts');
  for (const name of fontFiles) {
    const header = fs.readFileSync(path.join(world.rootDir, 'dist', 'fonts', name)).subarray(0, 4).toString('utf8');
    assert.equal(header, 'wOF2', `invalid WOFF2 font ${name}`);
  }
});

defineStep('dist/index.html embeds WebSite, WebPage, and Organization JSON-LD matching agent-site.json', (world) => {
  const agentSite = readJson(world, 'agent-site.json');
  const blocks = extractJsonLdBlocks(readText(world, 'dist/index.html'));
  assert.equal(blocks.length, 1, 'homepage must embed one JSON-LD script');
  const graph = blocks[0]['@graph'] || [];
  const byType = new Map(graph.map((node) => [node['@type'], node]));
  assert.ok(byType.has('WebSite') && byType.has('WebPage') && byType.has('Organization'), 'homepage JSON-LD missing types');
  assert.equal(byType.get('WebSite').url, `${agentSite.origin}/`);
  assert.equal(byType.get('WebPage').url, `${agentSite.origin}/`);
  assert.equal(byType.get('Organization')['@id'], agentSite.organization['@id']);
  assert.equal(byType.get('Organization').legalName, agentSite.organization.legalName);
  assert.equal(byType.get('Organization').contactPoint.email, agentSite.contact);
});

defineStep('dist/sitemap.xml lists every public HTML route once without 404, feeds, or lastmod', (world) => {
  const agentSite = readJson(world, 'agent-site.json');
  const xml = readText(world, 'dist/sitemap.xml');
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  const expected = walkHtmlPages(world).map((rel) => `${agentSite.origin}${routeFromHtmlRel(rel)}`);
  assert.deepEqual([...locs].sort(), [...expected].sort(), 'sitemap URLs mismatch');
  assert.equal(new Set(locs).size, locs.length, 'duplicate sitemap URLs');
  assert.ok(!locs.some((u) => u.includes('404') || u.endsWith('.xml')), 'sitemap must exclude 404 and feeds');
  assert.ok(!xml.includes('<lastmod>'), 'sitemap must omit lastmod');
});

defineStep('dist/robots.txt allows crawling for * and OAI-SearchBot and points to https://optimum.ba/sitemap.xml', (world) => {
  const robots = readText(world, 'dist/robots.txt');
  assert.match(robots, /User-agent: \*\nAllow: \//);
  assert.match(robots, /User-agent: OAI-SearchBot\nAllow: \//);
  assert.match(robots, /Sitemap: https:\/\/optimum\.ba\/sitemap\.xml/);
});

defineStep('dist/_headers stays within 100 rules and enforces security, MIME types, preview noindex, and asset caching', (world) => {
  const headers = readText(world, 'dist/_headers');
  assert.ok(countHeaderRules(headers) <= 100, 'dist/_headers exceeds 100 rules');
  for (const token of [
    'X-Content-Type-Options: nosniff',
    'Referrer-Policy: strict-origin-when-cross-origin',
    'Strict-Transport-Security: max-age=31536000; includeSubDomains',
    "frame-ancestors 'none'",
    "object-src 'none'",
    "form-action 'self'",
    '\n/index.xml\n  Content-Type: application/rss+xml; charset=utf-8',
    '\n/blog/index.xml\n  Content-Type: application/rss+xml; charset=utf-8',
    '\n/portfolio/index.xml\n  Content-Type: application/rss+xml; charset=utf-8',
    '\n/sitemap.xml\n  Content-Type: application/xml; charset=utf-8',
    '\n/*.md\n  Content-Type: text/markdown; charset=utf-8',
    '\n/llms.txt\n  Content-Type: text/plain; charset=utf-8',
    'https://:project.pages.dev/*\n  X-Robots-Tag: noindex',
    'https://:version.:project.pages.dev/*\n  X-Robots-Tag: noindex',
    '/404.html\n  X-Robots-Tag: noindex',
    '/_astro/*\n  Cache-Control: public, max-age=31536000, immutable',
    '/fonts/*.woff2\n  Cache-Control: public, max-age=31536000, immutable',
  ]) {
    assert.ok(headers.includes(token), `dist/_headers missing ${token}`);
  }
  const csp = /Content-Security-Policy: (.*)/.exec(headers)?.[1] || '';
  assert.match(csp, /default-src 'self'/, 'CSP must default to self');
  assert.doesNotMatch(/script-src ([^;]*)/.exec(csp)?.[1] || '', /\*|'unsafe-inline'/, 'CSP script-src is open');
});

defineStep('dist/_routes.json includes /*, routes Markdown twins to the middleware, and excludes other static asset patterns', (world) => {
  const routes = readJson(world, 'dist/_routes.json');
  assert.deepEqual(routes.include, ['/*']);
  for (const pat of ['/_astro/*', '/agent-content/*', '/brand/*', '/images/*', '/fonts/*', '/*.txt', '/*.xml', '/*.js', '/*.css']) {
    assert.ok(routes.exclude.includes(pat), `dist/_routes.json missing exclude ${pat}`);
  }
  assert.ok(!routes.exclude.includes('/*.md'), 'dist/_routes.json must not exclude /*.md');
});

defineStep('homepage and blog pages load /js/analytics.js while information pages omit it', (world) => {
  assert.ok(readText(world, 'dist/index.html').includes('src="/js/analytics.js"'), 'homepage must load analytics');
  assert.ok(readText(world, 'dist/blog/index.html').includes('src="/js/analytics.js"'), 'blog index must load analytics');
  for (const post of loadPublishedPosts(world)) {
    assert.ok(readText(world, `dist/blog/${post.slug}/index.html`).includes('src="/js/analytics.js"'), `${post.slug} must load analytics`);
  }
  for (const route of ['/about/', '/contact/', '/privacy/']) {
    assert.ok(!readText(world, `dist${route}index.html`).includes('/js/analytics.js'), `${route} must omit analytics`);
  }
});

defineStep('static/js/analytics.js gates loading to https://optimum.ba once and strips query values via transformRequest', (world) => {
  const code = readText(world, 'static/js/analytics.js');
  for (const blocked of [
    'http://optimum.ba/',
    'http://localhost:4321/',
    'https://www.optimum.ba/',
    'https://optimum-ba.pages.dev/',
    'https://preview.optimum-ba.pages.dev/',
  ]) {
    assert.equal(runAnalytics(code, blocked).scripts.length, 0, `analytics must not load on ${blocked}`);
  }
  const { scripts, windowObj } = runAnalytics(code, 'https://optimum.ba/blog/test/?email=private#section', true);
  assert.equal(scripts.length, 1, 'analytics script must inject only once');
  assert.match(scripts[0].src, /^https:\/\/plausible\.io\/js\//);
  assert.equal(
    windowObj.plausible.o.transformRequest({ u: windowObj.location.href }).u,
    'https://optimum.ba/blog/test/'
  );
});

defineStep('every public HTML page has matching root and agent-content Markdown twins with a canonical footer and content parity', (world) => {
  const agentSite = readJson(world, 'agent-site.json');
  const posts = loadPublishedPosts(world);
  for (const rel of walkHtmlPages(world)) {
    const mdRel = mdRelFromHtmlRel(rel);
    const rootMd = readText(world, `dist/${mdRel}`);
    const mirrorMd = readText(world, `dist/agent-content/${mdRel}`);
    assert.ok(rootMd.trim().length > 0, `dist/${mdRel} is empty`);
    assert.equal(rootMd, mirrorMd, `dist/${mdRel} diverged from dist/agent-content/${mdRel}`);
    const expectedFooter = `\n\n---\n\nCanonical page: ${agentSite.origin}${routeFromHtmlRel(rel)}\n`;
    assert.ok(rootMd.endsWith(expectedFooter), `dist/${mdRel} missing canonical footer ${expectedFooter.trim()}`);
  }
  const homeMd = readText(world, 'dist/index.md');
  for (const rel of walkHtmlPages(world)) {
    const mdRel = mdRelFromHtmlRel(rel);
    const md = squash(readText(world, `dist/${mdRel}`));
    let cursor = 0;
    for (const run of visibleTextRuns(readText(world, `dist/${rel}`))) {
      const found = md.indexOf(squash(run), cursor);
      assert.ok(found !== -1, `dist/${mdRel} is missing page text: ${run.trim().slice(0, 80)}`);
      cursor = found + squash(run).length;
    }
  }
  const unescaped = (md) => md.replace(/\\([\[\]])/g, '$1');
  for (const post of posts.slice(0, 3)) {
    assert.ok(unescaped(homeMd).includes(post.title), `dist/index.md missing recent post ${post.title}`);
  }
  const blogMd = readText(world, 'dist/blog.md');
  for (const post of posts) {
    assert.ok(unescaped(blogMd).includes(post.title), `dist/blog.md missing post ${post.title}`);
    assert.ok(unescaped(readText(world, `dist/blog/${post.slug}.md`)).includes(post.title), `dist/blog/${post.slug}.md missing title`);
  }
});

defineStep('generated Markdown strips script, style, nav, footer, button, svg, hidden, and aria-hidden markup and text', (world) => {
  const agentSite = readJson(world, 'agent-site.json');
  for (const rel of walkHtmlPages(world)) {
    const mdRel = mdRelFromHtmlRel(rel);
    const md = readText(world, `dist/${mdRel}`);
    const prose = md.replace(/^[ \t]*```[^\n]*\n[\s\S]*?^[ \t]*```[ \t]*$/gm, '').replace(/`[^`\n]*`/g, '');
    assert.doesNotMatch(prose, /\]\(https:\/\/optimum\.ba[^)]*#main\)/, `dist/${mdRel} leaked skip link`);
    assert.doesNotMatch(prose, new RegExp(`©\\s*\\d{4}\\s+${agentSite.organization.legalName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`), `dist/${mdRel} leaked footer copyright`);
    assert.doesNotMatch(prose, /\{\s*"@context"/, `dist/${mdRel} leaked JSON-LD`);
  }

  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'optimum-ba-strip-'));
  try {
    fs.copyFileSync(path.join(world.rootDir, 'agent-site.json'), path.join(work, 'agent-site.json'));
    fs.mkdirSync(path.join(work, 'dist', 'fixture'), { recursive: true });
    fs.writeFileSync(
      path.join(work, 'dist', 'fixture', 'index.html'),
      [
        '<!doctype html><html><head><title>Fixture</title></head><body><main>',
        '<h1>Fixture Heading</h1><p>Keep visible body.</p>',
        '<script>window.SCRIPT_LEAK = 1;</script>',
        '<style>.style-leak { color: red; }</style>',
        '<nav><a href="/x">NAV_LEAK</a></nav>',
        '<footer>FOOTER_LEAK</footer>',
        '<button type="button">BUTTON_LEAK</button>',
        '<svg><title>SVG_LEAK</title></svg>',
        '<span hidden>HIDDEN_LEAK</span>',
        '<span aria-hidden="true">ARIA_LEAK</span>',
        '</main></body></html>',
      ].join('')
    );
    execFileSync('python3', [path.join(world.rootDir, 'scripts', 'build-agent-content.py')], {
      cwd: work,
      stdio: 'pipe',
    });
    for (const rel of ['dist/fixture.md', 'dist/agent-content/fixture.md']) {
      const md = fs.readFileSync(path.join(work, rel), 'utf8');
      assert.ok(md.includes('# Fixture Heading'), `${rel} missing heading`);
      assert.ok(md.includes('Keep visible body.'), `${rel} missing visible body`);
      for (const token of [
        'SCRIPT_LEAK',
        'style-leak',
        'NAV_LEAK',
        'FOOTER_LEAK',
        'BUTTON_LEAK',
        'SVG_LEAK',
        'HIDDEN_LEAK',
        'ARIA_LEAK',
      ]) {
        assert.ok(!md.includes(token), `${rel} leaked stripped content: ${token}`);
      }
    }
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
});

defineStep('dist/llms.txt includes agent-site.json guidance and public site resources', (world) => {
  const agentSite = readJson(world, 'agent-site.json');
  const llms = readText(world, 'dist/llms.txt');
  assert.ok(llms.includes('## When to use'), 'dist/llms.txt missing ## When to use');
  assert.ok(llms.includes(agentSite.whenToUse), 'dist/llms.txt missing agent-site.json whenToUse');
  assert.ok(llms.includes('## Public site resources'), 'dist/llms.txt missing ## Public site resources');
  for (const url of [
    `${agentSite.origin}/agent-content/index.md`,
    `${agentSite.origin}/about/`,
    `${agentSite.origin}/contact/`,
    `${agentSite.origin}/privacy/`,
    `${agentSite.origin}/sitemap.xml`,
  ]) {
    assert.ok(llms.includes(url), `dist/llms.txt missing ${url}`);
  }
});

defineStep('wantsMarkdown evaluates Accept header quality cases', (world) => {
  world.acceptCases = [
    ['text/markdown', true],
    ['TEXT/MARKDOWN; q=0.9, text/html; q=0.8', true],
    ['text/markdown;q=0.5, text/html;q=0.5', true],
    ['text/markdown;q=0.5, */*;q=0.5', true],
    ['text/markdown;q=0.4, text/html;q=0.5', false],
    ['text/markdown;q=0.4, text/*;q=0.5', false],
    ['text/markdown;q=0, */*;q=0.1', false],
    ['text/html,application/xhtml+xml,*/*;q=0.8', false],
    ['', false],
  ];
});

defineStep('wantsMarkdown selects text/markdown only when its positive weight is at least HTML and wildcard weights', (world) => {
  for (const [header, expected] of world.acceptCases) {
    assert.equal(wantsMarkdown(header), expected, `wantsMarkdown(${JSON.stringify(header)})`);
  }
});

defineStep('the Pages middleware handles 200 HTML, GET and HEAD Markdown, non-GET, and non-HTML requests', async (world) => {
  const downstreamCaptured = [];
  const callMiddleware = (url, method, headers, nextResp, assetResp) =>
    middlewareRequest({
      request: new Request(url, { method, headers }),
      next: async (req) => {
        downstreamCaptured.push(req);
        return nextResp;
      },
      env: { ASSETS: { fetch: async (req) => assetResp(req) } },
    });

  world.html200 = await callMiddleware(
    'https://optimum.ba/about/?ref=feed',
    'GET',
    { Accept: 'text/html' },
    new Response('<html><body>About</body></html>', {
      status: 200,
      headers: { 'Content-Type': 'text/html; charset=utf-8', Vary: 'Accept-Encoding' },
    }),
    () => new Response('unused', { status: 500 })
  );
  world.md200 = await callMiddleware(
    'https://optimum.ba/about/?ref=feed',
    'GET',
    {
      Accept: 'text/markdown',
      'If-None-Match': '"v1"',
      'If-Modified-Since': 'Wed, 21 Oct 2015 07:28:00 GMT',
      Range: 'bytes=0-10',
      'If-Range': '"v1"',
    },
    new Response('<html><body>About</body></html>', {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        Vary: 'Accept-Encoding',
        ETag: '"etag"',
        'Last-Modified': 'Wed, 21 Oct 2015 07:28:00 GMT',
        'Content-Length': '31',
        'Content-Encoding': 'gzip',
      },
    }),
    (req) => {
      world.assetUrl = req.url;
      return new Response('# About\n', { status: 200, headers: { 'Content-Type': 'text/markdown; charset=utf-8' } });
    }
  );
  world.mdDownstream = downstreamCaptured[1];
  world.mdHead = await callMiddleware(
    'https://preview.optimum-ba.pages.dev/?ref=feed',
    'HEAD',
    {
      Accept: 'text/markdown',
      'If-None-Match': '"v1"',
      'If-Modified-Since': 'Wed, 21 Oct 2015 07:28:00 GMT',
      Range: 'bytes=0-10',
      'If-Range': '"v1"',
    },
    new Response(null, {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        ETag: '"etag"',
        'Last-Modified': 'Wed, 21 Oct 2015 07:28:00 GMT',
        'Content-Length': '31',
        'Content-Encoding': 'gzip',
      },
    }),
    () => new Response('# Home\n', { status: 200, headers: { 'Content-Type': 'text/markdown; charset=utf-8' } })
  );
  world.mdHeadDownstream = downstreamCaptured[2];
  world.htmlHead = await callMiddleware(
    'https://optimum.ba/about/?ref=feed',
    'HEAD',
    { Accept: 'text/html' },
    new Response(null, {
      status: 200,
      headers: { 'Content-Type': 'text/html; charset=utf-8', Vary: 'Accept-Encoding' },
    }),
    () => new Response('unused', { status: 500 })
  );
  world.postPass = await callMiddleware(
    'https://optimum.ba/',
    'POST',
    { Accept: 'text/markdown' },
    new Response('<html>ok</html>', { status: 200, headers: { 'Content-Type': 'text/html', 'X-Pass': '1' } }),
    () => new Response('unused', { status: 500 })
  );
  world.assetPass = await callMiddleware(
    'https://optimum.ba/sitemap.xml',
    'GET',
    { Accept: 'text/markdown' },
    new Response('<urlset/>', { status: 200, headers: { 'Content-Type': 'application/xml', 'X-Pass': '1' } }),
    () => new Response('unused', { status: 500 })
  );
});

defineStep('200 HTML and Markdown responses carry Vary Accept, Cache-Control, and canonical plus discovery Link headers', (world) => {
  const expectedAboutLink =
    '<https://optimum.ba/about/>; rel="canonical", <https://optimum.ba/about.md>; rel="alternate"; type="text/markdown", <https://optimum.ba/llms.txt>; rel="describedby"; type="text/plain", <https://optimum.ba/sitemap.xml>; rel="sitemap"; type="application/xml"';
  for (const res of [world.html200, world.htmlHead, world.md200]) {
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('Vary'), 'Accept-Encoding, Accept');
    assert.equal(res.headers.get('Cache-Control'), 'private, no-cache');
    assert.equal(res.headers.get('Link'), expectedAboutLink);
  }
  assert.equal(world.mdHead.headers.get('Vary'), 'Accept');
  assert.equal(world.mdHead.headers.get('Cache-Control'), 'private, no-cache');
  assert.equal(
    world.mdHead.headers.get('Link'),
    '<https://preview.optimum-ba.pages.dev/>; rel="canonical", <https://preview.optimum-ba.pages.dev/index.md>; rel="alternate"; type="text/markdown", <https://preview.optimum-ba.pages.dev/llms.txt>; rel="describedby"; type="text/plain", <https://preview.optimum-ba.pages.dev/sitemap.xml>; rel="sitemap"; type="application/xml"'
  );
});

defineStep('Markdown responses strip downstream conditional headers and HTML validators, return empty HEAD bodies, and pass through non-HTML or non-GET requests', async (world) => {
  for (const header of ['If-None-Match', 'If-Modified-Since', 'Range', 'If-Range']) {
    assert.equal(world.mdDownstream.headers.get(header), null, `downstream kept ${header}`);
    assert.equal(world.mdHeadDownstream.headers.get(header), null, `HEAD downstream kept ${header}`);
  }
  assert.equal(world.assetUrl, 'https://optimum.ba/agent-content/about.md');
  assert.equal(world.md200.headers.get('Content-Type'), 'text/markdown; charset=utf-8');
  for (const h of ['ETag', 'Last-Modified', 'Content-Length', 'Content-Encoding']) {
    assert.equal(world.md200.headers.get(h), null, `Markdown 200 kept ${h}`);
  }
  assert.equal(await world.md200.text(), '# About\n');
  assert.equal(world.mdHead.status, 200);
  for (const h of ['ETag', 'Last-Modified', 'Content-Length', 'Content-Encoding']) {
    assert.equal(world.mdHead.headers.get(h), null, `Markdown 200 HEAD kept ${h}`);
  }
  assert.equal(world.mdHead.headers.get('Content-Type'), 'text/markdown; charset=utf-8');
  assert.equal(await world.mdHead.text(), '');
  assert.equal(world.postPass.headers.get('X-Pass'), '1');
  assert.equal(world.postPass.headers.get('Link'), null);
  assert.equal(world.assetPass.headers.get('X-Pass'), '1');
  assert.equal(world.assetPass.headers.get('Content-Type'), 'application/xml');
});

defineStep('direct 200 GET and HEAD Markdown twin responses name their page as canonical while other twin responses carry no Link', async () => {
  const serve = (url, method, status) =>
    middlewareRequest({
      request: new Request(url, { method }),
      next: async () =>
        new Response(method === 'HEAD' ? null : '# Twin\n', {
          status,
          headers: { 'Content-Type': 'text/markdown; charset=utf-8', ETag: '"twin"' },
        }),
      env: { ASSETS: { fetch: async () => new Response('', { status: 404 }) } },
    });

  for (const [method, url, status, link] of [
    ['GET', 'https://optimum.ba/index.md', 200, '<https://optimum.ba/>; rel="canonical"'],
    ['GET', 'https://optimum.ba/blog.md?ref=feed', 200, '<https://optimum.ba/blog/>; rel="canonical"'],
    ['HEAD', 'https://optimum.ba/blog/example.md', 200, '<https://optimum.ba/blog/example/>; rel="canonical"'],
    ['GET', 'https://optimum.ba/blog/example.md', 404, null],
    ['POST', 'https://optimum.ba/blog.md', 200, null],
  ]) {
    const res = await serve(url, method, status);
    assert.equal(res.status, status, `${method} ${url}`);
    assert.equal(res.headers.get('Link'), link, `${method} ${url}`);
    assert.equal(res.headers.get('Content-Type'), 'text/markdown; charset=utf-8');
    assert.equal(res.headers.get('ETag'), '"twin"');
    assert.equal(await res.text(), method === 'HEAD' ? '' : '# Twin\n');
  }
});

defineStep('the Pages middleware handles 404 HTML and missing or non-Markdown backing asset responses', async (world) => {
  const callMiddleware = (url, method, nextStatus, assetResp) =>
    middlewareRequest({
      request: new Request(url, { method, headers: { Accept: 'text/markdown' } }),
      next: async () =>
        new Response(method === 'HEAD' ? null : '<html>page</html>', {
          status: nextStatus,
          headers: {
            'Content-Type': 'text/html; charset=utf-8',
            ETag: '"e"',
            'Last-Modified': 'Wed, 21 Oct 2015 07:28:00 GMT',
            'Content-Length': '17',
            'Content-Encoding': 'gzip',
          },
        }),
      env: { ASSETS: { fetch: async () => assetResp() } },
    });

  world.res404Get = await callMiddleware('https://optimum.ba/missing/', 'GET', 404, () => new Response('x', { status: 500 }));
  world.res404Head = await callMiddleware('https://optimum.ba/missing/', 'HEAD', 404, () => new Response('x', { status: 500 }));
  world.res503Missing = await callMiddleware('https://optimum.ba/about/', 'GET', 200, () =>
    new Response('missing', { status: 404, headers: { 'Content-Type': 'text/plain' } })
  );
  world.res503WrongType = await callMiddleware('https://optimum.ba/about/', 'GET', 200, () =>
    new Response('<html>oops</html>', { status: 200, headers: { 'Content-Type': 'text/html' } })
  );
  world.res503Head = await callMiddleware('https://optimum.ba/about/', 'HEAD', 200, () =>
    new Response('missing', { status: 404, headers: { 'Content-Type': 'text/plain' } })
  );
});

defineStep('404 Markdown responses omit Link and return 404 text/markdown with empty HEAD body', async (world) => {
  const validators = ['ETag', 'Last-Modified', 'Content-Length', 'Content-Encoding'];
  for (const res of [world.res404Get, world.res404Head]) {
    assert.equal(res.status, 404);
    assert.equal(res.headers.get('Link'), null);
    assert.equal(res.headers.get('Content-Type'), 'text/markdown; charset=utf-8');
    for (const h of validators) assert.equal(res.headers.get(h), null, `404 Markdown kept ${h}`);
  }
  assert.match(await world.res404Get.text(), /^# Page not found/);
  assert.equal(await world.res404Head.text(), '');
});

defineStep('missing or non-Markdown backing assets return 503 text/markdown with empty HEAD body', async (world) => {
  const validators = ['ETag', 'Last-Modified', 'Content-Length', 'Content-Encoding'];
  for (const res of [world.res503Missing, world.res503WrongType, world.res503Head]) {
    assert.equal(res.status, 503);
    assert.equal(res.headers.get('Content-Type'), 'text/markdown; charset=utf-8');
    for (const h of validators) assert.equal(res.headers.get(h), null, `503 Markdown kept ${h}`);
  }
  assert.match(await world.res503Missing.text(), /^# Representation unavailable/);
  assert.match(await world.res503WrongType.text(), /^# Representation unavailable/);
  assert.equal(await world.res503Head.text(), '');
});
