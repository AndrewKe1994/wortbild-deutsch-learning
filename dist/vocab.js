// v8: German word studio with 1-to-1 aligned EN↔ZH senses (max 5), AI dictionary engine, and Memory Garden SM-2 sync.
state.vocabWords ||= {};
state.vocabRecycleBin ||= {};
state.vocabCache ||= {};
state.vocabReviewMode ||= 'de-to-bi';

const TOP_MEANINGS_LIMIT = 5;
const AI_STORAGE_KEY = 'wortbild-ai-v1';

const AI_PRESETS = {
  gemini: {
    name: 'Google Gemini（推荐 · 免费额度 · 原生结构化词典）',
    url: 'https://generativelanguage.googleapis.com/v1beta/models',
    model: 'gemini-2.5-flash',
    keyUrl: 'https://aistudio.google.com/apikey',
    nativeGemini: true,
    tip: 'Google AI Studio 免费额度即可使用，原生强制 JSON 结构输出，德英中对齐最稳。'
  },
  deepseek: {
    name: 'DeepSeek（国内直连 · 德英中精准）',
    url: 'https://api.deepseek.com/chat/completions',
    model: 'deepseek-chat',
    keyUrl: 'https://platform.deepseek.com/api_keys',
    tip: '德英中释义准确、国内直连无需代理、费用极低（查 1000 词不到 1 元）。'
  },
  siliconflow: {
    name: '硅基流动 SiliconFlow（免费模型 · 国内直连）',
    url: 'https://api.siliconflow.cn/v1/chat/completions',
    model: 'Qwen/Qwen2.5-7B-Instruct',
    keyUrl: 'https://cloud.siliconflow.cn/account/ak',
    tip: '国内直连无需代理，内置免费 Qwen2.5-7B 模型，注册拿 Key 即可免费使用。'
  },
  openai: {
    name: 'OpenAI（GPT-4o-mini）',
    url: 'https://api.openai.com/v1/chat/completions',
    model: 'gpt-4o-mini',
    keyUrl: 'https://platform.openai.com/api-keys',
    tip: '使用 OpenAI 官方接口（也可在下方选自定义接入任意 OpenAI 兼容中转站）。'
  },
  custom: {
    name: '自定义 OpenAI 兼容接口',
    url: '',
    model: '',
    keyUrl: '',
    tip: '支持 OpenRouter、Groq、OneAPI、本地 Ollama 等任意 /chat/completions 接口。'
  }
};

function loadAiConfig() {
  try {
    const raw = JSON.parse(localStorage.getItem(AI_STORAGE_KEY));
    if (raw && typeof raw === 'object') {
      const preset = AI_PRESETS[raw.preset] ? raw.preset : 'gemini';
      let url = String(raw.url || AI_PRESETS[preset].url || '').trim();
      if (preset === 'gemini' && /\/openai\/chat\/completions/i.test(url)) {
        url = AI_PRESETS.gemini.url;
      }
      return {
        preset,
        apiKey: String(raw.apiKey || '').trim(),
        url,
        model: String(raw.model || AI_PRESETS[preset].model || '').trim(),
        enabled: !!raw.enabled && !!String(raw.apiKey || '').trim()
      };
    }
  } catch {}
  return {
    preset: 'gemini',
    apiKey: '',
    url: AI_PRESETS.gemini.url,
    model: AI_PRESETS.gemini.model,
    enabled: false
  };
}

let aiConfig = loadAiConfig();

function saveAiConfig() {
  try {
    localStorage.setItem(AI_STORAGE_KEY, JSON.stringify(aiConfig));
  } catch {}
}

// Curated A1-B1 everyday German lexicon with strictly 1-to-1 aligned EN↔ZH senses.
const LOCAL_DE_DICT = {
  'kaffee': { lemma: 'der Kaffee', meta: 'm. · 不可数', pos: 'noun', senses: [['coffee', '咖啡']] },
  'milch': { lemma: 'die Milch', meta: 'f. · 不可数', pos: 'noun', senses: [['milk', '牛奶']] },
  'zucker': { lemma: 'der Zucker', meta: 'm. · 不可数', pos: 'noun', senses: [['sugar', '糖']] },
  'wasser': { lemma: 'das Wasser', meta: 'n. · 不可数', pos: 'noun', senses: [['water', '水']] },
  'tee': { lemma: 'der Tee', meta: 'm. · Pl. die Tees', pos: 'noun', senses: [['tea', '茶']] },
  'brot': { lemma: 'das Brot', meta: 'n. · Pl. die Brote', pos: 'noun', senses: [['bread; loaf', '面包']] },
  'brötchen': { lemma: 'das Brötchen', meta: 'n. · Pl. die Brötchen', pos: 'noun', senses: [['bread roll; bun', '小面包；圆面包']] },
  'apfel': { lemma: 'der Apfel', meta: 'm. · Pl. die Äpfel', pos: 'noun', senses: [['apple', '苹果']] },
  'bahnhof': { lemma: 'der Bahnhof', meta: 'm. · Pl. die Bahnhöfe', pos: 'noun', senses: [['train station; railway station', '火车站']] },
  'hauptbahnhof': { lemma: 'der Hauptbahnhof', meta: 'm. · Pl. die Hauptbahnhöfe', pos: 'noun', senses: [['central station; main station', '中央火车站']] },
  'flughafen': { lemma: 'der Flughafen', meta: 'm. · Pl. die Flughäfen', pos: 'noun', senses: [['airport', '机场']] },
  'bäckerei': { lemma: 'die Bäckerei', meta: 'f. · Pl. die Bäckereien', pos: 'noun', senses: [['bakery', '面包店']] },
  'krankenhaus': { lemma: 'das Krankenhaus', meta: 'n. · Pl. die Krankenhäuser', pos: 'noun', senses: [['hospital', '医院']] },
  'apotheke': { lemma: 'die Apotheke', meta: 'f. · Pl. die Apotheken', pos: 'noun', senses: [['pharmacy; drugstore', '药店；药房']] },
  'bibliothek': { lemma: 'die Bibliothek', meta: 'f. · Pl. die Bibliotheken', pos: 'noun', senses: [['library', '图书馆']] },
  'arzt': { lemma: 'der Arzt', meta: 'm. · Pl. die Ärzte', pos: 'noun', senses: [['doctor; physician', '医生']] },
  'zug': {
    lemma: 'der Zug',
    meta: 'm. · Pl. die Züge',
    pos: 'noun',
    senses: [
      ['train', '火车；列车'],
      ['draft (of air)', '穿堂风；气流'],
      ['move (in a game)', '（棋类）一步'],
      ['facial feature; trait', '特征；面部轮廓'],
      ['sip; puff; pull', '一大口；吸一口；拉拽']
    ]
  },
  'schloss': {
    lemma: 'das Schloss',
    meta: 'n. · Pl. die Schlösser',
    pos: 'noun',
    senses: [
      ['castle; palace', '城堡；宫殿'],
      ['lock', '锁']
    ]
  },
  'kühlschrank': { lemma: 'der Kühlschrank', meta: 'm. · Pl. die Kühlschränke', pos: 'noun', senses: [['refrigerator; fridge', '冰箱']] },
  'schmetterling': { lemma: 'der Schmetterling', meta: 'm. · Pl. die Schmetterlinge', pos: 'noun', senses: [['butterfly', '蝴蝶']] },
  'regenschirm': { lemma: 'der Regenschirm', meta: 'm. · Pl. die Regenschirme', pos: 'noun', senses: [['umbrella', '雨伞']] },
  'fahrrad': { lemma: 'das Fahrrad', meta: 'n. · Pl. die Fahrräder', pos: 'noun', senses: [['bicycle; bike', '自行车']] },
  'tisch': { lemma: 'der Tisch', meta: 'm. · Pl. die Tische', pos: 'noun', senses: [['table', '桌子；餐桌'], ['desk', '书桌；办公桌']] },
  'stuhl': { lemma: 'der Stuhl', meta: 'm. · Pl. die Stühle', pos: 'noun', senses: [['chair', '椅子']] },
  'schlüssel': { lemma: 'der Schlüssel', meta: 'm. · Pl. die Schlüssel', pos: 'noun', senses: [['key', '钥匙'], ['clue; key (to a problem)', '关键；线索']] },
  'brille': { lemma: 'die Brille', meta: 'f. · Pl. die Brillen', pos: 'noun', senses: [['glasses; spectacles', '眼镜']] },
  'buch': { lemma: 'das Buch', meta: 'n. · Pl. die Bücher', pos: 'noun', senses: [['book', '书；书籍']] },
  'zeit': { lemma: 'die Zeit', meta: 'f. · Pl. die Zeiten', pos: 'noun', senses: [['time', '时间'], ['period; era', '时期；时代'], ['tense (grammar)', '（语法）时态']] },
  'stadt': { lemma: 'die Stadt', meta: 'f. · Pl. die Städte', pos: 'noun', senses: [['city; town', '城市；城镇']] },
  'haus': { lemma: 'das Haus', meta: 'n. · Pl. die Häuser', pos: 'noun', senses: [['house; building', '房子；大楼'], ['home', '家']] },
  'wohnung': { lemma: 'die Wohnung', meta: 'f. · Pl. die Wohnungen', pos: 'noun', senses: [['apartment; flat', '公寓；住房']] },
  'zimmer': { lemma: 'das Zimmer', meta: 'n. · Pl. die Zimmer', pos: 'noun', senses: [['room', '房间']] },
  'straße': { lemma: 'die Straße', meta: 'f. · Pl. die Straßen', pos: 'noun', senses: [['street; road', '街道；马路']] },
  'freund': { lemma: 'der Freund', meta: 'm. · Pl. die Freunde', pos: 'noun', senses: [['friend (male)', '朋友（男）'], ['boyfriend', '男朋友']] },
  'freundin': { lemma: 'die Freundin', meta: 'f. · Pl. die Freundinnen', pos: 'noun', senses: [['friend (female)', '朋友（女）'], ['girlfriend', '女朋友']] },
  'familie': { lemma: 'die Familie', meta: 'f. · Pl. die Familien', pos: 'noun', senses: [['family', '家庭；家人']] },
  'arbeit': { lemma: 'die Arbeit', meta: 'f. · Pl. die Arbeiten', pos: 'noun', senses: [['work; labor', '工作；劳动'], ['job; employment', '职业；岗位'], ['paper; exam', '论文；测验']] },
  'schule': { lemma: 'die Schule', meta: 'f. · Pl. die Schulen', pos: 'noun', senses: [['school', '学校']] },
  'sprache': { lemma: 'die Sprache', meta: 'f. · Pl. die Sprachen', pos: 'noun', senses: [['language', '语言'], ['speech', '言语；说话能力']] },
  'wort': { lemma: 'das Wort', meta: 'n. · Pl. die Wörter / Worte', pos: 'noun', senses: [['word', '单词；词语'], ['remark; statement', '话语；发言']] },
  'satz': { lemma: 'der Satz', meta: 'm. · Pl. die Sätze', pos: 'noun', senses: [['sentence', '句子'], ['set (of items)', '一套；一组'], ['rate (price/tax)', '比率；费率'], ['movement (music); set (sports)', '乐章；（体育）一局']] },
  'tag': { lemma: 'der Tag', meta: 'm. · Pl. die Tage', pos: 'noun', senses: [['day', '天；日子'], ['daytime', '白天']] },
  'morgen': { lemma: 'der Morgen / morgen', meta: 'm. / adv.', pos: 'noun', senses: [['morning (der Morgen)', '早晨；上午'], ['tomorrow (morgen)', '明天']] },
  'abend': { lemma: 'der Abend', meta: 'm. · Pl. die Abende', pos: 'noun', senses: [['evening', '晚上；傍晚']] },
  'nacht': { lemma: 'die Nacht', meta: 'f. · Pl. die Nächte', pos: 'noun', senses: [['night', '夜晚；夜间']] },
  'woche': { lemma: 'die Woche', meta: 'f. · Pl. die Wochen', pos: 'noun', senses: [['week', '星期；周']] },
  'monat': { lemma: 'der Monat', meta: 'm. · Pl. die Monate', pos: 'noun', senses: [['month', '月份']] },
  'jahr': { lemma: 'das Jahr', meta: 'n. · Pl. die Jahre', pos: 'noun', senses: [['year', '年；年份']] },
  'geld': { lemma: 'das Geld', meta: 'n. · 不可数', pos: 'noun', senses: [['money', '钱；货币']] },
  'karte': { lemma: 'die Karte', meta: 'f. · Pl. die Karten', pos: 'noun', senses: [['card (bank/ID/playing)', '卡片；银行卡；扑克牌'], ['ticket', '票；入场券'], ['map', '地图'], ['menu', '菜单']] },
  'tüte': { lemma: 'die Tüte', meta: 'f. · Pl. die Tüten', pos: 'noun', senses: [['bag; carrier bag', '袋子；购物袋']] },
  'tasche': { lemma: 'die Tasche', meta: 'f. · Pl. die Taschen', pos: 'noun', senses: [['bag; handbag', '包；手提包'], ['pocket', '口袋']] },
  'termin': { lemma: 'der Termin', meta: 'm. · Pl. die Termine', pos: 'noun', senses: [['appointment', '预约；约会'], ['date; deadline', '日期；截止期限']] },
  'erfahrung': { lemma: 'die Erfahrung', meta: 'f. · Pl. die Erfahrungen', pos: 'noun', senses: [['experience', '经验；经历']] },
  'möglichkeit': { lemma: 'die Möglichkeit', meta: 'f. · Pl. die Möglichkeiten', pos: 'noun', senses: [['possibility', '可能性'], ['opportunity', '机会'], ['option; alternative', '选择；方案']] },
  'entscheidung': { lemma: 'die Entscheidung', meta: 'f. · Pl. die Entscheidungen', pos: 'noun', senses: [['decision', '决定；抉择']] },
  'meinung': { lemma: 'die Meinung', meta: 'f. · Pl. die Meinungen', pos: 'noun', senses: [['opinion; view', '观点；意见']] },
  'vorschlag': { lemma: 'der Vorschlag', meta: 'm. · Pl. die Vorschläge', pos: 'noun', senses: [['suggestion; proposal', '建议；提议']] },
  'geduld': { lemma: 'die Geduld', meta: 'f. · 不可数', pos: 'noun', senses: [['patience', '耐心']] },
  'gesundheit': { lemma: 'die Gesundheit', meta: 'f. · 不可数', pos: 'noun', senses: [['health', '健康'], ['bless you! (after sneezing)', '祝你健康！（打喷嚏后）']] },
  'gewohnheit': { lemma: 'die Gewohnheit', meta: 'f. · Pl. die Gewohnheiten', pos: 'noun', senses: [['habit; custom', '习惯；惯例']] },
  'nachbarschaft': { lemma: 'die Nachbarschaft', meta: 'f. · Pl. die Nachbarschaften', pos: 'noun', senses: [['neighborhood', '社区；邻里'], ['vicinity', '附近；周边']] },
  'nachricht': { lemma: 'die Nachricht', meta: 'f. · Pl. die Nachrichten', pos: 'noun', senses: [['message', '消息；短信'], ['news (Pl. Nachrichten)', '新闻（常用复数）']] },
  'grund': { lemma: 'der Grund', meta: 'm. · Pl. die Gründe', pos: 'noun', senses: [['reason; cause', '原因；理由'], ['ground; bottom', '地面；底部'], ['property; land', '地产；土地']] },
  'platz': { lemma: 'der Platz', meta: 'm. · Pl. die Plätze', pos: 'noun', senses: [['seat; spot', '座位；位置'], ['space; room', '空间；地方'], ['square; plaza', '广场'], ['rank; place (in competition)', '名次']] },
  'fall': { lemma: 'der Fall', meta: 'm. · Pl. die Fälle', pos: 'noun', senses: [['case; instance', '情况；案例'], ['fall; drop', '跌落；下降'], ['grammatical case', '（语法）格']] },
  'weg': { lemma: 'der Weg / weg', meta: 'm. (Pl. die Wege) / adv.', pos: 'noun', senses: [['way; path; route', '路；路线'], ['method; way', '方法；途径'], ['away; gone (weg)', '离开；不见了（副词）']] },
  'entschuldigung': { lemma: 'die Entschuldigung', meta: 'f. · Pl. die Entschuldigungen', pos: 'noun', senses: [['excuse me; pardon', '不好意思；劳驾'], ['apology; sorry', '道歉；对不起']] },
  'danke': { lemma: 'danke', meta: 'interj.', pos: 'interjection', senses: [['thank you; thanks', '谢谢；感谢']] },
  'bitte': { lemma: 'bitte', meta: 'adv. / interj.', pos: 'adverb', senses: [['please', '请'], ['you are welcome', '不客气'], ['pardon? / excuse me?', '您说什么？请再说一遍']] },
  'zum mitnehmen': { lemma: 'zum Mitnehmen', meta: '短语', pos: 'phrase', senses: [['to go; takeaway', '打包带走；外带']] },
  'bezahlen': { lemma: 'bezahlen', meta: 'v. · hat bezahlt', pos: 'verb', senses: [['to pay (for)', '付款；支付']] },
  'machen': { lemma: 'machen', meta: 'v. · hat gemacht', pos: 'verb', senses: [['to do', '做；干'], ['to make; to create', '制作；制造'], ['to cause; to render', '使；让'], ['to cost; to amount to', '共计；花费（口语）']] },
  'gehen': { lemma: 'gehen', meta: 'v. · ist gegangen', pos: 'verb', senses: [['to go; to walk', '去；走；步行'], ['to work; to function', '运转；行得通'], ['to leave', '离开'], ['to be going (Wie geht es?)', '过得（怎么样）']] },
  'arbeiten': { lemma: 'arbeiten', meta: 'v. · hat gearbeitet', pos: 'verb', senses: [['to work', '工作；劳动'], ['to operate; to run (machine)', '（机器）运转；工作']] },
  'lernen': { lemma: 'lernen', meta: 'v. · hat gelernt', pos: 'verb', senses: [['to learn', '学习；学会'], ['to study (for a test)', '用功；温习']] },
  'sprechen': { lemma: 'sprechen', meta: 'v. · hat gesprochen', pos: 'verb', senses: [['to speak; to talk', '说；讲话；交谈']] },
  'verstehen': { lemma: 'verstehen', meta: 'v. · hat verstanden', pos: 'verb', senses: [['to understand; to comprehend', '理解；听懂；明白'], ['to get along (sich verstehen)', '相处融洽（反身）']] },
  'erklären': { lemma: 'erklären', meta: 'v. · hat erklärt', pos: 'verb', senses: [['to explain', '解释；说明'], ['to declare; to state', '宣布；声明']] },
  'entscheiden': { lemma: 'entscheiden', meta: 'v. · hat entschieden', pos: 'verb', senses: [['to decide; to determine', '决定；裁定'], ['to choose (sich entscheiden für)', '选择（反身搭配 für）']] },
  'lesen': { lemma: 'lesen', meta: 'v. · hat gelesen', pos: 'verb', senses: [['to read', '阅读；读']] },
  'schreiben': { lemma: 'schreiben', meta: 'v. · hat geschrieben', pos: 'verb', senses: [['to write', '写；写作'], ['to spell', '拼写']] },
  'hören': { lemma: 'hören', meta: 'v. · hat gehört', pos: 'verb', senses: [['to hear', '听见'], ['to listen to', '听；收听']] },
  'sehen': { lemma: 'sehen', meta: 'v. · hat gesehen', pos: 'verb', senses: [['to see', '看见'], ['to watch; to look at', '观看；看']] },
  'kommen': { lemma: 'kommen', meta: 'v. · ist gekommen', pos: 'verb', senses: [['to come; to arrive', '来；到达'], ['to come from (origin)', '来自']] },
  'fahren': { lemma: 'fahren', meta: 'v. · ist/hat gefahren', pos: 'verb', senses: [['to drive', '驾驶；开车'], ['to ride; to go (by vehicle)', '乘坐（交通工具）；出行']] },
  'laufen': { lemma: 'laufen', meta: 'v. · ist gelaufen', pos: 'verb', senses: [['to run; to jog', '跑；慢跑'], ['to walk (on foot)', '步行；走路'], ['to run; to be on (film/program)', '（电影/程序）上映；运行'], ['to flow; to leak', '流动；漏水']] },
  'essen': { lemma: 'essen', meta: 'v. · hat gegessen', pos: 'verb', senses: [['to eat', '吃；用餐']] },
  'trinken': { lemma: 'trinken', meta: 'v. · hat getrunken', pos: 'verb', senses: [['to drink', '喝；饮用']] },
  'kaufen': { lemma: 'kaufen', meta: 'v. · hat gekauft', pos: 'verb', senses: [['to buy; to purchase', '买；购买']] },
  'bestellen': { lemma: 'bestellen', meta: 'v. · hat bestellt', pos: 'verb', senses: [['to order', '点单；订购'], ['to reserve; to book', '预订']] },
  'wohnen': { lemma: 'wohnen', meta: 'v. · hat gewohnt', pos: 'verb', senses: [['to live; to reside', '居住；住']] },
  'leben': { lemma: 'leben', meta: 'v. · hat gelebt', pos: 'verb', senses: [['to live; to be alive', '生活；生存；活着']] },
  'schlafen': { lemma: 'schlafen', meta: 'v. · hat geschlafen', pos: 'verb', senses: [['to sleep', '睡觉']] },
  'aufstehen': { lemma: 'aufstehen', meta: 'v. (可分) · ist aufgestanden', pos: 'verb', senses: [['to get up (out of bed)', '起床'], ['to stand up; to rise', '站起来；起立']] },
  'anfangen': { lemma: 'anfangen', meta: 'v. (可分) · hat angefangen', pos: 'verb', senses: [['to begin; to start', '开始；着手']] },
  'aufhören': { lemma: 'aufhören', meta: 'v. (可分) · hat aufgehört', pos: 'verb', senses: [['to stop; to quit; to end', '停止；戒掉；结束']] },
  'einkaufen': { lemma: 'einkaufen', meta: 'v. (可分) · hat eingekauft', pos: 'verb', senses: [['to shop; to buy groceries', '购物；采买']] },
  'mitnehmen': { lemma: 'mitnehmen', meta: 'v. (可分) · hat mitgenommen', pos: 'verb', senses: [['to take along; to take away', '带走；随身携带'], ['to give someone a ride', '顺路捎带（某人）']] },
  'vorstellen': { lemma: 'vorstellen', meta: 'v. (可分) · hat vorgestellt', pos: 'verb', senses: [['to introduce', '介绍'], ['to imagine (sich vorstellen)', '想象（反身）'], ['to present', '展示；呈现']] },
  'helfen': { lemma: 'helfen', meta: 'v. + D · hat geholfen', pos: 'verb', senses: [['to help; to assist', '帮助；协助']] },
  'fragen': { lemma: 'fragen', meta: 'v. · hat gefragt', pos: 'verb', senses: [['to ask; to inquire', '问；询问']] },
  'antworten': { lemma: 'antworten', meta: 'v. + D · hat geantwortet', pos: 'verb', senses: [['to answer; to reply', '回答；回复']] },
  'suchen': { lemma: 'suchen', meta: 'v. · hat gesucht', pos: 'verb', senses: [['to look for; to search', '寻找；搜索']] },
  'finden': { lemma: 'finden', meta: 'v. · hat gefunden', pos: 'verb', senses: [['to find; to discover', '找到；发现'], ['to think; to consider', '觉得；认为']] },
  'brauchen': { lemma: 'brauchen', meta: 'v. · hat gebraucht', pos: 'verb', senses: [['to need; to require', '需要'], ['to take (time)', '耗时；花费（时间）']] },
  'bekommen': { lemma: 'bekommen', meta: 'v. · hat bekommen', pos: 'verb', senses: [['to get; to receive', '得到；收到']] },
  'lassen': { lemma: 'lassen', meta: 'v. · hat gelassen', pos: 'verb', senses: [['to let; to allow', '让；允许'], ['to leave (behind)', '留下；放着不管'], ['to have something done', '请人做；使……被做']] },
  'halten': { lemma: 'halten', meta: 'v. · hat gehalten', pos: 'verb', senses: [['to hold', '拿住；握住'], ['to stop (vehicle)', '停车；停靠'], ['to keep (promise/rule)', '遵守；保持'], ['to consider (halten für)', '认为……是（搭配 für）']] },
  'warten': { lemma: 'warten', meta: 'v. · hat gewartet', pos: 'verb', senses: [['to wait (warten auf)', '等待；等候'], ['to maintain; to service', '维护；保养']] },
  'wiederholen': { lemma: 'wiederholen', meta: 'v. · hat wiederholt', pos: 'verb', senses: [['to repeat', '重复'], ['to review; to revise', '复习；温习']] },
  'erinnern': { lemma: 'erinnern', meta: 'v. · hat erinnert', pos: 'verb', senses: [['to remember (sich erinnern an)', '记得；回忆起（反身）'], ['to remind (erinnern an)', '提醒；使想起']] },
  'schaffen': { lemma: 'schaffen', meta: 'v. · hat geschafft / geschaffen', pos: 'verb', senses: [['to manage; to make it', '做到；成功完成'], ['to create', '创造；建立']] },
  'klappen': { lemma: 'klappen', meta: 'v. · hat geklappt', pos: 'verb', senses: [['to work out; to succeed', '顺利进行；行得通'], ['to fold; to flip', '折叠；翻折']] },
  'stimmen': { lemma: 'stimmen', meta: 'v. · hat gestimmt', pos: 'verb', senses: [['to be right; to be true', '正确；属实'], ['to vote (stimmen für)', '投票'], ['to tune (an instrument)', '调音']] },
  'schön': { lemma: 'schön', meta: 'adj.', pos: 'adjective', senses: [['beautiful; lovely; pretty', '美丽的；漂亮的'], ['nice; pleasant', '美好的；愉快的']] },
  'gemütlich': { lemma: 'gemütlich', meta: 'adj.', pos: 'adjective', senses: [['cozy; comfortable', '温馨舒适的；惬意的'], ['unhurried; leisurely', '悠闲自在的']] },
  'bequem': { lemma: 'bequem', meta: 'adj.', pos: 'adjective', senses: [['comfortable', '舒服的；舒适的'], ['convenient; easy', '方便的；省事的'], ['lazy; ease-loving', '图安逸的；懒散的']] },
  'freundlich': { lemma: 'freundlich', meta: 'adj.', pos: 'adjective', senses: [['friendly; kind', '友好的；亲切的'], ['bright; cheerful (room/weather)', '明亮宜人的']] },
  'schnell': { lemma: 'schnell', meta: 'adj. / adv.', pos: 'adjective', senses: [['fast; quick', '快的；迅速的']] },
  'langsam': { lemma: 'langsam', meta: 'adj. / adv.', pos: 'adjective', senses: [['slow', '慢的；缓慢的']] },
  'wichtig': { lemma: 'wichtig', meta: 'adj.', pos: 'adjective', senses: [['important; significant', '重要的；关键的']] },
  'einfach': { lemma: 'einfach', meta: 'adj. / adv.', pos: 'adjective', senses: [['simple; easy', '简单的；容易的'], ['simply; just', '简直；干脆'], ['one-way (ticket)', '单程的']] },
  'schwierig': { lemma: 'schwierig', meta: 'adj.', pos: 'adjective', senses: [['difficult; tricky', '困难的；棘手的']] },
  'schwer': { lemma: 'schwer', meta: 'adj.', pos: 'adjective', senses: [['heavy', '重的；沉重的'], ['difficult; hard', '困难的；艰难的'], ['severe; serious', '严重的']] },
  'leicht': { lemma: 'leicht', meta: 'adj.', pos: 'adjective', senses: [['light (weight)', '轻的'], ['easy', '容易的；轻松的'], ['slight; mild', '轻微的']] },
  'frisch': { lemma: 'frisch', meta: 'adj.', pos: 'adjective', senses: [['fresh', '新鲜的；清新的'], ['chilly; cool (weather)', '微凉的；凉爽的']] },
  'ruhig': { lemma: 'ruhig', meta: 'adj. / adv.', pos: 'adjective', senses: [['quiet; calm; peaceful', '安静的；平静的'], ['feel free to (modal particle)', '尽管；放心地（语气词）']] },
  'günstig': { lemma: 'günstig', meta: 'adj.', pos: 'adjective', senses: [['affordable; reasonably priced', '实惠的；便宜的'], ['favorable; convenient', '有利的；合适的']] },
  'heute': { lemma: 'heute', meta: 'adv.', pos: 'adverb', senses: [['today', '今天'], ['nowadays', '如今；现今']] },
  'gestern': { lemma: 'gestern', meta: 'adv.', pos: 'adverb', senses: [['yesterday', '昨天']] },
  'immer': { lemma: 'immer', meta: 'adv.', pos: 'adverb', senses: [['always', '总是；一直']] },
  'manchmal': { lemma: 'manchmal', meta: 'adv.', pos: 'adverb', senses: [['sometimes', '有时；有时候']] },
  'vielleicht': { lemma: 'vielleicht', meta: 'adv.', pos: 'adverb', senses: [['maybe; perhaps', '也许；可能']] },
  'eigentlich': { lemma: 'eigentlich', meta: 'adv.', pos: 'adverb', senses: [['actually; really', '其实；实际上'], ['originally', '本来；原本']] },
  'trotzdem': { lemma: 'trotzdem', meta: 'adv.', pos: 'adverb', senses: [['nevertheless; still; anyway', '尽管如此；还是']] },
  'zusammen': { lemma: 'zusammen', meta: 'adv.', pos: 'adverb', senses: [['together', '一起'], ['altogether; in total', '总共；合计']] },
  'geradeaus': { lemma: 'geradeaus', meta: 'adv.', pos: 'adverb', senses: [['straight ahead', '直走；一直向前']] },
  'links': { lemma: 'links', meta: 'adv.', pos: 'adverb', senses: [['left; on the left', '向左；左边']] },
  'rechts': { lemma: 'rechts', meta: 'adv.', pos: 'adverb', senses: [['right; on the right', '向右；右边']] },
  'gleich': {
    lemma: 'gleich',
    meta: 'adj. / adv.',
    pos: 'adverb',
    senses: [
      ['right away; in a moment; soon', '马上；立刻；一会儿（Bis gleich!）'],
      ['same; identical', '相同的；一样的'],
      ['equal', '相等的；平等的'],
      ['indifferent; doesn’t matter', '无所谓；没关系（Das ist mir gleich）'],
      ['right next to; directly', '紧挨着；正好在……旁']
    ]
  },
  'blöd': {
    lemma: 'blöd',
    meta: 'adj. (口语常用)',
    pos: 'adjective',
    senses: [
      ['stupid; dumb; silly', '愚蠢的；傻的；笨的'],
      ['annoying; unfortunate; awkward', '讨厌的；糟糕的；倒霉的（Wie blöd!）']
    ]
  },
  'egal': {
    lemma: 'egal',
    meta: 'adj. / adv.',
    pos: 'adjective',
    senses: [
      ['doesn’t matter; indifferent', '无所谓；没关系（Das ist mir egal）'],
      ['no matter (who/what/where)', '无论；不管（egal, was passiert）']
    ]
  },
  'kaputt': {
    lemma: 'kaputt',
    meta: 'adj.',
    pos: 'adjective',
    senses: [
      ['broken; damaged; out of order', '坏了的；破损的；出故障的'],
      ['exhausted; worn out (colloq.)', '精疲力竭的；累垮的（口语）']
    ]
  },
  'komisch': {
    lemma: 'komisch',
    meta: 'adj.',
    pos: 'adjective',
    senses: [
      ['strange; weird; odd', '奇怪的；古怪的'],
      ['funny; comical', '滑稽的；好笑的']
    ]
  },
  'schon': {
    lemma: 'schon',
    meta: 'adv. / 语气词',
    pos: 'adverb',
    senses: [
      ['already', '已经'],
      ['as early as; even', '早在；单单；光……就'],
      ['surely; probably (modal particle)', '会……的；没问题的（Das klappt schon!）']
    ]
  },
  'doch': {
    lemma: 'doch',
    meta: 'adv. / conj. / 语气词',
    pos: 'adverb',
    senses: [
      ['yes (contradicting a negative)', '不，是的（反驳否定问句）'],
      ['but; however; yet', '但是；然而'],
      ['after all; surely; come on (modal particle)', '毕竟；明明；就……吧（语气词）']
    ]
  },
  'noch': {
    lemma: 'noch',
    meta: 'adv.',
    pos: 'adverb',
    senses: [
      ['still; yet', '仍然；还'],
      ['another; one more', '再；又（noch einmal / noch einen Kaffee）'],
      ['even (before comparatives)', '甚至更（noch besser）']
    ]
  }
};

