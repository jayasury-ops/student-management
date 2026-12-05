# Student Management System

Full-stack web application with a **Node.js + Express + MongoDB (Mongoose)** backend, **API Key (`x-api-key`) authentication**, and role-based **Student & Teacher Login Portals**.

## Features

- **Student & Teacher Login / Registration**
  - Role-specific login tabs (**Student Login** / **Teacher Login**) powered by JWT + `bcryptjs`.
  - **Teacher Portal**: Academic overview dashboard, student CRUD & archive/restore, daily attendance marking, marks recording, cumulative GPA/grade reports with CSV export, and API Key management.
  - **Student Portal**: Personal GPA/grade overview, attendance history, subject marks transcript, and student profile.
- **MongoDB Backend (Mongoose)**
  - Collections: `users`, `students`, `attendance`, `marks`, `apikeys`.
  - Connects to `MONGODB_URI` (local MongoDB or MongoDB Atlas), with an optional automatic in-memory MongoDB fallback (`ALLOW_IN_MEMORY_FALLBACK=true`) for zero-setup demos and testing.
- **API Key Protection (`x-api-key`)**
  - Every `/api/*` endpoint (except `/api/health` and `/api/bootstrap`) requires an active `x-api-key` header.
  - Teachers can generate (`full` or `read` scope), revoke, activate, and delete API keys, with per-key request usage tracking in MongoDB.

## Quick Start

1. Configure environment variables in `.env` (update `MONGODB_URI` for MongoDB Atlas if desired). Set unique values for `APP_API_KEY`, `JWT_SECRET`, and `TEACHER_INVITE_CODE` before starting the server. You can generate a random value with:
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
   Copy `.env.example` to `.env` first:
   ```bash
   cp .env.example .env
   ```
2. Install dependencies and start the server:
   ```bash
   npm install
   npm start
   ```
3. Open `http://localhost:5000` in your browser.

## Optional Demo Data

Demo records are disabled by default. To seed them in a local development database, set `SEED_DEMO_DATA=true` and provide `DEMO_TEACHER_PASSWORD` and `DEMO_STUDENT_PASSWORD` in `.env`. The seeded accounts use `teacher@school.edu` and `alice@school.edu` (also `bob@school.edu` and `carla@school.edu` for students). Set `ENABLE_CLIENT_KEY_BOOTSTRAP=true` only for local browser demos; it exposes `APP_API_KEY` to clients.

## Running Automated Tests

```bash
npm test
```
#
