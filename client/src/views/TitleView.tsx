import { observer } from "mobx-react-lite";
import { roomVM } from "../viewmodels/RoomViewModel";
import { MenuButton } from "../components/TitleView/MenuButton";
import { Notice } from "../components/common/Notice";
import "../ui/TitleView.css";
import { playClickSound } from "../utils/sound";

// ふにゃふにゃ波打つ集中線（恥ずかしさ・ソワソワ感の演出）
function WobblySunburst() {
  const rays = Array.from({ length: 16 }, (_, i) => i * 22.5);

  return (
    <svg
      className="wobbly-sunburst"
      viewBox="-500 -500 1000 1000"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <defs>
        {/* 線をふにゃふにゃに歪ませるSVGフィルター */}
        <filter id="wobble-filter">
          <feTurbulence
            type="turbulence"
            baseFrequency="0.012"
            numOctaves="2"
            seed="3"
            result="turbulence"
          />
          <feDisplacementMap
            in="SourceGraphic"
            in2="turbulence"
            scale="28"
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>
      </defs>

      <g filter="url(#wobble-filter)">
        {rays.map((angle) => (
          <polygon
            key={angle}
            points="0,0 -55,-750 55,-750"
            fill="#e9d5ff"
            transform={`rotate(${angle})`}
          />
        ))}
      </g>
    </svg>
  );
}

// ポーズをとる人たちのSVGイラスト（オレンジ×太黒フチ）
function PoseSilhouettes() {
  return (
    <div className="pose-bg" aria-hidden="true">
      {/* 左側の3人 */}
      <div className="pose-line left-line">
        <svg className="pose-char bounce-1" viewBox="0 0 100 140">
          <circle cx="50" cy="24" r="14" />
          <path d="M22 8 L38 45 L62 45 L78 8" strokeWidth="12" strokeLinecap="round" fill="none" />
          <rect x="36" y="42" width="28" height="44" rx="10" />
          <path d="M42 84 L32 130 M58 84 L68 130" strokeWidth="13" strokeLinecap="round" />
        </svg>
        <svg className="pose-char bounce-2" viewBox="0 0 100 140">
          <circle cx="50" cy="24" r="14" />
          <path d="M20 45 L38 48 L62 45 L82 12" strokeWidth="12" strokeLinecap="round" fill="none" />
          <rect x="36" y="42" width="28" height="44" rx="10" />
          <path d="M42 84 L35 130 M58 84 L80 105 L62 122" strokeWidth="13" strokeLinecap="round" fill="none" />
        </svg>
        <svg className="pose-char bounce-3" viewBox="0 0 100 140">
          <circle cx="54" cy="24" r="14" />
          <path d="M18 28 L40 46 L64 46 L82 65" strokeWidth="12" strokeLinecap="round" fill="none" />
          <rect x="38" y="42" width="28" height="44" rx="10" />
          <path d="M44 84 L30 128 M58 84 L74 128" strokeWidth="13" strokeLinecap="round" />
        </svg>
      </div>

      {/* 右側の3人 */}
      <div className="pose-line right-line">
        <svg className="pose-char bounce-2" viewBox="0 0 100 140">
          <circle cx="50" cy="24" r="14" />
          <path d="M18 12 L38 45 L62 48 L80 45" strokeWidth="12" strokeLinecap="round" fill="none" />
          <rect x="36" y="42" width="28" height="44" rx="10" />
          <path d="M42 84 L20 105 L38 122 M58 84 L65 130" strokeWidth="13" strokeLinecap="round" fill="none" />
        </svg>
        <svg className="pose-char bounce-3" viewBox="0 0 100 140">
          <circle cx="50" cy="24" r="14" />
          <path d="M22 8 L38 45 L62 45 L78 8" strokeWidth="12" strokeLinecap="round" fill="none" />
          <rect x="36" y="42" width="28" height="44" rx="10" />
          <path d="M42 84 L32 130 M58 84 L68 130" strokeWidth="13" strokeLinecap="round" />
        </svg>
        <svg className="pose-char bounce-1" viewBox="0 0 100 140">
          <circle cx="46" cy="24" r="14" />
          <path d="M18 65 L36 46 L60 46 L82 28" strokeWidth="12" strokeLinecap="round" fill="none" />
          <rect x="34" y="42" width="28" height="44" rx="10" />
          <path d="M42 84 L26 128 M56 84 L70 128" strokeWidth="13" strokeLinecap="round" />
        </svg>
      </div>
    </div>
  );
}

export const TitleView = observer(function TitleView({ onPlay }: { onPlay: () => void }) {
  return (
    <main className="title-stage">
      {/* 70% ベース：淡い紫のふにゃふにゃ集中線 */}
      <WobblySunburst />

      {/* 25% メイン：オレンジのポーズ人たち */}
      <PoseSilhouettes />

      {/* 中央コンテンツ（タイトルを上に引き上げて大きく配置） */}
      <div className="title-center">
        <div className="title-badge">全身なりきり対戦アクション！</div>
        <h1 className="hero-title">
          <span>モノマネ</span>
          <span>バトル！</span>
        </h1>

        {/* 5% アクセント：名前入力欄＆ボタン */}
        <div className="title-actions">
          <div className="name-input-wrapper">
            <label htmlFor="player-name-input" className="name-input-label">
              プレイヤー名
            </label>
            <input
              id="player-name-input"
              type="text"
              className="name-input"
              value={roomVM.playerName}
              onChange={(e) => roomVM.setPlayerName(e.target.value)}
              placeholder="なまえを入力（例：たろう）"
              maxLength={10}
              disabled={roomVM.isLoading}
            />
          </div>

          <MenuButton
            onClick={() => {
              playClickSound();
              onPlay();
            }}
            disabled={roomVM.isLoading}
          />
          <Notice error={roomVM.error} isLoading={roomVM.isLoading} />
        </div>
      </div>
    </main>
  );
});


