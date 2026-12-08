import { observer } from "mobx-react-lite";
import { roomVM } from "../viewmodels/RoomViewModel";
import { MenuButton } from "../components/TitleView/MenuButton";
import { Notice } from "../components/common/Notice";
import "../ui/TitleView.css";

export const TitleView = observer(function TitleView({ onPlay }: { onPlay: () => void }) {
  return <main className="screen title-view">
    <header className="screen-header">タイトル画面</header>
    <div className="screen-body">
      <h1>モノマネバトル</h1>
      <MenuButton onClick={onPlay} disabled={roomVM.isLoading} />
      <Notice error={roomVM.error} isLoading={roomVM.isLoading} />
    </div>
  </main>;
});
