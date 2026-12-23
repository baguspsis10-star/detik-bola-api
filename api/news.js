import { scrapeNews } from '../lib/scraper.js';

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') return res.status(200).end();

  const category = (req.query.category || 'all').toString().toLowerCase();
  const page = Math.max(1, parseInt(req.query.page || '1', 10) || 1);

  try {
    const data = await scrapeNews({ category, page });
    return res.status(200).json({
      success: true,
      category,
      page,
      total: data.length,
      data,
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: 'Gagal mengambil berita dari Detik Sport',
      error: err.message,
    });
  }
}
