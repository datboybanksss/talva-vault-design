import { getRequest } from "@tanstack/react-start/server";

/**
 * Aborts when the browser gives up on this request, for example a Reports load that a
 * newer one replaced. Pass it to the database call so no further work is started for it.
 */
export function requestSignal(): AbortSignal {
  try {
    return getRequest()?.signal ?? new AbortController().signal;
  } catch {
    return new AbortController().signal;
  }
}
