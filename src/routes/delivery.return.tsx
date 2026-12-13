import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { z } from "zod";
import { PortalFrame, PortalMessage } from "@/components/portal/PortalFrame";

// Flutterwave sends the client back here. The private link isn't in this address: it's looked up
// from this browser's own storage, then the delivery page confirms the payment with the server.
export const Route = createFileRoute("/delivery/return")({
  validateSearch: z.object({ tx_ref: z.string().optional(), status: z.string().optional() }),
  head: () => ({
    meta: [
      { title: "Returning to your delivery — Rexolve Drop" },
      { name: "description", content: "Returning you to your Rexolve Drop delivery page." },
      { name: "robots", content: "noindex, nofollow" },
      { property: "og:title", content: "Returning to your delivery — Rexolve Drop" },
      { property: "og:description", content: "Returning you to your Rexolve Drop delivery page." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ReturnPage,
});

function ReturnPage() {
  const { tx_ref: txRef, status } = Route.useSearch();
  const navigate = useNavigate();
  const [lost, setLost] = useState(false);

  useEffect(() => {
    const token = txRef ? window.sessionStorage.getItem(`rxd:pay:${txRef}`) : null;
    if (!token || !txRef) {
      setLost(true);
      return;
    }
    void navigate({
      to: "/delivery/$token",
      params: { token },
      search: status ? { tx_ref: txRef, status } : { tx_ref: txRef },
      replace: true,
    });
  }, [txRef, status, navigate]);

  return (
    <PortalFrame>
      {lost ? (
        <PortalMessage
          title="Open your delivery link again"
          body="We couldn't return you automatically. Open the delivery link from your handover message: if your payment went through, your files will already be unlocked."
        />
      ) : (
        <div className="flex justify-center py-16" role="status" aria-label="Returning to your delivery">
          <Loader2 className="size-6 animate-spin text-primary" />
        </div>
      )}
    </PortalFrame>
  );
}
