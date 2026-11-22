declare module "psl" {
  export interface ParsedDomain {
    tld: string | null;
    sld: string | null;
    domain: string | null;
    subdomain: string | null;
    listed: boolean;
    input: string;
  }

  export interface ParseError {
    error: {
      message: string;
      error: string;
    };
    input: string;
  }

  export function parse(domain: string): ParsedDomain | ParseError;
  export function get(domain: string): string | null;
  export function isValid(domain: string): boolean;

  const psl: {
    parse: typeof parse;
    get: typeof get;
    isValid: typeof isValid;
  };
  export default psl;
}
