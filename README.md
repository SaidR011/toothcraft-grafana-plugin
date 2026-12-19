# Toothcraft Analytics: "Where students get stuck"

A Grafana panel plugin that shows, for one tooth, where students struggle in the
Toothcraft step-by-step tutorials. Developed by Said Rustamov.

It reads the **Step funnel** query of the
[Toothcraft data source](https://github.com/SaidR011/toothcraft-grafana-datasource) and shows
every step as a row with its finish rate, quit rate and average time.

## How "problem steps" are decided

For the chosen tooth, the panel takes the plain average quit rate and average time over all
of its steps. A step is highlighted when:

- students **quit** it at least *threshold* × as often as average (and at least 2 students
  quit, so one unlucky student doesn't count), or
- students spend at least *threshold* × the average **time** on it.

The default threshold is 1.5, meaning 50% above the tooth's average. The logic lives in
`src/analysis.ts` and is tested in `src/analysis.test.ts`.

## Panel options

| Option | What it does |
| --- | --- |
| Tooth to analyse | A fixed tooth, or "Choose in the panel" to switch teeth inside the panel |
| Problem threshold (× average) | Lower = more steps highlighted |
| Highlight color | Color of problem steps |
| Show AI advice | Turns the AI section on or off |
| AI | **Claude** (default) or **LM Studio** |
| Advice URL | Claude only. Default `https://toothcraftx.vercel.app/api/advice` |
| LM Studio URL | LM Studio only. Default `http://localhost:1234` |
| Model | LM Studio only: model id; empty = first loaded chat model |

Hover a step for its numbers; click it for a detail view. The layout adapts to the panel
size (compact list on narrow panels, AI advice beside the list on wide ones).

## AI advice

The AI section says which steps to improve and how, and under the advice it shows which AI
answered (for example "Answered by Claude (claude-haiku-5-5)"). Only the step numbers and ids
are sent, never names or other text. If the AI can't be reached or refuses, the section shows
a clear error and the rest of the panel keeps working. In a small panel the advice sits behind
the "AI advice" button and is only asked for when you click it.

### Claude (default)

The panel sends the chosen tooth's step numbers to the Toothcraft website's
[`/api/advice`](https://toothcraftx.vercel.app/api/advice) service, which asks Claude Haiku.
The Anthropic key stays on that server: there is no key in this plugin. The service limits how
often it answers (10 new answers an hour per address); the same numbers again get a saved answer.

### LM Studio (optional, runs on this computer)

Pick **LM Studio** under *AI* in the panel options. The panel then sends a short, numbers-only
summary to LM Studio's local OpenAI-compatible server, straight from the browser. No key is used.

1. In LM Studio, download and load a chat model.
2. Start the local server on port 1234 and turn on **CORS** (needed because the request comes
   from the Grafana page in your browser), or from a terminal:
   `lms server start --port 1234 --cors`
3. In the panel, click the refresh icon in the AI section.

With CORS on, any website you visit could use your local model, so turn the server off when
you are done.

# Grafana panel plugin template

This template is a starting point for building a panel plugin for Grafana.

## Export report

The **Export report** button at the top right of the panel downloads a PDF
(`toothcraft-report-<tooth>-<date>.pdf`) for the tooth that is shown, with:

- the time range and the problem rule,
- the step table (problem steps in orange, with *Quits* / *Slow*),
- each problem step and why it is one,
- the AI advice that is on screen and which AI wrote it (or why there is none: AI turned off,
  not asked yet, still loading, or not available),
- "Developed by Said Rustamov" and the page number in the footer of every page.

The PDF is made in your browser with [jsPDF](https://github.com/parallax/jsPDF); nothing is sent
anywhere. jsPDF is loaded only when you click the button, so the panel stays fast. The code is in
`src/report.ts` and is tested in `src/report.test.ts` and `tests/panel.spec.ts`. In small panels,
open **AI advice** once before exporting, so the report can include the advice.

## Live badge

The small badge at the top right says whether the panel updates by itself:

- **Live** (green): new events reach this panel a few seconds after a student opens or
  finishes a step. The dot pulses each time new numbers arrive.
- **Not live** (grey): hover over it to see why, for example the live bridge isn't running
  or has no database address, or the data comes from another data source.

Live updates come from the Toothcraft data source and its live bridge (see the data source's
README, "Live updates"). When the numbers change, the AI advice is **not** asked again by
itself (that would use up the advice service's hourly limit). It stays on screen with the note
"The numbers have changed since this advice" and an **Update advice** button.

## What are Grafana panel plugins?

Panel plugins allow you to add new types of visualizations to your dashboard, such as maps, clocks, pie charts, lists, and more.

Use panel plugins when you want to do things like visualize data returned by data source queries, navigate between dashboards, or control external systems (such as smart home devices).

## Getting started

### Frontend

1. Install dependencies

   ```bash
   npm install
   ```

2. Build plugin in development mode and run in watch mode

   ```bash
   npm run dev
   ```

3. Build plugin in production mode

   ```bash
   npm run build
   ```

4. Run the tests (using Jest)

   ```bash
   # Runs the tests and watches for changes, requires git init first
   npm run test

   # Exits after running all the tests
   npm run test:ci
   ```

5. Spin up a Grafana instance and run the plugin inside it (using Docker)

   ```bash
   npm run server
   ```

6. Run the E2E tests (using Playwright)

   ```bash
   # Spins up a Grafana instance first that we tests against
   npm run server

   # If you wish to start a certain Grafana version. If not specified will use latest by default
   GRAFANA_VERSION=11.3.0 npm run server

   # Starts the tests
   npm run e2e
   ```

7. Run the linter

   ```bash
   npm run lint

   # or

   npm run lint:fix
   ```

# Distributing your plugin

When distributing a Grafana plugin either within the community or privately the plugin must be signed so the Grafana application can verify its authenticity. This can be done with the `@grafana/sign-plugin` package.

_Note: It's not necessary to sign a plugin during development. The docker development environment that is scaffolded with `@grafana/create-plugin` caters for running the plugin without a signature._

## Initial steps

Before signing a plugin please read the Grafana [plugin publishing and signing criteria](https://grafana.com/legal/plugins/#plugin-publishing-and-signing-criteria) documentation carefully.

`@grafana/create-plugin` has added the necessary commands and workflows to make signing and distributing a plugin via the grafana plugins catalog as straightforward as possible.

Before signing a plugin for the first time please consult the Grafana [plugin signature levels](https://grafana.com/legal/plugins/#what-are-the-different-classifications-of-plugins) documentation to understand the differences between the types of signature level.

1. Create a [Grafana Cloud account](https://grafana.com/signup).
2. Make sure that the first part of the plugin ID matches the slug of your Grafana Cloud account.
   - _You can find the plugin ID in the `plugin.json` file inside your plugin directory. For example, if your account slug is `acmecorp`, you need to prefix the plugin ID with `acmecorp-`._
3. Create a Grafana Cloud API key with the `PluginPublisher` role.
4. Keep a record of this API key as it will be required for signing a plugin

## Signing a plugin

### Using Github actions release workflow

If the plugin is using the github actions supplied with `@grafana/create-plugin` signing a plugin is included out of the box. The [release workflow](./.github/workflows/release.yml) can prepare everything to make submitting your plugin to Grafana as easy as possible. Before being able to sign the plugin however a secret needs adding to the Github repository.

1. Please navigate to "settings > secrets > actions" within your repo to create secrets.
2. Click "New repository secret"
3. Name the secret "GRAFANA_API_KEY"
4. Paste your Grafana Cloud API key in the Secret field
5. Click "Add secret"

#### Push a version tag

To trigger the workflow we need to push a version tag to github. This can be achieved with the following steps:

1. Run `npm version <major|minor|patch>`
2. Run `git push origin main --follow-tags`

## Learn more

Below you can find source code for existing app plugins and other related documentation.

- [Basic panel plugin example](https://github.com/grafana/grafana-plugin-examples/tree/master/examples/panel-basic#readme)
- [`plugin.json` documentation](https://grafana.com/developers/plugin-tools/reference/plugin-json)
- [How to sign a plugin?](https://grafana.com/developers/plugin-tools/publish-a-plugin/sign-a-plugin)
