// Startup check (DESIGN §12.2): the server refuses to start with a missing/invalid environment.
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { validateEnv } = await import("./lib/env");
  const r = validateEnv();
  if (!r.ok) {
    console.error(JSON.stringify({ level: "fatal", msg: "invalid environment", problems: r.problems }));
    throw new Error("Invalid server environment. See .env.example and docs/CREDENTIALS.md.");
  }
}
