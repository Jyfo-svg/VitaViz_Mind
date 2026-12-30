export type AiAnswerSectionKind = "evidence" | "inference" | "uncertain";

export interface AiAnswerSection {
  kind: AiAnswerSectionKind;
  heading: string;
  badge: string;
  body: string;
}

export interface ParsedAiAnswer {
  structured: boolean;
  preamble: string;
  sections: AiAnswerSection[];
}

const SECTION_HEADING_RE =
  /^\s*(?:#{1,4}\s+)?(?:\*\*)?([ABC])[.、]\s*(直接证据|合理推断|无法确定的事项|无法确定)(?:[（(][^）)\n]*[）)])?(?:\*\*)?[：:]?\s*(.*)$/;

const SECTION_META: Record<string, { kind: AiAnswerSectionKind; badge: string; defaultTitle: string }> = {
  A: { kind: "evidence", badge: "数据库实测依据", defaultTitle: "A. 直接证据" },
  B: { kind: "inference", badge: "AI 解释与推断", defaultTitle: "B. 合理推断" },
  C: { kind: "uncertain", badge: "缺失与边界提示", defaultTitle: "C. 无法确定的事项" },
};

/**
 * Splits G-1 structured health AI responses (A. 直接证据 / B. 合理推断 / C. 无法确定的事项)
 * so the UI can visually separate database-backed observations from AI interpretations
 * and missing-data caveats. Falls back cleanly to unstructured Markdown if no A/B/C
 * sections are present.
 */
export function parseStructuredAiAnswer(content: string): ParsedAiAnswer {
  const lines = content.replace(/\r\n?/g, "\n").split("\n");
  const preambleLines: string[] = [];
  const sections: { kind: AiAnswerSectionKind; heading: string; badge: string; bodyLines: string[] }[] = [];
  let inCodeFence = false;

  for (const line of lines) {
    if (line.trim().startsWith("```")) {
      inCodeFence = !inCodeFence;
    }
    if (!inCodeFence) {
      const m = SECTION_HEADING_RE.exec(line);
      if (m) {
        const letter = m[1];
        const meta = SECTION_META[letter];
        const cleanHeading = line
          .trim()
          .replace(/^#{1,4}\s+/, "")
          .replace(/^\*\*|\*\*$/g, "")
          .replace(/[：:]\s*$/, "");
        const trailingInline = m[3]?.trim() ?? "";
        const headingText = trailingInline
          ? `${letter}. ${m[2]}`
          : cleanHeading || meta.defaultTitle;
        sections.push({
          kind: meta.kind,
          heading: headingText,
          badge: meta.badge,
          bodyLines: trailingInline ? [trailingInline] : [],
        });
        continue;
      }
    }
    if (sections.length === 0) {
      preambleLines.push(line);
    } else {
      sections[sections.length - 1].bodyLines.push(line);
    }
  }

  if (sections.length < 2) {
    return { structured: false, preamble: content, sections: [] };
  }

  return {
    structured: true,
    preamble: preambleLines.join("\n").trim(),
    sections: sections.map((s) => ({
      kind: s.kind,
      heading: s.heading,
      badge: s.badge,
      body: s.bodyLines.join("\n").trim(),
    })),
  };
}
