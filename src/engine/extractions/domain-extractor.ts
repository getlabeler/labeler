import psl from "psl";

export interface DomainComponents {
  hostname: string;
  tld?: string;
  domain?: string;
  subdomains: string[]; // 0-indexed right-to-left: [0] = SUBDOMAIN_1, [1] = SUBDOMAIN_2, etc.
}

export type DomainSourceVariable =
  | "TLD"
  | "DOMAIN"
  | "SUBDOMAIN_1"
  | "SUBDOMAIN_2"
  | "SUBDOMAIN_3"
  | "SUBDOMAIN_N";

export interface DomainExtractionConfig {
  type?: string;
  source?: string;
  sourceVariable?: DomainSourceVariable | string;
  subdomainLevel?: string;
  subdomainIndex?: number;
  targetVariable: string;
  defaultValue?: string;
}

/**
 * Extracts and cleans hostname from a URL or raw host string:
 * - Normalizes to lowercase
 * - Strips protocols (http://, https://, etc.)
 * - Strips paths, query parameters, and hashes
 * - Strips ports (:8080, :3000, etc.)
 */
export function extractHostname(urlOrHost: string): string {
  if (!urlOrHost) return "";
  let cleaned = urlOrHost.trim().toLowerCase();

  // Strip protocol if present
  if (cleaned.includes("://")) {
    try {
      const parsed = new URL(cleaned);
      return stripIpv6Brackets(parsed.hostname.toLowerCase());
    } catch {
      cleaned = cleaned.replace(/^[a-z0-9+.-]+:\/\//i, "");
    }
  }

  // Strip path, query params, hash
  cleaned = cleaned.split("/")[0].split("?")[0].split("#")[0];

  // Bracketed IPv6, optionally followed by a port: "[::1]:8080"
  if (cleaned.startsWith("[")) {
    const end = cleaned.indexOf("]");
    return end > 0 ? cleaned.slice(1, end) : cleaned;
  }

  // Bare IPv6 ("::1", "2001:db8::1") has several colons and no port to strip
  if ((cleaned.match(/:/g) || []).length > 1) return cleaned;

  // Strip port
  cleaned = cleaned.replace(/:\d+$/, "");

  return cleaned;
}

function stripIpv6Brackets(host: string): string {
  return host.startsWith("[") && host.endsWith("]") ? host.slice(1, -1) : host;
}

/** True for IPv4 dotted-quad or IPv6 literal hosts (brackets already stripped). */
export function isIpAddress(host: string): boolean {
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) {
    return host.split(".").every((o) => Number(o) <= 255);
  }
  return host.includes(":") && /^[0-9a-f:.]+$/.test(host);
}

/**
 * Maps any accepted spelling of a domain source variable to its canonical name.
 * Applied to both `sourceVariable` and legacy `subdomainLevel`. Accepts the spec
 * values (TLD, DOMAIN, SUBDOMAIN_1..3, SUBDOMAIN_N) and the legacy UI values
 * (subdomain1, subdomain2, subdomain3, subdomain_n). The legacy lowercase
 * "domain" is the UI's "Full Domain" option and maps to HOSTNAME (the full
 * hostname, port stripped), distinct from the spec's uppercase DOMAIN.
 */
function normaliseSourceVariable(raw: string | undefined): string | undefined {
  const value = raw?.trim();
  if (!value) return undefined;
  if (value === "domain") return "HOSTNAME";
  const upper = value.toUpperCase();
  const legacy = /^SUBDOMAIN_?([123N])$/.exec(upper);
  if (legacy) return `SUBDOMAIN_${legacy[1]}`;
  return upper;
}

/**
 * Deconstructs a site hostname into hierarchical components using the Public Suffix List (PSL).
 * Accurately identifies multi-part public suffixes (e.g. co.uk, com.au).
 */
export function deconstructDomain(hostnameOrUrl: string): DomainComponents {
  const hostname = extractHostname(hostnameOrUrl);
  if (!hostname) {
    return {
      hostname: "",
      subdomains: [],
    };
  }

  // IP literals have no TLD/domain/subdomain hierarchy
  if (isIpAddress(hostname)) {
    return {
      hostname,
      subdomains: [],
    };
  }

  const parsed = psl.parse(hostname);

  // If psl parsed successfully
  if (!("error" in parsed) && parsed.tld && parsed.sld) {
    const tld = parsed.tld.toLowerCase();
    const domain = parsed.sld.toLowerCase();
    const subdomains: string[] = [];

    if (parsed.subdomain) {
      // psl returns subdomain left-to-right (e.g. "beta.eu-west.corp.internal")
      // Split into labels and reverse so index 0 is SUBDOMAIN_1 (closest to domain)
      const labels = parsed.subdomain.toLowerCase().split(".");
      for (let i = labels.length - 1; i >= 0; i--) {
        subdomains.push(labels[i]);
      }
    }

    return {
      hostname,
      tld,
      domain,
      subdomains,
    };
  }

  // Fallback for custom or unlisted domains (e.g. internal hostnames, localhost, custom TLDs)
  const parts = hostname.split(".");
  if (parts.length >= 2) {
    const tld = parts[parts.length - 1];
    const domain = parts[parts.length - 2];
    const subdomains: string[] = [];
    for (let i = parts.length - 3; i >= 0; i--) {
      subdomains.push(parts[i]);
    }
    return {
      hostname,
      tld,
      domain,
      subdomains,
    };
  }

  return {
    hostname,
    subdomains: [],
  };
}

/**
 * Extracts a specific domain variable from a hostname or URL according to the extraction config.
 * Handles TLD, DOMAIN, SUBDOMAIN_1, SUBDOMAIN_2, SUBDOMAIN_3, and SUBDOMAIN_N.
 * Returns defaultValue if missing, or undefined if no defaultValue is provided.
 */
export function extractDomainVariable(
  hostnameOrUrl: string,
  extraction: DomainExtractionConfig
): string | undefined {
  const components = deconstructDomain(hostnameOrUrl);

  // Normalize source variable from either sourceVariable or legacy subdomainLevel
  const sourceVar =
    normaliseSourceVariable(extraction.sourceVariable) ??
    normaliseSourceVariable(extraction.subdomainLevel);

  let value: string | undefined;

  switch (sourceVar) {
    case "HOSTNAME":
      value = components.hostname || undefined;
      break;

    case "TLD":
      value = components.tld;
      break;

    case "DOMAIN":
      value = components.domain;
      break;

    case "SUBDOMAIN_1":
      value = components.subdomains[0];
      break;

    case "SUBDOMAIN_2":
      value = components.subdomains[1];
      break;

    case "SUBDOMAIN_3":
      value = components.subdomains[2];
      break;

    case "SUBDOMAIN_N": {
      const index = extraction.subdomainIndex ?? 1;
      if (index >= 1 && index <= components.subdomains.length) {
        value = components.subdomains[index - 1];
      } else {
        value = undefined;
      }
      break;
    }

    default:
      value = undefined;
      break;
  }

  if (value !== undefined) {
    return value;
  }

  return extraction.defaultValue !== undefined ? extraction.defaultValue : undefined;
}
