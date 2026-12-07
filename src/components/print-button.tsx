"use client";

import { PrinterIcon } from "lucide-react";
import { Button } from "@/components/ui/button";

// The browser's print dialog; "Save as PDF" there makes the PDF. Print styles hide everything but the invoice.
export function PrintButton() {
  return (
    <Button variant="outline" size="sm" onClick={() => window.print()}>
      <PrinterIcon /> Print / PDF
    </Button>
  );
}
