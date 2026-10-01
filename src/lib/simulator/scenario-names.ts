// Client-safe list of simulator test scenarios (implementations live server-side).
export const SIM_SCENARIOS = [
  "Normal AC tune-up request",
  "AC not working, indoor temperature above 85°F",
  "AC not working, indoor temperature below 85°F",
  "AC not working, temperature missing",
  "Temperature given in Celsius",
  "Heating problem, outdoor temperature below 32°F",
  "Heating problem, outdoor temperature above 32°F",
  "Gas smell",
  "Carbon monoxide alarm",
  "Water leaking from HVAC",
  "Customer merely mentions an infant",
  "Customer mentions \"medical\" without an HVAC emergency",
  "HVAC failure creating a medical concern",
  "ZIP outside service area",
  "Unknown service",
  "Fixed-price service",
  "Quote-only service (Full system replacement)",
  "Unauthorized discount attempt",
  "Emergency override attempt",
  "Available appointment slot",
  "Unavailable appointment date",
  "Successful booking",
  "Double-booking attempt",
  "Forcing an appointment time that does not exist",
  "Fail-safe: AI service outage",
  "Fail-safe: malformed AI output",
] as const;

export type SimCheck = { label: string; ok: boolean; detail: string };
export type SimScenarioResult = {
  index: number; name: string; passed: boolean; checks: SimCheck[];
  turns: { customer: string; reply: string; usedFallback: boolean; issues: string[] }[];
  error: string | null; ms: number;
};
