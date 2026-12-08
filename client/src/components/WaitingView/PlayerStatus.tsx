interface Props { label: string }

export function PlayerStatus({ label }: Props) {
  return <div className="player-card">
    <svg aria-hidden="true" viewBox="0 0 48 48" width="44" height="44" fill="currentColor">
      <circle cx="24" cy="13" r="9" />
      <path d="M7 43v-6a17 17 0 0 1 34 0v6z" />
    </svg>
    <strong>{label}</strong>
  </div>;
}
