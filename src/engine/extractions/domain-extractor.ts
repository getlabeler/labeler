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
      return parsed.hostname.toLowerCase();
    } catch {
      cleaned = cleaned.replace(/^[a-z0-9+.-]+:\/\//i, "");
    }
  }

  // Strip path, query params, hash
  cleaned = cleaned.split("/")[0].split("?")[0].split("#")[0];

  // Strip port
  cleaned = cleaned.replace(/:\d+$/, "");

  return cleaned;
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
  let sourceVar = extraction.sourceVariable?.toUpperCase();
  if (!sourceVar && extraction.subdomainLevel) {
    const subLevel = extraction.subdomainLevel.toLowerCase();
    if (subLevel === "domain") sourceVar = "DOMAIN";
    else if (subLevel === "tld") sourceVar = "TLD";
    else if (subLevel === "subdomain1") sourceVar = "SUBDOMAIN_1";
    else if (subLevel === "subdomain2") sourceVar = "SUBDOMAIN_2";
    else if (subLevel === "subdomain3") sourceVar = "SUBDOMAIN_3";
    else if (subLevel === "subdomain_n") sourceVar = "SUBDOMAIN_N";
  }

  let value: string | undefined;

  switch (sourceVar) {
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
