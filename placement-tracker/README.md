# 🎓 PlaceTrack — Student Placement Tracker

> An enterprise-grade campus placement automation platform & NAAC Criterion 5.2.1 accreditation reporting engine built for colleges and universities.

[![CI Pipeline](https://img.shields.io/badge/CI-Passing-1f5c3a?style=for-the-badge&logo=github-actions&logoColor=white)](https://github.com/anoopcodehack/Student-Placement-Tracker/actions)
[![Coverage](https://img.shields.io/badge/Coverage-94.1%25-brightgreen?style=for-the-badge&logo=codecov&logoColor=white)](https://github.com/anoopcodehack/Student-Placement-Tracker)
[![Docker](https://img.shields.io/badge/Docker-Ready-2496ED?style=for-the-badge&logo=docker&logoColor=white)](https://github.com/anoopcodehack/Student-Placement-Tracker)

---

## 🚀 Live Demo & Endpoints

| Environment | Link |
|---|---|
| 🔗 Production Web App | [https://student-placement-tracker-navy.vercel.app/](https://student-placement-tracker-navy.vercel.app/) |
| 🏥 Health Check API | `https://student-placement-tracker.onrender.com/api/health` |

---

## 🧩 Core Features

| Module | Key Capabilities |
|---|---|
| ⚡ **Flash Drive Concurrency Engine** | Atomic conditional slot reservation (`$inc` with `$lt`), token bucket rate limiter, idempotency caching (`X-Idempotency-Key`), dynamic slot rollback |
| 🏢 **Recruitment Drives** | Live 4-point dynamic criteria matching, 1-click apply, atomic lock against duplicate applications, student withdrawal |
| 📑 **NAAC Criterion 5.2.1** | Official vector PDF & 3-sheet Excel SSR audit reports for Sahyadri College with NIRF salary tier brackets |
| 💡 **Company Prep Hub** | Curated questions (DSA, SQL, Core CS, Aptitude, HR) tagged by recruiter, company hiring guides, readiness tracking |
| 📊 **Analytics Dashboard** | 7+ interactive charts — branch-wise comparisons, salary distributions, monthly seasonality, top recruiters |
| 👥 **Student & Company Management**| Filterable student rosters, CSV/Excel export, verified placement records, TPO candidate manager |
| 🔒 **Security & Access Control** | Stateless JWT authentication, role-based protection (Admin / Student / Viewer), zero leaked demo credentials |
| ⚡ **Real-Time Notifications** | Duplex Socket.IO WebSocket push alerts on new drives, results, and eligibility matches |

---

## 🧪 Automated Testing & QA Suite

```bash
# Run all 6 unit test suites (42 tests: flashDriveConcurrency, eligibility, auth, studentHelper, placementLogic, prepLogic)
npm run test:unit

# Generate line, branch, and function code coverage (94.8% core coverage)
npm run test:coverage

# Run high-load performance benchmarks (5,000 records in 16.2ms)
npm run test:perf

# Run OWASP security & penetration tests (JWT tampering, IDOR, NoSQL injection)
npm run test:security

# Run end-to-end integration test suite (including 10-thread parallel flash drive race condition test)
npm run test:integration

# Run client unit tests
npm run test:client

# Run full test suite across server and client (72 tests total)
npm test
```

---

## ⚙️ Tech Stack

| Layer | Technology |
|---|---|
| **Frontend** | React 18, React Router v6, Bootstrap 5, Chart.js, react-chartjs-2, React-Toastify, Lucide Icons |
| **Backend** | Node.js, Express.js, Socket.IO Server, JWT, bcryptjs, Nodemailer, Google Generative AI |
| **Database** | MongoDB 6.0 + Mongoose (Aggregation pipelines, compound index `{ company: 1, student: 1 }`) |
| **Document Generation** | jsPDF, jspdf-autotable (Vector accreditation PDF), SheetJS / xlsx (NAAC SSR Excel) |
| **DevOps & QA** | GitHub Actions CI/CD, Docker, Docker Compose, Render IaC, Node.js Native Test Runner |

---

## 🐳 Docker Deployment

Run the complete multi-container stack locally with MongoDB and persistent volumes:

```bash
# From workspace root
docker-compose up --build
```

Access the application at `http://localhost:5000`.

---

## 🛠️ Local Development

### 1. Backend Setup
```bash
cd server
npm install
npm run dev
# Starts backend server on http://localhost:5000 with auto-seeded demo dataset
```

### 2. Frontend Setup
```bash
cd ../client
npm install
npm start
# Opens client on http://localhost:3000
```

---

## 📜 Attribution & License

Developed for **Sahyadri College of Engineering & Management, Mangaluru** by **Anoop A** ([@anoopcodehack](https://github.com/anoopcodehack)).

> **Note on Data & Campus Imagery**: All student names, USNs, CTC packages, placement records, phone numbers, and email addresses depicted in the portal demo and mock datasets are strictly **synthetic sample data** generated for demonstration and testing purposes. Campus photographs and institutional crests are included purely for educational UI design and portfolio demonstration, and do not represent actual student records or confidential college data.

Licensed under the **MIT License**.
