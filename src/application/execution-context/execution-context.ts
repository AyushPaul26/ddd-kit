/**
 * The context that travels with a handled message: which operation it belongs to, what caused
 * it, and who and for which tenant it runs. User and tenant are nullable ids: `IAuthenticator`
 * (the auth port of ADR-0020) resolves the principal and `toAuthContext` takes both ids from it;
 * both can stay null. The ADR allows them to come from the application.
 */
export interface IExecutionContext {
  /** Groups every message and event produced by one business operation. */
  correlationId: string;
  /** Id of the message that caused this one, or null when it has no cause. */
  causationId: string | null;
  /** Id of the user that triggered the operation, or null when there is none. */
  userId: string | null;
  /** Id of the tenant the operation runs for, or null when it is not scoped to one. */
  tenantId: string | null;
}

/** What travels while a message is being handled: its context and the id of the message itself. */
export interface IHandledMessage {
  /** The execution context in force while the message is handled. */
  context: IExecutionContext;
  /** Id of the message being handled, or null when the context travels without a bus dispatch. */
  messageId: string | null;
}