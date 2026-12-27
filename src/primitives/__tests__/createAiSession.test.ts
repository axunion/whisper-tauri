import { invoke } from "@tauri-apps/api/core";
import { createRoot } from "solid-js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { StructuredSummary } from "~/types";
import { createAiSession, parseSummaryContent } from "../createAiSession";

describe("parseSummaryContent", () => {
  it("parses a fully-populated JSON summary", () => {
    const json = JSON.stringify({
      headline: "Headline",
      tldr: "Single sentence recap.",
      keywords: ["k1"],
      actionItems: [{ what: "Do thing", due: "Friday" }],
      keyPoints: ["point"],
    });
    const parsed = parseSummaryContent(json);
    expect(parsed.headline).toBe("Headline");
    expect(parsed.tldr).toBe("Single sentence recap.");
    expect(parsed.actionItems[0]).toEqual({
      what: "Do thing",
      due: "Friday",
    });
  });

  it("fills missing fields with safe defaults", () => {
    const json = JSON.stringify({ headline: "Only headline" });
    const parsed = parseSummaryContent(json);
    expect(parsed.headline).toBe("Only headline");
    expect(parsed.tldr).toBe("");
    expect(parsed.keywords).toEqual([]);
    expect(parsed.actionItems).toEqual([]);
    expect(parsed.keyPoints).toEqual([]);
  });

  it("tolerates legacy entries where tldr was an array", () => {
    const json = JSON.stringify({ tldr: ["one", "two"] });
    const parsed = parseSummaryContent(json);
    expect(parsed.tldr).toBe("one two");
  });

  it("falls back to plain-text TL;DR when JSON parsing fails", () => {
    const parsed = parseSummaryContent("legacy plain-text summary");
    expect(parsed.headline).toBe("");
    expect(parsed.tldr).toBe("legacy plain-text summary");
    expect(parsed.keywords).toEqual([]);
    expect(parsed.actionItems).toEqual([]);
    expect(parsed.keyPoints).toEqual([]);
  });

  it("falls back when the JSON value is not an object", () => {
    const parsed = parseSummaryContent(JSON.stringify(["not", "an", "object"]));
    expect(parsed.tldr).toBe(`["not","an","object"]`);
  });

  it("returns empty fields when input is empty", () => {
    const parsed = parseSummaryContent("");
    expect(parsed.headline).toBe("");
    expect(parsed.tldr).toBe("");
  });
});

