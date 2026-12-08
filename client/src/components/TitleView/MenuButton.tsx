interface Props {
  onClick: () => void;
  disabled?: boolean;
}

export function MenuButton({ onClick, disabled }: Props) {
  return <button className="primary" onClick={onClick} disabled={disabled}>友達と遊ぶ</button>;
}
