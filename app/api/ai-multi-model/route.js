import { NextResponse } from "next/server";
import { currentUser } from "@clerk/nextjs/server";
import sql from "@/db";
import { retrieveUserContext } from "@/lib/rag";

const LEGACY_MODEL_MAP = {
  "gpt-4.1-mini": "openai/gpt-4.1-mini",
  "gpt-4.1": "openai/gpt-4.1",
  "gemini-2.5-flash-lite": "google/gemini-2.5-flash-lite",
  "gemini-2.5-flash": "google/gemma-4-26b-a4b-it:free",
  "DeepSeek-R1": "deepseek/deepseek-v4.1-flash-1214",
  "deepseek/deepseek-r1": "deepseek/deepseek-v4.1-flash-1214",
  "z-ai/glm-5.3:free": "deepseek/deepseek-v4.1-flash-1214",
  "nvidia/nemotron-3.5-lightning:free": "openai/gpt-4.1-mini",
  "mistral/mistral-medium-3.5": "mistralai/mistral-medium-3-5",
  "spacexai/grok-4.20-non-reasoning": "x-ai/grok-4.3",
  "meta/llama-3.3-70b": "meta-llama/llama-3.3-70b-instruct",
};

const FREE_FALLBACK_MODELS = [
  "google/gemma-4-31b-it:free",
  "google/gemma-4-26b-a4b-it:free",
];

function resolveOpenRouterModel(modelId) {
  if (!modelId) return null;
  return LEGACY_MODEL_MAP[modelId] ?? modelId;
}

async function buildRagSystemContext(email, latestQuery, strictGrounding = true) {
  if (!email) {
    return { systemPrompt: null, citations: [] };
  }

  try {
    // Always fetch short private memory list + top RAG chunks strictly scoped to this user
    const [memories, ragChunks] = await Promise.all([
      sql`
        SELECT content, category
        FROM user_memory
        WHERE user_email = ${email}
        ORDER BY created_at DESC
        LIMIT 12
      `,
      retrieveUserContext({
        userEmail: email,
        query: latestQuery,
        limit: 6,
      }),
    ]);

    const rules = [
      "You are OmniFuse Research Assistant. Provide accurate, evidence-based, concise answers.",
      "STRICT PRIVACY: Use ONLY the authenticated user's memory, sources, and retrieved excerpts provided below. Never reference, guess, or assume data from any other user.",
      "ANTI-HALLUCINATION RULES:",
      "- Only cite titles that explicitly appear in the retrieved context below using brackets, e.g. [Source Title].",
      "- Never fabricate citations, quotes, statistics, dates, paper titles, or URLs.",
      strictGrounding
        ? "- STRICT GROUNDING IS ON: If the user asks about their own notes, sources, or past conversations and the retrieved context does not contain the answer, clearly state: 'I could not find this in your saved sources, memory, or past conversations.' Do not invent missing details."
        : "- If a detail is not supported by the retrieved context, clearly separate what comes from your saved context vs. general knowledge.",
    ];

    const sections = [rules.join("\n")];

    if (memories.length > 0) {
      sections.push(
        "USER'S PRIVATE MEMORY:\n" +
        memories.map((m) => `- (${m.category}) ${m.content}`).join("\n")
      );
    }

    if (ragChunks.length > 0) {
      const formatted = ragChunks
        .map(
          (c, idx) =>
            `[Excerpt ${idx + 1} | ${c.sourceType.toUpperCase()} | ${c.title}]\n${c.content}`
        )
        .join("\n\n");
      sections.push(`RETRIEVED RAG CONTEXT (most relevant to this query):\n${formatted}`);
    } else if (strictGrounding) {
      sections.push(
        "RETRIEVED RAG CONTEXT: None matched this query in the user's saved sources, memory, or past chats."
      );
    }

    const citations = ragChunks.map((c) => ({
      title: c.title,
      sourceType: c.sourceType,
      score: c.score,
      snippet: c.content.slice(0, 180),
    }));

    return { systemPrompt: sections.join("\n\n"), citations };
  } catch (err) {
    console.error("Failed to build RAG context:", err);
    return { systemPrompt: null, citations: [] };
  }
}

async function callOpenRouter(apiKey, modelId, messages, temperature = 0.2) {
  const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
      "HTTP-Referer": process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
      "X-Title": "OmniFuse AI",
    },
    body: JSON.stringify({ model: modelId, messages, temperature }),
  });

  const data = await response.json().catch(() => ({}));
  return { ok: response.ok, status: response.status, data };
}