let builtInDict = {
  entries: {},
  forms: {},
  count: 0,
  loaded: false,
  extLoaded: false,
  ext2Loaded: false,
  phoneticMap: new Map(),
  searchIndex: []
};

function foldGermanAscii(s) {
  return cleanSpace(s)
    .toLowerCase()
    .replace(/ä/g, 'a')
    .replace(/ö/g, 'o')
    .replace(/ü/g, 'u')
    .replace(/ß/g, 'ss');
}

function dePhoneticKey(word) {
  let s = vocabKey(stripArticle(word));
  if (!s || /\s/.test(s)) return '';
  return s
    .replace(/äu|eu/g, 'eu')
    .replace(/ä|ae/g, 'a')
    .replace(/ö|oe/g, 'o')
    .replace(/ü|ue/g, 'u')
    .replace(/ß/g, 's')
    .replace(/sch/g, 'S')
    .replace(/ch/g, 'C')
    .replace(/ph/g, 'f')
    .replace(/qu/g, 'kw')
    .replace(/ck/g, 'k')
    .replace(/tz/g, 'z')
    .replace(/dt|th/g, 't')
    .replace(/ie/g, 'i')
    .replace(/ey|ay|ei/g, 'ai')
    .replace(/v/g, 'f')
    .replace(/y/g, 'i')
    .replace(/([aeiou])h/g, '$1')
    .replace(/([a-zSC])\1+/g, '$1');
}

function rebuildBuiltInSearchIndex() {
  const index = [];
  const pMap = new Map();
  const seenKeys = new Set();
  const addEntryToIndex = (k, entry) => {
    if (!k || !entry || seenKeys.has(k) || /\s/.test(k)) return;
    seenKeys.add(k);
    const firstZh = cleanSpace((entry.senses?.[0]?.[1] ?? entry.senses?.[0]?.zh) || '').split('；')[0];
    const rec = {
      key: k,
      folded: foldGermanAscii(k),
      phonetic: dePhoneticKey(k),
      lemma: entry.lemma || k,
      pos: entry.pos || '',
      zh: firstZh
    };
    index.push(rec);
    if (rec.phonetic) {
      let arr = pMap.get(rec.phonetic);
      if (!arr) {
        arr = [];
        pMap.set(rec.phonetic, arr);
      }
      arr.push(rec);
    }
  };
  for (const [k, entry] of Object.entries(builtInDict.entries)) addEntryToIndex(k, entry);
  for (const [k, entry] of Object.entries(LOCAL_DE_DICT)) addEntryToIndex(k, entry);
  builtInDict.searchIndex = index;
  builtInDict.phoneticMap = pMap;
}

function editDistance(a, b, maxDist = 2) {
  const m = a.length;
  const n = b.length;
  if (Math.abs(m - n) > maxDist) return maxDist + 1;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    let rowMin = maxDist + 1;
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        val = Math.min(val, dp[i - 2][j - 2] + 1);
      }
      dp[i][j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxDist) return maxDist + 1;
  }
  return dp[m][n];
}

function findFuzzyGermanSuggestions(rawDe, limit = 7) {
  const bare = vocabKey(stripArticle(rawDe));
  if (!bare || bare.length < 3 || /\s/.test(bare)) return [];
  const foldedQ = foldGermanAscii(bare);
  const phonQ = dePhoneticKey(bare);
  const results = [];
  const seen = new Set();
  const pushRec = (rec, reason, rank) => {
    if (!rec || seen.has(rec.key)) return;
    seen.add(rec.key);
    results.push({ ...rec, reason, rank });
  };

  // 1. Exact phonetic hits (e.g. Gebur -> die Gebühr, Frustuck -> das Frühstück)
  if (phonQ.length >= 3) {
    const phonHits = builtInDict.phoneticMap.get(phonQ) || [];
    const sorted = [...phonHits].sort((a, b) => editDistance(foldedQ, a.folded, 4) - editDistance(foldedQ, b.folded, 4));
    for (const rec of sorted) pushRec(rec, 'phonetic', 0);
  }

  // 2. Prefix hits on ASCII-folded keys (e.g. Gebur -> die Geburt, der Geburtstag)
  const prefixHits = [];
  const typo1Hits = [];
  const typo2Hits = [];
  for (const rec of builtInDict.searchIndex) {
    if (seen.has(rec.key)) continue;
    if (rec.folded.startsWith(foldedQ)) {
      prefixHits.push(rec);
      continue;
    }
    if (foldedQ.length >= 4 && Math.abs(rec.folded.length - foldedQ.length) <= 2) {
      const d = editDistance(foldedQ, rec.folded, foldedQ.length >= 5 ? 2 : 1);
      if (d === 1) typo1Hits.push(rec);
      else if (d === 2 && foldedQ.length >= 5 && rec.phonetic[0] === phonQ[0]) typo2Hits.push(rec);
    }
  }
  prefixHits.sort((a, b) => a.folded.length - b.folded.length).slice(0, 6).forEach(r => pushRec(r, 'prefix', 1));
  typo1Hits.sort((a, b) => a.folded.length - b.folded.length).slice(0, 5).forEach(r => pushRec(r, 'typo1', 2));
  typo2Hits.sort((a, b) => a.folded.length - b.folded.length).slice(0, 4).forEach(r => pushRec(r, 'typo2', 3));

  return results.slice(0, limit);
}

function findAutocompleteSuggestions(rawDe, limit = 7) {
  const bare = vocabKey(stripArticle(rawDe));
  if (!bare || bare.length < 2 || /\s/.test(bare)) return [];
  const foldedQ = foldGermanAscii(bare);
  const phonQ = dePhoneticKey(bare);
  const out = [];
  const seen = new Set();
  const pushRec = (rec, reason) => {
    if (!rec || seen.has(rec.key)) return;
    seen.add(rec.key);
    out.push({ ...rec, reason });
  };

  // Exact key match first
  const exact = builtInDict.entries[bare] || LOCAL_DE_DICT[bare];
  if (exact) {
    pushRec({
      key: bare,
      folded: foldedQ,
      phonetic: phonQ,
      lemma: exact.lemma || bare,
      pos: exact.pos || '',
      zh: cleanSpace((exact.senses?.[0]?.[1] ?? exact.senses?.[0]?.zh) || '').split('；')[0]
    }, 'exact');
  }

  // Exact phonetic hits (surfaces die Gebühr while typing "Gebur"!)
  if (bare.length >= 3 && phonQ) {
    const phonHits = builtInDict.phoneticMap.get(phonQ) || [];
    for (const rec of phonHits) pushRec(rec, 'phonetic');
  }

  // Prefix matches (surfaces die Geburt, der Geburtstag)
  const prefixes = [];
  for (const rec of builtInDict.searchIndex) {
    if (!seen.has(rec.key) && rec.folded.startsWith(foldedQ)) {
      prefixes.push(rec);
    }
  }
  prefixes.sort((a, b) => a.folded.length - b.folded.length);
  for (const rec of prefixes) {
    if (out.length >= limit) break;
    pushRec(rec, 'prefix');
  }
  return out.slice(0, limit);
}

