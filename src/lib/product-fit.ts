// Whether a user limited to `productIds` is given a case of this product. An empty list means no limit, and a case with no product goes to anyone.
export const agentTakesProduct = (productIds: readonly string[] | null | undefined, loanProductId: string | null | undefined) =>
  !productIds || productIds.length === 0 || !loanProductId || productIds.includes(loanProductId);
