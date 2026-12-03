"use client";

import { useState } from "react";

export default function CopyButton({ text, label }: { text: string; label: string }) {
  const [message, setMessage] = useState("");

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setMessage("Copied");
    } catch {
      setMessage("Copy unavailable");
    }
  };

  return (
    <span className="copyControl">
      <button type="button" className="copyButton" onClick={copy} aria-label={`Copy ${label}`}>
        Copy
      </button>
      <span className="srOnly" role="status">{message}</span>
    </span>
  );
}
