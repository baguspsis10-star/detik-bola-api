import { scrapePopular } from '../lib/scraper.js';

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') return res.status(200).end();

  try {
    const data = await scrapePopular();
    return res.status(200).json({
      success: true,
      total: data.length,
      data,
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: 'Gagal mengambil berita populer',
      error: err.message,
    });
  }
}
