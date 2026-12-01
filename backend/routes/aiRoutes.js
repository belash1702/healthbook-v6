const express = require('express');
const OpenAI = require('openai');
const pool = require('../config/db');
const { verifyToken, optionalToken } = require('../middleware/auth');

const router = express.Router();

/* =========================================
   AUTO-ENSURE CHAT TABLES EXIST (SAFE MIGRATION)
   Prevents errors if older schema.sql was imported
========================================= */

let chatSchemaChecked = false;

async function ensureChatSchema() {
  if (chatSchemaChecked) return;
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS chat_conversations (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        title VARCHAR(255) NOT NULL DEFAULT 'New Conversation',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_chat_conv_user (user_id),
        CONSTRAINT fk_chat_conv_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);

    const [cols] = await pool.query(
      `SHOW COLUMNS FROM chat_messages LIKE 'conversation_id'`
    );
    if (cols.length === 0) {
      await pool.query(
        `ALTER TABLE chat_messages ADD COLUMN conversation_id INT NULL AFTER user_id`
      );
      await pool.query(
        `ALTER TABLE chat_messages ADD CONSTRAINT fk_chat_msg_conv FOREIGN KEY (conversation_id) REFERENCES chat_conversations(id) ON DELETE CASCADE`
      );
    }
    chatSchemaChecked = true;
  } catch (err) {
    console.warn('Chat schema check warning:', err.message);
  }
}

/* =========================================
   AI WELLNESS FALLBACK RESPONSE
========================================= */

function generateSmartWellnessReply(
  message,
  profile,
  recentLogs,
  isLoggedIn,
  hasConsent
) {
  const lower = message.toLowerCase();
  let personalPrefix = '';

  if (isLoggedIn && hasConsent && recentLogs.length > 0) {
    const latest = recentLogs[0];

    const avgSteps = Math.round(
      recentLogs.reduce(
        (s, r) => s + Number(r.steps || 0), 0
      ) / recentLogs.length
    );

    const avgSleep = (
      recentLogs.reduce(
        (s, r) => s + Number(r.sleep_hours || 0), 0
      ) / recentLogs.length
    ).toFixed(1);

    personalPrefix = `Looking at your consented records (${profile?.full_name || 'User'} — BMI: ${latest.bmi}, Weight: ${latest.weight_kg} kg, Recent Avg Steps: ${avgSteps}/day, Avg Sleep: ${avgSleep} hrs):

`;
  } else if (isLoggedIn && !hasConsent) {
    personalPrefix = `(Note: Personal health data sharing with AI is currently turned OFF in your Privacy settings, so here is general wellness advice):

`;
  } else if (!isLoggedIn) {
    personalPrefix = `(Guest Mode — You can sign in or register to use your personal health tracking features):

`;
  }

  if (
    lower.includes('bmi') ||
    lower.includes('weight') ||
    lower.includes('lose') ||
    lower.includes('fat')
  ) {
    return `${personalPrefix}• **Safe Pace:** Aim for gradual weight changes rather than rapid weight loss.
• **Daily Movement:** Build up your daily activity gradually. Even two 20-minute walks can help improve fitness.
• **Nutrition Tip:** Include protein-rich foods such as eggs, lentils, fish, chicken and yogurt, along with fiber-rich vegetables.

*For a personalized nutrition plan, consider consulting a qualified healthcare professional.*`;
  }

  if (
    lower.includes('sleep') ||
    lower.includes('tired') ||
    lower.includes('insomnia') ||
    lower.includes('fatigue')
  ) {
    return `${personalPrefix}• **Target Duration:** Most adults need at least 7 hours of sleep regularly.
• **Circadian Anchor:** Wake up at a consistent time every morning.
• **Wind-Down Routine:** Avoid caffeine late in the day and reduce screen use before bedtime.`;
  }

  if (
    lower.includes('water') ||
    lower.includes('hydrat') ||
    lower.includes('drink')
  ) {
    return `${personalPrefix}• **Daily Hydration:** Drink water regularly throughout the day. Your needs depend on activity, weather and health.
• **Easy Habit:** Drink a glass of water after waking up and keep a refillable bottle nearby.`;
  }

  if (
    lower.includes('step') ||
    lower.includes('walk') ||
    lower.includes('exercise') ||
    lower.includes('workout')
  ) {
    return `${personalPrefix}• **Step Progression:** Increase your daily steps gradually according to your current activity level.
• **Strength + Cardio:** Combine walking with suitable strength exercises two or three times per week.
• **Consistency:** Choose activities you enjoy so that you can maintain the routine.`;
  }

  if (
    lower.includes('pain') ||
    lower.includes('fever') ||
    lower.includes('chest') ||
    lower.includes('medicine') ||
    lower.includes('symptom')
  ) {
    return `${personalPrefix}I provide general wellness information, not medical diagnoses or prescriptions. Please consult a qualified physician about medical symptoms. If you experience severe chest pain, difficulty breathing or another emergency symptom, seek emergency medical care immediately.`;
  }

  return `${personalPrefix}Here are three helpful habits you can focus on today:

1. **Movement:** Include regular walking or another activity you enjoy.
2. **Recovery:** Aim for at least 7 hours of sleep.
3. **Hydration:** Drink water regularly throughout the day.

Ask me specifically about **BMI/weight**, **sleep**, **steps**, or **hydration**!`;
}


