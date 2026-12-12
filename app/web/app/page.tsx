"use client";

import { checkHealth } from "@/lib/api";

export default function Home() {
  return (
    <button onClick={async () => console.log(await checkHealth())}>
      Testar API
    </button>
  );
}