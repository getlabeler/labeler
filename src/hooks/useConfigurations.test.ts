import { describe, expect, it } from "bun:test";
import { runSafeLibraryMutation } from "./useConfigurations";
import { LibraryVersionError } from "../services/storage";

describe("runSafeLibraryMutation", () => {
  it("runs the operation and reloads on success without calling onError", async () => {
    const calls: string[] = [];
    const ok = await runSafeLibraryMutation(
      "clone configuration",
      async () => {
        calls.push("op");
      },
      (msg) => calls.push(`error:${msg}`),
      async () => {
        calls.push("reload");
      }
    );
    expect(ok).toBe(true);
    expect(calls).toEqual(["op", "reload"]);
  });

  it("catches LibraryVersionError without rejecting, reloads, and reports a user-visible message", async () => {
    const errors: string[] = [];
    let reloaded = 0;
    const ok = await runSafeLibraryMutation(
      "delete configuration",
      async () => {
        throw new LibraryVersionError("This file is from a newer Labeler. Update Labeler.");
      },
      (msg) => errors.push(msg),
      async () => {
        reloaded++;
      }
    );
    expect(ok).toBe(false);
    expect(reloaded).toBe(1);
    expect(errors).toEqual(["Could not delete configuration: This file is from a newer Labeler. Update Labeler."]);
  });
});