function mergeAltEntries(targetEntry, alts) {
  if (!targetEntry || !Array.isArray(alts) || !alts.length) return;
  const sig = obj => `${cleanSpace(obj?.lemma || '').toLowerCase()}||${cleanSpace(obj?.pos || '').toLowerCase()}`;
  const seen = new Set([sig(targetEntry), ...(Array.isArray(targetEntry.alt) ? targetEntry.alt.map(sig) : [])]);
  const list = Array.isArray(targetEntry.alt) ? [...targetEntry.alt] : [];
  for (const a of alts) {
    if (!a || !a.lemma) continue;
    const s = sig(a);
    if (seen.has(s)) continue;
    seen.add(s);
    list.push(a);
  }
  if (list.length) targetEntry.alt = list;
}

async function loadDictTier(url, tier = 'core') {
  const markDone = () => {
    if (tier === 'ext') builtInDict.extLoaded = true;
    else if (tier === 'ext2') builtInDict.ext2Loaded = true;
    else builtInDict.loaded = true;
  };
  if (typeof fetch !== 'function') {
    markDone();
    return builtInDict;
  }
  try {
    const data = await fetchJsonWithTimeout(url, { timeoutMs: 14000 });
    if (data && data.entries && typeof data.entries === 'object') {
      for (const [k, entry] of Object.entries(data.entries)) {
        const prev = builtInDict.entries[k];
        if (!prev) {
          builtInDict.entries[k] = entry;
        } else {
          const prevAlts = prev.alt;
          builtInDict.entries[k] = { ...entry };
          mergeAltEntries(builtInDict.entries[k], prevAlts);
          mergeAltEntries(builtInDict.entries[k], [prev]);
          mergeAltEntries(builtInDict.entries[k], entry.alt);
        }
      }
      if (data.alts && typeof data.alts === 'object') {
        for (const [k, altList] of Object.entries(data.alts)) {
          if (builtInDict.entries[k]) {
            mergeAltEntries(builtInDict.entries[k], altList);
          } else if (Array.isArray(altList) && altList.length) {
            builtInDict.entries[k] = { ...altList[0], alt: altList.slice(1) };
          }
        }
      }
      if (data.forms && typeof data.forms === 'object') {
        Object.assign(builtInDict.forms, data.forms);
      }
      builtInDict.count = Object.keys(builtInDict.entries).length;
      rebuildBuiltInSearchIndex();
      markDone();
      const btn = typeof document !== 'undefined' && document.getElementById('openAiConfigBtn');
      if (btn && !aiConfig.enabled) {
        btn.textContent = `✓ 内置权威词库 · ${builtInDict.count} 词`;
      }
      return builtInDict;
    }
  } catch {}
  markDone();
  return builtInDict;
}

rebuildBuiltInSearchIndex();
const builtInDictReady = loadDictTier('./content/de-dict.json?v=16', 'core');
const builtInDictExtReady = loadDictTier('./content/de-dict-ext.json?v=16', 'ext');
const builtInDictExt2Ready = loadDictTier('./content/de-dict-ext2.json?v=16', 'ext2');

const VOCAB_SAMPLES = ['der Zug', 'Schloss', 'bequem', 'aufstehen'];
const POS_LABELS = {
  noun: '名词',
  verb: '动词',
  adjective: '形容词',
  adverb: '副词',
  phrase: '短语',
  preposition: '介词',
  conjunction: '连词',
  pronoun: '代词',
  interjection: '感叹词',
  article: '冠词'
};

let vocabInputValue = '';
let vocabDraft = null;
let vocabLoading = false;
let vocabError = '';
let vocabQuery = '';
let vocabFilter = 'all';
let vocabRequestSeq = 0;
let vocabAutoTimer = 0;

function vocabKey(text) {
  return String(text || '').trim().replace(/\s+/g, ' ').toLowerCase();
}
function cleanSpace(text) {
  return String(text || '').replace(/\s+/g, ' ').trim();
}
function stripArticle(text) {
  return cleanSpace(text).replace(/^(der|die|das|ein|eine|einen|einem|einer)\s+/i, '');
}
function vocabValues() {
  return Object.values(state.vocabWords || {});
}
function vocabRecycleValues() {
  return Object.values(state.vocabRecycleBin || {});
}
function vocabByText(text) {
  const key = vocabKey(text);
  const bare = vocabKey(stripArticle(text));
  return vocabValues().find(x => vocabKey(x.de) === key || (bare && vocabKey(stripArticle(x.de)) === bare && vocabKey(x.de) === key));
}
function gardenVocabValues() {
  return vocabValues().filter(x => x.inGarden !== false);
}
function dueVocab() {
  return gardenVocabValues()
    .filter(x => (x.due || 0) <= Date.now())
    .sort((a, b) => (a.due || 0) - (b.due || 0));
}
function vocabDueLabel(item) {
  if (item.inGarden === false) return '未加入记忆花园';
  if ((item.due || 0) <= Date.now()) return '现在复习';
  const diff = item.due - Date.now();
  if (diff < 3600000) return `${Math.max(1, Math.round(diff / 60000))} 分钟后`;
  if (diff < 86400000) return `${Math.max(1, Math.round(diff / 3600000))} 小时后`;
  return new Intl.DateTimeFormat('zh-CN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(item.due);
}
function vocabMasteryLabel(item) {
  if (item.inGarden === false) return '仅词本';
  if ((item.reps || 0) >= 2) return `已稳定 · 连续 ${item.reps} 次`;
  if ((item.reps || 0) === 1) return '巩固中';
  return '新词';
}
function posLabel(pos) {
  if (!pos) return '';
  const k = String(pos).toLowerCase().trim();
  return POS_LABELS[k] ? `${POS_LABELS[k]} · ${k}` : k;
}

function isLikelyMojibake(text) {
  const s = String(text || '');
  if (!s) return false;
  if (/[\u0080-\u009f]/.test(s)) return true;
  if (/[ÃÂÅÇÈÉÊËÌÍÎÏÐÑÒÓÔÕÖØÙÚÛÜÝÞàáâãåçèéêëìíîïðñòóôõøùúûýþÿ]{2,}/.test(s) && !/[äöüÄÖÜß]/.test(s)) return true;
  return false;
}
function hasChinese(text) {
  return /[\u3400-\u9fff]/.test(String(text || ''));
}
function hasLatin(text) {
  return /[A-Za-z]/.test(String(text || ''));
}

function normalizeSenses(rawSenses) {
  const out = [];
  const seenEn = new Set();
  const seenZh = new Set();
  for (const s of rawSenses || []) {
    const en = cleanSpace(Array.isArray(s) ? s[0] : s?.en);
    const zh = cleanSpace(Array.isArray(s) ? s[1] : s?.zh);
    if (!en && !zh) continue;
    const enKey = en.toLowerCase().replace(/^to\s+/, '');
    const zhKey = zh.toLowerCase();
    if (enKey && seenEn.has(enKey) && (!zhKey || seenZh.has(zhKey))) continue;
    if (enKey) seenEn.add(enKey);
    if (zhKey) seenZh.add(zhKey);
    out.push({ en, zh });
    if (out.length >= TOP_MEANINGS_LIMIT) break;
  }
  return out;
}

function getVocabSenses(item) {
  if (!item) return [];
  if (Array.isArray(item.senses) && item.senses.length) {
    return normalizeSenses(item.senses);
  }
  const enArr = Array.isArray(item.enList)
    ? item.enList.map(cleanSpace).filter(Boolean)
    : String(item.en || '').split(/[;；\n]+/).map(cleanSpace).filter(Boolean);
  const zhArr = Array.isArray(item.zhList)
    ? item.zhList.map(cleanSpace).filter(Boolean)
    : String(item.zh || '').split(/[;；\n]+/).map(cleanSpace).filter(Boolean);
  const count = Math.min(TOP_MEANINGS_LIMIT, Math.max(enArr.length, zhArr.length));
  const pairs = [];
  for (let i = 0; i < count; i++) {
    pairs.push({ en: enArr[i] || '', zh: zhArr[i] || '' });
  }
  return normalizeSenses(pairs);
}

function sensesToLegacyFields(senses) {
  const clean = normalizeSenses(senses);
  const enList = clean.map(s => s.en).filter(Boolean);
  const zhList = clean.map(s => s.zh).filter(Boolean);
  return {
    senses: clean,
    enList,
    zhList,
    en: enList.join('; '),
    zh: zhList.join('；')
  };
}

function formatInlineSenses(senses) {
  const list = normalizeSenses(senses);
  if (!list.length) return '—';
  return list
    .map((s, i) => `${i + 1}. ${[s.en, s.zh].filter(Boolean).join(' · ')}`)
    .join('　');
}

function renderAlignedSensesTable(senses, { showEn = true, showZh = true } = {}) {
  const list = normalizeSenses(senses);
  if (!list.length) return `<p class="meaning-slots-empty">—</p>`;
  return `<ol class="aligned-senses">${list
    .map((s, idx) => `<li>
      <i>${idx + 1}</i>
      <span class="sense-en ${showEn ? '' : 'sense-masked'}" lang="en">${showEn ? esc(s.en || '—') : '••••'}</span>
      <span class="sense-zh ${showZh ? '' : 'sense-masked'}">${showZh ? esc(s.zh || '—') : '••••'}</span>
    </li>`)
    .join('')}</ol>`;
}

async function fetchJsonWithTimeout(url, { method = 'GET', headers, body, timeoutMs = 6000 } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal
    });
    const text = await res.text();
    if (!res.ok) {
      let msg = `HTTP ${res.status}`;
      try {
        const j = JSON.parse(text);
        msg = j?.error?.message || j?.message || msg;
      } catch {}
      const err = new Error(msg);
      err.status = res.status;
      throw err;
    }
    const trimmed = text.trim();
    if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) {
      throw new Error('Non-JSON response');
    }
    return JSON.parse(trimmed);
  } finally {
    clearTimeout(timer);
  }
}

// ===== Layer 1: Authoritative AI Dictionary (Duden / Langenscheidt Standard + Strict 1-to-1 Aligned EN↔ZH) =====
const AI_SYSTEM_PROMPT = `你是一位严谨的德语-英语-简体中文三语权威词典编纂专家（严格对标 Duden / Langenscheidt / 朗氏德汉双解词典规范）。
用户会输入一个德语单词、短语或漏打变音符的德语词（如 blod → blöd、kuhlschrank → der Kühlschrank），请你严格输出纯 JSON 对象（不要包含 Markdown 代码块或任何额外解释），格式如下：
{
  "lemma": "标准词形：名词必须补全定冠词并首字母大写（如 der Zug / die Möglichkeit / das Schloss）；动词用小写不定式（如 entscheiden / aufstehen）；形容词和副词用小写原级（如 bequem / blöd）；漏打变音符或大小写错误请自动纠正",
  "pos": "noun|verb|adjective|adverb|phrase|preposition|conjunction|pronoun|interjection",
  "meta": "规范语法栏：名词写词性与复数（如 m. · Pl. die Züge，不可数写 不可数）；动词写过去式、完成时及可分/反身/支配格（如 Prät. entschied · Perf. hat entschieden · sich entscheiden für + A，可分动词加 可分）；形容词写常用比较级/最高级（如 Komp. bequemer · Sup. am bequemsten，不规则请标出）；其他词性写简明用法",
  "senses": [
    { "en": "该义项最地道简明的英文对应词（动词以 to 开头，同义词用 ; 隔开）", "zh": "与本条英文严格一一对应的地道简体中文释义（同义词用 ； 隔开，必要时括号标注常见搭配或语境）" }
  ],
  "exampleDe": "一句自然高频的 A2-B1 德语例句（优先展示第一常用义项）",
  "exampleZh": "该例句的地道简体中文翻译"
}
严格校准规则：
1. senses 最多 5 条，严格按现代德语日常使用频率从高到低排列；如果该词只有 1 或 2 个常用义项，就只写 1 或 2 条，绝不要为了凑 5 条而硬塞生僻、古语、方言或重复意思。
2. 每一条 senses[i] 的 en 和 zh 必须严格一一对应同一个义项，绝不错位、绝不数量不等。
3. 多词性高频词（如 gleich、morgen、weg）可在 senses 中覆盖最常用的核心义项，并在括号里简注词性/语境。
4. 中文必须使用自然地道的简体中文，禁止繁体字、禁止拼音、禁止生硬机翻腔。`;

function isWordCalibrated(item) {
  return !!(
    item?.calibrated ||
    item?.provider === 'dict' ||
    item?.provider === 'local' ||
    String(item?.provider || '').startsWith('ai:')
  );
}

function renderRefLinks(de) {
  const head = stripArticle(de) || cleanSpace(de);
  if (!head) return '';
  const q = encodeURIComponent(head);
  return `<div class="vocab-ref-links"><span>权威核对：</span><a href="https://www.duden.de/suchen/dudenonline/${q}" target="_blank" rel="noopener noreferrer">Duden ↗</a><a href="https://www.dwds.de/wb/${q}" target="_blank" rel="noopener noreferrer">DWDS ↗</a><a href="https://www.godic.net/dicts/de/${q}" target="_blank" rel="noopener noreferrer">德语助手 ↗</a></div>`;
}

const GEMINI_DICT_SCHEMA = {
  type: 'OBJECT',
  properties: {
    lemma: { type: 'STRING' },
    pos: { type: 'STRING' },
    meta: { type: 'STRING' },
    senses: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          en: { type: 'STRING' },
          zh: { type: 'STRING' }
        },
        required: ['en', 'zh']
      }
    },
    exampleDe: { type: 'STRING' },
    exampleZh: { type: 'STRING' }
  },
  required: ['lemma', 'pos', 'meta', 'senses', 'exampleDe', 'exampleZh']
};

function formatAiErrorMessage(err, isGemini = true) {
  const raw = cleanSpace(err?.message || '');
  if (/User location is not supported/i.test(raw)) {
    return '当前网络所在地区（如国内直连或香港节点）不支持 Gemini API，请切换代理至美国/日本/新加坡节点后再试。（注：日常 A1–B1 词汇已全部内置免 Key 权威词库，不配 Key 也能直接使用）';
  }
  if (/API key not valid|API_KEY_INVALID|invalid.*key|incorrect api key/i.test(raw) || err?.status === 401 || err?.status === 403) {
    return 'API Key 无效或权限未开通，请确认复制了完整的密钥（Gemini 以 AIza 开头）。';
  }
  if (/quota|RESOURCE_EXHAUSTED|rate limit/i.test(raw) || err?.status === 429) {
    return '当前 Key 触发免费额度频率限制（429），请稍等几十秒后再试。';
  }
  if (/Failed to fetch|NetworkError|Load failed|AbortError/i.test(raw) || err?.name === 'AbortError' || err?.name === 'TypeError') {
    return isGemini
      ? '网络连接超时或被拦截（国内访问 Google 接口需可用代理；日常学习可直接用免 Key 内置权威词库）。'
      : '网络连接超时或被跨域拦截，请检查网络或接口地址。';
  }
  return raw || '请求失败，请检查模型名称与网络连接。';
}

