import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, Library, RefreshCw, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { catalogueStatus } from "@/lib/catalogue";

/** The catalogue in the player app: where "Save to Library" and the importers deliver songs. */
export function CatalogueCard() {
  const { data: status, isLoading, refetch, isFetching } = useQuery({
    queryKey: ["catalogue", "status"],
    queryFn: catalogueStatus,
    staleTime: 1000 * 60,
  });

  const connected = status?.connected ?? false;

  return (
    <Card>
      <CardHeader className="pb-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-12 w-12 rounded-xl bg-primary/10 flex items-center justify-center">
              <Library className="h-6 w-6 text-primary" />
            </div>
            <div>
              <CardTitle className="flex items-center gap-2 flex-wrap">
                Catalogue
                {isLoading ? (
                  <Skeleton className="h-5 w-24" />
                ) : connected ? (
                  <Badge variant="outline" className="text-green-600 border-green-600/30 bg-green-500/10">
                    <CheckCircle2 className="h-3 w-3 mr-1" />
                    Connected
                  </Badge>
                ) : (
                  <Badge variant="outline" className="text-destructive border-destructive/30 bg-destructive/10">
                    <XCircle className="h-3 w-3 mr-1" />
                    Not connected
                  </Badge>
                )}
              </CardTitle>
              <CardDescription>
                Finished songs are delivered to the catalogue of the player app
              </CardDescription>
            </div>
          </div>
          <Button variant="ghost" size="icon" onClick={() => refetch()} disabled={isFetching} aria-label="Check again">
            <RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />
          </Button>
        </div>
      </CardHeader>

      {!isLoading && (
        <CardContent className="space-y-2 text-sm">
          <div className="flex items-center justify-between gap-4">
            <span className="text-muted-foreground">Address</span>
            <span className="font-mono text-xs truncate">{status?.url || "Not set"}</span>
          </div>
          {!connected && (
            <p className="text-destructive" role="alert">
              {status?.error || "The catalogue did not answer."}
            </p>
          )}
          {!connected && (
            <p className="text-xs text-muted-foreground">
              The address and the token are set on the server (<code>CATALOGUE_URL</code>, <code>CATALOGUE_TOKEN</code>).
            </p>
          )}
        </CardContent>
      )}
    </Card>
  );
}
