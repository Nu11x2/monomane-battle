interface Props {
  roomCode: string;
  playerCount: 1 | 2;
}

export function RoomCodeDisplay({ roomCode, playerCount }: Props) {
  return <div className="room-code-display">
    <h2>招待コード</h2>
    <output aria-label="招待コード" className="invite-code">{roomCode}</output>
    <p>参加人数：{playerCount}/2</p>
    <p className="status-strip" role="status">相手を待つ</p>
  </div>;
}
