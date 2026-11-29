# CaseQue_Prototype

Voice-first AI case intake copilot (`caseQue`) for Indian helpline operators, labour-rights caseworkers, and legal-aid staff.

## Highlights
- **Wispr Flow-inspired UI** with `Figtree`, `EB Garamond`, `JetBrains Mono`, and `Noto Sans` (Devanagari, Telugu, Tamil) plus **Light / Dark / System** theme toggle.
- **Consent Gate & Bilingual Transcripts:** Recording remains disabled until caller consent is toggled on; preserves original Indic scripts alongside English translations and dotted underlines on low-confidence (`< 0.6`) segments.
- **Deterministic Case Card Engine:** Normalizes spoken Indian amounts (e.g., `"pandrah hazaar"` → `₹15,000`), preserves contradictions (`₹15,000` vs `₹12,000`) with linked source quotes, surfaces weighted + tier-level completeness, prioritizes up to 3 bilingual **Ask Next** prompts, and enforces human verification & approval before PDF/JSON export.
- **Interactive Live Call Demo:** 6-step guided Telugu-English live call simulator with streaming captions and extraction highlights.
- **Multi-Engine Speech & Translation:** Supports Offline Local Whisper (`@huggingface/transformers`), Sarvam AI (`saaras:v3`), Groq (`whisper-large-v3`), Gemini 2.5 Flash, and Browser Web Speech API.
- **Web App & Windows Desktop App (`.exe`):** Runs as a static Next.js web app or packaged Electron desktop app.

## Run Locally (Website)
```bash
npm install
npm run dev -- -p 3001
```
Open `http://localhost:3001` in Chrome or Edge.

## Build Windows Desktop App
```bash
npm run desktop:build
```
Outputs the packaged desktop executable in `dist/win-unpacked/CaseCue.exe`.

## Environment Variables
Copy `.env.example` to `.env` and optionally set `SARVAM_API_KEY` or `GEMINI_API_KEY` (never commit `.env`).