async function queryAiDictionary(de, cfg = aiConfig) {
  if (!cfg?.enabled || !cfg?.apiKey || !cfg?.url || !cfg?.model) {
    throw new Error('AI 未配置');
  }
  const useNativeGemini =
    cfg.preset === 'gemini' || /generativelanguage\.googleapis\.com\/v1beta\/models/i.test(cfg.url);

  let content = '';
  let usedModel = cleanSpace(cfg.model);
  if (useNativeGemini) {
    const rawBase = cleanSpace(cfg.url);
    const baseUrl = /\/openai\/chat\/completions/i.test(rawBase)
      ? AI_PRESETS.gemini.url
      : rawBase.replace(/\/+$/, '');
    const explicitEndpoint = /generateContent$/i.test(baseUrl);
    const modelCandidates = explicitEndpoint
      ? [usedModel]
      : [...new Set([usedModel, 'gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.0-flash', 'gemini-flash-latest'].filter(Boolean))];
    const payload = {
      systemInstruction: { parts: [{ text: AI_SYSTEM_PROMPT }] },
      contents: [{ role: 'user', parts: [{ text: `请按权威德语词典规范校准并查询德语词条：${de}` }] }],
      generationConfig: {
        temperature: 0.1,
        responseMimeType: 'application/json',
        responseSchema: GEMINI_DICT_SCHEMA
      }
    };

    let data = null;
    let lastErr = null;
    for (let i = 0; i < modelCandidates.length; i++) {
      const m = modelCandidates[i];
      const endpoint = explicitEndpoint ? baseUrl : `${baseUrl}/${encodeURIComponent(m)}:generateContent`;
      try {
        data = await fetchJsonWithTimeout(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': cfg.apiKey
          },
          body: payload,
          timeoutMs: 20000
        });
        usedModel = m;
        break;
      } catch (err) {
        lastErr = err;
        const msg = String(err?.message || '');
        if (/User location is not supported|API key not valid|API_KEY_INVALID/i.test(msg)) {
          throw new Error(formatAiErrorMessage(err, true));
        }
        // If custom header triggered CORS/network error, try ?key= without custom header before moving on
        if (!err?.status && (err?.name === 'TypeError' || /Failed to fetch|NetworkError|Load failed/i.test(msg))) {
          try {
            const sep = endpoint.includes('?') ? '&' : '?';
            data = await fetchJsonWithTimeout(`${endpoint}${sep}key=${encodeURIComponent(cfg.apiKey)}`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: payload,
              timeoutMs: 20000
            });
            usedModel = m;
            break;
          } catch (err2) {
            lastErr = err2;
            const msg2 = String(err2?.message || '');
            if (/User location is not supported|API key not valid|API_KEY_INVALID/i.test(msg2)) {
              throw new Error(formatAiErrorMessage(err2, true));
            }
          }
        }
        const retryable = err?.status === 404 || err?.status === 400 || err?.status === 429 || /not found|unsupported|quota/i.test(msg);
        if (!retryable) throw new Error(formatAiErrorMessage(err, true));
      }
    }
    if (!data) {
      throw new Error(formatAiErrorMessage(lastErr, true));
    }
    content = (data?.candidates?.[0]?.content?.parts || []).map(p => p?.text || '').join('');
  } else {
    try {
      const data = await fetchJsonWithTimeout(cfg.url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${cfg.apiKey}`
        },
        body: {
          model: cfg.model,
          temperature: 0.1,
          messages: [
            { role: 'system', content: AI_SYSTEM_PROMPT },
            { role: 'user', content: `请按权威德语词典规范校准并查询德语词条：${de}` }
          ]
        },
        timeoutMs: 20000
      });
      content = data?.choices?.[0]?.message?.content || '';
    } catch (err) {
      throw new Error(formatAiErrorMessage(err, false));
    }
  }

  if (!content) throw new Error('AI 返回内容为空');
  const jsonText = String(content)
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  const match = jsonText.match(/\{[\s\S]*\}/);
  if (!match) throw new Error('AI 返回格式无法解析');
  const parsed = JSON.parse(match[0]);
  const senses = normalizeSenses(parsed.senses).filter(s => s.en && s.zh);
  if (!senses.length) throw new Error('AI 未返回有效释义');
  const exampleDe = cleanSpace(parsed.exampleDe || '');
  const exampleZh = cleanSpace(parsed.exampleZh || '');
  const note = exampleDe ? (exampleZh ? `${exampleDe} — ${exampleZh}` : exampleDe) : '';
  return {
    lemma: cleanSpace(parsed.lemma || de),
    pos: cleanSpace(parsed.pos || ''),
    meta: cleanSpace(parsed.meta || ''),
    senses,
    note,
    calibrated: true,
    usedModel,
    provider: `ai:${cfg.preset}`
  };
}

function umlautCandidates(word) {
  const s = cleanSpace(word);
  if (!s || /\s/.test(s) || /[äöüßÄÖÜ]/.test(s)) return [];
  const out = [];
  const add = cand => { if (cand && cand !== s && !out.includes(cand)) out.push(cand); };
  add(s.replace(/ae/g, 'ä').replace(/oe/g, 'ö').replace(/ue/g, 'ü').replace(/Ae/g, 'Ä').replace(/Oe/g, 'Ö').replace(/Ue/g, 'Ü'));
  if (/ss/i.test(s)) add(s.replace(/ss/g, 'ß'));
  const pairs = [['o', 'ö'], ['a', 'ä'], ['u', 'ü'], ['O', 'Ö'], ['A', 'Ä'], ['U', 'Ü']];
  for (const [plain, uml] of pairs) {
    for (let i = 0; i < s.length; i++) {
      if (s[i] === plain) add(s.slice(0, i) + uml + s.slice(i + 1));
    }
  }
  return out.slice(0, 8);
}

// ===== Layer 2: Curated Built-in & Offline Authoritative German Lexicon =====
function resolveBuiltInEntry(candKey) {
  if (!candKey) return null;
  if (builtInDict.entries[candKey]) {
    return { hit: builtInDict.entries[candKey], fromBuiltIn: true };
  }
  const mappedKey = builtInDict.forms[candKey];
  if (mappedKey && builtInDict.entries[mappedKey]) {
    return { hit: builtInDict.entries[mappedKey], fromBuiltIn: true };
  }
  if (LOCAL_DE_DICT[candKey]) {
    return { hit: LOCAL_DE_DICT[candKey], fromBuiltIn: false };
  }
  return null;
}

function unUmlautVariants(s) {
  const out = [s];
  if (/äu/.test(s)) out.push(s.replace(/äu/g, 'au'));
  const pairs = [['ä', 'a'], ['ö', 'o'], ['ü', 'u']];
  for (const [u, base] of pairs) {
    if (s.includes(u)) out.push(s.replace(new RegExp(u, 'g'), base));
  }
  return [...new Set(out)];
}

const SEP_PREFIX_RE = /^(ab|an|auf|aus|bei|durch|ein|entgegen|fern|fest|fort|frei|heim|her|herab|herauf|heraus|herein|herunter|hin|hinab|hinauf|hinaus|hinein|hinunter|los|mit|nach|nieder|teil|über|um|unter|vor|vorbei|weg|weiter|wieder|zu|zurück|zusammen)/;

function resolveGermanMorphology(bare) {
  if (!bare || bare.length < 4 || /\s/.test(bare)) return null;

  // 1. Separable zu-infinitive (e.g. aufzumachen -> aufmachen)
  const sepZu = bare.match(/^([a-zäöüß]{2,9})zu([a-zäöüß]{4,})$/);
  if (sepZu && SEP_PREFIX_RE.test(sepZu[1])) {
    const r = resolveBuiltInEntry(sepZu[1] + sepZu[2]);
    if (r?.hit?.pos === 'verb') return r;
  }

  // 2. Separable past participle (e.g. aufgemacht -> aufmachen)
  const sepGe = bare.match(/^([a-zäöüß]{2,9})ge([a-zäöüß]{3,})(?:en|et|t)$/);
  if (sepGe && SEP_PREFIX_RE.test(sepGe[1])) {
    for (const suf of ['en', 'n']) {
      const r = resolveBuiltInEntry(sepGe[1] + sepGe[2] + suf);
      if (r?.hit?.pos === 'verb') return r;
    }
  }

  // 3. Regular past participle ge-...-t / ge-...-en
  if (bare.startsWith('ge') && bare.length >= 6) {
    for (const end of ['en', 'et', 't']) {
      if (bare.endsWith(end) && bare.length - 2 - end.length >= 3) {
        const root = bare.slice(2, -end.length);
        for (const suf of ['en', 'n']) {
          const r = resolveBuiltInEntry(root + suf);
          if (r?.hit?.pos === 'verb') return r;
        }
      }
    }
  }

  // 4. Conjugated/participial verb inflections
  for (const end of ['test', 'tet', 'ten', 'te', 'end', 'ende', 'enden', 'ender', 'endes', 'st', 'et', 't', 'e']) {
    if (!bare.endsWith(end)) continue;
    const stem = bare.slice(0, -end.length);
    if (stem.length < 3) continue;
    for (const suf of ['en', 'n', 'eln', 'ern']) {
      const cand = suf.length === 3 && stem.endsWith(suf[0]) ? stem + suf.slice(1) : stem + suf;
      const r = resolveBuiltInEntry(cand);
      if (r?.hit?.pos === 'verb') return r;
    }
  }

  // 5. Adjective declensions & comparatives/superlatives
  if (bare.length >= 5) {
    for (const end of ['eren', 'erer', 'eres', 'erem', 'ere', 'sten', 'ster', 'stes', 'stem', 'ste', 'en', 'er', 'es', 'em', 'e']) {
      if (!bare.endsWith(end)) continue;
      const stem = bare.slice(0, -end.length);
      if (stem.length < 4) continue;
      for (const v of unUmlautVariants(stem)) {
        for (const cand of [v, `${v}e`]) {
          const r = resolveBuiltInEntry(cand);
          if (r?.hit?.pos === 'adjective') return r;
        }
      }
    }
  }

  // 6. Noun plurals / genitive / feminine (-in/-innen)
  if (bare.length >= 4) {
    for (const end of ['innen', 'in', 'ern', 'nen', 'en', 'er', 'es', 'e', 'n', 's']) {
      if (!bare.endsWith(end)) continue;
      const stem = bare.slice(0, -end.length);
      if (stem.length < 4) continue;
      for (const v of unUmlautVariants(stem)) {
        for (const cand of [v, `${v}e`]) {
          const r = resolveBuiltInEntry(cand);
          if (r?.hit?.pos === 'noun') return r;
        }
      }
    }
  }

  return null;
}

function formatSibling(hit, fromBuiltIn, fallbackDe = '') {
  return {
    lemma: hit.lemma || fallbackDe,
    meta: hit.meta || '',
    pos: hit.pos || '',
    senses: normalizeSenses(hit.senses),
    note: hit.note || '',
    calibrated: true,
    provider: fromBuiltIn ? 'dict' : 'local'
  };
}

function orderHomographCandidates(rawInput, resolved) {
  const { hit, fromBuiltIn, matchedKey } = resolved;
  const rawList = [hit, ...(Array.isArray(hit.alt) ? hit.alt : [])];
  // If user looked up a key directly (e.g. "macht") that ALSO exists in forms (e.g. macht -> machen), include form target!
  const kFormTarget = matchedKey && builtInDict.forms[matchedKey];
  if (kFormTarget && builtInDict.entries[kFormTarget]) {
    rawList.push(builtInDict.entries[kFormTarget]);
  }
  const seen = new Set();
  const deduped = [];
  for (const item of rawList) {
    if (!item || !item.lemma) continue;
    const s = `${cleanSpace(item.lemma).toLowerCase()}||${cleanSpace(item.pos).toLowerCase()}`;
    if (seen.has(s)) continue;
    seen.add(s);
    deduped.push(formatSibling(item, fromBuiltIn, rawInput));
  }
  if (!deduped.length) return null;

  const trimmed = cleanSpace(rawInput);
  const artMatch = trimmed.match(/^(der|die|das)\s+/i);
  const bareOrig = stripArticle(trimmed);
  const isCap = /^[A-ZÄÖÜ]/.test(bareOrig);

  let ordered = [...deduped];
  if (artMatch) {
    const artPrefix = `${artMatch[1].toLowerCase()} `;
    ordered.sort((a, b) => {
      const aHit = a.lemma.toLowerCase().startsWith(artPrefix) ? 0 : 1;
      const bHit = b.lemma.toLowerCase().startsWith(artPrefix) ? 0 : 1;
      return aHit - bHit;
    });
  } else if (isCap) {
    ordered.sort((a, b) => {
      const aHit = a.pos === 'noun' ? 0 : 1;
      const bHit = b.pos === 'noun' ? 0 : 1;
      return aHit - bHit;
    });
  } else {
    ordered.sort((a, b) => {
      const aHit = a.pos !== 'noun' ? 0 : 1;
      const bHit = b.pos !== 'noun' ? 0 : 1;
      return aHit - bHit;
    });
  }

  return {
    ...ordered[0],
    siblings: ordered
  };
}

function lookupLocalGerman(de) {
  const key = vocabKey(de);
  const bare = vocabKey(stripArticle(de));
  let resolved = null;
  let matchedKey = '';
  const tryKey = k => {
    const r = resolveBuiltInEntry(k);
    if (r) {
      resolved = r;
      matchedKey = k;
      return true;
    }
    return false;
  };
  tryKey(key) || tryKey(bare);
  if (!resolved && bare) {
    for (const cand of umlautCandidates(bare)) {
      if (tryKey(vocabKey(cand))) break;
    }
  }
  if (!resolved && bare) {
    resolved = resolveGermanMorphology(bare);
    if (!resolved) {
      for (const cand of umlautCandidates(bare)) {
        resolved = resolveGermanMorphology(vocabKey(cand));
        if (resolved) break;
      }
    }
  }
  if (!resolved?.hit) return null;
  return orderHomographCandidates(de, { ...resolved, matchedKey });
}

function resolveGermanCompound(de) {
  const bare = vocabKey(stripArticle(de));
  if (!bare || bare.length < 8 || /\s/.test(bare)) return null;
  const fugen = ['', 's', 'es', 'n', 'en', 'er'];
  // Prefer longer head noun on the right (at least 4 chars) and meaningful modifier on the left (at least 3 chars)
  for (let i = 3; i <= bare.length - 4; i++) {
    const left = bare.slice(0, i);
    const leftEntry = resolveBuiltInEntry(left);
    if (!leftEntry?.hit || leftEntry.hit.pos === 'article' || leftEntry.hit.pos === 'pronoun') continue;
    for (const f of fugen) {
      if (f && !bare.startsWith(f, i)) continue;
      const right = bare.slice(i + f.length);
      if (right.length < 4) continue;
      const rightEntry = resolveBuiltInEntry(right);
      if (!rightEntry?.hit || rightEntry.hit.pos !== 'noun') continue;
      const artMatch = cleanSpace(rightEntry.hit.lemma).match(/^(der|die|das)\s+/i);
      const article = artMatch ? artMatch[1].toLowerCase() : '';
      const origBare = stripArticle(de);
      const capHead = origBare ? origBare[0].toUpperCase() + origBare.slice(1) : bare;
      const leftZh = normalizeSenses(leftEntry.hit.senses)[0]?.zh?.split('；')[0] || '';
      const rightZh = normalizeSenses(rightEntry.hit.senses)[0]?.zh?.split('；')[0] || '';
      return {
        article,
        lemmaWithArticle: article ? `${article} ${capHead}` : capHead,
        meta: rightEntry.hit.meta || '',
        note: `复合词构成：${leftEntry.hit.lemma}${leftZh ? `（${leftZh}）` : ''} + ${rightEntry.hit.lemma}${rightZh ? `（${rightZh}）` : ''}`
      };
    }
  }
  return null;
}

// ===== Layer 3: Strict 1-to-1 Aligned Free Fallback (Multi-POS round-robin + auto-umlaut) =====
const RARE_WIKT_LABEL_RE = /\b(archaic|obsolete|dated|vulgar|euphemis\w*|rare|dialect\w*|regional|brewing|military|nautical|heraldry|zoology|botany|mining|hunting|fencing|poetic|humorous|derogatory|offensive|jocular|Switzerland|Austria|Bavaria|anatomy|chemistry|physics|mathematics|linguistics|architecture|woodworking|carpentry)\b/i;

function parseWiktionaryDefHtml(html) {
  let h = String(html || '').replace(/<(ol|ul|dl|style)\b[\s\S]*$/i, '').trim();
  if (!h || /form-of-definition|use-with-mention/i.test(h)) return { term: '', rare: true };
  const labelMatch = h.match(/<span[^>]*class="[^"]*usage-label-sense[^"]*"[^>]*>([\s\S]*?)<\/span>/i);
  const labelText = labelMatch ? labelMatch[1].replace(/<[^>]+>/g, ' ').trim() : '';
  const explicitRare = !!labelText && RARE_WIKT_LABEL_RE.test(labelText);
  const hasUsageSpan = !!labelMatch;
  h = h.replace(/<style[^>]*>[\s\S]*?<\/style>/gi, ' ');
  h = h.replace(/<span[^>]*class="[^"]*mention-gloss[^"]*"[^>]*>[\s\S]*?<\/span>/gi, ' ');
  h = h.replace(/<span[^>]*class="[^"]*usage-label[^"]*"[^>]*>[\s\S]*?<\/span>/gi, ' ');
  const text = h
    .replace(/<[^>]+>/g, ' ')
    .replace(/\.mw-parser-output[^\n]*/g, ' ')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!text) return { term: '', rare: true };
  if (/^(inflection|plural|genitive|dative|accusative|nominative|comparative|superlative|participle|past|present|imperative|subjunctive|alternative|archaic|obsolete|dated|misspelling|eye dialect|ellipsis|short for|clipping|initialism|abbreviation|form of|synonym of|a type of|any of|one who|someone who|something that|similar to|made from|used to|used for|the act of|the state of)\b/i.test(text)) {
    return { term: '', rare: true };
  }
  const parts = text
    .split(/\s*[;,]\s*/)
    .map(p => cleanSpace(p.replace(/^[:\-–—\s]+/, '').replace(/^(a|an)\s+/i, '').replace(/[.:\s]+$/, '')))
    .filter(p => p && hasLatin(p) && p.length <= 24 && p.split(/\s+/).length <= 3 && !/^(similar to|made from|relating to|pertaining to|having|being|which|that|used as)\b/i.test(p));
  if (!parts.length) return { term: '', rare: true };
  return { term: parts.slice(0, 2).join('; '), rare: explicitRare, labeled: hasUsageSpan };
}

async function queryWiktionarySenses(de) {
  const head = stripArticle(de);
  if (!head || /\s/.test(head)) return null;
  const tryWord = async word => {
    const data = await fetchJsonWithTimeout(`https://en.wiktionary.org/api/rest_v1/page/definition/${encodeURIComponent(word)}`, { timeoutMs: 4000 });
    return Array.isArray(data?.de) && data.de.length ? { word, entries: data.de } : null;
  };
  let found = null;
  try { found = await tryWord(head); } catch {}
  if (!found && head[0] !== head[0].toUpperCase()) { try { found = await tryWord(head[0].toUpperCase() + head.slice(1)); } catch {} }
  if (!found && head[0] !== head[0].toLowerCase()) { try { found = await tryWord(head.toLowerCase()); } catch {} }
  if (!found) {
    // Auto-umlaut fallback when user omits ä/ö/ü/ß (e.g. "blod" -> "blöd", "spass" -> "Spaß")
    for (const cand of umlautCandidates(head)) {
      try {
        found = await tryWord(cand);
        if (found) break;
        if (cand[0] !== cand[0].toUpperCase()) {
          found = await tryWord(cand[0].toUpperCase() + cand.slice(1));
          if (found) break;
        }
      } catch {}
    }
  }
  if (!found) return null;

  // Group clean senses by partOfSpeech and round-robin across POS so multi-POS words (like gleich: adj + adv) get all key meanings.
  const buckets = [];
  for (const e of found.entries) {
    const core = [];
    const labeled = [];
    for (const d of e.definitions || []) {
      const parsed = parseWiktionaryDefHtml(d.definition);
      if (!parsed.term || parsed.rare) continue;
      if (vocabKey(parsed.term) === vocabKey(found.word)) continue;
      (parsed.labeled ? labeled : core).push(parsed.term);
    }
    const items = core.length >= 2 ? core : [...core, ...labeled.slice(0, 2)];
    if (items.length) buckets.push(items);
  }

  const out = [];
  const seen = new Set();
  for (let round = 0; round < 5 && out.length < TOP_MEANINGS_LIMIT; round++) {
    let addedInRound = false;
    for (const b of buckets) {
      if (round >= b.length) continue;
      const t = b[round];
      const k = t.split(';')[0].trim().toLowerCase().replace(/^to\s+/, '');
      if (seen.has(k)) continue;
      seen.add(k);
      out.push(t);
      addedInRound = true;
      if (out.length >= TOP_MEANINGS_LIMIT) break;
    }
    if (!addedInRound) break;
  }
  return out.length ? { list: out, pos: found.entries[0]?.partOfSpeech || '', resolvedWord: found.word } : null;
}

function cleanMtText(raw, { isZh, singleWord, sourceText }) {
  let t = cleanSpace(raw);
  if (!t || isLikelyMojibake(t) || /MYMEMORY WARNING|QUERY LENGTH LIMIT/i.test(t)) return '';
  t = t.replace(/\[[^\]]*\]/g, '').replace(/\([^)]*\)/g, '').replace(/[『』「」"']/g, '').trim();
  if (isZh) {
    const cjk = t.split(/\s+/).filter(hasChinese);
    if (cjk.length > 1 && cjk.every(p => p.length <= 4)) t = cjk[cjk.length - 1];
  }
  t = cleanSpace(t.replace(/^[,，、;；:：\d.)\s]+/, '').replace(/\d+$/, '').replace(/[,，、;；:：]+$/, ''));
  if (!t) return '';
  if (isZh && (!hasChinese(t) || /[A-Za-z;；]/.test(t))) return '';
  if (!isZh && !hasLatin(t)) return '';
  const head = stripArticle(sourceText);
  if (vocabKey(t) === vocabKey(sourceText) || (head && vocabKey(t) === vocabKey(head))) return '';
  if (singleWord) {
    if (/[?!！？]/.test(t)) return '';
    if (isZh && t.length > 8) return '';
    if (!isZh && (t.length > 28 || t.split(/\s+/).length > 4)) return '';
  }
  return t;
}

async function querySimpleMt(text, sl, tl, singleWord = true) {
  // Try Google GTX single translation first (fast, high quality when reachable), fallback to MyMemory MT!.
  try {
    const g = await fetchJsonWithTimeout(
      `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(sl)}&tl=${encodeURIComponent(tl)}&dt=t&q=${encodeURIComponent(text)}`,
      { timeoutMs: 3200 }
    );
    const primary = cleanSpace((g?.[0] || []).map(p => p?.[0] || '').join(''));
    const cleaned = cleanMtText(primary, { isZh: tl.startsWith('zh'), singleWord, sourceText: text });
    if (cleaned) return cleaned;
  } catch {}
  try {
    const mm = await fetchJsonWithTimeout(
      `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${encodeURIComponent(`${sl}|${tl}`)}`,
      { timeoutMs: 5000 }
    );
    const isZh = tl.startsWith('zh');
    const mt = (mm?.matches || []).find(m => m?.['created-by'] === 'MT!' && cleanMtText(m.translation, { isZh, singleWord, sourceText: text }));
    return (
      cleanMtText(mt?.translation, { isZh, singleWord, sourceText: text }) ||
      cleanMtText(mm?.responseData?.translatedText, { isZh, singleWord, sourceText: text })
    );
  } catch {
    return '';
  }
}