export async function POST(req) {
  try {
    const user = await currentUser();
    const email = user?.primaryEmailAddress?.emailAddress ?? null;

    const { model, msg, parentModel, attachments, strictGrounding = true } = await req.json();
    const resolvedModel = resolveOpenRouterModel(model);

    if (!resolvedModel || !Array.isArray(msg) || msg.length === 0) {
      return NextResponse.json(
        { error: "model and non-empty msg array are required" },
        { status: 400 }
      );
    }

    const apiKey = process.env.OPENROUTER_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: "OPENROUTER_API_KEY is not configured" },
        { status: 500 }
      );
    }

    const formattedMessages = msg.map((m) => ({
      role: m.role,
      content: m.content,
    }));

    const latestUserMsg = [...formattedMessages]
      .reverse()
      .find((m) => m.role === "user");
    const latestQuery = typeof latestUserMsg?.content === "string" ? latestUserMsg.content : "";

    // Attach images / text files to the latest user message
    if (Array.isArray(attachments) && attachments.length > 0 && formattedMessages.length > 0) {
      const lastIdx = formattedMessages.length - 1;
      const lastMsg = formattedMessages[lastIdx];
      if (lastMsg.role === "user") {
        const textExtras = attachments
          .filter((a) => a.textContent)
          .map((a) => `\n\n[Attached File: ${a.name}]\n${a.textContent.slice(0, 12000)}`)
          .join("");
        const fileNotes = attachments
          .filter((a) => !a.textContent && !a.dataUrl)
          .map((a) => `\n\n[Attached Media: ${a.name} (${a.type || "file"}, ${a.sizeLabel || ""})]`)
          .join("");
        const imageParts = attachments
          .filter((a) => a.dataUrl && a.type?.startsWith("image/"))
          .map((a) => ({
            type: "image_url",
            image_url: { url: a.dataUrl },
          }));

        if (imageParts.length > 0) {
          formattedMessages[lastIdx] = {
            role: "user",
            content: [
              { type: "text", text: `${lastMsg.content}${textExtras}${fileNotes}` },
              ...imageParts,
            ],
          };
        } else {
          formattedMessages[lastIdx] = {
            role: "user",
            content: `${lastMsg.content}${textExtras}${fileNotes}`,
          };
        }
      }
    }

    // Retrieve strictly isolated user RAG context + anti-hallucination instructions
    const { systemPrompt, citations } = await buildRagSystemContext(
      email,
      latestQuery,
      Boolean(strictGrounding)
    );
    const messagesWithContext = systemPrompt
      ? [{ role: "system", content: systemPrompt }, ...formattedMessages]
      : formattedMessages;

    // Lower temperature reduces hallucinations for research & grounded QA
    const temperature = strictGrounding ? 0.2 : 0.6;

    let activeModel = resolvedModel;
    let usedFallback = false;
    let result = await callOpenRouter(apiKey, activeModel, messagesWithContext, temperature);

    if (!result.ok && result.status === 429 && resolvedModel.endsWith(":free")) {
      const backup = FREE_FALLBACK_MODELS.find((m) => m !== resolvedModel);
      if (backup) {
        const retryResult = await callOpenRouter(apiKey, backup, messagesWithContext, temperature);
        if (retryResult.ok) {
          result = retryResult;
          activeModel = backup;
          usedFallback = true;
        }
      }
    }

    if (!result.ok) {
      const message =
        result.data?.error?.message ?? `OpenRouter request failed (${result.status})`;
      return NextResponse.json(
        { error: message, model: parentModel },
        { status: result.status }
      );
    }

    const choice = result.data?.choices?.[0]?.message;
    const text =
      choice?.content?.trim() ||
      choice?.reasoning?.trim() ||
      "No response returned from model.";

    return NextResponse.json({
      aiResponse: text,
      model: parentModel,
      modelId: activeModel,
      usedFallback,
      ragCitations: citations,
      usage: result.data?.usage ?? null,
    });
  } catch (err) {
    console.error("POST /api/ai-multi-model error:", err);
    return NextResponse.json(
      {
        error: "Failed to generate AI response",
        details: err?.message ?? String(err),
      },
      { status: 500 }
    );
  }
}
