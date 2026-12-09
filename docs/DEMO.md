# Nirmaan One: live demo script

Runs about 17 minutes. A shorter 8-minute cut is at the end. Every number below was checked against the current data.
Slides are in `Nirmaan_One.pptx` (18 slides, speaker notes included).

**The thread through everything is one person: Nandini Vadla.** Her old school ID is `SAP-49346-010733`, born 27 Oct 2003.
Her N1 ID right now is `N1-E1TM-R9Y3`, but N1 IDs are regenerated if the database is re-seeded, so **always find her by the old
school ID**, which never changes.

---

## 1. Before you go on stage

### Ten minutes before

| Do this | Why |
|---|---|
| `npm run dev` in the project folder, wait for "Ready", open http://localhost:3000 | The app |
| In `.env` set `LLM_PROVIDER=gemini` and check `GEMINI_API_KEY` is filled | Group answers are much better with Gemini than with the 3B local model. The server picks up `.env` changes by itself |
| Run `ollama list` and confirm `qwen2.5:3b` is there. Then open any profile, click **Ask about**, ask "Summarise this person" and wait for the answer | Loads the local model into memory so the first on-stage answer is quick |
| Sign in as `admin@nirmaan.org`, password `nirmaan123` | All seven demo accounts use the same password |
| Open **three browser tabs**: (1) the app on Overview, (2) `http://localhost:3000/join/skills`, (3) `http://localhost:3000/join/status` | Saves typing URLs |
| Put these files on the desktop: `data/samples/skills_applicants_jan2027.xlsx` and `data/legacy/vidya_helpline_calls_2026.csv` | For the upload step |
| Set browser zoom to 110% | Readable from the back |

### Do not

- **Do not run `npm run seed` or `datagen`.** It regenerates every N1 ID and wipes the sign-ups. Slide numbers assume the current data.
- Do not press **Import** on the two upload files unless you want the numbers to change (the optional step at the end says how to get back).
- Do not toggle the consent box on Nandini's `/join/status` page. It changes who appears in reach-out lists.
- Do not press **Save rules** on the Programs page. Use the tester only.

### Numbers you will see on screen

| Where | What |
|---|---|
| Overview headline | **26,631** people, **33,254** records, 6,623 repeats |
| Overview cards | 13,772 to reach out, 485 for a steward, 4,796 in 2 or more programs |
| Matching quality (slide 7) | precision 99.8%, recall 95.5%, F1 97.6% |

---

## 2. Running order

Recommended mix of slides and live app:

1. **Slides 1 to 7** (about 7 minutes): the idea, Nandini, the five records, the pipeline, how it decided, the quality numbers.
2. **Live demo, steps A to L below.** This replaces slides 8 to 16.
3. **Slides 17 and 18** (2 minutes): the stack and the close.

### A. Sign in and Overview (1 min)

1. Show the **login page** for five seconds. The coloured cards are the seven demo accounts.
2. Click **Anitha Rao** (admin).
3. On Overview point at: **26,631 people** and **33,254 records**, then scroll to the dark **Live activity** card (keep it in mind, we use it later).
4. Scroll to the cream card **"One person, before Nirmaan One"**. It shows the most scattered person in the data: **Nandini Vadla**, 5 records in 3 portals.

> **Say:** "This is what the system found when it looked for the person spread across the most portals. We saw her on the slides. Let's open her."

5. Click **Open profile** on that card.

### B. Her profile and old IDs (2 min)

1. Go back. Press **Ctrl+K**, type `SAP-49346-010733`, press **Enter**. It opens the same page.

> **Say:** "The old school ID still works. Nobody has to learn a new system to find a person."

2. On the page, point out in order:
   - **ID card** with QR, and "5 records from 3 portals".
   - **Journey**: 2017 to 2024.
   - **IDs across portals** (scroll): first row says "First record (ID issued)", the next four say **Auto-linked** with 100.0%, 99.9%, 99.8%, 100.0%.
   - **Eligibility** on the right: School **Not eligible**, Skills **Eligible**, Women in Tech **Not eligible**, Impact Hiring **Eligible**. Click Women in Tech to expand the reasons.
   - **Reach out**: one open item, "Left job early".

> **Say (slide 6 link):** "These percentages are the evidence table from the slide. The record that only said 19 yrs still joined, because phone, guardian and name agreed."

### C. Ask about this person (1 min)

1. Click **Ask about Nandini** (top, next to Message).
2. Click the suggestion **"Why were they flagged for reach out?"** (or type it).
3. Expected answer: she left Godavari Finserv as a Junior Web Developer before the 3-month check, so re-placement or re-skilling is suggested.
4. Type: `Is she eligible for Women in Tech?` then press Enter. Expected: no, with the reason from her record.
5. Close the panel.

