import { observer } from "mobx-react-lite";
import { roomVM } from "../viewmodels/RoomViewModel";
import { RoomChoiceButtons } from "../components/RoomView/RoomChoiceButtons";
import { RoomCodeInput } from "../components/RoomView/RoomCodeInput";
import { RoomCodeDisplay } from "../components/RoomView/RoomCodeDisplay";
import { Notice } from "../components/common/Notice";
import "../ui/RoomView.css";

type Props = { mode: "display" } | {
  mode: "choice" | "input";
  onSearch: () => void;
  onBack: () => void;
};

export const RoomView = observer(function RoomView(props: Props) {
  const { mode } = props;
  const { isLoading, inputRoomCode, roomCode, playerCount, error } = roomVM;
  return <main className="screen room-view">
    <h1 className="screen-header">{mode === "choice" ? "部屋選択画面" :
      mode === "input" ? "部屋参加画面" : "部屋作成画面"}</h1>
    <div className="screen-body">
      {mode === "choice" && <RoomChoiceButtons disabled={isLoading}
        onCreate={() => roomVM.createRoom()} onSearch={props.onSearch} />}
      {mode === "input" && <RoomCodeInput value={inputRoomCode} disabled={isLoading}
        onChange={(value) => roomVM.setInputRoomCode(value)} onJoin={() => roomVM.joinRoom()} />}
      {mode === "display" && playerCount !== 0 &&
        <RoomCodeDisplay roomCode={roomCode} playerCount={playerCount} />}
      <Notice error={error} isLoading={isLoading} />
      {mode === "display"
        ? <button className="secondary" disabled={isLoading} onClick={() => roomVM.leaveRoom()}>退出する</button>
        : <button className="back" disabled={isLoading} onClick={props.onBack}>戻る</button>}
    </div>
  </main>;
});
