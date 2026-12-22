import type { GeneratedEvent } from "./engines/events";
import type { UiLanguage } from "./i18n";

const HEADLINES: Record<string, { headline: string; summary: string }> = {
  "Cloud providers lift AI infrastructure spending plans": {
    headline: "クラウド各社が AI インフラ投資計画を引き上げ",
    summary: "ハイパースケーラーが加速器、ネットワーク、電力への複数年の投資拡大を示しています。",
  },
  "Enterprise buyers accelerate GPU cluster orders": {
    headline: "企業の GPU クラスター発注が加速",
    summary: "調達メモでは、高性能加速器とサーバーの納期が延びているとされています。",
  },
  "Power and cooling suppliers report a fuller order book": {
    headline: "電力・冷却サプライヤーの受注残が増加",
    summary: "データセンター建設が電気機器とサーバー需要を押し上げています。",
  },
  "Export controls tighten on advanced chip equipment": {
    headline: "先端半導体装置への輸出規制が強化",
    summary: "新しい許可ルールが最先端装置と一部加速器の出荷を遅らせています。",
  },
  "A key substrate supplier reports a production halt": {
    headline: "主要基板サプライヤーが生産停止を報告",
    summary: "パッケージ能力が制約され、納入遅延のリスクが高まっています。",
  },
  "Customers delay accelerator orders amid shipment uncertainty": {
    headline: "出荷不安で顧客が加速器の発注を延期",
    summary: "混乱は半導体設計会社と、それを支える装置メーカーの双方に及んでいます。",
  },
  "Growth data comes in ahead of forecasts": {
    headline: "成長データが予想を上回る",
    summary: "活動の強さと底堅い支出が株式市場全体を支えています。",
  },
  "Credit spreads tighten as risk appetite returns": {
    headline: "リスク選好の回復でクレジットスプレッドが縮小",
    summary: "金融環境の緩和が株式の評価倍率を支えています。",
  },
  "Consumer spending holds up better than feared": {
    headline: "個人消費が懸念ほど落ち込まず",
    summary: "家計需要が景気敏感株とプラットフォームに支えを与えています。",
  },
  "Guidance cuts spread across cyclical industries": {
    headline: "景気敏感業種でガイダンス下方修正が広がる",
    summary: "需要の弱さがバリュエーションとリスク選好を圧迫しています。",
  },
  "Hiring plans cool and inventories rise": {
    headline: "採用計画が冷え込み在庫が増加",
    summary: "成長不安は営業レバレッジの高い企業から先に影響します。",
  },
  "Investors rotate toward cash and defensive assets": {
    headline: "投資家が現金とディフェンシブ資産へシフト",
    summary: "市場は拡大路線よりバランスシートの強さを評価しています。",
  },
  "Central bank delivers a surprise policy move": {
    headline: "中央銀行が予想外の政策変更",
    summary: "金利見通しが急速に変わり、長期資産を圧迫し現金利回りを押し上げています。",
  },
  "Long-end yields jump after the policy surprise": {
    headline: "政策サプライズ後に長期金利が急上昇",
    summary: "割引率がリセットされ、割高な成長株が圧力を受けています。",
  },
  "Funding markets reprice the path of policy": {
    headline: "資金市場が政策経路を再評価",
    summary: "ショックが現金、債券、株式の相対的な魅力を変えています。",
  },
  "A large technology company posts an earnings surprise": {
    headline: "大手テクノロジー企業が業績サプライズ",
    summary: "この結果が、同様の需要を持つ同業の短期見通しを塗り替えています。",
  },
  "Cloud backlog commentary splits the software group": {
    headline: "クラウド受注残のコメントでソフトウェア株が分かれる",
    summary: "一部のプラットフォームは見通しを引き上げ、他方は商談の遅れを指摘しています。",
  },
  "Margin guidance becomes the market's main debate": {
    headline: "利益率ガイダンスが市場の主論点に",
    summary: "投資家は営業レバレッジを評価し、回収の見えない支出を嫌っています。",
  },
  "Policy note shifts sector leadership": {
    headline: "政策メモがセクターの主導権を変える",
    summary: "政策の動きが、このセッションで主導するセクターを変えています。",
  },
  "A supply agreement reshuffles competitive positions": {
    headline: "供給契約が競争ポジションを組み替える",
    summary: "新しい供給契約がグループ内の競争関係を変えています。",
  },
  "Demand data surprises the consensus path": {
    headline: "需要データがコンセンサスを外れる",
    summary: "新しい需要指標が、投資家の想定していた経路から外れています。",
  },
};

