# Factory Production & Inventory Management — Starter

Stack: React + Vite + TypeScript, Node.js + Express + TypeScript, Prisma, PostgreSQL.

## Included in this first milestone
- Monorepo structure (`apps/api`, `apps/web`)
- PostgreSQL data model for users, products, clients, production planning, production, quality, stock, reservations, dispatch and audit history
- Express API with health, product and client endpoints
- React dashboard shell with live API health check
- Environment examples and setup instructions

## Requirements
- Node.js 20+
- npm 10+
- PostgreSQL 15+

## 1. Configure PostgreSQL
Create a database and user, for example:

```sql
CREATE USER factory_user WITH PASSWORD 'change_this_password';
CREATE DATABASE factory_management OWNER factory_user;
```

## 2. Configure environment
Copy:
- `apps/api/.env.example` to `apps/api/.env`
- `apps/web/.env.example` to `apps/web/.env`

Set `DATABASE_URL` in the API `.env` to your PostgreSQL connection string.

## 3. Install dependencies
From the project root:

```bash
npm install
```

## 4. Create database tables
```bash
npm run db:generate
npm run db:migrate
```

## 5. Start development servers
```bash
npm run dev
```

API: http://localhost:4000  
Web: http://localhost:5173

## API routes in this milestone
- `GET /api/health`
- `GET /api/products`
- `POST /api/products`
- `GET /api/clients`
- `POST /api/clients`

Product and client endpoints are a development foundation, not yet protected by authentication. Do not expose this starter to the public internet until authentication, authorization, validation, HTTPS, backups and deployment hardening are completed.

## Important inventory rule
Do not directly edit a stock balance. Stock should be derived from auditable stock movements. Only accepted quality quantities should create finished-goods stock movements, and they must do so exactly once. Reservation and dispatch workflows will be added in the next milestones.
