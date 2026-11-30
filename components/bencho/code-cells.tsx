"use client"


export function CodeCells({ code, onCopy }: { code: string; onCopy: () => void }) {
  return (
    <button
      type="button"
      className="inline-flex items-center gap-1.5"
      aria-label={"复制验证码 " + code}
      onClick={(event) => {
        event.stopPropagation()
        onCopy()
      }}
    >
      {[...code].map((digit, index) => (
        <span
          key={index}
          className="code-cell grid h-11 w-9 place-items-center rounded-xl text-lg font-medium"
          style={{ background: "var(--bencho-fill-slab)", color: "var(--bencho-fill-on)", fontFamily: "var(--bencho-font-ui)" }}
        >
          {digit}
        </span>
      ))}
    </button>
  )
}