const SCENARIO_JA: Record<string, string> = {
  "ai-boom": "AI インフラと半導体需要が急拡大しています。",
  "semiconductor-crisis": "供給網の混乱と輸出規制が続いています。",
  "bull-market": "力強い経済成長と前向きなセンチメントです。",
  "bear-market": "バリュエーション低下と景気の弱さが見られます。",
  "rate-shock": "予想外の中央銀行の政策変更です。",
  "earnings-season": "企業ごとの業績サプライズが焦点です。",
  "custom-hybrid": "開始時の市場に、その後の展開が加わります。",
};

export function localizeEvents(events: GeneratedEvent[], language: UiLanguage): GeneratedEvent[] {
  if (language !== "ja") return events;
  return events.map((event) => {
    const known = HEADLINES[event.headline];
    if (known) return { ...event, headline: known.headline, summary: known.summary, category: localizeCategory(event.category) };
    const story = translateCompanyStory(event);
    if (story) return story;
    const company = event.headline.match(/^(.*) (raises|cuts) its operating outlook$/);
    if (company) {
      const raises = company[2] === "raises";
      return {
        ...event,
        headline: `${company[1]} が業績見通しを${raises ? "引き上げ" : "引き下げ"}`,
        summary: `${event.summary.match(/for ([A-Z0-9.-]+)/)?.[1] ?? ""} の利益見通しが会社コメントで変わりました。`.trim(),
        category: raises ? "売上ガイダンス上方修正" : "売上ガイダンス下方修正",
      };
    }
    return event;
  });
}

function translateCompanyStory(event: GeneratedEvent): GeneratedEvent | null {
  const patterns: { match: RegExp; headline: (name: string) => string; category: string; summary: (name: string, ticker: string) => string }[] = [
    { match: /^(.*) says customers are pulling orders forward$/, headline: (name) => `${name}、顧客が注文を前倒ししていると説明`, category: "受注", summary: (name, ticker) => `${name}（${ticker}）は、複数の顧客が購入を今期に前倒ししたと説明しました。新しい需要なのか、時期が早まっただけなのかを見る必要があります。` },
    { match: /^(.*) says customers are waiting before they commit$/, headline: (name) => `${name}、顧客が発注を待っていると説明`, category: "受注減速", summary: (name, ticker) => `${name}（${ticker}）は、買い手が解約ではなく判断を遅らせていると述べました。セクター全体が落ち着いていても、先行きの売上は細ることがあります。` },
    { match: /^(.*) raises its margin outlook after better pricing$/, headline: (name) => `${name}、価格改善を受けて利益率見通しを引き上げ`, category: "利益率上方修正", summary: (name, ticker) => `${name}（${ticker}）は、価格の改善と費用の安定を理由に営業利益率の上昇を見込みました。売上が前倒しでなければ、この上方修正はより確かです。` },
    { match: /^(.*) says costs are rising faster than it can reprice$/, headline: (name) => `${name}、価格転嫁より速くコストが上昇と説明`, category: "利益率圧力", summary: (name, ticker) => `${name}（${ticker}）は、投入コストが契約価格より速く動いていると警告しました。売上が横ばいでも、利益率の圧力の方が重要になり得ます。` },
    { match: /^(.*) signs a multi-year supply deal with a large customer$/, headline: (name) => `${name}、大口顧客と複数年の供給契約`, category: "顧客獲得", summary: (name, ticker) => `${name}（${ticker}）は複数年の供給契約を確認しました。価値は数量次第で、顧客は出荷を後ろの四半期へずらすこともできます。` },
    { match: /^(.*) loses a slot in a major customer program$/, headline: (name) => `${name}、主要顧客プログラムの枠を失う`, category: "シェア喪失", summary: (name, ticker) => `${name}（${ticker}）は主要プログラムの主供給者ではなくなりました。同業が変わらなくても、これはその会社固有の問題です。` },
    { match: /^(.*) sees stronger demand for its newest products$/, headline: (name) => `${name}、新製品への需要が強まると説明`, category: "製品構成", summary: (name, ticker) => `${name}（${ticker}）は、新製品が受注に占める割合が上がったと述べました。旧製品の落ち込みが新製品の伸びより速ければ、構成の改善は限定的です。` },
    { match: /^(.*) flags a yield problem on a key production line$/, headline: (name) => `${name}、主要生産ラインの歩留まり問題を指摘`, category: "生産", summary: (name, ticker) => `${name}（${ticker}）は、一つのラインの生産が計画を下回ったと述べました。顧客需要が残っていても、歩留まりの悪化は出荷を遅らせます。` },
    { match: /^(.*) reports a larger cloud and software backlog$/, headline: (name) => `${name}、クラウドとソフトウェアの受注残が増加`, category: "受注残", summary: (name, ticker) => `${name}（${ticker}）は、まだ売上に計上していない契約済みの仕事が増えたと述べました。顧客が開始日を遅らせなければ、後のセッションの支えになります。` },
    { match: /^(.*) says a large renewal is taking longer to close$/, headline: (name) => `${name}、大口更新の締結が遅れていると説明`, category: "更新遅延", summary: (name, ticker) => `${name}（${ticker}）は、大口の更新が通常より遅れていると述べました。まだ失注ではありませんが、次のセッションは振れやすくなります。` },
  ];
  for (const pattern of patterns) {
    const found = event.headline.match(pattern.match);
    if (!found) continue;
    const ticker = event.exposures.find((row) => row.exposure >= 0.8)?.ticker ?? "";
    return {
      ...event,
      headline: pattern.headline(found[1]),
      summary: pattern.summary(found[1], ticker),
      category: pattern.category,
    };
  }
  return null;
}

