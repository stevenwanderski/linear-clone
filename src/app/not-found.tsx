import Link from "next/link";
import { SearchXIcon } from "lucide-react";
import { Placeholder } from "@/components/placeholder";
import { buttonVariants } from "@/components/ui/button";

// Replaces Next's default 404, which follows the OS color scheme instead of the app's theme.
export default function NotFound() {
  return (
    <main className="flex flex-1 items-center justify-center">
      <Placeholder
        icon={<SearchXIcon />}
        title="Page not found"
        action={<Link href="/" className={buttonVariants({ variant: "outline" })}>Go home</Link>}
      >
        This page doesn&apos;t exist, or you don&apos;t have access to it.
      </Placeholder>
    </main>
  );
}
