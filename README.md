# PayGuard AI 💳

**AI-powered payment failure analysis and recovery management system.**

PayGuard AI is a full-stack project designed to help analyse payment failures, understand transaction patterns, and recommend appropriate recovery actions.

## 🚀 Overview

Payment failures can occur due to bank declines, authentication problems, network issues, and other transaction-related reasons.

PayGuard AI aims to simplify payment failure management through a centralised dashboard, flexible CSV imports, and AI-assisted diagnosis.

The current version is a local prototype using CSV-based transaction data.

## ✨ Features

### 1. Payment Dashboard
- View imported transactions.
- Examine payment outcomes.
- Review transaction information.

### 2. Flexible CSV Import
- Upload CSV transaction datasets.
- Preview data before importing.
- Automatically suggest column mappings.
- Support different dataset column names.

### 3. AI-Assisted Diagnosis
- Planned Gemini integration.
- Explain possible payment failure causes.
- Recommend recovery actions.
- Provide confidence estimates.

**Note:** Live Gemini API integration is not enabled in the current version.

### 4. Recovery Management
- Review recommended actions.
- Support controlled recovery workflows.
- Keep payment-related actions under human review.

Live payment processing and payment-link creation are disabled.

## 🛠️ Technology Stack

- Node.js
- Express.js
- HTML
- CSS
- JavaScript
- CSV data processing
- Google Gemini API (planned integration)

## 📁 Project Structure

```text
PayGuard-AI/
├── public/
│   ├── index.html
│   ├── app.js
│   ├── style.css
│   └── pay.html
├── server/
│   ├── index.js
│   ├── import.js
│   ├── store.js
│   ├── agent.js
│   ├── gemini.js
│   └── razorpay.js
├── .gitignore
├── package.json
├── package-lock.json
└── README.md
```

## ⚙️ Getting Started

### Prerequisites
- Node.js
- npm
- Git

### Installation

Clone the repository:

```bash
git clone https://github.com/SamikshaMandal29/PayGuard-AI.git
```

Navigate into the project:

```bash
cd PayGuard-AI
```

Install dependencies:

```bash
npm install
```

Start the application:

```bash
npm start
```

Open your browser:

```text
http://localhost:3000
```

## 📊 Dataset

PayGuard AI supports CSV-based transaction imports.

The current prototype is intended for research and demonstration datasets, not live payment-provider transactions.

A properly licensed sample dataset will be added for testing.

## 🔒 Security

- Environment variables and API keys must not be committed.
- Local transaction storage is excluded from version control.
- Live payment processing is disabled.
- AI diagnosis requires an authorised AI service connection.

## 🗺️ Future Scope

- Advanced payment analytics.
- Bank-wise and payment-method-wise analysis.
- Failure trend visualisation.
- Gemini-powered failure diagnosis.
- Transaction pattern detection.
- Explainable recovery recommendations.
- Recovery tracking and reporting.

## 📌 Project Status

**Under Development**

PayGuard AI is an evolving project focused on making payment failure analysis more understandable and actionable.

## 📄 License

License to be decided.