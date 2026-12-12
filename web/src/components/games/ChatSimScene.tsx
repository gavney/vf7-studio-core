import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCheck,
  ChevronLeft,
  Gem,
  Info,
  LayoutGrid,
  Paperclip,
  RotateCcw,
  Send,
  Settings,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { ChatSimConfig, ChatSimThread } from '../../types/game';
import { soundFx } from '../../utils/soundFx';

interface ChatSimSceneProps {
  config: ChatSimConfig;
  onWin?: () => void;
}

interface ChatMessageItem {
  id: string;
  sender: 'them' | 'me' | 'system';
  text: string;
  time: string;
  reactionLabel?: string;
}

interface ThreadRuntime {
  nodeId: string;
  messages: ChatMessageItem[];
  trust: number;
  stepsDone: number;
  finished: boolean;
  endingTitle?: string;
  endingSummary?: string;
  endingKind?: 'win' | 'neutral' | 'drama';
}

function nowTimeStr() {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export const ChatSimScene: React.FC<ChatSimSceneProps> = ({ config, onWin }) => {
  const [gems, setGems] = useState(config.startGems ?? 30);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [typingThreadId, setTypingThreadId] = useState<string | null>(null);
  const [showTutorial, setShowTutorial] = useState(true);
  const [tutorialStep, setTutorialStep] = useState<'pickChat' | 'pickReply' | 'done'>('pickChat');
  const [profileOpen, setProfileOpen] = useState(false);
  const [unlockedEndings, setUnlockedEndings] = useState<Record<string, string[]>>({});
  const [modalTab, setModalTab] = useState<'none' | 'trophies' | 'settings'>('none');
  const [muted, setMuted] = useState(false);
  const [fastTyping, setFastTyping] = useState(false);

  const [threadsState, setThreadsState] = useState<Record<string, ThreadRuntime>>(() => {
    const initial: Record<string, ThreadRuntime> = {};
    for (const th of config.threads) {
      initial[th.id] = {
        nodeId: th.startNodeId,
        messages: [
          {
            id: `${th.id}-intro`,
            sender: 'system',
            text: th.introContext,
            time: '',
          },
        ],
        trust: th.initialTrust,
        stepsDone: 0,
        finished: false,
      };
    }
    return initial;
  });

  const timersRef = useRef<number[]>([]);
  const feedEndRef = useRef<HTMLDivElement | null>(null);

  const clearScheduled = () => {
    timersRef.current.forEach((t) => window.clearTimeout(t));
    timersRef.current = [];
  };

  useEffect(() => clearScheduled, []);

  const activeThread: ChatSimThread | null = useMemo(
    () => config.threads.find((t) => t.id === activeThreadId) ?? null,
    [config.threads, activeThreadId]
  );
  const activeRuntime = activeThreadId ? threadsState[activeThreadId] : null;
  const currentNode =
    activeThread && activeRuntime ? activeThread.nodes[activeRuntime.nodeId] : null;

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeRuntime?.messages.length, typingThreadId]);

  const deliverNodeIncoming = (thread: ChatSimThread, nodeId: string) => {
    const node = thread.nodes[nodeId];
    if (!node) return;
    clearScheduled();

    if (node.incoming.length === 0) {
      setTypingThreadId(null);
      if (node.endingTitle) {
        finalizeEnding(thread.id, node.endingTitle, node.endingSummary, node.endingKind);
      }
      return;
    }

    setTypingThreadId(thread.id);
    let elapsed = 0;

    node.incoming.forEach((msg, idx) => {
      const stepDelay = fastTyping ? 180 : (msg.delayMs ?? 600);
      elapsed += stepDelay;
      const tid = window.setTimeout(() => {
        if (!muted) soundFx.pickup();
        setThreadsState((prev) => {
          const cur = prev[thread.id];
          if (!cur) return prev;
          const isLast = idx === node.incoming.length - 1;
          return {
            ...prev,
            [thread.id]: {
              ...cur,
              messages: [
                ...cur.messages,
                {
                  id: `${thread.id}-${nodeId}-${idx}-${Date.now()}`,
                  sender: 'them',
                  text: msg.text,
                  time: msg.time || nowTimeStr(),
                  reactionLabel: isLast ? node.reactionLabel : undefined,
                },
              ],
            },
          };
        });

        if (idx === node.incoming.length - 1) {
          setTypingThreadId(null);
          if (node.endingTitle) {
            finalizeEnding(thread.id, node.endingTitle, node.endingSummary, node.endingKind);
          }
        }
      }, elapsed);
      timersRef.current.push(tid);
    });
  };

  const finalizeEnding = (
    threadId: string,
    title: string,
    summary?: string,
    kind?: 'win' | 'neutral' | 'drama'
  ) => {
    setThreadsState((prev) => {
      const cur = prev[threadId];
      if (!cur) return prev;
      return {
        ...prev,
        [threadId]: {
          ...cur,
          finished: true,
          endingTitle: title,
          endingSummary: summary,
          endingKind: kind,
        },
      };
    });
    setUnlockedEndings((prev) => {
      const list = prev[threadId] ?? [];
      if (list.includes(title)) return prev;
      if (!muted) soundFx.win();
      onWin?.();
      return { ...prev, [threadId]: [...list, title] };
    });
  };

  const openThread = (thread: ChatSimThread) => {
    setActiveThreadId(thread.id);
    setProfileOpen(false);
    if (tutorialStep === 'pickChat') {
      setTutorialStep('pickReply');
    }
    const rt = threadsState[thread.id];
    if (rt && rt.messages.length === 1 && !typingThreadId) {
      deliverNodeIncoming(thread, thread.startNodeId);
    }
  };

  const handleChoose = (choiceIdx: number) => {
    if (!activeThread || !activeRuntime || !currentNode || typingThreadId) return;
    const choice = currentNode.choices[choiceIdx];
    if (!choice) return;

    if (choice.gemCost && gems < choice.gemCost) {
      if (!muted) soundFx.hit();
      return;
    }

    if (!muted) soundFx.click();
    if (tutorialStep !== 'done') {
      setTutorialStep('done');
    }

    if (choice.gemCost) {
      setGems((g) => Math.max(0, g - choice.gemCost!));
    }
    if (choice.gemReward) {
      setGems((g) => g + choice.gemReward!);
    }

    const nextNode = activeThread.nodes[choice.nextNodeId];
    setThreadsState((prev) => {
      const cur = prev[activeThread.id];
      if (!cur) return prev;
      return {
        ...prev,
        [activeThread.id]: {
          ...cur,
          nodeId: choice.nextNodeId,
          stepsDone: cur.stepsDone + 1,
          trust: Math.max(0, Math.min(100, cur.trust + (choice.trustDelta ?? 0))),
          messages: [
            ...cur.messages,
            {
              id: `${activeThread.id}-me-${Date.now()}`,
              sender: 'me',
              text: choice.text.replace(/^💎\s*/, '').replace(/\s*\(-\d+\s*💎\)$/, ''),
              time: nowTimeStr(),
            },
          ],
        },
      };
    });

    if (nextNode) {
      deliverNodeIncoming(activeThread, nextNode.id);
    }
  };

  const resetThread = (thread: ChatSimThread) => {
    clearScheduled();
    setTypingThreadId(null);
    setThreadsState((prev) => ({
      ...prev,
      [thread.id]: {
        nodeId: thread.startNodeId,
        messages: [
          {
            id: `${thread.id}-intro-${Date.now()}`,
            sender: 'system',
            text: thread.introContext,
            time: '',
          },
        ],
        trust: thread.initialTrust,
        stepsDone: 0,
        finished: false,
      },
    }));
    deliverNodeIncoming(thread, thread.startNodeId);
  };

  const totalUnlockedCount = Object.values(unlockedEndings).reduce(
    (acc, list) => acc + list.length,
    0
  );

  const threadProgressPct = activeRuntime
    ? Math.min(100, Math.max(1, activeRuntime.finished ? 100 : activeRuntime.stepsDone * 25 + 1))
    : 1;

  return (
    <div className="relative w-full h-full min-h-[540px] flex rounded-[14px] overflow-hidden bg-[#0E0E14] text-[#F1F5F9] border border-[#232436] select-none">
      {/* Левый сайдбар чатов (как на скриншотах ChatSim) */}
      <aside
        className={`${
          activeThreadId ? 'hidden md:flex' : 'flex'
        } w-full md:w-[290px] lg:w-[310px] shrink-0 flex-col bg-[#12121A] border-r border-[#222335]`}
      >
        <div className="px-4 py-3 flex items-center justify-between gap-2 border-b border-[#222335]">
          <div className="flex items-center gap-2">
            <span className="text-[16px] font-bold tracking-tight text-white">Чаты</span>
            <button
              type="button"
              onClick={() => {
                setGems((g) => g + 15);
                if (!muted) soundFx.pickup();
              }}
              title="Получить +15 кристаллов"
              className="h-7 px-2.5 rounded-full bg-[#1C1C2B] hover:bg-[#25253A] border border-[#31324D] flex items-center gap-1.5 text-[12px] font-bold text-[#A5B4FC] cursor-pointer"
            >
              <Gem className="w-3.5 h-3.5 text-[#38BDF8]" />
              <span className="font-mono-num">{gems}</span>
              <span className="text-[#21A038] text-[13px] leading-none">+</span>
            </button>
          </div>

          <div className="flex items-center gap-1 text-[#94A3B8]">
            <button
              type="button"
              onClick={() => setModalTab('none')}
              title="Все истории"
              className={`w-7 h-7 rounded-[7px] flex items-center justify-center cursor-pointer ${
                modalTab === 'none' ? 'bg-[#1F2033] text-white' : 'hover:bg-[#1B1C2B]'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setModalTab(modalTab === 'trophies' ? 'none' : 'trophies')}
              title="Открытые финалы"
              className={`relative w-7 h-7 rounded-[7px] flex items-center justify-center cursor-pointer ${
                modalTab === 'trophies' ? 'bg-[#1F2033] text-[#FACC15]' : 'hover:bg-[#1B1C2B]'
              }`}
            >
              <Trophy className="w-3.5 h-3.5" />
              {totalUnlockedCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-[#21A038] text-white text-[9px] font-bold flex items-center justify-center">
                  {totalUnlockedCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setModalTab(modalTab === 'settings' ? 'none' : 'settings')}
              title="Настройки"
              className={`w-7 h-7 rounded-[7px] flex items-center justify-center cursor-pointer ${
                modalTab === 'settings' ? 'bg-[#1F2033] text-white' : 'hover:bg-[#1B1C2B]'
              }`}
            >
              <Settings className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Список диалогов */}
        <div
          className={`flex-1 overflow-y-auto p-2 space-y-1 ${
            showTutorial && tutorialStep === 'pickChat'
              ? 'ring-2 ring-[#7C3AED]/70 ring-inset rounded-[10px]'
              : ''
          }`}
        >
          {config.threads.map((th) => {
            const rt = threadsState[th.id];
            const isSelected = activeThreadId === th.id;
            const isTypingHere = typingThreadId === th.id;
            const lastMsg = rt?.messages[rt.messages.length - 1];
            const preview = isTypingHere
              ? `${th.name.split(' ')[0]} печатает...`
              : lastMsg?.sender === 'system'
                ? th.subtitle
                : lastMsg?.text ?? th.subtitle;

            return (
              <button
                key={th.id}
                type="button"
                onClick={() => openThread(th)}
                className={`w-full p-2.5 rounded-[12px] flex items-center gap-3 text-left transition-all cursor-pointer border ${
                  isSelected
                    ? 'bg-[#221F38] border-[#6D28D9]/55 shadow-sm'
                    : 'bg-transparent border-transparent hover:bg-[#181824]'
                }`}
              >
                <div className="relative shrink-0">
                  {th.avatarUrl ? (
                    <img
                      src={th.avatarUrl}
                      alt={th.name}
                      className="w-11 h-11 rounded-full object-cover border border-white/15"
                    />
                  ) : (
                    <div
                      className="w-11 h-11 rounded-full flex items-center justify-center text-white font-bold"
                      style={{ backgroundColor: th.avatarTone }}
                    >
                      {th.name[0]}
                    </div>
                  )}
                  <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-[#22C55E] border-2 border-[#12121A]" />
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-bold text-white truncate">
                      {th.name}
                    </span>
                    <span className="text-[10.5px] text-[#64748B] shrink-0">
                      {rt?.finished ? 'финал' : 'сейчас'}
                    </span>
                  </div>
                  <div
                    className={`text-[12px] truncate mt-0.5 ${
                      isTypingHere ? 'text-[#A78BFA] font-medium' : 'text-[#94A3B8]'
                    }`}
                  >
                    {preview}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Подсказка о прогрессе внизу сайдбара */}
        <div className="px-3.5 py-2.5 border-t border-[#222335] text-[11px] text-[#94A3B8] flex items-center justify-between">
          <span>Открыто концовок:</span>
          <span className="font-mono-num text-[#4ADE80] font-semibold">
            {totalUnlockedCount} / {config.threads.length * 2}
          </span>
        </div>
      </aside>

      {/* Правая область переписки */}
      <section
        className={`${
          activeThreadId ? 'flex' : 'hidden md:flex'
        } flex-1 flex-col relative overflow-hidden bg-[#0E0E14]`}
        style={{
          backgroundImage:
            'radial-gradient(circle at 24% 20%, rgba(109, 40, 217, 0.14), transparent 46%), radial-gradient(circle at 80% 80%, rgba(33, 160, 56, 0.08), transparent 45%)',
        }}
      >
        {showTutorial && (
          <button
            type="button"
            onClick={() => setShowTutorial(false)}
            className="absolute top-[60px] right-3 z-30 px-3 py-1.5 rounded-full bg-[#25263A]/95 hover:bg-[#31334D] border border-white/15 text-[11.5px] font-semibold text-white cursor-pointer shadow"
          >
            Закрыть обучение
          </button>
        )}

        {!activeThread || !activeRuntime ? (
          /* Пустое состояние до выбора чата (скриншот 1) */
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-center gap-4">
            {showTutorial && (
              <div className="px-5 py-3 rounded-[14px] bg-[#24213B] border border-[#7C3AED]/45 text-white text-[15px] font-bold shadow-xl">
                👈 Открой чат — начни историю
              </div>
            )}
            <div className="w-12 h-12 rounded-full bg-[#191926] border border-[#2B2C42] flex items-center justify-center text-[#64748B]">
              <Send className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[15px] font-semibold text-[#CBD5E1]">Выберите чат</div>
              <p className="text-[12.5px] text-[#64748B] max-w-[260px] mt-1">
                Откройте переписку слева, чтобы продолжить общение.
              </p>
            </div>
          </div>
        ) : (
          <>
            {/* Шапка активного чата */}
            <header className="px-3.5 py-2.5 bg-[#13131D]/95 border-b border-[#222335] flex items-center justify-between gap-2 z-20">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => setActiveThreadId(null)}
                  className="md:hidden w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center text-white cursor-pointer"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={() => setProfileOpen((v) => !v)}
                  className="flex items-center gap-2.5 text-left group cursor-pointer min-w-0"
                >
                  {activeThread.avatarUrl ? (
                    <img
                      src={activeThread.avatarUrl}
                      alt={activeThread.name}
                      className="w-9 h-9 rounded-full object-cover border border-white/15 shrink-0"
                    />
                  ) : (
                    <div
                      className="w-9 h-9 rounded-full flex items-center justify-center font-bold text-white shrink-0"
                      style={{ backgroundColor: activeThread.avatarTone }}
                    >
                      {activeThread.name[0]}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="text-[13px] font-bold text-white truncate flex items-center gap-1.5 group-hover:text-[#A78BFA]">
                      <span className="truncate">{activeThread.phoneOrTag}</span>
                      <Info className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
                    </div>
                    <div className="text-[11px] font-medium">
                      {typingThreadId === activeThread.id ? (
                        <span className="text-[#A78BFA]">печатает...</span>
                      ) : (
                        <span className="text-[#22C55E]">{activeThread.statusText}</span>
                      )}
                    </div>
                  </div>
                </button>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                <div className="hidden sm:flex items-center gap-1.5 text-[11px] text-[#94A3B8]">
                  <div className="w-16 h-1.5 rounded-full bg-[#242538] overflow-hidden">
                    <div
                      className="h-full bg-[#21A038] transition-all"
                      style={{ width: `${threadProgressPct}%` }}
                    />
                  </div>
                  <span className="font-mono-num">{threadProgressPct}%</span>
                </div>
                <button
                  type="button"
                  onClick={() => resetThread(activeThread)}
                  title="Начать переписку заново"
                  className="w-8 h-8 rounded-full bg-[#1E1E2E] hover:bg-[#2B2C42] flex items-center justify-center text-[#CBD5E1] cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>
            </header>

            {/* Всплывашка профиля «Тапни — узнай о нём больше» */}
            {profileOpen && (
              <div className="mx-3.5 mt-2 p-3.5 rounded-[12px] bg-[#191927] border border-[#31324D] shadow-lg z-20 space-y-2 text-[12.5px]">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-white">{activeThread.name}</span>
                  <button
                    type="button"
                    onClick={() => setProfileOpen(false)}
                    className="text-[#94A3B8] hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <p className="text-[#CBD5E1] leading-snug">{activeThread.bio}</p>
                <div className="flex items-center gap-2 pt-1">
                  <span className="text-[11px] text-[#94A3B8]">Отношения / симпатия:</span>
                  <div className="flex-1 h-2 rounded-full bg-[#0F1018] overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-[#6D28D9] to-[#21A038] transition-all"
                      style={{ width: `${activeRuntime.trust}%` }}
                    />
                  </div>
                  <span className="font-mono-num text-[11px] font-bold text-[#4ADE80]">
                    {activeRuntime.trust}%
                  </span>
                </div>
              </div>
            )}

            {/* Лента сообщений */}
            <div className="flex-1 overflow-y-auto px-4 py-4 space-y-2.5">
              {activeRuntime.messages.map((m, idx) => {
                if (m.sender === 'system') {
                  return (
                    <div key={m.id} className="flex justify-center my-2">
                      <div className="max-w-[520px] px-4 py-2.5 rounded-[12px] bg-[#191A28]/90 border border-white/8 text-[12.5px] text-[#CBD5E1] leading-snug text-center">
                        {m.text}
                      </div>
                    </div>
                  );
                }

                if (m.sender === 'me') {
                  return (
                    <div key={m.id} className="flex justify-end">
                      <div className="max-w-[76%] px-3.5 py-2.5 rounded-[16px] rounded-br-[4px] bg-gradient-to-br from-[#7C3AED] to-[#6D28D9] text-white text-[13.5px] shadow-md">
                        <div>{m.text}</div>
                        <div className="mt-1 flex items-center justify-end gap-1 text-[10px] text-white/75 font-mono-num">
                          <span>{m.time}</span>
                          <CheckCheck className="w-3 h-3" />
                        </div>
                      </div>
                    </div>
                  );
                }

                const nextMsg = activeRuntime.messages[idx + 1];
                const showAvatar = !nextMsg || nextMsg.sender !== 'them';

                return (
                  <div key={m.id} className="space-y-1">
                    <div className="flex items-end gap-2">
                      <div className="w-7 h-7 shrink-0">
                        {showAvatar && activeThread.avatarUrl && (
                          <img
                            src={activeThread.avatarUrl}
                            alt=""
                            className="w-7 h-7 rounded-full object-cover border border-white/10"
                          />
                        )}
                      </div>
                      <div className="max-w-[74%] px-3.5 py-2.5 rounded-[16px] rounded-bl-[4px] bg-[#1C1D2A] border border-white/8 text-[#F1F5F9] text-[13.5px] shadow-sm">
                        <div>{m.text}</div>
                        <div className="mt-0.5 text-right text-[10px] text-[#64748B] font-mono-num">
                          {m.time}
                        </div>
                      </div>
                    </div>
                    {showTutorial && m.reactionLabel && (
                      <div className="flex justify-center pt-1">
                        <span className="px-3 py-1 rounded-full bg-[#1C1D2E] border border-[#6D28D9]/50 text-[11px] text-[#C4B5FD]">
                          {m.reactionLabel}
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}

              {typingThreadId === activeThread.id && (
                <div className="flex justify-center py-2">
                  <div className="px-3.5 py-1.5 rounded-full bg-[#1B1C2B] border border-white/10 text-[12px] text-[#94A3B8] flex items-center gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#A78BFA] animate-pulse" />
                    <span>{activeThread.name.split(' ')[0]} печатает...</span>
                  </div>
                </div>
              )}

              {/* Финальная карточка ветки */}
              {activeRuntime.finished && activeRuntime.endingTitle && (
                <div className="mt-3 p-4 rounded-[14px] bg-[#161E19] border border-[#21A038]/55 text-center space-y-2 max-w-[440px] mx-auto">
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#21A038]/20 text-[#4ADE80] text-[11px] font-bold">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{activeRuntime.endingTitle}</span>
                  </div>
                  <p className="text-[12.5px] text-[#E2E8F0] leading-snug">
                    {activeRuntime.endingSummary}
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => resetThread(activeThread)}
                      className="px-3.5 py-1.5 rounded-[9px] bg-[#21A038] hover:bg-[#1B872E] text-white text-[12px] font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Другая ветка
                    </button>
                  </div>
                </div>
              )}

              <div ref={feedEndRef} />
            </div>

            {/* Нижняя панель выбора ответов или строка ввода */}
            <div className="p-3 bg-[#12121B]/95 border-t border-[#222335] space-y-2">
              {showTutorial &&
                tutorialStep === 'pickReply' &&
                currentNode &&
                currentNode.choices.length > 0 &&
                !typingThreadId && (
                  <div className="flex justify-center">
                    <div className="px-4 py-1.5 rounded-full bg-[#24213B] border border-[#7C3AED]/50 text-white text-[12.5px] font-semibold shadow-lg">
                      👇 Тапни ответ — твой ход
                    </div>
                  </div>
                )}

              {currentNode && currentNode.choices.length > 0 && !typingThreadId ? (
                <div className="space-y-1.5">
                  {currentNode.choices.map((ch, idx) => {
                    const locked = Boolean(ch.gemCost && gems < ch.gemCost);
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        disabled={locked}
                        onClick={() => handleChoose(idx)}
                        className={`w-full px-3.5 py-2.5 rounded-[11px] border text-left text-[13px] font-medium flex items-center justify-between gap-2 transition-all cursor-pointer ${
                          locked
                            ? 'bg-[#171722] border-[#26273B] text-[#64748B] cursor-not-allowed'
                            : ch.gemCost
                              ? 'bg-[#221A3A] hover:bg-[#2C214B] border-[#7C3AED]/65 text-white'
                              : 'bg-[#191926] hover:bg-[#232438] border-[#2D2F48] hover:border-[#7C3AED]/70 text-[#F1F5F9]'
                        }`}
                      >
                        <span className="truncate">{ch.text}</span>
                        <span className="shrink-0 flex items-center gap-1.5 text-[11px] font-mono-num">
                          {ch.tag && (
                            <span className="px-1.5 py-0.5 rounded bg-[#7C3AED]/30 text-[#C4B5FD]">
                              {ch.tag}
                            </span>
                          )}
                          {ch.gemReward && !ch.gemCost && (
                            <span className="text-[#38BDF8]">+{ch.gemReward} 💎</span>
                          )}
                          <span className="text-[#94A3B8]">›</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="h-10 px-3 rounded-full bg-[#191A28] border border-[#282940] flex items-center justify-between text-[#64748B] text-[12.5px]">
                  <span className="flex items-center gap-2">
                    <Paperclip className="w-4 h-4" />
                    <span>
                      {typingThreadId
                        ? 'Ожидаем сообщение собеседника...'
                        : 'Выберите чат или начните новую ветку'}
                    </span>
                  </span>
                </div>
              )}
            </div>
          </>
        )}
      </section>

      {/* Модалки достижений и настроек */}
      {modalTab !== 'none' && (
        <div className="absolute inset-0 bg-black/75 z-40 flex items-center justify-center p-4">
          <div className="w-full max-w-[380px] rounded-[16px] bg-[#161622] border border-[#2D2E48] p-4 space-y-3 text-white shadow-2xl">
            <div className="flex items-center justify-between">
              <span className="font-bold text-[15px]">
                {modalTab === 'trophies' ? 'Открытые финалы' : 'Настройки мессенджера'}
              </span>
              <button
                type="button"
                onClick={() => setModalTab('none')}
                className="text-[#94A3B8] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {modalTab === 'trophies' ? (
              <div className="space-y-2 text-[12.5px]">
                {config.threads.map((th) => {
                  const list = unlockedEndings[th.id] ?? [];
                  return (
                    <div
                      key={th.id}
                      className="p-2.5 rounded-[10px] bg-[#1E1F30] border border-white/8"
                    >
                      <div className="font-semibold text-white">{th.name}</div>
                      {list.length === 0 ? (
                        <div className="text-[#64748B] text-[11.5px] mt-0.5">
                          Финалы пока не открыты
                        </div>
                      ) : (
                        <ul className="mt-1 space-y-0.5 text-[#4ADE80] text-[11.5px]">
                          {list.map((e) => (
                            <li key={e}>✓ {e}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-2.5 text-[13px]">
                <button
                  type="button"
                  onClick={() => setMuted((m) => !m)}
                  className="w-full px-3 py-2 rounded-[10px] bg-[#1E1F30] flex items-center justify-between cursor-pointer"
                >
                  <span>Звуки уведомлений</span>
                  {muted ? <VolumeX className="w-4 h-4 text-[#F87171]" /> : <Volume2 className="w-4 h-4 text-[#4ADE80]" />}
                </button>
                <button
                  type="button"
                  onClick={() => setFastTyping((f) => !f)}
                  className="w-full px-3 py-2 rounded-[10px] bg-[#1E1F30] flex items-center justify-between cursor-pointer"
                >
                  <span>Быстрый набор текста</span>
                  <span className="font-mono-num text-[#38BDF8]">
                    {fastTyping ? 'ВКЛ' : 'ВЫКЛ'}
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
