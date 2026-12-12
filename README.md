<div align="center">

# 🚀 ResumeIQ – AI Resume Analyzer & Career Assistant

[![TypeScript](https://img.shields.io/badge/TypeScript-007ACC?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)](https://react.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-38Bdf8?style=for-the-badge&logo=tailwind-css&logoColor=white)](https://tailwindcss.com/)
[![Node.js](https://img.shields.io/badge/Node.js-43853D?style=for-the-badge&logo=node.js&logoColor=white)](https://nodejs.org/)
[![Firebase](https://img.shields.io/badge/Firebase-039BE5?style=for-the-badge&logo=Firebase&logoColor=white)](https://firebase.google.com/)
[![Gemini API](https://img.shields.io/badge/Google_Gemini-8E75B2?style=for-the-badge&logo=google&logoColor=white)](https://ai.google.dev/)
[![License: Apache-2.0](https://img.shields.io/badge/License-Apache_2.0-yellow.svg?style=for-the-badge)](https://opensource.org/licenses/Apache-2.0)

**ResumeIQ** is a production-grade, full-stack AI career platform built with React, TypeScript, Tailwind CSS, Node.js, Express, Firebase (Auth, Firestore, Storage), and the Google Gemini API. It empowers job seekers with deep ATS resume analysis, job description matching, skill gap discovery, interactive career roadmaps, and fact-preserving AI resume optimization with instant PDF export and secure SMTP email delivery.

[Explore Features](#-core-features) • [Architecture](#-system-architecture) • [Quick Start](#-quick-start) • [Environment Variables](#-environment-variables)

---

</div>

## 🌟 Core Features

### 1. 🤖 Advanced AI Resume Analysis
- Powered by official Google Gemini models (`@google/genai`).
- Evaluates overall resume quality, technical depth, soft skills, education structure, work experience impact, project relevance, and certifications.
- Distinguishes explicitly verified skills from AI-inferred competencies with verifiable evidence quotes.

### 2. 🛡️ Fact-Preserving AI Resume Optimizer
- Refines phrasing, action verbs, summary clarity, and ATS formatting while **strictly locking 100% of real factual details** (name, email, phone, employers, roles, dates, degrees, GPAs, project technologies, and certifications).
- Generates a detailed section-by-section **Before/After Change Breakdown** so candidates can inspect every edit.
- Produces an executive, print-ready, ATS-clean standalone **Resume PDF**.

### 3. 🎯 Job Description Compatibility Matching
- Paste any job description to compute a precise compatibility score.
- Identifies matching skills, missing skills, partial skill overlaps, relevant experience, missing qualifications, recommended projects, and targeted learning recommendations.

### 4. 🧭 Skill Gap Analysis & Career Roadmaps
- Aggregates skill gaps across multiple job targets to build prioritized skill development items.
- Generates structured, phase-by-phase career progression roadmaps with actionable milestones, recommended certificates, and interview preparation topics.

### 5. 📄 Executive PDF Reports & SMTP Email Delivery
- Generates comprehensive multi-page executive PDF reports and standalone polished resume PDFs using `PDFKit`.
- Integrates secure `Nodemailer` SMTP delivery to email reports and polished resume PDFs directly to verified user inboxes.

---

## 🏗️ System Architecture

```
ResumeIQ/
├── server.ts               # Express backend entry point with API rate limiters & keepalives
├── server/
│   ├── config.ts           # Environment & SMTP robust auto-normalization
│   ├── db.ts               # Firebase Admin & Firestore integration
│   ├── emailService.ts     # Nodemailer SMTP transporter & HTML email builders
│   ├── geminiService.ts    # Google Gemini AI analysis & fact-preserving optimizer
│   └── pdfReportService.ts # Professional A4 PDF report & resume generators
├── src/
│   ├── App.tsx             # Root router & workspace state coordinator
│   ├── components/         # Modular UI shell, toast container, & auth gates
│   ├── context/            # React AppContext for user, workspace, and config state
│   ├── lib/                # Client API client, Firebase SDK, & Firestore services
│   └── pages/              # Dedicated studio pages (Dashboard, Upload, Analysis, Improve, Job Match, Roadmap, Reports, Settings)
└── package.json            # Full dependencies (Express, PDFKit, Nodemailer, GenAI SDK, Vite, Tailwind v4)
```

---

## 🛠️ Technology Stack

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Lucide Icons, Motion.
- **Backend**: Node.js, Express.js, REST API, `tsx`.
- **AI**: Google Gemini API (`@google/genai`) with structured JSON schemas and robust retry logic.
- **Database & Storage**: Firebase Authentication (Email/Password & Google Sign-In), Cloud Firestore, Firebase Storage (with private access rules and fallback persistence).
- **Document & Email Processing**: `unpdf` / `mammoth` for resume text extraction, `PDFKit` for PDF generation, `Nodemailer` for SMTP email delivery.

---

## 🚀 Quick Start

### Prerequisites
- Node.js (v18+)
- npm or pnpm
- Firebase Project & Google Gemini API Key

### Installation

1. **Clone the repository**:
   ```bash
   git clone https://github.com/your-username/resume-iq.git
   cd resume-iq
   ```

2. **Install dependencies**:
   ```bash
   npm install
   ```

3. **Configure environment variables**:
   Create a `.env` file in the root directory based on `.env.example`:
   ```env
   GEMINI_API_KEY="your-gemini-api-key"
   SMTP_HOST="smtp.gmail.com"
   SMTP_PORT="587"
   SMTP_SECURE="false"
   SMTP_USER="your-email@gmail.com"
   SMTP_PASSWORD="your-gmail-app-password"
   SMTP_FROM_EMAIL="ResumeIQ <your-email@gmail.com>"
   ```

4. **Run development server**:
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## 📦 Environment Variables Reference

| Variable | Description | Required |
| :--- | :--- | :--- |
| `GEMINI_API_KEY` | Google Gemini API key for AI analysis and optimization. | **Yes** |
| `SMTP_HOST` | SMTP server host (e.g. `smtp.gmail.com`). | Yes (for email) |
| `SMTP_PORT` | SMTP port (`587` for STARTTLS or `465` for SSL/TLS). | Yes (for email) |
| `SMTP_SECURE` | Set to `true` for port 465, `false` for port 587. | Yes (for email) |
| `SMTP_USER` | SMTP authentication username (email address). | Yes (for email) |
| `SMTP_PASSWORD` | SMTP authentication password (e.g. Gmail 16-char App Password). | Yes (for email) |
| `SMTP_FROM_EMAIL` | Sender address (e.g. `ResumeIQ <noreply@domain.com>`). | Yes (for email) |

---

## 🤝 Contributing

Contributions, issues, and feature requests are welcome! Feel free to check the [issues page](https://github.com/your-username/resume-iq/issues).

---

## 📄 License

Distributed under the **Apache-2.0 License**. See `LICENSE` for more information.
