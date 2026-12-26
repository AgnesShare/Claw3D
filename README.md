# Claw3D × Booonana Office

This branch contains the single-owner deployment build. The 3D scene is a bundled adaptation of Claw3D based on commit `51337f7f250459af61a7cf92b7b0015d59faed5c`. The original Claw3D license is in LICENSE. The scene embeds its third-party notices in the licenses template in office/office.html.

## Private browser launch

1. [Open this branch in GitHub Codespaces](https://codespaces.new/AgnesShare/Claw3D/tree/booonana-live) with your own GitHub account. Verify the branch, billing owner and included quota. A small two-core machine is enough to get started. Usage over the account allowance can incur charges.
2. On the creation form set the personal Codespaces secret BOOONANA_PASSWORD to a unique password of at least 12 characters. An empty or short password selects a generated login code instead. You can find this inside your private workspace at .private/owner-code.txt. Never post this code in a chat or issue.
3. Optionally set OPENAI_API_KEY in the GitHub secret field. Keep access limited to this repository. If the fields are missing, use [personal Codespaces secrets](https://github.com/settings/codespaces), then stop and restart the codespace. Keep API keys separate from your login password.
4. Choose **Create codespace**. After startup, use **Ports → 3000 → Open in Browser** if the browser does not open automatically. Leave visibility set to **Private**. Sign in using your office password or generated code. The service allows one active login and expires it after 12 hours or on a server restart. Use the top API status button to test model access or log out.
5. Bookmark the private browser address. [Resume the same workspace](https://codespaces.new/AgnesShare/Claw3D/tree/booonana-live?quickstart=1) when it goes to sleep. Avoid deleting it while it holds data. A new codespace has separate storage. Save backups before deleting the old one. No personal records or credentials ship in this repository.

The startup command runs on each codespace start. It builds the bundled app and starts the server. If recovery is needed, run `bash .devcontainer/start.sh` in the Codespaces terminal. The server log stays under .private.

## Run locally

Use Node.js 24 or newer. Run `npm start` to assemble the client and launch the server. By default the server listens on 127.0.0.1 on port 3000. No external npm packages are required. The current build supports a single trusted owner. Keep the server private. Remote access requires an authenticated owner-only HTTPS proxy. Only then set CODEX_PREVIEW_HOST to its exact hostname. This setting enables a network listener. Host and origin checks alone cannot authenticate users.

The app stores SQLite state and finished MP4 files under .private. Keep this directory on private persistent storage, outside version control. Back it up before changing hosts. Video cutting requires FFmpeg, FFprobe, libx264, drawtext and a CJK font. Use authorized media only.

## Operations

- 员工团队 supports custom departments, new hires, role profiles, consultation and suspension. Seven staff per room. New hires do not gain tool permissions from their job descriptions.
- 总管家工作台 coordinates a fixed social-content pipeline with a review step. The original Claw3D demo scene uses an embedded adapter. No live OpenClaw server is required.
- 商务 imports business data, scores leads, prepares local drafts, records approvals and tracks follow-ups in the app. 商务 → 导入审核稿 can load a private booonana-leads-v1 file. It never grants approvals. The owner handles any contact and logs it manually. Meeting entries do not send invitations.
- 剪辑 trims and crops a single uploaded clip and can burn in a static caption. Temporary inputs are removed after processing. The editor agent can suggest a time range, aspect ratio and a short caption after confirmation. By default the model sees a short brief, duration and aspect ratio. With explicit consent, four low-resolution frames are sent for visual context. The full video and its audio stay out of the OpenAI request. Review the suggestion and confirm the FFmpeg export separately.

## Optional OpenAI integration

Store OPENAI_API_KEY in a server secret manager. Codespaces enables the connection if a key is supplied. Set ENABLE_OPENAI to 0 to disable it, or use 1 to opt in on a local server. Keep keys out of source control, chat, and browser storage. Only api.openai.com is needed for model requests. Confirmed consultations, video plans, content batches and web searches share a daily cap of three calls in Malaysia time. Web search costs extra and requires suitable model and tool access. Verify each business and its cited source before use. The app does not automatically send outreach, publish content or make bookings.
