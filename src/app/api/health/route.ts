import { connection } from "next/server";

/** Liveness check for Docker and uptime monitors. The API has its own /health. */
export async function GET() {
  await connection();
  return Response.json({ status: "ok", time: new Date().toISOString() });
}
