const express = require('express');
const pool = require('../config/db');
const { verifyToken, requireRole } = require('../middleware/auth');

const router = express.Router();

let paymentSchemaChecked = false;

async function ensurePaymentSchema() {
  if (paymentSchemaChecked) return;
  try {
    const [bkashCol] = await pool.query("SHOW COLUMNS FROM doctor_profiles LIKE 'bkash_number'");
    if (bkashCol.length === 0) {
      await pool.query('ALTER TABLE doctor_profiles ADD COLUMN bkash_number VARCHAR(30) NULL AFTER monthly_rate_bdt');
    }
    const [nagadCol] = await pool.query("SHOW COLUMNS FROM doctor_profiles LIKE 'nagad_number'");
    if (nagadCol.length === 0) {
      await pool.query('ALTER TABLE doctor_profiles ADD COLUMN nagad_number VARCHAR(30) NULL AFTER bkash_number');
    }

    const [methodCol] = await pool.query("SHOW COLUMNS FROM consultations LIKE 'payment_method'");
    if (methodCol.length === 0) {
      await pool.query("ALTER TABLE consultations ADD COLUMN payment_method ENUM('bkash', 'nagad') NOT NULL DEFAULT 'bkash' AFTER plan_type");
    }
    const [senderCol] = await pool.query("SHOW COLUMNS FROM consultations LIKE 'sender_number'");
    if (senderCol.length === 0) {
      await pool.query('ALTER TABLE consultations ADD COLUMN sender_number VARCHAR(30) NULL AFTER payment_method');
    }

    await pool.query(
      "ALTER TABLE consultations MODIFY COLUMN payment_status ENUM('pending_verification', 'paid', 'rejected', 'refunded') NOT NULL DEFAULT 'pending_verification'"
    );

    await pool.query(`
      CREATE TABLE IF NOT EXISTS consultation_messages (
        id INT AUTO_INCREMENT PRIMARY KEY,
        consultation_id INT NOT NULL,
        sender_id INT NOT NULL,
        sender_role ENUM('user', 'doctor') NOT NULL,
        message_text TEXT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT fk_cmsg_consult FOREIGN KEY (consultation_id) REFERENCES consultations(id) ON DELETE CASCADE,
        CONSTRAINT fk_cmsg_sender FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);

    paymentSchemaChecked = true;
  } catch (err) {
    console.warn('Payment schema check warning:', err.message);
  }
}

// GET /api/doctors/verified
router.get('/verified', verifyToken, async (req, res) => {
  try {
    await ensurePaymentSchema();
    const [doctors] = await pool.query(
      `SELECT u.id, u.full_name, u.email,
              dp.specialty, dp.license_number, dp.bio,
              dp.billing_model, dp.hourly_rate_bdt, dp.monthly_rate_bdt,
              dp.bkash_number, dp.nagad_number, dp.verified_at
       FROM users u
       JOIN doctor_profiles dp ON u.id = dp.user_id
       WHERE u.role = 'doctor' AND dp.is_verified = 1
       ORDER BY dp.verified_at DESC`
    );
    res.json(doctors);
  } catch (err) {
    console.error('Fetch verified doctors error:', err);
    res.status(500).json({ error: 'Failed to load verified doctors.' });
  }
});

// PUT /api/doctors/pricing
router.put('/pricing', verifyToken, requireRole('doctor'), async (req, res) => {
  try {
    await ensurePaymentSchema();
    const {
      specialty,
      bio,
      billing_model,
      hourly_rate_bdt,
      monthly_rate_bdt,
      bkash_number,
      nagad_number
    } = req.body;

    if (!['hourly', 'monthly', 'both'].includes(billing_model)) {
      return res.status(400).json({ error: 'Billing model must be hourly, monthly, or both.' });
    }

    const cleanBkash = (bkash_number || '').trim();
    const cleanNagad = (nagad_number || '').trim();

    if (!cleanBkash && !cleanNagad) {
      return res.status(400).json({
        error: 'Please provide at least one receiving payment number (bKash or Nagad).'
      });
    }

    await pool.query(
      `UPDATE doctor_profiles
       SET specialty = COALESCE(?, specialty),
           bio = COALESCE(?, bio),
           billing_model = ?,
           hourly_rate_bdt = ?,
           monthly_rate_bdt = ?,
           bkash_number = ?,
           nagad_number = ?
       WHERE user_id = ?`,
      [
        specialty || null,
        bio !== undefined ? bio : null,
        billing_model,
        Number(hourly_rate_bdt) || 0,
        Number(monthly_rate_bdt) || 0,
        cleanBkash || null,
        cleanNagad || null,
        req.user.id
      ]
    );

    res.json({ message: 'Doctor fee structure & bKash/Nagad payment numbers updated successfully!' });
  } catch (err) {
    console.error('Update doctor pricing error:', err);
    res.status(500).json({ error: 'Failed to update pricing and payment details.' });
  }
});

// POST /api/doctors/consultations
router.post('/consultations', verifyToken, requireRole('user'), async (req, res) => {
  try {
    await ensurePaymentSchema();
    const {
      doctor_id,
      plan_type,
      payment_method,
      sender_number,
      transaction_ref,
      patient_question,
      selected_log_ids = []
    } = req.body;

    if (!doctor_id || !['hourly', 'monthly'].includes(plan_type) || !patient_question?.trim()) {
      return res.status(400).json({
        error: 'Doctor, plan type (hourly/monthly), and your consultation question are required.'
      });
    }

    if (!['bkash', 'nagad'].includes(payment_method)) {
      return res.status(400).json({
        error: 'Please select a valid payment method (bKash or Nagad).'
      });
    }

    const cleanSender = (sender_number || '').trim();
    const cleanTrxId = (transaction_ref || '').trim().toUpperCase();

    if (!cleanSender || cleanSender.length < 11) {
      return res.status(400).json({
        error: 'Please enter the valid mobile number you sent payment from (e.g., 01XXXXXXXXX).'
      });
    }

    if (!cleanTrxId || cleanTrxId.length < 5) {
      return res.status(400).json({
        error: 'Please enter a valid bKash/Nagad Transaction ID (TrxID).'
      });
    }

    const [docRows] = await pool.query(
      `SELECT u.id, u.full_name, dp.is_verified, dp.billing_model,
              dp.hourly_rate_bdt, dp.monthly_rate_bdt, dp.bkash_number, dp.nagad_number
       FROM users u
       JOIN doctor_profiles dp ON u.id = dp.user_id
       WHERE u.id = ? AND u.role = 'doctor'`,
      [doctor_id]
    );

    if (docRows.length === 0) {
      return res.status(404).json({ error: 'Doctor not found.' });
    }
    const doctor = docRows[0];
    if (!doctor.is_verified) {
      return res.status(403).json({ error: 'This doctor is not yet verified by Admin.' });
    }

    if (payment_method === 'bkash' && !doctor.bkash_number) {
      return res.status(400).json({ error: 'This doctor does not accept bKash payments.' });
    }
    if (payment_method === 'nagad' && !doctor.nagad_number) {
      return res.status(400).json({ error: 'This doctor does not accept Nagad payments.' });
    }

    if (doctor.billing_model !== 'both' && doctor.billing_model !== plan_type) {
      return res.status(400).json({
        error: `This doctor only accepts ${doctor.billing_model} consultations.`
      });
    }

    const amount_paid_bdt =
      plan_type === 'hourly' ? Number(doctor.hourly_rate_bdt) : Number(doctor.monthly_rate_bdt);

    const [consentRows] = await pool.query(
      'SELECT allow_doctor_data FROM consent_settings WHERE user_id = ?',
      [req.user.id]
    );
    const canShareLogs =
      consentRows.length === 0 ? true : Boolean(consentRows[0].allow_doctor_data);

    let sharedSnapshot = [];
    if (canShareLogs && Array.isArray(selected_log_ids) && selected_log_ids.length > 0) {
      const placeholders = selected_log_ids.map(() => '?').join(',');
      const [logs] = await pool.query(
        `SELECT DATE_FORMAT(log_date, '%Y-%m-%d') AS log_date, weight_kg, bmi, steps, sleep_hours, water_liters, notes
         FROM health_logs
         WHERE user_id = ? AND id IN (${placeholders})
         ORDER BY log_date DESC`,
        [req.user.id, ...selected_log_ids]
      );
      sharedSnapshot = logs;
    }

    const [result] = await pool.query(
      `INSERT INTO consultations
       (patient_id, doctor_id, plan_type, payment_method, sender_number, amount_paid_bdt, payment_status, transaction_ref, patient_question, shared_logs_snapshot)
       VALUES (?, ?, ?, ?, ?, ?, 'pending_verification', ?, ?, ?)`,
      [
        req.user.id,
        doctor_id,
        plan_type,
        payment_method,
        cleanSender,
        amount_paid_bdt,
        cleanTrxId,
        patient_question.trim(),
        JSON.stringify(sharedSnapshot)
      ]
    );

    res.status(201).json({
      message: `Consultation submitted! Your ${payment_method.toUpperCase()} payment (TrxID: ${cleanTrxId}) is awaiting doctor verification.`,
      consultation_id: result.insertId,
      transaction_ref: cleanTrxId,
      payment_method,
      amount_paid_bdt,
      payment_status: 'pending_verification',
      shared_logs_count: sharedSnapshot.length
    });
  } catch (err) {
    console.error('Create consultation error:', err);
    res.status(500).json({ error: 'Failed to submit consultation request.' });
  }
});

// GET /api/doctors/consultations
router.get('/consultations', verifyToken, async (req, res) => {
  try {
    await ensurePaymentSchema();
    if (req.user.role === 'user') {
      const [rows] = await pool.query(
        `SELECT c.*, u.full_name AS doctor_name, dp.specialty, dp.bkash_number, dp.nagad_number
         FROM consultations c
         JOIN users u ON c.doctor_id = u.id
         LEFT JOIN doctor_profiles dp ON u.id = dp.user_id
         WHERE c.patient_id = ?
         ORDER BY c.created_at DESC`,
        [req.user.id]
      );
      return res.json(rows);
    }

    if (req.user.role === 'doctor') {
      const [rows] = await pool.query(
        `SELECT c.*, u.full_name AS patient_name, u.age AS patient_age, u.sex AS patient_sex, u.wellness_goal
         FROM consultations c
         JOIN users u ON c.patient_id = u.id
         WHERE c.doctor_id = ?
         ORDER BY FIELD(c.payment_status, 'pending_verification', 'paid', 'rejected', 'refunded'), c.created_at DESC`,
        [req.user.id]
      );
      return res.json(rows);
    }

    res.status(403).json({ error: 'Invalid role for consultations.' });
  } catch (err) {
    console.error('List consultations error:', err);
    res.status(500).json({ error: 'Failed to fetch consultations.' });
  }
});

// PUT /api/doctors/consultations/:id/verify-payment
router.put('/consultations/:id/verify-payment', verifyToken, requireRole('doctor'), async (req, res) => {
  try {
    await ensurePaymentSchema();
    const { action } = req.body; // 'approve' or 'reject'

    if (!['approve', 'reject'].includes(action)) {
      return res.status(400).json({ error: 'Invalid payment verification action.' });
    }

    const nextStatus = action === 'approve' ? 'paid' : 'rejected';

    const [result] = await pool.query(
      `UPDATE consultations
       SET payment_status = ?
       WHERE id = ? AND doctor_id = ?`,
      [nextStatus, req.params.id, req.user.id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Consultation not found for this doctor.' });
    }

    res.json({
      message:
        action === 'approve'
          ? 'Payment verified! Consultation access is now unlocked.'
          : 'Payment marked as rejected.',
      payment_status: nextStatus
    });
  } catch (err) {
    console.error('Verify payment error:', err);
    res.status(500).json({ error: 'Failed to update payment status.' });
  }
});

// PUT /api/doctors/consultations/:id/reply
router.put('/consultations/:id/reply', verifyToken, requireRole('doctor'), async (req, res) => {
  try {
    await ensurePaymentSchema();
    const { doctor_advice, followup_notes } = req.body;
    if (!doctor_advice || !doctor_advice.trim()) {
      return res.status(400).json({ error: 'Doctor advice cannot be empty.' });
    }

    const [rows] = await pool.query(
      'SELECT id, payment_status FROM consultations WHERE id = ? AND doctor_id = ?',
      [req.params.id, req.user.id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: 'Consultation not found for this doctor.' });
    }

    if (rows[0].payment_status !== 'paid') {
      return res.status(403).json({
        error: 'Please verify and approve the patient’s bKash/Nagad payment before submitting consultation advice.'
      });
    }

    await pool.query(
      `UPDATE consultations
       SET doctor_advice = ?, followup_notes = ?, status = 'answered', answered_at = NOW()
       WHERE id = ? AND doctor_id = ?`,
      [doctor_advice.trim(), followup_notes || '', req.params.id, req.user.id]
    );

    res.json({ message: 'Consultation advice and follow-up notes saved!' });
  } catch (err) {
    console.error('Reply consultation error:', err);
    res.status(500).json({ error: 'Failed to submit doctor advice.' });
  }
});


// GET /api/doctors/consultations/:id/messages (1-to-1 chat for paid consultations)
router.get('/consultations/:id/messages', verifyToken, async (req, res) => {
  try {
    await ensurePaymentSchema();
    const consultId = req.params.id;

    const [rows] = await pool.query(
      `SELECT c.id, c.patient_id, c.doctor_id, c.payment_status,
              p.full_name AS patient_name, d.full_name AS doctor_name
       FROM consultations c
       JOIN users p ON c.patient_id = p.id
       JOIN users d ON c.doctor_id = d.id
       WHERE c.id = ?`,
      [consultId]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: 'Consultation not found.' });
    }

    const consult = rows[0];
    const isParticipant =
      (req.user.role === 'user' && Number(consult.patient_id) === Number(req.user.id)) ||
      (req.user.role === 'doctor' && Number(consult.doctor_id) === Number(req.user.id));

    if (!isParticipant) {
      return res.status(403).json({ error: 'Access denied to this consultation chat.' });
    }

    if (consult.payment_status !== 'paid') {
      return res.status(403).json({
        error: '1-to-1 chat is locked until the consultation payment is verified by the doctor.'
      });
    }

    const [messages] = await pool.query(
      `SELECT m.id, m.consultation_id, m.sender_id, m.sender_role, m.message_text, m.created_at,
              u.full_name AS sender_name
       FROM consultation_messages m
       JOIN users u ON m.sender_id = u.id
       WHERE m.consultation_id = ?
       ORDER BY m.created_at ASC, m.id ASC`,
      [consultId]
    );

    res.json({
      consultation_id: Number(consultId),
      payment_status: consult.payment_status,
      messages
    });
  } catch (err) {
    console.error('Fetch consultation messages error:', err);
    res.status(500).json({ error: 'Failed to load consultation messages.' });
  }
});

// POST /api/doctors/consultations/:id/messages (send 1-to-1 message)
router.post('/consultations/:id/messages', verifyToken, async (req, res) => {
  try {
    await ensurePaymentSchema();
    const consultId = req.params.id;
    const text = (req.body.message_text || '').trim();

    if (!text) {
      return res.status(400).json({ error: 'Message cannot be empty.' });
    }
    if (text.length > 2000) {
      return res.status(400).json({ error: 'Message must be 2000 characters or fewer.' });
    }

    const [rows] = await pool.query(
      'SELECT id, patient_id, doctor_id, payment_status FROM consultations WHERE id = ?',
      [consultId]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: 'Consultation not found.' });
    }

    const consult = rows[0];
    const isParticipant =
      (req.user.role === 'user' && Number(consult.patient_id) === Number(req.user.id)) ||
      (req.user.role === 'doctor' && Number(consult.doctor_id) === Number(req.user.id));

    if (!isParticipant) {
      return res.status(403).json({ error: 'Access denied to this consultation chat.' });
    }

    if (consult.payment_status !== 'paid') {
      return res.status(403).json({
        error: '1-to-1 chat is locked until the consultation payment is verified by the doctor.'
      });
    }

    const [insertRes] = await pool.query(
      `INSERT INTO consultation_messages (consultation_id, sender_id, sender_role, message_text)
       VALUES (?, ?, ?, ?)`,
      [consultId, req.user.id, req.user.role, text]
    );

    const [savedRows] = await pool.query(
      `SELECT m.id, m.consultation_id, m.sender_id, m.sender_role, m.message_text, m.created_at,
              u.full_name AS sender_name
       FROM consultation_messages m
       JOIN users u ON m.sender_id = u.id
       WHERE m.id = ?`,
      [insertRes.insertId]
    );

    res.status(201).json({
      message: 'Message sent!',
      chat_message: savedRows[0]
    });
  } catch (err) {
    console.error('Send consultation message error:', err);
    res.status(500).json({ error: 'Failed to send message.' });
  }
});

module.exports = router;

