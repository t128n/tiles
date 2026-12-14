/**
 * Outbound "TL;DR" links: a provider's deep link, a prompt template rendered
 * with knap, and the variables each stream offers to that template.
 */

import {
  createEngine,
  standardFilters,
  type ASTNode,
  type Expression,
} from "knap"
import type { GithubItem } from "./github"
import type { HnStory } from "./hn"
import { hostnameOf } from "./url"

const engine = createEngine({ filters: standardFilters })

/** The placeholder the deep link fills with the encoded prompt. */
export const PROMPT_TOKEN = "{{ prompt }}"

export interface AiProvider {
  id: string
  label: string
  /** Deep link; `{{ prompt }}` marks where the encoded prompt goes. */
  url: string
  /** Whether the provider fills its composer from the URL. */
  prefill: boolean
  note: string
}

/**
 * Verified against the real sites. Prefill was checked by opening the link and
 * reading the composer; Gemini, Grok and Copilot ignore a query, so tiles
 * copies the prompt instead of guessing a parameter.
 */
export const AI_PROVIDERS: AiProvider[] = [
  {
    id: "duck",
    label: "Duck.ai",
    url: `https://duckduckgo.com/?q=${PROMPT_TOKEN}&ia=chat`,
    prefill: true,
    note: "Prefills the Duck.ai composer.",
  },
  {
    id: "chatgpt",
    label: "ChatGPT",
    url: `https://chatgpt.com/?q=${PROMPT_TOKEN}`,
    prefill: true,
    note: "Prefills a new ChatGPT chat.",
  },
  {
    id: "claude",
    label: "Claude",
    url: `https://claude.ai/new?q=${PROMPT_TOKEN}`,
    prefill: true,
    note: "Prefills a new Claude session.",
  },
  {
    id: "mistral",
    label: "Mistral Le Chat",
    url: `https://chat.mistral.ai/chat?q=${PROMPT_TOKEN}`,
    prefill: true,
    note: "Prefills a new Le Chat.",
  },
  {
    id: "perplexity",
    label: "Perplexity",
    url: `https://www.perplexity.ai/search?q=${PROMPT_TOKEN}`,
    prefill: true,
    note: "Sends the prompt immediately and answers as a search.",
  },
  {
    id: "gemini",
    label: "Google Gemini",
    url: "https://gemini.google.com/app",
    prefill: false,
    note: "No prefilled link; the prompt is copied instead.",
  },
  {
    id: "copilot",
    label: "Microsoft Copilot",
    url: "https://copilot.com/",
    prefill: false,
    note: "No prefilled link; the prompt is copied instead.",
  },
  {
    id: "grok",
    label: "Grok",
    url: "https://grok.com/",
    prefill: false,
    note: "No prefilled link; the prompt is copied instead.",
  },
  {
    id: "custom",
    label: "Custom",
    url: "",
    prefill: true,
    note: "Your own deep link with {{ prompt }} where the prompt goes.",
  },
]

export const DEFAULT_AI_PROVIDER = "duck"

export function aiProvider(id: string): AiProvider {
  return AI_PROVIDERS.find((provider) => provider.id === id) ?? AI_PROVIDERS[0]
}

export interface AiPrompts {
  hn: string
  repo: string
  release: string
}

/**
 * Every prompt answers in the same skeleton, bottom line first, so two TL;DRs
 * read the same way whatever they summarise.
 */
const FORMAT = `Answer in exactly this template, no preamble, no headings before it:`

export const DEFAULT_AI_PROMPTS: AiPrompts = {
  hn: `Read "{{ title }}" ({{ url }}) and its Hacker News thread {{ discussion }}. ${FORMAT}
**Bottom line** — one sentence: the claim, why it matters, or "skip it" and why.
**What it is** — 2 bullets of hard facts only (numbers, versions, names).
**So what** — 2 bullets: what changes in practice, and who pays for it.
**Skeptic** — the strongest objection plus the thread's best counterpoint, with its username.
**Verdict** — read, skim or skip, one reason.
Rules: only what the two sources support, mark guesses as guesses, no adjectives from the pitch, do not restate the title, cut anything that does not change the decision.`,
  repo: `Read {{ url }}. ${FORMAT}
**Bottom line** — one sentence: what it is and who it is for, or "not for you" and why.
**What it does** — 2 bullets: the core mechanism, not the pitch.
**Compared to** — 2–3 real alternatives, one bullet each: better here, worse there.
**Costs** — 2 bullets: maturity, licence, lock-in or upkeep; what the README hides.
**Verdict** — adopt, trial, watch or avoid, plus the one condition that flips it.
Rules: name versions and dates, flag unverified claims, no hype adjectives, drop features that do not change a decision.`,
  // knap eats whitespace right after a block tag, so the space before
  // "and" sits before {% if %} (it covers both branches).
  release: `Read {{ url }} {% if compare %}and the changes since {{ previous }}: {{ compare }}{% else %}and the previous release of the same repository (releases page, compare view, changelog){% endif %}. ${FORMAT}
**Bottom line** — one sentence: upgrade now, wait or skip, and why.
**Since last version** — up to 4 bullets: breaking, added, fixed, with versions.
**Big picture** — 2 bullets: where this release moves the project, and what it still is not.
**Peers** — 1–2 bullets: how the closest alternative handles the same thing, better or worse.
**Risk** — 2 bullets: what breaks in a real upgrade, what stays unproven.
**Action** — one line: who upgrades now, what to check first.
Rules: base claims on changelog and diff, not release marketing, flag what the notes leave out, no hype adjectives.`,
}

