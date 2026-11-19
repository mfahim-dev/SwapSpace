import type { ErrorRequestHandler } from "express";
import { reportError } from "../lib/errorTracking.js";
import { AppError } from "../utils/AppError.js";

// Central error middleware: every error leaves the API in the same JSON shape.
export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: { code: err.code, message: err.message, details: err.details ?? null },
    });
    return;
  }

  // Malformed JSON body sent by the client.
  if (err instanceof SyntaxError && "body" in err) {
    res.status(400).json({
      error: { code: "MALFORMED_JSON", message: "Request body is not valid JSON", details: null },
    });
    return;
  }

  // A body over the route's size limit (express.json / express.raw), e.g. a huge photo.
  if (typeof err === "object" && err !== null && (err as { type?: string }).type === "entity.too.large") {
    res.status(413).json({
      error: { code: "FILE_TOO_LARGE", message: "That file is too large. Use a photo under 5 MB.", details: null },
    });
    return;
  }

  // Anything else is a bug: log it, report it (scrubbed) to Sentry, and never leak
  // internals to the client.
  console.error(err);
  reportError(err, { method: req.method, route: req.originalUrl });
  res.status(500).json({
    error: { code: "INTERNAL_ERROR", message: "Something went wrong", details: null },
  });
};
