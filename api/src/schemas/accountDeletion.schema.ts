import { z } from "zod";
import { DELETION_LIMITS } from "../services/accountDeletionRules.js";

// POST /me/deletion/code/verify. Spaces are allowed (people copy "123 456" from emails).
export const verifyDeletionCodeSchema = z.strictObject({
  code: z
    .string({ error: "Enter the code from the email" })
    .transform((value) => value.replace(/\s+/g, ""))
    .pipe(
      z
        .string()
        .regex(new RegExp(`^[0-9]{${DELETION_LIMITS.codeLength}}$`), `The code is ${DELETION_LIMITS.codeLength} digits`),
    ),
});

// The other deletion routes take no body; anything sent is ignored.
