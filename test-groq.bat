@echo off
cd /d "%~dp0backend"
if not exist "node_modules" (
  echo Installing backend dependencies first...
  call npm install
)
echo Testing Groq API connection and model...
node -e "require('dotenv').config(); const OpenAI = require('openai'); const g = new OpenAI({ apiKey: process.env.GROQ_API_KEY, baseURL: 'https://api.groq.com/openai/v1' }); g.chat.completions.create({ model: process.env.GROQ_MODEL || 'openai/gpt-oss-120b', messages: [{ role: 'user', content: 'Reply with: Groq AI is connected and working!' }] }).then(r => console.log('\nSUCCESS ->', r.choices[0].message.content)).catch(e => console.error('\nERROR ->', e.status, e.message));"
echo.
pause
