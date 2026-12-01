# Personalized Health Monitoring and Wellness Recommendation System (healthbook.v6)

**Capstone Project Prototype — Daffodil International University (Software Engineering)**  
Team: Md. Al Fahim Belash (251-35-359), Md. Raihanul Islam Jillur (251-35-175), Md. Fozle Rabbi (251-35-054)

---

## What's New in v6 (`healthbook.v6`)

1. **1-to-1 Doctor–Patient Consultation Chat Box:**
   - Once the doctor verifies a patient's bKash/Nagad payment (`payment_status = 'paid'`), a private **1-to-1 Direct Consultation Chat Box** unlocks inside both the patient's **Consult a Doctor** history and the doctor's **Doctor Workspace**.
   - Unpaid or pending consultations remain locked until payment verification.
2. **Daily Health Log Custom Targets + Done Tick (`✓`) / Red Cross (`✕`) Indicators:**
   - Clients set their personal daily targets (e.g., **7 hours of sleep/day**, **8,000 steps/day**, **2.5 L water/day**) in **Daily Health Logs**.
   - Every logged entry displays a green **done tick (`✓`)** beside metrics that met or exceeded the target, and a **red cross (`✕`)** beside metrics that fell short, plus a daily goal score (`3/3 ✓`).
3. **Target Fulfillment & Progress Reflection in Trends:**
   - **Health Trends** calculates the exact percentage (`%`) of days each target was fulfilled across 7, 14, or 30 days, along with an overall progress badge (**Strong Progress**, **Steady Progress**, or **Needs Focus**) and `✓` / `✕` indicators on every daily chart bar.

---

## Run Locally on Windows (XAMPP)

1. Start **MySQL** in XAMPP and import `database/schema.sql` in `http://localhost/phpmyadmin` (or let automatic schema migration create the new v6 tables automatically).
2. Open PowerShell in `healthbook.v6/backend`, run `npm install` then `npm run dev`.
3. Open a second PowerShell in `healthbook.v6/frontend`, run `npm install` then `npm run dev`.
4. Open **`http://localhost:5173`**.

To create the production frontend build from the repository root, run `npm run build`.
