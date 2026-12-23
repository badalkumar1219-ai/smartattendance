# Smart AI-Based Attendance System

Full-stack AI attendance management platform built with **React + Vite + Tailwind CSS** and **Node.js + Express**, integrated with **Amazon S3**, **Amazon Rekognition**, and **Amazon DynamoDB** for secure biometric face registration, live webcam face matching, and automated attendance tracking.

---

## Features

- **Role-Based Portals & Authentication**: Dedicated dashboards and RBAC for **Students**, **Teachers**, and **Admins** secured with JWT (`jsonwebtoken`) and `bcryptjs`.
- **Live Camera Face Recognition**:
  - Real-time webcam scanning with client/server image quality checks (brightness, sharpness, resolution, format, and size).
  - Face matching powered by AWS Rekognition `SearchFacesByImage` with bounding-box overlay displaying matched student name and USN.
  - Per-session duplicate attendance prevention and rejection of unknown/unregistered faces.
- **Secure AWS Cloud Biometrics**:
  - **Amazon S3**: Private storage (`AES256` server-side encryption) for validated student registration photos (`smart-attendance-students` in `ap-south-1`).
  - **Amazon Rekognition**: `IndexFaces` and `SearchFacesByImage` against collection `smart-attendance-students` with duplicate face prevention.
  - **Amazon DynamoDB**: Student persistence in the `students` table keyed by `USN` (storing profile details, `s3PhotoKey`, and `rekognitionFaceId`).
  - **IAM Role Support**: Uses the AWS SDK v3 default credential provider chain (configured for EC2 IAM role `SmartAttendanceEC2role` in production) with zero hardcoded credentials.
- **Demo Mode vs. Live Mode Isolation**:
  - Clean separation between **Demo Mode** (presentation records and 10-day sample attendance history) and **Live Mode** (real AWS & persisted attendance data).
  - Admin password-verified runtime mode switching (`/api/admin/mode`).
- **Analytics, Exports & Assistant**:
  - Subject-wise breakdowns, weekly and monthly attendance charts (`Recharts`), threshold alerts, audit logs, CSV exports, and a role-aware AI Attendance Chatbot widget.

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | React 18, Vite 5, React Router v6, Tailwind CSS, Recharts, Lucide React |
| **Backend** | Node.js (`>=20`, ESM), Express 4, Helmet, CORS, Morgan, JWT, bcryptjs |
| **AWS Services** | `@aws-sdk/client-s3`, `@aws-sdk/client-rekognition`, `@aws-sdk/client-dynamodb`, `@aws-sdk/lib-dynamodb` |

---

## Project Structure

```text
.
├── frontend/                  # React + Vite SPA
│   ├── src/
│   ├── .env.example
│   ├── vercel.json            # Vercel SPA rewrite configuration
│   └── vite.config.js
├── backend/                   # Node.js + Express REST API
│   ├── src/
│   │   ├── config/            # env, AWS SDK v3 clients, DynamoDB client
│   │   ├── controllers/
│   │   ├── middleware/
│   │   ├── models/
│   │   ├── routes/
│   │   ├── services/          # AWS S3, Rekognition, DynamoDB, attendance & auth logic
│   │   ├── utils/
│   │   └── validators/
│   ├── tests/                 # Node native test runner suite
│   ├── deploy/
│   ├── ecosystem.config.cjs   # PM2 config for EC2 deployment
│   └── .env.example
├── amplify.yml                # AWS Amplify build configuration
├── render.yaml                # Render backend web service configuration
└── package.json               # Root npm workspaces config
```

---

## Getting Started Locally

### Prerequisites

- **Node.js** `>= 20.0.0` and **npm**
- AWS account with:
  - Private S3 bucket (`smart-attendance-students` in `ap-south-1`)
  - Rekognition collection (`smart-attendance-students` in `ap-south-1`)
  - DynamoDB table (`students` with partition key `USN`, type `S`)

### 1. Install Dependencies

```bash
npm run install:all
```

### 2. Configure Environment Variables