/* =========================================
   GET ALL SAVED CONVERSATIONS
   REGISTERED USERS ONLY
========================================= */

router.get('/conversations', verifyToken, async (req, res) => {
  try {
    await ensureChatSchema();
    const [rows] = await pool.query(
      `SELECT
          c.id,
          c.title,
          c.created_at,
          c.updated_at,
          COUNT(m.id) AS message_count
       FROM chat_conversations c
       LEFT JOIN chat_messages m
          ON c.id = m.conversation_id
       WHERE c.user_id = ?
       GROUP BY c.id
       ORDER BY c.updated_at DESC`,
      [req.user.id]
    );

    res.json(rows);

  } catch (error) {
    console.error('Conversation loading error:', error);

    res.status(500).json({
      error: 'Unable to load conversations.'
    });
  }
});


/* =========================================
   CREATE NEW CONVERSATION
========================================= */

router.post('/conversations', verifyToken, async (req, res) => {
  try {
    await ensureChatSchema();
    const [result] = await pool.query(
      `INSERT INTO chat_conversations (user_id, title)
       VALUES (?, ?)`,
      [req.user.id, 'New Conversation']
    );

    res.status(201).json({
      id: result.insertId,
      title: 'New Conversation'
    });

  } catch (error) {
    console.error('Conversation creation error:', error);

    res.status(500).json({
      error: 'Unable to create conversation.'
    });
  }
});


/* =========================================
   GET MESSAGES FROM ONE CONVERSATION
   REGISTERED USERS ONLY
========================================= */

router.get('/history/:conversationId', verifyToken, async (req, res) => {
  try {
    await ensureChatSchema();
    const [conversation] = await pool.query(
      `SELECT id
       FROM chat_conversations
       WHERE id = ? AND user_id = ?`,
      [req.params.conversationId, req.user.id]
    );

    if (!conversation.length) {
      return res.status(404).json({
        error: 'Conversation not found.'
      });
    }

    const [messages] = await pool.query(
      `SELECT
          id,
          sender,
          message,
          used_personal_context,
          created_at
       FROM chat_messages
       WHERE conversation_id = ?
         AND user_id = ?
       ORDER BY id ASC`,
      [req.params.conversationId, req.user.id]
    );

    res.json(messages);

  } catch (error) {
    console.error('Message loading error:', error);

    res.status(500).json({
      error: 'Unable to load messages.'
    });
  }
});


/* =========================================
   DELETE ONE CONVERSATION
========================================= */

