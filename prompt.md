Build a working prototype of "CaseCue", a voice-first case intake copilot for Indian helpline caseworkers. Use only free tools and free tiers.

1. Users and languages
Users are NGO helpline operators, labor-rights caseworkers and legal-aid staff. They take daily phone and in-person complaints from informal workers (construction, domestic, factory, gig) about unpaid wages, exploitation and contractor disputes. Workers speak Hindi, Telugu, Tamil and English, often mixed in one sentence (Hinglish, Tenglish) with strong regional accents. The UI is in English, and transcripts show in the original script.

2. Free tech stack

Frontend: Next.js 14 (App Router), TypeScript, Tailwind, shadcn/ui, Framer Motion.
Backend: Next.js API routes, deployed on Vercel free tier.
Speech-to-text: an adapter in /lib/stt. If SARVAM_API_KEY exists, use Sarvam Saaras (free signup credits) for Indic code-mixed speech. Otherwise use the browser Web Speech API (hi-IN, te-IN, en-IN), which needs no key.
LLM: Gemini API free tier (Gemini 2.5 Flash) with structured JSON output. If the key is missing or rate-limited, fall back to a rule-based extractor (regex for amounts, dates and phone numbers) so the demo never breaks.
Database: Supabase free tier (Postgres), or IndexedDB if no keys are set.
PDF export: client-side jsPDF. Fonts: Google Fonts.

3. UI and design (Wispr Flow-style minimal)

Background warm off-white #FAF9F6, white cards with 1px #ECE9E2 borders, 16px radius, soft shadows.
Text #1A1A1A, secondary #6B6B6B.
Accent deep green #0F5C4D, lavender #F1EEFB for highlights, amber #F6E3C3 for "needs confirmation", muted red only for conflicts.
Fonts: Inter for UI, Instrument Serif italic for headings, Noto Sans Telugu/Devanagari for transcripts.
Layout: one calm screen with generous whitespace. Live transcript on the left, "Case Card" on the right that fills in live. A floating pill mic button at the bottom centre with a soft waveform. No clutter, no heavy sidebars.

4. Voice flow, step by step

Consent: The caseworker taps "New case". A toggle says "Caller has consented to recording". The mic stays disabled until it is on.
Capture: The caseworker taps the mic or holds Space. Speech turns into live text, tagged with the detected language.
Structuring: Every 10 seconds, or after a pause, the LLM updates the Case Card with:
Worker name, place, language
Contractor name and phone
Work location, job type
Start and end dates
Wage promised, paid and owed
Last payment date, witnesses, proof
A chronological timeline
Fact vs. claim: Each field is tagged Verified (green), Claimed (lavender), Unclear (amber) or Conflicting (red), linked to its source transcript line.
Gap detection: Missing critical fields appear as amber chips, e.g. "Contractor phone missing".
Guided follow-ups: An "Ask next" strip shows 1-3 short questions, e.g. "When was the last payment received?", in English plus Hindi/Telugu. Each has a one-tap "Asked" button.
Review: Every field is editable. Conflicts must be resolved before approval.
Approve and export: "Approve" locks the record, logs who approved it and when, and exports PDF and JSON. Nothing is exported unapproved.

5. What the product says back
Short, calm, non-judgmental messages, for example "Heard Telugu, transcribing", "3 details still missing", "Amount differs: ₹12,000 vs ₹15,000. Confirm?" The AI never gives legal advice and never decides facts. It only suggests.

6. When things go wrong

Noise: If speech confidence is below 0.6 or no speech is heard for 5 seconds, show "Hard to hear: ask the caller to repeat". Underline unclear words with a dotted line. Never auto-fill a field from low-confidence text.
Accents: Keep the original-script transcript. Fields from low-confidence segments start as Unclear.
Mixed languages: Allow code-switching mid-sentence. Normalize numbers and dates ("pandrah hazaar" becomes ₹15,000) and keep the original quote beside the value.
Misheard or conflicting input: Keep both values, mark Conflicting, suggest a clarifying question.
Failures: If STT stops, switch to the browser engine. If the LLM fails, use the rule-based extractor and show "Basic mode". If both fail, show a manual notes box. If the connection drops, keep the data locally and resume.

7. Build requirements
Seed 2 demo calls (Hindi-English and Telugu-English wage disputes) so the prototype runs without a mic. Include a mic test, mobile responsiveness, an empty state, animations under 200ms, and modular code (/components, /lib/stt, /lib/extract, /app/api) with a .env.example