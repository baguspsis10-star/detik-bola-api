import axios from 'axios';
import * as cheerio from 'cheerio';

const BASE_URL = 'https://sport.detik.com/sepakbola';

const client = axios.create({
  timeout: 10000,
  headers: {
    'User-Agent':
      'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
    'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8',
  },
});

const CATEGORY_MAP = {
  all: `${BASE_URL}/indeks`,
  'liga-inggris': `${BASE_URL}/liga-inggris`,
  'liga-italia': `${BASE_URL}/liga-italia`,
  'liga-spanyol': `${BASE_URL}/liga-spanyol`,
  'liga-indonesia': `${BASE_URL}/liga-indonesia`,
  'liga-champions': `${BASE_URL}/uefa`,
};

function cleanText(str) {
  return str ? str.replace(/\s+/g, ' ').trim() : '';
}

function getBestImage($el) {
  const img = $el.find('img').first();
  return (
    img.attr('src') ||
    img.attr('data-src') ||
    img.attr('data-lazy-src') ||
    null
  );
}

export async function scrapeNews({ category = 'all', page = 1 } = {}) {
  const baseTarget = CATEGORY_MAP[category] || CATEGORY_MAP.all;
  const targetUrl =
    category === 'all' ? `${baseTarget}?page=${page}` : baseTarget;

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

    const date = cleanText(
      $el.find('.media__date span, .media__date').first().text() ||
        $el.find('.media__date span').attr('title')
    );
    const subtitle = cleanText(
      $el.find('.media__subtitle, .media__desc').first().text()
    );
    const image = getBestImage($el);

    items.push({
      title,
      url,
      image,
      date: date || null,
      category: subtitle || category,
    });
  });

  return items;
}

export async function scrapePopular() {
  const { data: html } = await client.get(BASE_URL);
  const $ = cheerio.load(html);
  const items = [];
  const seen = new Set();

  $('.box.cb-mostpop article, .list-content--mostpop article').each((_, el) => {
    const $el = $(el);
    const $link = $el.find('a.media__link, h3 a, a').first();
    const url = $link.attr('href');
    const title = cleanText(
      $el.find('.media__title, h3').first().text() || $link.text()
    );

    if (!url || !title || !url.includes('detik.com') || seen.has(url)) return;
    seen.add(url);

    const date = cleanText($el.find('.media__date').first().text());
    items.push({
      title,
      url,
      image: getBestImage($el),
      date: date || null,
    });
  });

  return items;
}
