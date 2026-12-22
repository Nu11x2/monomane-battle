import { observer } from "mobx-react-lite";
import { roomVM } from "../viewmodels/RoomViewModel";
import { PlayerStatus } from "../components/WaitingView/PlayerStatus";
import { Notice } from "../components/common/Notice";
import "../ui/WaitingView.css";

export const WaitingView = observer(function WaitingView() {
  return <main className="screen waiting-view">
    <h1 className="screen-header">待機画面</h1>
    <div className="screen-body">
      <h2 aria-live="polite">{roomVM.playerCount}/2人</h2>
      <div className="players">
        <PlayerStatus label={roomVM.playerName.trim() || "Player A"} />
        <PlayerStatus label="Player B" />
      </div>
      <p className="status-strip">Sprint 1の到達地点</p>
      <Notice error={roomVM.error} isLoading={roomVM.isLoading} />
      <button className="secondary" disabled={roomVM.isLoading} onClick={() => roomVM.leaveRoom()}>退出する</button>
    </div>
  </main>;
});
