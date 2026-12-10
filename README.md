# Nirmaan One

<p align="center">
  <a href="docs/Nirmaan_One_demo.mp4"><img src="docs/demo-preview.gif" alt="Nirmaan One demo: overview, profile, match review, LLM-drafted import adapter, Ask, reach out, stats, sign-up and audit trail" width="860"></a>
</p>
<p align="center"><sub>A 30-second preview, playing above. <a href="docs/Nirmaan_One_demo.mp4"><b>Watch the full 3-minute demo video</b></a>.</sub></p>

**One lifelong ID for every Nirmaan beneficiary**, from school to a job. Challenge 2: Lifecycle Beneficiary Tracking System. Team Agents.

Nirmaan runs four programs: School Adoption, Skill Centres, Women in Tech and Impact Hiring. Each keeps its own list with its own kind of ID
(`SAP-...`, `NSK/...`, `SHK-...`, `IHJS-...`), so a person who moves between programs becomes several unrelated records. Nirmaan One joins
those records, gives each person one **N1 ID** (`N1-7K3F-9Q2M`), and builds the tools around it: onboarding, porting old data, reach-out lists,
eligibility checks, statistics, and plain-English questions about the data.

Slides: [docs/Nirmaan_One.pptx](docs/Nirmaan_One.pptx) (29 slides, speaker notes included).

## Contents

