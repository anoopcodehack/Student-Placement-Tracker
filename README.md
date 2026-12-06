# PlaceTrack — Enterprise Student Placement Portal & Accreditation Engine

[![CI Pipeline](https://img.shields.io/badge/CI-Passing-1f5c3a?style=for-the-badge&logo=github-actions&logoColor=white)](https://github.com/anoopcodehack/Student-Placement-Tracker/actions)
[![Unit Tests](https://img.shields.io/badge/Tests-122%20Verified-brightgreen?style=for-the-badge&logo=checkmarx&logoColor=white)](#automated-testing--quality-assurance)
[![Docker](https://img.shields.io/badge/Docker-Ready-2496ED?style=for-the-badge&logo=docker&logoColor=white)](#docker--cloud-deployment)
[![React 18](https://img.shields.io/badge/React-18.2-61dafb?style=for-the-badge&logo=react&logoColor=black)](https://react.dev)
[![Node.js](https://img.shields.io/badge/Node.js-18%20%7C%2020-339933?style=for-the-badge&logo=node.js&logoColor=white)](https://nodejs.org)
[![MongoDB](https://img.shields.io/badge/MongoDB-Atlas-47A248?style=for-the-badge&logo=mongodb&logoColor=white)](https://mongodb.com)
[![Socket.io](https://img.shields.io/badge/Socket.IO-Real--Time-010101?style=for-the-badge&logo=socket.io&logoColor=white)](https://socket.io)
[![NAAC Compliant](https://img.shields.io/badge/NAAC-Criterion_5.2.1%20%2B%20NIRF-059669?style=for-the-badge&logo=curseforge&logoColor=white)](https://naac.gov.in)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg?style=for-the-badge)](LICENSE)

An enterprise-grade campus recruitment automation platform, GenAI career copilot, cryptographic trust portal, and statutory **NAAC Criterion 5.2.1 / NIRF accreditation reporting engine**. Engineered to automate drive eligibility checks with atomic 1-click slot reservation, stream live shortlist push notifications over WebSockets, analyze resume-vs-JD skill gaps via RAG vector retrieval, issue QR-verifiable digital offer certificates, and generate checksum-sealed accreditation audits.

---

## Live Deployment & Preview

| Environment | URL | Status |
| :--- | :--- | :--- |
| **Production Web Application** | [student-placement-tracker-navy.vercel.app](https://student-placement-tracker-navy.vercel.app) | `Active` |
| **API Health Check** | `https://student-placement-tracker.onrender.com/api/health` | `Active` |
| **Public Audit & Offer Verification** | `/verify/:verificationId` (Public QR & Audit ID lookup) | `Active` |

---

## Key Core Pillars & Architecture

```mermaid
graph TD
    A[Student / TPO / External Auditor] -->|HTTPS| B[PlaceTrack Client - React 18 SPA]
    B -->|REST API & JWT| C[API Gateway - Express Server]
    B <-->|Bidirectional WebSockets| D[Socket.IO Live Ticker & Shortlist Engine]
    C -->|Mongoose ORM & $vectorSearch| E[(MongoDB Atlas & VectorKnowledge)]
    C -->|SHA-256 & HMAC-SHA256| K[Offer Certificate & NAAC Audit Crypto Seal]
    C -->|jsPDF & SheetJS| F[NAAC Criterion 5.2.1 / NIRF PDF & Excel Engine]
    C -->|128d Embeddings + Gemini Fallback| G[RAG AI Copilot, ATS & Mock Interview]
    C -->|Nodemailer SMTP| H[Email Automation Notification Service]
    I[GitHub Actions CI/CD] -->|Node 18.x & 20.x Gate| C
    J[Docker Engine] -->|Multi-Stage Container| C
```

---

## Enterprise Feature Modules

### 1. Automated NAAC Criterion 5.2.1 & NIRF Accreditation Audit Intelligence
* **Statutory NAAC Placement Rate Formula**: Computes `(Placed Outgoing Students / Total Outgoing Cohort) × 100` across institutional, batch, and branch scopes.
* **Exact Even/Odd Cohort Median CTC**: Sorts confirmed CTC packages and computes the exact midpoint element (`odd_middle`) or midpoint average (`even_average`) for statutory NIRF salary reporting alongside arithmetic mean, min, and max packages.
* **Cryptographic Integrity Checksums (`SHA-256 + HMAC-SHA256`)**: Seals generated audit snapshots (`AuditSnapshot` collection) with canonical payload checksums (`NAAC-521-<YEAR>-<HEX>`) so accreditation officers can verify report authenticity publicly at `/verify/:auditId` or `/api/stats/verify-audit/:auditId` without exposing student PII.
* **1-Click Official Vector PDF & 5-Sheet Excel Workbook**: Generates official letterhead PDF reports (`jsPDF` + `jspdf-autotable`) and multi-sheet `.xlsx` exports (`SheetJS`) containing Executive Summary, Department Breakdown, Confirmed Offers Roster, `NIRF_Salary_Compliance`, and `Cryptographic_Checksum_Seal`.

---

### 2. Cryptographically Verified Offer Letters & Fraud Prevention
* **Tamper-Evident Digital Offer Certificates**: When an admin records or verifies a placement, `offerCrypto.js` seals `{ verificationId, student, company, role, packageLPA, dateOfOffer }` using a canonical **SHA-256** payload digest and institutional **HMAC-SHA256** signature (`OFFER-<YEAR>-<HEX>`).
* **Scannable QR Verification & Public Portal (`/verify/:verificationId`)**: External HRs, recruiters, and auditors can scan the offer certificate QR code (`qrcode` + downloadable vector certificate PDF) or search an `OFFER-...` / `NAAC-...` ID publicly without logging in.
* **Tamper & Revocation Defense**: Any post-issuance manipulation (e.g., inflating CTC figures) or administrative revocation immediately triggers `TAMPERED` or `REVOKED` alerts verified via constant-time comparison (`crypto.timingSafeEqual`), while sensitive student PII remains redacted.

---

### 3. RAG-Powered AI Placement Copilot & JD Gap Analysis
* **Retrieval-Augmented Generation (`ragEngine.js`)**: Indexes company knowledge bases (`VectorKnowledge` collection) using semantic chunking and 128-dimensional L2-normalized dense embeddings with **MongoDB Atlas `$vectorSearch`** aggregation pipelines (and deterministic in-memory cosine similarity fallback).
* **Semantic Resume-vs-JD Skill Gap Analysis (`/copilot`)**: Accepts a student's PDF resume or pasted text alongside a target Job Description to compute semantic alignment scores, pinpoint missing system/tech concepts (e.g., *DynamoDB, Redis Distributed Caching*), and build a targeted action plan.
* **5 Tailored Practice Questions & Resilient LLM Cascade**: Synthesizes 5 company-specific coding & system design practice questions powered by `geminiClient.js` multi-model cascade (`@google/generative-ai`) with deterministic offline fallback when external API quotas are exhausted, saving history to `CopilotAnalysis`.

---

### 4. Real-Time WebSocket Event Stream (Socket.IO)
* **Live Drive Ticker (`drive:ticker_update`)**: Broadcasts live applicant counts, remaining slot counts, and activity pulses (e.g., `"42 students applied just now"`) directly onto Campus Drive cards without page polling.
* **Instant Round Shortlist Push (`drive:shortlist_push`)**: When admins advance or shortlist candidates (`POST /api/applications/shortlist-round` / round updates), eligible students in user-scoped Socket.IO rooms receive instant non-blocking toast alerts, Web Audio chimes (`liveAlertEngine.js`), optional browser Push Notifications, and persistent Notification Bell history (`Notification` model).

---

### 5. High-Concurrency "Flash Drive" Registration Engine
* **Atomic Conditional Slot Reservation**: Eliminates TOCTOU race conditions during capped campus drives using MongoDB atomic conditional updates (`{ registeredCount: { $lt: maxSlots } }, { $inc: { registeredCount: 1 } }`) guaranteeing **zero oversubscription**.
* **Token Bucket Rate Limiter & Idempotency Manager**: Throttles rapid-fire requests per student and caches `X-Idempotency-Key` responses to absorb duplicate clicks or network retries safely.
* **Atomic Slot Rollback**: Withdrawals or duplicate-constraint failures atomically refund the slot (`{ $inc: { registeredCount: -1 } }`).

---

### 6. Campus Recruitment Drives, Eligibility & 1-Click Apply
* **Real-Time 4-Point Eligibility Matrix**: Evaluates `minCGPA`, `maxBacklogs`, `eligibleBranches`, and unplaced status server-side and client-side (`eligibilityHelper.js`).
* **Compound Unique Indexing**: Enforces `{ company: 1, student: 1 }` on `DriveApplication` with point-in-time credential snapshots, withdrawal lifecycle support, and 1-click HR Excel applicant roster exports.

---

### 7. Company Prep Hub, ATS Scorer, AI Mock Interview & Analytics
* **Company Prep Hub**: Round-by-round hiring guides and topic-categorized question bank (DSA, SQL, Core CS, Web Dev, Aptitude, HR) with copyable code snippets, readiness tracking, upvotes, and peer question contributions.
* **AI Resume ATS Scorer & Mock Interview (`ats.js`, `mockInterview.js`)**: Multi-round mock interviews and PDF resume scoring with resilient Gemini model fallback.
* **Placement Analytics Dashboard**: Interactive `Chart.js` visualizations across branch comparisons, salary tiers, monthly hiring trends, and top recruiters with batch filters.
* **Persistent Profile & Avatar Storage (`profile.js`)**: MongoDB-backed user profile avatars (Base64/image persistence across restarts) and password management.

---

## Role-Based Access Control (RBAC) & Security Hardening

| Feature / Action | Training & Placement Officer (Admin) | Student | Viewer / Public |
| :--- | :---: | :---: | :---: |
| **Executive Dashboard & Analytics** | Yes | Yes | Viewer |
| **Campus Drives (View & Eligibility Check)** | Yes | Yes | Viewer |
| **Flash Drive 1-Click Apply & Rollback** | No | Yes | No |
| **Shortlist Push & Applicant Roster Export** | Yes | No | No |
| **AI Placement Copilot, ATS & Mock Interview** | Yes | Yes | No |
| **NAAC/NIRF Checksum Audit & PDF/Excel Export** | Yes | Yes | No |
| **Offer Certificate Issuance & Revocation** | Yes | View Own | Public Verify Only |
| **Public QR / Audit ID Verification (`/verify`)** | Yes | Yes | Yes (No Login) |
| **Manage Students, Companies & Placements** | Yes | Self Profile | No |

* **Cryptographic & Input Hardening**: Enforces JWT verification with strict rejection of `none`-algorithm or tampered tokens, `timingSafeEqual` digest comparisons, NoSQL query injection defenses, and non-blocking `react-toastify` notifications.

---

## Automated Testing & Quality Assurance

Verified across unit, integration, security penetration, high-load performance, and React component suites (**122 total automated checks**):

```
Backend Unit Tests:         77 tests across 12 files (27 suites)
Code Coverage:              82.44% overall lines (100% on auth, eligibility, socket & core models; 93.86% on accreditationAudit)
Backend Security Pen Tests: 8 OWASP tests across 5 suites
Backend Perf Benchmarks:    3 high-load benchmarks (5,000 students, concurrent apply burst, 10,000 NAAC records)
End-to-End Integration:     11 multi-stage workflows on in-memory MongoDB
Frontend Unit Tests:        23 tests across 2 suites + Production CRA build check
```

| Test Category | Command (from `placement-tracker/`) | Scope Covered |
| :--- | :--- | :--- |
| **Backend Unit Tests** | `npm --prefix server run test:unit` | NAAC/NIRF median & checksums, Offer SHA-256/HMAC crypto, RAG vector cosine/chunking/gap detection, Socket.IO ticker & shortlist push, Flash Drive concurrency, Eligibility, Auth middleware, USN parser, Prep hub, Gemini fallback, Inquiries |
| **Code Coverage** | `npm run test:coverage` | V8 coverage report across server utilities, models, middleware, and socket handlers |
| **High-Load Benchmarks** | `npm run test:perf` | Evaluates 5,000 eligibility records, concurrent 1-click apply bursts, and 10,000 placement NAAC aggregations |
| **Security & Pen Tests** | `npm run test:security` | OWASP A01/A02/A03/A05 verification (BOLA/IDOR, JWT tampering, `none` algorithm rejection, expired tokens, NoSQL injection, `.env` hygiene) |
| **Full Flow Integration** | `npm --prefix server run test:integration` | 11-step in-memory MongoDB verification covering Auth, RBAC, Drives, Concurrency, Prep Hub, NAAC, Security, RAG Copilot, Offer Crypto, Socket.IO, and Checksum Audits |
| **Frontend Unit Tests** | `npm run test:client` | Formatters, theme helpers, `<StatCard />`, and `<EmptyState />` via React Testing Library |
| **Client Build Check** | `npm run build` | Verifies optimized Webpack production bundle compiles cleanly |

---

## CI/CD Pipeline (GitHub Actions)

Automated CI in [`.github/workflows/ci.yml`](.github/workflows/ci.yml) runs on every `push` and `pull_request` to `main` / `master`:

* **Backend Matrix**: Node.js `18.x` and `20.x` running `test:unit`, `test:coverage`, `test:perf`, `test:security`, and `test:integration`.
* **Frontend Gate**: Node.js `20.x` running `CI=true npm test` and `npm run build`.

---

## Docker & Cloud Deployment

### 1. Docker Compose
```bash
docker-compose up --build
```
* **Frontend + API**: `http://localhost:5000`
* **MongoDB 6.0**: `localhost:27017` with persistent volume & `/api/health` probe.

### 2. Multi-Stage Production Dockerfile
```bash
docker build -t placetrack:latest .
docker run -p 5000:5000 \
  -e MONGO_URI="mongodb://your-mongo-host:27017/placetrack" \
  -e JWT_SECRET="your_production_secret" \
  placetrack:latest
```

---

## Project Structure

```
placement-tracker-final/
├── .github/workflows/ci.yml              # GitHub Actions CI/CD (Node 18/20 backend + Node 20 frontend)
├── Dockerfile                            # Multi-stage Alpine production image
├── docker-compose.yml                    # App + MongoDB 6.0 orchestration
├── render.yaml                           # Render PaaS Blueprint
├── package.json                          # Workspace test orchestrator
│
└── placement-tracker/
    ├── server/
    │   ├── models/
    │   │   ├── AuditSnapshot.js          # Signed NAAC/NIRF audit snapshots & SHA-256 checksums
    │   │   ├── Company.js                # Recruiting drives, flash caps & eligibility criteria
    │   │   ├── CopilotAnalysis.js        # Saved RAG JD gap analyses & action plans
    │   │   ├── DriveApplication.js       # Compound unique index { company, student } applications
    │   │   ├── Inquiry.js                # Contact & support inquiry records
    │   │   ├── Interview.js              # Student-shared interview experience posts
    │   │   ├── Notification.js           # Persistent push/shortlist notification alerts
    │   │   ├── Placement.js              # Confirmed offers + SHA-256 / HMAC verification metadata
    │   │   ├── PrepQuestion.js           # Curated coding, SQL, core CS & HR question bank
    │   │   ├── Student.js                # Academic profile, resume text/PDF, USN & placement state
    │   │   ├── User.js                   # Auth accounts, RBAC roles & persisted avatars
    │   │   └── VectorKnowledge.js        # Dense 128d semantic vectors for RAG retrieval
    │   ├── routes/                       # auth, applications, ats, calendar, companies, contact,
    │   │                                 # copilot, drives, eligibility, interviews, mockInterview,
    │   │                                 # notifications, placements, prep, profile, stats, students, verify
    │   ├── socket/
    │   │   └── socketHandler.js          # Live drive ticker & room-targeted shortlist push events
    │   ├── utils/                        # accreditationAudit, eligibilityHelper, emailService,
    │   │                                 # flashDriveEngine, geminiClient, offerCrypto, pdfExtractor,
    │   │                                 # ragEngine, studentHelper
    │   ├── middleware/auth.js            # JWT protect & adminOnly guards
    │   └── tests/
    │       ├── unit/                     # 12 unit test files (77 tests)
    │       ├── performance/              # loadBenchmark.test.js (3 benchmarks)
    │       ├── security/                 # securityPenTest.test.js (8 OWASP tests)
    │       ├── fullFlowTest.js           # 11-step enterprise integration suite
    │       ├── unitRunner.js             # Node native test runner
    │       └── unitCoverage.js           # V8 line/branch/function coverage runner
    │
    └── client/
        └── src/
            ├── __tests__/                # helpers.test.js & components.test.js (23 tests)
            ├── components/               # ATSScorer, ConfirmModal, DriveApplicantsModal,
            │                             # EligibilityChecker, Layout, MockInterview, NAACReportModal,
            │                             # NotificationBell, OfferCertificateModal, StatCard, etc.
            ├── pages/                    # Analytics, CalendarPage, CampusDrives, Companies,
            │                             # CompanyPrepHub, Dashboard, Interviews, LandingPage,
            │                             # Notifications, PlacementCopilot, Placements, Profile,
            │                             # Students, VerifyOffer, etc.
            └── utils/                    # api, exportUtils, helpers, liveAlertEngine,
                                          # naacReportGenerator, offerCertificateGenerator, runtimeConfig
```

---

## Local Development & Setup

### Prerequisites
* **Node.js**: v18.0.0 or higher (CI verifies on 18.x & 20.x)
* **MongoDB**: Local MongoDB instance or MongoDB Atlas cluster

### 1. Backend Setup
```bash
cd placement-tracker/server
npm install
```

Create `placement-tracker/server/.env`:
```env
PORT=5000
MONGO_URI=your_mongodb_connection_string
JWT_SECRET=your_secure_jwt_secret_key
CLIENT_URL=http://localhost:3000
GEMINI_API_KEY=optional_google_gemini_api_key
NODE_ENV=development
```

```bash
npm run dev
```

### 2. Frontend Setup
```bash
cd placement-tracker/client
npm install
npm start
```

---

## Institutional Context & Attribution

Developed for **Sahyadri College of Engineering & Management, Mangaluru** to support the Training & Placement Department, elevate interview readiness, ensure offer letter integrity, and streamline **NAAC (Criterion 5.2.1)** and **NIRF** audits.

> **Note on Sample Data**: All student names, USNs, CTC packages, placement records, phone numbers, and email addresses in seeded/demo datasets are strictly **synthetic sample data** for demonstration and automated testing purposes.

**Lead Developer & Maintainer:**
* **Anoop A** — Full Stack Developer
* GitHub: [@anoopcodehack](https://github.com/anoopcodehack)
* LinkedIn: [Anoop A](https://www.linkedin.com/in/anoop-a-95b7b3331/)

## License
Licensed under the **MIT License**.
