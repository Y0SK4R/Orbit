# Orbit

A local Windows dashboard for Codex, Claude Code and Gemini CLI. Compare model usage, inspect daily activity and streaks, and track token counts with or without cache reads.

## Run on Windows

Download the portable ZIP from **Releases**, extract the entire folder and open **Orbit.exe**. No Node installation or account is required. The build is unsigned. Closing the window keeps Orbit in the tray. Right-click the tray icon to quit or enable startup at login.

Orbit scans once a minute. If your history is empty, start a supported CLI session or use **Add usage**. **Edit profile** changes only the name and handle on this computer.

| Source | Location relative to your home folder |
| --- | --- |
| Codex | `.codex/sessions`, `.codex/archived_sessions` and optional local SQLite metadata |
| Claude Code | `.claude/projects` |
| Gemini CLI | `.gemini/tmp` session files |

Orbit respects `CODEX_HOME` and `CLAUDE_CONFIG_DIR`. It reads logs locally and keeps parsed usage in memory. Profile settings and manual counts stay in the local app data for your operating system user. Pasted text is counted locally at roughly four characters per token. Manual records are optional and can overlap with logs.

## Optional profile connection

Local mode makes no profile requests. **Connect profile** opens [ChatGPT](https://chatgpt.com/profile) in an isolated session. Sign in to your own workspace and close that window. Orbit checks English profile labels every five minutes. **Disconnect** clears the isolated session and stops checks. Sign-in restrictions, layout changes or unavailable stats can prevent sync. Missing values stay blank. Local logs are never uploaded to the profile.

## Reading the totals

- Processed tokens include cache reads. Codex uses cumulative differences and checks thread totals when supported. Undated differences appear only in processed totals. Claude counts ordinary input, cache reads, writes and output once per message ID. Gemini uses reported totals.
- Accounts are numbered by newest thread. The account selector affects Codex only. The tray follows the selected view.
- Streaks use local dates with recorded usage. Today can still be unfinished. Weeks start Sunday. Cumulative charts reset in January. The year selector affects the chart only. The longest turn includes interruptions.
- Missing, truncated or incompatible logs may affect totals. This view cannot determine billing or reproduce every workspace event.

## Build from source

Use Node.js 24 and npm on Windows. From a fresh checkout run:

```sh
npm ci
npm test
npm start
```

Run `npm run build` on Windows to generate `dist/Orbit`. Keep the executable and supporting files together. Tests use temporary synthetic histories.
