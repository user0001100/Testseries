# ExamTrick Lab · SSC Test Series

Standalone React, Tailwind and Lucide frontend with Node-compatible Express routes. The Cloudflare Worker serves the compiled web app and API on one origin. Cloudflare Access verifies identity. D1 stores SQLite tables through native prepared statements. No separate hosting server is needed.

## 1. Try on Windows

Use Node.js 24 LTS. Extract the archive, then open the folder containing package.json in VS Code. In PowerShell run

    npm.cmd ci
    npm.cmd start

Open http://127.0.0.1:8787 in desktop Chrome or Edge. Switch to **Demo admin**, choose **Open sample**, then **Preview** and **Publish**. Switch to **Demo student** and start the paper. Try a normal submission first. Duplicate the paper from the admin library to test three warnings on a fresh attempt.

The demo uses practice.sqlite and simulated roles. Keep it on loopback. Never expose local.js or use it as a production server. Restart after source changes. Run npm.cmd run check for API tests, a production build and a simulated UI flow. The simulation stubs fullscreen and Grok.

## 2. Prepare GitHub

Create an empty repository. From the extracted project folder run these commands after replacing YOUR-USER and YOUR-REPO. Use a private repo while setting up. Commit the source directly at the repository root.

    git init
    git add .
    git status
    git commit -m "Add SSC test platform"
    git branch -M main
    git remote add origin https://github.com/YOUR-USER/YOUR-REPO.git

Check that no .env, .dev.vars, database, key, node_modules or .wrangler directory is staged. The included .gitignore handles these. Never put secrets in VITE_ variables or repository files.

## 3. Create the Worker and database

Run from the same folder. Use npm and npx without the .cmd suffix on Mac or Linux.

    npx.cmd wrangler login
    npx.cmd wrangler d1 create examtrick

Copy the returned database UUID into wrangler.jsonc in place of the all-zero database_id. Keep the binding DB. If you change the Worker name, use that same name in Cloudflare Builds. Then run

    npx.cmd wrangler d1 migrations apply examtrick --remote
    npm.cmd run check
    npx.cmd wrangler deploy
    git add wrangler.jsonc
    git commit -m "Bind D1 database"
    git push -u origin main

The API denies access until authentication is configured. Do not upload just dist to Pages. The Worker runs Express, checks permissions and closes expired attempts via a minute cron.

## 4. Configure sign-in and xAI

1. Protect the whole deployed hostname with Cloudflare Access. In Workers & Pages open your Worker and enable Access for its workers.dev domain, or configure a self-hosted Access application for your custom domain in Zero Trust. Use an Allow policy restricted to your intended students and admin email. Enable One-time PIN or your identity provider. Use a session duration longer than the longest test. Avoid bypass policies.
2. Copy the application's Audience (AUD) tag and your team URL, such as https://your-team.cloudflareaccess.com with no trailing slash. Run each command below individually and paste its value at the hidden prompt. Use the exact email of the admin account for ADMIN_EMAIL. Everyone else admitted by Access is a student.

       npx.cmd wrangler secret put TEAM_DOMAIN
       npx.cmd wrangler secret put POLICY_AUD
       npx.cmd wrangler secret put ADMIN_EMAIL
       npx.cmd wrangler secret put XAI_API_KEY

3. The xAI secret is optional for manual and sample tests. Grok uses the Responses API with a JSON schema. The default model is grok-4.6. Override with a supported model using npx.cmd wrangler secret put XAI_MODEL if needed. Account credits and model access may be required. Only send exam content. Review AI translations, keys and explanations before publication. Use batches of 1–25 per section. To try locally, set XAI_API_KEY in your process environment before npm start.
4. Open the deployed URL as the admin. Publish the sample. In a separate browser profile sign in as a student and verify that /api/admin/bank returns 403. Check fullscreen, tab switching, scorecard, warning timestamps, and a one-minute sectional paper before using it with students.

## 5. Automatic deployment from GitHub

In Cloudflare Workers & Pages select the existing Worker, open Settings → Builds, connect the GitHub repository and choose main. Set the root to the folder containing package.json. Use Node 24, build command npm run check and deploy command npx wrangler deploy. Keep production secrets in Worker runtime settings. Push to main to publish later changes. Apply any new D1 migrations separately before deploying dependent code. Avoid simultaneous manual and automatic deployments.

## Rules and limitations

- The editor keeps each draft or published question bank as JSON inside papers. Drafts require complete questions. Save before navigating away. Duplicate a published paper to create an editable copy. Each account has one attempt per published paper.
- Schedules use the admin's local clock and are stored as Unix milliseconds. Empty start or end means no corresponding limit. Sectional timers run in Reasoning, GA, Quant, English order, skipping empty sections. The scheduled end caps all timers. The backend rejects edits to elapsed sections and submitted attempts.
- Choices save on selection. Answered review items count. Accuracy uses attempted questions. Rank is one plus the count of strictly higher scores. Percentile is the percentage scoring at or below the candidate, including ties. Both update when results reopen and exclude flagged submissions. Solutions are available immediately after submission, so candidates could share them during an open test.
- Browser signals are best effort. The browser and OS control fullscreen, history and shortcuts. Notifications can cause false positives. A modified client, device shutdown, offline session or second device can evade detection. Review logs before treating a flag as evidence. A student can resume an unfinished paper while the server clock continues. A connection is required to save. The server enforces expiry even if the tab closes.
- Candidate display name comes from the email prefix. The optional photo stays in the current browser session. Student email, responses, scores and violation times persist in D1 until removed by the operator. Define a retention policy, tell participants about monitoring, and set budget limits and rate limits before inviting a large audience. No webcam or screen recording is collected.
- This is an independent SSC-style practice system. It has not been load-tested or certified for secure high-stakes exams.

## Source guide

- worker.js handles verified JWT login, Express routing and scheduled expiry.
- api.js validates input, calls Grok, enforces roles, scores tests and updates D1.
- migrations/0001.sql defines storage. local.js adapts Node SQLite for local use.
- src/main.jsx contains dashboards and the fullscreen entry check. Admin.jsx contains the editor. Exam.jsx contains the exam, warnings and review. shared.jsx includes the sample.
- tests.js and smoke.js cover the API and simulated React flow.

Official references

- https://developers.cloudflare.com/workers/tutorials/deploy-an-express-app/
- https://developers.cloudflare.com/workers/ci-cd/builds/configuration/
- https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/
- https://docs.x.ai/developers/rest-api-reference/inference/responses