/** Shown next to the prompt editors so a template can be written by hand. */
export const PROMPT_VARIABLES: { name: string; description: string }[] = [
  { name: "title", description: "Story or repository title" },
  { name: "url", description: "Article or release URL" },
  { name: "discussion", description: "Hacker News thread URL" },
  { name: "host", description: "Domain of the article" },
  { name: "points", description: "Hacker News points" },
  { name: "comments", description: "Hacker News comment count" },
  { name: "owner", description: "GitHub owner" },
  { name: "repo", description: "GitHub repository name" },
  { name: "tag", description: "Release tag" },
  { name: "previous", description: "Previous release tag, empty if unknown" },
  { name: "compare", description: "Compare URL for the release, empty if unknown" },
  { name: "kind", description: "story, repo or release" },
]

/**
 * The variables each prompt may use (#44). `hnVariables` and
 * `githubVariables` below supply these keys at render time; a name outside
 * a stream's list renders as empty text there, so validation rejects it
 * instead. Repository prompts never carry a tag, previous tag or compare
 * URL (`githubVariables` only fills those for releases), so the release
 * names are release-only even though the keys exist in the record.
 */
export const PROMPT_VARIABLES_BY_STREAM: Record<
  keyof AiPrompts,
  readonly string[]
> = {
  hn: ["title", "url", "discussion", "host", "points", "comments", "kind"],
  repo: ["title", "url", "owner", "repo", "kind"],
  release: [
    "title",
    "url",
    "owner",
    "repo",
    "tag",
    "previous",
    "compare",
    "kind",
  ],
}

export type PromptVariables = Record<string, string | number>

/** Parses a release tag out of its tag URL. */
export function releaseTag(url: string): string {
  try {
    const parts = new URL(url).pathname.split("/").filter(Boolean)
    return parts.length >= 5 ? decodeURIComponent(parts.slice(4).join("/")) : ""
  } catch {
    return ""
  }
}

