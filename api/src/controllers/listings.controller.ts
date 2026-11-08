import type { RequestHandler } from "express";
import { browseListingsQuerySchema, createListingSchema, updateListingSchema } from "../schemas/listing.schema.js";
import {
  archiveListing,
  browseListings,
  createListing,
  getListing,
  updateListing,
} from "../services/listing.service.js";
import { currentUser } from "../utils/currentUser.js";
import { parseInput } from "../utils/validation.js";

// GET /api/v1/listings?q=sql&category=databases&type=skill&mode=free_help&page=1
export const getListings: RequestHandler = async (req, res) => {
  const user = currentUser(req);
  const query = parseInput(browseListingsQuerySchema, req.query); // 400 for unknown values
  res.status(200).json(await browseListings(user, query));
};

// POST /api/v1/listings
export const postListing: RequestHandler = async (req, res) => {
  const user = currentUser(req);
  const input = parseInput(createListingSchema, req.body); // 400 if anything is off
  const listing = await createListing(user, input);
  // 201 Created + where the new listing lives (the detail endpoint arrives in M3c).
  res.status(201).location(`/api/v1/listings/${listing.id}`).json(listing);
};

// Express gives route params as strings; the service checks the id format (bad id = 404).
type ListingParams = { id: string };

// GET /api/v1/listings/:id
export const getListingById: RequestHandler<ListingParams> = async (req, res) => {
  const listing = await getListing(currentUser(req), req.params.id);
  res.status(200).json(listing);
};

// PATCH /api/v1/listings/:id
export const patchListing: RequestHandler<ListingParams> = async (req, res) => {
  const user = currentUser(req);
  const input = parseInput(updateListingSchema, req.body);
  const listing = await updateListing(user, req.params.id, input);
  res.status(200).json(listing);
};

// POST /api/v1/listings/:id/archive
export const postArchiveListing: RequestHandler<ListingParams> = async (req, res) => {
  const listing = await archiveListing(currentUser(req), req.params.id);
  res.status(200).json(listing);
};
