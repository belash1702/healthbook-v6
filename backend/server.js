const express = require('express');
const cors = require('cors');
require('dotenv').config();

const authRoutes = require('./routes/authRoutes');
const healthRoutes = require('./routes/healthRoutes');
const consentRoutes = require('./routes/consentRoutes');
const aiRoutes = require('./routes/aiRoutes');
const doctorRoutes = require('./routes/doctorRoutes');
const adminRoutes = require('./routes/adminRoutes');

const app = express();

app.use(cors({ origin: '*' }));
app.use(express.json());

// Friendly root & health-check routes so visiting the backend URL never looks broken
app.get('/', (req, res) => {
  res.json({
    status: 'OK',
    message: 'Personalized Health Monitoring & Wellness API is live.',
    frontend_local_url: 'http://localhost:5173'
  });
});

app.get('/api/health-check', (req, res) => {
  res.json({ status: 'OK', system: 'Personalized Health Monitoring & Wellness System' });
});

app.use('/api/auth', authRoutes);
app.use('/api/health', healthRoutes);
app.use('/api/consent', consentRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/doctors', doctorRoutes);
app.use('/api/admin', adminRoutes);

// Only bind to a port when running locally (Vercel invokes the exported app directly)
if (process.env.NODE_ENV !== 'production' && !process.env.VERCEL) {
  const PORT = process.env.PORT || 5000;
  const activeKey = (process.env.GROQ_API_KEY || '').trim();
  const activeModel = process.env.GROQ_MODEL || 'openai/gpt-oss-120b';
  app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
    console.log(`Groq AI configured: ${activeKey.startsWith('gsk_') ? 'YES' : 'NO'} | Model: ${activeModel}`);
  });
}

module.exports = app;
