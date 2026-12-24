"use client";

import { Install } from "../../../../../components/Install";
import { useLive } from "../../../../../components/Live";

export default function AddToWebsite() {
  const live = useLive();
  return (
    <>
      <h1 className="font-heading text-h1">Add to your website</h1>
      <Install live={live} />
    </>
  );
}
