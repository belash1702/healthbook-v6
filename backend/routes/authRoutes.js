const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pool = require('../config/db');
const { verifyToken } = require('../middleware/auth');

const router = express.Router();

function createToken(user) {
  return jwt.sign(
    {
      id: user.id,
      email: user.email,
      role: user.role,
      full_name: user.full_name
    },
    process.env.JWT_SECRET || 'fallback_secret',
    { expiresIn: '7d' }
  );
}

// POST /api/auth/register
router.post('/register', async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const {
      full_name,
      email,
      password,
      role = 'user',
      age,
      sex,
      height_cm,
      wellness_goal,
      specialty,
      license_number,
      bio,
      billing_model = 'both',
      hourly_rate_bdt = 800,
      monthly_rate_bdt = 3000,
      bkash_number = '',
      nagad_number = ''
    } = req.body;

    const cleanEmail = (email || '').trim().toLowerCase();

    if (!full_name || !cleanEmail || !password) {
      return res.status(400).json({ error: 'Full name, email, and password are required.' });
    }
    if (password.length < 4) {
      return res.status(400).json({ error: 'Password must be at least 4 characters.' });
    }
    if (!['user', 'doctor'].includes(role)) {
      return res.status(400).json({ error: 'Invalid registration role.' });
    }
    if (role === 'doctor' && (!specialty || !license_number)) {
      return res.status(400).json({ error: 'Doctors must provide specialty and license number.' });
    }
    if (role === 'doctor' && !bkash_number.trim() && !nagad_number.trim()) {
      return res.status(400).json({ error: 'Doctors must provide at least one payment number (bKash or Nagad).' });
    }

    const [existing] = await conn.query('SELECT id FROM users WHERE email = ?', [cleanEmail]);
    if (existing.length > 0) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    await conn.beginTransaction();

    const password_hash = await bcrypt.hash(password, 10);
    const [userResult] = await conn.query(
      `INSERT INTO users (full_name, email, password_hash, role, age, sex, height_cm, wellness_goal)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        full_name.trim(),
        cleanEmail,
        password_hash,
        role,
        age || null,
        sex || null,
        height_cm || 170,
        wellness_goal || 'Maintain balanced daily wellness'
      ]
    );

    const newUserId = userResult.insertId;

    if (role === 'user') {
      await conn.query(
        'INSERT INTO consent_settings (user_id, allow_ai_data, allow_doctor_data) VALUES (?, 1, 1)',
        [newUserId]
      );
    } else if (role === 'doctor') {
      const [bkashCol] = await conn.query("SHOW COLUMNS FROM doctor_profiles LIKE 'bkash_number'");
      if (bkashCol.length === 0) {
        await conn.query('ALTER TABLE doctor_profiles ADD COLUMN bkash_number VARCHAR(30) NULL AFTER monthly_rate_bdt');
      }
      const [nagadCol] = await conn.query("SHOW COLUMNS FROM doctor_profiles LIKE 'nagad_number'");
      if (nagadCol.length === 0) {
        await conn.query('ALTER TABLE doctor_profiles ADD COLUMN nagad_number VARCHAR(30) NULL AFTER bkash_number');
      }
      await conn.query(
        `INSERT INTO doctor_profiles
         (user_id, specialty, license_number, bio, billing_model, hourly_rate_bdt, monthly_rate_bdt, bkash_number, nagad_number, is_verified)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
        [
          newUserId,
          specialty.trim(),
          license_number.trim(),
          bio || '',
          billing_model,
          Number(hourly_rate_bdt) || 800,
          Number(monthly_rate_bdt) || 3000,
          bkash_number.trim() || null,
          nagad_number.trim() || null
        ]
      );
    }

    await conn.commit();

    const newUser = {
      id: newUserId,
      email: cleanEmail,
      role,
      full_name: full_name.trim(),
      age: age || null,
      sex: sex || null,
      height_cm: height_cm || 170,
      wellness_goal: wellness_goal || 'Maintain balanced daily wellness'
    };
    const token = createToken(newUser);

    res.status(201).json({
      message:
        role === 'doctor'
          ? 'Doctor registered! Your profile is pending Admin verification.'
          : 'Account created successfully!',
      token,
      user: newUser
    });
  } catch (err) {
    await conn.rollback();
    console.error('Register error:', err);
    res.status(500).json({ error: 'Database error during registration. Check MySQL connection.' });
  } finally {
    conn.release();
  }
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const cleanEmail = (req.body.email || '').trim().toLowerCase();
    const password = req.body.password || '';

    if (!cleanEmail || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const [rows] = await pool.query('SELECT * FROM users WHERE email = ?', [cleanEmail]);
    if (rows.length === 0) {
      return res.status(401).json({ error: 'No account found with this email.' });
    }

    const user = rows[0];
    let isMatch = await bcrypt.compare(password, user.password_hash);

    // Production security: strictly verify bcrypt hash without demo fallbacks

    if (!isMatch) {
      return res.status(401).json({ error: 'Incorrect password. Please try again.' });
    }

    const token = createToken(user);
    res.json({
      token,
      user: {
        id: user.id,
        full_name: user.full_name,
        email: user.email,
        role: user.role,
        age: user.age,
        sex: user.sex,
        height_cm: user.height_cm,
        wellness_goal: user.wellness_goal
      }
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Database connection error during login.' });
  }
});

