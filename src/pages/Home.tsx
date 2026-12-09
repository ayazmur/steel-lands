import { useEffect, useMemo, useState, type FormEvent, type PointerEvent, type ReactNode } from "react";
import {
  ArrowLeft, ArrowRight, ChevronUp, Crosshair, Heart, Pause, Play, RotateCcw,
  ScanLine, Shield, Sparkles, Sword, Trophy, Volume2, VolumeX, Wind, Zap, Home as HomeIcon,
} from "lucide-react";
import { gameCommand, setTouchControl, startGame, stopGame } from "@/game/boot";
import { initialHud, type GameCommand, type HudState, type TouchControl } from "@/game/types";
import { highScore, localRuns } from "@/game/storage";
import { isNativeApp } from "@/game/native";
import { trpc } from "@/providers/trpc";

function Meter({ value, max, tone, icon }: { value: number; max: number; tone: string; icon: ReactNode }) {
  return (
    <div className={`meter meter-${tone}`}>
      <span className="meter-icon">{icon}</span>
      <div className="meter-track"><span style={{ width: `${Math.max(0, Math.min(100, (value / max) * 100))}%` }} /></div>
      <span className="meter-value">{Math.ceil(value)}</span>
    </div>
  );
}

function Leaderboard({ compact = false, revision = 0 }: { compact?: boolean; revision?: number }) {
  const runs = trpc.runs.list.useQuery(undefined, {
    enabled: !isNativeApp,
    retry: 1,
    refetchOnWindowFocus: false,
    refetchOnMount: "always",
  });
  const nativeRuns = useMemo(() => isNativeApp ? localRuns.list() : [], [revision]);
  const data = isNativeApp ? nativeRuns : runs.data;
  return (
    <section className={`leaderboard ${compact ? "leaderboard-compact" : ""}`} aria-label="Лучшие экспедиции">
      <div className="leaderboard-heading">
        <Trophy size={18} aria-hidden="true" />
        <h2>Лучшие экспедиции</h2>
        <span>{isNativeApp ? "НА ЭТОМ УСТРОЙСТВЕ" : "ОБЩАЯ ТАБЛИЦА"}</span>
      </div>
      {!isNativeApp && runs.isLoading && <p className="board-message">Получаем записи…</p>}
      {!isNativeApp && runs.isError && <p className="board-message">Таблица временно недоступна. Результат сохранится локально.</p>}
      {data && data.length === 0 && <p className="board-message">Здесь появится первый следопыт.</p>}
      {data && data.length > 0 && (
        <ol className="run-list">
          {data.map((run, index) => (
            <li key={run.id}>
              <span className="run-rank">{String(index + 1).padStart(2, "0")}</span>
              <span className="run-name">{run.hunterName}<small>{run.machines} машин · {Math.floor(run.timeSeconds / 60)}:{String(run.timeSeconds % 60).padStart(2, "0")}</small></span>
              <strong>{run.score.toLocaleString("ru-RU")}</strong>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function ActionButton({ command, label, children, className = "" }: { command: GameCommand; label: string; children: ReactNode; className?: string }) {
  return (
    <button
      type="button"
      className={`touch-action ${className}`}
      aria-label={label}
      onPointerDown={(event) => { event.preventDefault(); gameCommand(command); }}
      onContextMenu={(event) => event.preventDefault()}
    >
      {children}<span>{label}</span>
    </button>
  );
}

function MoveButton({ control, label, children }: { control: TouchControl; label: string; children: ReactNode }) {
  const release = (event: PointerEvent<HTMLButtonElement>) => {
    event.preventDefault();
    setTouchControl(control, false);
  };
  return (
    <button
      type="button"
      className="move-button"
      aria-label={label}
      onPointerDown={(event) => { event.preventDefault(); event.currentTarget.setPointerCapture(event.pointerId); setTouchControl(control, true); }}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={() => setTouchControl(control, false)}
      onContextMenu={(event) => event.preventDefault()}
    >{children}</button>
  );
}

export default function Home() {
  const [hud, setHud] = useState<HudState>(initialHud);
  const [name, setName] = useState("Следопыт");
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [localRevision, setLocalRevision] = useState(0);
  const createRun = trpc.runs.create.useMutation();
  const utils = trpc.useUtils();

  useEffect(() => {
    const canvas = document.getElementById("game-canvas") as HTMLCanvasElement | null;
    if (!canvas) return;
    startGame(canvas, setHud);
    return () => stopGame();
  }, []);

  useEffect(() => {
    if (hud.phase === "playing") { setSaved(false); setSaveError(""); }
  }, [hud.phase]);

  const submitRun = async (event: FormEvent) => {
    event.preventDefault();
    if (saved || createRun.isPending) return;
    if (name.trim().length < 2) { setSaveError("Введите имя длиной хотя бы 2 символа."); return; }
    setSaveError("");
    if (isNativeApp) {
      localRuns.create({
        hunterName: name.trim(), score: hud.score, timeSeconds: Math.floor(hud.elapsed),
        machines: hud.kills, victory: hud.phase === "victory",
      });
      setSaved(true);
      setLocalRevision((value) => value + 1);
      return;
    }
    try {
      await createRun.mutateAsync({
        name: name.trim(), score: hud.score, timeSeconds: Math.floor(hud.elapsed),
        machines: hud.kills, victory: hud.phase === "victory",
      });
      setSaved(true);
      await utils.runs.list.invalidate();
    } catch {
      setSaveError("Не удалось отправить запись. Лучший результат сохранён на этом устройстве.");
    }
  };

  const inRun = hud.phase !== "title" && hud.phase !== "gameover" && hud.phase !== "victory";
  const ended = hud.phase === "gameover" || hud.phase === "victory";
  const minutes = Math.floor(hud.elapsed / 60);
  const seconds = String(Math.floor(hud.elapsed % 60)).padStart(2, "0");

  return (
    <main id="game-root">
      <canvas id="game-canvas" aria-label="Стальные Земли — двумерная игра про охотницу и машины" />
      <div id="ui-overlay">
        {inRun && (
          <div className="hud" aria-live="polite">
            <div className="hud-left">
              <div className="hunter-tag"><span>НАРА</span><small>СЛЕДОПЫТ</small></div>
              <Meter value={hud.hp} max={hud.maxHp} tone="health" icon={<Heart size={15} />} />
              <Meter value={hud.stamina} max={100} tone="stamina" icon={<Wind size={15} />} />
              <Meter value={hud.focus} max={100} tone={hud.focusActive ? "focus active" : "focus"} icon={<ScanLine size={15} />} />
              <div className="resources"><span><Sparkles size={14} />{hud.shards}</span><span><Zap size={14} />{hud.traps}</span></div>
            </div>
            <div className="objective-panel">
              <span>{hud.zone}</span>
              <strong>{hud.objective}</strong>
              <small>{hud.kills}/{hud.totalMachines} машин · {minutes}:{seconds} · {hud.score.toLocaleString("ru-RU")} очков</small>
            </div>
            <div className="hud-buttons">
              <button type="button" onClick={() => gameCommand("mute")} aria-label={hud.muted ? "Включить звук" : "Выключить звук"}>{hud.muted ? <VolumeX /> : <Volume2 />}</button>
              <button type="button" onClick={() => gameCommand("pause")} aria-label="Пауза"><Pause /></button>
            </div>
            {hud.zone === "Гнездо грозы" && hud.bossHp > 0 && (
              <div className="boss-meter"><span>{hud.bossName}</span><div><i style={{ width: `${(hud.bossHp / hud.bossMaxHp) * 100}%` }} /></div><small>{Math.ceil(hud.bossHp)} / {hud.bossMaxHp}</small></div>
            )}
          </div>
        )}

        {hud.notice && hud.phase === "playing" && <div className="game-notice"><ScanLine size={17} />{hud.notice}</div>}
        {hud.phase === "playing" && <div className="desktop-hint">A/D — движение · SPACE — прыжок · SHIFT — рывок · ЛКМ/J — лук · K — копьё · Q — фокус · E — ловушка</div>}

        {hud.phase === "playing" && (
          <div className="touch-controls" aria-label="Сенсорное управление">
            <div className="move-controls"><MoveButton control="left" label="Влево"><ArrowLeft /></MoveButton><MoveButton control="right" label="Вправо"><ArrowRight /></MoveButton></div>
            <div className="action-controls">
              <ActionButton command="scan" label="Фокус" className={hud.focusActive ? "is-active" : ""}><ScanLine /></ActionButton>
              <ActionButton command="trap" label="Ловушка"><Zap /></ActionButton>
              <ActionButton command="dodge" label="Рывок"><Wind /></ActionButton>
              <ActionButton command="spear" label="Копьё"><Sword /></ActionButton>
              <ActionButton command="bow" label="Лук" className="primary-action"><Crosshair /></ActionButton>
              <ActionButton command="jump" label="Прыжок"><ChevronUp /></ActionButton>
            </div>
          </div>
        )}

        {hud.phase === "title" && (
          <div className="title-screen screen-scroll">
            <div className="title-layout">
              <section className="title-copy">
                <div className="title-mark"><span /><i /><span /></div>
                <p className="eyebrow">ОРИГИНАЛЬНОЕ 2D-ПРИКЛЮЧЕНИЕ</p>
                <h1>СТАЛЬНЫЕ<br /><em>ЗЕМЛИ</em></h1>
                <p className="title-description">Мир вернула природа. Его тайны стерегут машины. Сканируйте броню, разрушайте узлы и пройдите путь до сердца грозы.</p>
                <button className="start-button" type="button" onClick={() => gameCommand("start")}><Play fill="currentColor" />НАЧАТЬ ЭКСПЕДИЦИЮ<span>SPACE</span></button>
                <div className="title-controls"><span>A D</span> движение <span>ЛКМ</span> лук <span>Q</span> сканер <span>K</span> копьё</div>
                <p className="local-best">Ваш локальный рекорд: <strong>{highScore.get().toLocaleString("ru-RU")}</strong></p>
              </section>
              <Leaderboard revision={localRevision} />
            </div>
            <div className="title-footer"><span>3 региона</span><i /><span>4 типа машин</span><i /><span>Тактический фокус</span><i /><span>Сенсорное управление</span></div>
          </div>
        )}

        {hud.phase === "paused" && (
          <div className="modal-screen">
            <section className="menu-panel" role="dialog" aria-modal="true" aria-labelledby="pause-title">
              <p className="eyebrow">ЭКСПЕДИЦИЯ ОСТАНОВЛЕНА</p><h2 id="pause-title">Пауза</h2>
              <button className="menu-primary" type="button" onClick={() => gameCommand("resume")}><Play />Продолжить</button>
              <button type="button" onClick={() => gameCommand("restart")}><RotateCcw />Начать заново</button>
              <button type="button" onClick={() => gameCommand("title")}><HomeIcon />В главное меню</button>
              <button type="button" onClick={() => gameCommand("mute")}>{hud.muted ? <VolumeX /> : <Volume2 />}{hud.muted ? "Включить звук" : "Выключить звук"}</button>
            </section>
          </div>
        )}

        {hud.phase === "upgrade" && (
          <div className="modal-screen upgrade-screen">
            <section className="upgrade-panel" role="dialog" aria-modal="true" aria-labelledby="upgrade-title">
              <p className="eyebrow">МАШИННЫЙ УЗЕЛ ПЕРЕНАСТРОЕН</p><h2 id="upgrade-title">Выберите улучшение</h2>
              <p>Костёр восстановил часть здоровья. Один модуль можно встроить прямо сейчас.</p>
              <div className="upgrade-grid">
                <button type="button" onClick={() => gameCommand("upgrade-health")}><Heart /><strong>Плетёная броня</strong><span>+30 к максимуму здоровья и полное лечение</span><small>{hud.upgrades.includes("health") ? "УЛУЧШЕНИЕ МОДУЛЯ" : "НОВЫЙ МОДУЛЬ"}</small></button>
                <button type="button" onClick={() => gameCommand("upgrade-bow")}><Crosshair /><strong>Усиленная тетива</strong><span>+35% к урону всех стрел и разрушению узлов</span><small>{hud.upgrades.includes("bow") ? "УЛУЧШЕНИЕ МОДУЛЯ" : "НОВЫЙ МОДУЛЬ"}</small></button>
                <button type="button" onClick={() => gameCommand("upgrade-trap")}><Zap /><strong>Разрядник</strong><span>+1 ловушка, дольше оглушение и больше урона</span><small>{hud.upgrades.includes("trap") ? "УЛУЧШЕНИЕ МОДУЛЯ" : "НОВЫЙ МОДУЛЬ"}</small></button>
              </div>
            </section>
          </div>
        )}

        {ended && (
          <div className="modal-screen end-screen screen-scroll">
            <section className={`end-panel ${hud.phase === "victory" ? "victory" : "defeat"}`} role="dialog" aria-modal="true" aria-labelledby="end-title">
              <div className="end-emblem">{hud.phase === "victory" ? <Trophy /> : <Shield />}</div>
              <p className="eyebrow">{hud.phase === "victory" ? "СИГНАЛ ПРЕДТЕЧ ВОССТАНОВЛЕН" : "СИГНАЛ СЛЕДОПЫТА ПОТЕРЯН"}</p>
              <h2 id="end-title">{hud.phase === "victory" ? "Гроза отступила" : "Экспедиция окончена"}</h2>
              <p>{hud.phase === "victory" ? "Громозверь повержен. Зелёные тропы снова принадлежат людям." : "Машины сохраняют контроль над этой тропой. Измените тактику и попробуйте снова."}</p>
              <div className="run-stats"><div><strong>{hud.score.toLocaleString("ru-RU")}</strong><span>ОЧКОВ</span></div><div><strong>{hud.kills}/{hud.totalMachines}</strong><span>МАШИН</span></div><div><strong>{minutes}:{seconds}</strong><span>ВРЕМЯ</span></div></div>
              <form className="save-run" onSubmit={submitRun}>
                <label htmlFor="hunter-name">{isNativeApp ? "Имя для локальной таблицы" : "Имя для таблицы рекордов"}</label>
                <div><input id="hunter-name" value={name} maxLength={24} onChange={(event) => setName(event.target.value)} disabled={saved} /><button type="submit" disabled={saved || (!isNativeApp && createRun.isPending)}>{saved ? "СОХРАНЕНО" : !isNativeApp && createRun.isPending ? "ОТПРАВКА…" : "ЗАПИСАТЬ"}</button></div>
                {saveError && <p className="form-error">{saveError}</p>}
              </form>
              <div className="end-actions"><button className="menu-primary" type="button" onClick={() => gameCommand("restart")}><RotateCcw />Новая экспедиция</button><button type="button" onClick={() => gameCommand("title")}><HomeIcon />Главное меню</button></div>
            </section>
          </div>
        )}
      </div>
    </main>
  );
}