router.delete(
  '/conversations/:conversationId',
  verifyToken,
  async (req, res) => {
    try {
      await ensureChatSchema();
      const [result] = await pool.query(
        `DELETE FROM chat_conversations
         WHERE id = ? AND user_id = ?`,
        [req.params.conversationId, req.user.id]
      );

      if (!result.affectedRows) {
        return res.status(404).json({
          error: 'Conversation not found.'
        });
      }

      res.json({
        message: 'Conversation deleted successfully.'
      });

    } catch (error) {
      console.error('Conversation deletion error:', error);

      res.status(500).json({
        error: 'Unable to delete conversation.'
      });
    }
  }
);


/* =========================================
   DELETE ALL CONVERSATIONS
========================================= */

router.delete('/history', verifyToken, async (req, res) => {
  try {
    await ensureChatSchema();
    await pool.query(
      `DELETE FROM chat_conversations
       WHERE user_id = ?`,
      [req.user.id]
    );

    // Delete any older messages without a conversation ID.
    await pool.query(
      `DELETE FROM chat_messages
       WHERE user_id = ?
         AND conversation_id IS NULL`,
      [req.user.id]
    );

    res.json({
      message: 'All chat history deleted successfully.'
    });

  } catch (error) {
    console.error('History deletion error:', error);

    res.status(500).json({
      error: 'Unable to delete chat history.'
    });
  }
});


/* =========================================
   AI CHAT STREAMING (GROQ REAL-TIME SSE)
   SUPPORTS GUESTS AND REGISTERED USERS
========================================= */

