import { useQuery } from "@tanstack/react-query";
import { Zap, CheckCircle, XCircle } from "lucide-react";
import {
  Card, CardContent, CardDescription, CardHeader, CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";

/**
 * The AI the server itself provides to the edge functions (cover art). The functions still
 * call it by the gateway address and key name they were written for; `check-ai-keys`
 * reports it as `lovable_gateway`.
 */
export function BuiltInAICard() {
  const { data: keyStatus } = useQuery({
    queryKey: ["ai-key-status"],
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke("check-ai-keys");
      if (error) throw error;
      return data as Record<string, boolean>;
    },
    staleTime: 1000 * 60 * 5,
  });

  const isConfigured = keyStatus?.lovable_gateway ?? false;

  return (
    <Card className="overflow-hidden">
      <CardHeader className="pb-4">
        <div className="flex items-center gap-3">
          <div className="h-12 w-12 rounded-xl bg-gradient-to-br from-rose-500 to-orange-500 flex items-center justify-center shadow-lg shadow-rose-500/20">
            <Zap className="h-6 w-6 text-white" />
          </div>
          <div>
            <CardTitle className="flex items-center gap-2">
              Built-in AI
              {isConfigured ? (
                <Badge variant="outline" className="text-green-600 border-green-600/30 bg-green-500/10">
                  <CheckCircle className="h-3 w-3 mr-1" />
                  Connected
                </Badge>
              ) : (
                <Badge variant="outline" className="text-destructive border-destructive/30 bg-destructive/10">
                  <XCircle className="h-3 w-3 mr-1" />
                  Not Available
                </Badge>
              )}
            </CardTitle>
            <CardDescription>
              The AI that comes with the app — no key of your own
            </CardDescription>
          </div>
        </div>
      </CardHeader>

      <CardContent>
        <p className="text-xs text-muted-foreground">
          Turned on and off on the server, not here. Used for cover art.
        </p>
      </CardContent>
    </Card>
  );
}
