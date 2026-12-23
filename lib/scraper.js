import axios from 'axios';
import * as cheerio from 'cheerio';

const BASE_URL = 'https://sport.detik.com/sepakbola';

const client = axios.create({
  timeout: 12000,
  headers: {
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
    Accept:
      'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8',
    Referer: 'https://sport.detik.com/sepakbola',
  },
});

async function getWithRetry(url, retries = 2) {
  let lastErr;
  for (let i = 0; i < retries; i++) {
    try {
      const res = await client.get(url);
      return res.data;
    } catch (err) {
      lastErr = err;
      if (i < retries - 1) {
        await new Promise((r) => setTimeout(r, 500));
      }
    }
  }
  throw lastErr;
}

const RSS_MAP = {
  all: `${BASE_URL}/rss`,
  'liga-inggris': `${BASE_URL}/liga-inggris/rss`,
  'liga-italia': `${BASE_URL}/liga-italia/rss`,
  'liga-spanyol': `${BASE_URL}/liga-spanyol/rss`,
  'liga-indonesia': `${BASE_URL}/liga-indonesia/rss`,
  'liga-champions': `${BASE_URL}/uefa/rss`,
};

function cleanText(str) {
  return str
    ? str.replace(/<!\[CDATA\[|\]\]>/g, '').replace(/\s+/g, ' ').trim()
    : '';
}

function upgradeImage(url) {
  if (!url) return null;
  return url.replace(/w=\d+/, 'w=650');
}

function extractCategoryFromUrl(url, fallback) {
  const match = url.match(/sepakbola\/([^/]+)\//);
  return match ? match[1] : fallback;
}

function parseRss(xml, fallbackCategory) {
  const $ = cheerio.load(xml, { xmlMode: true });
  const items = [];

  $('item').each((_, el) => {
    const $el = $(el);
    const title = cleanText($el.find('title').first().text());
    const url = cleanText($el.find('link').first().text());
    const date = cleanText($el.find('pubDate').first().text());
    const descRaw = $el.find('description').first().text();

    let image = $el.find('enclosure').attr('url') || null;
    if (!image && descRaw) {
      const match = descRaw.match(/src=["']([^"']+)["']/i);
      if (match) image = match[1];
    }

    const description = cleanText(descRaw.replace(/<[^>]+>/g, ''));
    const category =
      cleanText($el.find('category').first().text()) ||
      extractCategoryFromUrl(url, fallbackCategory);

    if (title && url) {
      items.push({
        title,
        url,
        image: upgradeImage(image),
        date: date || null,
        category,
        description,
      });
    }
  });

  return items;
}

export async function scrapeNews({ category = 'all', page = 1 } = {}) {
  const rssUrl = RSS_MAP[category] || RSS_MAP.all;

  // 1. Coba RSS dulu
  try {
    const xml = await getWithRetry(rssUrl, 1);
    const rssItems = parseRss(xml, category);
    if (rssItems.length > 0) return rssItems;
  } catch (_) {
    // Lanjut ke fallback HTML jika RSS gagal
  }

  // 2. Fallback HTML indeks
  const targetUrl =
    category === 'all'
      ? `${BASE_URL}/indeks?page=${page}`
      : `${BASE_URL}/${category}`;
  const html = await getWithRetry(targetUrl, 2);
  const $ = cheerio.load(html);
  const items = [];
  const seen = new Set();

  $('article.list-content__item, .media__text, article').each((_, el) => {
    const $el = $(el);
    const $link = $el.find('a.media__link, h3 a, h2 a, a').first();
    const url = $link.attr('href');
    const title = cleanText(
      $el.find('.media__title, h3, h2').first().text() || $link.attr('title')
    );

    if (!url || !title || !url.includes('detik.com') || seen.has(url)) return;
    seen.add(url);

    const img = $el.find('img').first();
    const rawImage =
      img.attr('src') ||
      img.attr('data-src') ||
      img.attr('data-lazy-src') ||
      null;

    const itemCategory =
      cleanText($el.find('.media__subtitle').first().text()) ||
      extractCategoryFromUrl(url, category);

    items.push({
      title,
      url,
      image: upgradeImage(rawImage),
      date: cleanText($el.find('.media__date').first().text()) || null,
      category: itemCategory,
    });
  });

  return items;
}

export async function scrapePopular() {
  return scrapeNews({ category: 'all' });
}

export async function scrapeDetail(articleUrl) {
  const html = await getWithRetry(articleUrl, 2);
  const $ = cheerio.load(html);

  // Hapus elemen iklan, link sisipan, dan script agar isi bersih
  $(
    '.detail__body-text script, .detail__body-text style, .detail__body-text .linksisip, .detail__body-text .staticdetail_ads, .detail__body-text .parallaxindetail, .detail__body-text .noncontent'
  ).remove();

  const title = cleanText(
    $('h1.detail__title, h1').first().text() ||
      $('meta[property="og:title"]').attr('content')
  );

  const author =
    cleanText(
      $('.detail__author, .author, [rel="author"]').first().text() ||
        $('meta[name="author"], meta[property="article:author"]').attr('content')
    ) || null;

  const date =
    cleanText(
      $('.detail__date, .date, time').first().text() ||
        $(
          'meta[name="publishdate"], meta[property="article:published_time"]'
        ).attr('content')
    ) || null;

  const rawImage =
    $('.detail__media-image img').first().attr('src') ||
    $('meta[property="og:image"]').attr('content') ||
    null;

  const caption =
    cleanText(
      $('.detail__media-caption, figcaption, .caption').first().text() ||
        $('.detail__media-image img').first().attr('title')
    ) || null;

  const content = [];
  $('.detail__body-text p, .itp_bodycontent p').each((_, el) => {
    const text = cleanText($(el).text());
    if (
      text &&
      !text.toLowerCase().startsWith('baca juga') &&
      !text.toLowerCase().includes('simak video')
    ) {
      content.push(text);
    }
  });

  const tags = [];
  $('.detail__body-tag .nav a, .detail__body-tag a').each((_, el) => {
    const tag = cleanText($(el).text());
    if (tag) tags.push(tag);
  });

  return {
    title,
    url: articleUrl,
    category: extractCategoryFromUrl(articleUrl, 'sepakbola'),
    author,
    date,
    image: upgradeImage(rawImage),
    caption,
    content,
    tags,
  };
}