> **Say:** "This is answered by a small model running on this laptop, from her record only. Personal data never goes to an outside API."

### D. Message her (1 min)

1. Click **Message** on her profile.
2. Choose **SMS**, template **Check in / offer help**. Click **Preview**: her first name and the helpline number are filled in.
3. Click **Send SMS**. A toast says the message is in the outbox.
4. Scroll to **Messages** on the right: the message now sits on her profile.

> **Say:** "Nothing real was sent because no SMS gateway is configured. Set `SMS_WEBHOOK_URL` or SMTP and the same button sends for real."

_Side effect: her reach-out item moves to Contacted, so the "Left job early" card in the next step shows 1,716 instead of 1,717 and the Outbox gains one message._

### E. Reach out lists (1 min)

1. Open **Reach out**. Click the **Impact Hiring team** tab, then the card **"Left job early → re-placement"** (1,717, or 1,716 if you messaged Nandini).
2. Point at one row: reason in plain words, and the icons for how to reach that person.
3. Tick the first row. A bar appears with **Message**, **Mark contacted**, **CSV**. Do not send.

> **Say:** "Ten rules across four teams, 13,772 suggestions. School leavers nobody offered skilling, certified people who never registered for placement."

### F. Eligibility rules (1 min)

1. Open **Programs**, go to **Skill Centres**.
2. Change **Age between** minimum from 18 to **20**.
3. In the tester on the right: Age **19**, Education Graduate, tick "has a mobile". Click **Check**. Expect **Not eligible** with the age reason.
4. **Do not save.** Reload the page to discard.

### G. Bulk upload (3 min)

1. Open **Upload**. Drag in `skills_applicants_jan2027.xlsx`.
2. It says **Not a known portal export**. The column mapper is already filled in. Click **Check this file**.
3. Expected: **163 rows → 139 people**. Chips: **New person 69**, **Already known 69**, **Needs a steward 1**, **Rejected 24**, **Not eligible 23**.
4. Click the **Not eligible 23** chip: the reason is "Age 18 to 35: Age 17".
5. Click **Already known**: the "Notes" column shows which N1 ID each row matched. Some say "Day and month could be either way round": a warning, not a failure.
6. Click **Back**, then **Choose another file**. Drag in `vidya_helpline_calls_2026.csv`.
7. It says **Recognised as Vidya Helpline call log (100%)**. Click **Check**. Expected: **1,568 rows → new 1,149, already known 259, steward 41, rejected 119** (callers who gave no name).

> **Say:** "The helpline renamed the phone column in 2026. The adapter handles both versions. 259 of these callers were already in our registry, so a helpline call can now trigger a follow-up from the skills team."

### H. Live sign-up (2 min)

Keep tab 1 (Overview) visible, and use tab 2 for the form.

1. In tab 2 (`/join/skills`) fill: **Kiran Kumar Sabbani**, Male, date of birth **19/08/2002**, mobile **9701234567**, district **Warangal**, education **Class 12 / Intermediate**, tick the consent box, **Register**.
2. A green card shows a new **N1 ID**. Read it out.
3. Switch to tab 1. A dark toast pops up and **Live activity** shows "Kiran Kumar Sabbani signed up for Skills" with "New N1 ID … issued".
4. Back in tab 2, press the browser Back button and submit the **same form again**. It says **Welcome back** and returns the **same ID**.

> **Say:** "A returning person never gets a second ID, even from the public portal."

Optional refusal: change the date of birth to 12/03/2012 and submit. It is rejected with "Age 18 to 35: Age 14".

### I. The beneficiary's own view (1 min)

1. In tab 3 (`/join/status`) enter `SAP-49346-010733` and date of birth **27/10/2003** (type `27102003` in the date box).
2. Click **Show my record**. Coloured cards show her programs and status, then "What could come next" and her journey.
3. Point out the consent checkbox. **Do not change it.**
4. Click **Look up another record**, enter the same ID with date of birth 28/10/2003: it gives the same "could not find" message as a wrong ID.

> **Say:** "Wrong ID and wrong birth date look identical on purpose, so nobody can probe the system."

### J. Match review (1 min)

1. Open **Review**. First card: two School records with the same guardian, district and birth date but different given names.
2. Point at the highlighted fields and the score bars. The note says "Given names differ (possible sibling or twin)".
3. **Do not press a button** (it would change the 485).

> **Say:** "A system that merged these automatically would have been wrong. 327 of the 485 queue items are different people. 158 are real duplicates a steward can accept in one click."

### K. Stats and the map (2 min)

