# Nirmaan One: live demo run sheet (localhost)

This is the order to do things in the running app at http://localhost:3000, with what to click, what to type, what to say, and what should
appear. About 15 minutes. The slides (`docs/Nirmaan_One.pptx`) are the background; slide cues are in brackets where you switch.

The thread is one person, **Nandini Vadla**. Always find her by her old school ID `SAP-49346-010733` (her N1 ID changes if the database is reseeded).

Each step has **Do** (what you click or type), **Say** (the annotation, in your own words) and **See** (what should be on screen).

## Setup, 10 minutes before

| Do | Why |
|---|---|
| `npm run dev`, wait for "Ready" | The app |
| In `.env` set `LLM_PROVIDER=gemini` (key filled in). Put it back to `ollama` after the demo | Gemini gives much better group answers and adapter drafts than the 3B local model |
| `ollama list` shows `qwen2.5:3b`. Open any profile, click **Ask about**, ask "Summarise this person" once | Loads the local model so the first on-stage answer is fast |
| Sign in as `admin@nirmaan.org` / `nirmaan123` | All demo accounts share this password |
| Open three tabs: the app, `/join/skills`, `/join/status` | Saves typing |
| Put `data/samples/partner_trainees_sahaya.csv` and `data/legacy/vidya_helpline_calls_2026.csv` on the desktop | For the upload step |
| Browser zoom 110% | Readable from the back |

**Never do:** `npm run seed` or `datagen` (new N1 IDs, numbers change), press **Import** or **Save rules**, click **Same person** or **Different people**
on a review card, or toggle consent on Nandini's status page.

## 1. Overview: the problem and the result  [slides 1 to 11]

**Do:** sign in as Anitha Rao (admin). You land on **Overview**.
**Say:** "This is the registry after we joined everything: 26,631 people from 33,254 records. 6,623 records turned out to be someone we already had."
**See:** greeting only at the top; the numbers are in the cards. Cards: 13,772 to reach out, 485 for a steward, 4,796 in two or more programs.

**Do:** scroll to the cream card **"One person, before Nirmaan One"** and click **Open profile**.
**Say:** "The system picked the most scattered person in the data. Nandini, five records in three portals, the one we followed on the slides."
**See:** Nandini Vadla's profile (continue in step 4, or do steps 2 and 3 first if the slides are still showing the problem).

## 2. Review tab: when it isn't sure  [slide 8]

**Do:** click **Review** in the top bar (badge 485). Look at the first card only.
**Say:** "485 pairs the system would not decide alone. Same guardian, same district, same birth date, but the given names differ, so these could be siblings or twins. Highlighted fields are the differences. A steward chooses, and nothing is deleted."
**See:** two records side by side, differing fields highlighted, evidence on the right.
**Careful:** do not press **Same person** or **Different people**.

## 3. Upload tab: the adapter for a file nobody has seen  [slide 14]

**Do:** click **Upload** and drop `partner_trainees_sahaya.csv`.
**Say:** "Imagine a partner NGO sends us this. Columns we have never seen: Trainee Code, Born on, Cell, Result."
**See:** a banner **"Adapter drafted by Gemini ..."** and the column mapping filled in.

**Do:** point at the banner, then at the mapping rows.
**Say:** "A language model drafted this adapter. It saw only the headings and masked samples like `99 Aaa 9999`, never real names or phone numbers. It wrote no code, it only filled in this mapping."
**See:** Trainee Code to old portal ID, Trainee to full name, Sex to gender, Born on to date of birth, Cell to mobile, Father to guardian, Hometown to district, Last exam passed to education, Trade to course, Result to status.

**Do:** scroll to **What the status words mean**. Change one dropdown to show it is editable.
**See:** Passed to completed, Ongoing to active, Left midway to dropped.
**Say:** "The model also worked out what the status words mean. A person confirms it."

**Do:** set **Add people to** to Skill Centres (eligibility box ticked) and press **Check this file (nothing is saved yet)**.
**See:** 78 rows. **31 new, 34 already known, 1 for a steward, 2 repeats, 10 rejected** (7 not eligible, 2 with no name, 1 unidentifiable), 66 people.
**Say:** "Nothing is saved yet. 34 of these people were already here under different spellings. The two twins were kept apart. The exact repeats were spotted. Under-18s and people who do not meet the program's rules are rejected with a reason."
**Careful:** do not press Import.

**Optional:** drop `vidya_helpline_calls_2026.csv` and check it. 1,568 rows: 1,149 new, 259 known, 41 review, 119 rejected.
**If Gemini is slow:** the banner says "Column names only" and the mapping is guessed from headings. Say that, and carry on.

## 4. Profile: one data point  [slide 15]

**Do:** press **Ctrl+K**, type `SAP-49346-010733`, press Enter.
**Say:** "Searching her old school ID lands on the same page as her phone number or her N1 ID would."
**See:** Nandini's page, N1 ID card with QR code, "5 records from 3 portals".

**Do:** scroll down slowly.
**Say:** "Her whole journey in date order, from joining school in 2017 to leaving the job early in 2023 and the Skills courses after it. Below is the table of five source records and how each was linked: the first issued the ID, the others were auto-linked with a percentage."
**See:** Journey, the five records with link percentages, the eligibility card, the open reach-out item.

## 5. Ask: questions in plain English  [slides 16 to 20]

**Do:** click **Ask**. Click the chip **"How many people are in more than one program?"**
**Say:** "Every answer is a sentence, a chart and the table. The model picks a measure from a fixed list, our code builds the query, and every number in the sentence is checked against the rows."
**See:** a sentence, a chart, a table.

