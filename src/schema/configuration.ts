import { z } from "zod";
import { ruleSchema, uiLabelsSchema } from "./labeler-rules";

// --- Trigger ---
export const triggerSchema = z.object({
  type: z.enum(["domain", "regex", "wildcard"]).default("domain"),
  pattern: z.string().optional(),
  match: z.string().optional(),
  matchType: z.enum(["exact", "subdomain", "regex"]).optional(),
  caseSensitive: z.boolean().optional(),
});
export type Trigger = z.infer<typeof triggerSchema>;

// --- Action ---
export const actionSchema = z.object({
  type: z.enum([
    "banner",
    "page_border",
    "border",
    "tab",
    "tab_title",
    "corner_badge",
    "badge",
    "ribbon",
  ]),
  position: z.enum(["top", "bottom", "top-left", "top-right", "bottom-left", "bottom-right"]).optional(),
  color: z.string().optional(),
  textColor: z.string().optional(),
  font: z.string().optional(),
  textFont: z.string().optional(),
  height: z.string().optional(),
  text: z.string().optional(),
  content: z.string().optional(),
  width: z.string().optional(),
  style: z.string().optional(),
  corner: z.string().optional(),
  opacity: z.number().min(0).max(1).optional(),
  mode: z.enum(["prefix", "suffix", "replace"]).optional(),
  groupTab: z.boolean().optional(),
  predicate: z.string().optional(),
  pulse: z.boolean().optional(),
  pulseDuration: z.number().positive().optional(),
  flash: z.boolean().optional(),
});
export type Action = z.infer<typeof actionSchema>;

// --- Extraction ---
export const domainSourceVariableEnum = z.enum([
  "TLD",
  "DOMAIN",
  "SUBDOMAIN_1",
  "SUBDOMAIN_2",
  "SUBDOMAIN_3",
  "SUBDOMAIN_N",
]);
export type DomainSourceVariable = z.infer<typeof domainSourceVariableEnum>;

export const domainExtractionSchema = z
  .object({
    type: z.literal("domain"),
    sourceVariable: domainSourceVariableEnum,
    subdomainIndex: z.number().int().min(1).optional(),
    targetVariable: z
      .string()
      .regex(/^[a-zA-Z][a-zA-Z0-9_]*$/, "targetVariable must match ^[a-zA-Z][a-zA-Z0-9_]*$"),
    defaultValue: z.string().optional(),
    id: z.string().optional(),
    source: z.string().optional(),
    variable: z.string().optional(),
    paramKey: z.string().optional(),
    key: z.string().optional(),
    subdomainLevel: z.string().optional(),
  })
  .refine(
    (data) => {
      if (data.sourceVariable === "SUBDOMAIN_N") {
        return typeof data.subdomainIndex === "number" && data.subdomainIndex >= 1;
      }
      return true;
    },
    {
      message: "subdomainIndex is required and must be an integer >= 1 when sourceVariable is SUBDOMAIN_N",
      path: ["subdomainIndex"],
    }
  );
export type DomainExtraction = z.infer<typeof domainExtractionSchema>;

export const genericExtractionSchema = z.object({
  type: z.string().optional(),
  sourceVariable: z.string().optional(),
  subdomainIndex: z.number().int().min(1).optional(),
  targetVariable: z.string().optional(),
  variable: z.string().optional(),
  source: z.string().optional(),
  paramKey: z.string().optional(),
  key: z.string().optional(),
  pattern: z.string().optional(),
  jsonPath: z.string().optional(),
  defaultValue: z.string().optional(),
  id: z.string().optional(),
  subdomainLevel: z.string().optional(),
});

export const extractionSchema = z.union([domainExtractionSchema, genericExtractionSchema]);
export type Extraction = z.infer<typeof extractionSchema>;

// --- Transformation ---
export const transformationSchema = z.object({
  sourceVariable: z.string().optional(),
  targetVariable: z.string().optional(),
  operations: z.array(z.any()).optional().default([]),
});
export type Transformation = z.infer<typeof transformationSchema>;

// --- Configuration ---
export const configurationSchema = z.object({
  id: z.string(),
  name: z.string().min(1, "Configuration name is required"),
  isActive: z.boolean().optional().default(true),
  enabled: z.boolean().optional(),
  triggers: z.array(triggerSchema).optional().default([]),
  extractions: z.array(extractionSchema).optional().default([]),
  transformations: z.array(transformationSchema).optional().default([]),
  actions: z.array(actionSchema).optional().default([]),
  // Backwards compatibility with legacy Label
  rules: z.array(ruleSchema).optional(),
  uiLabels: uiLabelsSchema.optional(),
});
export type Configuration = z.infer<typeof configurationSchema>;