export function localizeMacro(scenarioId: string, sessionNumber: number, language: UiLanguage, fallback: string): string {
  if (language !== "ja") return fallback;
  const description = SCENARIO_JA[scenarioId] ?? fallback;
  return `${description} セッション ${sessionNumber} は開始時の市場から続いています。`;
}

export function localizeOpeningMacro(scenarioId: string, language: UiLanguage, fallback: string, liveQuotes: boolean): string {
  if (language !== "ja") return fallback;
  const description = SCENARIO_JA[scenarioId] ?? "";
  return `${description} 開始条件は${liveQuotes ? "実際の参照気配" : "記録された参照スナップショット"}に基づきます。`;
}

const DESK_JA: Record<string, string> = {
  "Public session news and company developments only": "公開されているセッションニュースと企業動向のみ",
  "Current portfolio weights and cash": "現在のポートフォリオ比率と現金",
  "Simulated fundamentals and valuation multiples": "企業ファンダメンタルズとバリュエーション",
  "The next few sessions should confirm whether the event impulse persists in fundamentals.": "今後数セッションで、イベントの勢いがファンダメンタルズに残るか確認します。",
  "Event reversal": "イベントの反転",
  "Concentration in one sector": "一つのセクターへの集中",
  "Valuation compression": "バリュエーションの縮小",
  "A sharp deterioration in margins or a reversal of the cited catalyst.": "利益率の急な悪化、または挙げたカタリストの反転。",
  "SAM used only the current session prices, news, and company fundamentals.": "SAM は現在のセッション価格、ニュース、企業ファンダメンタルズだけを使いました。",
  "A negative event or valuation compression can reverse the current ranking.": "悪材料やバリュエーション縮小で現在の順位が逆転し得ます。",
  "Signed event impact, not headline count alone": "見出しの数ではなく、符号付きのイベント影響",
  "Sector-relative valuation and balance-sheet quality": "セクター相対のバリュエーションとバランスシートの質",
  "Position, sector, and cash limits before any order": "注文前のポジション、セクター、現金の上限",
  "The next sessions should confirm whether the event changed earnings power rather than only the tape.": "次のセッションで、イベントが相場だけでなく収益力を変えたか確認します。",
  "A false event signal": "誤ったイベント信号",
  "Sector crowding": "セクターの混雑",
  "Paying up after a one-day spike": "一日の急騰後に高く買うこと",
  "Margins, revisions, or the cited catalyst reverse while the position is still open.": "ポジション保有中に利益率、修正、カタリストが反転すること。",
  "JAS CORP used only the current session prices, news, and company fundamentals.": "JAS CORP は現在のセッション価格、ニュース、企業ファンダメンタルズだけを使いました。",
  "Sector crowding or a false event signal can invalidate a new semiconductor add.": "セクター混雑や誤ったイベント信号は、半導体の新規追加を無効にし得ます。",
  "No name currently clears the buy screen.": "現時点で買い基準を満たす銘柄はありません。",
};

