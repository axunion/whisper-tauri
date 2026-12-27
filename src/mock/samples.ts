import type { StructuredSummary, TranscriptionSegment } from "~/types";

const LINES = [
  "それでは定刻になりましたので、企画会議を始めます。",
  "本日の議題は、新しい文字起こしアプリの公開時期と、広報の進め方の二点です。",
  "まず開発の進み具合ですが、録音と文字起こしの機能は一通り完成しています。",
  "残っているのは、設定画面の見直しと、説明文の確認です。",
  "説明文については、専門用語を減らして、初めての人にも伝わる表現にしたいと思います。",
  "公開時期は来月の中旬を目標にして、来週までに試用版を配ります。",
  "試用版の感想は、佐藤さんに取りまとめをお願いします。",
  "広報については、紹介ページを先に作り、公開の一週間前に案内を出しましょう。",
  "予算は前回の会議で決めた範囲に収まる見込みです。",
  "ほかに確認しておきたいことはありますか。",
  "音声が外部に送られない点は、紹介ページの一番目立つところに書きたいです。",
  "いいですね。では、その方向で進めましょう。本日はありがとうございました。",
];

const SEGMENT_MS = 9000;

function toSegments(lines: string[]): TranscriptionSegment[] {
  return lines.map((text, i) => ({
    start: i * SEGMENT_MS,
    end: (i + 1) * SEGMENT_MS,
    text,
  }));
}

/** Long enough to scroll on every tab of the result. */
export const SAMPLE_SEGMENTS = toSegments([...LINES, ...LINES, ...LINES]);

export const SHORT_SEGMENTS = toSegments([
  "帰りに牛乳と卵を買うこと。",
  "あと、明日の打ち合わせは十時からに変更。",
]);

export const SAMPLE_SUMMARY: StructuredSummary = {
  headline: "新アプリは来月中旬の公開を目標に進める",
  tldr: "録音と文字起こしの機能は完成しており、残りは設定画面と説明文の見直し。来週までに試用版を配り、来月中旬の公開を目指す。",
  keywords: ["文字起こしアプリ", "試用版", "公開時期", "広報", "予算"],
  actionItems: [
    { what: "試用版を関係者に配る", due: "来週まで" },
    { what: "佐藤さんが試用版の感想を取りまとめる" },
    { what: "紹介ページを作成する", due: "公開の一週間前" },
  ],
  keyPoints: [
    "録音と文字起こしの機能は一通り完成している",
    "説明文は専門用語を減らし、初めての人にも伝わる表現にする",
    "音声が外部に送られない点を紹介ページで目立たせる",
    "予算は前回決めた範囲に収まる見込み",
  ],
};

export const SAMPLE_CLEAN_TEXT = [
  LINES.slice(0, 5).join(""),
  LINES.slice(5, 9).join(""),
  LINES.slice(9).join(""),
].join("\n\n");

export const SAMPLE_TITLE = "新アプリ公開に向けた企画会議";
