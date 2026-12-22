/** Short random IDs. They end up in saved answers, so they never change once given out. */
export const newId = (prefix: string) => `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
