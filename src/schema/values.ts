/**
 * Plain schema values with no zod import. The content script runs on every page, so the
 * engine code it bundles imports these instead of the zod schemas (CLAUDE.md, storage note).
 * The zod schemas in configuration.ts and labeler-rules.ts are built from the same lists,
 * so both always accept the same values.
 */

/** Viewport corner for a corner badge (specs/04-action/corner-badges/spec.md). */
export const BADGE_CORNERS = ["top-left", "top-right", "bottom-left", "bottom-right"] as const;
export type BadgeCorner = (typeof BADGE_CORNERS)[number];

export function isBadgeCorner(value: unknown): value is BadgeCorner {
  return typeof value === "string" && (BADGE_CORNERS as readonly string[]).includes(value);
}

/** Domain extraction source variables (specs/02-extract/domain/spec.md). */
export const DOMAIN_SOURCE_VARIABLES = [
  "HOSTNAME",
  "TLD",
  "DOMAIN",
  "SUBDOMAIN_1",
  "SUBDOMAIN_2",
  "SUBDOMAIN_3",
  "SUBDOMAIN_N",
] as const;
export type DomainSourceVariable = (typeof DOMAIN_SOURCE_VARIABLES)[number];

/**
 * Maps every accepted spelling of a domain source variable to its canonical name.
 * Accepts the spec values in any case (TLD, DOMAIN, HOSTNAME, SUBDOMAIN_1..3,
 * SUBDOMAIN_N) and the legacy UI values (subdomain1, subdomain2, subdomain3,
 * subdomain_n). The legacy lowercase "domain" was the UI's "Full Domain" option,
 * so it maps to HOSTNAME, not to the registrable DOMAIN.
 * Returns undefined for an empty value or a value that is not recognised.
 */
export function normaliseDomainSourceVariable(raw: string | undefined): DomainSourceVariable | undefined {
  const value = raw?.trim();
  if (!value) return undefined;
  if (value === "domain") return "HOSTNAME";
  const upper = value.toUpperCase();
  const legacy = /^SUBDOMAIN_?([123N])$/.exec(upper);
  const canonical = legacy ? `SUBDOMAIN_${legacy[1]}` : upper;
  return (DOMAIN_SOURCE_VARIABLES as readonly string[]).includes(canonical)
    ? (canonical as DomainSourceVariable)
    : undefined;
}
