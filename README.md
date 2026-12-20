# Toothcraft Analytics for Grafana

**Can AI find the steps where students struggle?** This project watches how dental students use
**Toothcraft**, a step-by-step soap-carving tutorial website, and shows in **Grafana** where
students get stuck. A rule finds the problem steps, and Claude explains in plain words how to
make those steps easier.

Developed by Said Rustamov.

> 🎥 **Video demo:** _YouTube link coming soon_ <!-- TODO: put the YouTube link here -->

![The Toothcraft Analytics dashboard in Grafana](docs/images/01-dashboard.jpg)

This is the main README for the whole project. The project has three parts:

| Part                                 | What it is                                                                                                        | Where                                                                                          |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| **"Where students get stuck" panel** | My Grafana **panel plugin**: problem steps, AI advice, PDF report, Live badge                                     | this repository                                                                                |
| **Toothcraft data source**           | My Grafana **data source plugin**: reads the usage numbers, live updates, alerts, dashboard                       | [toothcraft-grafana-datasource](https://github.com/SaidR011/toothcraft-grafana-datasource)     |
| **Toothcraft website**               | The tutorial site (Turkish and English) plus its small API: `/api/track`, `/api/stats`, `/api/advice`, admin area | [toothcraftx.vercel.app](https://toothcraftx.vercel.app) (source code in a private repository) |

## Contents

- [What the project does, in simple words](#what-the-project-does-in-simple-words)
- [Architecture](#architecture)
- [A tour in screenshots](#a-tour-in-screenshots)
- [Install and run](#install-and-run)
- [Security and privacy](#security-and-privacy)
- [Research: can AI find the steps where students struggle?](#research-can-ai-find-the-steps-where-students-struggle)
- [Bonuses I claim](#bonuses-i-claim)
- [The panel in detail](#the-panel-in-detail)
- [Development and tests](#development-and-tests)

## What the project does, in simple words

1. A student opens a tooth on the Toothcraft website and carves it from soap, step by step
   (for example _draw_, _proximal cut_, _occlusal_, _polish_).
2. The website sends tiny, anonymous notes: "a student opened step 4", "a student finished
   step 4", "a student left during step 5". There are no names, emails or IP addresses.
3. My **data source plugin** brings these numbers into Grafana. My **panel plugin** shows every
   step of a tooth as a row: how many finished it, how many quit, and how long it took.
4. Steps that are clearly worse than the rest of that tooth are **highlighted** ("problem
   steps").
5. With one click, **Claude** reads only the numbers and suggests in plain words how to improve
   those steps. A **PDF report** with the table and the advice can be downloaded.
6. Everything updates **live**, a few seconds after a student does something. **Grafana alerts**
   fire when too many students quit a step.
7. The numbers are **private**: only Grafana (with a secret token) and the signed-in admin
   (password and authenticator app) can read them.

## Architecture

```mermaid
flowchart TB
  subgraph student["Student's browser"]
    site["Toothcraft website<br/>Turkish / English"]
  end

  subgraph vercel["Toothcraft API (Vercel)"]
    track["/api/track<br/>saves events"]
    stats["/api/stats<br/>sums them up<br/>(token or admin only)"]
    advice["/api/advice<br/>limits + saved answers"]
    admin["Admin area<br/>password + 2FA"]
  end

  db[("Postgres<br/>(Neon)")]
  claude["Claude Haiku<br/>(Anthropic)"]

  subgraph grafana["Grafana 13 (docker compose)"]
    ds["Toothcraft data source<br/>(my plugin)"]
    panel["Where students get stuck<br/>(my panel plugin)"]
    others["Stat, time series,<br/>bar chart, table panels"]
    glive["Grafana Live<br/>(WebSocket)"]
    infinity["Infinity data source"]
    rules["Alert rules"]
    alertpanels["Alert list panels"]
  end

  bridge["Live bridge<br/>(docker compose)"]
  alertlog["alert-log<br/>(docker compose)"]
  lmstudio["LM Studio<br/>(optional, local)"]

  site -- "anonymous events" --> track --> db
  db --> stats
  stats -- "JSON, Bearer token<br/>added by Grafana" --> ds
  ds --> panel
  ds --> others
  panel -- "step numbers only" --> advice --> claude
  panel -. "optional" .-> lmstudio
  db -- "LISTEN / NOTIFY" --> bridge -- "push" --> glive -- "new events" --> ds
  stats -- "same token" --> infinity --> rules
  rules --> alertpanels
  rules -- "notifications" --> alertlog
  admin -- "key numbers" --> stats
```

How the pieces talk to each other:

- **Toothcraft site → `/api/track` → Postgres.** The site sends anonymous step events, and the
  API saves them in a Neon Postgres database.
- **`/api/stats` → my data source → my panel.** `/api/stats` adds up the events (per step:
  started, finished, quit, average time). My data source asks for them through Grafana's data
  proxy, which adds the secret token on the server. Then it turns the answer into Grafana data
  frames for my panel and the standard panels.
- **My panel → `/api/advice` → Claude.** The panel sends one tooth's step numbers. The website
  asks Claude Haiku and sends back plain-language advice. The Anthropic key never leaves the
  website's server. LM Studio on your own computer can be used instead.
- **Live bridge → Grafana Live.** After saving events, `/api/track` sends a Postgres
  notification. The small bridge service listens for it and pushes it to Grafana Live, which
  reaches open dashboards over a **WebSocket**. The data source then reads the numbers again, so
  panels change within a few seconds.
- **Infinity data source → alerts.** Grafana checks alert rules on its server, but my data source
  runs in the browser. So the alert rules read the same `/api/stats` through Grafana's official
  **Infinity** data source, with the same token. Alerts appear in two dashboard panels and in the
  `alert-log` service (e-mail is optional).

## A tour in screenshots

All screenshots were taken from the running Grafana and the live website. None of them show a
password, token, QR secret or backup code.

### The dashboard

Stat panels for the totals, the two **alert panels**, my **"Where students get stuck"** panel,
and below them (not in the picture) events over time, students per tooth and the step funnel.

![Dashboard](docs/images/01-dashboard.jpg)

### Problem steps (my panel)

One row per step: finish rate, quit rate and average time, with a mark for the tooth's average.
Problem steps are highlighted in orange, with the reason (**Quits** or **Slow**). Hover a step
for its numbers; click it for a detail view. "Developed by Said Rustamov" stays at the bottom at
every panel size.

![Where students get stuck panel](docs/images/02-problem-steps.jpg)

### AI advice

Claude gets only the step numbers. It names the steps to fix and how, and it says which AI
answered. It also warns when the evidence is thin ("Eleven students is a small group").

![AI advice from Claude](docs/images/03-ai-advice.png)

### Live badge

**Live** means the panel updates by itself a few seconds after a student opens or finishes a
step (Grafana Live). The dot pulses when new numbers arrive.

![Live badge with its explanation](docs/images/04-live-badge.png)

### The data source page

The API address, the **Stats token** (stored encrypted, only shown as "configured"), the live
updates switch, and the credit.

![Toothcraft data source configuration page](docs/images/05-datasource-config.png)

### Alerts

**Alert rules** shows every rule (_Firing_ or _Normal_). **Firing now** shows which tooth and step
is alerting. The same alerts are printed by the `alert-log` service, for example:

```text
2026-12-20 09:04:46 ALERT: Students quit a step - mandibular-second-premolar, step "occlusal": 33.3% of students quit (9 started it). The limit is 25%.
```

![Alert panels](docs/images/06-alerts.png)

### PDF report

**Export report** makes a PDF in the browser with the step table, the problem steps and why, the
AI advice, and "Developed by Said Rustamov" on every page.
[Example PDF](docs/example-report.pdf) (page 1 below).

![First page of the PDF report](docs/images/07-pdf-report.png)

### The Toothcraft website (Turkish and English)

| Turkish                                              | English                                              |
| ---------------------------------------------------- | ---------------------------------------------------- |
| ![Toothcraft in Turkish](docs/images/08-site-tr.jpg) | ![Toothcraft in English](docs/images/09-site-en.jpg) |

### Admin area with two-step sign-in (2FA)

At `toothcraftx.vercel.app/#/admin`: email and password, then a 6-digit code from an
authenticator app. The first sign-in shows a QR code to scan (blurred here) and 10 one-time
backup codes (never shown here).

| Sign in                                            | Turn on 2FA (QR blurred)                                                  | Code from the app                                   |
| -------------------------------------------------- | ------------------------------------------------------------------------- | --------------------------------------------------- |
| ![Admin sign-in](docs/images/10-admin-sign-in.png) | ![2FA setup with the QR code blurred](docs/images/11-admin-2fa-setup.png) | ![2FA code step](docs/images/12-admin-2fa-code.png) |

After signing in, the admin sees the key numbers. This picture is from a local test copy with
made-up demo data and a throwaway test account:

![Admin key numbers](docs/images/13-admin-numbers.jpg)

### `/api/stats` is locked

Without the token or an admin sign-in, the API refuses:

![/api/stats answers 401](docs/images/14-stats-locked.png)

```text
$ curl -i https://toothcraftx.vercel.app/api/stats
HTTP/2 401
www-authenticate: Bearer realm="toothcraft-stats"
{"error":"Sign in to the admin area, or send the stats token (Authorization: Bearer <token>)."}
```

## Install and run

### What you need

- [Node.js](https://nodejs.org/) 24 and npm
- [Docker Desktop](https://www.docker.com/products/docker-desktop/) (Grafana runs in Docker)
- Git
- Optional: [LM Studio](https://lmstudio.ai/), if you want local AI instead of Claude

### 1. Get and build both plugins

The two repositories must sit **next to each other**, with these folder names (the data
source's `docker-compose.yaml` loads the panel from `../saidrustamov-toothcraftanalytics-panel/dist`).

```bash
git clone https://github.com/SaidR011/toothcraft-grafana-plugin.git saidrustamov-toothcraftanalytics-panel
git clone https://github.com/SaidR011/toothcraft-grafana-datasource.git saidrustamov-toothcraft-datasource
```

```bash
cd saidrustamov-toothcraftanalytics-panel && npm install && npm run build && cd ..
```

```bash
cd saidrustamov-toothcraft-datasource && npm install && npm run build
```

### 2. Put the secret values in `.env`

In the `saidrustamov-toothcraft-datasource` folder, make a file named **`.env`**. It is
git-ignored: never commit it and never share it.

```bash
# Needed: the token for the Toothcraft stats API (same value as STATS_TOKEN on the website)
TOOTHCRAFT_STATS_TOKEN=<the stats token>

# For live updates: the website's Postgres address (the bridge only listens, it never writes)
DATABASE_URL=<postgres://... address of the Toothcraft database>

# Optional: alert e-mails (see the data source README, "Alerts by e-mail")
# GF_SMTP_ENABLED=true
# GF_SMTP_HOST=<smtp server:port>
# GF_SMTP_USER=<user>
# GF_SMTP_PASSWORD=<app password>
# GF_SMTP_FROM_ADDRESS=<sender address>
```

| Value                    | Needed for            | Without it                                                          |
| ------------------------ | --------------------- | ------------------------------------------------------------------- |
| `TOOTHCRAFT_STATS_TOKEN` | all panels and alerts | panels say "The Toothcraft API needs the stats token"               |
| `DATABASE_URL`           | live updates          | everything works, the badge says **Not live** and you click refresh |
| `GF_SMTP_*`              | alert e-mails         | alerts still show on the dashboard and in `alert-log`               |

To make a new random token (then set the **same** value as `STATS_TOKEN` on the website):

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

### 3. Start Grafana

```bash
docker compose up -d
```

Open <http://localhost:3000> and go to **Dashboards → Toothcraft Analytics**. Locally you are
signed in automatically (the user `admin` / password `admin` also works). Docker compose starts
three services: Grafana, the live bridge (`live`) and the alert printer (`alert-log`). It
installs the Infinity plugin by itself and loads both of my plugins, the data sources, the
dashboard and the alert rules from the `provisioning/` folder.

- See alerts as they fire: `docker compose logs -f alert-log`
- Stop everything: `docker compose down`
- After changing a `plugin.json`, restart Grafana: `docker compose restart grafana`

### Import the dashboard into another Grafana

The dashboard is also exported in this repository:
[`dashboards/toothcraft-analytics.json`](dashboards/toothcraft-analytics.json). In Grafana:
**Dashboards → New → Import**, upload the file and pick your **Toothcraft** data source. Keep the
dashboard id `toothcraft-overview`: the alert rules point to it.

### LM Studio (optional)

Claude is the default AI. To use a model on your own computer instead:

1. In LM Studio, download and load a chat model.
2. Start the local server with CORS on: `lms server start --port 1234 --cors`
3. In the panel's options, set **AI** to **LM Studio** (URL `http://localhost:1234`).

With CORS on, any website you visit could use your local model, so stop the server afterwards.

### The website's own settings (for the site owner)

The website runs on Vercel. Its settings are Vercel environment variables, never in code:

| Variable                                       | What it is                                                                 |
| ---------------------------------------------- | -------------------------------------------------------------------------- |
| `DATABASE_URL`                                 | Neon Postgres address                                                      |
| `STATS_TOKEN`                                  | the stats token (at least 32 characters), same as `TOOTHCRAFT_STATS_TOKEN` |
| `ANTHROPIC_API_KEY`                            | key for Claude, used only by `/api/advice`                                 |
| `ADVICE_SALT` (optional)                       | secret used to hash visitor addresses for the advice limits                |
| `ADVICE_PER_HOUR`, `ADVICE_PER_DAY` (optional) | advice limits (default 10 an hour per address, 200 a day in all)           |

The admin account is made on the owner's computer with `npm run admin:create` (there is no
sign-up on the website). `npm run admin:reset-2fa` helps after a lost phone.

## Security and privacy

**What is collected.** Only anonymous step events: the event (_tutorial open_, _step open_,
_step finish_, _leave_), tooth, step, time on the step, language, and a random id made by the
browser. No names, emails, IP addresses or device details. Demo rows are marked `is_demo` and can
be removed with one command.

**Who can read the numbers.** `/api/stats` is locked:

- **Grafana** sends a secret token (`Authorization: Bearer …`). The token is a Vercel variable on
  the website, and a secure setting (`secureJsonData`) in Grafana, which keeps it encrypted.
  Grafana adds it on its server, so it never reaches the browser. It is never in code or on
  GitHub: locally it lives only in the git-ignored `.env`. The website checks it in constant time
  and refuses tokens shorter than 32 characters.
- The **admin** signs in with email, password and a code from an authenticator app (TOTP,
  RFC 6238). Passwords are stored as salted scrypt hashes, and backup codes and session ids only
  as hashes. Each code works once. The session cookie is `HttpOnly`, `Secure` and
  `SameSite=Strict`, and lasts 8 hours. Sign-in requests must come from the site itself.
- **No sign-up.** The single admin account can only be made from the owner's computer.
- **Wrong attempts are limited:** 5 per address in 15 minutes and 30 in an hour from everywhere.
  After 5 wrong codes, sign-in starts over.

**Claude costs and data.** The Anthropic key is only in Vercel. Only step numbers and step ids
go to Claude, never text from users. `/api/advice` accepts at most 16 KB and 60 steps. It answers
10 new questions an hour per address and 200 a day in all, and repeats a saved answer for the
same numbers for 6 hours. For the limits it keeps only a keyed hash of the address, for 2 days.

**Live updates** carry only the event, tooth and step, never who. **PDF reports** are made in
the browser, so nothing is uploaded. **LM Studio** runs on your own computer.

**Automated checks** cover the security rules: wrong or missing tokens, the sign-in steps,
reused codes, attempt limits and requests from other sites (see
[Development and tests](#development-and-tests)).

## Research: can AI find the steps where students struggle?

### Question

Can a simple rule plus an AI model point at the tutorial steps where dental students struggle,
and say what to improve, from usage numbers alone?

### Method

1. **Data.** For each tooth and step: how many students started it, finished it, or quit there,
   and the average time spent on it.
2. **Rule-based detection** (in `src/analysis.ts`). For one tooth, take the average quit rate
   and the average time over all its steps. A step is a **problem step** when its quit rate is
   at least **1.5×** that average (and at least 2 students quit), or its time is at least 1.5×
   the average.
3. **AI advice.** Claude Haiku gets the same numbers, and nothing else, and is asked which steps
   to improve and how.
4. **A second check.** A Grafana alert rule fires when more than 25% of students quit a step
   (with at least 5 starters).
5. **Compare** what the rule, the AI and the alert point at.
6. **Expert check.** Show the results to a dental student who has carved these teeth, and ask
   whether the flagged steps match their own experience with the tutorial.

### Result

Example: the **mandibular first premolar**, last 30 days (20 Nov to 20 Dec 2026, 24 students
started it):

| Step                          | Quit rate    | Avg time | Rule says            | Claude says                                                   |
| ----------------------------- | ------------ | -------- | -------------------- | ------------------------------------------------------------- |
| 4. proximal-buccal            | 15%          | 13.6 min | problem: Quits       | crosses the quit threshold; show where the cut starts         |
| 5. proximal-palatal           | 17.6%        | 15.4 min | problem: Quits       | crosses the quit threshold; add a picture and a measuring tip |
| 8. round-root                 | 8.3%         | 22.7 min | problem: Slow        | slow, but almost no one quits; split it into smaller steps    |
| 10. occlusal                  | 27.3%        | 26.2 min | problem: Quits, Slow | **the biggest problem**; split it and add a 3D animation      |
| 6. narrow-palatal, 13. polish | 14.3%, 12.5% | –        | not a problem        | just under the threshold; watch them, don't change them yet   |

- **The rule and the AI point to the same steps:** occlusal and the two proximal steps (plus the
  slow round-root step). The alert rule agrees on occlusal, for this tooth and for the mandibular
  second premolar (33% quit).
- **Occlusal and round-root now have expert support** (see below). The proximal flags look like
  **false positives** from small samples.
- **The AI adds judgement the rule doesn't have.** It ranks occlusal first. It warns that "eleven
  students is a small group", so the evidence is thin. It even found a data problem: 7 students
  finished "finish" but 8 started "polish", so the tracking should be checked before trusting
  the funnel.

### Expert feedback

I showed the "Where students get stuck" results to a dental student who has carved these teeth
by hand.

- **Round-root (step 8) and occlusal (step 10):** the student said the tutorial's instructions
  for these two steps are really confusing. These are the two strongest signals: both are
  flagged as **slow**, and occlusal also for **quits**.
- **Proximal-buccal and proximal-palatal (steps 4 and 5):** the student saw nothing wrong with
  them. This matches our suspicion that they were flagged by chance, with only 3 quitters each.

This feedback is about the **tutorial's instructions**, and finding unclear instructions is
exactly what the panel is meant to do.

| Step                | Rule and AI           | Dental student         | Conclusion                         |
| ------------------- | --------------------- | ---------------------- | ---------------------------------- |
| 4. proximal-buccal  | problem (Quits)       | nothing wrong          | likely false positive (3 quitters) |
| 5. proximal-palatal | problem (Quits)       | nothing wrong          | likely false positive (3 quitters) |
| 8. round-root       | problem (Slow)        | instructions confusing | supported                          |
| 10. occlusal        | problem (Quits, Slow) | instructions confusing | supported                          |

### Honest limits

- **It is almost all demo data.** On 20 Dec 2026 the database held 150 made-up demo students and
  only 1 non-demo visitor (most likely our own testing), so there is no real classroom data yet.
  The demo data script was written with occlusal as the hardest step and round-root as one of
  the slower ones (our own guesses). So the flags show that the method can recover a pattern
  that is really in the data. The dental student's feedback supports occlusal and round-root as
  real problems with the instructions. But the numbers themselves do **not** yet come from real
  students.
- **The expert check is one person.** It is the experience of one dental student, not a
  study. It supports occlusal and round-root, and it makes the proximal flags look like false
  positives, but more opinions would make this stronger.
- **Small samples.** Each step has 7 to 24 students here, so 1 or 2 students more or less can
  change the result. The proximal steps were ordinary steps in the demo data: they crossed the
  line with 3 quitters each, and the dental student saw nothing wrong with them, so they look
  like **false positives from small samples**. This is exactly why the AI's "small group"
  warning matters, and why a minimum number of quitters or students per step would help.
- **The rule is simple.** The 1.5× threshold is a choice, not a statistical test. A student who
  leaves during a step counts as "quit" there, even if they come back later.
- **AI can be wrong.** The advice is a suggestion for the teacher, not a decision. The panel says
  which AI answered and reminds the reader to check it.

**Next steps:** collect data from real classes, add confidence intervals or a minimum sample
size, and ask more people (more dental students and dental anatomy teachers) whether the flagged
steps match what they see in class. Then improve one step and measure whether fewer students quit.

## Bonuses I claim

| Bonus                           | What I did                                                                                                                                                            | Where to see it                                                                                                                                   |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Datasource usage (Infinity)** | Grafana's official Infinity data source reads `/api/stats` (Bearer token) for the alert rules                                                                         | data source repo: `provisioning/datasources/datasources.yml`, README "Alerts"                                                                     |
| **Datasource ops**              | Query editor (events over time, step funnel, teeth; tooth filter; include/exclude/only demo data), config page, **Save & test**, clear error messages, live streaming | [toothcraft-grafana-datasource](https://github.com/SaidR011/toothcraft-grafana-datasource): `src/components/QueryEditor.tsx`, `src/datasource.ts` |
| **Datasource add**              | A new data source type of my own (`saidrustamov-toothcraft-datasource`), provisioned automatically                                                                    | data source repo; [screenshot](#the-data-source-page)                                                                                             |
| **Panel ops**                   | Panel options (tooth, threshold, highlight color, AI on/off, Claude or LM Studio, URLs, model), hover details, click detail view, layout for small and large panels   | this repo: `src/module.ts`, `src/components/StuckPanel.tsx`                                                                                       |
| **Additional panels**           | Stat, time series, bar chart, table and two alert list panels next to my own panel                                                                                    | [dashboard](#the-dashboard), [`dashboards/toothcraft-analytics.json`](dashboards/toothcraft-analytics.json)                                       |
| **AI**                          | Claude Haiku advice via the website's `/api/advice` (key only on the server, limits, saved answers); LM Studio as a local option; shows which AI answered             | [AI advice](#ai-advice), [Research](#research-can-ai-find-the-steps-where-students-struggle)                                                      |
| **WebSocket live data**         | Postgres LISTEN/NOTIFY → live bridge → Grafana Live (WebSocket) → panels update in seconds; **Live** badge                                                            | data source repo: `live/bridge.mjs`, README "Live updates"; [Live badge](#live-badge)                                                             |
| **GitHub**                      | Two public repositories with history, CI (build, lint, typecheck, unit tests, e2e tests on several Grafana versions), Dependabot; dashboard JSON exported here        | [this repo](https://github.com/SaidR011/toothcraft-grafana-plugin), [data source](https://github.com/SaidR011/toothcraft-grafana-datasource)      |
| **Tests**                       | Panel: 54 unit + 7 e2e. Data source: 31 unit + 5 e2e + 9 bridge/alert-log. Website: 22 admin/2FA + 33 advice + 5 live checks                                          | [Development and tests](#development-and-tests)                                                                                                   |
| **Documentation**               | This README (architecture, install, security, research), the data source README, panel reference, screenshots                                                         | this file                                                                                                                                         |
| **Good code**                   | TypeScript (strict), ESLint and Prettier, small tested modules (`analysis.ts`, `report.ts`, `credit.ts`), no secrets in code, clear error messages                    | `src/`                                                                                                                                            |
| _Extra:_ **2FA admin area**     | Email + password + authenticator app (QR setup, 10 backup codes), no public sign-up                                                                                   | [Admin area](#admin-area-with-two-step-sign-in-2fa)                                                                                               |
| _Extra:_ **API protection**     | `/api/stats` needs a token or the admin; advice and sign-in limits; request size limits                                                                               | [Security and privacy](#security-and-privacy), [locked API](#apistats-is-locked)                                                                  |
| _Extra:_ **Grafana alerts**     | "Students quit a step" (> 25%) and "Spike in students leaving", shown on the dashboard and printed by `alert-log`, e-mail optional                                    | [Alerts](#alerts)                                                                                                                                 |
| _Extra:_ **PDF export**         | One-click PDF report made in the browser (jsPDF), with the credit on every page                                                                                       | [PDF report](#pdf-report)                                                                                                                         |
| _Extra:_ **Privacy design**     | Anonymous random ids, no personal data, demo rows marked, hashed addresses kept 2 days, numbers-only AI input                                                         | [Security and privacy](#security-and-privacy)                                                                                                     |
| _Extra:_ **TR/EN site**         | The Toothcraft website, including the narration, in Turkish and English                                                                                               | [screenshots](#the-toothcraft-website-turkish-and-english)                                                                                        |

## The panel in detail

### How "problem steps" are decided

For the chosen tooth, the panel takes the plain average quit rate and average time over all of
its steps. A step is highlighted when:

- students **quit** it at least _threshold_ × as often as average (and at least 2 students quit,
  so one unlucky student doesn't count), or
- students spend at least _threshold_ × the average **time** on it.

The default threshold is 1.5, meaning 50% above the tooth's average. The logic is in
`src/analysis.ts` and is tested in `src/analysis.test.ts`.

### Panel options

| Option                        | What it does                                                             |
| ----------------------------- | ------------------------------------------------------------------------ |
| Tooth to analyse              | A fixed tooth, or "Choose in the panel" to switch teeth inside the panel |
| Problem threshold (× average) | Lower = more steps highlighted                                           |
| Highlight color               | Color of problem steps                                                   |
| Show AI advice                | Turns the AI section on or off                                           |
| AI                            | **Claude** (default) or **LM Studio**                                    |
| Advice URL                    | Claude only. Default `https://toothcraftx.vercel.app/api/advice`         |
| LM Studio URL                 | LM Studio only. Default `http://localhost:1234`                          |
| Model                         | LM Studio only: model id; empty = first loaded chat model                |

The panel reads the **Step funnel** query of the Toothcraft data source.

### AI advice

Under the advice, the panel shows which AI answered (for example "Answered by Claude
(claude-haiku-5-5)"). If the AI can't be reached or refuses, the section shows a clear error and
the rest of the panel keeps working. In a small panel the advice sits behind the **AI advice**
button and is only asked for when you click it. When live numbers change, the advice is **not**
asked again by itself. It stays on screen with "The numbers have changed since this advice" and
an **Update advice** button.

### Export report

**Export report** downloads `toothcraft-report-<tooth>-<date>.pdf` with the time range and the
rule, the step table, each problem step and why, and the AI advice on screen (or why there is
none). The PDF is made in your browser with [jsPDF](https://github.com/parallax/jsPDF), which is
loaded only when you click. The code is in `src/report.ts`. In small panels, open **AI advice**
once before exporting, so the report can include it.

### Live badge

**Live** (green) means new events reach the panel a few seconds after a student acts. **Not live**
(grey): hover it to see why, for example the bridge isn't running or has no database address. A
freshly opened panel can show "Not live" for up to 10 seconds, until the first heartbeat arrives.

## Development and tests

In this repository:

| Command             | What it does                                                           |
| ------------------- | ---------------------------------------------------------------------- |
| `npm run dev`       | build and rebuild on every change                                      |
| `npm run build`     | production build into `dist/`                                          |
| `npm run test:ci`   | unit tests (Jest)                                                      |
| `npm run e2e`       | end-to-end tests in a real Grafana (Playwright, needs Grafana running) |
| `npm run typecheck` | TypeScript check                                                       |
| `npm run lint`      | ESLint                                                                 |

Project layout:

```text
src/analysis.ts        problem-step rule (tested)
src/report.ts          PDF report (tested)
src/ai.ts, claudeAdvice.ts, lmstudio.ts   AI providers (tested)
src/live.ts            Live badge logic (tested)
src/credit.ts          keeps "Developed by Said Rustamov" readable at every size (tested)
src/components/        the panel's React components
tests/panel.spec.ts    end-to-end tests
dashboards/            the exported dashboard
docs/                  screenshots and an example PDF
```

Test counts at the time of writing:

| Part        | Tests                                                                            |
| ----------- | -------------------------------------------------------------------------------- |
| Panel       | 54 unit tests, 7 end-to-end tests                                                |
| Data source | 31 unit tests, 5 end-to-end tests, 9 tests for the live bridge and alert printer |
| Website     | 22 admin/2FA tests, 33 advice tests, 5 live-update checks                        |

GitHub Actions runs the build, lint, typecheck, unit tests and end-to-end tests on every push.

## License

Apache License 2.0, see [LICENSE](LICENSE).

---

**Developed by Said Rustamov.**
