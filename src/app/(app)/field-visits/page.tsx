import { Suspense } from "react";
import { LoadingView } from "@/components/entity-components/loading-view";
import { FieldVisitsView } from "@/features/field-visits/_components/field-visits-view";

// Thin page; Suspense is required because the view reads the URL's search params. Errors fall to (app)/error.tsx.
const FieldVisitsPage = () => (
  <Suspense fallback={<LoadingView message="Loading visits…" />}>
    <FieldVisitsView />
  </Suspense>
);

export default FieldVisitsPage;
