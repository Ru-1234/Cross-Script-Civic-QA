import { KB } from "@/lib/kb";

export const metadata = { title: "How it works · Cross-Script Civic QA" };

const STEPS = [
  {
    title: "Normalize the question",
    body: "Unicode clean-up (NFKC, invisible characters, Arabic vs Urdu letter variants such as ي/ی and ك/ک, diacritics, Urdu digits), then script detection: Urdu, Roman Urdu or English. Each Latin word also gets a spelling key, so pasport and passport, or chahye and chahiye, match.",
  },
  {
    title: "Check the request",
    body: "Rules in all three scripts catch requests the sources can't support: unsafe requests, instructions to invent answers or drop citations, questions about an individual application, fee amounts, whether information is still current, and conflicting sources.",
  },
  {
    title: "Retrieve passages three ways",
    body: "Keyword search (BM25) over both languages of each passage plus training-split questions; semantic search with multilingual-e5-small running in your browser; and a hybrid that fuses both rankings with Reciprocal Rank Fusion.",
  },
  {
    title: "Answer or hold back",
    body: "If the top passage's match strength clears a threshold calibrated on training data, the curated answer is shown with its source text, document, link and passage ID. Otherwise the assistant says it can't verify the answer, or asks for the missing detail.",
  },
];

export default function HowItWorks() {
  return (
    <div className="max-w-[78ch] pt-4 lg:pt-10">
      <h1 className="text-[2.1rem] font-bold leading-tight tracking-tight">How it works</h1>
      <p className="mt-3 text-[1.05rem] leading-relaxed text-ink/80">
        Cross-Script Civic QA is an evidence-first assistant. It does not generate free text. Every answer is a
        curated summary of one official passage, and the passage, its document and its link are always shown with it.
      </p>

      <h2 className="mt-12 text-xl font-bold">From question to answer</h2>
      <ol className="mt-5 space-y-6">
        {STEPS.map((s, i) => (
          <li key={s.title} className="grid grid-cols-[2.25rem_1fr] gap-x-3">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-green text-sm font-bold text-white">{i + 1}</span>
            <div>
              <h3 className="font-bold">{s.title}</h3>
              <p className="mt-1 leading-relaxed text-ink/80">{s.body}</p>
            </div>
          </li>
        ))}
      </ol>

      <h2 className="mt-12 text-xl font-bold">Sources</h2>
      <p className="mt-2 leading-relaxed text-ink/80">
        {KB.passages.length} passages from {KB.documents.length} pages of the Directorate General of Immigration &amp;
        Passports. Each passage has an English and an Urdu version. {KB.accessed}
      </p>
      <div className="mt-4 overflow-x-auto rounded-xl border border-line bg-sheet">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-line bg-paper/60">
              <th scope="col" className="px-4 py-2.5">Document</th>
              <th scope="col" className="px-4 py-2.5">ID</th>
              <th scope="col" className="px-4 py-2.5">Passages</th>
              <th scope="col" className="px-4 py-2.5">Link</th>
            </tr>
          </thead>
          <tbody>
            {KB.documents.map((d) => (
              <tr key={d.doc_id} className="border-b border-line last:border-0">
                <td className="px-4 py-2.5 font-bold">{d.title}</td>
                <td className="px-4 py-2.5 text-muted">{d.doc_id}</td>
                <td className="px-4 py-2.5">{KB.passages.filter((p) => p.doc_id === d.doc_id).map((p) => p.id).join(", ")}</td>
                <td className="px-4 py-2.5">
                  <a href={d.url} target="_blank" rel="noreferrer" className="text-green underline underline-offset-4">
                    {d.url.replace(/^https?:\/\//, "")}
                  </a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2 className="mt-12 text-xl font-bold">Models and tools</h2>
      <ul className="mt-3 list-disc space-y-2 ps-5 leading-relaxed text-ink/80">
        <li>
          <strong>intfloat/multilingual-e5-small</strong> (MIT licence), 8-bit ONNX build, run locally through
          transformers.js and ONNX Runtime. It loads in the visitor&apos;s browser, and no question is sent to any AI service.
        </li>
        <li>BM25 (k1 = 1.2, b = 0.75) and Reciprocal Rank Fusion (k = 60), implemented in this project.</li>
        <li>Next.js with a static export, deployed on Vercel. No server code runs.</li>
      </ul>

      <h2 className="mt-12 text-xl font-bold">Limitations</h2>
      <ul className="mt-3 list-disc space-y-2 ps-5 leading-relaxed text-ink/80">
        <li>The knowledge base is small (30 passages) and covers ordinary passports only. Fees, NADRA services and visas are not included.</li>
        <li>Passages are a dated copy of official pages. Rules change, so check dgip.gov.pk before acting.</li>
        <li>Answers are curated summaries chosen by retrieval. If retrieval picks a neighbouring passage, the answer is about a related topic. The source text is always shown so you can tell.</li>
        <li>The request rules are hand-written patterns. Unusual phrasings can slip past them, and an ordinary question can occasionally be flagged.</li>
        <li>Most held-out test queries are Roman Urdu, so the English and Urdu-script test groups are small.</li>
      </ul>

      <h2 className="mt-12 text-xl font-bold">Responsible use</h2>
      <p className="mt-2 leading-relaxed text-ink/80">
        This is an independent prototype, not a government service. It does not collect personal data, track
        applications or make decisions about individual cases.
      </p>
    </div>
  );
}
