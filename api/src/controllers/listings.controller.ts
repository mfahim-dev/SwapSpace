import type { RequestHandler } from "express";
import { createListingSchema } from "../schemas/listing.schema.js";
import { createListing } from "../services/listing.service.js";
import { currentUser } from "../utils/currentUser.js";
import { parseInput } from "../utils/validation.js";

// POST /api/v1/listings
export const postListing: RequestHandler = async (req, res) => {
  const user = currentUser(req);
  const input = parseInput(createListingSchema, req.body); // 400 if anything is off
  const listing = await createListing(user, input);
  // 201 Created + where the new listing lives (the detail endpoint arrives in M3c).
  res.status(201).location(`/api/v1/listings/${listing.id}`).json(listing);
};
