/** Calls a server function the way the test mock exposes it: as its plain handler. */
export function invokeHandler(fn: unknown, input: unknown): Promise<unknown> {
  if (typeof fn !== "function") throw new Error("Expected a handler function");
  const result: unknown = Reflect.apply(fn, undefined, [input]);
  return Promise.resolve(result);
}
