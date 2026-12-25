# DocuFlow

DocuFlow stores, processes, and searches documents inside team workspaces. A FastAPI backend and a separate worker do the work, and a React front end in `frontend/` shows it. The backend handles authenticated uploads, keeps document versions, runs extraction pipelines in the background, and records audit events for important workspace actions.

The project is built around a common backend pattern: a request-facing API writes durable records to PostgreSQL, while a separate worker claims queued jobs and processes document content step by step. This keeps large document work away from normal API requests and makes failed jobs recoverable.

## Features

- JWT authentication with refresh-token rotation and logout support
- Workspace membership with role-based access checks
- Streaming document uploads with MIME validation and duplicate detection
- Content-addressed file storage and immutable document versions
- PDF, DOCX, XLSX, TXT, CSV, and JSON text extraction
- Configurable processing pipelines for text, entities, keywords, classifications, and structured output
- PostgreSQL-backed job queue with leases, retry backoff, cancellation, and dead-letter handling
- Full-text document search with metadata and tag filters
- Audit logging for workspace and document activity
- Cleanup commands for deleted files, temporary files, expired records, and stale leases

## Tech Stack

- Python 3.12+
- FastAPI
- SQLAlchemy async ORM
- PostgreSQL
- Alembic
- Pydantic Settings
- Typer
- Argon2
- PyJWT
- python-magic
- React, TypeScript, Vite, Tailwind CSS
- TanStack Router and TanStack Query

## Architecture

```mermaid
flowchart LR
    Client[Client] --> API[FastAPI API]
    API --> Auth[Auth and access checks]
    API --> Uploads[Upload manager]
    Uploads --> Storage[File storage]
    Uploads --> DB[(PostgreSQL)]
    API --> Jobs[Job queue]
    Worker[Worker process] --> Jobs
    Worker --> Extractors[Document extractors]
    Worker --> Pipelines[Pipeline steps]
    Pipelines --> Results[Results]
    Results --> Search[Search index]
    Search --> DB
```

## Project Structure

```text
src/docuflow/
  api/            HTTP routes, dependencies, middleware, app setup
  auth/           Password hashing, JWTs, refresh tokens
  config/         Environment-based settings
  database/       Async engine and session management
  extractors/     Text extraction for supported formats
  jobs/           Worker loop and retry behavior
  models/         SQLAlchemy models
  pipelines/      Pipeline validation and execution
  repositories/   Queue and persistence helpers
  schemas/        Request and response models
  search/         Search indexing and queries
  services/       Document, audit, and retention services
  storage/        Local file storage
  uploads/        Upload validation and orchestration
frontend/src/
  api/            Typed client, session handling, queries
  app/            Router, page shell, navigation
  features/       Documents, search, upload, pipelines, jobs, activity
  ui/             Shared components
  lib/            Formatting, version diff, step names
  demo/           In-browser API used by the demo build
```

## Setup

Create and activate a virtual environment:

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
python -m pip install -e .
```

Install the system dependency used by `python-magic`:

```bash
brew install libmagic
```

Create a PostgreSQL database:

```sql
CREATE ROLE docuflow WITH LOGIN PASSWORD 'docuflow';
CREATE DATABASE docuflow OWNER docuflow;
```

Create local configuration:

```bash
cp .env.example .env
openssl rand -hex 32
```

Put the new secret into `DOCUFLOW_JWT_SECRET` in `.env`, then run the migration:

```bash
alembic upgrade head
```

Optional development data:

```bash
docuflow seed-development
```

## Running

Start the API:

```bash
docuflow-api
```

Start the worker in a separate terminal:

```bash
source .venv/bin/activate
docuflow-worker
```

Check the service:

```bash
curl http://127.0.0.1:8000/api/v1/health
curl http://127.0.0.1:8000/api/v1/ready
```

Open the API documentation:

```text
http://127.0.0.1:8000/docs
```

## Front End

The front end needs Node.js 22 or newer. With the API and the worker running:

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:3000. Requests to `/api` go to `http://127.0.0.1:8000`; set `DOCUFLOW_API_URL` to use another address.

The demo build runs without a backend. It answers API calls in the browser with sample documents:

```bash
npm run dev:demo
npm run build:demo
```

Type check and tests:

```bash
npm run typecheck
npm test
```

## API Areas

- `/api/v1/auth`
- `/api/v1/workspaces`
- `/api/v1/workspaces/{workspace_id}/documents`
- `/api/v1/workspaces/{workspace_id}/pipelines`
- `/api/v1/workspaces/{workspace_id}/jobs`
- `/api/v1/workspaces/{workspace_id}/search`
- `/api/v1/health`
- `/api/v1/ready`

Request examples are available in `examples/api-requests.http`. Pipeline samples are available in `examples/pipelines`.

## How Processing Works

When a file is uploaded, DocuFlow stores the blob once and creates an immutable document version. A processing job is then queued with a snapshot of the selected pipeline. The worker claims pending jobs with a database lease, runs extraction and pipeline steps, stores intermediate progress, and writes searchable results back to PostgreSQL.

If a worker stops during processing, the lease eventually expires and the job can be claimed again. Completed step state is kept, so retries can continue without repeating all previous work.