1. [The problem, with one example](#1-the-problem-with-one-example)
2. [What it does](#2-what-it-does)
3. [Architecture](#3-architecture)
4. [Tech stack](#4-tech-stack)
5. [Getting started](#5-getting-started)
6. [Configuration](#6-configuration)
7. [The data](#7-the-data)
8. [Identity resolution](#8-identity-resolution)
9. [Importing data, and the LLM-drafted adapter](#9-importing-data-and-the-llm-drafted-adapter)
10. [Ask](#10-ask)
11. [Reach out, eligibility and messaging](#11-reach-out-eligibility-and-messaging)
12. [Roles, privacy and audit](#12-roles-privacy-and-audit)
13. [HTTP API](#13-http-api)
14. [Database](#14-database)
15. [Scripts, tests and CI](#15-scripts-tests-and-ci)
16. [Docker and deployment](#16-docker-and-deployment)
17. [Project layout](#17-project-layout)
18. [Limitations and next steps](#18-limitations-and-next-steps)

---

## 1. The problem, with one example

Nandini Vadla passed Class 10 in an adopted school, did a course at a skill centre, got a job through Impact Hiring and left it within
three months, then took two more courses. Five records, four kinds of ID, three teams:

| Portal | Portal ID | Name as written | Date of birth | Mobile |
|---|---|---|---|---|
| School | `SAP-49346-010733` | V. Nandini | 27/10/2003 | none |
| Skills | `NSK/SDP/23/01483` | Nandini Vadla | 27-10-2003 | 6142949379 |
| Skills | `NSK/PTC/23/01484` | Vadla Nandini | "19 yrs" | 6142949379 |
| Skills | `NSK/PTC/24/01485` | Nandini Vadla | 27-10-2003 | 7333538318 |
| Impact Hiring | `IHJS-0030525` | Vadla Nandini | 27-Oct-2003 | 07333538318 |

The name order flips, one birth date is only an age, her phone changed between courses, and the school record has no phone. Matching on
name, phone or ID alone misses most of these. Nirmaan One links all five to a single N1 ID, keeps every old ID working, and shows why each
link was made.

Across the full test dataset, **33,254 records turn out to be 26,631 people**.

## 2. What it does

| Screen | What it does |
|---|---|
| **Overview** | People vs records, the school to course to job flow, live activity (sign-ups, uploads and messages appear as they happen) |
| **People / Profile** | Registry search, and a per-person page: ID card with QR code, journey timeline, every old portal ID and how it was linked, eligibility per program, messages, JSON export |
| **Reach out** | Ten rules decide who each program team should contact and why. Suggested batch with free seats, bulk SMS or email from templates |
| **Stats** | Charts and tables by program, course, batch, centre and district. Retention, dropout reasons, batch fill, a map of India, a donut chart and a build-your-own chart |
| **Upload** | Excel, CSV or JSON. Known portal exports are recognised. Any other file gets a column mapping, drafted by a language model if one is available. A preview (new, already known, needs review, not eligible, rejected) comes before anything is saved |
| **Match review** | Uncertain matches side by side with the evidence. A steward merges or keeps them apart |
| **Programs** | Per-program eligibility rules, editable by an admin, with a tester |
| **Ask** | Plain-English questions about everyone, or about one person from their profile. Answers come with a chart where it helps |
| **Outbox / Audit** | Every message, and a hash-chained log of every import, merge, message, rule change and export |
| **Public sign-up** `/join` | Registration for School, Skills and Jobs. The same matching runs, so returning people keep their ID. It appears on the admin side straight away |
| **Self-service** `/join/status` | A beneficiary looks up their own record with their ID and date of birth, and can switch off messages about other programs |

## 3. Architecture

```mermaid
flowchart LR
  subgraph Sources
    A1[School export .xlsx]
    A2[Skills export .csv]
    A3[Women in Tech .csv]
    A4[Hiring export .json]
    A5[Helpline call logs .csv]
    A6[Any other file]
    A7[Public sign-up form]
  end
  A1 & A2 & A3 & A4 & A5 --> AD[Portal adapters]
  A6 --> LM[LLM drafts a column mapping]
  LM --> AD
  A7 --> ING
  AD --> ING[Single ingest path<br/>normalise, block, score]
  ING -->|95% or more| LINK[Join existing N1 ID]
  ING -->|60 to 95%| REV[Match review queue]
  ING -->|below 60%| NEW[New N1 ID]
  LINK & NEW & REV --> DB[(PostgreSQL / PGlite)]
  DB --> UI[Overview, People, Stats, Reach out]
  DB --> ASK[Ask: guard, planner, compiler, narrator]
  DB --> AUD[Hash-chained audit log]
```

There is one ingest path (`src/lib/import/ingest.ts`). The one-off migration, a bulk upload and a live sign-up all go through the same
normalisation, candidate search and scoring, so there is one set of rules to trust. Imports are idempotent: loading the same file twice
changes nothing.

## 4. Tech stack

| Area | Choice |
|---|---|
| App | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4 |
| Database | PostgreSQL 16 through Drizzle ORM. With `DATABASE_URL` empty it uses embedded PostgreSQL (PGlite), so nothing needs installing |
| Auth | Better Auth, with four roles |
| Matching | Fellegi-Sunter probabilistic record linkage, written in TypeScript (`src/lib/matching.ts`) |
| LLM | Google Gemini, or a local model through Ollama, or none (rules only). Used for Ask and for drafting import mappings |
| Charts and maps | Recharts, `@svg-maps/india`, the `motion` library |
| Files | `exceljs` for Excel, built-in CSV and JSON parsing |
| Messaging | SMTP through `nodemailer`, and an SMS webhook. Without either, messages stay in the Outbox |
| Delivery | Docker (multi-stage image), `docker compose`, GitHub Actions |

## 5. Getting started

Requirements: Node.js 22 and npm. Optional: Docker, an Ollama install for a local model, a Gemini API key.

```bash
git clone https://github.com/rudra20-6/Nirman-One-Team-Agents.git
cd Nirman-One-Team-Agents
cp .env.example .env          # set BETTER_AUTH_SECRET to any long random string
npm install
npm run datagen               # generate the synthetic portal exports into data/legacy (about 29,000 people)
npm run seed                  # migrate them into one registry and create the demo staff (about 3 minutes)
npm run dev                   # http://localhost:3000
```

`data/legacy` is generated and not committed to git, so run `npm run datagen` once before `seed` (it is deterministic: the same seed gives the same files). The submission zip already includes the generated files.

Demo accounts (all use the password `nirmaan123`):

| Email | Role |
|---|---|
| `admin@nirmaan.org` | Admin, all programs |
| `skills@nirmaan.org` | Skill Centres manager |
| `wit@nirmaan.org` | Women in Tech manager |
| `hiring@nirmaan.org` | Impact Hiring manager |
| `school@nirmaan.org` | School Adoption lead |
| `steward@nirmaan.org` | Data steward |
| `funder@hysea.org` | Funder, counts only |

The login page also has a card for each account.

**Note:** `npm run seed` regenerates every N1 ID and clears sign-ups. Old portal IDs such as `SAP-49346-010733` never change, so use those
when you need to find the same person again.

## 6. Configuration

Everything is in `.env` (see `.env.example`).

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | Empty for embedded PGlite in `./data/pglite`. Set for PostgreSQL, for example `postgres://nirmaan:nirmaan@localhost:5432/nirmaan_one` |
| `PGLITE_DIR` | Optional. Use another folder for the embedded database (handy for a scratch copy) |
| `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` | Auth secret and the public URL of the app |
| `LLM_PROVIDER` | `gemini`, `ollama` or `none` (rules only, no model) |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Gemini settings. Default model `gemini-3.1-flash-lite` |
| `GEMINI_FALLBACK_MODEL` | Used when the main model is overloaded. Default `gemini-3.5-flash-lite`. Empty disables it |
| `OLLAMA_URL`, `OLLAMA_MODEL` | Local model. Default `http://localhost:11434` and `qwen2.5:3b` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | Email. Without `SMTP_HOST`, email goes to the Outbox only |
| `SMS_WEBHOOK_URL` | Any gateway that accepts a JSON `POST {to, body}` (MSG91, Twilio, Kaleyra). Empty means Outbox only |
| `NIRMAAN_HELPLINE` | Number used in message templates |
| `DATAGEN_PEOPLE`, `DATAGEN_SEED` | Size and seed of the data generator. Defaults 30000 and 2026 |
| `EVAL_MIN_PRECISION`, `EVAL_MIN_RECALL` | Floors for the matching quality gate. Defaults 0.98 and 0.90 |

**Choosing a model.** Gemini gives the best answers. A local model keeps data on the machine: `qwen2.5:3b` (1.9 GB) runs on a laptop, and
larger models such as `qwen3:8b` fit an 8 GB GPU. With `LLM_PROVIDER=none` Ask and the importer still work from built-in rules. Anything
about one named person is always answered by the local model, never by Gemini.

Messages are never sent unless SMTP or an SMS webhook is configured, so demos cannot contact anyone.

## 7. The data

There are no real beneficiary files to test on, and real people's data would not belong in a hackathon anyway. So we built believable files:

1. We read the public sign-up and application pages of Nirmaan's programs (School Adoption, Skill Centres, the Shiksha learning portal for
   Women in Tech, and the Impact Hiring portal) and noted which fields each one collects and how people tend to fill them in.
2. `scripts/datagen.ts` generates about 29,000 people and writes the exports a portal would produce, with that mess built in.
3. It keeps a hidden answer key (`data/_truth`) of which records belong to the same real person. The matcher never sees it. It is used only to
   score the matcher.

| File (`data/legacy`) | Shape |
|---|---|
| `school_adoption_students.xlsx` | Excel. Dates as dd/mm/yyyy, gender as G or B, names such as "V. Nandini" |
| `skill_centres_enrollments.csv` | CSV, one row per enrolment, ages typed in place of birth dates |
| `shiksha_registrations.csv` | CSV, first and last name in separate columns |
| `impact_hiring_jobseekers.json` | JSON, surname first in capitals, phones as +91 or 0 |
| `vidya_helpline_calls_2025.csv`, `..._2026.csv` | Helpline call logs. The phone column was renamed in 2026 |
| `data/reference` | Sites and batches |

Planted on purpose: brothers, sisters and twins with similar names, one centre exported twice, partial and wrong dates, initials instead of
names, swapped day and month, and changed phone numbers.

Two sample files are kept for the upload demo:

| File (`data/samples`) | Purpose |
|---|---|
| `partner_trainees_sahaya.csv` | A file from an imaginary partner NGO with columns no adapter knows. Generated by `npx tsx scripts/make-partner-csv.ts`. 78 rows: 36 people already registered under other spellings, 30 new, 2 twins, 5 under 18, 3 unusable, 2 exact repeats |
| `skills_applicants_jan2027.xlsx` | A new batch of Skills applicants |

Result of the full migration:

| Source file | Rows | New | Known | Review | Rejected |
|---|---|---|---|---|---|
| School Adoption (Excel) | 13,801 | 13,685 | 3 | 87 | 26 |
| Skill Centres (CSV) | 9,234 | 5,873 | 2,673 | 153 | 1 |
| Women in Tech (CSV) | 3,773 | 3,432 | 189 | 152 | 0 |
| Impact Hiring (JSON) | 7,006 | 3,155 | 3,758 | 93 | 0 |

"Known" means the row matched someone already in the registry. The skill centre file also has one centre exported twice, and 534 of those
rows were recognised as identical to earlier ones and skipped. The two helpline files are held back from the seed so they can be imported
live.

## 8. Identity resolution

`src/lib/matching.ts`, `src/lib/normalize.ts`, `src/lib/n1id.ts`.

### The N1 ID

`N1-XXXX-XXXX`, with a check character so a mistyped ID is caught instead of opening a different person. Search accepts the N1 ID, any old
portal ID, an enrolment number, a batch code, a phone number, an email or a name.

### Normalising

Names get one spelling (surname first or last, initials, Srinivas/Sreenivas style variants folded phonetically). Phones are cut to 10 digits.
Dates in any of the formats above become a date plus a quality flag: exact, a typed age such as "19 yrs", a day/month swap, or a placeholder.

### Finding candidates (blocking)

Comparing every record with every other would be tens of millions of pairs. A few cheap keys pull a short list instead: phone numbers (own and
guardian's), email, SSC hall-ticket number, birth date, and a phonetic name key combined with birth year. A key shared by hundreds of records
is ignored.

### Scoring

The model is Fellegi-Sunter, the same one the open-source tool Splink uses. We wrote it ourselves in TypeScript rather than depending on a
Python service, so it runs inside the app. For each field the two records land on a **level** (for example "exact", "partial", "different").
Each level has a **weight**, `log2(m/u)`: how much likelier that agreement is for the same person than for two different people. Weights add
up to a starting point (the prior) of -10, because two random records are rarely the same person, and the total converts to a probability:

```
probability = 1 / (1 + 2^(-weight))
```

Worked example, Nandini's 2024 Skills record against her earlier record:

| Field | Level | Weight |
|---|---|---|
| Name | exact (order and spelling folded) | +8 |
| Date of birth | exact | +9 |
| Phone | different | -1 |
| Guardian | first name | +1.5 |
| Gender | match | +0.5 |
| District | match | +1 |
| | Prior | -10 |
| | **Total 9, so 99.8%** | |

The fields are name, date of birth (including day/month swaps and typed ages), own or family phone, guardian name, gender, district (old and
new Telangana boundaries), email and SSC hall-ticket number. The per-field weights are stored, so the review screen can show exactly why two
records were linked.

### Deciding

| Score | Outcome |
|---|---|
| 95% or more | Joins that person |
| 60% to 95% | A steward decides (Match review) |
| Below 60% | A new N1 ID |

### Hard rules

A probability alone must not override some things. These block an automatic link and send the pair to a steward, whatever the score:

- different gender, or conflicting dates of birth
- different given names, unless a strong identifier (hall ticket, email, or own phone with the same birth date) agrees
- surname initials that clash
- different SSC hall-tickets
- near-identical given names (Sravani and Sravya) with the same birth date and guardian but no matching personal phone: possible twins

### Merging

A steward can merge two people. Every record, enrolment and message moves to one ID, nothing is deleted, and the merge goes into the audit
log.

### How we know it is right

`npm run eval:match` loads the result, compares every pair of records with the hidden answer key, and prints:

| Measure | Value |
|---|---|
| Precision (of the links made, how many are correct) | **99.8%** |
| Recall (of the true links, how many were made automatically) | **95.5%** |
| F1 | 97.6% |
| Review queue | 485 pairs: 158 are really the same person, 327 only look alike (siblings, twins, same name) |
| Recall if stewards accept the correct review pairs | about 97.4% |

Precision is the direction that matters most, because merging two children into one record is worse than keeping one child twice. An early
version had 98.6% precision and about 900 review items. Initials being ignored and common fathers' names counting for too much were the
causes. The script exits with an error if precision falls below `EVAL_MIN_PRECISION` or recall below `EVAL_MIN_RECALL`, and CI runs it.

## 9. Importing data, and the LLM-drafted adapter

`src/lib/import/`.

**Known portals.** Each of the four portals has a hand-written adapter (`adapters.ts`) that turns its column names, date formats, status
words and ID scheme into one common layout. Their exports are recognised automatically.

**Any other file.** On the Upload screen the importer proposes a column mapping, you correct it if needed, and a preview shows what would
happen before anything is saved:

| Preview bucket | Meaning |
|---|---|
| New person | No match, gets a new N1 ID |
| Already known | Matched a person already in the registry |
| Needs a steward | Uncertain, goes to Match review |
| Repeated in the file | An exact duplicate of another row |
| Not eligible | Fails the chosen program's eligibility rules (can be switched off) |
| Rejected | No usable name, or no way to identify the person, with a reason |

**Drafting the mapping with a language model** (`llm-map.ts`). A new program or a partner organisation will send a file nobody has seen.
The importer then asks a model to read the file and propose the mapping:

1. The model is sent the column headings, **masked** samples of the values (a phone number becomes `99 9999 9999`, a name `Aaa Aaa`), and the
   distinct values of short columns such as a status column. It never sees real names or phone numbers.
2. It answers with a mapping (which column is the name, the birth date, the phone...) and what each status word means
   (for example `Passed` is completed, `Left midway` is dropped).
3. The importer applies the mapping. **The model writes and runs no code.** A person reviews the mapping and the preview, and nothing is
   saved until they press Import.
4. It tries Gemini (with a fallback model), then Ollama. If neither is available it falls back to guessing from the column names, and the
   banner says so.

Try it with `data/samples/partner_trainees_sahaya.csv`, a Skill Centres target, and the eligibility box ticked. The preview shows 78 rows
becoming 66 people: 31 new, 34 already known, 1 for a steward, 2 repeats, 10 rejected (7 not eligible, 2 with no name, 1 unidentifiable).
The two twins are kept apart.

## 10. Ask

`src/lib/ask/`. Plain-English questions about the registry, with every number traceable to a query.

```
question
  -> 1. guard rules R1-R12      refuse bad requests before any model runs
  -> 2. planner                 Gemini, Ollama or rules pick a metric, grouping and filters from a fixed catalog
  -> 3. compiler                deterministic: catalog plan to parameterised SQL
  -> 4. narrator                a sentence written from the returned rows, every number checked against them
  -> chart + table + "How I got this"
```

1. **Guard.** Instruction overrides, edits, predictions, "why" causality, sensitive attributes, ranking people, bulk contact lists and
   off-topic questions are refused with an explanation and suggested alternatives (rules `R1` to `R8`). "Give me all phone numbers of Skills
   dropouts" is refused and points to Reach out, where every action is logged.
2. **Planner.** The model chooses from a fixed **catalog** of metrics, groupings and filters. It never writes SQL.
3. **Compiler.** Turns the plan into parameterised SQL. A field that is not in the catalog is refused (`R10`), so "How many people have an
   MBA from IIT?" gets "I don't have that", not a made-up number.
4. **Narrator.** Writes the sentence from the rows. Every number in it is checked against the rows. If one does not match, a plain template
   sentence is used instead.
5. **Presentation.** A chart (bar, line, donut) where it helps, the table, and "How I got this" with the plan, the SQL and the model used.
6. **Follow-ups.** "And for Women in Tech?" reuses the previous question.
7. **Privacy.** Funders get counts only, and groups under five people are hidden (`R11`, `R12`). Group questions send only totals to Gemini.

**Ask about a person.** The **Ask about** button on a profile opens a panel that answers only from that person's record, using the local
model, so personal details never leave the machine ("Why were they flagged for reach out?", "Is she eligible for Women in Tech?").

Every question is written to `ask_log`.

## 11. Reach out, eligibility and messaging

**Reach out rules** (`src/lib/outreach-rules.ts`). Each rule produces a list of people with a reason and a suggested next step:

| Rule | Kind | Who |
|---|---|---|
| `R-SCH-SKL` School leaver to skilling | next step | Passed Class 10 in an adopted school, 17 or older, in no course or job program |
| `R-SCH-DROP` School dropout to vocational course | next step | Left an adopted school before Class 10, 16 or older, never joined a course |
| `R-GRAD-WIT` Woman graduate to Women in Tech | next step | Female graduate in the last 3 years, 27 or younger |
| `R-GRAD-HIR` Recent graduate to Impact Hiring | next step | Graduated in the last 2 years, not in Hiring or a running course |
| `R-CERT-HIR` Certified to Impact Hiring | next step | Finished a Nirmaan course with a certificate but never registered for placement |
| `R-HLP-ENQ` Helpline enquiry to enrol | next step | Asked the helpline in the last year, not enrolled anywhere |
| `R-HIR-LEFT` Left job early to re-placement | support | Left before the 3, 6 or 12-month check |
| `R-HIR-WAIT` Job seeker waiting to follow up | support | Registered over 60 days ago and still not placed |
| `R-SKL-DROP` Dropped out of a course | support | Dropped out in the last 18 months and has not re-enrolled |
| `R-SCH-ATT` Falling attendance to counsellor | support | Studying in an adopted school with attendance under 60% |

**Messaging.** Tick people, choose a template, preview it and send. Each person's own name and details are filled in. Under-18s are reached on
a guardian's phone, and anyone who withdrew consent is skipped. Everything is recorded in the Outbox.

**Eligibility** (`src/lib/eligibility.ts`). Each program has rules (age range, education, gender, own or guardian mobile, guardian consent
under 18, not already in a running course). Admins edit them on the Programs screen and try them with a tester. The same rules drive the
reach-out lists, bulk uploads and sign-ups. A blank field is "needs info", never a rejection.

## 12. Roles, privacy and audit

| Role | Can do |
|---|---|
| `admin` | Everything, all programs, rule editing |
| `manager` | Their own program only |
| `steward` | Match review and merges |
| `viewer` (funder) | Counts only. People pages are closed, groups under five are hidden, Ask about a person is refused |

- **Consent** is stored per person. Withdrawing it removes them from reach-out lists, and they can switch off messages about other programs
  themselves on `/join/status`.
- **Self-service lookup** needs the ID and the date of birth. A wrong birth date gives the same message as a wrong ID, so nobody can probe for
  valid IDs.
- **Data export.** Any record can be exported as JSON when a person asks for their data.
- **Audit trail.** Every import, merge, message, rule change and export is appended to a log where each entry holds a hash of the one before
  it. The Audit page re-checks the whole chain every time it opens and shows "Chain intact" or where it broke.
- **Data minimisation for models.** Models only see masked samples (importer), aggregate totals (group Ask), or run locally (person Ask).

This is a working prototype of the basics an NGO needs under India's data protection rules. It has not had a legal or security review.

## 13. HTTP API

All routes are under `src/app/api` and, except the public ones, need a signed-in session.

| Route | Purpose |
|---|---|
| `POST /api/ask` | Ask a question (group or one person) |
| `POST /api/import/analyze` | Read an uploaded file, detect the format, draft a mapping |
| `POST /api/import/run` | Preview or run an import with the chosen mapping |
| `GET /api/import/template` | Download the upload template |
| `POST /api/join`, `POST /api/join/status`, `PUT /api/join/status` | Public sign-up, self-service lookup, and switching off messages about other programs. Rate limited |
| `GET /api/live` | Server-sent live activity feed |
| `GET /api/search` | Search by ID, phone, email or name |
| `POST /api/stats/query` | Chart data for the Stats and Ask screens |
| `POST /api/messages` | Send or preview messages |
| `POST /api/outreach/recompute`, `PATCH /api/outreach/[id]` | Rebuild the reach-out lists, update an item's status |
| `GET /api/people/[id]/export` | JSON export of one person |
| `PUT /api/programs/[code]`, `POST /api/programs/[code]` | Save a program's eligibility rules, or try them on a made-up person without saving |
| `POST /api/review/[id]` | Merge or keep apart a reviewed pair |
| `/api/auth/*` | Better Auth |

## 14. Database

Drizzle schema in `src/db/schema.ts`, migrations in `drizzle/`, applied automatically on start.

| Table | Holds |
|---|---|
| `persons` | One row per person, keyed by N1 ID, with the current best details |
| `source_records` | Every portal record ever loaded, with the old portal ID, how it was linked (rule and score) and the per-field evidence |
| `enrollments` | Course, school and job participation per program, with status and dates |
| `events` | The timeline events behind the journey view |
| `programs`, `sites`, `batches` | Program rules, centres and schools, batches with seats |
| `match_reviews` | Uncertain pairs and the steward's decision |
| `outreach`, `messages` | Reach-out items per person and rule, and every message sent |
| `import_runs` | Every bulk upload and its result |
| `audit_log` | The hash-chained audit trail |
| `ask_log` | Every Ask question, plan and answer |
| `user`, `session`, `account`, `verification` | Better Auth |

## 15. Scripts, tests and CI

| Command | What it does |
|---|---|
| `npm run dev` | Development server on port 3000 |
| `npm run build`, `npm start` | Production build and server |
| `npm run lint` | Typecheck (`tsc --noEmit`) |
| `npm test` | Unit tests (`tests/core.test.ts`) |
| `npm run datagen` | Generate the synthetic exports and the hidden answer key |
| `npm run seed` | Migrate the exports into the registry and create the demo staff |
| `npm run eval:match` | Score matching against the answer key and write `data/reports/matching_eval.json` |
| `npx tsx scripts/make-partner-csv.ts` | Regenerate `data/samples/partner_trainees_sahaya.csv` |

The unit tests cover N1 ID round trips and the check character, phone, date and name normalisation, eligibility (unknown is never a fail,
hard rules fail), Ask refusals that need no model, the Ask compiler only accepting catalog fields and binding values, and message templates.

**CI** (`.github/workflows/ci.yml`) runs on every push to `main` and on pull requests: typecheck, unit tests, generate a 6,000-person dataset,
seed it, run `eval:match` (which fails the build if precision or recall drop below the floors), and a production build. On `main` it then
builds the Docker image to GitHub Container Registry and can deploy over SSH when the VM secrets are configured. The matching report is kept as
a build artifact. CI uses `LLM_PROVIDER=none`, so no API key is needed.

## 16. Docker and deployment

```bash
docker compose up -d --build        # app + PostgreSQL 16
docker compose run --rm seed        # first time: generate and load the demo data
```

The `Dockerfile` has three stages: `tools` (everything, for datagen, seed and tests), `build`, and a small `runner` image that runs the
Next.js standalone server as a non-root user with a health check on `/login`. For any VM: install Docker, copy the repository, set `.env`
(`BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `POSTGRES_PASSWORD`, and optionally `GEMINI_API_KEY` and `SMTP_*`), run the two commands, and put
nginx or a managed front door with TLS in front.

**Status.** The app, the tests and the matching check all run locally. The Docker and CI files are written but have not been run on a
server, and nothing is deployed anywhere.

## 17. Project layout

```
src/
  app/                    Next.js routes: (app)/ screens, join/ public pages, login/, api/
  components/             ask, charts, import, join, messaging, outreach, programs, review, shell, ui
  db/                     client.ts (PGlite or PostgreSQL), schema.ts
  lib/
    matching.ts           Fellegi-Sunter scoring, blocking, hard rules
    normalize.ts, n1id.ts names, phones, dates, the N1 ID and its check character
    import/               adapters, parsing, mapping, llm-map (LLM drafts), ingest (the single path)
    ask/                  guard, catalog, plan, compile, narrate, person, llm
    outreach*.ts, messaging.ts, templates.ts, eligibility.ts, programs.ts
    stats*.ts, geo.ts     statistics and the map
    audit.ts, auth.ts, session.ts, selfservice.ts, signup.ts, search.ts, review.ts, live.ts, person.ts
scripts/                  datagen.ts, seed.ts, eval-matching.ts, make-partner-csv.ts
tests/                    unit tests
data/
  legacy/                 the generated portal exports
  samples/                files for the upload demo
  reference/              sites and batches
  reports/                matching_eval.json
drizzle/                  SQL migrations
docs/                     slides and demo video
.github/workflows/ci.yml  CI and deploy
Dockerfile, docker-compose.yml
```

## 18. Limitations and next steps

- **Test data only.** All portal data is synthetic, modelled on public sign-up forms. Real exports will have mess we did not think of, which
  is why the importer has a preview, a review queue and an LLM-drafted mapping a person confirms.
- **Matching is tuned to the generator.** The precision and recall figures are measured against our own answer key. They show the matcher
  behaves sensibly on the mess we planted, not how it will perform on Nirmaan's real files.
- **No SMS gateway is connected.** Messages are recorded in the Outbox. Email works when SMTP is configured.
- **Not deployed.** Docker and CI files exist but have not been run on a server.
- **Local models are weaker.** The 3B local model is fine for one person's record and rule-based fallbacks, but group answers and adapter
  drafts are noticeably better with Gemini.
- **No household view yet.** Siblings who share a guardian are kept apart correctly, but there is no screen that groups them.
- **No security or legal review** of the privacy controls.

Next: connect a real SMS gateway, deploy it, add a household view for siblings, and tune the matcher on a sample of real data.
