import { z } from "zod";
import { normaliseInstagram, normaliseWhatsapp } from "../services/contactRules.js";

// Contact fields, used by PATCH /me (saved, private prefill) and by
// PUT /exchange-requests/:id/contact (shared with one exchange partner).
// Each accepts what people type and returns the tidy stored form.

export const whatsappInput = z
  .string({ error: "WhatsApp number must be text" })
  .max(30, "That's too long for a phone number")
  .transform((value, ctx) => {
    const e164 = normaliseWhatsapp(value);
    if (!e164) {
      ctx.addIssue({ code: "custom", message: "Enter a Pakistani mobile number like 0312 3456789" });
      return z.NEVER;
    }
    return e164;
  });

export const instagramInput = z
  .string({ error: "Instagram handle must be text" })
  .max(60, "That's too long for an Instagram handle")
  .transform((value, ctx) => {
    const handle = normaliseInstagram(value);
    if (!handle) {
      ctx.addIssue({ code: "custom", message: "Instagram handles use letters, numbers, . and _ (up to 30)" });
      return z.NEVER;
    }
    return handle;
  });

// PUT /api/v1/exchange-requests/:id/contact
// PUT = my whole share for this exchange: a method left out is NOT shared.
export const shareContactSchema = z
  .strictObject(
    {
      whatsapp: whatsappInput.optional(),
      instagram: instagramInput.optional(),
      uniEmail: z.boolean({ error: "uniEmail must be true or false" }).optional(),
      // Also remember WhatsApp/Instagram on my (private) profile to prefill next time.
      saveToProfile: z.boolean({ error: "saveToProfile must be true or false" }).optional(),
    },
    { error: "Request body must be a JSON object" },
  )
  .refine((share) => share.whatsapp !== undefined || share.instagram !== undefined || share.uniEmail === true, {
    message: "Share at least one way to reach you: WhatsApp, Instagram or your university email",
    when: (payload) => payload.issues.length === 0,
  });

export type ShareContactInput = z.output<typeof shareContactSchema>;
