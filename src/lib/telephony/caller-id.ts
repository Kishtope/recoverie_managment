// Chooses the CLI the customer will see. Empty pool -> undefined (DeepCall uses the account default).
// round_robin = the pool entry after the one used on the most recent call; random = any entry.
export const pickCallerId = async (pool: string[], strategy: "random" | "round_robin", lastUsed: () => Promise<string | null>) => {
  if (pool.length === 0) return undefined;
  if (strategy === "random") return pool[Math.floor(Math.random() * pool.length)];
  const last = await lastUsed();
  const i = last ? pool.indexOf(last) : -1;
  return pool[(i + 1) % pool.length];
};
