# NeuroVision AI — Complete Local Setup Guide

## Overview

**NeuroVision AI** is a clinical decision-support tool that uses a Tri-Planar ResNet50 deep-learning model to analyze fMRI brain scans and predict Autism Spectrum Disorder (ASD) probability. It is built for neurologists and clinical researchers.

**Stack:** FastAPI + MongoDB + TensorFlow (backend) · React + Vite + Tailwind CSS (frontend)

---

## Prerequisites

| Requirement | Minimum | Download |
|-------------|---------|----------|
| Python | 3.10+ | https://python.org |
| Node.js | 18+ | https://nodejs.org |
| MongoDB Community | 6.0+ | https://www.mongodb.com/try/download/community |

MongoDB must be running locally before starting the backend.
On Windows: start it via **Services** (`mongod`) or run `mongod --dbpath C:\data\db` in a terminal.

---

## 1. Quick Start (Recommended)

Double-click **`start_app.bat`** in the project root (one level above this folder). It will:
1. Check Python and Node are installed
2. Create the Python virtual environment (first run only)
3. Install backend and frontend dependencies (first run only)
4. Launch the backend and frontend in separate terminal windows

Then open **http://localhost:5173** in your browser.

---

## 2. Manual Setup

### 2.1 Configure the Backend

```powershell
cd neuro\backend
copy .env.example .env
```

Edit `.env` with your values:

```env
# Required
MONGO_URI=mongodb://localhost:27017
DB_NAME=neurovision

SECRET_KEY=your-32-char-secret-key-here
ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=60
REFRESH_TOKEN_EXPIRE_DAYS=7

# Admin bootstrap (used for first-run admin creation)
ADMIN_BOOTSTRAP_SECRET=your-admin-bootstrap-secret

# Optional SMTP (OTP emails - leave blank to skip)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your@email.com
SMTP_PASSWORD=your-app-password
SMTP_FROM=your@email.com
```

Generate a secure SECRET_KEY with:
```
python -c "import secrets; print(secrets.token_hex(32))"
```

### 2.2 Install Backend Dependencies

```powershell
cd neuro\backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
```

### 2.3 Configure the Frontend

```powershell
cd neuro\frontend
copy .env.example .env
```

The default `.env` is:
```
VITE_API_BASE_URL=http://localhost:8000
VITE_MAX_UPLOAD_MB=1024
```

### 2.4 Install Frontend Dependencies

```powershell
cd neuro\frontend
npm install --legacy-peer-deps
```

---

## 3. Start the Application

**Backend** (in one terminal):
```powershell
cd neuro\backend
.venv\Scripts\activate
python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

**Frontend** (in another terminal):
```powershell
cd neuro\frontend
npm run dev
```

| Service | URL |
|---------|-----|
| Frontend | http://localhost:5173 |
| Backend API | http://localhost:8000 |
| API Docs (Swagger) | http://localhost:8000/docs |
| API Docs (ReDoc) | http://localhost:8000/redoc |

---

## 4. Create the First Admin Account

This must be done after MongoDB is running and the backend has started at least once.

**Option A - Interactive CLI script (recommended):**

```powershell
cd neuro\backend
.venv\Scripts\activate
python scripts/create_admin.py
```

Follow the prompts to enter name, email, and password.

**Option B - API endpoint (bootstrap secret required):**

Ensure `ADMIN_BOOTSTRAP_SECRET` is set in `.env`, then:

```bash
curl -X POST "http://localhost:8000/auth/admin/bootstrap" \
  -H "Content-Type: application/json" \
  -d "{\"bootstrap_secret\": \"your-secret\", \"full_name\": \"Admin\", \"email\": \"admin@example.com\", \"password\": \"StrongPassword123!\"}"
```

---

## 5. Roles and Access

### Doctor
- Registers publicly at `/register`
- Status is **Pending** after registration
- Must be **approved** by an Admin before uploading scans
- Can: upload scans, view predictions, download PDF reports, manage own account

### Admin
- Created via CLI or bootstrap endpoint only (NOT via public registration)
- Has a dedicated dashboard at `/admin`
- Can: view all doctors, approve/reject registrations, activate/deactivate accounts, view analytics

---

## 6. Application URLs

| Page | URL | Access |
|------|-----|--------|
| Login | /login | Public |
| Register | /register | Public |
| Forgot Password | /forgot-password | Public |
| Doctor Dashboard | /dashboard | Doctor |
| Upload Scan | /upload | Verified Doctor |
| Prediction History | /history | Doctor |
| Reports | /reports | Doctor |
| Settings | /settings | Doctor / Admin |
| Admin Dashboard | /admin | Admin only |

---

## 7. Troubleshooting

### Backend fails to start
- Check MongoDB is running: `mongod --version` / check Windows Services
- Check `.env` has valid `MONGO_URI` and `SECRET_KEY`
- Check all deps: `pip install -r requirements.txt`

### Frontend build errors
- Delete `node_modules` and reinstall: `npm install --legacy-peer-deps`
- Check Node version: must be 18+

### "Account pending verification"
- A doctor account requires Admin approval before uploading scans
- Log in as Admin, open Admin Dashboard, approve the doctor

### Email/OTP not working
- OTP is optional. Registration works without SMTP configured.
- To enable: set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD in `.env`

### CORS errors in browser
- Ensure `VITE_API_BASE_URL=http://localhost:8000` in `frontend/.env`
- Ensure backend is running on port 8000

---

## 8. Data Storage

| Data | Location |
|------|----------|
| Uploaded scans | `backend/storage/uploads/` |
| Grad-CAM images | `backend/storage/images/` |
| PDF reports | `backend/storage/reports/` |
| MongoDB | `mongodb://localhost:27017/neurovision` |

Do not delete the `storage/` directory while the application is running. Files are linked to database records.

---

## 9. Security Notes

- Never commit `.env` files to version control
- Change `SECRET_KEY` and `ADMIN_BOOTSTRAP_SECRET` before any production deployment
- The Admin Bootstrap endpoint auto-disables after the first admin is created
- All admin endpoints require a valid Admin JWT
- Patient data is scoped by `doctor_id` — doctors cannot access other doctors' records
