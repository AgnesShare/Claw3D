# Claw3D × Booonana Office

This branch contains the single-owner deployment build. The 3D scene is a bundled adaptation of Claw3D based on commit `51337f7f250459af61a7cf92b7b0015d59faed5c`. The original Claw3D license is in LICENSE. The scene embeds its third-party notices in the licenses template in office/office.html.

## Run

Use Node.js 24 or newer. Run `npm start` to assemble the client and launch the server. By default the server listens on 127.0.0.1 on port 3000. No external npm packages are required. The current build supports a single trusted owner. Keep the server private. Remote access requires an authenticated owner-only HTTPS proxy. Only then set CODEX_PREVIEW_HOST to its exact hostname. This setting enables a network listener. Host and origin checks alone cannot authenticate users.

The app stores SQLite state and finished MP4 files under .private. Keep this directory on private persistent storage, outside version control. Back it up before changing hosts. Video cutting requires FFmpeg, FFprobe, libx264, drawtext and a CJK font. Use authorized media only.

## Operations

- 员工团队 supports custom departments, new hires, role profiles, consultation and suspension. Seven staff per room. New hires do not gain tool permissions from their job descriptions.
- 总管家工作台 coordinates a fixed social-content pipeline with a review step. The original Claw3D demo scene uses an embedded adapter. No live OpenClaw server is required.
- 商务 imports business data, scores leads, prepares local drafts, records approvals and tracks follow-ups in the app. The owner handles any contact and logs it manually. Meeting entries do not send invitations.
- 剪辑 trims and crops a single uploaded clip and can burn in a static caption. Temporary inputs are removed after processing.

## Optional OpenAI integration

Store OPENAI_API_KEY in a server secret manager and set ENABLE_OPENAI to 1. Keep keys out of source control, chat, and browser storage. Only api.openai.com is needed for model requests. Confirmed consultations, content batches and web searches share a daily cap of three calls in Malaysia time. Web search costs extra and requires suitable model and tool access. Verify each business and its cited source before use. The app does not automatically send outreach, publish content or make bookings.