export function localizeDeskText(text: string, language: UiLanguage): string {
  if (language !== "ja") return text;
  if (DESK_JA[text]) return DESK_JA[text];
  return text
    .replace(/^SAM is acting on (.+) as a momentum and revision desk\. Current holdings: (.+)\.$/, "SAM はモメンタムと修正のデスクとして $1 に動いています。現在の保有: $2。")
    .replace(/^SAM is holding (.+) because momentum, revisions, or the current tape do not justify a new order\./, "SAM はモメンタム、修正、相場が新しい注文を正当化しないため $1 を維持しています。")
    .replace(/^JAS CORP is acting on (.+) as a quality and valuation desk, not a momentum desk\. Current holdings: (.+)\.$/, "JAS CORP はモメンタムではなく、質とバリュエーションのデスクとして $1 に動いています。現在の保有: $2。")
    .replace(/^JAS CORP is holding (.+) because no name clears its valuation, quality, event, and concentration screen\.$/, "JAS CORP はバリュエーション、質、イベント、集中の基準を満たす銘柄がないため $1 を維持しています。")
    .replace(/^(.+) currently ranks highest on the public research screen\.$/, "$1 が公開リサーチ画面で現在最も上位です。")
    .replace(/^(.+) currently ranks highest on the stricter JAS screen\.$/, "$1 がより厳しい JAS の基準で現在最も上位です。")
    .replace(/^Cash is ([0-9.]+)% of equity before these orders\.$/, "これらの注文前の現金は資産の $1% です。")
    .replace(/^Cash floor is ([0-9.]+)% and no name may exceed ([0-9.]+)%\.$/, "現金の下限は $1% で、どの銘柄も $2% を超えられません。");
}

export function localizeAnalysis(
  analysis: {
    bestTrade: string;
    worstTrade: string;
    biggestContributor: string;
    largestLoss: string;
    missedOpportunity: string;
    concentration: string;
    cashManagement: string;
  },
  language: UiLanguage,
) {
  if (language !== "ja") return analysis;
  const line = (text: string) =>
    text
      .replace(/^Selling (.+) (.+) realized (.+)\.$/, "$2 を $1 株売却し、$3 を実現しました。")
      .replace(/^No profitable completed sale is recorded\.$/, "利益の出た売却は記録されていません。")
      .replace(/^No loss-making completed sale is recorded\.$/, "損失の出た売却は記録されていません。")
      .replace(/^(.+) contributed the most recorded profit\.$/, "$1 が記録上もっとも利益に貢献しました。")
      .replace(/^No holding or completed sale is currently a profit contributor\.$/, "現在、利益に貢献している保有や売却はありません。")
      .replace(/^(.+) is the largest recorded source of loss\.$/, "$1 が記録上もっとも大きな損失源です。")
      .replace(/^No recorded holding or sale is currently a loss source\.$/, "現在、損失源となっている保有や売却はありません。")
      .replace(/^(.+) rose ([0-9.]+)% in the latest session while it was not held\.$/, "$1 は保有していない最新セッションで $2% 上昇しました。")
      .replace(/^The latest session does not show a clearly stronger name that was left unheld\.$/, "最新セッションで、持たずに大きく上がった銘柄は見当たりません。")
      .replace(/^(.+) is ([0-9.]+)% of the book\.$/, "$1 は帳簿の $2% です。")
      .replace(/^The book is in cash, so concentration is not an issue\.$/, "帳簿は現金なので、集中の問題はありません。")
      .replace(/^Most of the book stayed in cash, which limited both losses and participation\.$/, "帳簿の大半が現金のままで、損失も参加も抑えられました。")
      .replace(/^Cash was almost fully invested, leaving little room for a new idea\.$/, "現金はほぼすべて投資され、新しいアイデアの余地はほとんどありません。")
      .replace(/^Cash was used as a reserve while part of the book stayed invested\.$/, "現金は備えとして残し、帳簿の一部は投資したままです。");
  return {
    bestTrade: line(analysis.bestTrade),
    worstTrade: line(analysis.worstTrade),
    biggestContributor: line(analysis.biggestContributor),
    largestLoss: line(analysis.largestLoss),
    missedOpportunity: line(analysis.missedOpportunity),
    concentration: line(analysis.concentration),
    cashManagement: line(analysis.cashManagement),
  };
}

function localizeCategory(category: string): string {
  const map: Record<string, string> = {
    "data-center investment expansion": "データセンター投資の拡大",
    "sector development": "セクター動向",
    "market development": "市場動向",
    market: "市場",
  };
  return map[category] ?? category;
}
