declare module "rich-input" {
  export interface RichInputToken {
    type: string
    raw?: string
    start: number
    end: number
    operator?: string | null
    keyword?: string
    keywordLower?: string
    colonIndex?: number
    valueStart?: number
    rawValue?: string
    innerValue?: string
    quoted?: boolean
  }

  export function parseSearchQuery(
    input: string,
    operators?: string[],
    combinators?: string[],
    delimiters?: string[],
  ): { raw: string; tokens: RichInputToken[] }

  const RichInput: unknown
  export default RichInput
}
