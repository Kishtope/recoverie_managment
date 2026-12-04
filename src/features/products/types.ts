// A loan product type (DCL, DPL, CDL...) as the API returns it.
export type ProductItem = {
  id: string;
  code: string;
  name: string;
  // Manual product value an Admin entered; null when not set.
  value: number | null;
  active: boolean;
  // How many loans carry this product (shown on the Admin list).
  loanCount: number;
};

// The short form used by pickers and badges on a case or the Cases list.
export type ProductRef = { id: string; code: string; name: string };
