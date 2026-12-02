import { z } from "zod";

/**
 * The one zod entry point for Labeler's schemas. Import `z` from here, not from "zod".
 *
 * zod v4 compiles fast parsers with `new Function(...)`, after it probes for eval support.
 * The extension CSP blocks eval, and store review scanners flag it. `jitless` makes zod
 * use its interpreted parsers, so it never calls the Function constructor at runtime.
 * The code text stays in the bundle, because the setting is read at runtime.
 */
z.config({ jitless: true });

export { z };
