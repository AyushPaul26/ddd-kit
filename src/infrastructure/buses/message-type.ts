/** The class of a command, query or event, used by the in-memory buses as its routing key. */
export type MessageType<TMessage> = abstract new (...args: never[]) => TMessage;
