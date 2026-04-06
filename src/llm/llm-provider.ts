export interface LlmProvider {
  /** Send a single prompt, return the text response. */
  complete(userPrompt: string, systemPrompt?: string): Promise<string>;
  /** Check if this provider is usable right now. */
  isAvailable(): Promise<boolean>;
  readonly name: string;
}