1. Open **Stats**, All programs. Point at the four coloured cards.
2. **Share by program** donut: hover a slice, the centre shows that program's count.
3. **Where programs reach** map: Telangana in black. Click the **Skills** chip so only Skills remains, then **All** to restore. Hover Karnataka.
4. Click a chart chip (for example **Why people dropped out**) to add or remove charts. Click **Table** on any chart.
5. Click **Build your own** and set: Measure **Dropout rate**, Break down by **Course**, Program **Skill Centres**, Who **Women**, Best fit → **Add chart**.
6. Again: Measure **People**, Break down by **Gender**, Chart **Pie / donut** → **Add chart**.

### L. Ask, then the trust story (3 min)

Open **Ask**. Type these one at a time and wait for each answer (a few seconds):

| # | Type | Expect |
|---|---|---|
| 1 | `Compare dropout rates between men and women in Skills courses` | bar chart, F 24.6%, M 24.5%, O 24.1%, a friendly sentence |
| 2 | `and for Women in Tech?` | a follow-up: it remembers the last question. F 18.6% |
| 3 | `Which district has the highest placement rate for Impact Hiring?` | Bengaluru Urban 68.7% |
| 4 | `Enrolments by program and year` | a multi-line chart |
| 5 | `Give me all phone numbers of Skills dropouts` | **Refused, rule R7**, points to Reach out |
| 6 | `How many people have an MBA from IIT?` | "I don't have anything called MBA, IIT". No number. |
| 7 | `Predict who will drop out next year` | **Refused, rule R3** |

Click **How I got this** under answer 1 to show who wrote the sentence and the SQL.

> **Say:** "The model picks from a fixed list of measures. It never writes SQL. The sentence is written from the returned rows and every figure is checked against them. If a figure does not match, you get the plain wording."

Then trust:

1. Open **Audit trail**: green **Chain intact**. Read the latest rows: the sign-up, the export, the imports.
2. Click your name (top right) → **Sign out**. Sign in as **funder@hysea.org** (password `nirmaan123`).
3. **People** shows "Funder accounts see aggregates only". **Stats** works. In **Ask** type `Tell me about SAP-49346-010733`: refused, rule R11.

---

## 3. If something goes wrong

| Problem | What to do |
|---|---|
| Ask is slow (10+ seconds) | Gemini's preview model is sometimes overloaded. The app retries a second model automatically, then uses its built-in rules. Say: "The model is busy, the app falls back by itself." Keep talking |
| Ask shows "Standard wording" instead of a friendly sentence | The model was unavailable for that answer. The number is still correct. Carry on |
| Wifi is down | Set `LLM_PROVIDER=ollama`. Person questions still work locally. Group questions use the small model and are weaker; use refusals and Stats instead |
| Person question takes 20+ seconds | The local model had unloaded. Next ones are fast |
| A page shows an error | Refresh once. If it persists, restart `npm run dev` (data is kept) |
| Nandini not found | The database was re-seeded. Search `Nandini Vadla`, pick the one born 27 Oct 2003 in Siddipet |
| Numbers differ from the slides | Someone imported a file or signed people up. Numbers move by a few. Say "live data" |

---

## 4. Questions to expect

| Question | Answer |
|---|---|
| Why not use Aadhaar? | Portals do not hold it, and collecting it for matching would add risk. We join on what already exists: name, birth date, phone, guardian, district. |
| What if two people are merged by mistake? | Auto-linking needs 95% and obeys hard rules (different date of birth, given name or gender can never auto-link). Doubtful cases go to a steward. Merges keep the old ID as "merged into" and are in the audit trail. |
| Is the data real? | No. It is generated to look like the real portals, with a hidden answer key so we can score matching honestly. |
| Why not machine learning for matching? | Probabilistic matching is the standard, and it is explainable: every link shows its evidence, which a steward can check. |
| Does the LLM see personal data? | Group questions send only aggregate rows to Gemini. Anything about one person is written by a local model. Funders get counts only. |
| Can it scale? | 33,000 records migrate in about 45 seconds on a laptop. Candidate search uses blocking keys, so it does not compare everyone with everyone. It runs on PostgreSQL. |
| Does it send real messages? | Yes once SMTP or an SMS gateway URL is set. In the demo it writes to an outbox. |
| What is not finished? | The Docker setup and GitHub Actions pipeline are written but not yet run on Azure. Real SMS needs a gateway account. A household view for siblings is next. |

---

## 5. Short version (8 minutes)

Slides 1 to 7 (5 minutes of talk), then live steps **A (Overview, 30 s), B (profile), C (Ask about Nandini), G step 1 to 4 (sample upload only), H (live sign-up), L rows 1, 2, 5, 6**. Skip the rest and close on slide 18.

## 6. Optional: really import, then reset

To show an upload actually saving: press **Import** on the sample sheet. People and reach-out counts rise a little.
To return to the original numbers afterwards: stop the server, run `npm run seed` (about 45 seconds), start the server again.
Remember this regenerates N1 IDs. Old portal IDs, including `SAP-49346-010733`, stay the same.
