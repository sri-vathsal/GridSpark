import { jsonError } from "@/lib/http";

export async function POST() {
  // Friends / public visitors cannot create or submit Unsaid Chapter messages.
  // Only the authenticated workspace owner can write notes inside their workspace.
  return jsonError(
    "Only the workspace owner can create notes in The Unsaid Chapter.",
    403
  );
}
