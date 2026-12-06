# PlaceTrack — Student Placement Portal & Accreditation Engine

> An enterprise-grade campus placement automation portal featuring a RAG AI Placement Copilot, SHA-256 verified offer certificates, real-time Socket.IO drive/shortlist streams, and checksum-sealed NAAC Criterion 5.2.1 / NIRF accreditation reporting.

[![CI Pipeline](https://img.shields.io/badge/CI-Passing-1f5c3a?style=for-the-badge&logo=github-actions&logoColor=white)](https://github.com/anoopcodehack/Student-Placement-Tracker/actions)
[![Tests](https://img.shields.io/badge/Tests-122%20Verified-brightgreen?style=for-the-badge&logo=checkmarx&logoColor=white)](#automated-testing--qa-suite)
[![Docker](https://img.shields.io/badge/Docker-Ready-2496ED?style=for-the-badge&logo=docker&logoColor=white)](#docker-deployment)

---

## Live Endpoints

| Environment | Link |
|---|---|
| Production Web App | [student-placement-tracker-navy.vercel.app](https://student-placement-tracker-navy.vercel.app/) |
| Health Check API | `https://student-placement-tracker.onrender.com/api/health` |
| Public Audit & Offer Verification | `/verify/:verificationId` |

---

## Core Modules

| Module | Key Capabilities |
|---|---|
| **NAAC 5.2.1 & NIRF Audit Engine** | Statutory placement ratio `(placed / totalOutgoing) * 100`, exact even/odd cohort Median CTC, vector PDF & 5-sheet Excel export (`NIRF_Salary_Compliance`, `Cryptographic_Checksum_Seal`), SHA-256 + HMAC seals verifiable at `/verify/:auditId` |
| **Verified Offer Certificates** | `SHA-256 + HMAC-SHA256` signed offers (`OFFER-YYYY-XXXXXX`), QR code embedding, public PII-redacted `/verify/:verificationId` fraud & revocation detection |
| **RAG AI Placement Copilot** | 128d semantic vectors + MongoDB `$vectorSearch` retrieval, resume-vs-JD gap detection, targeted action plan, 5 practice coding/system design questions with Gemini cascade fallback |
| **Real-Time Socket.IO Streams** | Live drive applicant ticker updates & room-targeted round shortlist push alerts with Web Audio chime, browser notifications & notification bell |
| **Flash Drive Concurrency Engine** | Atomic conditional slot reservation (`$inc` with `$lt`), token bucket rate limiter, `X-Idempotency-Key` cache, atomic rollback on withdrawal |
| **Recruitment Drives & Eligibility** | 4-point live eligibility criteria engine (`CGPA`, backlogs, branches, unplaced), compound unique index `{ company, student }`, 1-click apply & HR Excel roster |
| **Company Prep Hub & Analytics** | Topic-categorized Q&A bank, hiring roadmaps, ATS resume scorer, AI mock interviews, Chart.js analytics, persisted profile avatars |

---

## Automated Testing & QA Suite

Run from `placement-tracker/`:

```bash
# 77 backend unit tests across 12 suites + 23 client unit tests across 2 suites
npm run test:unit

# Backend V8 code coverage report (82.44% overall lines; 100% on core auth/eligibility/socket/models)
npm run test:coverage

# 3 high-load performance & concurrency benchmarks
npm run test:perf

# 8 OWASP security & penetration tests across 5 suites
npm run test:security

# 11-step full-flow integration suite on in-memory MongoDB
npm --prefix server run test:integration

# Client React Testing Library suite (23 tests) & production build check
npm run test:client
npm run build
```

---

## Tech Stack

| Layer | Technology |
|---|---|
| **Frontend** | React 18, React Router v6, Bootstrap 5, Chart.js, `react-chartjs-2`, `react-toastify`, `qrcode` |
| **Backend** | Node.js (18/20), Express.js, Socket.IO, JWT, `bcryptjs`, `multer`, `pdf-parse`, `@google/generative-ai`, Nodemailer |
| **Database** | MongoDB 6.0 / Atlas + Mongoose (`$vectorSearch` pipelines, compound unique indexes) |
| **Reports & Crypto** | `jsPDF`, `jspdf-autotable`, SheetJS (`xlsx`), Node `crypto` (`SHA-256` & `HMAC-SHA256`) |
| **DevOps & QA** | GitHub Actions CI/CD, Docker, Docker Compose, Render IaC, Node Native Test Runner |

---

## Docker Deployment

```bash
# From workspace root
docker-compose up --build
```

Access the application at `http://localhost:5000`.

---

## Local Development

### 1. Backend
```bash
cd server
npm install
npm run dev
```

### 2. Frontend
```bash
cd ../client
npm install
npm start
```

---

## Attribution & License

Developed for **Sahyadri College of Engineering & Management, Mangaluru** by **Anoop A** ([@anoopcodehack](https://github.com/anoopcodehack)).

> **Note on Sample Data**: All student names, USNs, CTC figures, placement records, phone numbers, and email addresses in seeded datasets are synthetic sample data for demonstration and automated testing purposes.

Licensed under the **MIT License**.