async function queryAlignedFreeFallback(de) {
  const singleWord = !/\s/.test(stripArticle(de));
  const [wikt, directZh] = await Promise.all([
    singleWord ? queryWiktionarySenses(de).catch(() => null) : Promise.resolve(null),
    querySimpleMt(de, 'de', 'zh-CN', singleWord)
  ]);
  const resolvedDe = wikt?.resolvedWord && vocabKey(wikt.resolvedWord) !== vocabKey(stripArticle(de)) ? wikt.resolvedWord : de;
  const directEn = wikt?.list?.length ? wikt.list[0] : await querySimpleMt(resolvedDe, 'de', 'en', singleWord);

  const pairs = [];
  if (directEn && directZh) {
    pairs.push({ en: directEn, zh: directZh });
  }
  const extraEn = (wikt?.list || []).slice(1, TOP_MEANINGS_LIMIT).filter(sense => {
    const headSense = sense.split(';')[0].trim().toLowerCase().replace(/^to\s+/, '');
    const firstEn = (directEn || '').split(';')[0].trim().toLowerCase().replace(/^to\s+/, '');
    return headSense && headSense !== firstEn;
  });

  if (extraEn.length) {
    const translated = await Promise.all(
      extraEn.map(async enSense => {
        const primaryPiece = enSense.split(';')[0].trim();
        const zh = await querySimpleMt(primaryPiece, 'en', 'zh-CN', true);
        return zh ? { en: enSense, zh } : null;
      })
    );
    for (const p of translated) {
      if (p && !pairs.some(x => x.zh === p.zh)) pairs.push(p);
    }
  }

  if (!pairs.length && (directEn || directZh)) {
    pairs.push({ en: directEn || '', zh: directZh || '' });
  }

  return {
    lemma: resolvedDe,
    meta: '',
    pos: wikt?.pos || '',
    senses: normalizeSenses(pairs),
    note: '',
    provider: wikt ? 'free+wiktionary' : 'free'
  };
}

function cacheTranslation(de, result) {
  const key = vocabKey(de);
  const senses = normalizeSenses(result.senses).filter(s => s.en && s.zh);
  if (!key || !senses.length) return;
  state.vocabCache[key] = {
    v: 9,
    lemma: result.lemma || de,
    meta: result.meta || '',
    pos: result.pos || '',
    senses,
    note: result.note || '',
    calibrated: !!result.calibrated,
    provider: result.provider || 'online',
    cachedAt: Date.now()
  };
  const keys = Object.keys(state.vocabCache);
  if (keys.length > 200) {
    keys
      .sort((a, b) => (state.vocabCache[a].cachedAt || 0) - (state.vocabCache[b].cachedAt || 0))
      .slice(0, keys.length - 200)
      .forEach(k => delete state.vocabCache[k]);
  }
  save();
}

async function lookupBuiltInDualTier(de) {
  await Promise.all([builtInDictReady, builtInDictExtReady, builtInDictExt2Ready]);
  return lookupLocalGerman(de);
}

async function translateGermanWord(rawDe, { forceRefresh = false, skipFuzzy = false } = {}) {
  const de = cleanSpace(rawDe);
  const key = vocabKey(de);
  if (!de) return null;

  await builtInDictReady;

  const existing = vocabByText(de);
  if (existing && !forceRefresh) {
    const senses = getVocabSenses(existing);
    const localSibs = (await lookupBuiltInDualTier(de))?.siblings;
    return {
      de: existing.de,
      meta: existing.meta || '',
      pos: existing.pos || '',
      ...sensesToLegacyFields(senses),
      note: existing.note || '',
      calibrated: isWordCalibrated(existing),
      provider: existing.provider || 'saved',
      existingId: existing.id,
      ...(localSibs && localSibs.length > 1 ? { siblings: localSibs } : {})
    };
  }

  const cached = state.vocabCache[key];
  const cacheIsAi = String(cached?.provider || '').startsWith('ai:');
  const allowCache = !forceRefresh && !skipFuzzy && cached?.v === 9 && cached.senses?.length && (!aiConfig.enabled || cacheIsAi);
  if (allowCache) {
    return {
      de: cached.lemma || de,
      meta: cached.meta || '',
      pos: cached.pos || '',
      ...sensesToLegacyFields(cached.senses),
      note: existing?.note || cached.note || '',
      calibrated: !!(cached.calibrated || cacheIsAi),
      provider: cached.provider || 'cache',
      existingId: existing?.id || ''
    };
  }

  // 1. If AI Dictionary is explicitly enabled, try AI first and fall back seamlessly to 3-tier built-in lexicon on error.
  if (aiConfig.enabled && aiConfig.apiKey) {
    try {
      const aiRes = await queryAiDictionary(de);
      const result = {
        de: aiRes.lemma || de,
        meta: aiRes.meta || '',
        pos: aiRes.pos || '',
        ...sensesToLegacyFields(aiRes.senses),
        note: existing?.note || aiRes.note || '',
        calibrated: !!aiRes.calibrated,
        provider: aiRes.provider,
        existingId: existing?.id || ''
      };
      cacheTranslation(de, { ...result, lemma: result.de });
      if (vocabKey(result.de) !== key) cacheTranslation(result.de, { ...result, lemma: result.de });
      return result;
    } catch (err) {
      const localFallback = await lookupBuiltInDualTier(de);
      if (localFallback && localFallback.senses.length) {
        return {
          de: localFallback.lemma || de,
          meta: localFallback.meta || '',
          pos: localFallback.pos || '',
          ...sensesToLegacyFields(localFallback.senses),
          note: existing?.note || localFallback.note || '',
          calibrated: true,
          provider: localFallback.provider,
          existingId: existing?.id || '',
          ...(localFallback.siblings?.length > 1 ? { siblings: localFallback.siblings } : {})
        };
      }
      vocabError = `AI 词典调用失败（${err.message || '请检查 Key/网络'}），已回退基础词典`;
    }
  }

  // 2. 3-Tier Duden/Langenscheidt-calibrated German lexicon (11,300+ lemmas + homographs + morphology, zero API key!)
  const local = await lookupBuiltInDualTier(de);
  if (local && local.senses.length) {
    return {
      de: local.lemma || de,
      meta: local.meta || '',
      pos: local.pos || '',
      ...sensesToLegacyFields(local.senses),
      note: existing?.note || local.note || '',
      calibrated: true,
      provider: local.provider,
      existingId: existing?.id || '',
      ...(local.siblings?.length > 1 ? { siblings: local.siblings } : {})
    };
  }

  // 2b. Offline German phonetic & typo spell-correction (e.g. Gebur -> die Gebühr, Frustuck -> das Frühstück)
  const compound = resolveGermanCompound(de);
  const fuzzy = !skipFuzzy ? findFuzzyGermanSuggestions(de, 6) : [];
  if (!skipFuzzy && fuzzy.length && !compound) {
    const bareLen = stripArticle(de).length;
    const top = fuzzy[0];
    const highConfidence =
      (top.reason === 'phonetic' && bareLen >= 4) ||
      (top.reason === 'typo1' && bareLen >= 5);
    if (highConfidence) {
      const correctedLocal = lookupLocalGerman(top.lemma);
      if (correctedLocal && correctedLocal.senses.length) {
        const savedMatch = vocabByText(correctedLocal.lemma);
        return {
          de: correctedLocal.lemma,
          meta: correctedLocal.meta || '',
          pos: correctedLocal.pos || '',
          ...sensesToLegacyFields(correctedLocal.senses),
          note: savedMatch?.note || correctedLocal.note || '',
          calibrated: true,
          provider: correctedLocal.provider,
          existingId: savedMatch?.id || '',
          correctedFrom: de,
          suggestions: fuzzy.slice(1, 5),
          ...(correctedLocal.siblings?.length > 1 ? { siblings: correctedLocal.siblings } : {})
        };
      }
    }
  }

  // 3. Free aligned fallback (enriched with compound noun article & component breakdown if recognized)
  const free = await queryAlignedFreeFallback(de);
  let resolvedLemma = free.lemma || de;
  let resolvedPos = free.pos || '';
  let resolvedMeta = free.meta || '';
  if (compound) {
    if (!/^(der|die|das)\s+/i.test(resolvedLemma)) resolvedLemma = compound.lemmaWithArticle;
    if (!resolvedPos) resolvedPos = 'noun';
    if (!resolvedMeta && compound.meta) resolvedMeta = compound.meta;
  }
  const result = {
    de: resolvedLemma,
    meta: resolvedMeta,
    pos: resolvedPos,
    ...sensesToLegacyFields(free.senses),
    note: existing?.note || compound?.note || '',
    provider: free.senses.length ? free.provider : 'manual',
    existingId: existing?.id || '',
    ...(fuzzy.length ? { suggestions: fuzzy.slice(0, 5) } : {})
  };
  if (result.senses.some(s => s.en && s.zh)) {
    cacheTranslation(de, { ...result, lemma: result.de });
  }
  return result;
}

function providerBadgeText(provider) {
  if (!provider || provider === 'manual') return '手动填写';
  if (provider === 'saved') return '已在词本中';
  if (provider === 'dict') return '✓ 内置德语权威词库（免 Key 离线）· 英中严格对齐';
  if (provider === 'local') return '✓ 内置精编词库 · 英中严格对齐';
  if (provider.startsWith('ai:')) {
    const p = provider.slice(3);
    const label = AI_PRESETS[p]?.name?.split('（')[0] || 'AI';
    return `✦ ${label} AI 专业词典 · 英中严格对齐`;
  }
  return '在线基础词典 · 可点下方 Duden 核对或可选配置 AI 查生僻词';
}

function readDraftSensesFromDom() {
  const rows = [...document.querySelectorAll('[data-sense-row]')];
  if (!rows.length) return normalizeSenses(vocabDraft?.senses || []);
  const pairs = rows.map(row => ({
    en: cleanSpace(row.querySelector('[data-sense-field="en"]')?.value || ''),
    zh: cleanSpace(row.querySelector('[data-sense-field="zh"]')?.value || '')
  }));
  return normalizeSenses(pairs);
}

function saveVocabDraft({ joinGarden = true, clearAfter = true } = {}) {
  const inputVal = cleanSpace($('#vocabInput')?.value || '');
  if (
    vocabDraft &&
    inputVal &&
    vocabKey(inputVal) !== vocabKey(vocabDraft.de) &&
    vocabKey(stripArticle(inputVal)) !== vocabKey(stripArticle(vocabDraft.de)) &&
    vocabKey(inputVal) !== vocabKey(vocabDraft.correctedFrom || '')
  ) {
    handleTranslateSubmit(inputVal);
    toast('检测到你输入了新单词，正在先生成新翻译…');
    return null;
  }
  const de = cleanSpace(vocabDraft?.de || inputVal);
  const senses = readDraftSensesFromDom();
  const note = cleanSpace($('#draftNote')?.value || vocabDraft?.note || '');
  if (!de) {
    toast('请先输入德语单词。');
    return null;
  }
  if (!senses.length) {
    toast('请先生成或填写至少一条英语/中文对应释义。');
    return null;
  }

  const legacy = sensesToLegacyFields(senses);
  const existing = vocabByText(de);
  const recycled = vocabRecycleValues().find(x => vocabKey(x.de) === vocabKey(de));
  if (recycled) delete state.vocabRecycleBin[recycled.id];

  const now = Date.now();
  const calibrated = !!(
    vocabDraft?.calibrated ||
    vocabDraft?.provider === 'dict' ||
    vocabDraft?.provider === 'local' ||
    String(vocabDraft?.provider || '').startsWith('ai:')
  );
  let entry;
  if (existing) {
    const wasInGarden = existing.inGarden !== false;
    entry = {
      ...existing,
      de,
      meta: vocabDraft?.meta || existing.meta || '',
      pos: vocabDraft?.pos || existing.pos || '',
      ...legacy,
      note,
      provider: vocabDraft?.provider || existing.provider || 'manual',
      calibrated: calibrated || !!existing.calibrated,
      calibratedAt: calibrated ? now : (existing.calibratedAt || 0),
      inGarden: joinGarden ? true : existing.inGarden,
      due: joinGarden && !wasInGarden ? now : (existing.due || now),
      updatedAt: now
    };
    state.vocabWords[existing.id] = entry;
  } else {
    const id = `vocab_${now}_${Math.random().toString(36).slice(2, 6)}`;
    entry = {
      id,
      de,
      meta: vocabDraft?.meta || '',
      pos: vocabDraft?.pos || '',
      ...legacy,
      note,
      provider: vocabDraft?.provider || 'manual',
      calibrated,
      calibratedAt: calibrated ? now : 0,
      inGarden: joinGarden,
      due: now,
      interval: 0,
      ease: 2.5,
      reps: 0,
      reviews: 0,
      createdAt: now,
      updatedAt: now
    };
    state.vocabWords[id] = entry;
    today().words++;
  }

  clearTimeout(vocabAutoTimer);
  if (clearAfter) {
    vocabInputValue = '';
    vocabDraft = null;
    vocabError = '';
  } else {
    vocabDraft = { ...entry, existingId: entry.id };
  }
  save();
  syncDueBadge();
  render();
  toast(
    existing
      ? (joinGarden ? `「${de}」已更新并保持在记忆花园中。` : `「${de}」释义已更新。`)
      : (joinGarden ? `「${de}」已加入记忆花园，随时可以复习！` : `「${de}」已保存到词本。`)
  );
  return entry;
}

function toggleVocabGarden(id) {
  const item = state.vocabWords[id];
  if (!item) return;
  const next = item.inGarden === false;
  item.inGarden = next;
  if (next && !item.due) item.due = Date.now();
  item.updatedAt = Date.now();
  save();
  syncDueBadge();
  render();
  toast(next ? `「${item.de}」已加入记忆花园。` : `「${item.de}」已暂离记忆花园，仍保留在词本中。`);
}

function moveVocabToRecycleBin(id) {
  const item = state.vocabWords[id];
  if (!item) return;
  state.vocabRecycleBin[id] = { ...item, deletedAt: Date.now() };
  delete state.vocabWords[id];
  if (vocabDraft?.existingId === id) vocabDraft.existingId = '';
  save();
  syncDueBadge();
  render();
  toast(`「${item.de}」已移到回收站，可在记忆花园回收站恢复。`);
}

function restoreVocabFromRecycleBin(id) {
  const item = state.vocabRecycleBin[id];
  if (!item) return;
  if (!vocabByText(item.de)) {
    const restored = { ...item };
    delete restored.deletedAt;
    state.vocabWords[id] = restored;
  }
  delete state.vocabRecycleBin[id];
  save();
  syncDueBadge();
  renderRecycleBin();
  toast(`「${item.de}」已恢复到词本与记忆花园。`);
}

function confirmPermanentDeleteVocab(id) {
  const item = state.vocabRecycleBin[id];
  if (!item) return;
  modal(`<div class="delete-confirm"><div class="eyebrow">第一次确认</div><h2>要继续删除这个单词吗？</h2><p class="dialog-note">“${esc(item.de)}”将从回收站进入永久删除流程。</p><div class="actions"><button class="secondary" id="cancelVocabDelete">取消</button><button class="primary danger-action" id="continueVocabDelete">继续删除</button></div></div>`);
  $('#cancelVocabDelete').onclick = renderRecycleBin;
  $('#continueVocabDelete').onclick = () => {
    modal(`<div class="delete-confirm"><div class="eyebrow">第二次确认</div><h2>确认永久删除？</h2><p class="dialog-note">删除后无法恢复 “${esc(item.de)}” 及其记忆进度。</p><div class="actions"><button class="secondary" id="cancelVocabDeleteFinal">返回</button><button class="primary danger-action" id="deleteVocabFinally">确认永久删除</button></div></div>`);
    $('#cancelVocabDeleteFinal').onclick = renderRecycleBin;
    $('#deleteVocabFinally').onclick = () => {
      delete state.vocabRecycleBin[id];
      save();
      syncDueBadge();
      renderRecycleBin();
      toast('单词已永久删除。');
    };
  };
}

