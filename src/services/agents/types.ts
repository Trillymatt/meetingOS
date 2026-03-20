// ============================================================
// MeetingOS — Shared Agent Module Types
// ============================================================

/**
 * Describes a single capability an agent module can perform.
 */
export interface AgentCapability {
  /** Machine-readable action identifier, e.g. "draft-email" or "create-issue". */
  action: string;
  /** Human-readable description of what this capability does. */
  description: string;
  /** OAuth scopes (or API permissions) required to execute this action. */
  requiredScopes: string[];
}

/**
 * The result returned after an agent module executes an action.
 */
export interface AgentResult {
  success: boolean;
  /** URL to the created / updated resource, if applicable. */
  url?: string;
  /** ID of the created / updated resource, if applicable. */
  id?: string;
  /** Human-readable message describing the outcome. */
  message: string;
  /** Arbitrary payload returned by the integration. */
  data?: unknown;
}

/**
 * Every integration agent module must implement this interface.
 */
export interface AgentModule {
  /** Return the list of actions this module supports. */
  getCapabilities(): AgentCapability[];

  /**
   * Validate that the given user has a valid, non-expired OAuth token
   * (or equivalent auth) for this integration.
   */
  validateAuth(userId: string): Promise<boolean>;

  /**
   * Execute an action by name with the supplied parameters.
   * The module is responsible for calling the integration's API.
   */
  execute(
    action: string,
    params: Record<string, unknown>,
    userId: string,
  ): Promise<AgentResult>;

  /**
   * Format an AgentResult into a short human-readable string
   * suitable for display in the UI.
   */
  formatResult(result: AgentResult): string;
}
