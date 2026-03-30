# MK Solar HRMS

A full-featured Human Resource Management System built with React, Node.js, Express, Prisma, and PostgreSQL.

## Quick Start

### Prerequisites
- Node.js 18+
- PostgreSQL 14+
- npm

### 1. Database Setup
```bash
# Create the database
createdb hrms_db

# Or via psql
psql -U postgres -c "CREATE DATABASE hrms_db;"
```

### 2. Backend Setup
```bash
cd backend
cp .env.example .env   # Edit .env with your DB credentials if needed
npm install
npx prisma migrate dev --name init
npm run db:seed
npm run dev
```
Backend runs at **http://localhost:4000**

### 3. Frontend Setup
```bash
cd frontend
npm install
npm run dev
```
Frontend runs at **http://localhost:5173**

### Default Login
- **Email:** admin@mksolar.local
- **Password:** admin123

## Architecture

```
MK Solar HRMS/
├── backend/          # Node.js + Express + Prisma API
│   ├── src/
│   │   ├── config/       # Environment, defaults, database
│   │   ├── middleware/    # Auth, RBAC, audit, validation, error handling
│   │   ├── modules/      # Feature modules (auth, org, employee, leave, etc.)
│   │   ├── services/     # Shared services (workflow, notifications, file storage)
│   │   └── utils/        # Helpers (encryption, pagination, response)
│   └── prisma/           # Schema, migrations, seed
└── frontend/         # React + Vite + TailwindCSS
    └── src/
        ├── components/   # Layout, UI components
        ├── pages/        # Route pages by module
        ├── services/     # API client
        └── stores/       # Zustand state management
```

## Modules

| Module | Backend API | Frontend UI |
|--------|:-----------:|:-----------:|
| Authentication | ✅ | ✅ |
| Organization (Tenant/Company/Office/Dept) | ✅ | ✅ |
| Employees (CRUD, Transfer, Exit) | ✅ | ✅ |
| Attendance (Check-in/out, GPS) | ✅ | ✅ |
| Leave Management | ✅ | ✅ |
| Holidays | ✅ | ✅ |
| Recruitment | ✅ | Placeholder |
| Payroll (Encrypted) | ✅ | Placeholder |
| Travel & Expense | ✅ | Placeholder |
| Documents | ✅ | Placeholder |
| Performance | ✅ | Placeholder |
| Assets | ✅ | Placeholder |
| Notifications | ✅ | Placeholder |
| Audit Logging | ✅ | Placeholder |

## Security
- JWT access/refresh tokens
- bcrypt password hashing
- AES-256-GCM encryption for salary data
- Scoped RBAC (Tenant/Company/Office)
- Audit logging for sensitive data access

## Tech Stack
- **Frontend:** React 19, Vite, TypeScript, TailwindCSS v4, React Router, TanStack Query, Zustand
- **Backend:** Node.js, Express, TypeScript, Prisma ORM
- **Database:** PostgreSQL
- **Auth:** JWT + bcrypt
- **Encryption:** AES-256-GCM
