"use client";

import { useState } from "react";

export function CopyAddressBox({ address }: { address: string }) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(address);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignore clipboard failures in restricted webviews.
    }
  }

  return (
    <div className="miao-copy-box">
      <code>{address}</code>
      <button type="button" onClick={handleCopy}>
        {copied ? "已复制" : "复制地址"}
      </button>
    </div>
  );
}
