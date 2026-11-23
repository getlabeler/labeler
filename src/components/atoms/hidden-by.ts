/** The Applied configuration that hides a Shadowed one. */
export interface HiddenBy {
  /** 1-based evaluation position of the Applied configuration. */
  position: number;
  name: string;
}

/** "Hidden by #1 Prod Console Guard". */
export const hiddenByText = ({ position, name }: HiddenBy): string => `Hidden by #${position} ${name}`;
