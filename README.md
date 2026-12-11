# AI Vet Task

A clean, production-grade **Next.js (App Router)** starter for a pet-owner veterinary portal with multi-provider AI inference support.

## Features

- **Auth (demo/local):** sign up, login, logout, session cookie (HMAC-signed token)
- **Pet owner dashboard:** overview stats + quick actions
- **Multi-pet management:** add, view, edit, remove pets
- **Appointments:** book and manage appointments (status updates)
- **Prescriptions & history:** track medications/visit records
- **AI assistant:** task-aware chat with pet context, file attachments, text-record excerpts, and voice dictation
- **Multi-provider AI service:** NVIDIA NIM (`build.nvidia`), OpenRouter, OpenAI fallback, and a local mock provider
- **Dynamic model refresh:** `/api/models/refresh` fetches provider model catalogs
- **Task-aware model suggestion:** heuristic suggestions for triage, care plans, prescription Q&A, and summaries
- **Active model persistence:** selected provider/model saved to local JSON settings
- **No external DB required:** local JSON file storage for immediate local runs

## Design / Theme

- Dark, clinical, professional UI
- Palette: obsidian/charcoal backgrounds, slate borders, off-white text, and **crimson** accent for primary actions
- **No purple/violet and no "AI gradient" colors**

## Tech Stack

- Next.js 14 (App Router) + React 18
- Plain JavaScript (no TypeScript) for a lightweight starter
- Local JSON storage (`/data/*.json`) for demo persistence
- OpenAI-compatible provider adapters (NVIDIA NIM / OpenRouter / OpenAI)

## Getting Started

### 1) Install dependencies

```bash
npm install
```

### 2) Configure environment

Copy `.env.example` to `.env.local` and fill in any provider keys you want to use.

```bash
# Windows PowerShell
Copy-Item .env.example .env.local
```

The app runs without any API keys using the **mock** provider.

### 3) Run the dev server

```bash
npm run dev
```

Open http://localhost:3000

## Environment Variables

See `.env.example` for the full list. Key variables:

- `AUTH_SECRET` - secret used to sign demo session tokens (set a strong value in production)
- `AI_DEFAULT_PROVIDER` - `mock | nvidia | openrouter | openai`
- `NVIDIA_API_KEY`, `NVIDIA_BASE_URL`, `NVIDIA_DEFAULT_MODEL`
- `OPENROUTER_API_KEY`, `OPENROUTER_BASE_URL`, `OPENROUTER_DEFAULT_MODEL`
- `OPENAI_API_KEY`, `OPENAI_BASE_URL`, `OPENAI_DEFAULT_MODEL`

## AI Provider Notes

### NVIDIA NIM (`build.nvidia`)
- Uses an OpenAI-compatible API shape (`/v1/models`, `/v1/chat/completions`)
- Set `NVIDIA_API_KEY` (from build.nvidia.com)

### OpenRouter
- Uses OpenAI-compatible endpoints
- Set `OPENROUTER_API_KEY`
- Optional attribution headers are included (`HTTP-Referer`, `X-Title`)

### OpenAI (fallback)
- Optional; used only when selected/configured

### Mock (default)
- Local deterministic/demo responses so the app works out of the box
- Clearly labels responses as demo guidance

## API Routes (starter)

- `POST /api/auth/signup` - create account
- `POST /api/auth/login` - sign in
- `POST /api/auth/logout` - sign out
- `GET  /api/auth/me` - current user
- `GET/POST /api/pets` - list/create pets
- `GET/PUT/DELETE /api/pets/:id` - pet CRUD
- `GET/POST /api/appointments` - list/create appointments
- `PATCH/DELETE /api/appointments/:id` - update/cancel/delete appointment
- `GET/POST /api/prescriptions` - list/create prescriptions/history
- `PATCH /api/prescriptions/:id` - update prescription record
- `GET/POST /api/models/refresh` - read catalog / refresh model catalogs (supports task suggestion)
- `GET/POST /api/ai/settings` - read/save active provider+model
- `POST /api/ai/chat` - run task-aware chat completion
- `POST /api/ai/transcribe` - transcribe MediaRecorder fallback audio (requires `OPENAI_API_KEY`)

The AI Assistant accepts TXT, MD, CSV, JSON, PDF, PNG, JPG, JPEG, and WebP files up to 5 MB each. Readable text is extracted in the browser and included with the prompt; PDF and image contents are not extracted. SpeechRecognition runs in the browser when available. If unavailable, recorded audio is sent to OpenAI for transcription after recording stops, using `OPENAI_API_KEY`.

## Local Data Storage

Demo data is stored as JSON files in `/data`:
- `users.json`
- `pets.json`
- `appointments.json`
- `prescriptions.json`
- `settings.json` (active AI provider/model + cached model catalog)

This is for local development/demo only. Replace `src/lib/data/*` with a real database for production.

## Project Structure

See the repository tree for the full layout.

## Production Notes (next steps)

- Replace demo auth with a real auth solution (NextAuth/Auth.js, Lucia, custom JWT w/ proper storage)
- Replace JSON storage with a database (Postgres + Prisma/Drizzle)
- Add validation (Zod), rate limiting, and audit logging for AI requests
- Add proper clinical disclaimers and escalation flows for urgent symptoms
- Add tests (unit + integration) and CI