describe("createAiSession", () => {
  const summary: StructuredSummary = {
    headline: "Headline",
    tldr: "Recap.",
    keywords: [],
    actionItems: [],
    keyPoints: [],
  };

  function mockBackend(handlers: Record<string, () => unknown>) {
    vi.mocked(invoke).mockImplementation(async (command: string) =>
      handlers[command]?.(),
    );
  }

  /** Runs `body` with a session for the given entry, disposing it afterwards. */
  async function withSession(
    historyId: string | undefined,
    body: (session: ReturnType<typeof createAiSession>) => Promise<void>,
  ) {
    const { session, dispose } = createRoot((dispose) => ({
      session: createAiSession(() => historyId),
      dispose,
    }));
    try {
      await body(session);
    } finally {
      dispose();
    }
  }

  beforeEach(() => {
    vi.mocked(invoke).mockReset();
  });

  it("restores the summary and cleaned text saved with the entry", async () => {
    mockBackend({
      history_get_all_ai_content: () => [
        { contentType: "summary", text: JSON.stringify(summary) },
        { contentType: "cleanText", text: "Cleaned." },
      ],
    });

    await withSession("entry-1", async (session) => {
      await vi.waitFor(() =>
        expect(session.cleanTextResult()).toBe("Cleaned."),
      );
      expect(session.summaryResult()).toEqual(summary);
    });
  });

  it("saves a new summary under the entry it was made from", async () => {
    mockBackend({
      history_get_all_ai_content: () => [],
      text_processing_summarize: () => summary,
    });

    await withSession("entry-1", async (session) => {
      await session.summarize("transcript");

      expect(session.summaryResult()).toEqual(summary);
      expect(invoke).toHaveBeenCalledWith("history_save_ai_content", {
        params: expect.objectContaining({
          historyId: "entry-1",
          contentType: "summary",
          text: JSON.stringify(summary),
        }),
      });
    });
  });

  it("shows cleaned text without saving it when there is no entry", async () => {
    mockBackend({ text_processing_clean_text: () => "Cleaned." });

    await withSession(undefined, async (session) => {
      await session.cleanText("transcript");

      expect(session.cleanTextResult()).toBe("Cleaned.");
      expect(invoke).not.toHaveBeenCalledWith(
        "history_save_ai_content",
        expect.anything(),
      );
    });
  });

  it("keeps the previous result and reports the error when a rerun fails", async () => {
    let attempts = 0;
    mockBackend({
      text_processing_clean_text: () => {
        attempts += 1;
        if (attempts === 1) return "Cleaned.";
        throw { code: "INFERENCE_ERROR", message: "out of memory" };
      },
    });

    await withSession(undefined, async (session) => {
      await session.cleanText("transcript");
      await session.cleanText("transcript");

      expect(session.cleanTextResult()).toBe("Cleaned.");
      expect(session.error()?.code).toBe("INFERENCE_ERROR");
      expect(session.isProcessing()).toBe(false);
    });
  });

  it("runs one extraction at a time", async () => {
    let finish: (value: StructuredSummary) => void = () => {};
    const pending = new Promise<StructuredSummary>((resolve) => {
      finish = resolve;
    });
    mockBackend({ text_processing_summarize: () => pending });

    await withSession(undefined, async (session) => {
      const running = session.summarize("transcript");

      expect(await session.cleanText("transcript")).toBeNull();
      expect(session.currentOperation()).toBe("summary");
      expect(invoke).not.toHaveBeenCalledWith(
        "text_processing_clean_text",
        expect.anything(),
      );

      finish(summary);
      await running;
      expect(session.currentOperation()).toBeNull();
    });
  });

  it("saves a generated title under the entry", async () => {
    mockBackend({
      history_get_all_ai_content: () => [],
      text_processing_generate_title: () => "Weekly sync",
    });

    await withSession("entry-1", async (session) => {
      expect(await session.generateTitle("transcript")).toBe("Weekly sync");

      expect(invoke).toHaveBeenCalledWith("history_save_ai_content", {
        params: expect.objectContaining({
          historyId: "entry-1",
          contentType: "title",
          text: "Weekly sync",
        }),
      });
    });
  });

  it("keeps the result and reports that it could not be saved", async () => {
    mockBackend({
      history_get_all_ai_content: () => [],
      text_processing_summarize: () => summary,
      history_save_ai_content: () => {
        throw { code: "UNKNOWN_ERROR", message: "Database error: disk full" };
      },
    });

    await withSession("entry-1", async (session) => {
      await session.summarize("transcript");

      await vi.waitFor(() =>
        expect(session.saveError()?.details).toBe("Database error: disk full"),
      );
      expect(session.summaryResult()).toEqual(summary);
      // The AI run itself succeeded.
      expect(session.error()).toBeNull();
    });
  });

  it("clears the save error once a rerun is saved", async () => {
    let attempts = 0;
    mockBackend({
      history_get_all_ai_content: () => [],
      text_processing_clean_text: () => "Cleaned.",
      history_save_ai_content: () => {
        attempts += 1;
        if (attempts === 1) throw "Database error: locked";
      },
    });

    await withSession("entry-1", async (session) => {
      await session.cleanText("transcript");
      await vi.waitFor(() => expect(session.saveError()).not.toBeNull());

      await session.cleanText("transcript");

      expect(session.saveError()).toBeNull();
    });
  });

  it("does not report a title whose copy could not be saved", async () => {
    mockBackend({
      history_get_all_ai_content: () => [],
      text_processing_generate_title: () => "Weekly sync",
      history_save_ai_content: () => {
        throw "Database error: disk full";
      },
    });

    await withSession("entry-1", async (session) => {
      expect(await session.generateTitle("transcript")).toBe("Weekly sync");
      await new Promise((resolve) => setTimeout(resolve, 0));

      expect(session.saveError()).toBeNull();
    });
  });
});
