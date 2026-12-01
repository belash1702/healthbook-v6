const express = require('express');
const pool = require('../config/db');
const { verifyToken, requireRole } = require('../middleware/auth');

const router = express.Router();

router.get('/', verifyToken, requireRole('user'), async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM consent_settings WHERE user_id = ?', [
      req.user.id
    ]);
    if (rows.length === 0) {
      await pool.query(
        'INSERT INTO consent_settings (user_id, allow_ai_data, allow_doctor_data) VALUES (?, 1, 1)',
        [req.user.id]
      );
      return res.json({ allow_ai_data: 1, allow_doctor_data: 1 });
    }
    res.json(rows[0]);
  } catch (err) {
    console.error('Get consent error:', err);
    res.status(500).json({ error: 'Failed to load consent settings.' });
  }
});

router.put('/', verifyToken, requireRole('user'), async (req, res) => {
  try {
    const allow_ai_data = req.body.allow_ai_data ? 1 : 0;
    const allow_doctor_data = req.body.allow_doctor_data ? 1 : 0;

    await pool.query(
      `INSERT INTO consent_settings (user_id, allow_ai_data, allow_doctor_data)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE
         allow_ai_data = VALUES(allow_ai_data),
         allow_doctor_data = VALUES(allow_doctor_data)`,
      [req.user.id, allow_ai_data, allow_doctor_data]
    );

    res.json({
      message: 'Privacy & consent preferences updated.',
      allow_ai_data,
      allow_doctor_data
    });
  } catch (err) {
    console.error('Update consent error:', err);
    res.status(500).json({ error: 'Failed to update consent settings.' });
  }
});

module.exports = router;
