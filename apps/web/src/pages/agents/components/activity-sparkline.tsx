const MOCK_ACTIVITY = [
  30, 50, 70, 40, 90, 80, 20, 60, 75, 45,
  85, 55, 35, 95, 70, 50, 30, 80, 65, 100,
  75, 40, 55, 85, 60, 70, 50, 90, 45, 80,
];

export function ActivitySparkline() {
  return (
    <div>
      <h2 className="text-base font-semibold text-[var(--color-text-primary)] mb-4">
        Activite (30 derniers jours)
      </h2>
      <div className="flex items-end gap-0.5 h-10 mb-4">
        {MOCK_ACTIVITY.map((value, i) => (
          <div
            key={i}
            className={`w-1 rounded-t ${value >= 70 ? "bg-indigo-500" : "bg-indigo-200"}`}
            style={{ height: `${value}%` }}
          />
        ))}
      </div>
      <p className="text-sm text-[var(--color-text-secondary)]">
        487 actions — pic le 8 avr. (32 actions)
      </p>
    </div>
  );
}
