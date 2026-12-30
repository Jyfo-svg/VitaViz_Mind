import { AlertTriangle, Database, Sparkles } from "lucide-react";
import { parseStructuredAiAnswer, type AiAnswerSectionKind } from "../utils/aiAnswerSections";
import SafeMarkdown from "./SafeMarkdown";

function SectionIcon({ kind }: { kind: AiAnswerSectionKind }) {
  if (kind === "evidence") return <Database />;
  if (kind === "inference") return <Sparkles />;
  return <AlertTriangle />;
}

export default function StructuredAiAnswer({ content }: { content: string }) {
  const parsed = parseStructuredAiAnswer(content);

  if (!parsed.structured) {
    return <SafeMarkdown content={content} />;
  }

  return (
    <div className="ai-structured-answer">
      {parsed.preamble && (
        <div className="ai-answer-preamble">
          <SafeMarkdown content={parsed.preamble} />
        </div>
      )}
      {parsed.sections.map((sec, idx) => (
        <section key={`${sec.kind}-${idx}`} className={`ai-sec-card ai-sec-${sec.kind}`}>
          <div className="ai-sec-head">
            <span className="ai-sec-title">
              <SectionIcon kind={sec.kind} />
              <strong>{sec.heading}</strong>
            </span>
            <span className={`ai-sec-badge ai-sec-badge-${sec.kind}`}>{sec.badge}</span>
          </div>
          {sec.body && <SafeMarkdown content={sec.body} />}
        </section>
      ))}
    </div>
  );
}