// GET /api/auth/me
router.get('/me', verifyToken, async (req, res) => {
  try {
    const [rows] = await pool.query(
      'SELECT id, full_name, email, role, age, sex, height_cm, wellness_goal, created_at FROM users WHERE id = ?',
      [req.user.id]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'User not found.' });

    const profile = rows[0];
    if (profile.role === 'doctor') {
      const [docRows] = await pool.query('SELECT * FROM doctor_profiles WHERE user_id = ?', [
        req.user.id
      ]);
      profile.doctor_profile = docRows[0] || null;
    }
    res.json(profile);
  } catch (err) {
    console.error('Profile fetch error:', err);
    res.status(500).json({ error: 'Failed to load profile.' });
  }
});

// PUT /api/auth/me
router.put('/me', verifyToken, async (req, res) => {
  try {
    const { full_name, age, sex, height_cm, wellness_goal } = req.body;
    await pool.query(
      `UPDATE users SET full_name = ?, age = ?, sex = ?, height_cm = ?, wellness_goal = ? WHERE id = ?`,
      [full_name, age || null, sex || null, height_cm || 170, wellness_goal || '', req.user.id]
    );
    res.json({ message: 'Profile updated successfully.' });
  } catch (err) {
    console.error('Profile update error:', err);
    res.status(500).json({ error: 'Failed to update profile.' });
  }
});

// GET /api/auth/export
router.get('/export', verifyToken, async (req, res) => {
  try {
    const [userRows] = await pool.query(
      'SELECT id, full_name, email, role, age, sex, height_cm, wellness_goal, created_at FROM users WHERE id = ?',
      [req.user.id]
    );
    const [logs] = await pool.query(
      'SELECT * FROM health_logs WHERE user_id = ? ORDER BY log_date DESC',
      [req.user.id]
    );
    const [consent] = await pool.query('SELECT * FROM consent_settings WHERE user_id = ?', [
      req.user.id
    ]);
    const [consultations] = await pool.query(
      'SELECT * FROM consultations WHERE patient_id = ? OR doctor_id = ?',
      [req.user.id, req.user.id]
    );
    const [chats] = await pool.query('SELECT * FROM chat_messages WHERE user_id = ?', [
      req.user.id
    ]);

    res.json({
      exported_at: new Date().toISOString(),
      profile: userRows[0],
      consent: consent[0] || null,
      health_logs: logs,
      consultations,
      ai_chat_history: chats
    });
  } catch (err) {
    console.error('Export error:', err);
    res.status(500).json({ error: 'Failed to export user data.' });
  }
});

// DELETE /api/auth/delete-account
router.delete('/delete-account', verifyToken, async (req, res) => {
  try {
    await pool.query('DELETE FROM users WHERE id = ?', [req.user.id]);
    res.json({ message: 'Your account and all associated records have been permanently deleted.' });
  } catch (err) {
    console.error('Account delete error:', err);
    res.status(500).json({ error: 'Failed to delete account.' });
  }
});

module.exports = router;
