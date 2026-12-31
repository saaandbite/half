import { calibration } from "../calibration.ts";
import type { Lang } from "../lang.ts";
import type { Question } from "../pipeline/types.ts";

/** One row of the closing concept map. `name` sits on the seam, so each phone shows half of it. */
export interface Concept { name: string; left: string; right: string }

/** A question in another language. Lists follow the order of the original facts, parts and options. */
export interface Translation {
  prompt: string;
  cardA: string[];
  cardB: string[];
  labels: string[];
  options?: string[][];
  explanation: string;
  concept: Concept;
}
export interface Item { question: Question; concept: Concept; translations?: Partial<Record<Lang, Translation>> }
export interface Session { items: Item[] }

/**
 * The question in the asked language, or as written if there is no translation.
 * Fact, part and option order never change, so answers are exchanged as original options.
 */
export function localize(item: Item, lang: Lang): { question: Question; concept: Concept } {
  const t = item.translations?.[lang];
  if (!t) return item;
  const q = item.question;
  return {
    concept: t.concept,
    question: {
      ...q,
      prompt: t.prompt,
      explanation: t.explanation,
      cardA: q.cardA.map((f, i) => ({ ...f, text: t.cardA[i]! })),
      cardB: q.cardB.map((f, i) => ({ ...f, text: t.cardB[i]! })),
      parts: q.parts.map((p, i) => {
        const options = t.options?.[i] ?? p.options;
        const key = p.type === "number" ? p.key.map((k) => k.replace(",", ".")) : p.type === "yesno" ? p.key : p.key.map((k) => options[p.options.indexOf(k)]!);
        return { ...p, label: t.labels[i]!, options, key };
      }),
    },
  };
}

const pick = (name: string) => calibration.find((c) => c.name === name && c.shouldPass)!.question;

const columns = ["StudentID", "CourseID", "StudentName", "CourseName", "Credits", "Grade", "Major"];
/** Keeps Latin column lists in reading order inside Arabic sentences. */
const ltr = (s: string) => `\u2066${s}\u2069`;
const table = "Enrolment(StudentID, CourseID, StudentName, CourseName, Credits, Grade, Major)";