/** Quotes would collide with the prompt's own punctuation. */
function promptTitle(title: string): string {
  return title.replace(/"/g, "'")
}

export function hnVariables(story: HnStory): PromptVariables {
  return {
    title: promptTitle(story.title),
    url: story.url,
    discussion: `https://news.ycombinator.com/item?id=${story.id}`,
    host: hostnameOf(story.url),
    points: story.points,
    comments: story.comments,
    kind: "story",
  }
}

export function githubVariables(item: GithubItem): PromptVariables {
  const tag = item.kind === "release" ? releaseTag(item.url) : ""
  return {
    title: item.title,
    url: item.url,
    owner: item.owner,
    repo: item.repo,
    tag,
    previous: item.previousTag ?? "",
    compare:
      item.kind === "release" && item.previousTag && tag
        ? `https://github.com/${item.owner}/${item.repo}/compare/${encodeURIComponent(item.previousTag)}...${encodeURIComponent(tag)}`
        : "",
    kind: item.kind === "release" ? "release" : "repo",
  }
}

/** A variable reference in a parsed template, with the names in scope there. */
interface VariableReference {
  name: string
  line: number
  column: number
  defined: ReadonlySet<string>
}

function collectExpressionReferences(
  expression: Expression,
  defined: ReadonlySet<string>,
  references: VariableReference[],
): void {
  switch (expression.type) {
    case "identifier":
      references.push({
        name: expression.name,
        line: expression.line,
        column: expression.column,
        defined: new Set(defined),
      })
      break
    case "filter":
      collectExpressionReferences(expression.value, defined, references)
      for (const arg of expression.args) {
        collectExpressionReferences(arg, defined, references)
      }
      break
    case "binary":
      collectExpressionReferences(expression.left, defined, references)
      collectExpressionReferences(expression.right, defined, references)
      break
    case "unary":
      collectExpressionReferences(expression.argument, defined, references)
      break
    case "group":
      collectExpressionReferences(expression.expression, defined, references)
      break
    case "member":
      collectExpressionReferences(expression.object, defined, references)
      if (expression.computed) {
        collectExpressionReferences(expression.property, defined, references)
      }
      break
    case "literal":
      break
  }
}

function collectNodeReferences(
  nodes: readonly ASTNode[],
  defined: Set<string>,
  references: VariableReference[],
): void {
  for (const node of nodes) {
    switch (node.type) {
      case "variable":
        collectExpressionReferences(node.expression, defined, references)
        break
      case "set":
        // The value is read before the name exists (`{% set y = y %}` is unknown).
        collectExpressionReferences(node.value, defined, references)
        defined.add(node.variable)
        break
      case "if":
        collectExpressionReferences(node.condition, defined, references)
        collectNodeReferences(node.consequent, defined, references)
        for (const branch of node.elseifs) {
          collectExpressionReferences(branch.condition, defined, references)
          collectNodeReferences(branch.body, defined, references)
        }
        if (node.alternate) {
          collectNodeReferences(node.alternate, defined, references)
        }
        break
      case "for": {
        collectExpressionReferences(node.iterable, defined, references)
        const loopDefined = new Set(defined)
        loopDefined.add(node.iterator)
        loopDefined.add(`${node.iterator}_index`)
        loopDefined.add("loop")
        collectNodeReferences(node.body, loopDefined, references)
        break
      }
      case "text":
        break
    }
  }
}

function formatTemplateError(error: {
  message: string
  line: number
  column: number
}): string {
  return `${error.message.replace(/\.$/, "")} (line ${error.line}, column ${error.column}).`
}

const validationCache = new Map<string, string | null>()
const VALIDATION_CACHE_LIMIT = 64

/**
 * The first problem with a prompt template, or null when it can be used.
 * knap supplies the parse and filter errors; variable references are then
 * checked against the names this caller can actually supply, because knap
 * renders an unknown name as empty text instead of reporting it. An empty
 * template is not a syntax error here: emptiness is storage behaviour, and
 * `buildAiLink` already reports the empty render downstream.
 */
export function validateAiPromptTemplate(
  template: string,
  allowedVariables: readonly string[],
): string | null {
  if (!template.trim()) return null
  const cacheKey = `${allowedVariables.join("\u0000")}\u0001${template}`
  if (validationCache.has(cacheKey)) {
    return validationCache.get(cacheKey) ?? null
  }

  const parsed = engine.parse(template)
  const knapError = parsed.errors[0] ?? engine.validate(template)[0]
  if (knapError) {
    const error = formatTemplateError(knapError)
    rememberValidation(cacheKey, error)
    return error
  }

  const allowed = new Set(allowedVariables)
  const references: VariableReference[] = []
  collectNodeReferences(parsed.ast, new Set(), references)
  const unknown = references.find((reference) => {
    if (reference.name.startsWith('"')) return false
    const base = reference.name.split(".")[0].split("[")[0]
    return !allowed.has(base) && !reference.defined.has(base)
  })
  const error = unknown
    ? `Unknown variable "${unknown.name}" (line ${unknown.line}, column ${unknown.column}).`
    : null
  rememberValidation(cacheKey, error)
  return error
}

function rememberValidation(templateKey: string, error: string | null): void {
  if (validationCache.size >= VALIDATION_CACHE_LIMIT) {
    const oldest = validationCache.keys().next().value
    if (oldest !== undefined) validationCache.delete(oldest)
  }
  validationCache.set(templateKey, error)
}

/** Validates one stream's prompt template against that stream's variables. */
export function validateAiPrompt(
  stream: keyof AiPrompts,
  template: string,
): string | null {
  return validateAiPromptTemplate(
    template,
    PROMPT_VARIABLES_BY_STREAM[stream],
  )
}

function streamForVariables(
  variables: PromptVariables,
): keyof AiPrompts | null {
  switch (variables.kind) {
    case "story":
      return "hn"
    case "repo":
      return "repo"
    case "release":
      return "release"
    default:
      return null
  }
}

export interface AiLinkRequest {
  providerId: string
  customUrl: string
  template: string
  variables: PromptVariables
}

export interface AiLink {
  href: string
  prompt: string
  /** The provider cannot prefill, so the prompt must be copied. */
  copyPrompt: boolean
  error: string | null
}

/** Renders the prompt template, then fills the provider's deep link. */
export async function buildAiLink(request: AiLinkRequest): Promise<AiLink> {
  const provider = aiProvider(request.providerId)
  const template =
    provider.id === "custom" ? request.customUrl : provider.url

  // knap renders an unknown variable as empty text with no error, and an
  // unknown filter can still leave a non-empty prompt, so a template that
  // validation rejects must not reach the provider with holes in it. The
  // TL;DR link shows this message instead of claiming the prompt was sent.
  const stream = streamForVariables(request.variables)
  const templateError = validateAiPromptTemplate(
    request.template,
    stream
      ? PROMPT_VARIABLES_BY_STREAM[stream]
      : Object.keys(request.variables),
  )
  if (templateError) {
    return {
      href: provider.prefill ? "" : provider.url,
      prompt: "",
      copyPrompt: !provider.prefill,
      error: templateError,
    }
  }

  const result = await engine.render(request.template, {
    variables: request.variables,
  })
  const prompt = result.output.trim()
  if (prompt.length === 0) {
    const message = result.errors[0]?.message ?? "The prompt template is empty."
    return {
      href: provider.prefill ? "" : provider.url,
      prompt: "",
      copyPrompt: !provider.prefill,
      error: message,
    }
  }

  // An empty custom deep link has no destination to open: surface the
  // configuration error instead of an error-null fallback AiLink mislabels.
  if (provider.id === "custom" && !template.trim()) {
    return {
      href: "",
      prompt,
      copyPrompt: true,
      error: validCustomUrl(template),
    }
  }

  const hasToken = template.includes(PROMPT_TOKEN)
  const fallback: AiLink = {
    href: template && !hasToken ? template : provider.url,
    prompt,
    copyPrompt: !provider.prefill || !hasToken,
    error: null,
  }

  if (!hasToken) return fallback

  // Defense in depth for links saved before validation tightened: substitute
  // every token so no literal placeholder leaks, and let the explicit
  // whitespace guard (not parser leniency) reject a space-bearing host.
  const href = template.replaceAll(PROMPT_TOKEN, encodeURIComponent(prompt))
  if (whitespacePattern.test(href) || !isHttpUrl(href)) {
    return {
      ...fallback,
      href: provider.url,
      copyPrompt: true,
      error: "The deep link is not an http(s) URL.",
    }
  }

  return { href, prompt, copyPrompt: !provider.prefill, error: null }
}

/**
 * Literal whitespace anywhere in a link (ASCII plus Unicode spaces such as
 * NBSP and the ideographic space), listed explicitly like the `\s` guard in
 * `looksLikeUrl` (url.ts). `new URL` leniency differs per engine — Chrome
 * accepts a space in the host and percent-encodes it into a dead host — so
 * rejection must not hinge on the parser throwing. The token is stripped
 * before testing: its internal space is legitimate and the substituted
 * prompt is percent-encoded, so no valid link needs a literal space
 * elsewhere (use `%20` in a query prefix instead).
 */
const whitespacePattern =
  /[\t\n\v\f\r \u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]/

function hasWhitespaceOutsideToken(value: string): boolean {
  return whitespacePattern.test(value.split(PROMPT_TOKEN).join(""))
}

/**
 * Title for a TL;DR link. Names the provider the href actually opens: with
 * no href and no provider URL (unconfigured Custom), AiLink substitutes the
 * Duck.ai fallback, so the title must say Duck.ai — or surface the error.
 */
export function aiLinkTitle(link: AiLink, provider: AiProvider): string {
  if (link.error) return `TL;DR — ${link.error}`
  const destination =
    link.href || provider.url
      ? provider.label
      : aiProvider(DEFAULT_AI_PROVIDER).label
  return link.copyPrompt
    ? `TL;DR — copies the prompt and opens ${destination}`
    : `TL;DR — opens ${destination} with the prompt`
}

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value)
    return url.protocol === "http:" || url.protocol === "https:"
  } catch {
    return false
  }
}

/** Validates the custom deep link field in settings. */
export function validCustomUrl(value: string): string | null {
  const trimmed = value.trim()
  if (!trimmed) return "Add a deep link for the custom provider."
  const tokenCount = trimmed.split(PROMPT_TOKEN).length - 1
  if (tokenCount === 0) {
    return `The link must contain ${PROMPT_TOKEN}.`
  }
  if (tokenCount > 1) {
    return `The link must contain ${PROMPT_TOKEN} only once.`
  }
  if (hasWhitespaceOutsideToken(trimmed)) {
    return "The link must not contain whitespace."
  }
  if (!isHttpUrl(trimmed.replace(PROMPT_TOKEN, "prompt"))) {
    return "The link must be an http or https URL."
  }
  return null
}

/** Settings error for the selected provider; only Custom needs a deep link. */
export function customDeepLinkError(
  providerId: string,
  customUrl: string,
): string | null {
  return aiProvider(providerId).id === "custom"
    ? validCustomUrl(customUrl)
    : null
}
