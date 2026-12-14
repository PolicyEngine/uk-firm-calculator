"use client";

import { Suspense } from "react";
import FirmDashboard from "../src/firm/FirmDashboard";

export default function Page() {
  return (
    <Suspense fallback={<p className="p-12 text-center text-slate-500">Loading...</p>}>
      <FirmDashboard />
    </Suspense>
  );
}
