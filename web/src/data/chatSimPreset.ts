import type { CatalogGame, ChatSimConfig } from '../types/game';

export const CHATSIM_CONFIG: ChatSimConfig = {
  subtitle: 'Интерактивный мессенджер с ветвящимся сюжетом и концовками',
  startGems: 30,
  threads: [
    {
      id: 'ex-mark',
      name: 'БЫВШИЙ 💀',
      subtitle: 'Бывший',
      phoneOrTag: '+7 (807) 243-18-55 (БЫВШИЙ)',
      avatarUrl: '/assets/chat/avatar-mark.png',
      avatarTone: '#6366F1',
      statusText: 'в сети',
      bio: 'Марк, 21 год. Любит ночной кофе, гитару и делать вид, что всё контролирует. Три месяца назад написал «мне стало скучно» и пропал.',
      introContext:
        'Марк — твой бывший. Бросил три месяца назад: «мне стало скучно». Сейчас он первый написал. Куда поведёшь диалог — решай.',
      startNodeId: 'start',
      initialTrust: 20,
      nodes: {
        start: {
          id: 'start',
          incoming: [
            { text: 'Не пиши мне больше', time: '12:30', delayMs: 450 },
            { text: 'Вообще никогда', time: '12:30', delayMs: 600 },
            { text: 'Понятно?', time: '12:30', delayMs: 650 },
          ],
          choices: [
            {
              id: 'c1',
              text: 'Ты сам мне написал...',
              nextNodeId: 'wrote_first',
              gemReward: 10,
              trustDelta: 8,
            },
            {
              id: 'c2',
              text: '????',
              nextNodeId: 'confused_reply',
              gemReward: 10,
              trustDelta: 4,
            },
          ],
        },
        wrote_first: {
          id: 'wrote_first',
          incoming: [
            { text: 'Блин', time: '12:30', delayMs: 600 },
            { text: 'Это не тебе', time: '12:30', delayMs: 700 },
            { text: 'Я думал у меня твой номер удалён', time: '12:30', delayMs: 850 },
          ],
          reactionLabel: 'Это его реакция на твой ответ',
          choices: [
            {
              id: 'c3',
              text: 'И ты решил это проверить?',
              nextNodeId: 'checked_fast',
              gemReward: 5,
              trustDelta: 12,
            },
            {
              id: 'c4',
              text: 'Ладно, удаляй сейчас. Пока.',
              nextNodeId: 'cold_cutoff',
              gemReward: 15,
              trustDelta: -15,
            },
          ],
        },
        confused_reply: {
          id: 'confused_reply',
          incoming: [
            { text: 'Ой, стоп...', time: '12:30', delayMs: 550 },
            { text: 'Не тот чат открыл 🤦‍♂️', time: '12:30', delayMs: 750 },
            { text: 'Ну раз уж открыл — как ты вообще?', time: '12:31', delayMs: 800 },
          ],
          reactionLabel: 'Это его реакция на твой ответ',
          choices: [
            {
              id: 'c5',
              text: 'У меня всё супер, а ты всё путаешь?',
              nextNodeId: 'checked_fast',
              gemReward: 8,
              trustDelta: 10,
            },
            {
              id: 'c6',
              text: '💎 Скинуть кружок из шикарного ресторана (-15 💎)',
              nextNodeId: 'vip_flex',
              gemCost: 15,
              trustDelta: 22,
              tag: 'Премиум-ход',
            },
          ],
        },
        checked_fast: {
          id: 'checked_fast',
          incoming: [
            { text: 'Ты ответила быстро', time: '12:31', delayMs: 650 },
            { text: 'Значит телефон в руках', time: '12:31', delayMs: 650 },
            { text: 'Кстати, твоя толстовка всё ещё у меня в шкафу лежит...', time: '12:31', delayMs: 900 },
          ],
          choices: [
            {
              id: 'c7',
              text: 'Привози в 19:00 к кофейне у парка, заберу',
              nextNodeId: 'coffee_meet',
              gemReward: 10,
              trustDelta: 20,
            },
            {
              id: 'c8',
              text: 'Оставь себе, мне уже подарили новую 😉',
              nextNodeId: 'jealous_hook',
              gemReward: 12,
              trustDelta: 15,
            },
            {
              id: 'c9',
              text: '💎 Заказать курьера на его адрес прямо сейчас (-10 💎)',
              nextNodeId: 'courier_boss',
              gemCost: 10,
              trustDelta: -5,
              tag: 'Эффектно',
            },
          ],
        },
        vip_flex: {
          id: 'vip_flex',
          incoming: [
            { text: 'Ого... это где ты?', time: '12:31', delayMs: 650 },
            { text: 'Выглядишь просто нереально честно говоря 😳', time: '12:32', delayMs: 850 },
            { text: 'Можно мне 15 минут вечером пересечься, отдам твою флешку и кофту?', time: '12:32', delayMs: 900 },
          ],
          choices: [
            {
              id: 'c10',
              text: 'Хорошо, 15 минут на набережной в 20:00',
              nextNodeId: 'end_reunion',
              gemReward: 25,
              trustDelta: 30,
            },
            {
              id: 'c11',
              text: 'Оставь на вахте, у меня планы поинтереснее',
              nextNodeId: 'end_queen',
              gemReward: 25,
              trustDelta: -10,
            },
          ],
        },
        coffee_meet: {
          id: 'coffee_meet',
          incoming: [
            { text: 'Буду ровно в 19:00', time: '12:32', delayMs: 650 },
            { text: 'И закажу твой любимый раф с солёной карамелью, если не против ☕', time: '12:32', delayMs: 850 },
          ],
          choices: [
            {
              id: 'c12',
              text: 'Не против. Посмотрим, что ты скажешь вживую.',
              nextNodeId: 'end_reunion',
              gemReward: 20,
              trustDelta: 25,
            },
            {
              id: 'c13',
              text: 'Только кофе — и без обещаний 😉',
              nextNodeId: 'end_mystery_spark',
              gemReward: 25,
              trustDelta: 18,
            },
          ],
        },
        jealous_hook: {
          id: 'jealous_hook',
          incoming: [
            { text: 'Кто подарил? 🤔', time: '12:32', delayMs: 550 },
            { text: 'Подожди, я реально скучал все три месяца. Зря написал ту чушь весной...', time: '12:33', delayMs: 900 },
          ],
          choices: [
            {
              id: 'c14',
              text: 'Поздно вспоминать, Марк. Двигаюсь дальше.',
              nextNodeId: 'end_queen',
              gemReward: 25,
              trustDelta: -20,
            },
            {
              id: 'c15',
              text: 'Дам один шанс извиниться лично сегодня вечером.',
              nextNodeId: 'end_reunion',
              gemReward: 20,
              trustDelta: 25,
            },
          ],
        },
        cold_cutoff: {
          id: 'cold_cutoff',
          incoming: [
            { text: 'Стой, подожди!', time: '12:31', delayMs: 600 },
            { text: 'Серьёзно даже не узнаешь зачем я написал?', time: '12:31', delayMs: 800 },
          ],
          choices: [
            {
              id: 'c16',
              text: 'Неинтересно. Удачи.',
              nextNodeId: 'end_queen',
              gemReward: 20,
              trustDelta: -20,
            },
            {
              id: 'c17',
              text: 'У тебя 20 секунд написать суть.',
              nextNodeId: 'jealous_hook',
              gemReward: 10,
              trustDelta: 10,
            },
          ],
        },
        courier_boss: {
          id: 'courier_boss',
          incoming: [
            { text: 'Ты серьёзно вызвала курьера ко мне домой?! 😅', time: '12:32', delayMs: 700 },
            { text: 'Окей, оценил ход. Положил внутрь ещё записку, прочитай...', time: '12:32', delayMs: 850 },
          ],
          choices: [
            {
              id: 'c18',
              text: 'Посмотрим, что за записка',
              nextNodeId: 'end_mystery_spark',
              gemReward: 30,
              trustDelta: 16,
            },
          ],
        },
        end_reunion: {
          id: 'end_reunion',
          incoming: [
            { text: 'Обещаю, в этот раз скучно точно не будет ✨', time: '12:33', delayMs: 750 },
            { text: 'До вечера!', time: '12:33', delayMs: 550 },
          ],
          choices: [],
          endingTitle: 'Финал 1/3: Второе дыхание',
          endingKind: 'win',
          endingSummary: 'Марк понял свою ошибку и пригласил тебя на тёплую встречу. Начинается новая глава!',
        },
        end_queen: {
          id: 'end_queen',
          incoming: [
            { text: 'Понял. Заслужил такой ответ...', time: '12:33', delayMs: 750 },
          ],
          choices: [],
          endingTitle: 'Финал 2/3: Стальные границы',
          endingKind: 'drama',
          endingSummary: 'Ты не повелась на дешёвые манипуляции, сохранила уверенность и забрала +25 кристаллов!',
        },
        end_mystery_spark: {
          id: 'end_mystery_spark',
          incoming: [
            { text: 'Читаешь — улыбнёшься. Жду твоего сообщения вечером 👀', time: '12:34', delayMs: 800 },
          ],
          choices: [],
          endingTitle: 'Финал 3/3: Интрига на вечер',
          endingKind: 'neutral',
          endingSummary: 'Ты перехватила инициативу: теперь интрига на твоей стороне!',
        },
      },
    },
    {
      id: 'bff-alina',
      name: 'ПОДРУЖАНЯ ❤️',
      subtitle: 'Лучшая подруга',
      phoneOrTag: '@alina_bff',
      avatarUrl: '/assets/chat/avatar-alina.png',
      avatarTone: '#EC4899',
      statusText: 'в сети',
      bio: 'Алина — генератор катастроф и лучших идей в университете. Всегда опаздывает на первую пару с горячим рафом.',
      introContext:
        'Алина попала в экстренную ситуацию за 10 минут до презентации диплома. Помоги ей выбраться сухой (буквально)!',
      startNodeId: 'a_start',
      initialTrust: 82,
      nodes: {
        a_start: {
          id: 'a_start',
          incoming: [
            { text: 'СОС!!', time: '09:14', delayMs: 400 },
            { text: 'Зашла в универ — сразу пролила кофе на БЕЛУЮ рубашку 😭', time: '09:14', delayMs: 700 },
            { text: 'Через 12 минут защита проекта перед комиссией!', time: '09:14', delayMs: 700 },
          ],
          choices: [
            {
              id: 'ac1',
              text: 'Беги в аудиторию 204, у меня в шкафчике запасной пиджак!',
              nextNodeId: 'a_jacket',
              gemReward: 10,
              trustDelta: 10,
            },
            {
              id: 'ac2',
              text: 'Переверни это в концепт: «Дизайн кофе-арт» 😂',
              nextNodeId: 'a_art',
              gemReward: 12,
              trustDelta: 6,
            },
          ],
        },
        a_jacket: {
          id: 'a_jacket',
          incoming: [
            { text: 'ТЫ МОЙ АНГЕЛ ХРАНИТЕЛЬ!!', time: '09:15', delayMs: 550 },
            { text: 'Уже лечу по лестнице. Кстати, там декан спрашивал кто делал интерактивный график...', time: '09:16', delayMs: 800 },
          ],
          choices: [
            {
              id: 'ac3',
              text: 'Скидываю шпаргалку по цифрам в файл прямо сейчас!',
              nextNodeId: 'a_end_success',
              gemReward: 20,
              trustDelta: 12,
            },
            {
              id: 'ac4',
              text: '💎 Пойти поддержать её в первом ряду (-10 💎)',
              nextNodeId: 'a_end_vip',
              gemCost: 10,
              trustDelta: 18,
              tag: 'Команда мечты',
            },
          ],
        },
        a_art: {
          id: 'a_art',
          incoming: [
            { text: 'Хахаха, комиссия оценит авангард или выгонит 😅', time: '09:15', delayMs: 650 },
            { text: 'Ладно, застегнула кардиган до шеи, выглядит почти строго!', time: '09:16', delayMs: 800 },
          ],
          choices: [
            {
              id: 'ac5',
              text: 'Держу кулачки! Расскажешь после защиты!',
              nextNodeId: 'a_end_success',
              gemReward: 20,
              trustDelta: 10,
            },
          ],
        },
        a_end_success: {
          id: 'a_end_success',
          incoming: [
            { text: 'ПЯТЁРКА!! Комиссия даже не заметила, идём праздновать пирожными 🎉🍰', time: '09:42', delayMs: 800 },
          ],
          choices: [],
          endingTitle: 'Финал: Защита на отлично',
          endingKind: 'win',
          endingSummary: 'Подруга спасена, проект защищён на высший балл!',
        },
        a_end_vip: {
          id: 'a_end_vip',
          incoming: [
            { text: 'Когда увидела тебя в первом ряду — вообще перестала волноваться! С нас ужин ❤️', time: '09:45', delayMs: 850 },
          ],
          choices: [],
          endingTitle: 'Финал: Настоящая команда',
          endingKind: 'win',
          endingSummary: 'Дружба проверена делом — 100% доверия и блестящая защита!',
        },
      },
    },
    {
      id: 'crush-denis',
      name: 'ДЕНИС (ИЗ КОФЕЙНИ) ⚡',
      subtitle: 'Случайное знакомство',
      phoneOrTag: '@denis_sound',
      avatarUrl: '/assets/chat/avatar-denis.png',
      avatarTone: '#21A038',
      statusText: 'был недавно',
      bio: 'Саунд-дизайнер инди-игр. Вы столкнулись в лифте утром и случайно перепутали свои USB-флешки.',
      introContext:
        'Незнакомец из кофейни нашёл твой контакт. На твоей флешке его секретный саундтрек, на его — твой проект!',
      startNodeId: 'd_start',
      initialTrust: 45,
      nodes: {
        d_start: {
          id: 'd_start',
          incoming: [
            { text: 'Привет! Это Денис из лифта у кофейни.', time: '14:10', delayMs: 500 },
            { text: 'Кажется, утром я забрал твою зелёную флешку вместо своей 😅', time: '14:10', delayMs: 750 },
          ],
          choices: [
            {
              id: 'dc1',
              text: 'Ого! А у меня твой трек для какой-то крутой 2D-аркады!',
              nextNodeId: 'd_music',
              gemReward: 10,
              trustDelta: 18,
            },
            {
              id: 'dc2',
              text: 'Ты не открывал папку «Черновики»?! 😳',
              nextNodeId: 'd_secret',
              gemReward: 10,
              trustDelta: 12,
            },
          ],
        },
        d_music: {
          id: 'd_music',
          incoming: [
            { text: 'Тебе понравился бит?! Я писал его две ночи подряд 🔥', time: '14:11', delayMs: 700 },
            { text: 'Слушай, у тебя на флешке прототип игры — выглядит дико стильно!', time: '14:12', delayMs: 850 },
          ],
          choices: [
            {
              id: 'dc3',
              text: 'Давай махнёмся флешками вечером и соберём один совместный уровень!',
              nextNodeId: 'd_end_collab',
              gemReward: 25,
              trustDelta: 30,
            },
          ],
        },
        d_secret: {
          id: 'd_secret',
          incoming: [
            { text: 'Только обложку увидел — честно не подглядывал ✋', time: '14:11', delayMs: 700 },
            { text: 'Верну в целости за чашкой матчи через час?', time: '14:12', delayMs: 750 },
          ],
          choices: [
            {
              id: 'dc4',
              text: 'Договорились, встречаемся в той же кофейне в 16:00!',
              nextNodeId: 'd_end_collab',
              gemReward: 20,
              trustDelta: 24,
            },
          ],
        },
        d_end_collab: {
          id: 'd_end_collab',
          incoming: [
            { text: 'Замётано! Захвати наушники, покажу новую тему 🎧✨', time: '14:13', delayMs: 750 },
          ],
          choices: [],
          endingTitle: 'Финал: Творческий дуэт',
          endingKind: 'win',
          endingSummary: 'Случайный обмен флешками перерос в знакомство и будущую совместную игру!',
        },
      },
    },
    {
      id: 'meme-voronin',
      name: 'ЛЁНЯ ВОРОНИН 🍗',
      subtitle: 'Дело о пропавшей кастрюле',
      phoneOrTag: '@egipet_sila',
      avatarUrl: '/assets/memes/voronin.jpg',
      avatarTone: '#D97706',
      statusText: 'у холодильника',
      bio: 'Старший брат и главный эксперт по ночным рейдам на кухню. Подозревается в исчезновении борща и котлет.',
      introContext:
        'Глубокая ночь. В холодильнике исчезла целая кастрюля маминых котлет. Лёня вышел в сеть с полным ртом.',
      startNodeId: 'v_start',
      initialTrust: 40,
      nodes: {
        v_start: {
          id: 'v_start',
          incoming: [
            { text: 'ЕГИПЕТСКАЯ СИЛА!! 😰', time: '02:14', delayMs: 450 },
            { text: 'Я просто открыл холодильник посмотреть сколько времени... а котлеты сами исчезли!', time: '02:14', delayMs: 750 },
          ],
          choices: [
            {
              id: 'vc1',
              text: 'Лёня, у тебя весь подбородок в подливке! Признавайся!',
              nextNodeId: 'v_guilty',
              gemReward: 10,
              trustDelta: -10,
            },
            {
              id: 'vc2',
              text: 'Ладно, прикрою перед Костей — делись последней котлетой 🤝',
              nextNodeId: 'v_deal',
              gemReward: 15,
              trustDelta: 25,
            },
          ],
        },
        v_guilty: {
          id: 'v_guilty',
          incoming: [
            { text: 'Это не подливка, это... эээ... боевая раскраска разведчика!', time: '02:15', delayMs: 700 },
          ],
          choices: [
            {
              id: 'vc3',
              text: 'Идём варить пельмени пока никто не проснулся 😂',
              nextNodeId: 'v_end_pelmeni',
              gemReward: 20,
              trustDelta: 20,
            },
          ],
        },
        v_deal: {
          id: 'v_deal',
          incoming: [
            { text: 'Вот это братский респект! Чиназес!! Забирай две штуки с пюрешкой!', time: '02:15', delayMs: 750 },
          ],
          choices: [],
          endingTitle: 'Финал: Братский союз',
          endingKind: 'win',
          endingSummary: 'Секретный ночной перекус спасён! Тайна котлет осталась между вами.',
        },
        v_end_pelmeni: {
          id: 'v_end_pelmeni',
          incoming: [
            { text: 'Тс-с-с! Не разбуди Николая Петровича! Кастрюля уже на плите 🥟🔥', time: '02:17', delayMs: 750 },
          ],
          choices: [],
          endingTitle: 'Финал: Ночная смена на кухне',
          endingKind: 'win',
          endingSummary: 'Вместо котлет вы замутили целую кастрюлю пельменей — Египетская сила одобряет!',
        },
      },
    },
    {
      id: 'meme-altushka',
      name: 'АЛЬТУШКА 🖤',
      subtitle: 'Заявка на Госуслугах',
      phoneOrTag: '@alt_gosuslugi',
      avatarUrl: '/assets/memes/altushka.jpg',
      avatarTone: '#6D28D9',
      statusText: 'в сети',
      bio: 'Стильные наушники, полосатые рукава и бесконечный запас историй про дворы и мемные игры.',
      introContext:
        'Пришло уведомление: ваша заявка одобрена. На экране появилась сама Альтушка и спрашивает планы на вечер.',
      startNodeId: 'al_start',
      initialTrust: 50,
      nodes: {
        al_start: {
          id: 'al_start',
          incoming: [
            { text: 'Йоу! Заявка прошла без очереди 😎', time: '18:30', delayMs: 500 },
            { text: 'Выбирай: идём на прогулку с Грязнулькой или собираем команду в Сбер Игры?', time: '18:31', delayMs: 750 },
          ],
          choices: [
            {
              id: 'alc1',
              text: 'Собираем команду! Зовём Скуфа и тащим все аркады на топ!',
              nextNodeId: 'al_end_squad',
              gemReward: 20,
              trustDelta: 22,
            },
            {
              id: 'alc2',
              text: 'Погнали за бабл-ти, потом залетим в Кибер-квартал!',
              nextNodeId: 'al_end_walk',
              gemReward: 15,
              trustDelta: 18,
            },
          ],
        },
        al_end_squad: {
          id: 'al_end_squad',
          incoming: [
            { text: 'Скуф уже прогревает танк! Легендарный рейд начинается 🔥🖤', time: '18:32', delayMs: 750 },
          ],
          choices: [],
          endingTitle: 'Финал: Альт-сквад',
          endingKind: 'win',
          endingSummary: 'Команда собрана — все боссы и 67 комбо повержены!',
        },
        al_end_walk: {
          id: 'al_end_walk',
          incoming: [
            { text: 'Забирай с собой хорошее настроение, чиназес 🧋✨', time: '18:32', delayMs: 750 },
          ],
          choices: [],
          endingTitle: 'Финал: Вайб вечера',
          endingKind: 'win',
          endingSummary: 'Идеальный вечер с бабл-ти и рекордами в кибер-квартале!',
        },
      },
    },
    {
      id: 'meme-chill',
      name: 'ЧИЛЛОВЫЙ ПАРЕНЬ 😎',
      subtitle: 'Спокойствие перед дедлайном',
      phoneOrTag: '@just_chill_guy',
      avatarUrl: '/assets/memes/chill_guy.jpg',
      avatarTone: '#0D9488',
      statusText: 'не парится',
      bio: 'Тот самый парень в сером свитере и джинсах. Даже когда горит проект, держит руки в карманах.',
      introContext:
        'До сдачи проекта осталось 12 минут, всё горит синим пламенем. Чилловый парень спокоен как скала.',
      startNodeId: 'ch_start',
      initialTrust: 70,
      nodes: {
        ch_start: {
          id: 'ch_start',
          incoming: [
            { text: 'Сдаём проект через 10 минут, да? Не переживай, я просто чилловый парень.', time: '23:50', delayMs: 550 },
          ],
          choices: [
            {
              id: 'chc1',
              text: 'Как ты умудряешься не нервничать?! Научи меня этому дзену!',
              nextNodeId: 'ch_end_zen',
              gemReward: 20,
              trustDelta: 20,
            },
            {
              id: 'chc2',
              text: 'Ладно, жмём задеплоить прямо сейчас и пьём чай ☕',
              nextNodeId: 'ch_end_deploy',
              gemReward: 25,
              trustDelta: 25,
            },
          ],
        },
        ch_end_zen: {
          id: 'ch_end_zen',
          incoming: [
            { text: 'Секрет прост: глубокий вдох, руки в карманы — и всё работает само ✨', time: '23:55', delayMs: 700 },
          ],
          choices: [],
          endingTitle: 'Финал: Абсолютный чилл',
          endingKind: 'win',
          endingSummary: 'Никакого стресса — только чистая концентрация и идеальный билд!',
        },
        ch_end_deploy: {
          id: 'ch_end_deploy',
          incoming: [
            { text: 'Всё прошло без единого бага. Stonks и респект! 📈😎', time: '23:59', delayMs: 700 },
          ],
          choices: [],
          endingTitle: 'Финал: Чистый релиз',
          endingKind: 'win',
          endingSummary: 'Проект сдан вовремя, нервы целы — 100% чилла!',
        },
      },
    },
  ],
};

export const CHATSIM_CATALOG_GAME: CatalogGame = {
  id: 'chatsim-messenger',
  title: 'ChatSim — Симулятор Переписки',
  authorNick: 'sber_stories',
  version: '2.4',
  updatedAt: 'сегодня',
  status: 'Опубликовано',
  template: 'quest',
  categories: ['all', 'quest', 'recommended', 'top', 'new'],
  theme: 'robots',
  plays: 3120,
  featured: true,
  rating: 97,
  likes: 584,
  badge: 'Топ',
  coverTone: '#1A162B',
  coverInk: '#C4B5FD',
  coverMotif: 'map',
  shortHook:
    'Интерактивные переписки с ветвящимся сюжетом: бывший, подруга, краш из кофейни и секретные концовки',
  durationSec: 280,
  manifest: {
    schema: 1,
    template: 'quest',
    title: 'ChatSim — Симулятор Переписки',
    theme: 'robots',
    hero: { skin: 'cosmo-cat', name: 'Игрок' },
    chatSim: CHATSIM_CONFIG,
    rules: [],
    limits: { maxNodes: 64, maxPlaySeconds: 420 },
  },
};
