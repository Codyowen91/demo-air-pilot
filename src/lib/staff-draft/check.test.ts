// @ts-nocheck -- run with `bun test`
import { describe, expect, test } from "bun:test";
import { checkStaffDraft } from "./check";

describe("staff reply draft check", () => {
  test("allows a neutral follow-up", () => {
    expect(checkStaffDraft("Hi Sam, thanks for the details about your AC. Could you confirm the best number to reach you?")).toEqual([]);
  });
  test("blocks prices", () => expect(checkStaffDraft("It will cost $89.")).toContain("mentions a price"));
  test("blocks specific times", () => expect(checkStaffDraft("We can come at 3pm.")).toContain("mentions a specific time"));
  test("blocks dispatch claims", () => expect(checkStaffDraft("A technician is on the way.")).toContain("claims someone is on the way"));
  test("blocks contact claims", () => expect(checkStaffDraft("We have notified the owner.")).toContain("claims staff were contacted"));
  test("blocks booking claims", () => expect(checkStaffDraft("Your visit is confirmed.")).toContain("claims a booking"));
});