router.post('/chat/stream', optionalToken, async (req, res) => {

  const {
    message,
    guest_history = [],
    conversation_id
  } = req.body || {};

  if (
    typeof message !== 'string' ||
    !message.trim()
  ) {
    return res.status(400).json({
      error: 'Message cannot be empty.'
    });
  }

  // SSE response headers (Vercel & proxy-safe)
  res.setHeader(
    'Content-Type',
    'text/event-stream; charset=utf-8'
  );
  res.setHeader(
    'Cache-Control',
    'no-cache, no-transform'
  );
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');

  res.flushHeaders?.();

  // Send streaming data
  const sendChunk = (payload) => {
    res.write(`data: ${JSON.stringify(payload)}

`);
  };

  try {
    const isLoggedIn = Boolean(req.user && req.user.id);

    if (isLoggedIn) {
      await ensureChatSchema();
    }

    let hasConsent = false;
    let profile = null;
    let recentLogs = [];
    let priorMessages = [];

    /* =====================================
       REGISTERED USER
    ===================================== */

    if (isLoggedIn) {

      // Find or create the user's conversation
      let activeConversationId = conversation_id;

      if (activeConversationId) {

        const [existing] = await pool.query(
          `SELECT id
           FROM chat_conversations
           WHERE id = ? AND user_id = ?`,
          [activeConversationId, req.user.id]
        );

        if (!existing.length) {
          sendChunk({
            error: 'Conversation not found.'
          });

          return res.end();
        }

      } else {

        const [created] = await pool.query(
          `INSERT INTO chat_conversations
           (user_id, title)
           VALUES (?, ?)`,
          [req.user.id, 'New Conversation']
        );

        activeConversationId = created.insertId;
      }


      // Check health-data sharing permission.
      // Missing consent record means permission is OFF.
      const [consentRows] = await pool.query(
        `SELECT allow_ai_data
         FROM consent_settings
         WHERE user_id = ?`,
        [req.user.id]
      );

      hasConsent = consentRows.length > 0 &&
        Boolean(consentRows[0].allow_ai_data);


      // Load previous messages from this conversation only.
      const [histRows] = await pool.query(
        `SELECT sender, message
         FROM chat_messages
         WHERE user_id = ?
           AND conversation_id = ?
         ORDER BY id DESC
         LIMIT 10`,
        [req.user.id, activeConversationId]
      );

      priorMessages = histRows.reverse().map(m => ({
        role: m.sender === 'user'
          ? 'user'
          : 'assistant',
        content: m.message
      }));


      // Save user's question.
      await pool.query(
        `INSERT INTO chat_messages
         (
           user_id,
           conversation_id,
           sender,
           message,
           used_personal_context
         )
         VALUES (?, ?, 'user', ?, ?)`,
        [
          req.user.id,
          activeConversationId,
          message.trim(),
          hasConsent ? 1 : 0
        ]
      );


      // Set conversation title from the first question.
      const [countRows] = await pool.query(
        `SELECT COUNT(*) AS total
         FROM chat_messages
         WHERE user_id = ?
           AND conversation_id = ?
           AND sender = 'user'`,
        [req.user.id, activeConversationId]
      );

      if (Number(countRows[0].total) === 1) {

        await pool.query(
          `UPDATE chat_conversations
           SET title = ?,
               updated_at = CURRENT_TIMESTAMP
           WHERE id = ? AND user_id = ?`,
          [
            message.trim().substring(0, 55),
            activeConversationId,
            req.user.id
          ]
        );

      } else {

        await pool.query(
          `UPDATE chat_conversations
           SET updated_at = CURRENT_TIMESTAMP
           WHERE id = ? AND user_id = ?`,
          [activeConversationId, req.user.id]
        );
      }


      // Load personal health information only with consent.
      if (hasConsent) {

        const [uRows] = await pool.query(
          `SELECT
             full_name,
             age,
             sex,
             height_cm,
             wellness_goal
           FROM users
           WHERE id = ?`,
          [req.user.id]
        );

        profile = uRows[0] || null;


        const [lRows] = await pool.query(
          `SELECT
             DATE_FORMAT(log_date, '%Y-%m-%d') AS log_date,
             weight_kg,
             bmi,
             steps,
             sleep_hours,
             water_liters
           FROM health_logs
           WHERE user_id = ?
           ORDER BY log_date DESC
           LIMIT 7`,
          [req.user.id]
        );

        recentLogs = lRows;
      }

      // Keep the conversation ID for saving the AI reply.
      req.activeConversationId = activeConversationId;

    }

    /* =====================================
       GUEST USER
       NO DATABASE HISTORY
    ===================================== */

    else if (Array.isArray(guest_history)) {

      // Frontend sends role/content.
      // Also accept sender/message for compatibility.
      priorMessages = guest_history
        .slice(-8)
        .map(m => ({
          role:
            m.role === 'user' || m.sender === 'user'
              ? 'user'
              : 'assistant',

          content: m.content || m.message || ''
        }))
        .filter(m =>
          typeof m.content === 'string' &&
          m.content.trim() !== ''
        );
    }


    /* =====================================
       SEND CONVERSATION METADATA
    ===================================== */

    sendChunk({
      meta: {
        isLoggedIn,
        used_personal_context: hasConsent,
        conversation_id: req.activeConversationId || null
      }
    });


    /* =====================================
       GROQ API (PRIMARY) OR OPENAI / FALLBACK
    ===================================== */

    const groqKey = (process.env.GROQ_API_KEY || '').trim();
    const openaiKey = (process.env.OPENAI_API_KEY || '').trim();

    const useGroq = groqKey.startsWith('gsk_') && !groqKey.includes('your_groq');
    const useOpenAI = !useGroq && openaiKey.startsWith('sk-') && !openaiKey.includes('your-openai');

    let fullReply = '';

    if (useGroq || useOpenAI) {

      const aiClient = useGroq
        ? new OpenAI({
            apiKey: groqKey,
            baseURL: 'https://api.groq.com/openai/v1'
          })
        : new OpenAI({
            apiKey: openaiKey
          });

      const configuredModel = (process.env.GROQ_MODEL || '').trim();
      const primaryModel = useGroq
        ? (configuredModel && configuredModel !== 'llama-3.3-70b-versatile'
            ? configuredModel
            : 'openai/gpt-oss-120b')
        : 'gpt-4o-mini';

      const candidateModels = useGroq
        ? [...new Set([primaryModel, 'openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'llama-3.1-8b-instant'])]
        : ['gpt-4o-mini'];

      const systemPrompt = `You are HealthBook AI, a real-time, supportive AI Wellness Assistant for the "Personalized Health Monitoring and Wellness Recommendation System".

Guidelines:
1. Give clear, actionable, evidence-based wellness advice about physical activity, weight/BMI management, nutrition, sleep hygiene, and hydration.
2. Never diagnose diseases or prescribe medication.
3. Always recommend consulting a qualified physician for medical symptoms.
4. Keep answers clear, well-structured with bullet points, and encouraging.
5. Do not claim to have accessed personal health information unless it was provided in the consented context below.

${
  isLoggedIn && hasConsent
    ? `Consented User Profile: ${JSON.stringify(profile)}
Recent 7-Day Health Logs: ${JSON.stringify(recentLogs)}`

    : isLoggedIn && !hasConsent
      ? 'The user has not enabled personal health data sharing with AI in Privacy settings. Give general wellness advice without referencing personal health records.'

      : 'The user is chatting in Public Guest Mode. Give helpful general wellness advice.'
}`;

      const chatMessages = [
        {
          role: 'system',
          content: systemPrompt
        },
        ...priorMessages,
        {
          role: 'user',
          content: message.trim()
        }
      ];

      let stream = null;
      let lastModelError = null;

      for (const candidateModel of candidateModels) {
        try {
          console.log(`[AI] Trying provider=${useGroq ? 'Groq' : 'OpenAI'} model=${candidateModel}`);
          stream = await aiClient.chat.completions.create({
            model: candidateModel,
            messages: chatMessages,
            temperature: 0.65,
            max_tokens: 700,
            stream: true
          });
          break;
        } catch (modelErr) {
          lastModelError = modelErr;
          const isModelNotFound =
            modelErr?.status === 404 ||
            String(modelErr?.message || '').toLowerCase().includes('does not exist');
          if (isModelNotFound) {
            console.warn(`[AI] Model ${candidateModel} unavailable, trying next fallback model...`);
            continue;
          }
          throw modelErr;
        }
      }

      if (!stream) {
        throw lastModelError || new Error('No available Groq model responded.');
      }


      // Stream AI response token by token.
      for await (const part of stream) {
        const token = part.choices[0]?.delta?.content || '';
        if (token) {
          fullReply += token;
          sendChunk({ token });
        }
      }

    } else {

      // Fallback response when no API key is configured.
      fullReply = generateSmartWellnessReply(
        message.trim(),
        profile,
        recentLogs,
        isLoggedIn,
        hasConsent
      );

      // Stream the fallback response word by word.
      const tokens = fullReply.split(/(\s+)/);

      for (const tok of tokens) {
        sendChunk({ token: tok });
        await new Promise(resolve => setTimeout(resolve, 18));
      }
    }


    /* =====================================
       SAVE AI RESPONSE
       REGISTERED USERS ONLY
    ===================================== */

    if (isLoggedIn && fullReply) {

      await pool.query(
        `INSERT INTO chat_messages
         (
           user_id,
           conversation_id,
           sender,
           message,
           used_personal_context
         )
         VALUES (?, ?, 'ai', ?, ?)`,
        [
          req.user.id,
          req.activeConversationId,
          fullReply,
          hasConsent ? 1 : 0
        ]
      );

      await pool.query(
        `UPDATE chat_conversations
         SET updated_at = CURRENT_TIMESTAMP
         WHERE id = ? AND user_id = ?`,
        [
          req.activeConversationId,
          req.user.id
        ]
      );
    }


    /* =====================================
       FINISH STREAM
    ===================================== */

    sendChunk({
      done: true
    });

    res.end();

  } catch (err) {

    console.error('Streaming AI error:', err);

    if (!res.writableEnded) {

      sendChunk({
        error: err?.message
          ? `AI service error: ${err.message}`
          : 'AI service interrupted. Please try again.'
      });

      res.end();
    }
  }
});


/* =========================================
   EXPORT ROUTER
========================================= */

module.exports = router;
