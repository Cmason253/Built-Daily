import "server-only";
import { cache } from "react";
import { dataMode } from "../config/env";
import { demoRepository } from "./demo";
import { createSupabaseRepository } from "./supabase";
import type { Repository } from "./types";

/** Repository for the current request (Supabase client is per request). */
export const getRepository = cache(async (): Promise<Repository> => {
  return dataMode() === "demo" ? demoRepository : createSupabaseRepository();
});
