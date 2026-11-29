import fs from "node:fs";
import path from "node:path";
import { SarvamAIClient } from "sarvamai";

// Load .env manually (keeps dependencies minimal)
const envPath = path.join(process.cwd(), ".env");
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.+)\s*$/);
    if (m && !process.env[m[1]]) {
      process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, "");
    }
  }
}

const apiKey = process.env.SARVAM_API_KEY;
if (!apiKey) {
  console.error("Missing SARVAM_API_KEY in environment or .env");
  process.exit(1);
}

const client = new SarvamAIClient({ apiSubscriptionKey: apiKey });

const response = await client.text.translate({
  input: "ठेकेदार मुकेश शर्मा ने पंद्रह हज़ार रुपये महीना बोला था, लेकिन सिर्फ चार हज़ार दिये हैं।",
  source_language_code: "hi-IN",
  target_language_code: "en-IN",
});

console.log("Sarvam API Response:", JSON.stringify(response, null, 2));
