# Beneficiary lifecycle API

Node.js and Express application backed by PostgreSQL. It includes a responsive web interface for managing beneficiaries, programs, enrollments, milestones, referrals, and reports.

## Requirements

- Node.js 20 or newer
- PostgreSQL 13 or newer

## Run locally

1. Create a PostgreSQL database named `beneficiary_db`.
2. From this `backend` folder, apply the schema:

   ```powershell
   psql -d beneficiary_db -f .\sql\schema.sql
   ```

For an existing database, apply the beneficiary placement journey migration:

```powershell
psql -d beneficiary_db -f .\sql\beneficiary-placement-journey.sql
```

3. Copy `.env.example` to `.env` and set `DB_PASSWORD` to your PostgreSQL password.
4. Install dependencies and start the API:

   ```powershell
   npm install
   npm start
   ```

The application listens on `http://localhost:4000`. Open that address to use the web interface. The frontend is served by Express, so it uses the same origin and needs no separate development server.

The beneficiary form captures personal and education details and can create an initial enrollment in the same request. Programs can define eligibility rules for age, passout year, a required previous program and status, education, and placement. Staff can check those rules from the beneficiary's 360° profile before enrolling them in another program. Initial enrollment is intentionally exempt from eligibility checks. Active beneficiary enrollments are marked completed when their program end date passes; this runs at startup and every minute.

Run the focused eligibility and lifecycle tests with:

```powershell
node --test .\src\modules\eligibility\eligibility.rules.test.js .\src\modules\lifecycle\lifecycle.routes.test.js
```

Dashboard completion and progression metrics use enrollment events. A beneficiary's first successful placement is retained as a journey event and included in the placement metric.

## Feature folders

- `src/modules/` contains role-suffixed backend files such as `beneficiary.routes.js`, `program.routes.js`, and `report.routes.js`.
- `public/features/` contains role-suffixed frontend API clients such as `beneficiary.api.js` and `program.api.js`.
- `public/app.js` keeps shared UI navigation, forms, and page coordination.

## Endpoints

All endpoints are prefixed with `/api`.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/health` | Check API and database connectivity |
| GET | `/dashboard` | Get workspace totals, program enrollment counts, and recent activity |
| GET | `/reports/impact?months=12` | Return impact metrics, program participation, and a monthly outcome trend; `months` accepts 3, 6, 12, or 24 |
| GET | `/eligibility` | Report whether automatic eligibility rules are configured |
| GET | `/eligibility/applications` | List assessed beneficiary-program applications, scores, checks, and review details |
| GET, POST | `/beneficiaries` | List/search beneficiaries or create one (name, date of birth, mobile number, and location are required); creation can include an initial program enrollment |
| GET | `/beneficiaries/:id` | Get a beneficiary, program history, milestones, referrals, and journey timeline |
| GET | `/beneficiaries/:id/journey` | Get the beneficiary lifecycle as an ordered chronological journey |
| PUT, DELETE | `/beneficiaries/:id` | Update a beneficiary's name and personal details, or delete the beneficiary |
| PUT | `/beneficiaries/:id/eligibility` | Record or update a manual eligibility decision for a program |
| POST | `/beneficiaries/:id/check-eligibility` | Evaluate and save a configured eligibility assessment for a `program_id` |
| GET, POST | `/programs` | List or create programs |
| GET, PUT, PATCH, DELETE | `/programs/:id` | Read, replace, partially update, or delete a program |
| GET | `/programs/:id/beneficiaries` | List beneficiaries enrolled in a program |
| POST | `/beneficiaries/:id/enrollments` | Enroll a beneficiary in a program |
| POST | `/beneficiaries/:id/enroll` | Short alias for enrolling a beneficiary in a program |
| PUT, PATCH, DELETE | `/enrollments/:id` | Update status and optional `ended_on` date, or delete an enrollment |
| POST | `/enrollments/:id/milestones` | Record a milestone |
| PUT, PATCH, DELETE | `/milestones/:id` | Replace, partially update, or delete a milestone |
| POST | `/beneficiaries/:id/referrals` | Refer a beneficiary to another program |
| PUT, PATCH, DELETE | `/referrals/:id` | Replace, partially update, or delete a referral |

The impact report's `months` parameter scopes its summary and program participation to beneficiaries registered since the start of the selected period. Its trend chart groups their current outcomes by registration month.

Example request bodies:

```json
{
  "full_name": "Sample Beneficiary",
  "date_of_birth": "2000-01-15",
  "phone_number": "555-0100",
  "location": "Sample location",
  "highest_qualification": "Class 12",
  "institution_name": "Sample School",
  "completion_year": 2018,
  "education_status": "Class 12 completed",
  "placement_status": "not_placed"
}
```

```json
{
  "name": "Skill Development",
  "program_code": "SKILL_DEV",
  "start_date": "2025-06-01",
  "status": "active",
  "description": "Career and vocational training"
}
```

Program records require `name`, `program_code`, `start_date`, and `status`. They also accept `description`, `end_date`, `location`, `capacity`, `coordinator`, and an `eligibility_rules` object. Supported rules are `minimum_age`, `maximum_age`, `required_education`, `minimum_completion_year`, `maximum_completion_year`, `previous_program_id`, `previous_program_status`, `placement_status`, and `eligible_locations`. Completion-year bounds are inclusive and checked against the beneficiary's passout year. Eligible locations are compared case-insensitively with the beneficiary's `location`.
`required_documents` is also supported as an array of document names. Eligibility scores are the percentage of recorded checks passed; applications without a manual review are shown as pending. The first assessment date is used as the application date.

To create the beneficiary and their first enrollment atomically, include `initial_program_id` and optionally `initial_enrollment_date` in the beneficiary request.

```json
{
  "name": "Impact Hiring",
  "program_code": "IMPACT",
  "start_date": "2025-06-01",
  "status": "active",
  "eligibility_rules": {
    "minimum_age": 18,
    "previous_program_id": "replace-with-a-program-uuid",
    "previous_program_status": "completed",
    "required_education": "Class 12 completed",
    "placement_status": "not_placed",
    "required_documents": ["Income proof", "ID proof"]
  }
}
```

Beneficiary records accept `date_of_birth`, `phone_number`, `email`, `location`, `address`, `highest_qualification`, `institution_name`, `completion_year`, `education_status`, `placement_status`, and `uploaded_documents` (an array of document names; files are not uploaded).

Manual eligibility reviews accept `status` (`eligible` or `not_eligible`), `reviewer_name`, and optional `notes`.

```json
{ "program_id": "replace-with-a-program-uuid" }
```

```json
{
  "program_id": "replace-with-a-program-uuid",
  "status": "eligible",
  "notes": "Completed the required program milestones"
}
```

```json
{ "title": "Completed foundational course", "completed": true }
```

```json
{
  "target_program_id": "replace-with-a-program-uuid",
  "from_enrollment_id": "replace-with-an-enrollment-uuid",
  "notes": "Completed the school support program"
}
```

## Before using real data

This starter API does not include sign-in, user roles, audit logging, or production privacy controls. Use fictional data for development and demos; add authentication and authorization before connecting it to real beneficiary information. Keep `.env` and credentials out of Git.
