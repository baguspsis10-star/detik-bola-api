import axios from 'axios';
import * as cheerio from 'cheerio';

const BASE_URL = 'https://sport.detik.com/sepakbola';

const client = axios.create({
  timeout: 8000,
  headers: {
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
    Accept:
      'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8',
    Connection: 'keep-alive',
  },
});

const RSS_MAP = {
  all: `${BASE_URL}/rss`,
  'liga-inggris': `${BASE_URL}/liga-inggris/rss`,
  'liga-italia': `${BASE_URL}/liga-italia/rss`,
  'liga-spanyol': `${BASE_URL}/liga-spanyol/rss`,
  'liga-indonesia': `${BASE_URL}/liga-indonesia/rss`,
  'liga-champions': `${BASE_URL}/uefa/rss`,
};

function cleanText(str) {
  return str ? str.replace(/<!\[CDATA\[|\]\]>/g, '').replace(/\s+/g, ' ').trim() : '';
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

    // Ambil gambar dari enclosure atau tag <img> di dalam description
    let image = $el.find('enclosure').attr('url') || null;
    if (!image && descRaw) {
      const match = descRaw.match(/src=["']([^"']+)["']/i);
      if (match) image = match[1];
    }

    const description = cleanText(descRaw.replace(/<[^>]+>/g, ''));
    const category =
      cleanText($el.find('category').first().text()) || fallbackCategory;

    if (title && url) {
      items.push({ title, url, image, date: date || null, category, description });
    }
  });

  return items;
}

export async function scrapeNews({ category = 'all', page = 1 } = {}) {
  const rssUrl = RSS_MAP[category] || RSS_MAP.all;

  // 1. Coba RSS dulu (paling cepat & stabil)
  try {
    const { data: xml } = await client.get(rssUrl);
    const rssItems = parseRss(xml, category);
    if (rssItems.length > 0) return rssItems;
  } catch (_) {
    // Lanjut ke fallback HTML jika RSS gagal
  }

  // 2. Fallback: scrape HTML indeks
  const targetUrl =
    category === 'all' ? `${BASE_URL}/indeks?page=${page}` : `${BASE_URL}/${category}`;
  const { data: html } = await client.get(targetUrl);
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
    items.push({
      title,
      url,
      image: img.attr('src') || img.attr('data-src') || null,
      date: cleanText($el.find('.media__date').first().text()) || null,
      category: cleanText($el.find('.media__subtitle').first().text()) || category,
    });
  });

  return items;
}

export async function scrapePopular() {
  return scrapeNews({ category: 'all' });
}
