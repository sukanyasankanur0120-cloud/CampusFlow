import * as React from "react";
import Link from "next/link";
import { ArrowLeft, Compass } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function NotFoundPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-6">
      <Card className="w-full max-w-md text-center">
        <CardHeader className="items-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-secondary text-brand-blue">
            <Compass className="h-7 w-7" />
          </div>
          <CardTitle className="mt-2 text-2xl">Page Not Found</CardTitle>
          <CardDescription>
            The CampusFlow route or complaint you requested does not exist or you no
            longer have access to view it.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex justify-center">
          <Button asChild variant="brand">
            <Link href="/">
              <ArrowLeft className="h-4 w-4" />
              Return to CampusFlow
            </Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
