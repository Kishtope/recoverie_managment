import { useQuery } from "@tanstack/react-query";
import { getProducts } from "../api";

// Products for the Admin list (`all`: include inactive) or a picker / filter (active only). They rarely change, so they stay fresh for a minute.
export const useGetProducts = (all = false) => useQuery({ queryFn: () => getProducts(all), queryKey: ["get-products", all], staleTime: 60_000 });
