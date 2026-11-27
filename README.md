# Panta Mitra (పంట మిత్ర) — Round 2 prototype

A voice-first crop-damage reporting prototype for Telugu-, English- and Hindi-speaking farmers. A farmer speaks or types a report, checks extracted details, confirms submission and receives a reference number. An officer can review reports and update their status.

## Run with Docker (submission requirement)

```bash
docker compose up --build
```

Open **http://localhost:3000**. Officer dashboard: **http://localhost:3000/officer.html**. Stop with `Ctrl+C`; use `docker compose down` to stop and remove the container (the named data volume remains unless explicitly removed).

## Run locally

Requires Node.js 20 or newer. No npm install and no API keys are needed.

```bash
npm start
# open http://localhost:3000
```

Run the phrase extraction tests (includes English, Telugu, Hindi and mixed-format examples):

```bash
npm test
```

## Development workflow with Wispr Flow

Wispr Flow can be used by the developer to dictate prompts, notes and code-editing instructions while building the project. It is not required to run Panta Mitra and is not the farmer-facing speech-recognition engine. Farmer voice input remains in the web app through browser speech recognition, with typed input as a fallback.

## Main flow

1. Choose Telugu, English or Hindi.
2. Speak using the browser microphone or type a report.
3. The local phrase extractor suggests crop, affected acres and damage type.
4. Farmer reviews/corrects the fields and may add incident date, village and district.
5. Submit; the server stores the report and returns a PM reference.
6. Officer opens `/officer.html`, searches/filters reports and updates status.

## Offline behavior and limitations

- The service worker caches the app shell. Reports submitted while offline are queued in browser local storage and retried when the browser comes online. Each queued report carries a local idempotency ID so a retry does not create duplicate server records.
- Keep the same browser profile and do not clear site data before queued reports sync. A reference number is assigned only after the server receives a queued report.
- Browser speech recognition availability varies by browser, device and network. The app provides a text-entry fallback. Browser speech recognition is **not guaranteed to work fully offline**.
- Extraction is a lightweight phrase-matching baseline, not a trained AI model. Farmer confirmation is required; unknown fields remain editable.
- The app is a hackathon demonstration. It does not send reports to government systems, agriculture officers, SMS or WhatsApp. The officer dashboard reads the prototype server's local data store. Incident date is left for the farmer to enter rather than silently assuming today.
- The server uses a JSON file in the Docker named volume (`/app/data`) for demo persistence. It is not a production database and has no authentication or role-based access control. Do not enter sensitive personal information.

## Submission checks

- Keep this repository public for evaluator access.
- `docker-compose.yml` publishes port 3000 and starts the app with one command.
- App starts without `.env` or secrets; `.env.example` is included.
- The project includes original frontend, backend, offline queue, officer workflow and tests. Review the final GitHub repository and test it from a clean clone before submitting.


## Latest update: Telugu severity and location consistency

- Expanded Telugu phrases for complete crop loss (including `నాశనమైంది` and `నాశనం అయిపోయింది`).
- Added a small, explicit Vinukonda–Palnadu location consistency hint.
- If Vinukonda is paired with Krishna or Guntur, the farmer sees a warning and must confirm before submitting; the app does not silently overwrite their entry.
- The officer dashboard displays any location warning attached to a submitted report.
- This is a limited demonstration lookup, not a complete or authoritative village/district database. Unknown combinations are not automatically validated.

Run checks with `npm.cmd test` and start with `npm.cmd start`.

Location hint source for Vinukonda mandal: Palnadu District official mandals page — https://palnadu.ap.gov.in/subdivision-blocks/ and village/panchayat directory — https://palnadu.ap.gov.in/village-panchayats/. The hint covers only this tested example.
