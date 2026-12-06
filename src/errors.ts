// SPDX-License-Identifier: Apache-2.0
// One readable sentence for any failure, from the app-api's typed errors.
import {
  BadArgsError,
  ExistsError,
  LeavesRootError,
  NotAvailableError,
  NotFoundError,
  PermissionError,
  TimeoutError,
  TooLargeError,
  BosError,
} from "@battalionos/app-api";

export function describeError(e: unknown): string {
  if (e instanceof NotFoundError) return "That file or folder does not exist.";
  if (e instanceof ExistsError) return "A file with that name already exists.";
  if (e instanceof PermissionError) return "Writer is not allowed to do that (a missing permission).";
  if (e instanceof LeavesRootError) return "That path is outside the folders Writer can use.";
  if (e instanceof TooLargeError) return "The file is too large.";
  if (e instanceof BadArgsError) return "That path is not valid.";
  if (e instanceof NotAvailableError) return "Not available here.";
  if (e instanceof TimeoutError) return "The OS did not answer in time. Try again.";
  if (e instanceof BosError) {
    if (e.code === "unreachable") return "That remote folder cannot be reached. Try again later.";
    if (e.code === "not_text") return "That file is not text.";
    if (e.code === "not_a_folder") return "That is not a folder.";
    return e.message;
  }
  return e instanceof Error ? e.message : String(e);
}
