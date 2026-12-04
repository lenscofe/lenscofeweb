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

/**
 * Turns an API error body (or a network failure) into a message for the form.
 * `shownFields` lists the inputs the form can highlight; problems with anything else
 * (e.g. the bag's items) are spelled out in the message so they're never invisible.
 */
export function toFormError(
  error: ApiErrorBody | undefined,
  response?: Response,
  shownFields?: readonly string[],
): FormError {
  if (error?.error) {
    const { message, fields } = error.error;
    const hidden =
      shownFields && fields ? Object.entries(fields).filter(([k]) => !shownFields.includes(k)) : [];
    return {
      message: hidden.length ? [message, ...hidden.map(([, v]) => v)].join(" ") : message,
      fields,
    };
  }
  if (response?.status === 429) return { message: "Too many attempts. Please wait a few minutes." };
  return { message: "We couldn't reach LENS. Check your connection and try again, or call us." };
}
