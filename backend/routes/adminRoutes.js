const express = require('express');
const pool = require('../config/db');
const { verifyToken, requireRole } = require('../middleware/auth');

const router = express.Router();

router.get('/doctors', verifyToken, requireRole('admin'), async (req, res) => {
  try {
    const [doctors] = await pool.query(
      `SELECT u.id, u.full_name, u.email, u.created_at,
              dp.specialty, dp.license_number, dp.bio,
              dp.billing_model, dp.hourly_rate_bdt, dp.monthly_rate_bdt,
              dp.is_verified, dp.verified_at
       FROM users u
       JOIN doctor_profiles dp ON u.id = dp.user_id
       WHERE u.role = 'doctor'
       ORDER BY dp.is_verified ASC, u.created_at DESC`
    );
    res.json(doctors);
  } catch (err) {
    console.error('Admin doctors list error:', err);
    res.status(500).json({ error: 'Failed to fetch doctors list.' });
  }
});

router.put('/doctors/:userId/verify', verifyToken, requireRole('admin'), async (req, res) => {
  try {
    const is_verified = req.body.is_verified ? 1 : 0;

    const [result] = await pool.query(
      `UPDATE doctor_profiles
       SET is_verified = ?, verified_at = IF(? = 1, NOW(), NULL)
       WHERE user_id = ?`,
      [is_verified, is_verified, req.params.userId]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Doctor profile not found.' });
    }

    res.json({
      message: is_verified
        ? 'Doctor approved and verified!'
        : 'Doctor verification revoked.'
    });
  } catch (err) {
    console.error('Verify doctor error:', err);
    res.status(500).json({ error: 'Failed to update doctor verification.' });
  }
});

router.get('/stats', verifyToken, requireRole('admin'), async (req, res) => {
  try {
    const [[{ total_users }]] = await pool.query(
      "SELECT COUNT(*) AS total_users FROM users WHERE role = 'user'"
    );
    const [[{ verified_doctors }]] = await pool.query(
      'SELECT COUNT(*) AS verified_doctors FROM doctor_profiles WHERE is_verified = 1'
    );
    const [[{ pending_doctors }]] = await pool.query(
      'SELECT COUNT(*) AS pending_doctors FROM doctor_profiles WHERE is_verified = 0'
    );
    const [[{ total_consultations }]] = await pool.query(
      'SELECT COUNT(*) AS total_consultations FROM consultations'
    );

    res.json({
      total_users,
      verified_doctors,
      pending_doctors,
      total_consultations
    });
  } catch (err) {
    console.error('Admin stats error:', err);
    res.status(500).json({ error: 'Failed to load system stats.' });
  }
});

module.exports = router;
