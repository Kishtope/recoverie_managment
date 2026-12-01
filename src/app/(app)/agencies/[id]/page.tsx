import { Suspense } from "react";
import { LoadingView } from "@/components/entity-components/loading-view";
import { AgencyDetailView } from "@/features/agencies/_components/agency-detail-view";

// Thin page: reads the agency id from the route (params is a Promise in Next 16); Suspense keeps the loading state consistent with the list page.
const AgencyDetailPage = async ({ params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  return (
    <Suspense fallback={<LoadingView message="Loading agency…" />}>
      <AgencyDetailView id={id} />
    </Suspense>
  );
};

export default AgencyDetailPage;
