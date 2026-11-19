import type { Event } from "@sentry/node";
import { describe, expect, it } from "vitest";
import { initErrorTracking, maskText, routeOf, scrubEvent } from "../src/lib/errorTracking.js";

describe("error tracking: privacy scrubbing (docs/error-tracking.md)", () => {
  it("masks emails, tokens and phone numbers in messages", () => {
    expect(maskText("No profile for sp24-bcs-084@cuiatd.edu.pk")).toBe("No profile for [email]");
    expect(maskText("Bad token eyJhbGciOi.eyJzdWIiOi.c2lnbmF0dXJl")).toBe("Bad token [token]");
    expect(maskText("WhatsApp +923001234567 failed")).toBe("WhatsApp [number] failed");
  });

  it("groups routes by shape and drops query strings (search words stay private)", () => {
    expect(routeOf("/api/v1/listings/3f2a1b4c-5d6e-4f70-8a9b-0c1d2e3f4a5b?q=calculator")).toBe("/api/v1/listings/:id");
  });

  it("keeps only method + route from the request: no body, headers, cookies, query or user", () => {
    const event: Event = {
      user: { id: "x", email: "sara.test@cuiatd.edu.pk", ip_address: "1.2.3.4" },
      server_name: "srv-abc",
      request: {
        method: "PATCH",
        url: "https://api.swapspace.page/api/v1/me?x=1",
        headers: { authorization: "Bearer eyJ.a.b", cookie: "s=1" },
        data: { whatsapp: "+923001234567" },
        query_string: "x=1",
      },
      exception: { values: [{ type: "Error", value: "Unique failed for ali.test@cuiatd.edu.pk" }] },
      breadcrumbs: [{ category: "http", data: { url: "https://x.supabase.co/storage/v1/object/sign?token=secret", method: "GET" } }],
    };

    const out = scrubEvent(event);

    expect(out.user).toBeUndefined();
    expect(out.server_name).toBeUndefined();
    expect(out.request).toEqual({ method: "PATCH", url: "https://api.swapspace.page/api/v1/me" });
    expect(out.exception!.values![0]!.value).toBe("Unique failed for [email]");
    expect(out.breadcrumbs![0]!.data).toEqual({ url: "https://x.supabase.co/storage/v1/object/sign", method: "GET" });
    expect(JSON.stringify(out)).not.toMatch(/cuiatd|923001234567|secret|Bearer/);
  });

  it("stays off in tests and without a DSN", () => {
    expect(initErrorTracking()).toBe(false);
  });
});
