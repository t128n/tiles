/**
 * The experiment ids live in their own module without imports so the settings
 * model can depend on them without pulling in the registry.
 */
export const EXPERIMENT_IDS = [
  "feed",
  "calculator",
  "paste-links",
  "orbit",
] as const

export type ExperimentId = (typeof EXPERIMENT_IDS)[number]
