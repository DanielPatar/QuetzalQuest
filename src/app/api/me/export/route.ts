import { NextResponse } from "next/server";
import { route } from "@/lib/http/handler";
import { requireUser } from "@/lib/auth/session";
import { exportAll } from "@/lib/server/account";

export const GET = route("me.export", async () => {
  const { user } = await requireUser();
  const data = await exportAll(user);
  return new NextResponse(JSON.stringify(data, null, 2), {
    headers: { "content-type": "application/json; charset=utf-8", "content-disposition": `attachment; filename="quetzalquest-export-${new Date().toISOString().slice(0, 10)}.json"`, "cache-control": "no-store" },
  });
});
