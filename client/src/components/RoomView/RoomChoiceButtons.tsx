interface Props {
  onCreate: () => void;
  onSearch: () => void;
  disabled: boolean;
}

export function RoomChoiceButtons({ onCreate, onSearch, disabled }: Props) {
  return <div className="button-stack">
    <button className="primary" onClick={onCreate} disabled={disabled}>部屋を作る</button>
    <button className="secondary" onClick={onSearch} disabled={disabled}>部屋を探す</button>
  </div>;
}
