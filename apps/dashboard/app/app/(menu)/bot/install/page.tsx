"use client";

import { Install } from "../../../../../components/Install";
import { useLive } from "../../../../../components/Live";

export default function AddToWebsite() {
  const live = useLive();
  return (
    <div className="flex w-full max-w-2xl flex-col gap-5">
      <h1 className="font-heading text-h1">Add to your website</h1>
      <Install live={live} />
    </div>
  );
}