Create `backend/.env` based on `backend/.env.example` (never commit `.env` files or AWS credentials):

```bash
cp backend/.env.example backend/.env
```

Optional frontend override (`frontend/.env` from `frontend/.env.example`):

```bash
cp frontend/.env.example frontend/.env
```

### 3. Run Development Servers

Start both frontend (`http://localhost:5173`) and backend (`http://localhost:5000`) concurrently:

```bash
npm run dev
```

Or run them in separate terminals:

```bash
npm run dev:backend
npm run dev:frontend
```

---

## Environment Variables

### Backend (`backend/.env`)

- **Server & Mode**: `NODE_ENV`, `PORT`, `CORS_ORIGIN`, `APP_MODE` (`live` | `demo`), `ALLOW_MODE_SWITCH`
- **Auth & Rules**: `JWT_SECRET`, `JWT_EXPIRES_IN`, `BCRYPT_SALT_ROUNDS`, `MIN_ATTENDANCE_THRESHOLD`, `LATE_GRACE_MINUTES`
- **AWS**: `USE_AWS`, `AWS_REGION`, `AWS_S3_BUCKET`, `AWS_REKOGNITION_COLLECTION_ID`, `AWS_REKOGNITION_CONFIDENCE_THRESHOLD`, `AWS_DYNAMODB_TABLE_PREFIX`, `AWS_DYNAMODB_STUDENTS_TABLE`, `AWS_SNS_TOPIC_ARN`
- **AI Chatbot (optional)**: `AI_PROVIDER`, `AI_API_KEY`, `AI_MODEL`, `AI_API_BASE_URL`, `AI_TIMEOUT_MS`

### Frontend (`frontend/.env`)

- `VITE_API_BASE_URL` — API base path (`/api` for Vite dev proxy, or full backend `/api` URL in production)
- `VITE_API_PROXY_TARGET` — Optional Vite dev proxy target (defaults to `http://localhost:5000`)

---

## Demo Accounts

For testing or Demo Mode presentations (default password: `demo123`):

| Role | Email |
| --- | --- |
| **Student** | `student@demo.com` |
| **Teacher** | `teacher@demo.com` |
| **Admin** | `admin@demo.com` |

---

## API Endpoints Summary

- **Health & Mode**: `GET /api/health`, `GET /api/config/mode`
- **Auth**: `POST /api/auth/login`, `POST /api/auth/register`, `POST /api/auth/logout`, `GET /api/auth/me`, `PATCH /api/auth/change-password`
- **Students & Face Registration**: `/api/students`, `/api/students/me/dashboard`, `/api/students/me/face-status`, `/api/students/me/face-register`, `/api/students/:id/face-register`, `/api/students/:usn`
- **Teachers & Classes**: `/api/teachers/*`
- **Admin**: `/api/admin/dashboard`, `/api/admin/departments`, `/api/admin/reports`, `/api/admin/alerts`, `/api/admin/settings`, `/api/admin/audit-logs`, `/api/admin/mode`
- **Attendance**: `/api/attendance`, `/api/attendance/today`, `/api/attendance/face-mark`, `/api/attendance/bulk`, `/api/attendance/export`
- **AI Assistant**: `/api/chat/*`

---

## Testing & Build Verification

Run the backend test suite:

```bash
npm test --workspace=backend
```

Build the frontend for production:

```bash
npm run build --workspace=frontend
```

---

## Deployment

- **Backend on Render**: Configured via `render.yaml` (`npm ci --workspace=backend`, `npm start --workspace=backend`). Set secret environment variables (`JWT_SECRET`, `CORS_ORIGIN`, AWS credentials) in the Render dashboard.
- **Frontend on Vercel**: Root directory `frontend/` with `frontend/vercel.json` and `VITE_API_BASE_URL` pointing to your deployed backend `/api` URL.
- **AWS EC2 + Amplify**: Supported via `backend/ecosystem.config.cjs` (with IAM role `SmartAttendanceEC2role`) and `amplify.yml`.
