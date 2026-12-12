import { readFileSync } from "node:fs";
const code = readFileSync("src/components/ai/PhaseSelectionCheckpoint.tsx", "utf8");
// Check syntax by trying to parse with bun's internal
try {
  // Just try to require it - bun will parse it
  console.log("File length:", code.length);
  console.log("Last 200 chars:", JSON.stringify(code.slice(-200)));
} catch (e) {
  console.error("Error:", e.message);
}
