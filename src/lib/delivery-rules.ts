// The rule that decides whether a client may download. The server calls it with the status read
// from the database, never with anything sent by the browser.

export type ProjectStage = "draft" | "ready" | "delivered" | "archived";

/** Files are available once the administrator has marked the project ready; drafts and archived projects stay closed. */
export function isProjectUnlocked(project: { status: ProjectStage }): boolean {
  return project.status === "ready" || project.status === "delivered";
}

export function isDeliveryExpired(expiresAt: string | null, now: number): boolean {
  return expiresAt !== null && Date.parse(expiresAt) <= now;
}
