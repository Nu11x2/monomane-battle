import { useEffect, useRef, useState } from "react";
import { observer } from "mobx-react-lite";
import { roomVM } from "./viewmodels/RoomViewModel";
import { TitleView } from "./views/TitleView";
import { RoomView } from "./views/RoomView";
import { WaitingView } from "./views/WaitingView";

type Screen = "title" | "choice" | "input";

const App = observer(function App() {
  const [screen, setScreen] = useState<Screen>("title");
  const { isJoined, isConnected, playerCount } = roomVM;
  const previous = useRef({ isJoined, isConnected });

  useEffect(() => {
    roomVM.start();
    return () => roomVM.dispose();
  }, []);

  useEffect(() => {
    if ((previous.current.isJoined && !isJoined) ||
        (previous.current.isConnected && !isConnected)) {
      setScreen("choice");
    }
    previous.current = { isJoined, isConnected };
  }, [isJoined, isConnected]);

  if (isJoined && playerCount === 2) return <WaitingView />;
  if (isJoined && playerCount === 1) return <RoomView mode="display" />;
  if (screen === "title") return <TitleView onPlay={() => setScreen("choice")} />;
  return <RoomView mode={screen} onSearch={() => setScreen("input")}
    onBack={() => setScreen(screen === "input" ? "choice" : "title")} />;
});

export default App;