function loadVocabIntoEditor(id) {
  const item = state.vocabWords[id];
  if (!item) return;
  vocabInputValue = item.de;
  vocabError = '';
  vocabLoading = false;
  const senses = getVocabSenses(item);
  vocabDraft = {
    de: item.de,
    meta: item.meta || '',
    pos: item.pos || '',
    ...sensesToLegacyFields(senses),
    note: item.note || '',
    provider: 'saved',
    existingId: item.id
  };
  if (page !== 'home') {
    navigate('home');
  } else {
    render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
}

function filteredVocabList() {
  const q = vocabQuery.trim().toLowerCase();
  const now = Date.now();
  return vocabValues()
    .filter(item => {
      if (vocabFilter === 'due') return item.inGarden !== false && (item.due || 0) <= now;
      if (vocabFilter === 'steady') return item.inGarden !== false && (item.reps || 0) >= 2;
      if (vocabFilter === 'garden') return item.inGarden !== false;
      return true;
    })
    .filter(item => {
      if (!q) return true;
      const senses = getVocabSenses(item);
      const blob = `${item.de} ${item.meta || ''} ${senses.map(s => `${s.en} ${s.zh}`).join(' ')} ${item.note || ''}`.toLowerCase();
      return blob.includes(q);
    })
    .sort((a, b) => {
      const aDue = a.inGarden !== false && (a.due || 0) <= now ? 0 : 1;
      const bDue = b.inGarden !== false && (b.due || 0) <= now ? 0 : 1;
      if (aDue !== bDue) return aDue - bDue;
      return (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0);
    });
}

function applyCalibrationToWord(id, aiRes) {
  const existing = state.vocabWords[id];
  if (!existing || !aiRes?.senses?.length) return null;
  const legacy = sensesToLegacyFields(aiRes.senses);
  const now = Date.now();
  const updated = {
    ...existing,
    de: aiRes.lemma || existing.de,
    pos: aiRes.pos || existing.pos || '',
    meta: aiRes.meta || existing.meta || '',
    ...legacy,
    note: aiRes.note || existing.note || '',
    provider: aiRes.provider || `ai:${aiConfig.preset}`,
    calibrated: true,
    calibratedAt: now,
    updatedAt: now
  };
  state.vocabWords[id] = updated;
  cacheTranslation(updated.de, { ...updated, lemma: updated.de });
  save();
  return updated;
}

async function calibrateSingleWord(id) {
  const item = state.vocabWords[id];
  if (!item) return;
  const safeId = typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(id) : id;
  const btn = document.querySelector(`[data-vocab-calibrate="${safeId}"]`);
  if (btn) {
    btn.disabled = true;
    btn.textContent = '校准中…';
  }
  try {
    await Promise.all([builtInDictReady, builtInDictExtReady, builtInDictExt2Ready]);
    const localRes = lookupLocalGerman(item.de);
    let resolved = null;
    if (aiConfig.enabled && aiConfig.apiKey) {
      try {
        resolved = await queryAiDictionary(item.de);
      } catch (err) {
        if (localRes) {
          resolved = localRes;
        } else {
          throw err;
        }
      }
    } else if (localRes) {
      resolved = localRes;
    }

    if (!resolved) {
      if (btn) {
        btn.disabled = false;
        btn.textContent = '✦ 校准';
      }
      toast(`「${item.de}」暂未收录在内置权威词库，可点进编辑看 Duden 或可选配置 AI 查生僻词。`);
      return;
    }

    const updated = applyCalibrationToWord(id, resolved);
    render();
    toast(`✓ 已按权威词典校准「${updated?.de || item.de}」`);
  } catch (err) {
    if (btn) {
      btn.disabled = false;
      btn.textContent = '✦ 校准';
    }
    toast(`校准失败：${err.message || '请稍后重试'}`);
  }
}

let calibrationCancelled = false;

async function openBatchCalibrationModal() {
  await Promise.all([builtInDictReady, builtInDictExtReady, builtInDictExt2Ready]);
  const all = vocabValues();
  const uncalibrated = all.filter(x => !isWordCalibrated(x));
  if (!all.length) {
    toast('词本里还没有单词，先在翻译台查几个德语词吧。');
    return;
  }

  let running = false;
  let doneCount = 0;
  let okCount = 0;
  let failCount = 0;
  let targetTotal = 0;
  let currentWord = '';
  let logs = [];
  const hasAi = !!(aiConfig.enabled && aiConfig.apiKey);
  const dictTotal = builtInDict.count || Object.keys(LOCAL_DE_DICT).length;

  const renderCalModal = () => {
    const pct = targetTotal ? Math.round((doneCount / targetTotal) * 100) : 0;
    modal(`<div class="ai-modal">
      <div class="eyebrow">DICTIONARY CALIBRATION · 权威词典一键校准</div>
      <h2>一键校准我的德语词本</h2>
      <p class="dialog-note">${hasAi
        ? `优先使用内置权威词库（${dictTotal} 词免 Key 秒校），未收录生僻词自动调用 <strong>${esc(AI_PRESETS[aiConfig.preset]?.name?.split('（')[0] || 'AI')} 词典</strong>。`
        : `直接使用已内置的 <strong>Duden / 朗氏精编词库（共 ${dictTotal} 词 · 无需任何 API Key · 离线可用）</strong>，自动补全<strong>冠词/复数/动词三态 + 1–5 条英中严格对齐释义 + 实用例句</strong>。`}
        <br>记忆花园的复习时间与熟练度会<strong>100% 完整保留</strong>。</p>
      <div class="vocab-mini-stats">
        <span><strong>${all.length}</strong>词本总数</span>
        <span><strong>${uncalibrated.length}</strong>待校准旧词</span>
        <span><strong>${all.length - uncalibrated.length}</strong>已校准</span>
      </div>
      ${running || doneCount ? `
        <div class="cal-progress-wrap">
          <div class="cal-progress-head">
            <span>${running ? `正在校准：${esc(currentWord)}…` : calibrationCancelled ? '已手动停止校准' : '校准完成'}</span>
            <b>${doneCount} / ${targetTotal}（成功 ${okCount}${failCount ? `，未收录/跳过 ${failCount}` : ''}）</b>
          </div>
          <div class="bar"><i style="width:${pct}%"></i></div>
        </div>
        ${logs.length ? `<div class="cal-log">${logs.slice(-6).map(l => `<div class="cal-log-row ${l.ok ? 'ok' : 'err'}"><span>${l.ok ? '✓' : '·'} ${esc(l.title)}</span><small>${esc(l.detail)}</small></div>`).join('')}</div>` : ''}
      ` : ''}
      <div class="actions">
        ${running ? `
          <button type="button" class="secondary danger-action" id="stopCalBtn">停止校准</button>
        ` : `
          ${uncalibrated.length ? `<button type="button" class="primary" id="calPendingBtn">一键校准待处理旧词（${uncalibrated.length} 个）→</button>` : ''}
          <button type="button" class="${uncalibrated.length ? 'secondary' : 'primary'}" id="calAllBtn">全部重新校准（${all.length} 个）</button>
          <button type="button" class="text-btn" id="closeCalBtn">关闭</button>
        `}
      </div>
    </div>`);

    const runBatch = async list => {
      if (!list.length) return;
      calibrationCancelled = false;
      running = true;
      doneCount = 0;
      okCount = 0;
      failCount = 0;
      targetTotal = list.length;
      logs = [];
      renderCalModal();

      for (const item of list) {
        if (calibrationCancelled) break;
        currentWord = item.de;
        renderCalModal();
        try {
          let resolved = lookupLocalGerman(item.de);
          let usedRemoteAi = false;
          if (!resolved && hasAi) {
            resolved = await queryAiDictionary(item.de);
            usedRemoteAi = true;
          }
          if (resolved) {
            const updated = applyCalibrationToWord(item.id, resolved);
            okCount++;
            logs.push({
              ok: true,
              title: updated.de,
              detail: `${updated.meta ? updated.meta + ' · ' : ''}${updated.senses.length} 条对齐释义`
            });
          } else {
            failCount++;
            logs.push({ ok: false, title: item.de, detail: '内置词库暂未收录（保留原词条）' });
          }
          doneCount++;
          renderCalModal();
          if (usedRemoteAi && !calibrationCancelled && doneCount < targetTotal) {
            await new Promise(r => setTimeout(r, 250));
          }
        } catch (err) {
          failCount++;
          logs.push({ ok: false, title: item.de, detail: err.message || '请求失败' });
          doneCount++;
          renderCalModal();
        }
      }
      running = false;
      render();
      renderCalModal();
      toast(`词本校准完成：成功校准 ${okCount} 个${failCount ? `，未收录/跳过 ${failCount} 个` : ''}。`);
    };

    if ($('#calPendingBtn')) $('#calPendingBtn').onclick = () => runBatch(uncalibrated);
    if ($('#calAllBtn')) $('#calAllBtn').onclick = () => runBatch(all);
    if ($('#stopCalBtn')) $('#stopCalBtn').onclick = () => { calibrationCancelled = true; };
    if ($('#closeCalBtn')) $('#closeCalBtn').onclick = () => { $('#lesson').close(); render(); };
  };

  renderCalModal();
}

// ===== AI Dictionary Settings Modal =====
function openAiSettingsModal() {
  let selectedPreset = aiConfig.preset || 'gemini';
  const renderAiModal = () => {
    const p = AI_PRESETS[selectedPreset] || AI_PRESETS.gemini;
    let currentUrl = selectedPreset === aiConfig.preset && aiConfig.url ? aiConfig.url : p.url;
    if (selectedPreset === 'gemini' && /\/openai\/chat\/completions/i.test(currentUrl)) {
      currentUrl = AI_PRESETS.gemini.url;
    }
    const currentModel = selectedPreset === aiConfig.preset && aiConfig.model ? aiConfig.model : p.model;
    const isGemini = selectedPreset === 'gemini';
    const showAdvancedDirectly = selectedPreset === 'custom';
    modal(`<div class="ai-modal">
      <div class="eyebrow">OPTIONAL AI EXTENSION · 选配扩展（日常词库已免 Key 内置）</div>
      <h2>词典引擎与可选 AI 扩展</h2>
      <p class="dialog-note">本站已内置 <strong>Duden / 朗氏规范德语词库（覆盖全教材 32 课 + A1–B1 高频词，免 Key 离线可用）</strong>，日常查词与旧词校准已直接生效。<br>如果你经常查 <strong>C1/C2 专业生僻词或复杂整句</strong>，才需要选配一个 AI 词典 Key；API Key 仅保存在本机浏览器。</p>
      <div class="ai-preset-grid">
        ${Object.entries(AI_PRESETS).map(([k, info]) => `<button type="button" class="ai-preset-btn ${selectedPreset === k ? 'selected' : ''}" data-ai-preset="${k}"><strong>${esc(info.name.split('（')[0])}</strong><small>${esc((info.name.match(/（(.+)）/) || [])[1] || '任意兼容接口')}</small></button>`).join('')}
      </div>
      <div class="ai-preset-tip">
        <p>${esc(p.tip)}${p.keyUrl ? ` <a href="${p.keyUrl}" target="_blank" rel="noopener noreferrer">${isGemini ? '1. 点此打开 Google AI Studio 复制免费 Key ↗' : '去获取 Key ↗'}</a>` : ''}</p>
      </div>
      <div class="ai-form-fields">
        <label class="vocab-note-field">
          <span>${isGemini ? '2. 粘贴你的 Google Gemini API Key（仅存本机浏览器）' : 'API Key（仅存本机浏览器）'}</span>
          <div class="sync-token-row">
            <input id="aiKeyInput" type="password" autocomplete="off" spellcheck="false" value="${esc(aiConfig.apiKey || '')}" placeholder="${isGemini ? '粘贴你的 Gemini API Key（AIza...）' : '粘贴你的 API Key…'}">
            <button type="button" class="secondary" id="toggleAiKeyVis">显示</button>
          </div>
        </label>
        ${showAdvancedDirectly ? `
          <div class="vocab-fields">
            <label class="vocab-note-field">
              <span>接口地址（Chat Completions URL）</span>
              <input id="aiUrlInput" type="text" value="${esc(currentUrl)}" placeholder="https://.../chat/completions">
            </label>
            <label class="vocab-note-field">
              <span>模型名称</span>
              <input id="aiModelInput" type="text" value="${esc(currentModel)}" placeholder="如 gpt-4o-mini">
            </label>
          </div>
        ` : `
          <details class="sync-advanced">
            <summary>高级设置（模型 / 接口地址，默认 ${esc(currentModel)}）</summary>
            <div class="vocab-fields" style="margin-top:8px">
              <label class="vocab-note-field">
                <span>接口地址</span>
                <input id="aiUrlInput" type="text" value="${esc(currentUrl)}" placeholder="${esc(p.url)}">
              </label>
              <label class="vocab-note-field">
                <span>模型名称</span>
                <input id="aiModelInput" type="text" value="${esc(currentModel)}" placeholder="${esc(p.model)}">
              </label>
            </div>
          </details>
        `}
      </div>
      <div id="aiTestResult" aria-live="polite"></div>
      <div class="actions">
        <button type="button" class="primary" id="saveAndTestAiBtn">${isGemini ? '测试连接并启用 Gemini 词典 →' : '测试连接并启用 AI 词典 →'}</button>
        ${aiConfig.enabled ? '<button type="button" class="secondary danger-action" id="disableAiBtn">停用 AI 词典</button>' : ''}
      </div>
    </div>`);

    document.querySelectorAll('[data-ai-preset]').forEach(b => {
      b.onclick = () => {
        selectedPreset = b.dataset.aiPreset;
        renderAiModal();
      };
    });
    if ($('#toggleAiKeyVis')) {
      $('#toggleAiKeyVis').onclick = () => {
        const inp = $('#aiKeyInput');
        if (!inp) return;
        const show = inp.type === 'password';
        inp.type = show ? 'text' : 'password';
        $('#toggleAiKeyVis').textContent = show ? '隐藏' : '显示';
      };
    }
    if ($('#disableAiBtn')) {
      $('#disableAiBtn').onclick = () => {
        aiConfig.enabled = false;
        saveAiConfig();
        $('#lesson').close();
        render();
        toast('已切回免 Key 内置权威词库模式。');
      };
    }
    if ($('#saveAndTestAiBtn')) {
      $('#saveAndTestAiBtn').onclick = async () => {
        const apiKey = cleanSpace($('#aiKeyInput')?.value || '');
        const url = cleanSpace($('#aiUrlInput')?.value || '');
        const model = cleanSpace($('#aiModelInput')?.value || '');
        if (!apiKey || !url || !model) {
          toast('请完整填写 API Key、接口地址和模型名称。');
          return;
        }
        const btn = $('#saveAndTestAiBtn');
        const box = $('#aiTestResult');
        btn.disabled = true;
        btn.textContent = '正在测试查询 “Schloss”…';
        box.innerHTML = '';
        const candidate = { preset: selectedPreset, apiKey, url, model, enabled: true };
        try {
          const sample = await queryAiDictionary('Schloss', candidate);
          if (sample.usedModel) candidate.model = sample.usedModel;
          aiConfig = candidate;
          saveAiConfig();
          // Clear non-AI cached entries so future lookups use AI automatically.
          for (const [k, v] of Object.entries(state.vocabCache || {})) {
            if (!String(v?.provider || '').startsWith('ai:')) delete state.vocabCache[k];
          }
          save();
          const uncalCount = vocabValues().filter(x => !isWordCalibrated(x)).length;
          box.innerHTML = `<div class="feedback"><strong>✓ 连接成功！AI 精准词典已启用${sample.usedModel ? `（模型：${esc(sample.usedModel)}）` : ''}</strong><p>实测 “${esc(sample.lemma)}”（${esc(sample.meta)}）：${esc(formatInlineSenses(sample.senses))}</p></div>${uncalCount ? `<button type="button" class="primary wide" id="startCalAfterAi" style="margin-top:8px"><span>立即一键校准已保存的 ${uncalCount} 个旧词</span><span>→</span></button>` : ''}`;
          if ($('#startCalAfterAi')) $('#startCalAfterAi').onclick = openBatchCalibrationModal;
          btn.disabled = false;
          btn.textContent = '✓ 已启用，关闭弹窗';
          btn.onclick = () => {
            $('#lesson').close();
            render();
          };
          toast('AI 精准德语词典已启用！');
        } catch (err) {
          const friendlyMsg = formatAiErrorMessage(err, isGemini);
          box.innerHTML = `<div class="feedback warn"><strong>连接测试未通过</strong><p>${esc(friendlyMsg)}</p></div>`;
          btn.disabled = false;
          btn.textContent = '重新测试并启用 →';
        }
      };
    }
  };
  renderAiModal();
}

function renderVocabDraftCard() {
  if (vocabLoading) {
    return `<div class="vocab-result loading"><span class="vocab-spinner" aria-hidden="true"></span><div><strong>正在查询 “${esc(vocabInputValue)}”…</strong><small>${aiConfig.enabled ? 'AI 专业词典正在生成英中严格对齐的释义与例句…' : '正在整理英中一一对应的常用翻译…'}</small></div></div>`;
  }
  if (!vocabDraft) {
    return `<div class="vocab-placeholder">
      <div class="vocab-placeholder-copy">
        <strong>输入任意德语单词或短语，生成英中严格一一对应的常用翻译</strong>
        <p>已内置 <strong>Duden / 朗氏规范德语权威词库</strong>（覆盖全教材 32 课 + A1–B1 高频词，支持自动补全变音符 ä/ö/ü 与动词变位/名词复数，无需任何 Key）。${aiConfig.enabled ? '当前同时已启用 <b>✦ AI 生僻词扩展</b>。' : ''}</p>
      </div>
      <div class="vocab-samples">
        <span>试试看：</span>
        ${VOCAB_SAMPLES.map(w => `<button type="button" class="sample-chip" data-sample="${esc(w)}">${esc(w)}</button>`).join('')}
      </div>
    </div>`;
  }
  const existing = vocabDraft.existingId ? state.vocabWords[vocabDraft.existingId] : vocabByText(vocabDraft.de);
  const inGarden = existing && existing.inGarden !== false;
  const rows = Array.isArray(vocabDraft.senses) && vocabDraft.senses.length ? vocabDraft.senses.slice(0, TOP_MEANINGS_LIMIT) : [{ en: '', zh: '' }];
  return `<div class="vocab-result ready">
    <div class="vocab-result-head">
      <div>
        <div class="vocab-word-line">
          <strong class="vocab-headword" lang="de">${esc(vocabDraft.de)}</strong>
          ${vocabDraft.pos ? `<span class="vocab-pos">${esc(posLabel(vocabDraft.pos))}</span>` : ''}
          ${vocabDraft.meta ? `<span class="vocab-meta-pill">${esc(vocabDraft.meta)}</span>` : ''}
        </div>
        <small class="vocab-source-tag">${esc(providerBadgeText(vocabDraft.provider))}${vocabError ? ` · ${esc(vocabError)}` : ''}</small>
      </div>
      <button type="button" class="secondary vocab-speak-btn" data-say="${esc(vocabDraft.de)}" aria-label="朗读德语单词">🔊 听发音</button>
    </div>
    ${vocabDraft.correctedFrom ? `
      <div class="vocab-correction-bar">
        <span>已自动按德语发音/拼写纠错「${esc(vocabDraft.correctedFrom)}」→ <strong>${esc(vocabDraft.de)}</strong></span>
        ${Array.isArray(vocabDraft.suggestions) && vocabDraft.suggestions.length ? `
          <div class="vocab-correction-chips">
            <span>相近词：</span>
            ${vocabDraft.suggestions.map(s => `<button type="button" class="vocab-suggest-chip" data-suggest-pick="${esc(s.lemma)}">${esc(s.lemma)}${s.zh ? ` · ${esc(s.zh)}` : ''}</button>`).join('')}
          </div>
        ` : ''}
        <button type="button" class="text-btn vocab-force-raw" id="forceOriginalQuery">仍按「${esc(vocabDraft.correctedFrom)}」联网查</button>
      </div>
    ` : Array.isArray(vocabDraft.suggestions) && vocabDraft.suggestions.length ? `
      <div class="vocab-correction-bar soft">
        <span>你是不是想查：</span>
        <div class="vocab-correction-chips">
          ${vocabDraft.suggestions.map(s => `<button type="button" class="vocab-suggest-chip" data-suggest-pick="${esc(s.lemma)}">${esc(s.lemma)}${s.zh ? ` · ${esc(s.zh)}` : ''}</button>`).join('')}
        </div>
      </div>
    ` : ''}
    ${Array.isArray(vocabDraft.siblings) && vocabDraft.siblings.length > 1 ? `
      <div class="vocab-homograph-bar" role="tablist" aria-label="同形多词性切换">
        <span class="vocab-homograph-label">同形多词性</span>
        ${vocabDraft.siblings.map((sib, i) => {
          const isActive = vocabKey(sib.lemma) === vocabKey(vocabDraft.de) && cleanSpace(sib.pos).toLowerCase() === cleanSpace(vocabDraft.pos).toLowerCase();
          const zhPreview = cleanSpace(sib.senses?.[0]?.zh || '').split('；')[0];
          const posShort = POS_LABELS[String(sib.pos || '').toLowerCase()] || sib.pos || '';
          return `<button type="button" class="vocab-homograph-tab ${isActive ? 'active' : ''}" data-homograph-idx="${i}">
            <strong>${esc(sib.lemma)}</strong>
            <span>${esc([posShort, zhPreview].filter(Boolean).join(' · '))}</span>
          </button>`;
        }).join('')}
      </div>
    ` : ''}

    <div class="aligned-editor">
      <div class="aligned-editor-head">
        <span>#</span>
        <span>English（英文释义）</span>
        <span>中文（与左侧一一对应）</span>
        <span></span>
      </div>
      <div class="aligned-editor-rows">
        ${rows.map((s, idx) => `<div class="aligned-editor-row" data-sense-row="${idx}">
          <em>${idx + 1}</em>
          <input type="text" lang="en" data-sense-field="en" data-sense-idx="${idx}" value="${esc(s.en || '')}" placeholder="English meaning">
          <input type="text" lang="zh-CN" data-sense-field="zh" data-sense-idx="${idx}" value="${esc(s.zh || '')}" placeholder="对应的中文释义">
          ${rows.length > 1 ? `<button type="button" class="sense-del-btn" data-remove-sense="${idx}" aria-label="删除第 ${idx + 1} 条释义">×</button>` : '<span></span>'}
        </div>`).join('')}
      </div>
      <div class="aligned-editor-foot">
        ${rows.length < TOP_MEANINGS_LIMIT ? `<button type="button" class="text-btn meaning-add-btn" id="addSenseRowBtn">+ 补充一条英中对应释义（最多 5 条）</button>` : '<span></span>'}
        ${!aiConfig.enabled && !['dict', 'local', 'saved'].includes(vocabDraft.provider) ? `<button type="button" class="text-btn ai-upgrade-link" id="openAiFromDraft">✦ 未收录词 · 可选配置 AI 词典 →</button>` : ''}
      </div>
    </div>

    <label class="vocab-note-field">
      <span>例句 / 助记笔记（可选）</span>
      <input id="draftNote" type="text" value="${esc(vocabDraft.note || '')}" placeholder="例如：Ich nehme den nächsten Zug. — 我坐下一班火车。">
    </label>
    <div class="vocab-result-actions">
      <button type="button" class="primary" id="saveVocabGarden">${inGarden ? '✓ 更新词条（已在记忆花园）' : '★ 保存并加入记忆花园'}</button>
      ${inGarden ? `<button type="button" class="secondary" id="reviewDraftNow">立即记忆 →</button>` : `<button type="button" class="secondary" id="saveVocabOnly">仅存词本</button>`}
      <button type="button" class="text-btn" id="retranslateDraft">${aiConfig.enabled ? '↻ AI 重新校准' : '↻ 重新翻译'}</button>
      <button type="button" class="text-btn" id="clearDraft">清空</button>
    </div>
    ${renderRefLinks(vocabDraft.de)}
  </div>`;
}

function renderVocabHome() {
  const d = today();
  const all = vocabValues();
  const inGarden = gardenVocabValues();
  const dueList = dueVocab();
  const totalDue = due().length + dueFavorites().length + dueList.length;
  const steady = inGarden.filter(x => (x.reps || 0) >= 2).length;
  const shown = filteredVocabList();

  return `<section class="intro">
      <div>
        <div class="eyebrow">WORTBUCH · GERMAN WORD STUDIO</div>
        <h1>输入德语单词，自动生成英中翻译。</h1>
        <p>每个义项英文与中文严格一一对应（最多 5 条），听标准德语发音，一键同步进记忆花园。</p>
      </div>
      <button class="passport-chip" id="goGardenChip">◷ 记忆花园 <b>${totalDue ? `${totalDue} 条待复习 →` : `${inGarden.length} 个单词在花园`}</b></button>
    </section>
    <section class="dashboard vocab-dashboard">
      <article class="panel vocab-studio">
        <div class="panel-title">
          <div>
            <div class="eyebrow">DE → EN ↔ 中文（逐条对齐）</div>
            <h2>德语生词翻译台</h2>
          </div>
          <button type="button" class="ai-config-pill active" id="openAiConfigBtn">${aiConfig.enabled ? (aiConfig.preset === 'gemini' ? '✦ Gemini 词典已开启' : '✦ AI 词典已开启') : `✓ 内置权威词库${builtInDict.count ? ` · ${builtInDict.count} 词` : ''}`}</button>
        </div>
        <form class="vocab-form" id="vocabForm">
          <div class="vocab-input-wrap">
            <input id="vocabInput" type="text" lang="de" autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(vocabInputValue)}" placeholder="输入德语单词或短语，如 Gebühr、Fest、das Fest、bequem…" aria-label="输入德语单词">
            <div id="vocabSuggestBox" class="vocab-suggest-box" hidden></div>
          </div>
          <button type="submit" class="primary" id="vocabTranslateBtn" ${vocabLoading ? 'disabled' : ''}>${vocabLoading ? '翻译中…' : '自动翻译 →'}</button>
        </form>
        <div class="umlaut-bar" aria-label="快速输入德语特殊字母">
          <span>快捷字母</span>
          ${['ä', 'ö', 'ü', 'ß', 'Ä', 'Ö', 'Ü'].map(ch => `<button type="button" class="umlaut-key" data-insert-char="${ch}">${ch}</button>`).join('')}
          <button type="button" class="text-btn vocab-podcast-shortcut" id="goPodcastQuick">▣ 每日播客 ↗</button>
        </div>
        <div id="vocabResult">${renderVocabDraftCard()}</div>
      </article>
      <div class="right-stack">
        <article class="panel review-card vocab-garden-card">
          <div class="eyebrow">◷ &nbsp; 记忆花园联动</div>
          <h3>${dueList.length ? `有 ${dueList.length} 个德语单词，等你今天复习。` : inGarden.length ? `已为 ${inGarden.length} 个德语单词安排好记忆节奏。` : '把查过的德语词，种进记忆花园。'}</h3>
          <p>每个加入记忆花园的单词都会按 SM-2 间隔重复安排复习，支持「德 → 英/中」与「英/中 → 德」双向回忆。</p>
          <div class="vocab-mini-stats">
            <span><strong>${all.length}</strong>词本收录</span>
            <span><strong>${dueList.length}</strong>待复习</span>
            <span><strong>${steady}</strong>已稳定</span>
          </div>
          <div class="vocab-garden-card-actions">
            <button type="button" class="primary wide" id="startVocabReview" ${inGarden.length ? '' : 'disabled'}>
              <span>${dueList.length ? `开始复习到期单词 · ${dueList.length}` : inGarden.length ? '开始闪卡巩固' : '先在左侧添加第一个单词'}</span>
              <span>→</span>
            </button>
            <button type="button" class="review-link" id="goReview">
              <span>前往记忆花园查看全部进度（共 ${totalDue} 待复习）</span>
              <span>↗</span>
            </button>
          </div>
        </article>
        <article class="panel daily">
          <div class="daily-head"><h2>今天，走一小步</h2><button class="edit-btn" id="editGoal">调整 ↗</button></div>
          <p>每收录一个新德语单词，都会记录到今天的积累里。</p>
          <div class="goal-row"><span class="goal-icon">Aa</span><div><strong>认识新单词</strong><small>查词并收入词本</small></div><b>${d.words}<span> / ${state.goal}</span></b></div>
          <div class="goal-row"><span class="goal-icon">≋</span><div><strong>学会实用句子</strong><small>教材与入门句型</small></div><b>${d.sentences}<span> / ${state.sentenceGoal}</span></b></div>
          <div class="goal-row"><span class="goal-icon">♧</span><div><strong>完成一次生活故事</strong><small>3 回合真实场景对话</small></div><b>${d.expressions}<span> / 1</span></b></div>
        </article>
      </div>
    </section>
    <section class="vocab-bank">
      <div class="section-heading vocab-bank-head">
        <div>
          <h2>我的德语词本 <span>MY VOCABULARY · ${all.length}</span></h2>
        </div>
        <div class="vocab-bank-tools">
          ${all.length ? (() => {
            const uncal = all.filter(x => !isWordCalibrated(x)).length;
            return `<button type="button" class="secondary vocab-calibrate-btn" id="batchCalibrateBtn">${uncal ? `✦ 校准 ${uncal} 个旧词` : '✦ 词本校准'}</button>`;
          })() : ''}
          <label class="vocab-search"><span>⌕</span><input id="vocabSearch" type="search" value="${esc(vocabQuery)}" placeholder="搜索德语 / English / 中文" aria-label="搜索已收录单词"></label>
          <div class="vocab-filters" role="tablist" aria-label="筛选单词">
            ${[['all', `全部 ${all.length}`], ['due', `待复习 ${dueList.length}`], ['steady', `已稳定 ${steady}`]].map(([k, label]) => `<button type="button" class="vocab-filter ${vocabFilter === k ? 'active' : ''}" data-vocab-filter="${k}">${label}</button>`).join('')}
          </div>
        </div>
      </div>
      <div class="vocab-grid">
        ${shown.length ? shown.map(item => {
          const isDue = item.inGarden !== false && (item.due || 0) <= Date.now();
          const senses = getVocabSenses(item);
          const calibrated = isWordCalibrated(item);
          return `<article class="panel vocab-card ${isDue ? 'due' : ''}">
            <div class="vocab-card-top">
              <div>
                <strong class="vocab-card-de" lang="de">${esc(item.de)}</strong>
                <div class="vocab-card-tags">
                  ${item.pos ? `<span class="vocab-card-pos">${esc(posLabel(item.pos))}</span>` : ''}
                  ${item.meta ? `<span class="vocab-card-meta-tag">${esc(item.meta)}</span>` : ''}
                  ${calibrated ? `<span class="vocab-cal-badge">✓ 已校准</span>` : ''}
                </div>
              </div>
              <button type="button" class="secondary vocab-card-sound" data-say="${esc(item.de)}" aria-label="朗读 ${esc(item.de)}">🔊</button>
            </div>
            <div class="vocab-card-aligned-box">
              ${renderAlignedSensesTable(senses)}
            </div>
            ${item.note ? `<p class="vocab-card-note">${esc(item.note)}</p>` : ''}
            <div class="vocab-card-meta">
              <span class="vocab-status ${isDue ? 'due' : item.inGarden === false ? 'muted' : ''}">${esc(vocabDueLabel(item))}</span>
              <small>${esc(vocabMasteryLabel(item))}</small>
            </div>
            <div class="vocab-card-actions">
              <button type="button" class="primary" data-vocab-review="${esc(item.id)}">记忆复习</button>
              <button type="button" class="secondary ${item.inGarden !== false ? 'in-garden' : ''}" data-vocab-garden="${esc(item.id)}">${item.inGarden !== false ? '★ 花园中' : '☆ 入花园'}</button>
              ${!calibrated ? `<button type="button" class="text-btn cal-inline-btn" data-vocab-calibrate="${esc(item.id)}">✦ 校准</button>` : ''}
              <button type="button" class="text-btn" data-vocab-edit="${esc(item.id)}">编辑</button>
              <button type="button" class="text-btn danger-text" data-vocab-trash="${esc(item.id)}">删除</button>
            </div>
          </article>`;
        }).join('') : `<div class="panel vocab-empty">
          <strong>${all.length ? '没有找到匹配的单词' : '你的德语词本还是空的'}</strong>
          <p>${all.length ? '换一个搜索词或切换筛选条件看看。' : '在上方输入你遇到的第一个德语单词，自动生成英中严格对齐的常用翻译，并加入记忆花园开始记忆。'}</p>
        </div>`}
      </div>
    </section>`;
}

function renderVocabSuggestBox(rawValue) {
  const box = typeof document !== 'undefined' && $('#vocabSuggestBox');
  if (!box) return;
  const cleaned = cleanSpace(rawValue);
  if (cleaned.length < 2) {
    box.hidden = true;
    box.innerHTML = '';
    return;
  }
  const items = findAutocompleteSuggestions(cleaned, 7);
  if (!items.length) {
    box.hidden = true;
    box.innerHTML = '';
    return;
  }
  box.innerHTML = items
    .map(item => {
      const posShort = POS_LABELS[String(item.pos || '').toLowerCase()] || item.pos || '';
      return `<button type="button" class="vocab-suggest-item" data-ac-pick="${esc(item.lemma)}">
        <strong lang="de">${esc(item.lemma)}</strong>
        <span>${esc([posShort, item.zh].filter(Boolean).join(' · '))}</span>
      </button>`;
    })
    .join('');
  box.hidden = false;
  box.querySelectorAll('[data-ac-pick]').forEach(btn => {
    btn.onmousedown = e => {
      e.preventDefault();
      const word = btn.dataset.acPick;
      vocabInputValue = word;
      if ($('#vocabInput')) $('#vocabInput').value = word;
      box.hidden = true;
      handleTranslateSubmit(word);
    };
  });
}

function handleVocabInputChange(rawValue, isComposing = false) {
  vocabInputValue = rawValue;
  clearTimeout(vocabAutoTimer);
  const cleaned = cleanSpace(rawValue);
  if (!isComposing) renderVocabSuggestBox(cleaned);
  const matchesCurrent =
    vocabDraft &&
    (vocabKey(cleaned) === vocabKey(vocabDraft.de) ||
      vocabKey(stripArticle(cleaned)) === vocabKey(stripArticle(vocabDraft.de)) ||
      (vocabDraft.correctedFrom && vocabKey(cleaned) === vocabKey(vocabDraft.correctedFrom)));
  if (vocabDraft && !matchesCurrent) {
    vocabRequestSeq++;
    vocabLoading = false;
    vocabDraft = null;
    vocabError = '';
    if ($('#vocabResult')) {
      $('#vocabResult').innerHTML = renderVocabDraftCard();
      bindVocabDraft();
    }
    if ($('#vocabTranslateBtn')) {
      $('#vocabTranslateBtn').disabled = false;
      $('#vocabTranslateBtn').textContent = '自动翻译 →';
    }
  }
  if (!isComposing && cleaned.length >= 2 && !matchesCurrent) {
    vocabAutoTimer = setTimeout(() => {
      if (page === 'home' && cleanSpace($('#vocabInput')?.value || '') === cleaned) {
        handleTranslateSubmit(cleaned);
      }
    }, aiConfig.enabled ? 800 : 650);
  }
}

async function handleTranslateSubmit(customWord = '', { forceRefresh = false, skipFuzzy = false } = {}) {
  clearTimeout(vocabAutoTimer);
  const box = typeof document !== 'undefined' && $('#vocabSuggestBox');
  if (box) box.hidden = true;
  const input = $('#vocabInput');
  const word = cleanSpace(customWord || input?.value || vocabInputValue);
  if (!word) {
    toast('请先输入一个德语单词或短语。');
    input?.focus();
    return;
  }
  vocabInputValue = word;
  vocabDraft = null;
  vocabLoading = true;
  vocabError = '';
  if ($('#vocabResult')) $('#vocabResult').innerHTML = renderVocabDraftCard();
  if ($('#vocabTranslateBtn')) {
    $('#vocabTranslateBtn').disabled = true;
    $('#vocabTranslateBtn').textContent = '翻译中…';
  }
  const reqId = ++vocabRequestSeq;
  try {
    const result = await translateGermanWord(word, { forceRefresh, skipFuzzy });
    if (reqId !== vocabRequestSeq) return;
    vocabLoading = false;
    vocabDraft = result;
    if (!result.senses?.length) {
      vocabError = '当前未获取到释义，可手动填写后保存';
    }
  } catch {
    if (reqId !== vocabRequestSeq) return;
    vocabLoading = false;
    vocabDraft = { de: word, meta: '', pos: '', senses: [{ en: '', zh: '' }], en: '', zh: '', enList: [], zhList: [], note: '', provider: 'manual' };
    vocabError = '网络暂时不可用，你可以手动输入翻译后保存';
  }
  if (page === 'home') {
    if ($('#vocabResult')) {
      $('#vocabResult').innerHTML = renderVocabDraftCard();
      bindVocabDraft();
    }
    if ($('#vocabTranslateBtn')) {
      $('#vocabTranslateBtn').disabled = false;
      $('#vocabTranslateBtn').textContent = '自动翻译 →';
    }
  }
}

function bindVocabDraft() {
  bindAudio();
  document.querySelectorAll('[data-suggest-pick]').forEach(btn => {
    btn.onclick = () => {
      const word = btn.dataset.suggestPick;
      if (!word) return;
      vocabInputValue = word;
      if ($('#vocabInput')) $('#vocabInput').value = word;
      handleTranslateSubmit(word);
    };
  });
  if ($('#forceOriginalQuery')) {
    $('#forceOriginalQuery').onclick = () => {
      const orig = vocabDraft?.correctedFrom;
      if (orig) handleTranslateSubmit(orig, { forceRefresh: true, skipFuzzy: true });
    };
  }
  document.querySelectorAll('[data-homograph-idx]').forEach(btn => {
    btn.onclick = () => {
      if (!vocabDraft || !Array.isArray(vocabDraft.siblings)) return;
      const sib = vocabDraft.siblings[Number(btn.dataset.homographIdx)];
      if (!sib) return;
      const saved = vocabByText(sib.lemma);
      vocabDraft = {
        de: sib.lemma,
        meta: sib.meta || '',
        pos: sib.pos || '',
        ...sensesToLegacyFields(sib.senses),
        note: saved?.note || sib.note || '',
        calibrated: true,
        provider: sib.provider || 'dict',
        existingId: saved?.id || '',
        siblings: vocabDraft.siblings
      };
      if ($('#vocabResult')) {
        $('#vocabResult').innerHTML = renderVocabDraftCard();
        bindVocabDraft();
      }
    };
  });
  document.querySelectorAll('[data-sample]').forEach(b => {
    b.onclick = () => {
      vocabInputValue = b.dataset.sample;
      if ($('#vocabInput')) $('#vocabInput').value = vocabInputValue;
      handleTranslateSubmit(vocabInputValue);
    };
  });
  document.querySelectorAll('[data-sense-field]').forEach(inp => {
    inp.oninput = e => {
      if (!vocabDraft) return;
      const idx = Number(inp.dataset.senseIdx);
      vocabDraft.senses = Array.isArray(vocabDraft.senses) && vocabDraft.senses.length ? [...vocabDraft.senses] : [{ en: '', zh: '' }];
      while (vocabDraft.senses.length <= idx) vocabDraft.senses.push({ en: '', zh: '' });
      vocabDraft.senses[idx] = { ...vocabDraft.senses[idx], [inp.dataset.senseField]: e.target.value };
    };
  });
  document.querySelectorAll('[data-remove-sense]').forEach(btn => {
    btn.onclick = () => {
      if (!vocabDraft) return;
      const idx = Number(btn.dataset.removeSense);
      vocabDraft.senses = (vocabDraft.senses || []).filter((_, i) => i !== idx);
      if (!vocabDraft.senses.length) vocabDraft.senses = [{ en: '', zh: '' }];
      if ($('#vocabResult')) {
        $('#vocabResult').innerHTML = renderVocabDraftCard();
        bindVocabDraft();
      }
    };
  });
  if ($('#addSenseRowBtn')) {
    $('#addSenseRowBtn').onclick = () => {
      if (!vocabDraft) return;
      vocabDraft.senses = Array.isArray(vocabDraft.senses) && vocabDraft.senses.length ? [...vocabDraft.senses] : [{ en: '', zh: '' }];
      if (vocabDraft.senses.length >= TOP_MEANINGS_LIMIT) return;
      vocabDraft.senses.push({ en: '', zh: '' });
      if ($('#vocabResult')) {
        $('#vocabResult').innerHTML = renderVocabDraftCard();
        bindVocabDraft();
        document.querySelector(`[data-sense-row="${vocabDraft.senses.length - 1}"] [data-sense-field="en"]`)?.focus();
      }
    };
  }
  if ($('#openAiFromDraft')) $('#openAiFromDraft').onclick = openAiSettingsModal;
  if ($('#draftNote')) $('#draftNote').oninput = e => { if (vocabDraft) vocabDraft.note = e.target.value; };
  if ($('#saveVocabGarden')) $('#saveVocabGarden').onclick = () => saveVocabDraft({ joinGarden: true, clearAfter: true });
  if ($('#saveVocabOnly')) $('#saveVocabOnly').onclick = () => saveVocabDraft({ joinGarden: false, clearAfter: true });
  if ($('#reviewDraftNow')) {
    $('#reviewDraftNow').onclick = () => {
      const entry = saveVocabDraft({ joinGarden: true, clearAfter: false });
      if (entry) showVocabReview(entry.id);
    };
  }
  if ($('#retranslateDraft')) {
    $('#retranslateDraft').onclick = () => {
      const word = cleanSpace($('#vocabInput')?.value || vocabDraft?.de || '');
      if (word) handleTranslateSubmit(word, { forceRefresh: true });
    };
  }
  if ($('#clearDraft')) {
    $('#clearDraft').onclick = () => {
      clearTimeout(vocabAutoTimer);
      vocabRequestSeq++;
      vocabLoading = false;
      vocabInputValue = '';
      vocabDraft = null;
      vocabError = '';
      if ($('#vocabInput')) $('#vocabInput').value = '';
      if ($('#vocabResult')) {
        $('#vocabResult').innerHTML = renderVocabDraftCard();
        bindVocabDraft();
      }
      $('#vocabInput')?.focus();
    };
  }
}

function bindVocabHome() {
  bindAudio();
  bindVocabDraft();
  if ($('#openAiConfigBtn')) $('#openAiConfigBtn').onclick = openAiSettingsModal;
  if ($('#batchCalibrateBtn')) $('#batchCalibrateBtn').onclick = openBatchCalibrationModal;
  if ($('#vocabForm')) {
    $('#vocabForm').onsubmit = e => {
      e.preventDefault();
      const word = cleanSpace($('#vocabInput')?.value || vocabInputValue);
      handleTranslateSubmit(word, { forceRefresh: !vocabByText(word) });
    };
  }
  if ($('#vocabInput')) {
    $('#vocabInput').oninput = e => {
      handleVocabInputChange(e.target.value, !!e.isComposing);
    };
    $('#vocabInput').onkeydown = e => {
      if (e.key === 'Escape' && $('#vocabSuggestBox')) {
        $('#vocabSuggestBox').hidden = true;
      }
    };
    $('#vocabInput').onblur = () => {
      setTimeout(() => {
        if ($('#vocabSuggestBox')) $('#vocabSuggestBox').hidden = true;
      }, 150);
    };
  }
  document.querySelectorAll('[data-insert-char]').forEach(b => {
    b.onclick = () => {
      const input = $('#vocabInput');
      if (!input) return;
      const start = input.selectionStart ?? input.value.length;
      const end = input.selectionEnd ?? input.value.length;
      const ch = b.dataset.insertChar;
      input.value = input.value.slice(0, start) + ch + input.value.slice(end);
      input.focus();
      input.setSelectionRange(start + ch.length, start + ch.length);
      handleVocabInputChange(input.value, false);
    };
  });
  if ($('#goGardenChip')) $('#goGardenChip').onclick = () => navigate('review');
  if ($('#goReview')) $('#goReview').onclick = () => navigate('review');
  if ($('#goPodcastQuick')) $('#goPodcastQuick').onclick = () => navigate('gallery');
  if ($('#editGoal')) $('#editGoal').onclick = settings;
  if ($('#startVocabReview')) $('#startVocabReview').onclick = startVocabReviewSession;
  if ($('#vocabSearch')) {
    $('#vocabSearch').oninput = e => {
      vocabQuery = e.target.value;
      const pos = e.target.selectionStart;
      render();
      const el = $('#vocabSearch');
      if (el) {
        el.focus();
        if (pos !== null) el.setSelectionRange(pos, pos);
      }
    };
  }
  document.querySelectorAll('[data-vocab-filter]').forEach(b => {
    b.onclick = () => {
      vocabFilter = b.dataset.vocabFilter;
      render();
    };
  });
  document.querySelectorAll('[data-vocab-review]').forEach(b => {
    b.onclick = () => showVocabReview(b.dataset.vocabReview);
  });
  document.querySelectorAll('[data-vocab-garden]').forEach(b => {
    b.onclick = () => toggleVocabGarden(b.dataset.vocabGarden);
  });
  document.querySelectorAll('[data-vocab-calibrate]').forEach(b => {
    b.onclick = () => calibrateSingleWord(b.dataset.vocabCalibrate);
  });
  document.querySelectorAll('[data-vocab-edit]').forEach(b => {
    b.onclick = () => loadVocabIntoEditor(b.dataset.vocabEdit);
  });
  document.querySelectorAll('[data-vocab-trash]').forEach(b => {
    b.onclick = () => moveVocabToRecycleBin(b.dataset.vocabTrash);
  });
}

// Memory Garden integration & SM-2 Flashcard Modal
function startVocabReviewSession() {
  const first = dueVocab()[0] || gardenVocabValues().sort((a, b) => (a.reps || 0) - (b.reps || 0))[0];
  if (!first) {
    toast('记忆花园里还没有你的德语单词，先添加一个吧。');
    return;
  }
  showVocabReview(first.id);
}

function showVocabReview(id, mode = state.vocabReviewMode || 'de-to-bi') {
  const item = state.vocabWords[id];
  if (!item) return;
  if (item.inGarden === false) {
    item.inGarden = true;
    if (!item.due) item.due = Date.now();
    save();
    syncDueBadge();
  }
  state.vocabReviewMode = mode;
  save();

  const senses = getVocabSenses(item);
  let revealed = false;
  let enShown = false;
  let zhShown = false;
  const isReverse = mode === 'bi-to-de';

  const renderModal = () => {
    modal(`<div class="vocab-practice">
      <div class="vocab-practice-top">
        <div class="eyebrow">MEMORY GARDEN · 单词记忆</div>
        <div class="mode-switch" role="group" aria-label="记忆方向">
          <button type="button" class="${!isReverse ? 'selected' : ''}" data-vocab-mode="de-to-bi">德 → 英/中</button>
          <button type="button" class="${isReverse ? 'selected' : ''}" data-vocab-mode="bi-to-de">英/中 → 德</button>
        </div>
      </div>
      ${!isReverse ? `
        <div class="vocab-flash-word" lang="de">${esc(item.de)}</div>
        ${item.pos || item.meta ? `<div class="vocab-flash-pos">${esc([posLabel(item.pos), item.meta].filter(Boolean).join(' · '))}</div>` : ''}
        ${favoriteAudioControls(item.de, '')}
        <div class="vocab-flash-aligned-card">
          <div class="vocab-flash-aligned-head">
            <b>英中对照释义（${senses.length} 条）</b>
            <div>
              <button type="button" class="secondary translation-toggle" id="toggleFlashEn">${revealed || enShown ? '隐藏英文' : '显示英文'}</button>
              <button type="button" class="secondary translation-toggle" id="toggleFlashZh">${revealed || zhShown ? '隐藏中文' : '显示中文'}</button>
            </div>
          </div>
          ${revealed || enShown || zhShown
            ? renderAlignedSensesTable(senses, { showEn: revealed || enShown, showZh: revealed || zhShown })
            : '<p class="translation-hidden flash-hidden-copy">翻译已隐藏 · 先回忆，再翻面或单独显示英文/中文</p>'}
        </div>
        ${revealed && item.note ? `<div class="vocab-flash-note">例句 / 笔记：${esc(item.note)}</div>` : ''}
      ` : `
        <div class="vocab-reverse-prompt">
          ${renderAlignedSensesTable(senses)}
          ${item.note ? `<small class="vocab-reverse-note">提示：${esc(item.note)}</small>` : ''}
        </div>
        ${!revealed ? `
          <div class="vocab-recall-box">
            <input id="vocabRecallInput" type="text" lang="de" autocomplete="off" autocapitalize="off" placeholder="选填：试着默写这个德语单词…">
            <div id="vocabRecallHint" class="vocab-recall-hint"></div>
          </div>
        ` : `
          <div class="vocab-flash-word revealed" lang="de">${esc(item.de)}</div>
          ${item.pos || item.meta ? `<div class="vocab-flash-pos">${esc([posLabel(item.pos), item.meta].filter(Boolean).join(' · '))}</div>` : ''}
          ${favoriteAudioControls(item.de, '')}
        `}
      `}
      ${!revealed ? `
        <p class="dialog-note">${isReverse ? '先在心里回忆或拼出德语原词，再点击核对答案。' : '先凭声音和德语原词回忆意思，再翻面核对英中对应释义。'}</p>
        <button type="button" class="primary wide" id="revealVocabCard"><span>${isReverse ? '核对德语原词与发音' : '翻面查看英语与中文翻译'}</span><span>→</span></button>
      ` : `
        <p class="dialog-note">刚才回忆起来有多轻松？如实选择，记忆花园会自动安排下一次相遇。</p>
        <div class="vocab-grade-actions">
          <button type="button" class="secondary" data-vocab-grade="0">忘记了 · 10 分钟</button>
          <button type="button" class="secondary" data-vocab-grade="3">有点难</button>
          <button type="button" class="primary" data-vocab-grade="4">记住了</button>
          <button type="button" class="secondary" data-vocab-grade="5">很轻松</button>
        </div>
      `}
      <div id="vocabGradeResult" aria-live="polite"></div>
    </div>`);

    bindAudio();
    document.querySelectorAll('[data-vocab-mode]').forEach(b => {
      b.onclick = () => showVocabReview(id, b.dataset.vocabMode);
    });
    if ($('#toggleFlashEn')) {
      $('#toggleFlashEn').onclick = () => {
        enShown = !enShown;
        if (enShown && zhShown) revealed = true;
        renderModal();
      };
    }
    if ($('#toggleFlashZh')) {
      $('#toggleFlashZh').onclick = () => {
        zhShown = !zhShown;
        if (enShown && zhShown) revealed = true;
        renderModal();
      };
    }
    if ($('#vocabRecallInput')) {
      $('#vocabRecallInput').onkeydown = e => {
        if (e.key === 'Enter') {
          e.preventDefault();
          $('#revealVocabCard')?.click();
        }
      };
    }
    if ($('#revealVocabCard')) {
      $('#revealVocabCard').onclick = () => {
        const typed = cleanSpace($('#vocabRecallInput')?.value || '');
        revealed = true;
        enShown = true;
        zhShown = true;
        renderModal();
        if (isReverse && typed) {
          const exact = vocabKey(typed) === vocabKey(item.de);
          const strippedMatch = vocabKey(typed) === vocabKey(stripArticle(item.de));
          const banner = exact
            ? `<div class="feedback"><strong>✓ 拼写完全正确！</strong><p>你的输入：${esc(typed)}</p></div>`
            : strippedMatch
              ? `<div class="feedback"><strong>✓ 词干拼对了，记得留意冠词</strong><p>你的输入：${esc(typed)} · 完整词条：${esc(item.de)}</p></div>`
              : `<div class="feedback warn"><strong>再核对一下拼写</strong><p>你的输入：${esc(typed)} · 正确写法：${esc(item.de)}</p></div>`;
          $('#vocabGradeResult').innerHTML = banner;
        }
      };
    }
    document.querySelectorAll('[data-vocab-grade]').forEach(b => {
      b.onclick = () => gradeVocabWord(id, +b.dataset.vocabGrade);
    });
  };

  renderModal();
}

function gradeVocabWord(id, q) {
  const item = state.vocabWords[id];
  if (!item) return;
  const scheduled = schedule(item, q);
  state.vocabWords[id] = {
    ...item,
    ...scheduled,
    reviews: (item.reviews || 0) + 1,
    updatedAt: Date.now()
  };
  save();
  syncDueBadge();
  render();

  const updated = state.vocabWords[id];
  const remainingDue = dueVocab().filter(x => x.id !== id);
  const nextDue = remainingDue[0];
  const nextAny = gardenVocabValues().filter(x => x.id !== id).sort((a, b) => (a.due || 0) - (b.due || 0))[0];
  const next = nextDue || nextAny;

  document.querySelectorAll('[data-vocab-grade]').forEach(b => (b.disabled = true));
  $('#vocabGradeResult').innerHTML = `<div class="feedback">
    <strong>✓ 已更新记忆曲线</strong>
    <p>下次复习：${esc(vocabDueLabel(updated))} · 连续记住 ${updated.reps} 次${remainingDue.length ? ` · 还有 ${remainingDue.length} 个到期单词` : ' · 到期单词已全部照顾好'}</p>
  </div>
  <div class="quest-result-actions">
    <button type="button" class="secondary" id="closeVocabPractice">完成返回</button>
    ${next ? `<button type="button" class="primary" id="nextVocabPractice">${nextDue ? '下一个到期单词' : '继续巩固下一个'} →</button>` : `<button type="button" class="primary" id="addMoreVocab">去添加新单词 →</button>`}
  </div>`;

  $('#closeVocabPractice').onclick = () => {
    $('#lesson').close();
    render();
  };
  if ($('#nextVocabPractice')) $('#nextVocabPractice').onclick = () => showVocabReview(next.id, state.vocabReviewMode);
  if ($('#addMoreVocab')) {
    $('#addMoreVocab').onclick = () => {
      $('#lesson').close();
      navigate('home');
      setTimeout(() => $('#vocabInput')?.focus(), 60);
    };
  }
}

function renderVocabGarden() {
  const items = gardenVocabValues().sort((a, b) => {
    const aDue = (a.due || 0) <= Date.now() ? 0 : 1;
    const bDue = (b.due || 0) <= Date.now() ? 0 : 1;
    if (aDue !== bDue) return aDue - bDue;
    return (a.due || 0) - (b.due || 0);
  });
  const dueCount = dueVocab().length;
  const steady = items.filter(x => (x.reps || 0) >= 2).length;
  const binCount = recycleValues().length + vocabRecycleValues().length;

  return `<section class="vocab-garden">
    <div class="favorite-garden-head">
      <div>
        <div class="eyebrow">WORD STUDIO · 词本联动</div>
        <h2>我的德语单词</h2>
        <p>在「我的词本」查过的德语单词会自动同步到这里，按间隔重复帮助你长久记住。</p>
      </div>
      <div class="favorite-garden-head-actions">
        <button type="button" class="secondary" id="addVocabFromGarden">+ 添加新单词</button>
        <button type="button" class="secondary" id="openVocabRecycleBin">回收站 ${binCount}</button>
        <button type="button" class="primary" id="startGardenVocabReview" ${items.length ? '' : 'disabled'}>${dueCount ? `复习到期单词 · ${dueCount}` : '开始单词记忆'} →</button>
      </div>
    </div>
    <div class="favorite-stats">
      <span><strong>${items.length}</strong> 花园词条</span>
      <span><strong>${dueCount}</strong> 今日待复习</span>
      <span><strong>${steady}</strong> 已稳定两轮</span>
    </div>
    <div class="favorite-list">
      ${items.length ? items.map(item => {
        const isDue = (item.due || 0) <= Date.now();
        const senses = getVocabSenses(item);
        return `<article class="favorite-item vocab-garden-item ${isDue ? 'due' : ''}">
          <span class="favorite-star saved" aria-hidden="true">✦</span>
          <div class="favorite-item-copy">
            <strong lang="de">${esc(item.de)} ${item.meta ? `<em class="garden-meta-inline">${esc(item.meta)}</em>` : ''}</strong>
            <div class="vocab-garden-aligned">${renderAlignedSensesTable(senses)}</div>
            <small>${esc(vocabDueLabel(item))} · ${esc(vocabMasteryLabel(item))}${item.note ? ` · ${esc(item.note)}` : ''}</small>
          </div>
          <div class="favorite-item-actions">
            <button type="button" class="secondary" data-say="${esc(item.de)}" aria-label="朗读 ${esc(item.de)}">🔊</button>
            <button type="button" class="primary" data-garden-vocab-review="${esc(item.id)}">记忆</button>
            <button type="button" class="secondary favorite-trash" data-garden-vocab-trash="${esc(item.id)}">移到回收站</button>
          </div>
        </article>`;
      }).join('') : `<div class="favorite-empty">
        <span>✦</span>
        <strong>还没有加入记忆花园的德语单词</strong>
        <p>去「我的词本」输入德语单词，自动生成英中严格对齐的释义后即可一键加入这里。</p>
        <button type="button" class="secondary" id="emptyGoVocab">去添加第一个单词 →</button>
      </div>`}
    </div>
  </section>`;
}

function bindVocabGarden() {
  bindAudio();
  if ($('#addVocabFromGarden')) {
    $('#addVocabFromGarden').onclick = () => {
      navigate('home');
      setTimeout(() => $('#vocabInput')?.focus(), 60);
    };
  }
  if ($('#emptyGoVocab')) {
    $('#emptyGoVocab').onclick = () => {
      navigate('home');
      setTimeout(() => $('#vocabInput')?.focus(), 60);
    };
  }
  if ($('#openVocabRecycleBin')) $('#openVocabRecycleBin').onclick = renderRecycleBin;
  if ($('#startGardenVocabReview')) $('#startGardenVocabReview').onclick = startVocabReviewSession;
  document.querySelectorAll('[data-garden-vocab-review]').forEach(b => {
    b.onclick = () => showVocabReview(b.dataset.gardenVocabReview);
  });
  document.querySelectorAll('[data-garden-vocab-trash]').forEach(b => {
    b.onclick = () => moveVocabToRecycleBin(b.dataset.gardenVocabTrash);
  });
}

// Enhance Recycle Bin to show both deleted vocab words and deleted textbook favorites.
const booksRenderRecycleBin = renderRecycleBin;
renderRecycleBin = function () {
  const favItems = recycleValues();
  const vocItems = vocabRecycleValues();
  modal(`<div class="recycle-bin">
    <button class="back-transcript" id="closeRecycleBin">← 返回记忆花园</button>
    <div class="eyebrow">RECYCLE BIN</div>
    <h2>记忆回收站</h2>
    <p class="dialog-note">移入回收站的德语单词与教材收藏都可以恢复。彻底删除前会进行两次确认，删除后无法恢复。</p>
    ${vocItems.length ? `<div class="recycle-group-title">德语词本（${vocItems.length}）</div><div class="recycle-list">${vocItems.map(item => `<article class="favorite-item">
      <div class="favorite-item-copy"><strong lang="de">${esc(item.de)}</strong><small>${esc(formatInlineSenses(getVocabSenses(item)))}</small></div>
      <div class="favorite-item-actions"><button class="secondary" data-vbin-restore="${esc(item.id)}">恢复</button><button class="secondary danger-action" data-vbin-delete="${esc(item.id)}">彻底删除</button></div>
    </article>`).join('')}</div>` : ''}
    ${favItems.length ? `<div class="recycle-group-title">教材收藏（${favItems.length}）</div><div class="recycle-list">${favItems.map(item => `<article class="favorite-item">
      <div class="favorite-item-copy"><strong lang="de">${esc(item.text)}</strong><small>${esc(item.section)} · Kapitel ${esc(item.chapter)} · ${favoriteDueLabel(item)}</small></div>
      <div class="favorite-item-actions"><button class="secondary" data-bin-restore="${esc(item.id)}">恢复</button><button class="secondary danger-action" data-bin-delete="${esc(item.id)}">彻底删除</button></div>
    </article>`).join('')}</div>` : ''}
    ${!vocItems.length && !favItems.length ? '<div class="recycle-list"><div class="favorite-empty"><span>✓</span><strong>回收站是空的</strong><p>暂时没有待处理的词条。</p></div></div>' : ''}
  </div>`);
  bindRecycleBin();
  document.querySelectorAll('[data-vbin-restore]').forEach(b => (b.onclick = () => restoreVocabFromRecycleBin(b.dataset.vbinRestore)));
  document.querySelectorAll('[data-vbin-delete]').forEach(b => (b.onclick = () => confirmPermanentDeleteVocab(b.dataset.vbinDelete)));
};

// Keep due badge unified across starter cards, textbook favorites, and custom German words.
syncDueBadge = function () {
  if ($('#dueBadge')) {
    $('#dueBadge').textContent = due().length + dueFavorites().length + dueVocab().length;
  }
};

// Chain render cleanly after books.js
const booksRender = render;
render = function () {
  if (page === 'home') {
    document.querySelectorAll('nav button').forEach(b => b.classList.toggle('active', b.dataset.page === 'home'));
    if ($('#pageLabel')) $('#pageLabel').textContent = '我的词本';
    if ($('#app')) $('#app').innerHTML = renderVocabHome();
    syncDueBadge();
    bindVocabHome();
    return;
  }
  booksRender();
  syncDueBadge();
  if (page === 'review') {
    const starterMemory = Object.values(state.memory || {});
    const favList = favoriteValues();
    const vocList = gardenVocabValues();
    const totalSown = starterMemory.length + favList.length + vocList.length;
    const totalDue = due().length + dueFavorites().length + dueVocab().length;
    const totalSteady =
      starterMemory.filter(m => (m.reps || 0) >= 2).length +
      favList.filter(m => (m.reps || 0) >= 2).length +
      vocList.filter(m => (m.reps || 0) >= 2).length;

    const statNodes = document.querySelectorAll('#app > .stats .stat strong');
    if (statNodes.length >= 3) {
      statNodes[0].textContent = totalSown;
      statNodes[1].textContent = totalDue;
      statNodes[2].textContent = totalSteady;
    }
    const reviewBtn = $('#reviewNow');
    if (reviewBtn) {
      reviewBtn.textContent = `复习到期内容 · ${totalDue}`;
      reviewBtn.disabled = totalDue === 0;
      reviewBtn.onclick = () => {
        if (dueVocab().length) {
          showVocabReview(dueVocab()[0].id);
        } else if (dueFavorites().length) {
          showFavoritePractice(dueFavorites()[0].id);
        } else if (due().length) {
          startReview();
        } else {
          toast('暂时没有到期的内容。');
        }
      };
    }
    const statsEl = $('#app > .stats');
    if (statsEl) {
      statsEl.insertAdjacentHTML('afterend', renderVocabGarden());
      bindVocabGarden();
    }
    const starterList = $('#app > .memory-list');
    if (starterList && !Object.keys(state.memory || {}).length && (vocList.length || favList.length)) {
      starterList.classList.add('memory-list-compact');
    }
    const binBtn = $('#openRecycleBin');
    if (binBtn) {
      binBtn.textContent = `回收站 ${recycleValues().length + vocabRecycleValues().length}`;
    }
  }
};

// Update nav label & run initial render
const homeNavSpan = document.querySelector('[data-page="home"] span');
if (homeNavSpan) homeNavSpan.textContent = '我的词本';
render();
