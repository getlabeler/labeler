import { parse as parseHostname } from "tldts";
import { EXTRACTION_DEFAULTS, type DomainPart } from "../../schema/values";

export type { DomainPart };

export interface DomainComponents {
  hostname: string;
  tld?: string;
  domain?: string;
  subdomains: string[]; // 0-indexed right-to-left: [0] = index 1, [1] = index 2, etc.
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

/** Strips surrounding `[...]` brackets from an IPv6 literal hostname. */
export function stripIpv6Brackets(host: string): string {
  return host.startsWith("[") && host.endsWith("]") ? host.slice(1, -1) : host;
}

/** True for IPv4 dotted-quad or IPv6 literal hosts (brackets already stripped). */
export function isIpAddress(host: string): boolean {
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) {
    return host.split(".").every((o) => Number(o) <= 255);
  }
  return host.includes(":") && /^[0-9a-f:.]+$/i.test(host);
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

  // `tldts` ships the full Public Suffix List, ICANN and private sections, as a compact trie:
  // no start-up work on the page. Private domains (github.io, s3.amazonaws.com…) count as
  // public suffixes, as they did with the earlier `psl` package. Hosts that `tldts` cannot
  // split (localhost, single labels, invalid names) use the fallback below.
  const parsed = parseHostname(hostname, { allowPrivateDomains: true, extractHostname: false, detectIp: false });

  if (parsed.publicSuffix && parsed.domainWithoutSuffix) {
    // `subdomain` is left-to-right ("beta.eu-west"); index 0 is the subdomain closest to the domain (index 1).
    const subdomains = parsed.subdomain ? parsed.subdomain.split(".").reverse() : [];
    return {
      hostname,
      tld: parsed.publicSuffix,
      domain: parsed.domainWithoutSuffix,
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
 * Extracts a PSL domain part (`"tld"` or `"domain"`) from a hostname or URL.
 * Returns `undefined` if unavailable (e.g. IP literal or single-label host).
 */
export function extractDomainPart(
  hostnameOrUrl: string,
  options: { part: DomainPart }
): string | undefined {
  const components = deconstructDomain(hostnameOrUrl);
  switch (options.part) {
    case "tld":
      return components.tld;
    case "domain":
      return components.domain;
    default:
      return undefined;
  }
}

/**
 * Extracts the 1-based right-to-left subdomain label from a hostname or URL.
 * Defaults to `index = 1` (`EXTRACTION_DEFAULTS.subdomainIndex`).
 */
export function extractSubdomain(
  hostnameOrUrl: string,
  options: { index?: number } = {}
): string | undefined {
  const index = options.index ?? EXTRACTION_DEFAULTS.subdomainIndex;
  if (!Number.isInteger(index) || index < 1) return undefined;
  const components = deconstructDomain(hostnameOrUrl);
  return components.subdomains[index - 1];
}
