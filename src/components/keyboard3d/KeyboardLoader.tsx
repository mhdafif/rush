const ROWS = [10, 9, 7];

export function KeyboardLoader() {
  return (
    <div
      role="status"
      aria-label="loading keyboard"
      className="text-text-muted absolute inset-0 flex flex-col items-center justify-center gap-4 font-mono text-xs"
    >
      <div className="flex flex-col items-center gap-1.5" aria-hidden="true">
        {ROWS.map((count, row) => (
          <div key={row} className="flex gap-1.5">
            {Array.from({ length: count }, (_, col) => (
              <span
                key={col}
                className="key-loader-cap"
                style={{ animationDelay: `${(col + row * 3) * 80}ms` }}
              />
            ))}
          </div>
        ))}
        <span
          className="key-loader-cap key-loader-space"
          style={{ animationDelay: `${(5 + 9) * 80}ms` }}
        />
      </div>
      <span>loading keyboard…</span>
    </div>
  );
}
