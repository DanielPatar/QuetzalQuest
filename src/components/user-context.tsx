"use client";
import { setCurrentUser } from "@/lib/drafts/store";

/** Scopes local drafts to the signed-in user (JRN-04c). Rendered once per app layout. */
export function UserScope({ userId, children }: { userId: string; children: React.ReactNode }) {
  setCurrentUser(userId);
  return <>{children}</>;
}