/** Three questions that passed the one-sided test, so a demo never waits for the AI. */
export const demoSession: Session = {
  items: [
    {
      question: pick("2NF, trial 4"),
      concept: { name: "2NF", left: "Kunci gabungan", right: "Aturan bisnis" },
      translations: {
        en: {
          prompt: "The Enrolment table is converted to 2NF. Which columns stay in the Enrolment table?",
          cardA: [`Table ${table} with the key (StudentID, CourseID).`, "Credits are recorded per enrolment, because students on the fast track can take a 2-credit or a 3-credit version of the same course."],
          cardB: ["Dependencies: StudentID → StudentName. CourseID → CourseName.", "Some students do a double degree. For every course they take, each student chooses which major receives the grade."],
          labels: ["Columns that stay in Enrolment (stop at 2NF, do not go on to 3NF)"],
          options: [columns],
          explanation: "StudentName and CourseName depend on only part of the key, so they move out. Credits (A2) and Major (B2) depend on the whole key, so they stay.",
          concept: { name: "2NF", left: "Composite key", right: "Business rules" },
        },
        zh: {
          prompt: "将 Enrolment（选课）表转换为第二范式（2NF）。哪些列仍留在 Enrolment 表中？",
          cardA: [`表 ${table}，主键为 (StudentID, CourseID)。`, "Credits（学分）按每次选课记录，因为快班学生修同一门课时可以选 2 学分或 3 学分的版本。"],
          cardB: ["依赖关系：StudentID → StudentName。CourseID → CourseName。", "有些学生攻读双学位。每选一门课，每个学生自己决定成绩计入哪个专业（Major）。"],
          labels: ["留在 Enrolment 表中的列（只做到 2NF，不要继续做 3NF）"],
          options: [columns],
          explanation: "StudentName 和 CourseName 只依赖主键的一部分，所以移出。Credits(A2)和 Major(B2)依赖整个主键，所以保留。",
          concept: { name: "2NF", left: "复合主键", right: "业务规则" },
        },
        ar: {
          prompt: `حُوِّل جدول التسجيل ${ltr("Enrolment")} إلى الصيغة المعيارية الثانية ${ltr("(2NF)")}. ما الأعمدة التي تبقى في هذا الجدول؟`,
          cardA: [`الجدول ${ltr(table)} ومفتاحه ${ltr("(StudentID, CourseID)")}.`, `تُسجَّل الساعات المعتمدة ${ltr("Credits")} لكل عملية تسجيل على حدة، لأن طلاب المسار السريع يمكنهم أخذ المقرر نفسه بساعتين ${ltr("(2)")} أو بثلاث ساعات ${ltr("(3)")}.`],
          cardB: [`بعض الاعتماديات، والقائمة غير كاملة: ${ltr("StudentID → StudentName")} و ${ltr("CourseID → CourseName")}.`, `بعض الطلاب يدرسون تخصصين. في كل مقرر يسجله الطالب، يختار بنفسه التخصص ${ltr("Major")} الذي تُحتسب له الدرجة.`],
          labels: [`الأعمدة التي تبقى في ${ltr("Enrolment")} (توقّفا عند ${ltr("2NF")} ولا تنتقلا إلى ${ltr("3NF")})`],
          options: [columns],
          explanation: `يعتمد ${ltr("StudentName")} و ${ltr("CourseName")} على جزء من المفتاح فقط، لذلك يُنقلان. أما ${ltr("Credits")} ${ltr("(A2)")} و ${ltr("Major")} ${ltr("(B2)")} فيعتمدان على المفتاح كاملًا، لذلك يبقيان.`,
          concept: { name: "2NF", left: "مفتاح مركّب", right: "قواعد العمل" },
        },
      },
    },
    {
      question: pick("elasticity, trial 2"),
      concept: { name: "LABA", left: "Harga dan biaya", right: "Jumlah terjual" },
      translations: {
        en: {
          prompt: "A canteen raises the price of iced coffee. What is the price elasticity, and does the canteen's profit go up?",
          cardA: ["The price goes from Rp10,000 to Rp12,000 per cup.", "Ingredients cost Rp6,000 per cup."],
          cardB: ["Sales fall from 120 to 90 cups a day.", "Use the midpoint method."],
          labels: ["Price elasticity, with its minus sign, two decimals", "Does daily profit go up?"],
          explanation: "Quantity: −30/105 = −28.57%. Price: 2,000/11,000 = 18.18%. Elasticity: −1.57. Profit goes from 120 × 4,000 = 480,000 to 90 × 6,000 = 540,000.",
          concept: { name: "PROFIT", left: "Price and cost", right: "Cups sold" },
        },
        zh: {
          prompt: "食堂上调了冰咖啡的价格。需求价格弹性是多少？食堂的利润是否增加？",
          cardA: ["每杯价格从 10,000 印尼盾涨到 12,000 印尼盾。", "每杯原料成本为 6,000 印尼盾。"],
          cardB: ["每天销量从 120 杯降到 90 杯。", "使用中点法计算。"],
          labels: ["需求价格弹性（带负号，保留两位小数）", "每天的利润是否增加？"],
          explanation: "数量变化：−30/105 = −28.57%。价格变化：2,000/11,000 = 18.18%。弹性为 −1.57。利润从 120 × 4,000 = 480,000 增加到 90 × 6,000 = 540,000。",
          concept: { name: "利润", left: "价格与成本", right: "销量" },
        },
        ar: {
          prompt: "رفع مقصف الجامعة سعر القهوة المثلجة. ما مرونة الطلب السعرية، وهل يزيد ربح المقصف؟",
          cardA: ["ارتفع سعر الكوب من 10,000 روبية إلى 12,000 روبية.", "تكلفة مكونات الكوب الواحد 6,000 روبية."],
          cardB: ["انخفضت المبيعات من 120 كوبًا إلى 90 كوبًا في اليوم.", "استخدما طريقة نقطة المنتصف."],
          labels: ["مرونة الطلب السعرية، مع إشارة السالب، بمنزلتين عشريتين", "هل يزيد الربح اليومي؟"],
          explanation: `الكمية: ${ltr("−30/105 = −28.57%")}. السعر: ${ltr("2,000/11,000 = 18.18%")}. المرونة: ${ltr("−1.57")}. يرتفع الربح من ${ltr("120 × 4,000 = 480,000")} إلى ${ltr("90 × 6,000 = 540,000")}.`,
          concept: { name: "الربح", left: "السعر والتكلفة", right: "الكمية المباعة" },
        },
      },
    },
    {
      question: pick("TCP loss, trial 4"),
      concept: { name: "ACK", left: "Ukuran segmen", right: "Segmen hilang" },
      translations: {
        en: {
          prompt: "A client sends several segments to a server. What is the last ACK number from the server, and how many bytes must the client send again?",
          cardA: ["The connection is already open. The client sends four segments in a row without pausing.", "S1 starts at seq=1001 and holds 200 bytes, S2 holds 300 bytes, S3 holds 100 bytes, S4 holds 250 bytes."],
          cardB: ["The server uses cumulative ACKs and keeps segments that arrive out of order.", "The third segment never arrives. All the others do."],
          labels: ["Last ACK number from the server", "Bytes sent again"],
          explanation: "S3 starts at 1001 + 200 + 300 = 1501 and is lost (B2), so the server keeps sending ACK=1501. S4 is kept (B1), so only the 100 bytes of S3 are sent again.",
          concept: { name: "ACK", left: "Segment sizes", right: "Lost segment" },
        },
        zh: {
          prompt: "客户端向服务器发送若干报文段。服务器最后发出的 ACK 号是多少？客户端需要重传多少字节？",
          cardA: ["连接已经建立。客户端连续发送四个报文段，中间没有停顿。", "S1 从 seq=1001 开始，含 200 字节；S2 含 300 字节；S3 含 100 字节；S4 含 250 字节。"],
          cardB: ["服务器使用累积确认（ACK），并保留乱序到达的报文段。", "第三个报文段始终没有到达，其他报文段全部到达。"],
          labels: ["服务器最后发出的 ACK 号", "重传的字节数"],
          explanation: "S3 从 1001 + 200 + 300 = 1501 开始并且丢失（B2），所以服务器一直发送 ACK=1501。S4 已被保留（B1），因此只需重传 S3 的 100 字节。",
          concept: { name: "ACK", left: "报文段大小", right: "丢失的报文段" },
        },
        ar: {
          prompt: `يرسل عميل عدة مقاطع إلى خادم. ما آخر رقم ${ltr("ACK")} يرسله الخادم، وكم بايت يجب أن يعيد العميل إرسالها؟`,
          cardA: ["الاتصال مفتوح بالفعل. يرسل العميل أربعة مقاطع متتالية دون توقف.", `يبدأ ${ltr("S1")} عند ${ltr("seq=1001")} وحجمه 200 بايت، وحجم ${ltr("S2")} يساوي 300 بايت، وحجم ${ltr("S3")} يساوي 100 بايت، وحجم ${ltr("S4")} يساوي 250 بايت.`],
          cardB: [`يستخدم الخادم إقرارات ${ltr("ACK")} تراكمية ويحتفظ بالمقاطع التي تصل بغير ترتيبها.`, "المقطع الثالث لم يصل أبدًا. وصلت بقية المقاطع كلها."],
          labels: [`آخر رقم ${ltr("ACK")} من الخادم`, "عدد البايتات المعاد إرسالها"],
          explanation: `يبدأ ${ltr("S3")} عند ${ltr("1001 + 200 + 300 = 1501")} وقد فُقد ${ltr("(B2)")}، لذلك يستمر الخادم في إرسال ${ltr("ACK=1501")}. احتفظ الخادم بالمقطع ${ltr("S4")} ${ltr("(B1)")}، لذلك يُعاد إرسال 100 بايت فقط، وهي ${ltr("S3")}.`,
          concept: { name: "ACK", left: "أحجام المقاطع", right: "المقطع المفقود" },
        },
      },
    },
  ],
};
