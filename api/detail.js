import { scrapeDetail } from '../lib/scraper.js';

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') return res.status(200).end();

  const url = (req.query.url || '').toString().trim();

  if (!url || !url.includes('detik.com')) {
    return res.status(400).json({
      success: false,
      message: 'Parameter url wajib diisi dengan link valid dari detik.com',
    });
  }

  try {
    const data = await scrapeDetail(url);
    return res.status(200).json({
      success: true,
      data,
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: 'Gagal mengambil isi artikel',
      error: err.message,
    });
  }
}
