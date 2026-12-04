import createClient from "openapi-fetch";
import { publicEnv } from "@/env";
import type { paths } from "./schema";
import type { ApiErrorBody } from "./types";

/** Browser-side client for writes (checkout, bulk form). The API allows this origin via CORS. */
export const browserApi = createClient<paths>({ baseUrl: publicEnv.apiUrl });

export interface FormError {
  message: string;
  fields?: Record<string, string>;
}

/** Turns an API error body (or a network failure) into a message for the form. */
export function toFormError(error: ApiErrorBody | undefined, response?: Response): FormError {
  if (error?.error) return { message: error.error.message, fields: error.error.fields };
  if (response?.status === 429) return { message: "Too many attempts. Please wait a few minutes." };
  return { message: "We couldn't reach LENS. Check your connection and try again, or call us." };
}
