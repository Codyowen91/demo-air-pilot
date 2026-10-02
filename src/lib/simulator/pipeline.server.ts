// Simulator channel adapter: the AI Receptionist Simulator is one channel of the Conversation Core.
// All business logic lives in src/lib/conversation-core/ (shared by future web chat/SMS/email/voice adapters).
import { handleMessage, type Db, type TurnOpts, type TurnResult } from "../conversation-core/core.server";
export type { Db, TurnOpts, TurnResult, Decisions } from "../conversation-core/core.server";
export type { ConvState as SimState, Offered } from "../conversation-core/state";
export { validateReply } from "../conversation-core/validator";

export function runTurn(db: Db, userId: string, businessId: string, conversationId: string | null, message: string, opts: TurnOpts = {}): Promise<TurnResult> {
  return handleMessage(db, userId, { channel: "simulator", businessId, conversationId, text: message }, opts);
}
