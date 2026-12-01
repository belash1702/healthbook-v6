const express = require('express');
const pool = require('../config/db');
const { verifyToken, requireRole } = require('../middleware/auth');

const router = express.Router();

let targetSchemaChecked = false;

async function ensureTargetSchema() {
  if (targetSchemaChecked) return;
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS user_health_targets (
        user_id INT PRIMARY KEY,
        target_steps INT NOT NULL DEFAULT 8000,
        target_sleep_hours DECIMAL(4,2) NOT NULL DEFAULT 7.00,
        target_water_liters DECIMAL(4,2) NOT NULL DEFAULT 2.50,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        CONSTRAINT fk_target_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);
    targetSchemaChecked = true;
  } catch (err) {
    console.warn('Target schema check warning:', err.message);
  }
}

async function getUserTargets(userId) {
  await ensureTargetSchema();
  const [rows] = await pool.query(
    'SELECT target_steps, target_sleep_hours, target_water_liters FROM user_health_targets WHERE user_id = ?',
    [userId]
  );
  if (rows.length === 0) {
    return {
      target_steps: 8000,
      target_sleep_hours: 7,
      target_water_liters: 2.5
    };
  }
  return {
    target_steps: Number(rows[0].target_steps),
    target_sleep_hours: Number(rows[0].target_sleep_hours),
    target_water_liters: Number(rows[0].target_water_liters)
  };
}

function validateHealthInput({ log_date, weight_kg, steps, sleep_hours, water_liters }) {
  if (!log_date) return 'Date is required.';

  const w = Number(weight_kg);
  const s = Number(steps);
  const sl = Number(sleep_hours);
  const wa = Number(water_liters);

  if (Number.isNaN(w) || w < 20 || w > 350) {
    return 'Weight must be between 20 kg and 350 kg.';
  }
  if (!Number.isInteger(s) || s < 0 || s > 100000) {
    return 'Steps must be a whole number between 0 and 100,000.';
  }
  if (Number.isNaN(sl) || sl < 0 || sl > 24) {
    return 'Sleep hours must be between 0 and 24 hours.';
  }
  if (Number.isNaN(wa) || wa < 0 || wa > 15) {
    return 'Water intake must be between 0 and 15 liters.';
  }
  return null;
}

// GET /api/health/targets
router.get('/targets', verifyToken, requireRole('user'), async (req, res) => {
  try {
    const targets = await getUserTargets(req.user.id);
    res.json(targets);
  } catch (err) {
    console.error('Fetch targets error:', err);
    res.status(500).json({ error: 'Failed to load daily health targets.' });
  }
});

// PUT /api/health/targets
router.put('/targets', verifyToken, requireRole('user'), async (req, res) => {
  try {
    await ensureTargetSchema();
    const target_steps = Math.round(Number(req.body.target_steps));
    const target_sleep_hours = Number(req.body.target_sleep_hours);
    const target_water_liters = Number(req.body.target_water_liters);

    if (Number.isNaN(target_steps) || target_steps < 500 || target_steps > 100000) {
      return res.status(400).json({ error: 'Daily steps target must be between 500 and 100,000.' });
    }
    if (Number.isNaN(target_sleep_hours) || target_sleep_hours < 1 || target_sleep_hours > 24) {
      return res.status(400).json({ error: 'Daily sleep target must be between 1 and 24 hours.' });
    }
    if (Number.isNaN(target_water_liters) || target_water_liters < 0.5 || target_water_liters > 15) {
      return res.status(400).json({ error: 'Daily water target must be between 0.5 and 15 liters.' });
    }

    await pool.query(
      `INSERT INTO user_health_targets (user_id, target_steps, target_sleep_hours, target_water_liters)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         target_steps = VALUES(target_steps),
         target_sleep_hours = VALUES(target_sleep_hours),
         target_water_liters = VALUES(target_water_liters)`,
      [req.user.id, target_steps, target_sleep_hours, target_water_liters]
    );

    res.json({
      message: 'Daily wellness targets saved!',
      targets: { target_steps, target_sleep_hours, target_water_liters }
    });
  } catch (err) {
    console.error('Save targets error:', err);
    res.status(500).json({ error: 'Failed to save daily health targets.' });
  }
});

