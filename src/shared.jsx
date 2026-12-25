import React from "react";
export const names = [
  "General Intelligence & Reasoning",
  "General Awareness",
  "Quantitative Aptitude",
  "English Comprehension",
];
export const short = ["Reasoning", "GA", "Quant", "English"];
export const fmt = (n) => new Date(n).toLocaleString("en-IN");
export async function api(path, body, keepalive = false) {
  const res = await fetch("/api/" + path, {
    method: body ? "POST" : "GET",
    headers: {
      "Content-Type": "application/json",
      "X-Exam": "1",
      "X-Demo": sessionStorage.role || "student",
    },
    body: JSON.stringify(body),
    keepalive,
  });
  const data = await res.json();
  if (!res.ok) throw Object.assign(Error(data.error), { status: res.status });
  return data;
}
export function Language({ hi, set }) {
  return (
    <select
      aria-label="Language"
      value={+hi}
      onChange={(e) => set(!!+e.target.value)}
    >
      <option value="0">English</option>
      <option value="1">हिन्दी</option>
    </select>
  );
}
export function Solution({ q, hi, choice }) {
  return (
    <>
      <h3>{hi ? q.hi : q.en}</h3>
      {(hi ? q.hindi : q.options).map((o, i) => (
        <div
          key={i}
          className={
            "p-2 rounded my-1 " +
            (i === q.answer
              ? "bg-emerald-100 text-emerald-900"
              : i === choice
                ? "bg-red-100"
                : "")
          }
        >
          {"ABCD"[i]}. {o} {i === choice ? " • Your choice" : ""}{" "}
          {i === q.answer ? " ✓" : ""}
        </div>
      ))}
      <p className="whitespace-pre-line">{hi ? q.reason : q.why}</p>
    </>
  );
}
export const empty = {
  title: "",
  duration: 60,
  timers: null,
  positive: 2,
  negative: 0.5,
  start: 0,
  end: 0,
  questions: [],
};
export const sample = {
  ...empty,
  title: "SSC CGL • Mini Mock 01",
  duration: 5,
  questions: [
    [
      "Find the next number: 3, 7, 15, 31, ?",
      "अगली संख्या चुनें: 3, 7, 15, 31, ?",
      "47|61|63|65",
      null,
      2,
      "Double each term and add one. 31 × 2 + 1 = 63.",
      "हर संख्या को दोगुना करके 1 जोड़ें। 31 × 2 + 1 = 63।",
    ],
    [
      "Which planet is called the Red Planet?",
      "लाल ग्रह किसे कहते हैं?",
      "Venus|Mars|Jupiter|Mercury",
      "शुक्र|मंगल|बृहस्पति|बुध",
      1,
      "Iron oxide gives Mars its reddish surface.",
      "आयरन ऑक्साइड मंगल की सतह को लाल रंग देता है।",
    ],
    [
      "What is 15% of 360?",
      "360 का 15% कितना है?",
      "36|48|54|60",
      null,
      2,
      "10% is 36. Half of 36 is 18. Add them to get 54.",
      "10% = 36 और 5% = 18। दोनों जोड़ने पर 54 मिलता है।",
    ],
    [
      "Choose the synonym of “rapid”.",
      "“rapid” का समानार्थी शब्द चुनें।",
      "Slow|Swift|Quiet|Weak",
      null,
      1,
      "Rapid means fast. Swift has the same meaning.",
      "Rapid का अर्थ तेज है। Swift भी तेज का अर्थ देता है।",
    ],
  ].map(([en, hi, o, h, answer, why, reason], section) => ({
    section,
    en,
    hi,
    options: o.split("|"),
    hindi: (h || o).split("|"),
    answer,
    why,
    reason,
  })),
};
