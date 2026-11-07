import { describe, expect, it } from "vitest";
import { isAllowedEmail } from "../src/lib/auth/emailDomain.js";

const campus = ["cuiatd.edu.pk"];

describe("isAllowedEmail", () => {
  it.each(["ali.test@cuiatd.edu.pk", "ALI.TEST@CUIATD.EDU.PK", "fa99-bcs-000@cuiatd.edu.pk"])(
    "allows %s",
    (email) => expect(isAllowedEmail(email, campus)).toBe(true),
  );

  it.each([
    ["outsider@gmail.com", "different domain"],
    ["ali@evilcuiatd.edu.pk", "domain only ends with ours"],
    ["ali@cuiatd.edu.pk.evil.com", "our domain followed by another"],
    ["ali@sub.cuiatd.edu.pk", "subdomain not listed"],
    ["ali@cuiatd.edu.pk.", "trailing dot"],
    ["cuiatd.edu.pk", "no @ at all"],
    ["@cuiatd.edu.pk", "nothing before @"],
  ])("rejects %s (%s)", (email) => {
    expect(isAllowedEmail(email, campus)).toBe(false);
  });

  it("supports several domains, e.g. if students use a subdomain later", () => {
    expect(isAllowedEmail("ali@student.cuiatd.edu.pk", [...campus, "student.cuiatd.edu.pk"])).toBe(
      true,
    );
  });
});