router.post('/logs', verifyToken, requireRole('user'), async (req, res) => {
  try {
    const validationError = validateHealthInput(req.body);
    if (validationError) {
      return res.status(400).json({ error: validationError });
    }

    const { log_date, weight_kg, steps, sleep_hours, water_liters, notes } = req.body;

    const [userRows] = await pool.query('SELECT height_cm FROM users WHERE id = ?', [req.user.id]);
    const heightCm = Number(userRows[0]?.height_cm) || 170;
    const heightM = heightCm / 100;
    const bmi = Number((Number(weight_kg) / (heightM * heightM)).toFixed(1));

    await pool.query(
      `INSERT INTO health_logs (user_id, log_date, weight_kg, bmi, steps, sleep_hours, water_liters, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         weight_kg = VALUES(weight_kg),
         bmi = VALUES(bmi),
         steps = VALUES(steps),
         sleep_hours = VALUES(sleep_hours),
         water_liters = VALUES(water_liters),
         notes = VALUES(notes)`,
      [
        req.user.id,
        log_date,
        Number(weight_kg),
        bmi,
        Number(steps),
        Number(sleep_hours),
        Number(water_liters),
        notes || ''
      ]
    );

    res.status(201).json({
      message: 'Daily wellness log saved!',
      calculated_bmi: bmi
    });
  } catch (err) {
    console.error('Save health log error:', err);
    res.status(500).json({ error: 'Failed to save wellness log.' });
  }
});

router.get('/logs', verifyToken, requireRole('user'), async (req, res) => {
  try {
    const [logs] = await pool.query(
      `SELECT id, DATE_FORMAT(log_date, '%Y-%m-%d') AS log_date, weight_kg, bmi, steps, sleep_hours, water_liters, notes
       FROM health_logs
       WHERE user_id = ?
       ORDER BY log_date DESC
       LIMIT 60`,
      [req.user.id]
    );
    res.json(logs);
  } catch (err) {
    console.error('Fetch logs error:', err);
    res.status(500).json({ error: 'Failed to fetch health logs.' });
  }
});

router.get('/trends', verifyToken, requireRole('user'), async (req, res) => {
  try {
    const targets = await getUserTargets(req.user.id);
    const [logs] = await pool.query(
      `SELECT DATE_FORMAT(log_date, '%Y-%m-%d') AS log_date, weight_kg, bmi, steps, sleep_hours, water_liters
       FROM health_logs
       WHERE user_id = ?
       ORDER BY log_date ASC
       LIMIT 30`,
      [req.user.id]
    );

    if (logs.length === 0) {
      return res.json({
        daily: [],
        targets,
        weekly_summary: null
      });
    }

    const recent7 = logs.slice(-7);
    const count = recent7.length;

    const avgWeight = Number(
      (recent7.reduce((sum, r) => sum + Number(r.weight_kg), 0) / count).toFixed(2)
    );
    const avgSteps = Math.round(recent7.reduce((sum, r) => sum + Number(r.steps), 0) / count);
    const avgSleep = Number(
      (recent7.reduce((sum, r) => sum + Number(r.sleep_hours), 0) / count).toFixed(2)
    );
    const avgWater = Number(
      (recent7.reduce((sum, r) => sum + Number(r.water_liters), 0) / count).toFixed(2)
    );

    const weightChange = Number(
      (Number(recent7[count - 1].weight_kg) - Number(recent7[0].weight_kg)).toFixed(2)
    );

    const enrichedDaily = logs.map((row) => {
      const stepsMet = Number(row.steps) >= targets.target_steps;
      const sleepMet = Number(row.sleep_hours) >= targets.target_sleep_hours;
      const waterMet = Number(row.water_liters) >= targets.target_water_liters;
      const goalsMetCount = [stepsMet, sleepMet, waterMet].filter(Boolean).length;
      return {
        ...row,
        steps_met: stepsMet,
        sleep_met: sleepMet,
        water_met: waterMet,
        goals_met_count: goalsMetCount,
        completion_pct: Math.round((goalsMetCount / 3) * 100)
      };
    });

    res.json({
      daily: enrichedDaily,
      targets,
      weekly_summary: {
        days_recorded: count,
        avg_weight_kg: avgWeight,
        weight_change_kg: weightChange,
        avg_steps: avgSteps,
        avg_sleep_hours: avgSleep,
        avg_water_liters: avgWater,
        latest_bmi: Number(recent7[count - 1].bmi)
      }
    });
  } catch (err) {
    console.error('Trends error:', err);
    res.status(500).json({ error: 'Failed to compute trends.' });
  }
});

module.exports = router;
