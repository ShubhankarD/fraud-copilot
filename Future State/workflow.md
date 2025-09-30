
# Workflow – Analyst + AI Copilot Journey

This document describes the conceptual workflow for a demo chatbot application designed for fraud/AML analysts.  
The goal is to **augment existing alert/case management systems (e.g., Actimize)** rather than replace them.

---

## 🔹 Workflow Stages

### 1. Alert Intake & Selection
- **Actor:** System → Analyst  
- Alerts are generated in Actimize (or equivalent).  
- Analyst selects an alert from the dashboard, which shows number of alerts, severity, and filters.

---

### 2. AI-Powered Alert Review
- **Actor:** AI → Analyst  
- AI summarizes alert: transaction details, risk score, triggered rules, anomalies.  
- Inline drilldowns: disputes, prior alerts, transaction history.  
- Analyst can ask: *“Show me all disputes in the last 2 years.”*

---

### 3. Analyst Validation
- **Actor:** Analyst ↔ AI  
- Analyst verifies AI summary against data.  
- Analyst requests drilldowns or explanations.  
- Ensures **human-in-the-loop validation**.

---

### 4. SAR Drafting
- **Actor:** AI → Analyst  
- Analyst triggers **Draft SAR**.  
- AI generates structured draft:  
  - Summary of alert  
  - Observations (risk, anomalies, rules)  
  - Recommendation  
- Analyst reviews/edits draft. AI saves time but **analyst owns final narrative**.

---

### 5. Decision & Alert Completion
- **Actor:** Analyst  
- Analyst decides:  
- 1. **Escalate (File SAR)** – export SAR draft to case management.  
- 2. **Dismiss / Resolve** – alert marked non-suspicious.  
- Analyst clicks **Mark as Complete**.  
- Alert moves to *Reviewed/Complete* status in dashboard.

---

### 6. Audit Trail & Learning
- **Actor:** System  
- Logs:  
  - AI recommendations  
  - Analyst queries & drilldowns  
  - Final decision  
- Supports **regulatory auditability**.  
- Data can be used to improve AI recommendations over time.

---

## 🔹 Banking Context
- **Not a replacement** for Actimize or other case management systems.  
- Copilot = **extension layer** that:  
  - Speeds up reviews.  
  - Improves consistency.  
  - Cuts SAR drafting effort.  
- **Analyst stays in control**.  
- Provides **audit trail** for compliance.  

---

## ✅ End-to-End Flow
**Alert Intake → AI Review → Analyst Validation → AI Draft SAR → Analyst Decision → Alert Completion → Audit Trail**
