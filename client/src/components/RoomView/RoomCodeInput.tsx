interface Props {
  value: string;
  onChange: (value: string) => void;
  onJoin: () => void;
  disabled: boolean;
}

export function RoomCodeInput({ value, onChange, onJoin, disabled }: Props) {
  return <form className="button-stack" onSubmit={(event) => {
    event.preventDefault();
    if (!disabled) onJoin();
  }}>
    <label htmlFor="room-code">コード入力</label>
    <input id="room-code" type="text" inputMode="numeric" autoComplete="off"
      placeholder="6桁の部屋番号" value={value} disabled={disabled}
      onChange={(event) => onChange(event.target.value)} />
    <button className="primary" type="submit" disabled={disabled}>参加する</button>
  </form>;
}