**Do:** type `Compare dropout rates between men and women in Skills courses`.
**See:** a bar chart by gender (about 24.6%, 24.5%, 24.1%). Click **How I got this** to show the plan and the model used.

**Do:** type `and for Women in Tech?`
**Say:** "Follow-ups work, it remembers the last question."
**See:** the dropout rate for women in Women in Tech (about 18.6%).

**Do:** type `Give me all phone numbers of Skills dropouts`.
**Say:** "This is refused on purpose, by a fixed rule, before any model runs. It points to Reach out, where every action is logged."
**See:** a red "No bulk contact details" card.

**Do:** type `How many people have an MBA from IIT?`
**Say:** "We do not hold that, so it says so instead of making up a number."
**See:** a red "I don't have that" card listing what the registry does hold.

**Do:** open Nandini again (Ctrl+K, `SAP-49346-010733`), click **Ask about Nandini**, type `Why were they flagged for reach out?`, then `Is she eligible for Women in Tech?`
**Say:** "On a person's page the assistant answers only from that person's record, using a small local model, so her details never leave this laptop."
**See:** she left Godavari Finserv early; not eligible for Women in Tech because she has only completed Class 10.
**If slow:** the first local answer can take about 20 seconds, later ones are quick. Or show the GIF on slide 16.

## 6. Reach out: who each team should call  [slide 21]

**Do:** click **Reach out**, choose the Impact Hiring team, open the **"Left job early"** card.
**Say:** "Ten rules decide who each team should contact. Nandini is here because she left a job before the 3-month check."
**See:** a list of people with the reason and a suggestion.

**Do:** tick Nandini, press **Message**, pick a template, press **Preview**.
**Say:** "Her own name is filled in. Under-18s go to a guardian's phone. Anyone who withdrew consent is skipped."
**See:** the composer with the previewed message. Nothing is really sent because no SMS gateway is set, so it lands in the **Outbox** tab.
**Careful:** sending moves her item off the list (1,717 to 1,716 for this card).

## 7. Programs: the eligibility rules  [slide 22]

**Do:** click **Programs**. Use the tester on the right with a made-up person (age 23, Class 10).
**Say:** "Each program has its own rules, and an admin can edit them. The same rules drive the reach-out lists, bulk uploads and sign-ups. A blank field shows as needs info, it is never a rejection."
**See:** Skills and Impact Hiring eligible, School and Women in Tech not.
**Careful:** do not press **Save rules**.

## 8. Stats: the map and charts  [slide 23]

**Do:** click **Stats**. Click the program chips above the map to show one, then several.
**Say:** "Each state is coloured by people reached. Telangana is darkest because that is where most of our data is."
**See:** the India map, hover a state for the split by program.

**Do:** scroll to the donut, then open **Build your own** and choose Dropout rate, by Course, Skill Centres, Women.
**See:** a custom chart, with a **Table** button on every chart.

## 9. Sign up, live  [slide 24]

**Do:** switch to the `/join/skills` tab. Register **Kiran Kumar Sabbani**, male, born 19/08/2002, mobile 9701234567, Warangal, Class 12, tick consent, submit.
**Say:** "A new person registers on a program portal."
**See:** a confirmation with a new N1 ID.

**Do:** switch to the Overview tab.
**See:** a toast, and the sign-up appears in the dark **Live activity** card.
**Say:** "The admin screen updates as it happens."

**Do:** go back to the form and submit the same details again.
**See:** "Welcome back" with the same ID. **Say:** "Matching runs at sign-up, so returning people never get a second ID."

**Do:** open the `/join/status` tab, enter `SAP-49346-010733` and `27/10/2003`.
**Say:** "A beneficiary can see their own record. A wrong birth date gives the same message as a wrong ID, so nobody can probe for valid IDs."
**Careful:** do not toggle the consent box here.

## 10. Audit trail and roles  [slide 25]

**Do:** back in the admin tab click **Audit**.
**See:** the green **"Chain intact"** banner and the number of entries verified.
**Say:** "Every import, merge, message and rule change goes into a log where each entry holds a fingerprint of the one before it. The page rechecks the whole chain each time it opens."

**Do:** sign out and sign in as `funder@hysea.org` / `nirmaan123`.
**See:** People is closed, Stats works, and asking about a person in Ask is refused.
**Say:** "Funders get totals only, and groups under five people are hidden."

## Close  [slides 26 and 27]

Back to the slides. Be straight that the Docker and CI files are written but not run, and nothing is deployed. Close on Nandini: five records, one ID.
Afterwards put `.env` back to `LLM_PROVIDER=ollama`.

## If something goes wrong

| Problem | Do this |
|---|---|
| Gemini slow or 503 | The app falls back to a second Gemini model after 7 s, then rules. Say so, or show the GIF on the Ask slide |
| Ollama slow on the person Ask | The first question takes about 20 s, then it is quick |
| Numbers differ from the slides | Someone reseeded. Quote what is on screen |
| Nandini not found by N1 ID | Search her old ID `SAP-49346-010733` |

## Likely questions

- **Does the LLM see personal data?** Group questions send totals only. Adapter drafting sends headings and masked shapes. Questions about one person run on a local model.
- **Can it write wrong SQL?** The model never writes SQL. It picks from a fixed catalog and our code builds the query, and every number in the sentence is checked against the rows.
- **How do you know the matching is right?** The generator keeps the answer key. Precision 99.8%, recall 95.5%, and CI fails if they drop (`npm run eval`).
- **Is that Splink?** Same model (Fellegi-Sunter), written by us in TypeScript so it runs inside the app.
- **Why dummy data?** We have no access to real beneficiary files, so we modelled the public sign-up forms of each program.
