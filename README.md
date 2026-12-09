# Nirmaan One

One lifelong ID for every Nirmaan beneficiary, across School Adoption, Skill Centres, Women in Tech and Impact Hiring.

Each portal used to keep its own list with its own IDs (`SAP-…`, `NSK/…`, `SHK-…`, `IHJS-…`). Nirmaan One migrates them through
per-portal adapters, matches the same person across portals, and gives them one **N1 ID** (`N1-7K3F-9Q2M`, with a check
character so a mistyped ID is caught instead of opening the wrong person). The old IDs keep working: search resolves them.

## What is in it

| Screen | What it does |
|---|---|
| **Overview** | People vs records, school → course → job flow, live activity (sign-ups, uploads, messages appear as they happen) |
| **People / Profile** | Registry and a per-person page: ID card + QR, journey timeline, every portal ID and how it was linked, per-program eligibility checks, messages |
| **Reach out** | Per program team: who to contact and why (school leaver → skilling, certified → Impact Hiring, left job, falling attendance…), suggested batch with free seats, bulk SMS/email from templates |
| **Stats** | Charts and tables by program, course, batch, centre, district; retention; dropout reasons; batch fill rates and rosters |
| **Bulk upload** | Excel/CSV/JSON. Old portal exports are recognised; any other sheet gets a column mapping. A preview (new / already known / needs review / not eligible) before anything is saved |
| **Public sign-up** `/join` | Beneficiary portals for School, Skills, Jobs. The same matching runs, so returning people keep their ID; shows up live on the admin side |
| **Match review** | Uncertain matches side by side, with the evidence; a steward merges or keeps them separate |
| **Programs** | Per-program eligibility rules (editable by admin) with a tester |
| **Ask Nirmaan** | Plain-English questions about everyone or one person. See "Ask" below |
| **Outbox / Audit** | Every message sent; a hash-chained log of every import, merge, message, rule change and export |

Roles: `admin`, `manager` (scoped to a program), `steward`, `viewer` (funder: counts only, small groups hidden).

## Run it

```bash
cp .env.example .env          # set BETTER_AUTH_SECRET
npm install
npm run datagen               # synthetic messy portal exports → data/legacy (about 29k people)
npm run seed                  # migrate them into one registry, create demo staff
npm run dev                   # http://localhost:3000
```

With `DATABASE_URL` empty the app uses an embedded PostgreSQL (PGlite), so nothing else needs installing. Set `DATABASE_URL` for real PostgreSQL.

Demo accounts (password `nirmaan123`): `admin@nirmaan.org`, `skills@`, `wit@`, `hiring@`, `school@`, `steward@nirmaan.org`, `funder@hysea.org`.

### Docker / Azure VM

```bash
docker compose up -d --build        # app + PostgreSQL 16
docker compose run --rm seed        # first time: generate and load the demo data
```

On an Azure VM install Docker, copy the repo, set `.env` (`BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `POSTGRES_PASSWORD`, optionally
`GEMINI_API_KEY`, `SMTP_*`) and run the two commands. Put Azure Front Door or nginx with TLS in front. Uploaded files and exports
can be moved to **Azure Blob Storage**; the upload route reads from a stream, so swapping the source is a small change.
GitHub Actions (`.github/workflows/ci.yml`) typechecks, runs unit tests, regenerates data and **fails the build if matching
precision/recall drop**, builds the image to GHCR, and can deploy to the VM over SSH.

## How matching works

Fellegi–Sunter record linkage, written in TypeScript (`src/lib/matching.ts`):
names are cleaned and phonetically folded (Srinivas / Sreenivas, surname-first order, initials), candidates are found with blocking
keys, then each field adds evidence: name, date of birth (including day/month swaps), own or family phone, guardian name,
gender, district (old and new Telangana boundaries), email, SSC hall-ticket number. Above 95% it links, below 60% it makes a
new person, in between a steward decides. Hard rules never merge on a clear contradiction (different DOB, different given
names, different gender, different hall ticket). Imports are idempotent: re-uploading a file changes nothing.

Measured against the generator's hidden truth: **precision ≈ 99.8%, recall ≈ 95.5%** (`npm run eval:match`).

## Ask

1. Obvious bad requests are refused **before any model runs**: instruction overrides, edits, predictions, "why" causality, sensitive
   attributes, ranking people, bulk contact lists, off-topic (rules `R1`–`R8`).
2. A planner picks from a fixed **catalog** of metrics, groupings and filters and never writes SQL. Gemini
   (`GEMINI_API_KEY`), a local model through Ollama (default `qwen2.5:3b`, 1.9 GB, a non-thinking model; larger ones such as `qwen3:8b` or Gemma fit an RTX 5060 8 GB), or
   built-in rules with no model at all. Anything naming a person is planned locally only.
3. A deterministic compiler turns the plan into parameterised SQL. Unknown fields are refused (`R10`), so "how many people have
   an MBA from IIT" gets "I don't have that", not a number.
4. The answer is a sentence built from the returned rows. "How I got this" shows the plan and the SQL. Funders get counts only,
   groups under 5 hidden (`R11`, `R12`).

## Configuration

See `.env.example`. Email goes out over SMTP when `SMTP_HOST` is set, SMS to `SMS_WEBHOOK_URL`; otherwise messages are kept in the
Outbox so demos never contact anyone.

## Layout

```
src/lib/matching.ts, normalize.ts, n1id.ts    identity resolution
src/lib/import/                                adapters, parsing, the single ingest path (migration, upload, sign-up)
src/lib/outreach*.ts, messaging.ts, templates.ts
src/lib/ask/                                   guard, catalog, planner, compiler, person answers
scripts/datagen.ts, seed.ts, eval-matching.ts  synthetic data, migration, quality gate
tests/                                         unit tests (npm test)
```
