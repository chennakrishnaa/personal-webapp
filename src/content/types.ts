/**
 * Content types: the shape of every piece of text the site shows.
 *
 * `profile.ts` is the single source of truth. Both the 3D room and the static
 * HTML page render from the same `Profile` object, so they can never drift.
 */

/** The five career eras, one per hot-swap blade in the server rack. Order is newest first. */
export type EraId = 'pega' | 'sia' | 'tcs-fullstack' | 'tcs-solution' | 'solivar';

export interface Metric {
  /** Short display value, e.g. "99%" or "5000 tps". */
  value: string;
  /** What the value measures, in a few words. */
  label: string;
}

export interface Project {
  name: string;
  /** Client as text only (never a logo). Some clients are anonymised in the source; keep them that way. */
  client?: string;
  /** "YYYY-MM - YYYY-MM" as given in the source. */
  period?: string;
  /** Role on this project, when it differs from the era role. */
  role?: string;
  summary: string;
  /** Quantified outcome, if the source states one. */
  outcome?: string;
}

export interface Era {
  id: EraId;
  /** Company name as text. No logos anywhere. */
  company: string;
  role: string;
  /** Human-readable period, e.g. "2022 - present". */
  period: string;
  start: string; // "YYYY-MM"
  end: string | null; // "YYYY-MM" or null for current
  location?: string;
  summary: string;
  highlights: string[];
  metrics: Metric[];
  projects: Project[];
  /** Accent colour for this era's blade / UI chrome, CSS hex "#rrggbb". */
  accent: string;
}

export type FlagshipId = 'dr' | 'agent';

export interface Flagship {
  id: FlagshipId;
  title: string;
  /** One-line framing shown first. */
  tagline: string;
  /** His role on it, stated precisely (e.g. the agent was "designed", not built). */
  role: string;
  summary: string;
  points: string[];
  metrics: Metric[];
  /** Which era it belongs to. */
  era: EraId;
}

export interface Certification {
  id: string;
  name: string;
  issuer: string;
  /** Optional official badge image, self-hosted under public/badges (e.g. '/badges/cka.png'). */
  badge?: string;
}

export interface SkillGroup {
  id: string;
  title: string;
  items: string[];
}

export interface Domain {
  name: string;
  /** Examples as text (client names where the source names them). */
  examples: string[];
}

export interface Education {
  degree: string;
  institution: string;
  period: string;
}

export interface Language {
  name: string;
  level: string;
}

export type LinkKind = 'linkedin' | 'x' | 'website';

export interface Link {
  kind: LinkKind;
  label: string;
  href: string;
  /**
   * Only `public: true` links may be rendered anywhere (3D or static).
   * Never put an email address or phone number here: this data ships in the
   * client bundle whether or not a link is rendered.
   */
  public: boolean;
}

export interface Profile {
  name: string;
  headline: string;
  /** One sentence shown directly under the headline wherever it is the intro. */
  tagline: string;
  location: string;
  /** Short first-person about, 3-4 sentences. */
  about: string;
  /** Availability line, e.g. open to new roles. */
  status: string;
  eras: Era[];
  flagships: Record<FlagshipId, Flagship>;
  certifications: Certification[];
  skills: SkillGroup[];
  domains: Domain[];
  education: Education[];
  languages: Language[];
  links: Link[];
}
