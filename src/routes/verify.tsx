import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import { useState } from "react";
import { PortalFrame } from "@/components/portal/PortalFrame";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatDate } from "@/lib/format";
import { verifyCertificate } from "@/lib/portal.functions";

export const Route = createFileRoute("/verify")({
  head: () => ({
    meta: [
      { title: "Verify a delivery certificate — Rexolve Drop" },
      { name: "description", content: "Check that a Rexolve Drop delivery certificate is genuine using its verification code." },
      { property: "og:title", content: "Verify a delivery certificate — Rexolve Drop" },
      { property: "og:description", content: "Check that a Rexolve Drop delivery certificate is genuine using its verification code." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: VerifyPage,
});

function VerifyPage() {
  const verify = useServerFn(verifyCertificate);
  const [code, setCode] = useState("");
  const check = useMutation({ mutationFn: (value: string) => verify({ data: { code: value } }) });

  return (
    <PortalFrame>
      <div className="mx-auto max-w-md">
        <h1 className="text-2xl font-semibold">Verify a delivery certificate</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Enter the verification code printed on the certificate to confirm it was issued by Rexolve Drop.
        </p>
        <form
          className="mt-6 space-y-3"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (code.trim().length >= 6) check.mutate(code.trim());
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="code">Verification code</Label>
            <Input
              id="code"
              className="font-mono uppercase"
              placeholder="RXD-XXXX-XXXX-XXXX"
              value={code}
              maxLength={40}
              onChange={(e) => setCode(e.target.value)}
            />
          </div>
          <Button type="submit" disabled={check.isPending || code.trim().length < 6}>
            {check.isPending ? <Loader2 className="animate-spin" /> : null}
            Verify certificate
          </Button>
        </form>

        {check.isError ? (
          <p role="alert" className="mt-5 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
            We couldn't check that code right now. Please try again.
          </p>
        ) : null}
        {check.data ? (
          check.data.valid ? (
            <div className="mt-5 rounded-xl border bg-card p-5 shadow-card" role="status">
              <p className="flex items-center gap-2 text-sm font-semibold text-success">
                <CheckCircle2 className="size-4" />
                This certificate is genuine
              </p>
              <dl className="mt-3 space-y-1.5 text-sm">
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">Project</dt>
                  <dd className="font-medium">{check.data.projectName}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">Reference</dt>
                  <dd className="font-mono">{check.data.reference}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">Delivered</dt>
                  <dd className="font-medium">{formatDate(check.data.deliveryDate)}</dd>
                </div>
              </dl>
            </div>
          ) : (
            <p className="mt-5 flex items-center gap-2 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive" role="status">
              <XCircle className="size-4 shrink-0" />
              No certificate matches that code. Check it and try again.
            </p>
          )
        ) : null}
        <Link to="/" className="mt-8 inline-block text-sm text-muted-foreground underline underline-offset-4">
          Back to Rexolve Drop
        </Link>
      </div>
    </PortalFrame>
  );
}
