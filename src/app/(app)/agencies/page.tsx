import { Suspense } from "react";
import { LoadingView } from "@/components/entity-components/loading-view";
import { AgenciesView } from "@/features/agencies/_components/agencies-view";

// Thin page; Suspense is required because the view reads the URL's search params. Errors fall to (app)/error.tsx.
const AgenciesPage = () => (
  <Suspense fallback={<LoadingView message="Loading agencies…" />}>
    <AgenciesView />
  </Suspense>
);

export default AgenciesPage;
